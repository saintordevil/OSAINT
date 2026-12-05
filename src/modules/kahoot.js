// Kahoot share link analyzer
// Resolves opaque Kahoot UUIDs via create.kahoot.it's public REST API to reveal
// the creator's username and account UUID.

import { compactData, fetchHtml, normalizeUrl } from './_helpers.js';

const KAHOOT_HOSTS = new Set(['create.kahoot.it', 'play.kahoot.it']);
const UUID_RE = /([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})/i;

export default async function kahoot(url) {
    try {
        const parsed = normalizeUrl(url, 'https://create.kahoot.it');
        if (!parsed || !KAHOOT_HOSTS.has(parsed.hostname.toLowerCase())) {
            return { error: 'Invalid Kahoot share URL' };
        }

        const pathMatch = parsed.pathname.match(/^\/(?:details|share\/[^/?#]+|v2\/lobby)\/([a-f0-9-]{36})\/?$/i);
        const queryId = parsed.searchParams.get('quizId');
        const uuid = pathMatch?.[1] || (queryId && UUID_RE.test(queryId) ? queryId : null);
        if (!uuid || !UUID_RE.test(uuid)) {
            return { error: 'Only Kahoot /share/.../<uuid> and /details/<uuid> links are supported' };
        }

        const { error, html } = await fetchHtml(`https://create.kahoot.it/rest/kahoots/${encodeURIComponent(uuid)}`, {
            Accept: 'application/json',
        }, { allowedRedirectHosts: ['create.kahoot.it'] });
        if (error) return { error: `Kahoot API request failed: ${error}` };

        const json = JSON.parse(html);
        if (!json?.creator && !json?.creator_username) {
            return { error: 'Kahoot quiz does not expose creator metadata' };
        }

        return {
            data: compactData({
                user_id: json.creator,
                username: json.creator_username,
                profile_url: json.creator_username ? `https://create.kahoot.it/profiles/${encodeURIComponent(json.creator)}` : null,
                avatar_url: json.creator_avatar?.url,
                title: json.title,
                created_at: typeof json.created === 'number' ? new Date(json.created).toISOString().replace('T', ' ').slice(0, 19) : null,
                share_id: json.uuid || uuid,
                share_type: 'quiz-share',
                share_url: `https://create.kahoot.it/details/${uuid}`,
            }),
        };
    } catch (err) {
        return { error: err.message };
    }
}
