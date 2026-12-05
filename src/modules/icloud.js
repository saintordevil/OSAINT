// Apple iCloud Shared Album metadata reader
// Queries Apple's public sharedstreams webstream endpoint (handling HTTP 330
// partition redirects) to extract the album owner's first and last name.

import { cleanText, compactData, normalizeUrl } from './_helpers.js';

const ICLOUD_HOSTS = new Set(['icloud.com', 'www.icloud.com']);
const PARTITION_HOST_RE = /^p\d{1,3}-sharedstreams\.icloud\.com$/i;
const DEFAULT_PARTITION_HOST = 'p23-sharedstreams.icloud.com';
const TIMEOUT_MS = 15_000;

function extractAlbumToken(parsed) {
    const hashToken = parsed.hash.replace(/^#/, '').split(/[/?&]/)[0];
    if (hashToken && /^[A-Za-z0-9]{10,32}$/.test(hashToken)) return hashToken;
    const pathMatch = parsed.pathname.match(/^\/sharedalbum\/([A-Za-z0-9]{10,32})\/?$/i);
    return pathMatch ? pathMatch[1] : null;
}

async function postWebstream(host, token, signal) {
    const res = await fetch(`https://${host}/${encodeURIComponent(token)}/sharedstreams/webstream`, {
        method: 'POST',
        redirect: 'manual',
        headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            'Content-Type': 'text/plain',
            'Origin': 'https://www.icloud.com',
        },
        body: JSON.stringify({ streamCtag: null }),
        signal,
    });
    return res;
}

export default async function icloud(url) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    timer.unref?.();

    try {
        const parsed = normalizeUrl(url, 'https://www.icloud.com');
        if (!parsed || !ICLOUD_HOSTS.has(parsed.hostname.toLowerCase()) || !/^\/sharedalbum\/?/i.test(parsed.pathname)) {
            return { error: 'Invalid iCloud Shared Album URL (expected icloud.com/sharedalbum/#<token>)' };
        }

        const token = extractAlbumToken(parsed);
        if (!token) return { error: 'iCloud Shared Album URL does not include a valid album token' };

        let host = DEFAULT_PARTITION_HOST;
        let res = await postWebstream(host, token, controller.signal);

        if (res.status === 330) {
            const redirectHost = res.headers.get('x-apple-mme-host')
                || (await res.json().catch(() => null))?.['X-Apple-MMe-Host'];
            if (!redirectHost || !PARTITION_HOST_RE.test(redirectHost)) {
                return { error: 'iCloud returned an unexpected partition redirect host' };
            }
            host = redirectHost;
            res = await postWebstream(host, token, controller.signal);
        }

        if (!res.ok) {
            return { error: `iCloud Shared Album API returned status ${res.status}` };
        }

        const json = await res.json();
        const ownerName = cleanText([json.userFirstName, json.userLastName].filter(Boolean).join(' '));
        if (!ownerName) {
            return { error: 'iCloud Shared Album response did not expose owner name metadata' };
        }

        return {
            data: compactData({
                name: ownerName,
                share_id: token,
                title: json.streamName ? cleanText(json.streamName) : null,
                share_type: 'shared-album',
                share_url: `https://www.icloud.com/sharedalbum/#${token}`,
            }),
        };
    } catch (err) {
        return { error: controller.signal.aborted ? `iCloud request timed out after ${TIMEOUT_MS}ms` : err.message };
    } finally {
        clearTimeout(timer);
    }
}
