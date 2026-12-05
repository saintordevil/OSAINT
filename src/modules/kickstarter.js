// Kickstarter short link (kck.st) and project share link analyzer
// Follows kck.st redirects and queries Kickstarter's public oEmbed endpoint via TLS fetch.

import { cleanText, compactData, normalizeUrl } from './_helpers.js';
import { createTlsDeadline, getHeader, tlsFetch } from './_tls.js';

const KS_HOSTS = new Set(['kickstarter.com', 'www.kickstarter.com', 'kck.st']);
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export default async function kickstarter(url) {
    try {
        const parsed = normalizeUrl(url, 'https://www.kickstarter.com');
        const host = parsed?.hostname.toLowerCase();
        if (!parsed || !KS_HOSTS.has(host)) return { error: 'Invalid Kickstarter share URL' };

        const remainingTimeout = createTlsDeadline();
        let targetUrl = parsed;

        if (host === 'kck.st') {
            if (!/^\/[A-Za-z0-9_-]{4,20}\/?$/.test(parsed.pathname)) {
                return { error: 'Invalid kck.st short link' };
            }
            const redir = await tlsFetch(parsed.href, {
                followRedirects: false,
                headers: { 'User-Agent': UA },
                timeoutMs: remainingTimeout(),
            });
            const loc = getHeader(redir.headers, 'location');
            if (!loc) return { error: 'Kickstarter short link did not return a redirect' };
            const resolved = normalizeUrl(new URL(loc, parsed).href);
            if (!resolved || !['kickstarter.com', 'www.kickstarter.com'].includes(resolved.hostname.toLowerCase())) {
                return { error: 'Kickstarter short link redirected to an unexpected host' };
            }
            targetUrl = resolved;
        }

        const match = targetUrl.pathname.match(/^\/projects\/([A-Za-z0-9_-]+)\/([A-Za-z0-9_-]+)/i);
        if (!match) return { error: 'Only Kickstarter /projects/<creator>/<slug> and kck.st links are supported' };

        const canonical = `https://www.kickstarter.com/projects/${match[1]}/${match[2]}`;
        const res = await tlsFetch(`https://www.kickstarter.com/services/oembed?url=${encodeURIComponent(canonical)}`, {
            headers: { 'User-Agent': UA, Accept: 'application/json' },
            timeoutMs: remainingTimeout(),
        });
        if (!res.ok) return { error: `Kickstarter oEmbed returned status ${res.status}` };

        const json = await res.json();
        const authorUrl = json.author_url || `https://www.kickstarter.com/profile/${match[1]}`;
        const username = authorUrl.match(/\/profile\/([^/?#]+)/i)?.[1] || match[1];

        return {
            data: compactData({
                username,
                name: json.author_name ? cleanText(json.author_name) : null,
                profile_url: authorUrl,
                title: json.title ? cleanText(json.title) : null,
                share_type: host === 'kck.st' ? 'short-project-share' : 'project-share',
                share_url: canonical,
            }),
        };
    } catch (err) {
        return { error: err.message };
    }
}
