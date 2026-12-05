// Solo.to link-hub profile analyzer.
// Uses TLS fetch to retrieve OpenGraph name, bio, and avatar for a solo.to handle.

import { cleanText, compactData, extractMeta, extractTitle, looksLikeReservedSlug, normalizeUrl, pathParts } from './_helpers.js';
import { tlsFetch } from './_tls.js';

const SOLOTO_HOSTS = new Set(['solo.to', 'www.solo.to']);
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export default async function soloto(url) {
    try {
        const parsed = normalizeUrl(url, 'https://solo.to');
        if (!parsed || !SOLOTO_HOSTS.has(parsed.hostname.toLowerCase())) {
            return { error: 'Invalid Solo.to profile URL' };
        }

        const parts = pathParts(parsed);
        const handle = parts[0];
        if (parts.length !== 1 || !/^[A-Za-z0-9_.-]{2,64}$/.test(handle || '') || looksLikeReservedSlug(handle) || /^(?:pricing|portal|register|faq|brand|tos|dmca)$/i.test(handle)) {
            return { error: 'Invalid Solo.to profile URL' };
        }

        const profileUrl = `https://solo.to/${encodeURIComponent(handle)}`;
        const data = { username: handle, profile_url: profileUrl, share_type: 'profile-link' };
        try {
            const res = await tlsFetch(profileUrl, { headers: { 'User-Agent': UA, Accept: 'text/html' } });
            if (res.ok) {
                const html = await res.text();
                const rawTitle = extractMeta(html, 'og:title') || extractTitle(html);
                if (rawTitle) data.name = cleanText(rawTitle.replace(/\s*[·|]\s*solo\.to$/i, ''));
                data.avatar_url = extractMeta(html, 'og:image');
                data.bio = extractMeta(html, 'og:description');
            }
        } catch {}

        return { data: compactData(data) };
    } catch (err) {
        return { error: err.message };
    }
}
