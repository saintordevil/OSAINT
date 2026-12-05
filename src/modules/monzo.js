// Monzo.me payment share link analyzer.

import { cleanText, compactData, extractMeta, extractTitle, fetchHtml, looksLikeReservedSlug, normalizeUrl, pathParts } from './_helpers.js';

const MONZO_HOSTS = new Set(['monzo.me', 'www.monzo.me']);

export default async function monzo(url) {
    try {
        const parsed = normalizeUrl(url, 'https://monzo.me');
        if (!parsed || !MONZO_HOSTS.has(parsed.hostname.toLowerCase())) {
            return { error: 'Invalid Monzo.me payment URL' };
        }

        const parts = pathParts(parsed);
        const handle = parts[0];
        const validAmount = parts.length === 1 || (parts.length === 2 && /^\d+(?:\.\d{1,2})?$/.test(parts[1]));
        if (!validAmount || !/^[A-Za-z0-9_.-]{2,64}$/.test(handle || '') || looksLikeReservedSlug(handle)) {
            return { error: 'Invalid Monzo.me payment URL' };
        }

        const profileUrl = `https://monzo.me/${encodeURIComponent(handle)}`;
        const data = { username: handle, profile_url: profileUrl, share_type: 'payment-profile' };
        const { html } = await fetchHtml(profileUrl, {}, { allowedRedirectHosts: ['monzo.me', 'www.monzo.me'] }).catch(() => ({}));
        if (html) {
            const rawTitle = extractMeta(html, 'og:title') || extractTitle(html);
            if (rawTitle) {
                const cleaned = cleanText(rawTitle.replace(/^Pay\s+/i, '').replace(/\s*[-|]\s*Monzo.*$/i, ''));
                if (cleaned && !/^Monzo/i.test(cleaned)) data.name = cleaned;
            }
            data.avatar_url = extractMeta(html, 'og:image');
        }

        return { data: compactData(data) };
    } catch (err) {
        return { error: err.message };
    }
}
