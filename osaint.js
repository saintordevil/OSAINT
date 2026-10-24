#!/usr/bin/env node

// ─── OSAINT ──────────────────────────────────────────────────────────────────
// Share Link Intelligence - Reveal public metadata behind share links

import { printBanner, printTargetBox, printResults, printError, printPlatformList, printHelp, printCommands, printHowTo, displayName } from './src/banner.js';
import { getSpinner, runStep, resetSteps } from './src/spinner.js';
import { detectPlatform, listPlatforms, loadParser, unsupportedUrlReason } from './src/router.js';
import { parseSubmittedInput } from './src/input.js';
import { closeTLS } from './src/modules/_tls.js';
import { C, G, R, DG, DIM, W, RST, escapeJsonForTerminal } from './src/colors.js';

// ─── ARGS ────────────────────────────────────────────────────────────────────

const args = process.argv.slice(2);
const flags = {
    json:     args.includes('--json')     || args.includes('-j'),
    quiet:    args.includes('--quiet')    || args.includes('-q'),
    list:     args.includes('--list')     || args.includes('-l'),
    test:     args.includes('--test'),
    help:     args.includes('--help')     || args.includes('-h'),
    banner:   args.includes('--banner'),
    animations: args.includes('--animations') || args.includes('--anim'),
    commands: args.includes('--commands') || args.includes('--cmd'),
    howto:    args.includes('--howto')    || args.includes('--how'),
    setBanner:  args.find(a => a.startsWith('--set-banner='))?.split('=')[1],
    setLoading: args.find(a => a.startsWith('--set-loading='))?.split('=')[1],
    setIdle:    args.find(a => a.startsWith('--set-idle='))?.split('=')[1],
    animDemo:   args.find(a => a.startsWith('--anim-demo='))?.split('=')[1],
};
const urlArguments = args.filter(a => !a.startsWith('-'));

function parseIndex(value) {
    return /^\d+$/.test(String(value || '')) ? Number(value) : Number.NaN;
}

// ─── CLEANUP ─────────────────────────────────────────────────────────────────

async function cleanup() {
    const s = getSpinner();
    s.stop();
    if (process.stdout.isTTY) process.stdout.write('\x1b[?25h');
    try { await closeTLS(); } catch {}
}

function printJson(payload) {
    console.log(escapeJsonForTerminal(JSON.stringify(payload, null, 2)));
}

function outputError(message) {
    if (flags.json) {
        printJson({ error: message });
    } else {
        printError(message);
    }
}

function fail(message, exitCode = 1) {
    outputError(message);
    process.exitCode = exitCode;
}

process.on('SIGINT', async () => { await cleanup(); process.exit(130); });
process.on('SIGTERM', async () => { await cleanup(); process.exit(143); });
process.on('uncaughtException', async (err) => { await cleanup(); outputError(err.message); process.exit(1); });

// ─── MAIN ────────────────────────────────────────────────────────────────────

