// Notion public shared page analyzer
// Queries Notion's public page metadata endpoints (getPublicPageData / loadCachedPageChunk)
// to extract creator/editor user ID, workspace name, and public user profile fields.

import { cleanText, compactData, normalizeUrl } from './_helpers.js';

const TIMEOUT_MS = 15_000;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function isNotionHost(hostname) {
    const host = String(hostname || '').toLowerCase();
    return host === 'notion.so' || host === 'www.notion.so' || host.endsWith('.notion.site');
}

export function extractNotionPageId(parsed) {
    const match = parsed.pathname.match(/([a-f0-9]{32}|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})\/?$/i);
    if (!match) return null;
    const raw = match[1].replace(/-/g, '').toLowerCase();
    return `${raw.slice(0, 8)}-${raw.slice(8, 12)}-${raw.slice(12, 16)}-${raw.slice(16, 20)}-${raw.slice(20)}`;
}

async function postNotion(endpoint, body, signal) {
    const res = await fetch(`https://www.notion.so/api/v3/${endpoint}`, {
        method: 'POST',
        redirect: 'manual',
        headers: {
            'User-Agent': UA,
            'Content-Type': 'application/json',
            'Accept': 'application/json',
        },
        body: JSON.stringify(body),
        signal,
    });
    if (!res.ok) return null;
    return res.json().catch(() => null);
}

export default async function notion(url) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    timer.unref?.();

    try {
        const parsed = normalizeUrl(url, 'https://www.notion.so');
        if (!parsed || !isNotionHost(parsed.hostname)) {
            return { error: 'Invalid Notion public share URL' };
        }

        const pageId = extractNotionPageId(parsed);
        if (!pageId) return { error: 'Notion URL does not contain a valid 32-character page ID' };

        const [pubData, chunk] = await Promise.all([
            postNotion('getPublicPageData', {
                type: 'block-space',
                name: 'page',
                blockId: pageId,
                requestedOnPublicDomain: parsed.hostname.toLowerCase().endsWith('.notion.site'),
            }, controller.signal),
            postNotion('loadCachedPageChunk', {
                page: { id: pageId },
                limit: 20,
                cursor: { stack: [] },
                chunkNumber: 0,
                verticalColumns: false,
            }, controller.signal),
        ]);

        const recordMap = chunk?.recordMap || {};
        const pageBlock = recordMap.block?.[pageId]?.value;
        const users = Object.values(recordMap.notion_user || {})
            .map(entry => entry?.value)
            .filter(Boolean);
        const creatorId = pageBlock?.created_by_id || pageBlock?.last_edited_by_id || null;
        const user = (creatorId ? users.find(u => u.id === creatorId) : null) || users[0] || null;
        const fullName = user
            ? cleanText(user.name || [user.given_name, user.family_name].filter(Boolean).join(' '))
            : null;
        const workspace = pubData?.spaceName ? cleanText(pubData.spaceName) : null;
        const domain = pubData?.spaceDomain || (parsed.hostname.endsWith('.notion.site') ? parsed.hostname.split('.')[0] : null);

        if (!user?.id && !creatorId && !fullName && !workspace) {
            return { error: 'Notion page is private or does not expose public owner metadata' };
        }

        return {
            data: compactData({
                user_id: user?.id || creatorId,
                name: fullName || workspace,
                email: user?.email,
                avatar_url: user?.profile_photo,
                organization_id: pubData?.spaceId,
                site: domain ? `${domain}.notion.site` : null,
                share_id: pageId,
                share_type: 'public-page',
                share_url: parsed.toString(),
            }),
        };
    } catch (err) {
        return { error: controller.signal.aborted ? `Notion request timed out after ${TIMEOUT_MS}ms` : err.message };
    } finally {
        clearTimeout(timer);
    }
}
