// Bluesky starter pack and DID share link analyzer
// Supports go.bsky.app short links, bsky.app/starter-pack/<actor>/<rkey>, and
// bsky.app/profile/<actor>/post/<rkey> via Bluesky's public XRPC API.

import { compactData, fetchHtml, normalizeUrl, pathParts } from './_helpers.js';

const BSKY_HOSTS = new Set(['bsky.app', 'www.bsky.app', 'go.bsky.app']);

function isBskyHost(hostname) {
    return BSKY_HOSTS.has(String(hostname || '').toLowerCase());
}

export default async function bluesky(url) {
    try {
        let parsed = normalizeUrl(url, 'https://bsky.app');
        if (!parsed || !isBskyHost(parsed.hostname)) return { error: 'Invalid Bluesky share URL' };

        let resolvedUrl = parsed.href;
        if (parsed.hostname.toLowerCase() === 'go.bsky.app') {
            const { error, res } = await fetchHtml(parsed, {}, { allowedRedirectHosts: isBskyHost });
            if (error) return { error: `Bluesky short link request failed: ${error}` };
            const resolved = normalizeUrl(res?.url || '');
            if (!resolved || !isBskyHost(resolved.hostname)) {
                return { error: 'Bluesky short link resolved to an unexpected host' };
            }
            parsed = resolved;
            resolvedUrl = resolved.href;
        }

        const parts = pathParts(parsed);
        let actor = null;
        let shareType = 'post-share';
        let rkey = null;

        if (parts[0] === 'starter-pack' && parts[1] && parts[2]) {
            actor = parts[1];
            rkey = parts[2];
            shareType = 'starter-pack';
        } else if (parts[0] === 'profile' && parts[1] && parts[2] === 'post' && parts[3]) {
            actor = parts[1];
            rkey = parts[3];
            shareType = 'post-share';
        } else {
            return { error: 'Only Bluesky starter-pack, go.bsky.app, and post share URLs are supported' };
        }

        const endpoint = `https://public.api.bsky.app/xrpc/app.bsky.actor.getProfile?actor=${encodeURIComponent(actor)}`;
        const { error, html } = await fetchHtml(endpoint, { Accept: 'application/json' }, { allowedRedirectHosts: ['public.api.bsky.app'] });
        if (error) return { error: `Bluesky API request failed: ${error}` };

        const profile = JSON.parse(html);
        if (!profile?.did && !profile?.handle) {
            return { error: 'Bluesky API did not return an attributable actor profile' };
        }

        return {
            data: compactData({
                user_id: profile.did,
                username: profile.handle,
                name: profile.displayName,
                profile_url: profile.handle ? `https://bsky.app/profile/${profile.handle}` : `https://bsky.app/profile/${profile.did}`,
                avatar_url: profile.avatar,
                follower_count: profile.followersCount,
                following_count: profile.followsCount,
                created_at: profile.createdAt ? String(profile.createdAt).replace('T', ' ').slice(0, 19) : null,
                share_id: rkey,
                share_type: shareType,
                resolved_url: resolvedUrl !== url ? resolvedUrl : null,
                share_url: parsed.toString(),
            }),
        };
    } catch (err) {
        return { error: err.message };
    }
}
