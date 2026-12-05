// SoundCloud share link analyzer
// Supports on.soundcloud.com mobile short share links and soundcloud.com track/playlist links.
// Extracts full user identity (ID, username, full name, avatar, country) from page hydration data.

import { COUNTRY_CODES } from '../utils.js';
import { compactData, fetchHtml, looksLikeReservedSlug, normalizeUrl, pathParts } from './_helpers.js';

const SC_HOSTS = new Set(['soundcloud.com', 'www.soundcloud.com', 'm.soundcloud.com', 'on.soundcloud.com', 'soundcloud.app.goo.gl']);

function isSoundCloudHost(hostname) {
    return SC_HOSTS.has(String(hostname || '').toLowerCase());
}

function extractHydrationUser(html) {
    const match = html.match(/window\.__sc_hydration\s*=\s*(\[[\s\S]*?\]);<\/script>/);
    if (!match) return null;
    try {
        const hydration = JSON.parse(match[1]);
        const playlist = hydration.find(item => item?.hydratable === 'playlist')?.data;
        const sound = hydration.find(item => item?.hydratable === 'sound')?.data;
        const user = playlist?.user || sound?.user || hydration.find(item => item?.hydratable === 'user')?.data;
        const title = playlist?.title || sound?.title || null;
        return user ? { user, title, isPlaylist: Boolean(playlist) } : null;
    } catch {
        return null;
    }
}

export default async function soundcloud(url) {
    try {
        const parsed = normalizeUrl(url, 'https://soundcloud.com');
        const host = parsed?.hostname.toLowerCase();
        if (!parsed || !isSoundCloudHost(host)) {
            return { error: 'Invalid SoundCloud share URL' };
        }

        const parts = pathParts(parsed);
        if (host === 'on.soundcloud.com' || host === 'soundcloud.app.goo.gl') {
            if (parts.length !== 1 || !/^[A-Za-z0-9_-]{4,32}$/.test(parts[0])) {
                return { error: 'Invalid SoundCloud short share URL' };
            }
        } else {
            if (parts.length < 2 || looksLikeReservedSlug(parts[0]) || /^(?:discover|stream|upload|you|charts|stations|messages|notifications|people|pages|terms-of-use|imprint|pro)$/i.test(parts[0])) {
                return { error: 'Invalid SoundCloud share URL' };
            }
        }

        const { error, res, html } = await fetchHtml(parsed, {}, { allowedRedirectHosts: isSoundCloudHost });
        if (error) return { error: `SoundCloud request failed: ${error}` };

        const extracted = extractHydrationUser(html);
        if (!extracted?.user) {
            return { error: 'SoundCloud page does not expose user hydration metadata' };
        }

        const { user, title, isPlaylist } = extracted;
        const countryCode = user.country_code ? String(user.country_code).toUpperCase() : null;
        return {
            data: compactData({
                user_id: user.id != null ? String(user.id) : null,
                username: user.permalink || user.username,
                name: user.full_name || user.username,
                profile_url: user.permalink_url || (user.permalink ? `https://soundcloud.com/${user.permalink}` : null),
                avatar_url: user.avatar_url,
                country: countryCode ? (COUNTRY_CODES[countryCode] || countryCode) : null,
                title,
                share_type: isPlaylist ? 'playlist' : 'track-share',
                resolved_url: res?.url && res.url !== parsed.href ? res.url : null,
                share_url: parsed.toString(),
            }),
        };
    } catch (err) {
        return { error: err.message };
    }
}
