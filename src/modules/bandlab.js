// BandLab shared post analyzer
// Queries BandLab's public v1.3 posts API to expose creator UUID, username, display name, and avatar.

import { compactData, fetchHtml, normalizeUrl } from './_helpers.js';

const BANDLAB_HOSTS = new Set(['bandlab.com', 'www.bandlab.com']);

export default async function bandlab(url) {
    try {
        const parsed = normalizeUrl(url, 'https://www.bandlab.com');
        if (!parsed || !BANDLAB_HOSTS.has(parsed.hostname.toLowerCase())) {
            return { error: 'Invalid BandLab share URL' };
        }

        const match = parsed.pathname.match(/^\/post\/([a-f0-9-]{36})\/?$/i);
        if (!match) return { error: 'Only BandLab /post/<uuid> share URLs are supported' };

        const postId = match[1];
        const { error, html } = await fetchHtml(`https://www.bandlab.com/api/v1.3/posts/${encodeURIComponent(postId)}`, {
            Accept: 'application/json',
        }, { allowedRedirectHosts: ['bandlab.com', 'www.bandlab.com'] });
        if (error) return { error: `BandLab API request failed: ${error}` };

        const post = JSON.parse(html);
        const creator = post?.creator;
        if (!creator || (!creator.id && !creator.username && !creator.name)) {
            return { error: 'BandLab post does not expose creator metadata' };
        }

        const picBase = creator.picture?.url || null;
        const avatar = picBase ? (picBase.endsWith('/') ? `${picBase}300x300` : picBase) : null;

        return {
            data: compactData({
                user_id: creator.id,
                username: creator.username,
                name: creator.name,
                profile_url: creator.username ? `https://www.bandlab.com/${encodeURIComponent(creator.username)}` : null,
                avatar_url: avatar,
                created_at: post.createdOn ? String(post.createdOn).replace('T', ' ').slice(0, 19) : null,
                share_id: post.id || postId,
                share_type: 'post-share',
                share_url: parsed.toString(),
            }),
        };
    } catch (err) {
        return { error: err.message };
    }
}
