// Flickr short link (flic.kr/p/<base58>) and photo share link analyzer
// Decodes flic.kr Base58 photo IDs offline, resolves author via Flickr oEmbed,
// and enriches NSID, real name, and avatar from the public profile page.

import { cleanText, compactData, extractMeta, fetchHtml, normalizeUrl } from './_helpers.js';

const FLICKR_HOSTS = new Set(['flic.kr', 'www.flic.kr', 'flickr.com', 'www.flickr.com']);
const BASE58 = '123456789abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';

function isFlickrHost(hostname) {
    return FLICKR_HOSTS.has(String(hostname || '').toLowerCase());
}

export function decodeFlickrBase58(shortId) {
    if (!shortId || !/^[1-9a-km-zA-HJ-NP-Z]{2,20}$/.test(shortId)) return null;
    let value = 0n;
    for (const ch of shortId) {
        const idx = BASE58.indexOf(ch);
        if (idx < 0) return null;
        value = value * 58n + BigInt(idx);
    }
    return value > 0n ? value.toString() : null;
}

export default async function flickr(url) {
    try {
        const parsed = normalizeUrl(url, 'https://flic.kr');
        const host = parsed?.hostname.toLowerCase();
        if (!parsed || !isFlickrHost(host)) return { error: 'Invalid Flickr share URL' };

        let photoId = null;
        let shareType = 'photo-share';

        if (host === 'flic.kr' || host === 'www.flic.kr') {
            const match = parsed.pathname.match(/^\/p\/([1-9a-km-zA-HJ-NP-Z]{2,20})\/?$/);
            if (!match) return { error: 'Only flic.kr/p/<shortId> photo share URLs are supported' };
            photoId = decodeFlickrBase58(match[1]);
            shareType = 'short-photo-share';
        } else {
            const match = parsed.pathname.match(/^\/photos\/([^/]+)\/(\d{4,20})(?:\/|$)/i);
            if (!match) return { error: 'Only Flickr photo share URLs (/photos/<user>/<id>) are supported' };
            photoId = match[2];
        }

        if (!photoId) return { error: 'Could not decode Flickr photo ID' };

        const oembedUrl = `https://www.flickr.com/services/oembed/?format=json&url=${encodeURIComponent(parsed.toString())}`;
        const { error, html } = await fetchHtml(oembedUrl, { Accept: 'application/json' }, { allowedRedirectHosts: isFlickrHost });
        if (error) return { error: `Flickr oEmbed request failed: ${error}` };

        const oembed = JSON.parse(html);
        if (!oembed?.author_url && !oembed?.author_name) {
            return { error: 'Flickr oEmbed did not expose photographer metadata' };
        }

        let nsid = null;
        let realname = null;
        let username = oembed.author_name ? cleanText(oembed.author_name) : null;
        let avatarUrl = null;

        if (oembed.author_url) {
            const profileRes = await fetchHtml(oembed.author_url, {}, { allowedRedirectHosts: isFlickrHost });
            if (!profileRes.error && profileRes.html) {
                nsid = profileRes.html.match(/"nsid":"(\d+@N\d+)"/)?.[1] || null;
                realname = profileRes.html.match(/"realname":"([^"]+)"/)?.[1] || null;
                username = profileRes.html.match(/"username":"([^"]+)"/)?.[1] || username;
                avatarUrl = extractMeta(profileRes.html, 'og:image');
            }
        }

        return {
            data: compactData({
                user_id: nsid,
                username,
                name: realname || username,
                profile_url: oembed.author_url,
                avatar_url: avatarUrl,
                title: oembed.title ? cleanText(oembed.title) : null,
                share_id: photoId,
                share_type: shareType,
                share_url: parsed.toString(),
            }),
        };
    } catch (err) {
        return { error: err.message };
    }
}
