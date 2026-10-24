import test from 'node:test';
import assert from 'node:assert/strict';
import { detectPlatform, loadParser } from '../src/router.js';
import { parseSubmittedInput } from '../src/input.js';

test('whole-link paste wrappers reach both detection and the parser', async () => {
    const url = 'https://wa.me/447700900000';
    const parser = await loadParser('whatsapp');
    for (const input of [url, 'wa.me/447700900000', '//wa.me/447700900000', `<${url}>`,
        `"${url}"`, `'${url}'`, `\`${url}\``, `“${url}”`, `[Contact](${url})`, `[${url}](${url})`]) {
        assert.equal(detectPlatform(input)?.name, 'whatsapp', input);
        assert.equal((await parser(input)).data?.phone_number, '447700900000', input);
    }
});

test('HTML query separators are decoded once without changing encoded values or plus signs', async () => {
    const parser = await loadParser('steamtrade');
    const result = await parser('<https://steamcommunity.com/tradeoffer/new/?partner=123&amp;token=Ab%2BCD_ef>');
    assert.equal(result.error, undefined);
    assert.equal(result.data?.share_token, 'Ab+CD_ef');
});

test('ambiguous text and malformed URLs never silently become another target', () => {
    for (const input of [
        'https://wa.me/447700900000 https://wa.me/447700900001',
        'https://wa.me/447700900000\n/extra',
        'https://wa.me/447700\t900000',
        'https://wa.me:8443/447700900000',
        'https://wa.me\\447700900000',
        'https://wa.me/447700900000?x=%ZZ',
        '[https://wa.me/447700900000](https://evil.example/)',
        'https://evil.example/?next=https://wa.me/447700900000',
        'https://evil.example/#https://wa.me/447700900000',
        '<https://user:pass@wa.me/447700900000>',
        'https://wa.me/' + 'a'.repeat(33_000),
    ]) assert.equal(detectPlatform(input), null, input.slice(0,150));
});

test('normalization preserves encoded delimiters, punctuation, case and NetEase fragments', () => {
    const inputs = [
        'https://www.instagram.com/reel/MixedCase/?igsh=Ab%2BCD%3D&note=a%26amp%3Bb',
        'https://music.163.com/#/song?id=123&userid=456',
        'https://www.spotify.com/wrapped-share/AbC?value=a+(b).',
        'https://www.spotify.com/wrapped-share/AbC?value=%2526',
        'https://example.com/path&amp;part=value',
        'https://example.com/?value=unchanged&amp;amp;token=opaque',
    ];
    for (const url of inputs) {
        assert.equal(parseSubmittedInput(url).url?.href, url);
        assert.equal(parseSubmittedInput(`[label](${url})`).url?.href, url);
        assert.equal(parseSubmittedInput(parseSubmittedInput(url).url).url?.href, url);
    }
    assert.equal(parseSubmittedInput('https://example.com/?id=123&#38;user=456').url?.searchParams.get('user'), '456');
});
