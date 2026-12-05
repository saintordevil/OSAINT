// About.me profile link analyzer.

import { cleanText, compactData, extractMeta, extractTitle, fetchHtml, looksLikeReservedSlug, normalizeUrl, pathParts } from './_helpers.js';

const ABOUTME_HOSTS = new Set(['about.me', 'www.about.me']);

export default async function aboutme(url) {
    try {
        const parsed = normalizeUrl(url, 'https://about.me');
        if (!parsed || !ABOUTME_HOSTS.has(parsed.hostname.toLowerCase())) {
            return { error: 'Invalid About.me profile URL' };
        }

        const parts = pathParts(parsed);
        const handle = parts[0];
        if (parts.length !== 1 || !/^[A-Za-z0-9_.-]{2,64}$/.test(handle || '') || looksLikeReservedSlug(handle) || /^(?:features|pricing|welcome|signup|press|legal|blog)$/i.test(handle)) {
            return { error: 'Invalid About.me profile URL' };
        }

        const profileUrl = `https://about.me/${encodeURIComponent(handle)}`;
        const data = { username: handle, profile_url: profileUrl, share_type: 'profile-link' };
        const { html } = await fetchHtml(profileUrl, {}, { allowedRedirectHosts: ['about.me', 'www.about.me'] }).catch(() => ({}));
        if (html) {
            const rawTitle = extractMeta(html, 'og:title') || extractTitle(html);
            if (rawTitle) data.name = cleanText(rawTitle.replace(/\s+on about\.me$/i, '').replace(/\s*\|\s*about\.me$/i, ''));
            data.avatar_url = extractMeta(html, 'og:image');
            data.bio = extractMeta(html, 'og:description');
        }

        return { data: compactData(data) };
    } catch (err) {
        return { error: err.message };
    }
}
