// CodeSandbox shared sandbox analyzer
// Queries CodeSandbox's public v1 sandbox API to reveal creator ID, username, name, and avatar.

import { compactData, fetchHtml, normalizeUrl } from './_helpers.js';

const CSB_HOSTS = new Set(['codesandbox.io', 'www.codesandbox.io']);

export default async function codesandbox(url) {
    try {
        const parsed = normalizeUrl(url, 'https://codesandbox.io');
        if (!parsed || !CSB_HOSTS.has(parsed.hostname.toLowerCase())) {
            return { error: 'Invalid CodeSandbox share URL' };
        }

        const match = parsed.pathname.match(/^\/(?:s|embed|p\/sandbox|p\/devbox)\/([A-Za-z0-9_-]{3,80})\/?$/i);
        if (!match) return { error: 'Only CodeSandbox /s/<id> and /p/sandbox/<id> share URLs are supported' };

        const rawSlug = match[1];
        const { error, html } = await fetchHtml(`https://codesandbox.io/api/v1/sandboxes/${encodeURIComponent(rawSlug)}`, {
            Accept: 'application/json',
        }, { allowedRedirectHosts: ['codesandbox.io', 'www.codesandbox.io'] });
        if (error) return { error: `CodeSandbox API request failed: ${error}` };

        const json = JSON.parse(html);
        const sandbox = json?.data;
        const author = sandbox?.author;
        if (!author || (!author.id && !author.username && !author.name)) {
            return { error: 'CodeSandbox link does not expose an author account' };
        }

        return {
            data: compactData({
                user_id: author.id,
                username: author.username,
                name: author.name,
                profile_url: author.username ? `https://codesandbox.io/u/${encodeURIComponent(author.username)}` : null,
                avatar_url: author.avatar_url,
                title: sandbox.title,
                share_id: sandbox.id || rawSlug,
                share_type: 'sandbox-share',
                share_url: parsed.toString(),
            }),
        };
    } catch (err) {
        return { error: err.message };
    }
}
