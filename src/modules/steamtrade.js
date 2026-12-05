// Steam trade offer link parser.
// Decodes partner Account ID to SteamID64 and enriches with public Steam XML profile metadata.

import { cleanText, compactData, fetchHtml, normalizeUrl } from './_helpers.js';

const STEAM_ID64_BASE = 76561197960265728n;
const STEAM_HOSTS = new Set(['steamcommunity.com', 'www.steamcommunity.com']);

export async function fetchSteamXmlProfile(steamId64) {
    try {
        const { error, html } = await fetchHtml(
            `https://steamcommunity.com/profiles/${encodeURIComponent(steamId64)}/?xml=1`,
            { Accept: 'application/xml,text/xml' },
            { allowedRedirectHosts: host => STEAM_HOSTS.has(host.toLowerCase()), timeoutMs: 8_000 },
        );
        if (error || !html || !html.includes('<profile>')) return {};

        const cdata = tag => {
            const m = html.match(new RegExp(`<${tag}><!\\[CDATA\\[([\\s\\S]*?)\\]\\]><\\/${tag}>`, 'i'));
            return m ? cleanText(m[1]) : null;
        };
        const plain = tag => {
            const m = html.match(new RegExp(`<${tag}>([^<]+)<\\/${tag}>`, 'i'));
            return m ? cleanText(m[1]) : null;
        };

        return compactData({
            name: cdata('steamID'),
            username: cdata('customURL'),
            avatar_url: cdata('avatarFull') || cdata('avatarMedium'),
            created_at: plain('memberSince'),
            country: cdata('location'),
        });
    } catch {
        return {};
    }
}

export default async function steamtrade(url) {
    try {
        const parsed = normalizeUrl(url, 'https://steamcommunity.com');
        if (!parsed || !STEAM_HOSTS.has(parsed.hostname.toLowerCase()) || !/^\/tradeoffer\/new\/?$/i.test(parsed.pathname)) {
            return { error: 'Invalid Steam trade offer URL' };
        }

        const partner = parsed.searchParams.get('partner');
        const token = parsed.searchParams.get('token');
        if (!partner || !/^\d+$/.test(partner)) {
            return { error: 'Steam trade URL does not include a numeric partner account ID' };
        }

        const steamId64 = (STEAM_ID64_BASE + BigInt(partner)).toString();
        const profile = await fetchSteamXmlProfile(steamId64);
        return { data: compactData({
            account_id: partner,
            user_id: steamId64,
            ...profile,
            share_token: token,
            profile_url: `https://steamcommunity.com/profiles/${steamId64}`,
            share_type: 'trade-link',
        }) };
    } catch (err) {
        return { error: err.message };
    }
}
