// YouTube share link parser:
// 1. Clips (/clip/Ugkx...): identifies the person who created the clip artifact (clip_creator).
// 2. Shared user playlists (/playlist?list=PL...): identifies the playlist curator (playlist_owner).
// 3. Community posts (/post/Ugkx...): identifies the post author from opaque post ID (post_author).
// Ordinary watch, Shorts, and `si` tokens remain explicitly unsupported.

import { cleanText, compactData, extractJsonObjects, extractMeta, fetchHtml, normalizeUrl } from './_helpers.js';

const YOUTUBE_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be']);

export function youtubeUnsupportedReason(parsed) {
    const host = parsed?.hostname?.toLowerCase();
    if (!YOUTUBE_HOSTS.has(host)) return null;
    const hasSi = parsed.searchParams?.has('si');
    const hasIs = parsed.searchParams?.has('is');
    if (hasSi || hasIs) {
        const param = hasIs ? 'is=' : 'si=';
        return `YouTube ${param} video share tokens are opaque 96-bit server-side tracking IDs that do not expose sharer data publicly. `
            + 'Supported YouTube identity links: Clips (/clip/Ugkx...), User Playlists (list=PL... including watch/youtu.be?list=PL...), and Community Posts (/post/Ugkx... or ?lb=Ugkx...).';
    }
    return 'YouTube URL recognized, but standard video/Shorts links do not expose sharer data publicly. '
        + 'Supported YouTube identity links: Clips (/clip/Ugkx...), User Playlists (list=PL...), and Community Posts (/post/Ugkx... or ?lb=Ugkx...).';
}

function isYoutubeHost(hostname) {
    return YOUTUBE_HOSTS.has(String(hostname || '').toLowerCase());
}

function textValue(value) {
    if (!value || typeof value !== 'object') return null;
    if (typeof value.simpleText === 'string') return cleanText(value.simpleText);
    if (Array.isArray(value.runs)) {
        const text = value.runs.map(run => run?.text || '').join('');
        return cleanText(text) || null;
    }
    return null;
}

function selectLargestThumbnail(thumbnails) {
    if (!Array.isArray(thumbnails)) return null;
    const picked = thumbnails
        .filter(item => typeof item?.url === 'string')
        .sort((a, b) => (Number(b.width || 0) * Number(b.height || 0)) - (Number(a.width || 0) * Number(a.height || 0)))[0]?.url || null;
    return picked?.startsWith('//') ? `https:${picked}` : picked;
}

function selectAvatar(renderer) {
    return selectLargestThumbnail(renderer?.authorAvatar?.thumbnails);
}

function splitCreatedText(value) {
    const text = cleanText(value || '');
    const parts = text.split(/\s+(?:\u00b7|\u00c2\u00b7)\s+/).filter(Boolean);
    if (parts.length >= 2 && /views?$/i.test(parts[0])) {
        return { viewCount: parts[0], createdText: parts.slice(1).join(' \u00b7 ') };
    }
    return { createdText: text || null, viewCount: null };
}

