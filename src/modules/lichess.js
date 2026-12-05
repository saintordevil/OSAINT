// Lichess shared game and profile analyzer
// Supports lichess.org/<8-char-gameId> and lichess.org/@/<username> via Lichess's public API.

import { compactData, fetchHtml, normalizeUrl } from './_helpers.js';

const LICHESS_HOSTS = new Set(['lichess.org', 'www.lichess.org']);
const RESERVED = new Set([
    'about', 'analysis', 'blog', 'broadcast', 'coach', 'contact', 'donate', 'editor',
    'faq', 'forum', 'games', 'inbox', 'learn', 'login', 'logout', 'mobile', 'paste',
    'patron', 'player', 'practice', 'privacy', 'puzzles', 'qa', 'signup', 'simul',
    'source', 'streamer', 'study', 'swiss', 'team', 'terms', 'timeline', 'tournament',
    'training', 'tv', 'video',
]);

export default async function lichess(url) {
    try {
        const parsed = normalizeUrl(url, 'https://lichess.org');
        if (!parsed || !LICHESS_HOSTS.has(parsed.hostname.toLowerCase())) {
            return { error: 'Invalid Lichess URL' };
        }

        const userMatch = parsed.pathname.match(/^\/@\/([A-Za-z0-9_-]{2,30})\/?$/i);
        if (userMatch) {
            const { error, html } = await fetchHtml(`https://lichess.org/api/user/${encodeURIComponent(userMatch[1])}`, {
                Accept: 'application/json',
            }, { allowedRedirectHosts: ['lichess.org', 'www.lichess.org'] });
            if (error) return { error: `Lichess user API failed: ${error}` };

            const user = JSON.parse(html);
            if (!user?.id && !user?.username) return { error: 'Lichess user not found' };

            return {
                data: compactData({
                    user_id: user.id,
                    username: user.username,
                    name: [user.profile?.firstName, user.profile?.lastName].filter(Boolean).join(' ') || null,
                    profile_url: user.url || `https://lichess.org/@/${user.username}`,
                    country: user.profile?.flag || user.profile?.country,
                    created_at: typeof user.createdAt === 'number' ? new Date(user.createdAt).toISOString().replace('T', ' ').slice(0, 19) : null,
                    share_type: 'user-profile',
                    identity_role: 'profile_target',
                }),
            };
        }

        const gameMatch = parsed.pathname.match(/^\/([A-Za-z0-9]{8})(?:[A-Za-z0-9]{4})?(?:\/(?:white|black))?\/?$/i);
        if (!gameMatch || RESERVED.has(gameMatch[1].toLowerCase())) {
            return { error: 'Only Lichess game share links (/<8-char-id>) and /@/<user> profiles are supported' };
        }

        const gameId = gameMatch[1];
        const { error, html } = await fetchHtml(`https://lichess.org/game/export/${encodeURIComponent(gameId)}`, {
            Accept: 'application/json',
        }, { allowedRedirectHosts: ['lichess.org', 'www.lichess.org'] });
        if (error) return { error: `Lichess game API failed: ${error}` };

        const game = JSON.parse(html);
        const side = parsed.pathname.toLowerCase().endsWith('/black') ? 'black' : 'white';
        const primary = game?.players?.[side]?.user || game?.players?.white?.user || game?.players?.black?.user;
        if (!primary?.id && !primary?.name) {
            return { error: 'Lichess game has no registered player accounts' };
        }

        return {
            data: compactData({
                user_id: primary.id,
                username: primary.name,
                profile_url: `https://lichess.org/@/${primary.name || primary.id}`,
                created_at: typeof game.createdAt === 'number' ? new Date(game.createdAt).toISOString().replace('T', ' ').slice(0, 19) : null,
                share_id: game.id || gameId,
                share_type: 'game-share',
                share_url: `https://lichess.org/${game.id || gameId}`,
            }),
        };
    } catch (err) {
        return { error: err.message };
    }
}
