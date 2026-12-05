// GitHub Gist share link analyzer
// Resolves opaque Gist IDs via GitHub's public REST API to expose owner metadata.

import { compactData, fetchHtml, normalizeUrl, pathParts } from './_helpers.js';

const GIST_HOSTS = new Set(['gist.github.com']);

export default async function githubgist(url) {
    try {
        const parsed = normalizeUrl(url, 'https://gist.github.com');
        if (!parsed || !GIST_HOSTS.has(parsed.hostname.toLowerCase())) {
            return { error: 'Invalid GitHub Gist URL' };
        }

        const parts = pathParts(parsed);
        let gistId = null;
        if (parts.length === 1 && /^[a-f0-9]{1,40}$/i.test(parts[0])) {
            gistId = parts[0];
        } else if (parts.length >= 2 && /^[a-f0-9]{1,40}$/i.test(parts[1])) {
            gistId = parts[1];
        }
        if (!gistId) return { error: 'Invalid GitHub Gist share URL' };

        const { error, html } = await fetchHtml(`https://api.github.com/gists/${encodeURIComponent(gistId)}`, {
            Accept: 'application/vnd.github+json',
            'User-Agent': 'OSAINT/2.1',
        }, { allowedRedirectHosts: ['api.github.com'] });
        if (error) return { error: `GitHub Gist API request failed: ${error}` };

        const gist = JSON.parse(html);
        const owner = gist?.owner;
        if (!owner || (!owner.login && !owner.id)) {
            return { error: 'GitHub Gist does not expose an owner account (may be an anonymous gist)' };
        }

        return {
            data: compactData({
                user_id: owner.id != null ? String(owner.id) : null,
                username: owner.login,
                profile_url: owner.html_url || (owner.login ? `https://github.com/${owner.login}` : null),
                avatar_url: owner.avatar_url,
                created_at: gist.created_at ? String(gist.created_at).replace('T', ' ').slice(0, 19) : null,
                share_id: gist.id || gistId,
                share_type: 'gist',
                share_url: gist.html_url || parsed.toString(),
            }),
        };
    } catch (err) {
        return { error: err.message };
    }
}
