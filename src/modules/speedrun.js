// Speedrun.com shared run analyzer
// Queries Speedrun.com's public v1 runs API with embedded players to reveal runner identity.

import { compactData, fetchHtml, normalizeUrl } from './_helpers.js';

const SR_HOSTS = new Set(['speedrun.com', 'www.speedrun.com']);

export default async function speedrun(url) {
    try {
        const parsed = normalizeUrl(url, 'https://www.speedrun.com');
        if (!parsed || !SR_HOSTS.has(parsed.hostname.toLowerCase())) {
            return { error: 'Invalid Speedrun.com URL' };
        }

        const match = parsed.pathname.match(/^\/(?:[A-Za-z0-9_-]+\/)?runs\/([a-z0-9]{6,16})\/?$/i);
        if (!match) return { error: 'Only Speedrun.com /runs/<id> share links are supported' };

        const runId = match[1];
        const { error, html } = await fetchHtml(
            `https://www.speedrun.com/api/v1/runs/${encodeURIComponent(runId)}?embed=players`,
            { Accept: 'application/json' },
            { allowedRedirectHosts: ['speedrun.com', 'www.speedrun.com'] },
        );
        if (error) return { error: `Speedrun.com API request failed: ${error}` };

        const json = JSON.parse(html);
        const run = json?.data;
        const player = run?.players?.data?.find(p => p?.rel === 'user') || run?.players?.data?.[0];
        if (!player || (!player.id && !player.names?.international && !player.name)) {
            return { error: 'Speedrun.com run does not expose a registered runner profile' };
        }

        const name = player.names?.international || player.names?.japanese || player.name || null;
        return {
            data: compactData({
                user_id: player.id,
                username: name,
                name,
                profile_url: player.weblink,
                avatar_url: player.assets?.image?.uri,
                country: player.location?.country?.names?.international,
                created_at: player.signup ? String(player.signup).replace('T', ' ').slice(0, 19) : null,
                share_id: run?.id || runId,
                share_type: 'run-share',
                share_url: run?.weblink || parsed.toString(),
            }),
        };
    } catch (err) {
        return { error: err.message };
    }
}
