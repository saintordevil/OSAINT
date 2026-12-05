// Steam Quick Friend Invite link parser (s.team/p/<code1>-<code2>/<token>)
// Decodes Valve's custom consonant-hex alphabet (bcdfghjkmnpqrtvw) offline to
// Account ID and SteamID64, then enriches via public Steam XML profile metadata.

import { compactData, normalizeUrl } from './_helpers.js';
import { fetchSteamXmlProfile } from './steamtrade.js';

const STEAM_ID64_BASE = 76561197960265728n;
const ALPHABET = 'bcdfghjkmnpqrtvw';

export function decodeSteamQuickInviteCode(code) {
    const cleaned = String(code || '').replace(/-/g, '').toLowerCase();
    if (!cleaned || cleaned.length > 8) return null;

    let hex = '';
    for (const ch of cleaned) {
        const idx = ALPHABET.indexOf(ch);
        if (idx < 0) return null;
        hex += idx.toString(16);
    }

    const accountId = BigInt(`0x${hex}`);
    if (accountId <= 0n || accountId > 0xffffffffn) return null;
    return accountId;
}

export default async function steaminvite(url) {
    try {
        const parsed = normalizeUrl(url, 'https://s.team');
        if (!parsed || parsed.hostname.toLowerCase() !== 's.team') {
            return { error: 'Invalid Steam quick invite URL' };
        }

        const match = parsed.pathname.match(/^\/p\/([bcdfghjkmnpqrtvw-]+)(?:\/([A-Za-z0-9_-]+))?\/?$/i);
        if (!match) return { error: 'Invalid Steam quick invite URL' };

        const accountId = decodeSteamQuickInviteCode(match[1]);
        if (!accountId) return { error: 'Steam quick invite code could not be decoded to a valid Account ID' };

        const steamId64 = (STEAM_ID64_BASE + accountId).toString();
        const profile = await fetchSteamXmlProfile(steamId64);

        return {
            data: compactData({
                account_id: accountId.toString(),
                user_id: steamId64,
                ...profile,
                share_token: match[2] || null,
                profile_url: `https://steamcommunity.com/profiles/${steamId64}`,
                share_type: 'friend-invite',
                share_url: parsed.toString(),
            }),
        };
    } catch (err) {
        return { error: err.message };
    }
}
