// Kick clip analyzer
// Queries Kick's public clip API to reveal the viewer (creator) who captured the clip.

import { compactData, normalizeUrl } from './_helpers.js';
import { tlsFetch } from './_tls.js';

const KICK_HOSTS = new Set(['kick.com', 'www.kick.com']);
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export default async function kick(url) {
    try {
        const parsed = normalizeUrl(url, 'https://kick.com');
        if (!parsed || !KICK_HOSTS.has(parsed.hostname.toLowerCase())) {
            return { error: 'Invalid Kick clip URL' };
        }

        const match = parsed.pathname.match(/^\/(?:[A-Za-z0-9_-]+\/clips|clips?)\/(clip_[A-Za-z0-9]+)\/?$/i);
        const queryClip = parsed.searchParams.get('clip');
        const clipId = match?.[1] || (queryClip && /^clip_[A-Za-z0-9]+$/i.test(queryClip) ? queryClip : null);
        if (!clipId) return { error: 'Only Kick clip URLs (/clips/clip_... or ?clip=clip_...) are supported' };

        const res = await tlsFetch(`https://kick.com/api/v2/clips/${encodeURIComponent(clipId)}`, {
            headers: {
                'User-Agent': UA,
                'Accept': 'application/json',
            },
        });
        if (!res.ok) return { error: `Kick API returned status ${res.status}` };

        const json = await res.json();
        const clip = json?.clip;
        const creator = clip?.creator;
        if (!creator || (!creator.id && !creator.username && !creator.slug)) {
            return { error: 'Kick clip response does not expose clip creator identity' };
        }

        const slug = creator.slug || creator.username;
        return {
            data: compactData({
                clip_id: clip.id || clipId,
                title: clip.title,
                user_id: creator.id != null ? String(creator.id) : null,
                username: creator.username || slug,
                profile_url: slug ? `https://kick.com/${encodeURIComponent(slug)}` : null,
                avatar_url: creator.profile_picture,
                channel: clip.channel?.username || clip.channel?.slug,
                created_at: clip.created_at ? String(clip.created_at).replace('T', ' ').slice(0, 19) : null,
                share_type: 'clip',
                share_url: parsed.toString(),
            }),
        };
    } catch (err) {
        return { error: err.message };
    }
}
