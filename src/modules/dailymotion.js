// Dailymotion short link (dai.ly) and video share link analyzer
// Queries Dailymotion's public Graph API to reveal owner ID, username, screenname, profile, and avatar.

import { compactData, fetchHtml, normalizeUrl } from './_helpers.js';

const DM_HOSTS = new Set(['dailymotion.com', 'www.dailymotion.com', 'dai.ly']);

export default async function dailymotion(url) {
    try {
        const parsed = normalizeUrl(url, 'https://www.dailymotion.com');
        const host = parsed?.hostname.toLowerCase();
        if (!parsed || !DM_HOSTS.has(host)) return { error: 'Invalid Dailymotion share URL' };

        const match = host === 'dai.ly'
            ? parsed.pathname.match(/^\/([a-z0-9]{5,16})\/?$/i)
            : parsed.pathname.match(/^\/video\/([a-z0-9]{5,16})(?:_[^/?#]+)?\/?$/i);
        if (!match) return { error: 'Only Dailymotion dai.ly and /video/<id> share URLs are supported' };

        const videoId = match[1];
        const fields = 'id,title,owner.id,owner.username,owner.screenname,owner.avatar_720_url,owner.url';
        const { error, html } = await fetchHtml(
            `https://api.dailymotion.com/video/${encodeURIComponent(videoId)}?fields=${fields}`,
            { Accept: 'application/json' },
            { allowedRedirectHosts: ['api.dailymotion.com'] },
        );
        if (error) return { error: `Dailymotion API request failed: ${error}` };

        const json = JSON.parse(html);
        if (json.error || (!json['owner.id'] && !json['owner.username'] && !json['owner.screenname'])) {
            return { error: json.error?.message || 'Dailymotion video does not expose owner identity' };
        }

        return {
            data: compactData({
                user_id: json['owner.id'],
                username: json['owner.username'],
                name: json['owner.screenname'],
                profile_url: json['owner.url'],
                avatar_url: json['owner.avatar_720_url'],
                title: json.title,
                share_id: json.id || videoId,
                share_type: host === 'dai.ly' ? 'short-video-share' : 'video-share',
                share_url: `https://www.dailymotion.com/video/${json.id || videoId}`,
            }),
        };
    } catch (err) {
        return { error: err.message };
    }
}
