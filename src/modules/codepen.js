// CodePen short link (cdpn.io) and pen share link analyzer
// Resolves cdpn.io redirects and queries CodePen's oEmbed endpoint via TLS fetch.

import { cleanText, compactData, normalizeUrl } from './_helpers.js';
import { createTlsDeadline, getHeader, tlsFetch } from './_tls.js';

const CODEPEN_HOSTS = new Set(['codepen.io', 'www.codepen.io', 'cdpn.io', 'www.cdpn.io']);
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export default async function codepen(url) {
    try {
        const parsed = normalizeUrl(url, 'https://codepen.io');
        const host = parsed?.hostname.toLowerCase();
        if (!parsed || !CODEPEN_HOSTS.has(host)) return { error: 'Invalid CodePen share URL' };

        const remainingTimeout = createTlsDeadline();
        let targetUrl = parsed;

        if (host === 'cdpn.io' || host === 'www.cdpn.io') {
            if (!/^\/[^/?#]+/.test(parsed.pathname)) return { error: 'Invalid cdpn.io short link' };
            const redir = await tlsFetch(parsed.href, {
                followRedirects: false,
                headers: { 'User-Agent': UA },
                timeoutMs: remainingTimeout(),
            });
            const loc = getHeader(redir.headers, 'location');
            if (!loc) return { error: 'CodePen short link did not return a redirect' };
            const resolved = normalizeUrl(new URL(loc, parsed).href);
            if (!resolved || !['codepen.io', 'www.codepen.io'].includes(resolved.hostname.toLowerCase())) {
                return { error: 'CodePen short link redirected to an unexpected host' };
            }
            targetUrl = resolved;
        }

        const match = targetUrl.pathname.match(/^\/([A-Za-z0-9_-]+)\/(?:pen|full|details|debug|live)\/([A-Za-z0-9]+)\/?$/i);
        if (!match) return { error: 'Only CodePen pen and cdpn.io share links are supported' };

        const [, slugUser, penId] = match;
        const canonical = `https://codepen.io/${slugUser}/pen/${penId}`;
        const res = await tlsFetch(`https://codepen.io/api/oembed?format=json&url=${encodeURIComponent(canonical)}`, {
            headers: { 'User-Agent': UA, Accept: 'application/json' },
            timeoutMs: remainingTimeout(),
        });
        if (!res.ok) return { error: `CodePen oEmbed returned status ${res.status}` };

        const json = await res.json();
        const authorUrl = json.author_url || `https://codepen.io/${slugUser}`;
        const username = authorUrl.match(/^https?:\/\/(?:www\.)?codepen\.io\/([^/?#]+)/i)?.[1] || slugUser;

        return {
            data: compactData({
                username,
                name: json.author_name ? cleanText(json.author_name) : null,
                profile_url: authorUrl,
                title: json.title ? cleanText(json.title) : null,
                share_id: penId,
                share_type: host.includes('cdpn.io') ? 'short-pen-share' : 'pen-share',
                share_url: canonical,
            }),
        };
    } catch (err) {
        return { error: err.message };
    }
}
