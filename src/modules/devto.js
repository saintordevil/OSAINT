// DEV Community (dev.to) shared article analyzer
// Queries DEV's public Forem articles API to reveal author user ID, username, name, avatar, and socials.

import { compactData, fetchHtml, looksLikeReservedSlug, normalizeUrl, pathParts } from './_helpers.js';

const DEVTO_HOSTS = new Set(['dev.to', 'www.dev.to']);

export default async function devto(url) {
    try {
        const parsed = normalizeUrl(url, 'https://dev.to');
        if (!parsed || !DEVTO_HOSTS.has(parsed.hostname.toLowerCase())) {
            return { error: 'Invalid DEV Community URL' };
        }

        const parts = pathParts(parsed);
        if (parts.length !== 2 || looksLikeReservedSlug(parts[0]) || /^(?:t|top|latest|tags|podcasts|listings|videos|readinglist|notifications|new|enter|signout_confirm)$/i.test(parts[0])) {
            return { error: 'Only DEV Community /<user>/<article-slug> URLs are supported' };
        }

        const [authorSlug, articleSlug] = parts;
        const { error, html } = await fetchHtml(
            `https://dev.to/api/articles/${encodeURIComponent(authorSlug)}/${encodeURIComponent(articleSlug)}`,
            { Accept: 'application/json', 'User-Agent': 'OSAINT/2.1' },
            { allowedRedirectHosts: ['dev.to', 'www.dev.to'] },
        );
        if (error) return { error: `DEV Community API request failed: ${error}` };

        const article = JSON.parse(html);
        const user = article?.user;
        if (!user || (!user.user_id && !user.username && !user.name)) {
            return { error: 'DEV Community article does not expose author metadata' };
        }

        return {
            data: compactData({
                user_id: user.user_id != null ? String(user.user_id) : null,
                username: user.username,
                name: user.name,
                profile_url: user.username ? `https://dev.to/${encodeURIComponent(user.username)}` : null,
                avatar_url: user.profile_image || user.profile_image_90,
                twitter: user.twitter_username,
                website: user.website_url,
                title: article.title,
                share_id: article.id != null ? String(article.id) : null,
                share_type: 'article-share',
                share_url: article.url || parsed.toString(),
            }),
        };
    } catch (err) {
        return { error: err.message };
    }
}
