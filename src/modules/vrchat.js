// VRChat shared world analyzer
// Queries VRChat's public world endpoint to reveal world author ID, name, icon, and creation date.

import { compactData, fetchHtml, normalizeUrl } from './_helpers.js';

const VRCHAT_HOSTS = new Set(['vrchat.com', 'www.vrchat.com']);

export default async function vrchat(url) {
    try {
        const parsed = normalizeUrl(url, 'https://vrchat.com');
        if (!parsed || !VRCHAT_HOSTS.has(parsed.hostname.toLowerCase())) {
            return { error: 'Invalid VRChat share URL' };
        }

        const match = parsed.pathname.match(/^\/home\/(?:world|launch)\/(wrld_[a-f0-9-]{36})\/?$/i);
        const queryWorld = parsed.searchParams.get('worldId');
        const worldId = match?.[1] || (queryWorld && /^wrld_[a-f0-9-]{36}$/i.test(queryWorld) ? queryWorld : null);
        if (!worldId) return { error: 'Only VRChat /home/world/wrld_<uuid> share links are supported' };

        const { error, html } = await fetchHtml(`https://vrchat.com/api/1/worlds/${encodeURIComponent(worldId)}`, {
            'User-Agent': 'OSAINT/2.1 (+https://github.com/saintordevil/OSAINT)',
            'Accept': 'application/json',
        }, { allowedRedirectHosts: ['vrchat.com', 'www.vrchat.com', 'api.vrchat.cloud'] });
        if (error) return { error: `VRChat API request failed: ${error}` };

        const world = JSON.parse(html);
        if (!world?.authorId && !world?.authorName) {
            return { error: 'VRChat world does not expose author identity data' };
        }

        return {
            data: compactData({
                user_id: world.authorId,
                username: world.authorName,
                name: world.authorName,
                profile_url: world.authorId ? `https://vrchat.com/home/user/${encodeURIComponent(world.authorId)}` : null,
                avatar_url: world.authorIconUrl,
                title: world.name,
                created_at: world.created_at ? String(world.created_at).replace('T', ' ').slice(0, 19) : null,
                share_id: world.id || worldId,
                share_type: 'world-share',
                share_url: `https://vrchat.com/home/world/${worldId}`,
            }),
        };
    } catch (err) {
        return { error: err.message };
    }
}
