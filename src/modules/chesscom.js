// Chess.com profile and player share link analyzer
// Queries Chess.com's public Published-Data API for player ID, name, avatar, and join date.

import { compactData, fetchHtml, looksLikeReservedSlug, normalizeUrl } from './_helpers.js';

const CHESS_HOSTS = new Set(['chess.com', 'www.chess.com']);

export default async function chesscom(url) {
    try {
        const parsed = normalizeUrl(url, 'https://www.chess.com');
        if (!parsed || !CHESS_HOSTS.has(parsed.hostname.toLowerCase())) {
            return { error: 'Invalid Chess.com URL' };
        }

        const match = parsed.pathname.match(/^\/member\/([A-Za-z0-9_-]{2,32})\/?$/i);
        if (!match || looksLikeReservedSlug(match[1])) {
            return { error: 'Only Chess.com /member/<username> URLs are supported' };
        }

        const username = match[1].toLowerCase();
        const { error, html } = await fetchHtml(`https://api.chess.com/pub/player/${encodeURIComponent(username)}`, {
            'User-Agent': 'OSAINT/2.1 (+https://github.com/saintordevil/OSAINT)',
            'Accept': 'application/json',
        }, { allowedRedirectHosts: ['api.chess.com'] });
        if (error) return { error: `Chess.com API request failed: ${error}` };

        const player = JSON.parse(html);
        if (!player?.player_id && !player?.username) {
            return { error: 'Chess.com player profile not found' };
        }

        return {
            data: compactData({
                user_id: player.player_id != null ? String(player.player_id) : null,
                username: player.username,
                name: player.name,
                profile_url: player.url || `https://www.chess.com/member/${encodeURIComponent(player.username || username)}`,
                avatar_url: player.avatar,
                verified: player.verified,
                follower_count: player.followers,
                created_at: typeof player.joined === 'number' ? new Date(player.joined * 1000).toISOString().replace('T', ' ').slice(0, 19) : null,
                share_type: 'player-profile',
            }),
        };
    } catch (err) {
        return { error: err.message };
    }
}