async function main() {
    const s = getSpinner();

    if (flags.setBanner) {
        const { setBannerStyle, getBannerStyleNames } = await import('./src/banner.js');
        const names = getBannerStyleNames();
        const num = parseIndex(flags.setBanner);
        if (isNaN(num) || num < 1 || num > names.length) {
            console.log(`\n   ${R}Invalid style.${RST} Pick 1-${names.length}:\n`);
            names.forEach((n, i) => console.log(`   ${C}${i + 1}${RST}  ${W}${n}${RST}`));
            console.log('');
            process.exitCode = 2;
            return;
        }
        setBannerStyle(num);
        console.log(`\n   ${C}>>>${RST} ${W}Banner set to Style ${num}: ${names[num - 1]}${RST}\n`);
        printBanner();
        return;
    }

    if (flags.setLoading) {
        const { setLoadingAnimation, getAnimationCount, getAnimationNames } = await import('./src/animations.js');
        const count = getAnimationCount();
        const num = parseIndex(flags.setLoading);
        if (isNaN(num) || num < 1 || num > count) {
            console.log(`\n   ${R}Invalid animation.${RST} Pick 1-${count}. Run ${W}--animations${RST} to see all.\n`);
            process.exitCode = 2;
            return;
        }
        setLoadingAnimation(num);
        const names = getAnimationNames();
        console.log(`\n   ${C}>>>${RST} ${W}Loading animation set to ${num}: ${names[num - 1]}${RST}\n`);
        return;
    }

    if (flags.setIdle) {
        const { setIdleAnimation, getAnimationCount, getAnimationNames } = await import('./src/animations.js');
        const count = getAnimationCount();
        const num = parseIndex(flags.setIdle);
        if (isNaN(num) || num < 1 || num > count) {
            console.log(`\n   ${R}Invalid animation.${RST} Pick 1-${count}. Run ${W}--animations${RST} to see all.\n`);
            process.exitCode = 2;
            return;
        }
        setIdleAnimation(num);
        const names = getAnimationNames();
        console.log(`\n   ${C}>>>${RST} ${W}Idle animation set to ${num}: ${names[num - 1]}${RST}\n`);
        return;
    }

    if (flags.animDemo) {
        const { demoAnimation, getAnimationCount } = await import('./src/animations.js');
        const count = getAnimationCount();
        const num = parseIndex(flags.animDemo);
        if (isNaN(num) || num < 1 || num > count) {
            console.log(`\n   ${R}Invalid animation.${RST} Pick 1-${count}. Run ${W}--animations${RST} to see all.\n`);
            process.exitCode = 2;
            return;
        }
        await demoAnimation(num);
        return;
    }

    if (flags.animations) {
        const { showAnimationPreviews } = await import('./src/animations.js');
        showAnimationPreviews();
        return;
    }

    if (flags.banner) {
        const { showBannerPreviews } = await import('./src/banner.js');
        showBannerPreviews();
        return;
    }

    if (flags.commands) {
        printBanner();
        printCommands();
        return;
    }

    if (flags.howto) {
        printBanner();
        printHowTo();
        return;
    }

    if (flags.help) {
        if (!flags.quiet) printBanner();
        printHelp();
        return;
    }

    if (flags.list) {
        if (!flags.quiet) printBanner();
        printPlatformList(listPlatforms());
        return;
    }

    if (flags.test) {
        await selfTest();
        return;
    }

    if (!urlArguments.length) {
        if (!flags.quiet && !flags.json) printBanner();
        fail('No URL provided. Use --help for usage.', 2);
        return;
    }

    // ── Analysis pipeline ────────────────────────────────────────────────

    if (!flags.quiet && !flags.json) printBanner();

    if (urlArguments.length !== 1) {
        fail('Provide exactly one URL, wrapped in double quotes. Multiple arguments are not analyzed.', 2);
        return;
    }
    const submitted = parseSubmittedInput(urlArguments[0]);
    if (submitted.error) {
        fail(submitted.error, 2);
        return;
    }
    const url = submitted.url.href;

    // Detect platform first (quick, no spinner needed)
    const platform = detectPlatform(url);
    if (!platform) {
        fail(unsupportedUrlReason(url), 2);
        return;
    }

    if (flags.json) {
        const parser = await loadParser(platform.name);
        const result = await parser(url);
        printJson(result.error ? { error: result.error } : result.data);
        if (result.error) process.exitCode = 1;
        return;
    }

    if (flags.quiet) {
        const parser = await loadParser(platform.name);
        const result = await parser(url);
        if (result.error) fail(result.error);
        else printResults(result.data, platform.name);
        return;
    }

    // Show target info before spinner starts
    printTargetBox(platform.name, url);

    // Start spinner - all steps animate together from here
    s.reset();

    // Step 1: Load module
    const pName = displayName(platform.name);
    const parser = await runStep(`Loading ${pName} module`, async () => {
        const p = await loadParser(platform.name);
        if (!p) throw new Error(`No parser found for ${pName}`);
        return p;
    });

    // Step 2: Analyze
    const result = await runStep(`Analyzing ${pName} share link`, async () => {
        return await parser(url);
    });

    // Step 3: Process
    if (result.error) {
        s.stop();
        console.log('');
        fail(result.error);
        return;
    }

    await runStep('Processing results', async () => {}, { doneMsg: 'Analysis complete' });

    // Let rain animate on all completed lines for a good while
    s.idle('');
    if (s.isTTY) await new Promise(r => setTimeout(r, 2500));

    // Stop spinner, print results
    s.stop();
    console.log('');

    // Output
    printResults(result.data, platform.name);
}

// ─── SELF TEST ───────────────────────────────────────────────────────────────

