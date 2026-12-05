// Vimeo shared video analyzer
// Uses Vimeo's public player config and oEmbed endpoints to reveal the video owner's
// numeric ID, display name, profile URL, and portrait avatar.

import { compactData, fetchHtml, normalizeUrl } from './_helpers.js';

const VIMEO_HOSTS = new Set(['vimeo.com', 'www.vimeo.com', 'player.vimeo.com']);

export default async function vimeo(url) {
    try {
        const parsed = normalizeUrl(url, 'https://vimeo.com');
        const host = parsed?.hostname.toLowerCase();
        if (!parsed || !VIMEO_HOSTS.has(host)) return { error: 'Invalid Vimeo video URL' };

        const match = host === 'player.vimeo.com'
            ? parsed.pathname.match(/^\/video\/(\d{4,15})\/?$/i)
            : parsed.pathname.match(/^\/(?:channels\/[^/]+\/|groups\/[^/]+\/videos\/|ondemand\/[^/]+\/)?(\d{4,15})(?:\/[a-f0-9]+)?\/?$/i);
        if (!match) return { error: 'Only Vimeo video share URLs are supported' };

        const videoId = match[1];
        const canonical = `https://vimeo.com/${videoId}`;

        const [cfgRes, oembedRes] = await Promise.all([
            fetchHtml(`https://player.vimeo.com/video/${encodeURIComponent(videoId)}/config`, {
                Accept: 'application/json',
                Referer: 'https://vimeo.com/',
            }, { allowedRedirectHosts: ['player.vimeo.com'] }),
            fetchHtml(`https://vimeo.com/api/oembed.json?url=${encodeURIComponent(canonical)}`, {
                Accept: 'application/json',
            }, { allowedRedirectHosts: ['vimeo.com', 'www.vimeo.com'] }),
        ]);

        let cfg = null;
        let oembed = null;
        if (!cfgRes.error && cfgRes.html) { try { cfg = JSON.parse(cfgRes.html); } catch {} }
        if (!oembedRes.error && oembedRes.html) { try { oembed = JSON.parse(oembedRes.html); } catch {} }

        const owner = cfg?.video?.owner || {};
        const authorUrl = owner.url || oembed?.author_url || null;
        const username = authorUrl?.match(/^https?:\/\/(?:www\.)?vimeo\.com\/([^/?#]+)/i)?.[1] || null;
        const name = owner.name || oembed?.author_name || null;
        const userId = owner.id != null ? String(owner.id) : null;
        const avatar = owner.img_2x || owner.img || null;

        if (!userId && !name && !username) {
            return { error: 'Vimeo video does not expose public owner metadata' };
        }

        return {
            data: compactData({
                user_id: userId,
                username: username && !/^user\d+$/i.test(username) ? username : null,
                name,
                profile_url: authorUrl,
                avatar_url: avatar,
                title: cfg?.video?.title || oembed?.title,
                share_id: videoId,
                share_type: 'video-share',
                share_url: canonical,
            }),
        };
    } catch (err) {
        return { error: err.message };
    }
}
