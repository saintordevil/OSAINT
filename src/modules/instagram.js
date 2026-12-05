// Instagram share link metadata reader
// Handles Instagram's rotating 4-letter share-ID query parameters (IGShareIdParams such as
// gwpx, knvt, avpt, lqvp, igsi, igsh, igshid) by normalizing them to ?igsh=<token> so
// Instagram's server-side Polaris preloader populates `shid` and embeds the sharer object.
// Extracts ONLY the actual sharer from:
//   1. xig_logged_out_dynamic_dialog_info.sharer / "sharer" object (2025/2026 format)
//   2. xdt_get_relationship_for_shid_logged_out.sender (2024/2025 format)
//   3. user_for_shid_logged_out (legacy / mobile reel upsell format)
// Never falls back to post owner_user_id or media owner.

import { compactData, extractJsonObjects, normalizeUrl } from './_helpers.js';
import { createTlsDeadline, getHeader, tlsFetch } from './_tls.js';

const INSTAGRAM_HOSTS = new Set([
    'instagram.com',
    'www.instagram.com',
    'm.instagram.com',
    'instagr.am',
    'www.instagr.am',
]);

// Known rotated Instagram share-ID query parameter names from Instagram's IGShareIdParams.paramsByPriority.
export const IG_SHARE_ID_PARAMS = new Set([
    'avpt', 'lqvp', 'knvt', 'jplx', 'hvrq', 'gwpx', 'fqnt', 'evlk',
    'dmpr', 'cnvx', 'bqrl', 'xtok', 'vrfl', 'rpxt', 'psln', 'obrf',
    'mdxt', 'exln', 'dlrf', 'cplk', 'srtk', 'stkn', 'igsi', 'igsh', 'igshid',
]);

const NON_SHARE_PARAMS = new Set([
    'hl', 'img_index', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content',
    'utm_term', 'fbclid', 'ref', 'next', 'l', 'r', 'taken-by',
]);

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const MAX_REDIRECTS = 5;

const MOBILE_HEADERS = {
    'dpr': '2',
    'viewport-width': '980',
    'sec-ch-ua-mobile': '?1',
    'sec-ch-ua-platform': '"Android"',
    'sec-ch-ua-platform-version': '"12.0.0"',
    'sec-ch-prefers-color-scheme': 'light',
    'upgrade-insecure-requests': '1',
    'user-agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36',
    'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
    'sec-fetch-site': 'none',
    'sec-fetch-mode': 'navigate',
    'sec-fetch-dest': 'document',
    'accept-language': 'en-US,en;q=0.9',
};

const DESKTOP_HEADERS = {
    'upgrade-insecure-requests': '1',
    'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
    'sec-fetch-site': 'none',
    'sec-fetch-mode': 'navigate',
    'sec-fetch-dest': 'document',
    'accept-language': 'en-US,en;q=0.9',
};

function isInstagramHost(hostname) {
    return INSTAGRAM_HOSTS.has(String(hostname || '').toLowerCase());
}

// Finds Instagram's share token whether it uses igsh, igshid, one of the 25 rotated
// IGShareIdParams keys (gwpx, knvt, avpt, ...), or a future 4-letter base64 key.
export function extractInstagramShareToken(parsedUrl) {
    if (!parsedUrl?.searchParams) return null;

    for (const [key, value] of parsedUrl.searchParams.entries()) {
        const lower = key.toLowerCase();
        if (IG_SHARE_ID_PARAMS.has(lower) && value && value.trim()) {
            return { param: key, token: value.trim() };
        }
    }

    // Future-proof fallback for newly rotated 4-letter lowercase share parameter keys
    for (const [key, value] of parsedUrl.searchParams.entries()) {
        const lower = key.toLowerCase();
        if (NON_SHARE_PARAMS.has(lower) || lower.startsWith('utm_')) continue;
        if (/^[a-z]{4}$/.test(lower) && /^[A-Za-z0-9+/_-]{8,64}={0,2}$/.test(value.trim())) {
            return { param: key, token: value.trim() };
        }
    }

    return null;
}

// Rewrites rotated share params (e.g. ?gwpx=... or &knvt=...) to ?igsh=... so Instagram's
// server-side preloader populates `shid` instead of returning shid: null.
export function normalizeInstagramShareUrl(parsedUrl) {
    const shareInfo = extractInstagramShareToken(parsedUrl);
    const target = new URL(`https://www.instagram.com${parsedUrl.pathname}`);
    if (shareInfo) {
        target.searchParams.set('igsh', shareInfo.token);
    } else if (parsedUrl.search) {
        target.search = parsedUrl.search;
    }
    return { target, shareInfo };
}

function formatSharerObject(user) {
    if (!user || typeof user !== 'object') return null;
    const username = typeof user.username === 'string' && user.username.trim() ? user.username.trim() : null;
    const rawId = user.id ?? user.pk;
    const userId = rawId !== undefined && rawId !== null && String(rawId).trim() ? String(rawId).trim() : null;
    const fullName = typeof user.full_name === 'string' && user.full_name.trim() ? user.full_name.trim() : null;

    let avatarUrl = null;
    if (typeof user.profile_pic_url === 'string' && user.profile_pic_url.trim()) {
        const cleaned = user.profile_pic_url.replace(/\\u0026/g, '&').trim();
        try {
            avatarUrl = /^https?%3A/i.test(cleaned) ? decodeURIComponent(cleaned) : cleaned;
        } catch {
            avatarUrl = cleaned;
        }
    }

    if (!username && !userId && !fullName && !avatarUrl) return null;

    return compactData({
        user_id: userId,
        username,
        name: fullName,
        profile_url: username ? `https://www.instagram.com/${encodeURIComponent(username)}/` : null,
        avatar_url: avatarUrl,
        verified: typeof user.is_verified === 'boolean' ? user.is_verified : null,
    });
}

