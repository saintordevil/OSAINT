// Sketchfab shared 3D model analyzer
// Queries Sketchfab's public v3 models API to reveal creator UID, username, display name, and avatar.

import { compactData, fetchHtml, normalizeUrl } from './_helpers.js';

const SKETCHFAB_HOSTS = new Set(['sketchfab.com', 'www.sketchfab.com', 'skfb.ly']);

function isSketchfabHost(hostname) {
    return SKETCHFAB_HOSTS.has(String(hostname || '').toLowerCase());
}

function extractUid(parsed) {
    const match = parsed.pathname.match(/^\/(?:3d-models\/[^/?#]*-|models\/)([a-f0-9]{32})(?:\/embed)?\/?$/i);
    return match ? match[1] : null;
}

export default async function sketchfab(url) {
    try {
        let parsed = normalizeUrl(url, 'https://sketchfab.com');
        if (!parsed || !isSketchfabHost(parsed.hostname)) return { error: 'Invalid Sketchfab share URL' };

        if (parsed.hostname.toLowerCase() === 'skfb.ly') {
            const { error, res } = await fetchHtml(parsed, {}, { allowedRedirectHosts: isSketchfabHost });
            if (error) return { error: `Sketchfab short link failed: ${error}` };
            const resolved = normalizeUrl(res?.url || '');
            if (!resolved || !isSketchfabHost(resolved.hostname)) {
                return { error: 'Sketchfab short link resolved to an unexpected host' };
            }
            parsed = resolved;
        }

        const uid = extractUid(parsed);
        if (!uid) return { error: 'Only Sketchfab /3d-models/...-<uid>, /models/<uid>, and skfb.ly links are supported' };

        const { error, html } = await fetchHtml(`https://api.sketchfab.com/v3/models/${encodeURIComponent(uid)}`, {
            Accept: 'application/json',
        }, { allowedRedirectHosts: ['api.sketchfab.com'] });
        if (error) return { error: `Sketchfab API request failed: ${error}` };

        const model = JSON.parse(html);
        const user = model?.user;
        if (!user || (!user.uid && !user.username && !user.displayName)) {
            return { error: 'Sketchfab model does not expose creator metadata' };
        }

        const avatars = Array.isArray(user.avatar?.images) ? user.avatar.images : [];
        const avatarUrl = avatars.sort((a, b) => (b.width || 0) - (a.width || 0))[0]?.url || null;

        return {
            data: compactData({
                user_id: user.uid,
                username: user.username,
                name: user.displayName,
                profile_url: user.profileUrl || (user.username ? `https://sketchfab.com/${encodeURIComponent(user.username)}` : null),
                avatar_url: avatarUrl,
                title: model.name,
                share_id: model.uid || uid,
                share_type: 'model-share',
                share_url: model.viewerUrl || parsed.toString(),
            }),
        };
    } catch (err) {
        return { error: err.message };
    }
}
