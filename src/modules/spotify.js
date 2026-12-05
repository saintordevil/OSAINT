// Spotify share link analyzer:
// 1. Wrapped share cards: reads sender fields from the public shareData object (actual_sharer).
// 2. Playlist share links: reads music:creator and enriches the owner profile (playlist_owner).
// 3. User profile share links: reads public display name and avatar (profile_target).
// 4. spotify.link / spoti.fi short links: follows redirects within Spotify hosts.
import { compactData, extractJsonObjects, extractMeta, fetchHtml } from './_helpers.js';
import { parseSubmittedInput } from '../input.js';
import { SPOTIFY_ALL_HOSTS, SPOTIFY_HOSTS, spotifyShareRoute, spotifyUnsupportedReason } from '../spotify-url.js';

const HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    'Accept': 'text/html,application/xhtml+xml',
};

// Spotify serves full OpenGraph / music:creator meta tags to social preview clients.
const SOCIAL_HEADERS = {
    'User-Agent': 'WhatsApp/2.23.20.0',
    'Accept': 'text/html,application/xhtml+xml',
};

// Next.js Flight contains JSON strings, not unescaped JSON objects. Read only
// data frames and join them in order, including objects split across frames.
// Page scripts are never evaluated.
function flightData(html) {
    const marker = /self\.__next_f\.push\(\s*(?=\[)/g;
    const chunks = [];
    while (marker.exec(html)) {
        const start = marker.lastIndex;
        let depth = 0;
        let inString = false;
        let escaped = false;
        let end = -1;
        for (let i = start; i < html.length; i++) {
            const char = html[i];
            if (inString) {
                if (escaped) escaped = false;
                else if (char === '\\') escaped = true;
                else if (char === '"') inString = false;
                continue;
            }
            if (char === '"') inString = true;
            else if (char === '[') depth++;
            else if (char === ']' && --depth === 0) { end = i + 1; break; }
        }
        if (end < 0) break;
        try {
            const frame = JSON.parse(html.slice(start, end));
            if (frame[0] === 1 && typeof frame[1] === 'string') chunks.push(frame[1]);
        } catch { /* A malformed frame is not sender evidence. */ }
        marker.lastIndex = end;
    }
    return chunks.join('');
}

function extractShareData(html) {
    const objects = [...extractJsonObjects(html, 'shareData'), ...extractJsonObjects(flightData(html), 'shareData')];
    const candidates = objects.filter(value => typeof value.sender_name === 'string' && value.sender_name.trim());
    if (!candidates.length) return { error: 'Spotify Wrapped share page does not expose sender data' };

    const fields = ['sender_name', 'short_sender_name', 'sender_image_url', 'image_alt', 'story_type', 'share_card_id'];
    const selected = candidates.map(value => Object.fromEntries(fields
        .filter(field => typeof value[field] === 'string' && value[field].trim())
        .map(field => [field, value[field]])));
    if (new Set(selected.map(value => JSON.stringify(value))).size > 1) {
        return { error: 'Spotify Wrapped page contains conflicting share data; sender attribution is ambiguous' };
    }

    const { sender_name, short_sender_name, image_alt, ...rest } = selected[0];
    return { data: {
        sender_name,
        display_name: sender_name.replace(/^From\s+/i, '').trim() || sender_name.trim(),
        ...(short_sender_name && short_sender_name !== sender_name ? { short_sender_name } : {}),
        ...(image_alt ? { share_card_text: image_alt } : {}),
        ...rest,
    } };
}

async function fetchUserProfile(userId) {
    const profileUrl = `https://open.spotify.com/user/${encodeURIComponent(userId)}`;
    const { error, html } = await fetchHtml(profileUrl, SOCIAL_HEADERS, { allowedRedirectHosts: SPOTIFY_HOSTS });
    if (error || !html) return { profileUrl, name: null, avatarUrl: null };
    const title = extractMeta(html, 'og:title');
    const avatarUrl = extractMeta(html, 'og:image');
    const cleanName = title && !/^Spotify(?:\s*[–-]\s*Web Player.*)?$/i.test(title) ? title : null;
    return { profileUrl, name: cleanName, avatarUrl };
}

async function parseWrapped(url, route) {
    const { error, res, html } = await fetchHtml(url, HEADERS, { allowedRedirectHosts: SPOTIFY_HOSTS });
    if (error) return { error: `Spotify Wrapped share page request failed: ${error}` };
    const resolved = spotifyShareRoute(parseSubmittedInput(res.url || url.href).url);
    if (!resolved || resolved.shareId !== route.shareId) {
        return { error: 'Spotify did not resolve to the requested Wrapped share card' };
    }
    const shareData = extractShareData(html);
    if (shareData.error) return shareData;
    return {
        data: {
            share_id: route.shareId,
            share_type: route.route,
            ...shareData.data,
            resolved_url: res.url || url.href,
        },
    };
}

async function parsePlaylist(url, route) {
    const playlistUrl = `https://open.spotify.com/playlist/${encodeURIComponent(route.shareId)}`;
    const { error, html } = await fetchHtml(playlistUrl, SOCIAL_HEADERS, { allowedRedirectHosts: SPOTIFY_HOSTS });
    if (error) return { error: `Spotify playlist request failed: ${error}` };

    const creatorUrl = extractMeta(html, 'music:creator');
    const creatorMatch = creatorUrl?.match(/^https:\/\/open\.spotify\.com\/user\/([^/?#]+)/i);
    const userId = creatorMatch ? decodeURIComponent(creatorMatch[1]) : (route.userId || null);
    const playlistName = extractMeta(html, 'og:title');

    if (!userId) {
        return { error: 'Spotify playlist page does not expose a creator user ID' };
    }

    const owner = await fetchUserProfile(userId);
    return {
        data: compactData({
            user_id: userId,
            name: owner.name,
            profile_url: owner.profileUrl,
            avatar_url: owner.avatarUrl,
            share_id: route.shareId,
            share_type: 'playlist',
            title: playlistName && !/^Spotify(?:\s*[–-]\s*Web Player.*)?$/i.test(playlistName) ? playlistName : null,
            identity_role: 'playlist_owner',
            share_url: playlistUrl,
        }),
    };
}

async function parseUser(url, route) {
    const userId = decodeURIComponent(route.shareId);
    const owner = await fetchUserProfile(userId);
    return {
        data: compactData({
            user_id: userId,
            name: owner.name,
            profile_url: owner.profileUrl,
            avatar_url: owner.avatarUrl,
            share_type: 'user-profile',
            identity_role: 'profile_target',
        }),
    };
}

export default async function spotify(rawUrl) {
    try {
        const { url } = parseSubmittedInput(rawUrl);
        let targetUrl = url;
        let route = spotifyShareRoute(targetUrl);
        if (!route) return { error: 'Invalid Spotify share URL' };

        if (route.route === 'short-link') {
            const { error, res } = await fetchHtml(targetUrl, SOCIAL_HEADERS, { allowedRedirectHosts: SPOTIFY_ALL_HOSTS });
            if (error) return { error: `Spotify short link request failed: ${error}` };
            const resolved = parseSubmittedInput(res?.url || '').url;
            const resolvedRoute = spotifyShareRoute(resolved);
            if (!resolvedRoute || resolvedRoute.route === 'short-link') {
                return { error: spotifyUnsupportedReason(resolved) || 'Spotify short link did not resolve to a supported Wrapped, playlist, or user URL' };
            }
            targetUrl = resolved;
            route = resolvedRoute;
        }

        if (route.route === 'wrapped-share' || route.route === 'legacy-wrapped-share') {
            return await parseWrapped(targetUrl, route);
        }
        if (route.route === 'playlist') {
            return await parsePlaylist(targetUrl, route);
        }
        if (route.route === 'user') {
            return await parseUser(targetUrl, route);
        }
        return { error: 'Invalid Spotify share URL' };
    } catch (err) {
        return { error: err.message };
    }
}
