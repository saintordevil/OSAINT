// Mixcloud shared mix analyzer
// Queries Mixcloud's public API to extract creator username, display name, profile URL, and 600px avatar.

import { compactData, fetchHtml, looksLikeReservedSlug, normalizeUrl, pathParts } from './_helpers.js';

const MIXCLOUD_HOSTS = new Set(['mixcloud.com', 'www.mixcloud.com', 'm.mixcloud.com']);

export default async function mixcloud(url) {
    try {
        const parsed = normalizeUrl(url, 'https://www.mixcloud.com');
        if (!parsed || !MIXCLOUD_HOSTS.has(parsed.hostname.toLowerCase())) {
            return { error: 'Invalid Mixcloud share URL' };
        }

        const parts = pathParts(parsed);
        if (parts.length < 2 || looksLikeReservedSlug(parts[0]) || /^(?:discover|live|categories|upload|pro|select|creators)$/i.test(parts[0])) {
            return { error: 'Only Mixcloud /<user>/<mix-slug> share URLs are supported' };
        }

        const apiUrl = `https://api.mixcloud.com/${encodeURIComponent(parts[0])}/${encodeURIComponent(parts[1])}/`;
        const { error, html } = await fetchHtml(apiUrl, { Accept: 'application/json' }, { allowedRedirectHosts: ['api.mixcloud.com'] });
        if (error) return { error: `Mixcloud API request failed: ${error}` };

        const json = JSON.parse(html);
        const user = json?.user;
        if (!user || (!user.username && !user.name)) {
            return { error: 'Mixcloud mix does not expose creator metadata' };
        }

        const pics = user.pictures || {};
        return {
            data: compactData({
                username: user.username,
                name: user.name,
                profile_url: user.url || `https://www.mixcloud.com/${encodeURIComponent(user.username)}/`,
                avatar_url: pics.extra_large || pics['640wx640h'] || pics.large || pics.medium,
                title: json.name,
                created_at: json.created_time ? String(json.created_time).replace('T', ' ').slice(0, 19) : null,
                share_type: 'mix-share',
                share_url: json.url || parsed.toString(),
            }),
        };
    } catch (err) {
        return { error: err.message };
    }
}
