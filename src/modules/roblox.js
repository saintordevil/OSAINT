// Roblox game, group, and user share link analyzer
// Resolves Roblox experience, group, or profile URLs via Roblox's public REST APIs
// to return creator user ID, username, display name, join date, and avatar headshot.

import { compactData, fetchHtml, normalizeUrl } from './_helpers.js';

const ROBLOX_HOSTS = new Set(['roblox.com', 'www.roblox.com', 'web.roblox.com']);

async function fetchJson(url, host) {
    const { error, html } = await fetchHtml(url, { Accept: 'application/json' }, { allowedRedirectHosts: [host] });
    if (error || !html) return null;
    try { return JSON.parse(html); } catch { return null; }
}

async function fetchAvatar(userId) {
    const thumb = await fetchJson(
        `https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${encodeURIComponent(userId)}&size=420x420&format=Png&isCircular=false`,
        'thumbnails.roblox.com',
    );
    return thumb?.data?.[0]?.imageUrl || null;
}

export default async function roblox(url) {
    try {
        const parsed = normalizeUrl(url, 'https://www.roblox.com');
        if (!parsed || !ROBLOX_HOSTS.has(parsed.hostname.toLowerCase())) {
            return { error: 'Invalid Roblox URL' };
        }

        const gameMatch = parsed.pathname.match(/^\/games\/(\d{1,15})(?:\/|$)/i);
        const groupMatch = parsed.pathname.match(/^\/(?:groups|communities)\/(\d{1,15})(?:\/|$)/i);
        const userMatch = parsed.pathname.match(/^\/users\/(\d{1,15})\/profile\/?$/i);

        let userId = null;
        let shareType = null;
        let shareId = null;
        let title = null;
        let identityRole = 'creator_account';

        if (userMatch) {
            userId = userMatch[1];
            shareId = userMatch[1];
            shareType = 'user-profile';
            identityRole = 'profile_target';
        } else if (gameMatch) {
            shareId = gameMatch[1];
            shareType = 'experience';
            const uni = await fetchJson(`https://apis.roblox.com/universes/v1/places/${encodeURIComponent(shareId)}/universe`, 'apis.roblox.com');
            if (!uni?.universeId) return { error: 'Could not resolve Roblox place to a universe' };
            const games = await fetchJson(`https://games.roblox.com/v1/games?universeIds=${encodeURIComponent(uni.universeId)}`, 'games.roblox.com');
            const game = games?.data?.[0];
            if (!game?.creator) return { error: 'Roblox experience does not expose creator metadata' };
            title = game.name;
            if (game.creator.type === 'Group') {
                const grp = await fetchJson(`https://groups.roblox.com/v1/groups/${encodeURIComponent(game.creator.id)}`, 'groups.roblox.com');
                userId = grp?.owner?.userId ? String(grp.owner.userId) : null;
            } else {
                userId = game.creator.id ? String(game.creator.id) : null;
            }
        } else if (groupMatch) {
            shareId = groupMatch[1];
            shareType = 'group';
            const grp = await fetchJson(`https://groups.roblox.com/v1/groups/${encodeURIComponent(shareId)}`, 'groups.roblox.com');
            if (!grp?.owner?.userId) return { error: 'Roblox group has no public owner account' };
            title = grp.name;
            userId = String(grp.owner.userId);
        } else {
            return { error: 'Only Roblox /games/<id>, /groups/<id>, /communities/<id>, and /users/<id>/profile URLs are supported' };
        }

        if (!userId) return { error: 'Could not resolve Roblox creator user ID' };

        const [user, avatarUrl] = await Promise.all([
            fetchJson(`https://users.roblox.com/v1/users/${encodeURIComponent(userId)}`, 'users.roblox.com'),
            fetchAvatar(userId),
        ]);
        if (!user?.id && !user?.name) return { error: 'Roblox user profile lookup failed' };

        return {
            data: compactData({
                user_id: String(user.id || userId),
                username: user.name,
                name: user.displayName,
                profile_url: `https://www.roblox.com/users/${user.id || userId}/profile`,
                avatar_url: avatarUrl,
                created_at: user.created ? String(user.created).replace('T', ' ').slice(0, 19) : null,
                verified: user.hasVerifiedBadge,
                title,
                share_id: shareId,
                share_type: shareType,
                identity_role: identityRole,
                share_url: parsed.toString(),
            }),
        };
    } catch (err) {
        return { error: err.message };
    }
}
