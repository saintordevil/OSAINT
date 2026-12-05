// GeoGuessr shared map and challenge analyzer
// Queries GeoGuessr's public map/challenge APIs to expose creator nickname, ID, country, and pin avatar.

import { COUNTRY_CODES } from '../utils.js';
import { compactData, fetchHtml, normalizeUrl } from './_helpers.js';

const GG_HOSTS = new Set(['geoguessr.com', 'www.geoguessr.com']);

export default async function geoguessr(url) {
    try {
        const parsed = normalizeUrl(url, 'https://www.geoguessr.com');
        if (!parsed || !GG_HOSTS.has(parsed.hostname.toLowerCase())) {
            return { error: 'Invalid GeoGuessr share URL' };
        }

        const mapMatch = parsed.pathname.match(/^\/maps\/([a-z0-9-]+)(?:\/play)?\/?$/i);
        const challengeMatch = parsed.pathname.match(/^\/challenge\/([A-Za-z0-9_-]{8,32})\/?$/i);
        if (!mapMatch && !challengeMatch) {
            return { error: 'Only GeoGuessr /maps/<id> and /challenge/<id> URLs are supported' };
        }

        let endpoint;
        let shareType;
        let shareId;
        if (mapMatch) {
            shareId = mapMatch[1];
            shareType = 'map-share';
            endpoint = `https://www.geoguessr.com/api/maps/${encodeURIComponent(shareId)}`;
        } else {
            shareId = challengeMatch[1];
            shareType = 'challenge-share';
            endpoint = `https://www.geoguessr.com/api/v3/challenges/${encodeURIComponent(shareId)}`;
        }

        const { error, html } = await fetchHtml(endpoint, { Accept: 'application/json' }, { allowedRedirectHosts: ['geoguessr.com', 'www.geoguessr.com'] });
        if (error) return { error: `GeoGuessr API request failed: ${error}` };

        const json = JSON.parse(html);
        const creator = json?.creator || json?.challenge?.creator || json?.map?.creator || null;
        if (!creator || (!creator.id && !creator.nick)) {
            return { error: 'GeoGuessr link does not expose a user creator (may be an official GeoGuessr map)' };
        }

        const cc = creator.countryCode && creator.countryCode.toLowerCase() !== 'zz'
            ? creator.countryCode.toUpperCase()
            : null;
        const pinPath = creator.pin?.url || creator.avatar?.fullBodyPath || null;
        const avatar = pinPath
            ? (pinPath.startsWith('http') ? pinPath : `https://www.geoguessr.com/images/auto/144/144/ce/0/plain/${pinPath}`)
            : null;

        return {
            data: compactData({
                user_id: creator.id,
                username: creator.nick,
                name: creator.nick,
                profile_url: creator.id ? `https://www.geoguessr.com/user/${encodeURIComponent(creator.id)}` : null,
                avatar_url: avatar,
                country: cc ? (COUNTRY_CODES[cc] || cc) : null,
                verified: creator.isVerified,
                created_at: creator.created ? String(creator.created).replace('T', ' ').slice(0, 19) : null,
                title: json?.name || json?.map?.name,
                share_id: shareId,
                share_type: shareType,
                share_url: parsed.toString(),
            }),
        };
    } catch (err) {
        return { error: err.message };
    }
}
