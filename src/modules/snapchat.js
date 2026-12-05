// Snapchat share and add-friend link analyzer
// Supports snapchat.com/add/<user>, t.snapchat.com/<code>, and snapchat.com/t/<code>.
// Extracts username, display name, and bitmoji/avatar or snapcode from __NEXT_DATA__.

import { compactData, fetchHtml, looksLikeReservedSlug, normalizeUrl, pathParts } from './_helpers.js';

const SNAPCHAT_HOSTS = new Set(['snapchat.com', 'www.snapchat.com', 't.snapchat.com', 'story.snapchat.com']);

function isSnapchatHost(hostname) {
    return SNAPCHAT_HOSTS.has(String(hostname || '').toLowerCase());
}

function extractNextData(html) {
    const match = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
    if (!match) return null;
    try { return JSON.parse(match[1]); } catch { return null; }
}

export default async function snapchat(url) {
    try {
        const parsed = normalizeUrl(url, 'https://www.snapchat.com');
        const host = parsed?.hostname.toLowerCase();
        if (!parsed || !isSnapchatHost(host)) return { error: 'Invalid Snapchat share URL' };

        const parts = pathParts(parsed);
        const isShort = host === 't.snapchat.com' || parts[0] === 't';
        const isAdd = parts[0] === 'add' && /^[A-Za-z0-9._-]{3,32}$/.test(parts[1] || '') && !looksLikeReservedSlug(parts[1]);

        if (!isShort && !isAdd) {
            return { error: 'Only Snapchat /add/<user> and /t/<code> share links are supported' };
        }

        const { error, res, html } = await fetchHtml(parsed, {}, { allowedRedirectHosts: isSnapchatHost });
        if (error) return { error: `Snapchat request failed: ${error}` };

        const nextData = extractNextData(html);
        const userProfile = nextData?.props?.pageProps?.userProfile;
        const info = userProfile?.publicProfileInfo || userProfile?.userInfo;
        const username = info?.username || (isAdd ? parts[1] : null);
        const displayName = info?.title || info?.displayName || null;
        const avatar = info?.profilePictureUrl
            || info?.squareHeroImageUrl
            || info?.bitmoji3d?.avatarImage?.url
            || info?.snapcodeImageUrl
            || null;

        if (!username && !displayName) {
            return { error: 'Snapchat share link does not expose public profile metadata' };
        }

        return {
            data: compactData({
                username,
                name: displayName,
                profile_url: username ? `https://www.snapchat.com/add/${encodeURIComponent(username)}` : null,
                avatar_url: avatar,
                bio: info?.bio,
                share_type: isShort ? 'short-share' : 'add-link',
                resolved_url: res?.url && res.url !== parsed.href ? res.url : null,
            }),
        };
    } catch (err) {
        return { error: err.message };
    }
}
