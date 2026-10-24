// Normalize a whole submitted link, never a URL hidden inside another URL or prose.
const MAX_INPUT_LENGTH = 32_768;
const WRAPPERS = new Map([['"', '"'], ["'", "'"], ['`', '`'], ['<', '>'], ['“', '”'], ['‘', '’']]);

export function parseSubmittedInput(raw) {
    let input = String(raw ?? '').trim();
    if (!input) return { error: 'No URL provided. Use --help for usage.' };
    if (input.length > MAX_INPUT_LENGTH) return { error: 'URL is too long (maximum 32768 characters).' };

    // Only unwrap complete containers. Keep punctuation and percent-encoded
    // values inside the destination intact, since they may be part of a token.
    for (let depth = 0; depth < 3; depth++) {
        const closing = WRAPPERS.get(input[0]);
        if (closing && input.endsWith(closing)) {
            input = input.slice(1, -1).trim();
            continue;
        }
        const markdown = input.match(/^\[[^\]\r\n]*\]\((\S+)\)$/);
        if (markdown) {
            input = markdown[1];
            continue;
        }
        break;
    }

    if (!input || /[\s\u0000-\u001f\u007f-\u009f<>"`\\]/u.test(input)) {
        return { error: 'Paste one complete URL, without surrounding text or internal whitespace.' };
    }
    if (/%(?![a-f0-9]{2})/i.test(input)) return { error: 'Invalid URL: malformed percent escape.' };

    // HTML-copied query delimiters only, never decode an entire URL or a value.
    const queryStart = input.indexOf('?');
    if (queryStart >= 0) input = input.slice(0, queryStart) + input.slice(queryStart)
        .replace(/&(?:amp|#0*38|#x0*26);(?=[a-z0-9_.~-]+=)/gi, '&');
    try {
        const parsed = new URL(input.startsWith('//') ? `https:${input}`
            : /^[a-z][a-z0-9+.-]*:/i.test(input) ? input : `https://${input}`);
        if (parsed.protocol !== 'https:') return { error: 'Only HTTPS links are supported.' };
        if (parsed.username || parsed.password) return { error: 'URLs containing credentials are not supported.' };
        if (!parsed.hostname || parsed.port) return { error: 'Use a public HTTPS link with the default port.' };
        return { url: parsed };
    } catch {
        return { error: 'Invalid URL. Paste one complete HTTPS link.' };
    }
}
