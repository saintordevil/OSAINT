// Modrinth shared project analyzer
// Resolves mod, plugin, modpack, resourcepack, shader, and datapack share links
// via Modrinth's public v2 API to reveal the project owner's ID, username, name, and avatar.

import { compactData, fetchHtml, normalizeUrl } from './_helpers.js';

const MODRINTH_HOSTS = new Set(['modrinth.com', 'www.modrinth.com']);

export default async function modrinth(url) {
    try {
        const parsed = normalizeUrl(url, 'https://modrinth.com');
        if (!parsed || !MODRINTH_HOSTS.has(parsed.hostname.toLowerCase())) {
            return { error: 'Invalid Modrinth project URL' };
        }

        const match = parsed.pathname.match(/^\/(?:mod|plugin|resourcepack|shader|modpack|datapack|project)\/([A-Za-z0-9_.-]{2,80})(?:\/.*)?$/i);
        if (!match) return { error: 'Only Modrinth project share URLs are supported' };

        const slug = match[1];
        const headers = { Accept: 'application/json', 'User-Agent': 'OSAINT/2.1 (+https://github.com/saintordevil/OSAINT)' };
        const [projRes, memRes] = await Promise.all([
            fetchHtml(`https://api.modrinth.com/v2/project/${encodeURIComponent(slug)}`, headers, { allowedRedirectHosts: ['api.modrinth.com'] }),
            fetchHtml(`https://api.modrinth.com/v2/project/${encodeURIComponent(slug)}/members`, headers, { allowedRedirectHosts: ['api.modrinth.com'] }),
        ]);
        if (memRes.error) return { error: `Modrinth API request failed: ${memRes.error}` };

        const members = JSON.parse(memRes.html);
        const ownerEntry = Array.isArray(members)
            ? (members.find(m => /^owner$/i.test(m?.role || '')) || members[0])
            : null;
        const user = ownerEntry?.user;
        if (!user || (!user.id && !user.username)) {
            return { error: 'Modrinth project does not expose team member identity data' };
        }

        let proj = null;
        if (!projRes.error && projRes.html) { try { proj = JSON.parse(projRes.html); } catch {} }

        return {
            data: compactData({
                user_id: user.id,
                username: user.username,
                name: user.name || user.username,
                profile_url: user.username ? `https://modrinth.com/user/${encodeURIComponent(user.username)}` : null,
                avatar_url: user.avatar_url,
                created_at: user.created ? String(user.created).replace('T', ' ').slice(0, 19) : null,
                title: proj?.title,
                share_id: proj?.id || slug,
                share_type: 'project-share',
                share_url: parsed.toString(),
            }),
        };
    } catch (err) {
        return { error: err.message };
    }
}
