// Gravatar profile and email-hash share link analyzer
// Queries Gravatar's public JSON profile endpoint to extract hash, username, display name, and avatar.

import { compactData, fetchHtml, looksLikeReservedSlug, normalizeUrl, pathParts } from './_helpers.js';

const GRAVATAR_HOSTS = new Set(['gravatar.com', 'www.gravatar.com', 'en.gravatar.com']);

export default async function gravatar(url) {
    try {
        const parsed = normalizeUrl(url, 'https://gravatar.com');
        if (!parsed || !GRAVATAR_HOSTS.has(parsed.hostname.toLowerCase())) {
            return { error: 'Invalid Gravatar URL' };
        }

        const parts = pathParts(parsed);
        const rawSlug = parts[0]?.replace(/\.json$/i, '');
        if (parts.length !== 1 || !/^[A-Za-z0-9_.-]{2,64}$/.test(rawSlug || '') || looksLikeReservedSlug(rawSlug) || /^(?:avatar|site|profiles|support|connect|emails|developers)$/i.test(rawSlug)) {
            return { error: 'Invalid Gravatar profile URL' };
        }

        const { error, html } = await fetchHtml(`https://gravatar.com/${encodeURIComponent(rawSlug)}.json`, {
            Accept: 'application/json',
        }, { allowedRedirectHosts: ['gravatar.com', 'www.gravatar.com', 'en.gravatar.com'] });
        if (error) return { error: `Gravatar API request failed: ${error}` };

        const json = JSON.parse(html);
        const entry = json?.entry?.[0];
        if (!entry || (!entry.hash && !entry.preferredUsername && !entry.displayName)) {
            return { error: 'Gravatar profile not found' };
        }

        return {
            data: compactData({
                user_id: entry.hash || entry.id,
                username: entry.preferredUsername,
                name: entry.displayName,
                profile_url: entry.profileUrl || `https://gravatar.com/${encodeURIComponent(entry.preferredUsername || rawSlug)}`,
                avatar_url: entry.thumbnailUrl,
                bio: entry.aboutMe,
                share_type: 'profile-link',
            }),
        };
    } catch (err) {
        return { error: err.message };
    }
}