function parseHandle(canonicalBaseUrl) {
    const match = String(canonicalBaseUrl || '').match(/^\/@([^/?#]+)/);
    return match ? `@${decodeURIComponent(match[1])}` : null;
}

async function parseClip(parsed) {
    const clipId = parsed.pathname.split('/').filter(Boolean)[1];
    if (!clipId) return { error: 'Invalid YouTube clip URL' };

    parsed.search = '';
    parsed.hash = '';
    const shareUrl = parsed.toString();
    const { error, html } = await fetchHtml(parsed, {
        'Accept-Language': 'en-GB,en;q=0.8',
        'Cookie': 'SOCS=CAI',
    }, { allowedRedirectHosts: isYoutubeHost });
    if (error) return { error: `YouTube clip page request failed: ${error}` };

    const renderer = extractJsonObjects(html, 'clipAttributionRenderer')
        .find(candidate => textValue(candidate?.clipAuthor));
    const description = extractMeta(html, 'description') || extractMeta(html, 'og:description') || '';
    const metaAuthor = description.match(/Clipped by\s+(.+?)\s+(?:\u00b7|\u00c2\u00b7)\s+Original video/i)?.[1];
    const name = cleanText(textValue(renderer?.clipAuthor) || metaAuthor || '');
    if (!name) return { error: 'YouTube clip page does not expose clip creator data' };

    const combined = splitCreatedText(textValue(renderer?.createdText));
    const explicitViewCount = textValue(renderer?.viewCountText);

    return { data: compactData({
        clip_id: clipId,
        share_type: 'clip',
        identity_role: 'clip_creator',
        name,
        clip_title: textValue(renderer?.title) || textValue(renderer?.clipTitle) || extractMeta(html, 'og:title'),
        created_text: combined.createdText,
        view_count: explicitViewCount || combined.viewCount,
        avatar_url: selectAvatar(renderer),
        share_url: shareUrl,
    }) };
}

async function parsePlaylist(parsed) {
    const listId = parsed.searchParams.get('list');
    if (!listId || !/^PL[A-Za-z0-9_-]{10,}$/.test(listId)) {
        return { error: 'Only user-created YouTube playlist links (list=PL...) expose a curator identity' };
    }

    const target = `https://www.youtube.com/playlist?list=${encodeURIComponent(listId)}`;
    const { error, html } = await fetchHtml(target, {
        'Accept-Language': 'en-US,en;q=0.9',
        'Cookie': 'SOCS=CAI',
    }, { allowedRedirectHosts: isYoutubeHost });
    if (error) return { error: `YouTube playlist request failed: ${error}` };

    const ownerRenderer = extractJsonObjects(html, 'videoOwnerRenderer')
        .find(candidate => textValue(candidate?.title));
    const ownerRun = ownerRenderer?.title?.runs?.[0];
    const browse = ownerRun?.navigationEndpoint?.browseEndpoint;
    const channelId = browse?.browseId || html.match(/"browseId":"(UC[A-Za-z0-9_-]{22})"/)?.[1] || null;
    const canonical = browse?.canonicalBaseUrl || html.match(/"canonicalBaseUrl":"(\/@[^"]+)"/)?.[1] || null;
    const name = textValue(ownerRenderer?.title) || null;
    const handle = parseHandle(canonical);
    const avatar = selectLargestThumbnail(ownerRenderer?.thumbnail?.thumbnails);
    const profileUrl = canonical
        ? `https://www.youtube.com${canonical}`
        : (channelId ? `https://www.youtube.com/channel/${channelId}` : null);

    if (!name && !channelId && !handle) {
        return { error: 'YouTube playlist page does not expose curator identity data' };
    }

    return { data: compactData({
        user_id: channelId,
        username: handle,
        name,
        profile_url: profileUrl,
        avatar_url: avatar,
        share_id: listId,
        share_type: 'playlist',
        title: extractMeta(html, 'og:title')?.replace(/\s*-\s*YouTube$/i, '') || null,
        identity_role: 'playlist_owner',
        share_url: target,
    }) };
}

async function parsePost(parsed, overridePostId = null) {
    const postId = overridePostId || parsed.pathname.split('/').filter(Boolean)[1];
    if (!postId || !/^Ugkx[A-Za-z0-9_-]{10,}$/.test(postId)) {
        return { error: 'Invalid YouTube community post URL' };
    }

    const target = `https://www.youtube.com/post/${encodeURIComponent(postId)}`;
    const { error, html } = await fetchHtml(target, {
        'Accept-Language': 'en-US,en;q=0.9',
        'Cookie': 'SOCS=CAI',
    }, { allowedRedirectHosts: isYoutubeHost });
    if (error) return { error: `YouTube post request failed: ${error}` };

    const post = extractJsonObjects(html, 'backstagePostRenderer')
        .find(candidate => textValue(candidate?.authorText));
    const browse = post?.authorEndpoint?.browseEndpoint;
    const name = textValue(post?.authorText) || null;
    const channelId = browse?.browseId || null;
    const canonical = browse?.canonicalBaseUrl || null;
    const handle = parseHandle(canonical);
    const avatar = selectLargestThumbnail(post?.authorThumbnail?.thumbnails);
    const profileUrl = canonical
        ? `https://www.youtube.com${canonical}`
        : (channelId ? `https://www.youtube.com/channel/${channelId}` : null);

    if (!name && !channelId && !handle) {
        return { error: 'YouTube community post does not expose author identity data' };
    }

    return { data: compactData({
        user_id: channelId,
        username: handle,
        name,
        profile_url: profileUrl,
        avatar_url: avatar,
        post_id: postId,
        share_type: 'community-post',
        identity_role: 'post_author',
        share_url: target,
    }) };
}

export default async function youtube(url) {
    try {
        const parsed = normalizeUrl(url, 'https://www.youtube.com');
        if (!parsed || !isYoutubeHost(parsed.hostname)) {
            return { error: 'Only YouTube clip, user playlist (list=PL...), and community post URLs are supported; normal watch, Shorts, si, and mobile is links do not expose sharer data' };
        }

        const host = parsed.hostname.toLowerCase();
        if (host !== 'youtu.be' && /^\/clip\/[^/]+\/?$/i.test(parsed.pathname)) return await parseClip(parsed);

        const listId = parsed.searchParams.get('list');
        if (listId && /^PL[A-Za-z0-9_-]{10,}$/.test(listId) && (
            host === 'youtu.be'
            || /^\/(?:playlist|watch)\/?$/i.test(parsed.pathname)
        )) {
            return await parsePlaylist(parsed);
        }

        if (host !== 'youtu.be' && /^\/post\/Ugkx[^/]+\/?$/i.test(parsed.pathname)) {
            return await parsePost(parsed);
        }

        const lbPostId = parsed.searchParams.get('lb');
        if (host !== 'youtu.be' && lbPostId && /^Ugkx[A-Za-z0-9_-]{10,}$/.test(lbPostId) && /\/community\/?$/i.test(parsed.pathname)) {
            return await parsePost(parsed, lbPostId);
        }

        return { error: youtubeUnsupportedReason(parsed) };
    } catch (err) {
        return { error: err.message };
    }
}
