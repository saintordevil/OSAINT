// Substack referral link metadata reader
// Extracts the referring user from embedded page preloads
// Uses node-tls-client for TLS fingerprint impersonation

import { tlsFetch } from './_tls.js';
import { compactData, normalizeUrl } from './_helpers.js';

function isSubstackHost(hostname) {
    const host = hostname.toLowerCase();
    return host === 'substack.com' || host.endsWith('.substack.com');
}

function decodePreloadsString(raw) {
    try {
        return JSON.parse(JSON.parse(`"${raw}"`));
    } catch {
        const decoded = raw
            .replace(/\\u([\dA-Fa-f]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
            .replace(/\\"/g, '"')
            .replace(/\\\\/g, '\\');
        return JSON.parse(decoded);
    }
}

export default async function substack(url) {
    try {
        const parsedUrl = normalizeUrl(url, 'https://substack.com');

        if (!parsedUrl || !isSubstackHost(parsedUrl.hostname)) {
            return { error: 'Invalid Substack referral URL' };
        }

        if (!parsedUrl.searchParams.has('r')) {
            return { error: 'URL does not contain a referral parameter (?r=)' };
        }

        const res = await tlsFetch(parsedUrl.href, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
                'Accept': 'text/html,application/xhtml+xml',
                'Accept-Language': 'en-US,en;q=0.9',
                'Sec-Ch-Ua': '"Google Chrome";v="131"',
                'Sec-Fetch-Mode': 'navigate',
                'Sec-Fetch-Dest': 'document',
            },
        });

        if (!res.ok) return { error: `Request failed with status ${res.status}` };

        const html = await res.text();

        // Extract preloads JSON
        const preloadMatch = html.match(/window\._preloads\s*=\s*JSON\.parse\("((?:[^"\\]|\\.)+)"\)/s);
        if (!preloadMatch) return { error: 'Could not find preload data in page' };

        let preloads;
        try {
            preloads = decodePreloadsString(preloadMatch[1]);
        } catch {
            return { error: 'Failed to parse preload JSON' };
        }

        const referrer = preloads?.referringUser;
        if (!referrer) return { error: 'No referring user data found - referral may have expired' };

        return {
            data: compactData({
                user_id: referrer.id != null ? String(referrer.id) : null,
                name: referrer.name,
                handle: referrer.handle,
                profile_url: referrer.handle ? `https://substack.com/@${referrer.handle}` : null,
                previous_name: referrer.previous_name,
                avatar_url: referrer.photo_url,
                bio: referrer.bio,
                profile_set_up_at: referrer.profile_set_up_at,
            }),
        };
    } catch (err) {
        return { error: err.message };
    }
}
