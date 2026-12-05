// Civitai shared model analyzer
// Queries Civitai's public v1 models API to reveal creator username, profile URL, and avatar.

import { compactData, fetchHtml, normalizeUrl } from './_helpers.js';

const CIVITAI_HOSTS = new Set(['civitai.com', 'www.civitai.com']);

export default async function civitai(url) {
    try {
        const parsed = normalizeUrl(url, 'https://civitai.com');
        if (!parsed || !CIVITAI_HOSTS.has(parsed.hostname.toLowerCase())) {
            return { error: 'Invalid Civitai share URL' };
        }

        const match = parsed.pathname.match(/^\/models\/(\d{1,12})(?:\/[^/?#]+)?\/?$/i);
        if (!match) return { error: 'Only Civitai /models/<id> share URLs are supported' };

        const modelId = match[1];
        const { error, html } = await fetchHtml(`https://civitai.com/api/v1/models/${encodeURIComponent(modelId)}`, {
            Accept: 'application/json',
        }, { allowedRedirectHosts: ['civitai.com', 'www.civitai.com'] });
        if (error) {
            if (error.includes('451')) return { error: 'Civitai API is region-blocked from this network (HTTP 451)' };
            return { error: `Civitai API request failed: ${error}` };
        }

        const model = JSON.parse(html);
        const creator = model?.creator;
        if (!creator?.username) {
            return { error: 'Civitai model does not expose creator metadata' };
        }

        return {
            data: compactData({
                username: creator.username,
                name: creator.username,
                profile_url: `https://civitai.com/user/${encodeURIComponent(creator.username)}`,
                avatar_url: creator.image,
                title: model.name,
                share_id: String(model.id || modelId),
                share_type: 'model-share',
                share_url: `https://civitai.com/models/${modelId}`,
            }),
        };
    } catch (err) {
        return { error: err.message };
    }
}
