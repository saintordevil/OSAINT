import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import spotify from '../src/modules/spotify.js';
import { detectPlatform, loadParser } from '../src/router.js';

const shareUrl = 'https://www.spotify.com/wrapped-share/example-card';
function mockPage(t, html, url = shareUrl) {
    const original = globalThis.fetch;
    globalThis.fetch = async () => {
        const res = new Response(html);
        Object.defineProperty(res, 'url', { value: url });
        return res;
    };
    t.after(() => { globalThis.fetch = original; });
}

test('synthetic Wrapped fixture parses through localized Markdown dispatch', async t => {
    const url = 'https://www.spotify.com/de/wrapped-share/0123456789abcdef0123456789abcdef/';
    const html = await readFile(new URL('./fixtures/spotify-wrapped.html', import.meta.url), 'utf8');
    mockPage(t, html, url);
    const pasted = `[Wrapped](<${url}>)`;
    assert.equal(detectPlatform(pasted)?.name, 'spotify');
    const result = await (await loadParser('spotify'))(pasted);
    assert.equal(result.data?.sender_name, 'From Example Listener');
    assert.equal(result.data?.story_type, 'clubs');
    assert.equal(result.data?.share_card_id, 'example-clubs-2');
    assert.equal(result.data?.is_sharer_identity, true);
});

test('localized Wrapped URLs route consistently with the parser', () => {
    for (const url of [shareUrl, 'https://www.spotify.com/gb/wrapped-share/example-card',
        'https://www.spotify.com/en-GB/wrapped-share/example-card/',
        'https://open.spotify.com/wrapped/share/example-card',
        'https://open.spotify.com/wrapped-share/example-card']) {
        assert.equal(detectPlatform(url)?.name, 'spotify', url);
    }
    assert.equal(detectPlatform(shareUrl + '/unrelated'), null);
});

test('Wrapped JSON preserves escaped quotes, backslashes and Unicode', async t => {
    const name = 'From A "quoted" \\ name \u00e9';
    mockPage(t, `<script type="application/json">${JSON.stringify({shareData:{sender_name:name, image_alt:'A } card',story_type:'top_artist'}})}</script>`);
    const result = await spotify(shareUrl);
    assert.equal(result.error, undefined);
    assert.equal(result.data?.sender_name, name);
    assert.equal(result.data?.display_name, name.slice(5));
    assert.equal(result.data?.share_card_text, 'A } card');
});

test('Wrapped streamed JSON is decoded as JSON before reading its shareData', async t => {
    const data = { shareData: { sender_name: 'From A "quoted" \\ name', story_type: 'top_artist' } };
    const chunk = '5:' + JSON.stringify(data) + '\n';
    mockPage(t, `<script>self.__next_f.push(${JSON.stringify([1,chunk])})</script>`);
    const result = await spotify(shareUrl);
    assert.equal(result.data?.sender_name, data.shareData.sender_name);
    assert.equal(result.data?.story_type, 'top_artist');
});

test('Wrapped ignores unrelated sender fields and does not mix separate objects', async t => {
    mockPage(t, JSON.stringify({decoy:{sender_name:'From Wrong',story_type:'wrong'},shareData:{sender_name:'From Right'}}));
    const parser = await loadParser('spotify');
    const result = await parser(shareUrl);
    assert.equal(result.data?.sender_name, 'From Right');
    assert.equal(result.data?.story_type, undefined);
    assert.equal(result.data?.identity_role, 'actual_sharer');
});

test('Wrapped rejects unrelated, empty and conflicting sender data', async t => {
    for (const html of [JSON.stringify({sender_name:'From Decoy'}), JSON.stringify({shareData:{sender_name:'   '}}),
        JSON.stringify([{shareData:{sender_name:'From Alice'}},{shareData:{sender_name:'From Bob'}}])]) {
        await t.test(html, async t => {
            mockPage(t,html);
            assert.ok((await spotify(shareUrl)).error);
        });
    }
});

test('Wrapped redirect cannot substitute an unrelated page or share card', async t => {
    mockPage(t, JSON.stringify({shareData:{sender_name:'From Decoy'}}), 'https://www.spotify.com/wrapped-share/different-card');
    assert.ok((await spotify(shareUrl)).error);
});

test('Wrapped joins split Flight data and tolerates identical repeated payloads', async t => {
    const data = {shareData:{sender_name:'From Someone', image_alt:'A ] ) card'}};
    const text = '5:' + JSON.stringify(data) + '\n';
    const split = text.indexOf('sender_name') + 3;
    const html = [text.slice(0,split),text.slice(split)].map(chunk => `<script>self.__next_f.push(${JSON.stringify([1,chunk])})</script>`).join('');
    mockPage(t,html + JSON.stringify(data));
    const result = await spotify(shareUrl);
    assert.equal(result.data?.sender_name,'From Someone');
    assert.equal(result.data?.share_card_text,'A ] ) card');
});

test('Wrapped blocks an external redirect before requesting its destination', async t => {
    const original = globalThis.fetch;
    const requested = [];
    globalThis.fetch = async url => {
        requested.push(String(url));
        return new Response('', {status:302,headers:{location:'https://unrelated.example/card'}});
    };
    t.after(() => { globalThis.fetch = original; });
    assert.match((await spotify(shareUrl)).error, /Unexpected redirect host/);
    assert.deepEqual(requested,[shareUrl]);
});
