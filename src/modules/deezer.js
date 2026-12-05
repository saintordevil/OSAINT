// Deezer shared playlist and short link analyzer
// Resolves link.deezer.com/s/... and deezer.com/playlist/<id>, then queries
// Deezer's public playlist and user APIs to expose the playlist creator.

import { COUNTRY_CODES } from '../utils.js';
import { compactData, fetchHtml, normalizeUrl } from './_helpers.js';

const DEEZER_HOSTS = new Set(['deezer.com', 'www.deezer.com', 'link.deezer.com', 'deezer.page.link']);

function isDeezerHost(hostname) {
    return DEEZER_HOSTS.has(String(hostname || '').toLowerCase());
}

function extractPlaylistId(parsed) {
    const match = parsed.pathname.match(/^\/(?:[a-z]{2}\/)?playlist\/(\d{4,20})\/?$/i);
    return match ? match[1] : null;
}

export default async function deezer(url) {
    try {
        const parsed = normalizeUrl(url, 'https://www.deezer.com');
        const host = parsed?.hostname.toLowerCase();
        if (!parsed || !isDeezerHost(host)) return { error: 'Invalid Deezer share URL' };

        let playlistId = extractPlaylistId(parsed);
        let resolvedUrl = parsed.href;

        if (!playlistId && (host === 'link.deezer.com' || host === 'deezer.page.link')) {
            const { error, res } = await fetchHtml(parsed, {}, { allowedRedirectHosts: isDeezerHost });
            if (error) return { error: `Deezer short link request failed: ${error}` };
            const resolved = normalizeUrl(res?.url || '');
            if (!resolved || !isDeezerHost(resolved.hostname)) {
                return { error: 'Deezer short link resolved to an unexpected host' };
            }
            resolvedUrl = resolved.href;
            playlistId = extractPlaylistId(resolved);
        }

        if (!playlistId) {
            return { error: 'Only Deezer playlist share links expose a creator identity' };
        }

        const { error, html } = await fetchHtml(`https://api.deezer.com/playlist/${encodeURIComponent(playlistId)}`, {
            Accept: 'application/json',
        }, { allowedRedirectHosts: ['api.deezer.com'] });
        if (error) return { error: `Deezer API request failed: ${error}` };

        const playlist = JSON.parse(html);
        if (playlist.error || !playlist.creator?.id) {
            return { error: playlist.error?.message || 'Deezer playlist does not expose creator metadata' };
        }

        let user = null;
        const userRes = await fetchHtml(`https://api.deezer.com/user/${encodeURIComponent(playlist.creator.id)}`, {
            Accept: 'application/json',
        }, { allowedRedirectHosts: ['api.deezer.com'] });
        if (!userRes.error && userRes.html) {
            try { user = JSON.parse(userRes.html); } catch {}
        }

        const countryCode = user?.country ? String(user.country).toUpperCase() : null;
        return {
            data: compactData({
                user_id: String(playlist.creator.id),
                name: user?.name || playlist.creator.name,
                profile_url: user?.link || `https://www.deezer.com/profile/${playlist.creator.id}`,
                avatar_url: user?.picture_xl || user?.picture_big || user?.picture_medium,
                country: countryCode ? (COUNTRY_CODES[countryCode] || countryCode) : null,
                share_id: playlistId,
                title: playlist.title,
                share_type: 'playlist',
                resolved_url: resolvedUrl !== parsed.href ? resolvedUrl : null,
                share_url: `https://www.deezer.com/playlist/${playlistId}`,
            }),
        };
    } catch (err) {
        return { error: err.message };
    }
}
