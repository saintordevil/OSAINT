// Read sender fields from the specific public Wrapped shareData object.
import { extractJsonObjects, fetchHtml } from './_helpers.js';
import { parseSubmittedInput } from '../input.js';
import { SPOTIFY_HOSTS, spotifyShareRoute } from '../spotify-url.js';

const HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    'Accept': 'text/html,application/xhtml+xml',
};

// Next.js Flight contains JSON strings, not unescaped JSON objects. Read only
// data frames and join them in order, including objects split across frames.
// Page scripts are never evaluated.
function flightData(html) {
    const marker = /self\.__next_f\.push\(\s*(?=\[)/g;
    const chunks = [];
    while (marker.exec(html)) {
        const start = marker.lastIndex;
        let depth = 0;
        let inString = false;
        let escaped = false;
        let end = -1;
        for (let i = start; i < html.length; i++) {
            const char = html[i];
            if (inString) {
                if (escaped) escaped = false;
                else if (char === '\\') escaped = true;
                else if (char === '"') inString = false;
                continue;
            }
            if (char === '"') inString = true;
            else if (char === '[') depth++;
            else if (char === ']' && --depth === 0) { end = i + 1; break; }
        }
        if (end < 0) break;
        try {
            const frame = JSON.parse(html.slice(start, end));
            if (frame[0] === 1 && typeof frame[1] === 'string') chunks.push(frame[1]);
        } catch { /* A malformed frame is not sender evidence. */ }
        marker.lastIndex = end;
    }
    return chunks.join('');
}

function extractShareData(html) {
    const objects = [...extractJsonObjects(html, 'shareData'), ...extractJsonObjects(flightData(html), 'shareData')];
    const candidates = objects.filter(value => typeof value.sender_name === 'string' && value.sender_name.trim());
    if (!candidates.length) return { error: 'Spotify Wrapped share page does not expose sender data' };

    const fields = ['sender_name', 'short_sender_name', 'sender_image_url', 'image_alt', 'story_type', 'share_card_id'];
    const selected = candidates.map(value => Object.fromEntries(fields
        .filter(field => typeof value[field] === 'string' && value[field].trim())
        .map(field => [field, value[field]])));
    if (new Set(selected.map(value => JSON.stringify(value))).size > 1) {
        return { error: 'Spotify Wrapped page contains conflicting share data; sender attribution is ambiguous' };
    }

    const { sender_name, short_sender_name, image_alt, ...rest } = selected[0];
    return { data: {
        sender_name,
        display_name: sender_name.replace(/^From\s+/i, '').trim() || sender_name.trim(),
        ...(short_sender_name && short_sender_name !== sender_name ? { short_sender_name } : {}),
        ...(image_alt ? { share_card_text: image_alt } : {}),
        ...rest,
    } };
}

export default async function spotify(rawUrl) {
    try {
        const { url } = parseSubmittedInput(rawUrl);
        const route = spotifyShareRoute(url);
        if (!route) return { error: 'Invalid Spotify Wrapped share URL' };

        const { error, res, html } = await fetchHtml(url, HEADERS, { allowedRedirectHosts: SPOTIFY_HOSTS });
        if (error) return { error: `Spotify Wrapped share page request failed: ${error}` };
        const resolved = spotifyShareRoute(parseSubmittedInput(res.url || url.href).url);
        if (!resolved || resolved.shareId !== route.shareId) {
            return { error: 'Spotify did not resolve to the requested Wrapped share card' };
        }
        const shareData = extractShareData(html);
        if (shareData.error) return shareData;
        return {
            data: {
                share_id: route.shareId,
                share_type: route.route,
                ...shareData.data,
                resolved_url: res.url || url.href,
            },
        };
    } catch (err) {
        return { error: err.message };
    }
}