// Strictly extracts ONLY sharer identity fields (never falls back to post author/owner).
export function extractInstagramSharer(html) {
    if (typeof html !== 'string' || !html) return null;

    // 1. Primary 2025/2026 format: xig_logged_out_dynamic_dialog_info.sharer
    for (const dialog of extractJsonObjects(html, 'xig_logged_out_dynamic_dialog_info')) {
        const formatted = formatSharerObject(dialog?.sharer);
        if (formatted) return formatted;
    }

    // 2. Direct "sharer" object in PolarisLoggedOutMobilePostRootQuery / DynamicLandingDialog
    for (const sharer of extractJsonObjects(html, 'sharer')) {
        const formatted = formatSharerObject(sharer);
        if (formatted) return formatted;
    }

    // 3. 2024/2025 format: xdt_get_relationship_for_shid_logged_out.sender
    for (const rel of extractJsonObjects(html, 'xdt_get_relationship_for_shid_logged_out')) {
        const formatted = formatSharerObject(rel?.sender);
        if (formatted) return formatted;
    }

    // 4. Legacy / mobile reel upsell format: user_for_shid_logged_out
    for (const legacy of extractJsonObjects(html, 'user_for_shid_logged_out')) {
        const formatted = formatSharerObject(legacy);
        if (formatted) return formatted;
    }

    return null;
}

async function fetchInstagramPage(startUrl, headers, remainingTimeout) {
    let current = startUrl;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
        const res = await tlsFetch(current.href, {
            followRedirects: false,
            headers,
            timeoutMs: remainingTimeout(),
        });

        if (REDIRECT_STATUSES.has(res.status)) {
            const loc = getHeader(res.headers, 'location');
            if (!loc) return { error: `Instagram redirect ${res.status} had no Location header` };
            if (hop === MAX_REDIRECTS) return { error: `Instagram redirect limit exceeded (${MAX_REDIRECTS})` };

            const next = normalizeUrl(new URL(loc, current).href, 'https://www.instagram.com');
            if (!next || next.protocol !== 'https:' || !isInstagramHost(next.hostname)) {
                return { error: 'Instagram redirected to an unexpected host' };
            }
            // If a /share/... redirect landed on a rotated param (?gwpx=...), normalize to ?igsh=
            const normalized = normalizeInstagramShareUrl(next);
            current = normalized.shareInfo ? normalized.target : next;
            continue;
        }

        if (!res.ok) return { error: `HTTP ${res.status}` };
        return { html: await res.text(), finalUrl: current.href };
    }
    return { error: 'Instagram request failed' };
}

export default async function instagram(url) {
    try {
        const parsed = normalizeUrl(url, 'https://www.instagram.com');
        if (!parsed || parsed.protocol !== 'https:' || !isInstagramHost(parsed.hostname) ||
            !/^\/(?:(?:reel|p|tv)\/[^/]+|share\/(?:(?:reel|p|s)\/)?[^/]+)\/?$/i.test(parsed.pathname)) {
            return { error: 'Invalid Instagram URL - must be a reel, post, or share link' };
        }

        const isShareRedirect = /^\/share\//i.test(parsed.pathname);
        const { target, shareInfo } = isShareRedirect
            ? { target: parsed, shareInfo: extractInstagramShareToken(parsed) }
            : normalizeInstagramShareUrl(parsed);

        const remainingTimeout = createTlsDeadline();

        // Pass 1: Android Mobile Chrome with Chrome TLS fingerprint (triggers PolarisLoggedOutMobilePostRootQuery)
        const mobileRes = await fetchInstagramPage(target, MOBILE_HEADERS, remainingTimeout);
        if (mobileRes.error) return { error: mobileRes.error };

        let sharer = extractInstagramSharer(mobileRes.html);
        let finalUrl = mobileRes.finalUrl;

        // Pass 2: For /reel/ links where mobile serves the upsell query without `sharer`,
        // try one Desktop Chrome request (PolarisWWWLoggedOutDynamicLandingDialogQuery).
        if (!sharer && /^\/reel\//i.test(new URL(finalUrl).pathname)) {
            const desktopTarget = new URL(finalUrl);
            const desktopRes = await fetchInstagramPage(desktopTarget, DESKTOP_HEADERS, remainingTimeout);
            if (!desktopRes.error && desktopRes.html) {
                sharer = extractInstagramSharer(desktopRes.html);
                if (sharer) finalUrl = desktopRes.finalUrl;
            }
        }

        if (!sharer) {
            const shidHint = shareInfo
                ? ` (normalized ${shareInfo.param} -> igsh)`
                : '';
            return {
                error: `Instagram did not return a logged-out sharer profile for this link${shidHint} - Instagram may have rate-limited logged-out sharer lookups for this IP, expired the share token, or withheld the sharer card server-side`,
            };
        }

        return {
            data: compactData({
                ...sharer,
                share_source: shareInfo ? shareInfo.param : null,
                share_token: shareInfo ? shareInfo.token : null,
                resolved_url: finalUrl !== parsed.href ? finalUrl : null,
            }),
        };
    } catch (err) {
        return { error: err.message };
    }
}
