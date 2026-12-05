// Trello shared board & card analyzer
// Supports /b/<shortLink> boards and /c/<shortLink> cards via Trello's public JSON endpoints.

import { compactData, fetchHtml, normalizeUrl } from './_helpers.js';

const TRELLO_HOSTS = new Set(['trello.com', 'www.trello.com']);

function selectBoardOwner(board) {
    const members = Array.isArray(board?.members) ? board.members : [];
    if (!members.length) return null;

    const memberships = Array.isArray(board?.memberships) ? board.memberships : [];
    const adminMembership = memberships.find(m => m?.memberType === 'admin' && !m.deactivated);
    if (adminMembership?.idMember) {
        const match = members.find(m => m.id === adminMembership.idMember);
        if (match) return match;
    }
    return members[0];
}

function selectCardCreator(card) {
    const actions = Array.isArray(card?.actions) ? card.actions : [];
    const createAction = actions.find(a => a?.type === 'createCard' && a?.memberCreator)
        || [...actions].reverse().find(a => a?.memberCreator);
    if (createAction?.memberCreator) return createAction.memberCreator;
    if (Array.isArray(card?.members) && card.members.length) return card.members[0];
    return null;
}

function formatAvatar(owner) {
    if (!owner?.avatarUrl) return null;
    return owner.avatarUrl.endsWith('.png') ? owner.avatarUrl : `${owner.avatarUrl}/170.png`;
}

export default async function trello(url) {
    try {
        const parsed = normalizeUrl(url, 'https://trello.com');
        if (!parsed || !TRELLO_HOSTS.has(parsed.hostname.toLowerCase())) {
            return { error: 'Invalid Trello board or card URL' };
        }

        const match = parsed.pathname.match(/^\/(b|c)\/([A-Za-z0-9]{6,16})(?:\/[^/?#]+)?\/?$/i);
        if (!match) return { error: 'Only Trello board (/b/<id>) and card (/c/<id>) share URLs are supported' };

        const kind = match[1].toLowerCase();
        const shortLink = match[2];
        const endpoint = `https://trello.com/${kind}/${encodeURIComponent(shortLink)}.json`;
        const { error, html } = await fetchHtml(endpoint, {
            Accept: 'application/json',
        }, { allowedRedirectHosts: ['trello.com', 'www.trello.com'] });
        if (error) return { error: `Trello ${kind === 'c' ? 'card' : 'board'} request failed: ${error}` };

        const payload = JSON.parse(html);
        const owner = kind === 'c' ? selectCardCreator(payload) : selectBoardOwner(payload);
        if (!owner || (!owner.id && !owner.username && !owner.fullName)) {
            return { error: `Trello ${kind === 'c' ? 'card' : 'board'} does not expose public member identity data` };
        }

        return {
            data: compactData({
                user_id: owner.id,
                username: owner.username,
                name: owner.fullName,
                profile_url: owner.username ? `https://trello.com/${encodeURIComponent(owner.username)}` : null,
                avatar_url: formatAvatar(owner),
                organization_id: payload.idOrganization,
                title: payload.name,
                share_id: shortLink,
                share_type: kind === 'c' ? 'shared-card' : 'shared-board',
                share_url: payload.shortUrl || `https://trello.com/${kind}/${shortLink}`,
            }),
        };
    } catch (err) {
        return { error: err.message };
    }
}
