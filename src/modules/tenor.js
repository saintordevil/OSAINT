// Tenor GIF share link analyzer
// Extracts the uploader's username, numeric user ID, profile URL, and avatar from Tenor view pages.

import { compactData, extractJsonObjects, fetchHtml, normalizeUrl } from './_helpers.js';

const TENOR_HOSTS = new Set(['tenor.com', 'www.tenor.com']);

function isTenorHost(hostname) {
    return TENOR_HOSTS.has(String(hostname || '').toLowerCase());
}

export default async function tenor(url) {
    try {
        const parsed = normalizeUrl(url, 'https://tenor.com');
        if (!parsed || !isTenorHost(parsed.hostname)) return { error: 'Invalid Tenor share URL' };

        const match = parsed.pathname.match(/^\/view\/[^/?#]*?(\d{5,20})\/?$/i);
        if (!match) return { error: 'Only Tenor /view/...-<id> GIF share URLs are supported' };

        const gifId = match[1];
        const { error, html } = await fetchHtml(parsed, {}, { allowedRedirectHosts: isTenorHost });
        if (error) return { error: `Tenor request failed: ${error}` };

        const decodedHtml = html.replace(/\\u002F/gi, '/');
        const userObj = extractJsonObjects(decodedHtml, 'user')
            .find(u => u && typeof u === 'object' && (u.username || u.userid));

        const username = userObj?.username || decodedHtml.match(/"username":"([^"]+)"/)?.[1] || null;
        const userId = userObj?.userid ? String(userObj.userid) : (decodedHtml.match(/"userid":"?(\d+)"?/)?.[1] || null);
        const avatar = userObj?.avatars?.['256'] || userObj?.avatars?.['128'] || userObj?.avatars?.default || null;
        const profileUrl = userObj?.url || (username ? `https://tenor.com/users/${encodeURIComponent(username)}` : null);

        if (!username && !userId) {
            return { error: 'Tenor page does not expose uploader identity data' };
        }

        return {
            data: compactData({
                user_id: userId,
                username,
                name: userObj?.partnername || username,
                profile_url: profileUrl,
                avatar_url: avatar,
                share_id: gifId,
                share_type: 'gif-share',
                share_url: parsed.toString(),
            }),
        };
    } catch (err) {
        return { error: err.message };
    }
}