async function selfTest() {
    printBanner();
    const s = getSpinner();
    const platformCount = listPlatforms().length;

    s.reset();

    // Test 1: Router
    await runStep('Testing URL router', async () => {
        const tests = [
            ['https://vm.tiktok.com/abc123/',            'tiktok'],
            ['https://www.instagram.com/reel/abc123/',   'instagram'],
            ['https://www.xiaohongshu.com/explore/abc123?appuid=0123456789abcdef01234567', 'xiaohongshu'],
            ['https://www.bilibili.com/video/BV1xx411c7mD/?mid=123456', 'bilibili'],
            ['https://pan.baidu.com/share/link?shareid=123&uk=456', 'baidu'],
            ['https://music.163.com/song/12345678/?userid=123456789', 'netease'],
            ['https://www.zhihu.com/question/123?utm_member=MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY%3D', 'zhihu'],
            ['https://discord.gg/abc123',                'discord'],
            ['https://claude.ai/share/abcd-1234-efgh',   'claude'],
            ['https://www.perplexity.ai/search/query',   'perplexity'],
            ['https://x-my.sharepoint.com/:f:/g/personal/a_b_c_com/x', 'microsoft'],
            ['https://pin.it/abc123',                    'pinterest'],
            ['https://x.substack.com/@user/note/1?r=a',  'substack'],
            ['https://suno.com/s/abc-123',               'suno'],
            ['https://www.spotify.com/wrapped-share/0123456789abcdef0123456789abcdef', 'spotify'],
            ['youtube.com/clip/UgkxExampleClipIdentifier000000000000', 'youtube'],
            ['photos.app.goo.gl/ExampleAlbumLink', 'googlephotos'],
            ['https://partiful.com/e/example-event', 'partiful'],
            ['https://lu.ma/example-event',                    'luma'],
            ['https://www.eventbrite.com/e/example-event-tickets-1234567890', 'eventbrite'],
            ['https://teams.microsoft.com/l/meetup-join/19%3ameeting_test%40thread.v2/0?context=%7B%22Tid%22%3A%2211111111-1111-1111-1111-111111111111%22%2C%22Oid%22%3A%2222222222-2222-2222-2222-222222222222%22%7D', 'teams'],
            ['https://wa.me/447700900000',              'whatsapp'],
            ['https://wpa.qq.com/msgrd?v=3&uin=123456789&site=qq&menu=yes', 'qqcontact'],
            ['https://steamcommunity.com/tradeoffer/new/?partner=123456&token=abcdEF12', 'steamtrade'],
            ['https://onedrive.live.com/?cid=0123456789ABCDEF&id=0123456789ABCDEF%21108516', 'onedrive'],
            ['https://cash.app/$exampleuser',               'cashapp'],
            ['https://venmo.com/u/example-user',         'venmo'],
            ['https://paypal.me/exampleuser',            'paypalme'],
            ['https://ko-fi.com/exampleuser',            'kofi'],
            ['https://buymeacoffee.com/exampleuser',     'buymeacoffee'],
            ['https://patreon.com/exampleuser',          'patreon'],
            ['https://linktr.ee/exampleuser',            'linktree'],
            ['https://beacons.ai/exampleuser',           'beacons'],
            ['https://calendly.com/exampleuser/30min',   'calendly'],
            ['https://cal.com/exampleuser',                 'calcom'],
            ['https://tidycal.com/example/15-minute-meeting', 'tidycal'],
            ['https://example.youcanbook.me',            'youcanbookme'],
            ['https://savvycal.com/example/intro',       'savvycal'],
            ['https://app.acuityscheduling.com/schedule.php?owner=12345678', 'acuity'],
            ['https://www.tickettailor.com/events/example-organizer/1234567', 'tickettailor'],
            ['https://events.humanitix.com/example-event', 'humanitix'],
            ['https://www.meetup.com/example-group/events/123456789/', 'meetup'],
            ['https://ticketleap.events/tickets/example/event', 'ticketleap'],
            ['https://www.eventzilla.net/e/example-event-2138600000', 'eventzilla'],
            ['https://www.universe.com/events/example-event-tickets-ABC123', 'universe'],
            ['https://www.loom.com/share/0123456789abcdef0123456789abcdef', 'loom'],
            ['https://medal.tv/games/counter-strike-2/clips/ExampleClip123456', 'medal'],
            ['https://clips.twitch.tv/TestClipSlug',     'twitch'],
            ['https://reddit.com/r/test/s/abc123',       'reddit'],
            ['https://stackoverflow.com/q/123456/123456789', 'stackexchange'],
        ];
        let pass = 0;
        for (const [u, expected] of tests) {
            const r = detectPlatform(u);
            if (r?.name === expected) pass++;
        }
        if (pass !== tests.length) throw new Error(`${pass}/${tests.length} passed`);

        const falseRoutes = [
            'https://evil.example/?next=https://youtube.com/clip/UgkxExampleClipIdentifier000000000000',
            'https://evil.example/?next=https://photos.app.goo.gl/ExampleAlbumLink',
            'https://evil.example/?next=https://partiful.com/e/example-event',
            'https://evil.example/?next=https://lu.ma/example-event',
            'https://evil.example/?next=https://www.eventbrite.com/e/example-event-tickets-1234567890',
            'https://evil.example/?next=https://teams.microsoft.com/l/meetup-join/x',
            'https://evil.example/?next=https://wa.me/447700900000',
            'https://evil.example/?next=https://cash.app/$exampleuser',
            'https://evil.example/?next=https://cal.com/exampleuser',
            'https://evil.example/?next=https://www.loom.com/share/0123456789abcdef0123456789abcdef',
            'https://evil.example/?next=https://medal.tv/games/counter-strike-2/clips/ExampleClip123456',
        ];
        for (const u of falseRoutes) {
            if (detectPlatform(u)) throw new Error(`False route matched: ${u}`);
        }
    }, { doneMsg: `Router: all ${platformCount} patterns matched` });

    // Test 2: Module loading
    await runStep('Loading all modules', async () => {
        const platforms = listPlatforms();
        let loaded = 0;
        for (const p of platforms) {
            const parser = await loadParser(p.name);
            if (parser) loaded++;
        }
        if (loaded !== platforms.length) throw new Error(`${loaded}/${platforms.length} loaded`);
    }, { doneMsg: `Modules: all ${platformCount} loaded` });

    // Test 3: Strict parsers
    await runStep('Testing strict parsers', async () => {
        const tg = await loadParser('telegram');
        const tgR = await tg('https://t.me/joinchat/AQAAAA');
        if (tgR.data || !/opaque/i.test(tgR.error || '')) throw new Error('Telegram opaque-hash negative failed');

        const ms = await loadParser('microsoft');
        const msR = await ms('https://x-my.sharepoint.com/:f:/g/personal/john_doe_contoso_com/abc');
        if (msR.data?.site_slug !== 'john_doe_contoso_com' || msR.data?.email_candidate !== 'john.doe@contoso.com') {
            throw new Error('Microsoft parser failed');
        }

        const xhs = await loadParser('xiaohongshu');
        const xhsR = await xhs('https://www.xiaohongshu.com/explore/abc123?appuid=0123456789abcdef01234567&share_from_user_hidden=true&xhsshare=CopyLink');
        if (xhsR.data?.user_id !== '0123456789abcdef01234567') throw new Error('Xiaohongshu parser failed');

        const bili = await loadParser('bilibili');
        const biliR = await bili('https://www.bilibili.com/video/BV1xx411c7mD/?mid=123456&share_session_id=abc');
        if (biliR.data?.user_id !== '123456') throw new Error('Bilibili parser failed');
        const biliProfile = await bili('https://space.bilibili.com/999?mid=123456');
        if (!biliProfile.error) throw new Error('Bilibili strict negative failed');
        const biliLookalike = await bili('https://www.notbilibili.com/video/BV1xx411c7mD/?mid=123456');
        if (!biliLookalike.error) throw new Error('Bilibili host negative failed');

        const baidu = await loadParser('baidu');
        const baiduR = await baidu('https://pan.baidu.com/share/link?shareid=123&uk=456');
        if (baiduR.data?.user_id !== '456') throw new Error('Baidu parser failed');
        const baiduHome = await baidu('https://pan.baidu.com/share/home?uk=456');
        if (!baiduHome.error) throw new Error('Baidu strict negative failed');
        const baiduLookalike = await baidu('https://evilpan.baidu.com/share/link?shareid=123&uk=456');
        if (!baiduLookalike.error) throw new Error('Baidu host negative failed');

        const netease = await loadParser('netease');
        const originalFetch = globalThis.fetch;
        let neteaseR;
        try {
            globalThis.fetch = async () => new Response(JSON.stringify({ profile: {} }), {
                status: 200,
                headers: { 'content-type': 'application/json' },
            });
            neteaseR = await netease('https://music.163.com/song/12345678/?userid=123456789');
        } finally {
            globalThis.fetch = originalFetch;
        }
        if (neteaseR.data?.user_id !== '123456789') throw new Error('NetEase parser failed');
        const neteaseNoUser = await netease('https://music.163.com/song/12345678/?id=12345678');
        if (!neteaseNoUser.error) throw new Error('NetEase strict negative failed');

        const zhihu = await loadParser('zhihu');
        const zhihuR = await zhihu('https://www.zhihu.com/question/123?utm_member=MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY%3D');
        if (zhihuR.data?.user_id !== '0123456789abcdef0123456789abcdef') throw new Error('Zhihu parser failed');
        const zhihuBad = await zhihu('https://www.zhihu.com/question/123?utm_member=bad');
        if (!zhihuBad.error) throw new Error('Zhihu strict negative failed');

        const { normalizeUrl } = await import('./src/modules/_helpers.js');
        const normalizedClip = normalizeUrl('youtube.com/clip/UgkxExampleClipIdentifier000000000000', 'https://www.youtube.com');
        if (normalizedClip?.hostname !== 'youtube.com' || !normalizedClip.pathname.startsWith('/clip/')) {
            throw new Error('Schemeless YouTube URL normalization failed');
        }
        const normalizedPhotos = normalizeUrl('photos.app.goo.gl/ExampleAlbumLink', 'https://photos.app.goo.gl');
        if (normalizedPhotos?.hostname !== 'photos.app.goo.gl') {
            throw new Error('Schemeless Google Photos URL normalization failed');
        }

        const yt = await loadParser('youtube');
        const ytBad = await yt('https://youtube.com/shorts/ExampleId01?si=example-token');
        if (!ytBad.error) throw new Error('YouTube strict negative failed');
        const ytBadSchemeless = await yt('youtube.com/shorts/ExampleId01?si=example-token');
        if (!ytBadSchemeless.error) throw new Error('YouTube schemeless strict negative failed');

        const gp = await loadParser('googlephotos');
        const gpBad = await gp('https://photos.google.com/photo/AF1QipExample');
        if (!gpBad.error) throw new Error('Google Photos strict negative failed');

        const partiful = await loadParser('partiful');
        const partifulBad = await partiful('https://partiful.com/user/alice');
        if (!partifulBad.error) throw new Error('Partiful strict negative failed');

        const luma = await loadParser('luma');
        const lumaBad = await luma('https://luma.com/u/alice');
        if (!lumaBad.error) throw new Error('Lu.ma strict negative failed');

        const eventbrite = await loadParser('eventbrite');
        const eventbriteBad = await eventbrite('https://www.eventbrite.com/o/example-organizer-123456789');
        if (!eventbriteBad.error) throw new Error('Eventbrite strict negative failed');

        const teams = await loadParser('teams');
        const teamsUrl = 'https://teams.microsoft.com/l/meetup-join/19%3ameeting_test%40thread.v2/0?context=%7B%22Tid%22%3A%2211111111-1111-1111-1111-111111111111%22%2C%22Oid%22%3A%2222222222-2222-2222-2222-222222222222%22%7D';
        const teamsR = await teams(teamsUrl);
        if (teamsR.data?.user_id !== '22222222-2222-2222-2222-222222222222') throw new Error('Teams parser failed');
        const teamsBad = await teams('https://teams.microsoft.com/l/meetup-join/19%3ameeting_test%40thread.v2/0?context=%7B%7D');
        if (!teamsBad.error) throw new Error('Teams strict negative failed');
        const teamsBadPath = await teams('https://teams.microsoft.com/l/meetup-join/not-a-meeting/0?context=%7B%22Tid%22%3A%2211111111-1111-1111-1111-111111111111%22%2C%22Oid%22%3A%2222222222-2222-2222-2222-222222222222%22%7D');
        if (!teamsBadPath.error) throw new Error('Teams meeting ID negative failed');

        const whatsapp = await loadParser('whatsapp');
        const whatsappR = await whatsapp('https://wa.me/447700900000');
        if (whatsappR.data?.user_id !== '447700900000') throw new Error('WhatsApp parser failed');
        const whatsappBad = await whatsapp('https://wa.me/notaphone');
        if (!whatsappBad.error) throw new Error('WhatsApp strict negative failed');

        const qqcontact = await loadParser('qqcontact');
        const qqR = await qqcontact('https://wpa.qq.com/msgrd?v=3&uin=123456789&site=qq&menu=yes');
        if (qqR.data?.user_id !== '123456789') throw new Error('QQ contact parser failed');
        const qqBad = await qqcontact('https://wpa.qq.com/msgrd?v=3&site=qq');
        if (!qqBad.error) throw new Error('QQ contact strict negative failed');

        const steamtrade = await loadParser('steamtrade');
        const steamR = await steamtrade('https://steamcommunity.com/tradeoffer/new/?partner=123456&token=abcdEF12');
        if (steamR.data?.account_id !== '123456' || steamR.data?.user_id !== '76561197960389184') throw new Error('Steam trade parser failed');
        const steamBad = await steamtrade('https://steamcommunity.com/tradeoffer/new/?partner=abc&token=abcdEF12');
        if (!steamBad.error) throw new Error('Steam trade strict negative failed');

        const onedrive = await loadParser('onedrive');
        const odR = await onedrive('https://onedrive.live.com/?cid=0123456789ABCDEF&id=0123456789ABCDEF%21108516');
        if (odR.data?.user_id !== '0123456789ABCDEF') throw new Error('OneDrive parser failed');
        const odBad = await onedrive('https://onedrive.live.com/?id=notacid');
        if (!odBad.error) throw new Error('OneDrive strict negative failed');

        const cashapp = await loadParser('cashapp');
        const cashR = await cashapp('https://cash.app/$exampleuser');
        if (cashR.data?.cashtag !== 'exampleuser') throw new Error('Cash App parser failed');
        const cashNoDollar = await cashapp('https://cash.app/exampleuser');
        if (!cashNoDollar.error) throw new Error('Cash App no-dollar strict negative failed');
        const cashLogin = await cashapp('https://cash.app/$login');
        if (!cashLogin.error) throw new Error('Cash App reserved slug negative failed');

        const strictNegatives = [
            ['cashapp', 'https://cash.app/this/path'],
            ['cashapp', 'https://cash.app/login'],
            ['cashapp', 'https://cash.app/help'],
            ['cashapp', 'https://cash.app/support'],
            ['cashapp', 'https://cash.app/about'],
            ['venmo', 'https://venmo.com/about'],
            ['paypalme', 'https://paypal.me/help'],
            ['kofi', 'https://ko-fi.com/about'],
            ['buymeacoffee', 'https://buymeacoffee.com/about'],
            ['patreon', 'https://patreon.com/about'],
            ['linktree', 'https://linktr.ee/about'],
            ['beacons', 'https://beacons.ai/about'],
            ['calendly', 'https://calendly.com/help'],
            ['calcom', 'https://cal.com/about'],
            ['tidycal', 'https://tidycal.com/about'],
            ['youcanbookme', 'https://youcanbook.me'],
            ['savvycal', 'https://savvycal.com/about'],
            ['acuity', 'https://app.acuityscheduling.com/schedule.php'],
            ['tickettailor', 'https://www.tickettailor.com/events'],
            ['humanitix', 'https://humanitix.com/us/events'],
            ['meetup', 'https://www.meetup.com/example-group/'],
            ['ticketleap', 'https://ticketleap.events/about'],
            ['eventzilla', 'https://www.eventzilla.net/events'],
            ['universe', 'https://www.universe.com/events/example-event'],
            ['loom', 'https://www.loom.com/share/not-a-video'],
            ['medal', 'https://medal.tv/games/counter-strike-2'],
        ];
        for (const [moduleName, badUrl] of strictNegatives) {
            const parser = await loadParser(moduleName);
            const result = await parser(badUrl);
            if (!result.error) throw new Error(`${moduleName} strict negative failed`);
        }
    }, { doneMsg: 'Strict parsers: existing modules + new module negatives OK' });

    // Let all completed lines rain together
    s.idle('');
    if (s.isTTY) await new Promise(r => setTimeout(r, 2500));
    s.stop();

    console.log('');
    console.log(`   ${C}>>>${RST} ${G}All tests passed${RST}`);
    console.log('');
}

// ─── RUN ─────────────────────────────────────────────────────────────────────

main().catch(err => {
    outputError(err.message);
    process.exitCode = 1;
}).finally(cleanup);
