import { annotateResult } from './attribution.js';
import { parseSubmittedInput } from './input.js';
import { spotifyShareRoute, spotifyUnsupportedReason } from './spotify-url.js';
import { youtubeUnsupportedReason } from './modules/youtube.js';

const PLATFORMS = [
    // Major social, video, music & chat share links
    { name: 'tiktok',        pattern: /^(?:(?:vm|vt)\.tiktok\.com\/[^/?#]+(?:[/?]|$)|(?:(?:www|m)\.)?tiktok\.com\/t\/[^/?#]+(?:[/?]|$))/i, desc: 'TikTok share links' },
    { name: 'instagram',     pattern: /^(?:(?:(?:www|m)\.)?instagram\.com|(?:www\.)?instagr\.am)\/(?:(?:reel|p|tv)\/[^/?#]+|share\/(?:(?:reel|p|s)\/)?[^/?#]+)(?:[/?]|$)/i, desc: 'Instagram reels, posts & share links' },
    { name: 'youtube',       pattern: /^(?:(?:(?:www|m|music)\.)?youtube\.com\/(?:clip\/[^/?#]+|post\/Ugkx[^/?#]+|(?:channel\/[^/?#]+|@[^/?#]+)\/community\/?\?(?:[^#&]*&)*lb=Ugkx[A-Za-z0-9_-]{10,}|(?:playlist|watch)\/?\?(?:[^#&]*&)*list=PL[A-Za-z0-9_-]{10,})|youtu\.be\/[^/?#]+\/?\?(?:[^#&]*&)*list=PL[A-Za-z0-9_-]{10,})(?:[/?&#]|$)/i, desc: 'YouTube clips, playlists & posts' },
    { name: 'spotify',       matches: spotifyShareRoute, desc: 'Spotify Wrapped, playlists, users & short links' },
    { name: 'discord',       pattern: /^(?:(?:(?:www|ptb|canary)\.)?discord\.com\/(?:invite|template)|(?:www\.)?discordapp\.com\/(?:invite|template)|discord\.(?:gg|new))\/[^/?#]+(?:[/?]|$)/i, desc: 'Discord invites & server templates' },
    { name: 'snapchat',      pattern: /^(?:t\.snapchat\.com\/[^/?#]+|(?:www\.)?snapchat\.com\/(?:add|t)\/[^/?#]+)(?:[/?]|$)/i, desc: 'Snapchat share & add links' },
    { name: 'twitch',        pattern: /^(?:clips\.twitch\.tv\/[A-Za-z0-9_-]+(?:[/?]|$)|(?:(?:www|m)\.)?twitch\.tv\/[A-Za-z0-9_]+\/clip\/[A-Za-z0-9_-]+(?:[/?]|$))/i, desc: 'Twitch clips (reveals clipper)' },
    { name: 'kick',          pattern: /^(?:www\.)?kick\.com\/(?:(?:[A-Za-z0-9_-]+\/clips|clips?)\/clip_[A-Za-z0-9]+|[A-Za-z0-9_-]+\/?\?(?:[^#&]*&)*clip=clip_[A-Za-z0-9]+)(?:[/?&#]|$)/i, desc: 'Kick clips (reveals clipper)' },
    { name: 'reddit',        pattern: /^(?:(?:www|old|new|sh|np)\.)?reddit\.com\/(?:r|u|user)\/[A-Za-z0-9_-]+\/s\/[A-Za-z0-9_-]+(?:[/?]|$)/i, desc: 'Reddit mobile share links' },
    { name: 'bluesky',       pattern: /^(?:go\.bsky\.app\/[A-Za-z0-9_-]+|(?:www\.)?bsky\.app\/(?:starter-pack\/[^/?#]+\/[^/?#]+|profile\/[^/?#]+\/post\/[^/?#]+))(?:[/?]|$)/i, desc: 'Bluesky starter packs & share links' },
    { name: 'pinterest',     pattern: /^(?:(?:www\.)?pin\.it\/[^/?#]+|(?:www\.)?pinterest\.com\/pin\/\d+\/sent\/?\?(?:[^#&]*&)*invite_code=[a-f0-9]+)(?:[/?&#]|$)/i, desc: 'Pinterest share & sent-pin links' },
    { name: 'soundcloud',    pattern: /^(?:(?:on\.soundcloud\.com|soundcloud\.app\.goo\.gl)\/[A-Za-z0-9_-]{4,32}|(?:(?:www|m)\.)?soundcloud\.com\/[A-Za-z0-9_-]{2,64}\/(?:sets\/)?[A-Za-z0-9_-]{2,120}(?:\/s-[A-Za-z0-9_-]+)?)(?:[/?]|$)/i, desc: 'SoundCloud short, track & playlist shares' },
    { name: 'deezer',        pattern: /^(?:(?:www\.)?deezer\.com\/(?:[a-z]{2}\/)?playlist\/\d{4,20}|link\.deezer\.com\/s\/[A-Za-z0-9_-]+|deezer\.page\.link\/[A-Za-z0-9_-]+)(?:[/?]|$)/i, desc: 'Deezer playlists & short links' },
    { name: 'bandlab',       pattern: /^(?:www\.)?bandlab\.com\/post\/[a-f0-9-]{36}(?:[/?]|$)/i, desc: 'BandLab shared posts' },
    { name: 'mixcloud',      pattern: /^(?:(?:www|m)\.)?mixcloud\.com\/[A-Za-z0-9_.-]{2,64}\/[A-Za-z0-9_.-]{2,120}(?:[/?]|$)/i, desc: 'Mixcloud shared mixes' },
    { name: 'suno',          pattern: /^(?:www\.)?suno\.com\/s\/[^/?#]+(?:[/?]|$)/i, desc: 'Suno music share links' },
    { name: 'vimeo',         pattern: /^(?:(?:www\.)?vimeo\.com\/(?:channels\/[^/?#]+\/|groups\/[^/?#]+\/videos\/|ondemand\/[^/?#]+\/)?\d{4,15}|player\.vimeo\.com\/video\/\d{4,15})(?:[/?]|$)/i, desc: 'Vimeo video share links' },
    { name: 'dailymotion',   pattern: /^(?:dai\.ly\/[a-z0-9]{5,16}|(?:www\.)?dailymotion\.com\/video\/[a-z0-9]{5,16})(?:[_/?]|$)/i, desc: 'Dailymotion & dai.ly share links' },
    { name: 'flickr',        pattern: /^(?:(?:www\.)?flic\.kr\/p\/[1-9a-km-zA-HJ-NP-Z]{2,20}|(?:www\.)?flickr\.com\/photos\/[^/?#]+\/\d{4,20})(?:[/?]|$)/i, desc: 'Flickr & flic.kr photo share links' },
    { name: 'tenor',         pattern: /^(?:www\.)?tenor\.com\/view\/[^/?#]*\d{5,20}(?:[/?]|$)/i, desc: 'Tenor GIF share links' },

    // Cloud, docs, AI & collaboration share links
    { name: 'googlephotos',  pattern: /^(?:photos\.app\.goo\.gl\/[^/?#]+(?:[/?]|$)|photos\.google\.com\/(?:u\/\d+\/)?share\/[^/?#]+(?:\/photo\/[^/?#]+)?(?:[/?]|$))/i, desc: 'Google Photos shared albums' },
    { name: 'icloud',        pattern: /^(?:www\.)?icloud\.com\/sharedalbum\/[A-Za-z0-9]{10,32}(?:[/?]|$)/i, desc: 'Apple iCloud Shared Albums' },
    { name: 'microsoft',     pattern: /^[a-z0-9-]+\.sharepoint\.com\/:[a-z]:\/(?:g\/personal|p)\/[A-Za-z0-9_]+\/[^/?#]+(?:[/?]|$)/i, desc: 'SharePoint / OneDrive links' },
    { name: 'onedrive',      pattern: /^(?:onedrive\.live\.com|1drv\.ms)\//i, desc: 'OneDrive personal share links' },
    { name: 'teams',         pattern: /^teams\.microsoft\.com\/l\/meetup-join\/[^/?#]+(?:[/?]|$)/i, desc: 'Microsoft Teams meeting links' },
    { name: 'notion',        pattern: /^(?:(?:www\.)?notion\.so\/[^?#]*[a-f0-9]{32}|[a-z0-9-]+\.notion\.site\/[^?#]*[a-f0-9]{32})(?:[/?]|$)/i, desc: 'Notion public shared pages' },
    { name: 'trello',        pattern: /^(?:www\.)?trello\.com\/(?:b|c)\/[A-Za-z0-9]{6,16}(?:[/?]|$)/i, desc: 'Trello shared boards & cards' },
    { name: 'claude',        pattern: /^(?:www\.)?claude\.ai\/share\/[a-z0-9-]+(?:[/?]|$)/i, desc: 'Claude shared conversations' },
    { name: 'perplexity',    pattern: /^(?:www\.)?perplexity\.ai\/search\/[^/?#]+(?:[/?]|$)/i, desc: 'Perplexity search threads' },
    { name: 'loom',          pattern: /^(?:www\.)?loom\.com\/share\/[a-f0-9]{32}(?:[/?]|$)/i, desc: 'Loom recording shares' },

    // Developer & creator share links
    { name: 'githubgist',    pattern: /^gist\.github\.com\/(?:[A-Za-z0-9_-]+\/)?[a-f0-9]{1,40}(?:[/?]|$)/i, desc: 'GitHub Gist share links' },
    { name: 'githubcommit',  pattern: /^(?:www\.)?github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/(?:commit|pull\/\d+\/commits)\/[a-f0-9]{7,40}(?:\.patch|\.diff)?(?:[/?]|$)/i, desc: 'GitHub commit & PR commit links' },
    { name: 'stackexchange', pattern: /^(?:(?:www\.)?stackoverflow\.com|meta\.stackoverflow\.com|(?:(?:meta|www)\.)?(?:serverfault\.com|superuser\.com|askubuntu\.com|mathoverflow\.net)|(?:es|ja|pt|ru)\.stackoverflow\.com|(?:es|ja|pt|ru|[a-z0-9-]+)\.meta\.stackoverflow\.com|(?:www\.)?(?:serverfault|superuser|askubuntu|stackapps)\.com|(?:[a-z0-9-]+(?:\.meta)?|meta)\.stackexchange\.com)\/(?:q|a)\/\d{1,10}\/\d{1,10}(?:[/?]|$)/i, desc: 'Stack Exchange built-in share links' },
    { name: 'codesandbox',   pattern: /^(?:www\.)?codesandbox\.io\/(?:s|embed|p\/sandbox|p\/devbox)\/[A-Za-z0-9_-]{3,80}(?:[/?]|$)/i, desc: 'CodeSandbox shared sandboxes' },
    { name: 'codepen',       pattern: /^(?:(?:www\.)?cdpn\.io\/[^/?#]+|(?:www\.)?codepen\.io\/[A-Za-z0-9_-]+\/(?:pen|full|details|debug|live)\/[A-Za-z0-9]+)(?:[/?]|$)/i, desc: 'CodePen & cdpn.io share links' },
    { name: 'devto',         pattern: /^(?:www\.)?dev\.to\/[A-Za-z0-9_-]{2,40}\/[A-Za-z0-9_-]{4,160}(?:[/?]|$)/i, desc: 'DEV Community shared articles' },
    { name: 'substack',      pattern: /^(?:[a-z0-9-]+\.)?substack\.com\/(?:@[\w-]+\/note\/[^/?#]+|(?:pub\/[^/?#]+\/)?p\/[^/?#]+\/?\?(?:[^#&]*&)*r=[^&#]+|home\/post\/[^/?#]+\/?\?(?:[^#&]*&)*r=[^&#]+)(?:[/?&#]|$)/i, desc: 'Substack referral links' },
    { name: 'sketchfab',     pattern: /^(?:skfb\.ly\/[A-Za-z0-9_-]+|(?:www\.)?sketchfab\.com\/(?:3d-models\/[^/?#]*-|models\/)[a-f0-9]{32})(?:[/?]|$)/i, desc: 'Sketchfab 3D model shares' },
    { name: 'civitai',       pattern: /^(?:www\.)?civitai\.com\/models\/\d{1,12}(?:[/?]|$)/i, desc: 'Civitai shared models' },
    { name: 'scratch',       pattern: /^(?:www\.)?scratch\.mit\.edu\/projects\/\d{1,15}(?:[/?]|$)/i, desc: 'Scratch shared projects' },
    { name: 'kahoot',        pattern: /^(?:create|play)\.kahoot\.it\/(?:(?:details|share\/[^/?#]+|v2\/lobby)\/[a-f0-9-]{36}|[^?#]*\?(?:[^#&]*&)*quizId=[a-f0-9-]{36})(?:[/?&#]|$)/i, desc: 'Kahoot quiz share links' },

    // Gaming & community share links
    { name: 'steaminvite',   pattern: /^s\.team\/p\/[bcdfghjkmnpqrtvw-]+(?:\/[A-Za-z0-9_-]+)?(?:[/?]|$)/i, desc: 'Steam Quick Friend Invite links' },
    { name: 'steamtrade',    pattern: /^(?:www\.)?steamcommunity\.com\/tradeoffer\/new\/?\?(?:[^#&]*&)*partner=\d+(?:[&#]|$)/i, desc: 'Steam trade-offer links' },
    { name: 'roblox',        pattern: /^(?:(?:www|web)\.)?roblox\.com\/(?:games\/\d{1,15}|(?:groups|communities)\/\d{1,15}|users\/\d{1,15}\/profile)(?:[/?]|$)/i, desc: 'Roblox games, groups & profile links' },
    { name: 'medal',         pattern: /^(?:www\.)?medal\.tv\/(?:[^/?#]+\/)+clips\/[A-Za-z0-9_-]{8,}(?:[/?]|$)/i, desc: 'Medal.tv game clips' },
    { name: 'geoguessr',     pattern: /^(?:www\.)?geoguessr\.com\/(?:maps\/[a-z0-9-]+|challenge\/[A-Za-z0-9_-]{8,32})(?:[/?]|$)/i, desc: 'GeoGuessr maps & challenge links' },
    { name: 'chesscom',      pattern: /^(?:www\.)?chess\.com\/member\/[A-Za-z0-9_-]{2,32}(?:[/?]|$)/i, desc: 'Chess.com player links' },
    { name: 'lichess',       pattern: /^(?:www\.)?lichess\.org\/(?:@\/[A-Za-z0-9_-]{2,30}|[A-Za-z0-9]{8}(?:[A-Za-z0-9]{4})?(?:\/(?:white|black))?)(?:[/?]|$)/i, desc: 'Lichess game & profile links' },
    { name: 'speedrun',      pattern: /^(?:www\.)?speedrun\.com\/(?:[A-Za-z0-9_-]+\/)?runs\/[a-z0-9]{6,16}(?:[/?]|$)/i, desc: 'Speedrun.com shared runs' },
    { name: 'modrinth',      pattern: /^(?:www\.)?modrinth\.com\/(?:mod|plugin|resourcepack|shader|modpack|datapack|project)\/[A-Za-z0-9_.-]{2,80}(?:[/?]|$)/i, desc: 'Modrinth shared projects' },
    { name: 'vrchat',        pattern: /^(?:www\.)?vrchat\.com\/home\/(?:(?:world|launch)\/wrld_[a-f0-9-]{36}|launch\/?\?(?:[^#&]*&)*worldId=wrld_[a-f0-9-]{36})(?:[/?&#]|$)/i, desc: 'VRChat shared worlds' },

    // Chinese platform share links
    { name: 'xiaohongshu',   pattern: /^(?:(?:(?:www|m)\.)?xiaohongshu\.com\/(?:explore|discovery\/item)\/[a-z0-9]+(?:[/?]|$)|(?:www\.)?xhslink\.com\/[^/?#]+(?:[/?]|$))/i, desc: 'Xiaohongshu / RED share links' },
    { name: 'bilibili',      pattern: /^(?:(?:(?:www|m)\.)?bilibili\.com\/(?:video|bangumi\/play|read|opus|dynamic)\/[^/?#]+(?:[/?]|$)|(?:www\.)?(?:b23\.tv|bili2233\.cn)\/[^/?#]+(?:[/?]|$))/i, desc: 'Bilibili app share links' },
    { name: 'baidu',         pattern: /^pan\.baidu\.com\//i, desc: 'Baidu Netdisk share links' },
    { name: 'netease',       pattern: /^(?:music\.163\.com|y\.music\.163\.com)\/(?:#\/?|m\/)?(?:song|playlist|album|program|djradio|mv)(?:[/?#]|$)/i, desc: 'NetEase Cloud Music share links' },
    { name: 'zhihu',         pattern: /^(?:(?:www|zhuanlan)\.)?zhihu\.com\/(?:question\/\d+|answer\/\d+|p\/\d+|zvideo\/\d+)(?:[/?]|$)/i, desc: 'Zhihu legacy share links' },
    { name: 'qqcontact',     pattern: /^wpa\.qq\.com\/msgrd\/?\?(?:[^#&]*&)*uin=\d{5,12}(?:[&#]|$)/i, desc: 'QQ contact links' },

    // Messaging & contact links
    { name: 'whatsapp',      pattern: /^(?:wa\.me\/\d{7,15}(?:[/?]|$)|api\.whatsapp\.com\/send\/?\?(?:[^#&]*&)*phone=\d{7,15}(?:[&#]|$))/i, desc: 'WhatsApp click-to-chat links' },

    // Events & crowdfunding share links
    { name: 'partiful',      pattern: /^(?:(?:www\.)?partiful\.com\/e\/[^/?#]+(?:[/?]|$)|go\.partiful\.com\/[^/?#]+(?:[/?]|$))/i, desc: 'Partiful event invites' },
    { name: 'luma',          pattern: /^(?:www\.)?(?:lu\.ma|luma\.com)\/[A-Za-z0-9_-]{4,}(?:[/?]|$)/i, desc: 'Lu.ma event invites' },
    { name: 'eventbrite',    pattern: /^(?:www\.)?eventbrite\.com\/e\/[^/?#]*-tickets-\d+(?:[/?]|$)/i, desc: 'Eventbrite event invites' },
    { name: 'tickettailor',  pattern: /^(?:(?:www\.)?tickettailor\.com\/events\/[A-Za-z0-9_-]{2,80}|buytickets\.at\/[A-Za-z0-9_-]{2,80})(?:[/?]|$)/i, desc: 'Ticket Tailor event links' },
    { name: 'humanitix',     pattern: /^(?:(?:events\.)?humanitix\.com\/[A-Za-z0-9_-]{4,160}|www\.humanitix\.com\/events\/[A-Za-z0-9_-]{4,160})(?:[/?]|$)/i, desc: 'Humanitix event links' },
    { name: 'meetup',        pattern: /^(?:www\.)?meetup\.com\/[A-Za-z0-9_-]{2,120}\/events\/\d{5,20}(?:[/?]|$)/i, desc: 'Meetup event links' },
    { name: 'ticketleap',    pattern: /^(?:www\.)?ticketleap\.events\/tickets\/[A-Za-z0-9_-]{2,120}(?:[/?]|$)/i, desc: 'TicketLeap event links' },
    { name: 'eventzilla',    pattern: /^(?:www\.)?eventzilla\.net\/e\/[^/?#]+(?:[/?]|$)/i, desc: 'Eventzilla event links' },
    { name: 'universe',      pattern: /^(?:www\.)?universe\.com\/(?:events\/)?[A-Za-z0-9_-]+-tickets-[A-Za-z0-9]+(?:[/?]|$)/i, desc: 'Universe event links' },
    { name: 'kickstarter',   pattern: /^(?:kck\.st\/[A-Za-z0-9_-]{4,20}|(?:www\.)?kickstarter\.com\/projects\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+)(?:[/?]|$)/i, desc: 'Kickstarter & kck.st project links' },

    // Payments, support & profile hubs
    { name: 'cashapp',       pattern: /^(?:www\.)?cash\.app\/\$[A-Za-z0-9_]{1,20}(?:[/?]|$)/i, desc: 'Cash App profile links' },
    { name: 'venmo',         pattern: /^(?:www\.)?venmo\.com\/(?:u\/[A-Za-z0-9_.-]{2,32}(?:[/?]|$)|code\?(?:[^#&]*&)*user_id=\d+(?:[&#]|$))/i, desc: 'Venmo profile links' },
    { name: 'paypalme',      pattern: /^(?:www\.)?paypal\.me\/[A-Za-z0-9_.-]{2,64}(?:\/\d+(?:\.\d{1,2})?[A-Z]{0,3})?(?:[/?]|$)/i, desc: 'PayPal.Me payment links' },
    { name: 'monzo',         pattern: /^(?:www\.)?monzo\.me\/[A-Za-z0-9_.-]{2,64}(?:\/\d+(?:\.\d{1,2})?)?(?:[/?]|$)/i, desc: 'Monzo.me payment links' },
    { name: 'kofi',          pattern: /^(?:www\.)?ko-fi\.com\/[A-Za-z0-9_-]{2,64}(?:[/?]|$)/i, desc: 'Ko-fi profile links' },
    { name: 'buymeacoffee',  pattern: /^(?:www\.)?buymeacoffee\.com\/[A-Za-z0-9_-]{2,64}(?:[/?]|$)/i, desc: 'Buy Me a Coffee profile links' },
    { name: 'patreon',       pattern: /^(?:www\.)?patreon\.com\/(?:c\/)?[A-Za-z0-9_-]{2,64}(?:[/?]|$)/i, desc: 'Patreon creator links' },
    { name: 'linktree',      pattern: /^(?:www\.)?linktr\.ee\/[A-Za-z0-9_.-]{2,64}(?:[/?]|$)/i, desc: 'Linktree profile links' },
    { name: 'beacons',       pattern: /^(?:www\.)?beacons\.ai\/[A-Za-z0-9_.-]{2,64}(?:[/?]|$)/i, desc: 'Beacons profile links' },
    { name: 'soloto',        pattern: /^(?:www\.)?solo\.to\/[A-Za-z0-9_.-]{2,64}(?:[/?]|$)/i, desc: 'Solo.to profile links' },
    { name: 'aboutme',       pattern: /^(?:www\.)?about\.me\/[A-Za-z0-9_.-]{2,64}(?:[/?]|$)/i, desc: 'About.me profile links' },
    { name: 'gravatar',      pattern: /^(?:(?:www|en)\.)?gravatar\.com\/[A-Za-z0-9_.-]{2,64}(?:\.json)?(?:[/?]|$)/i, desc: 'Gravatar profile & hash links' },

    // Booking & scheduling links
    { name: 'calendly',      pattern: /^(?:www\.)?calendly\.com\/[A-Za-z0-9_-]{2,64}(?:[/?]|$)/i, desc: 'Calendly booking links' },
    { name: 'calcom',        pattern: /^(?:www\.)?cal\.com\/(?:team\/)?[A-Za-z0-9_-]{2,64}(?:[/?]|$)/i, desc: 'Cal.com booking links' },
    { name: 'tidycal',       pattern: /^(?:www\.)?tidycal\.com\/[A-Za-z0-9_-]{2,64}(?:[/?]|$)/i, desc: 'TidyCal booking links' },
    { name: 'youcanbookme',  pattern: /^[a-z0-9-]{2,63}\.youcanbook\.me(?:[/?]|$)/i, desc: 'YouCanBookMe booking links' },
    { name: 'savvycal',      pattern: /^(?:www\.)?savvycal\.com\/[A-Za-z0-9_-]{2,64}(?:[/?]|$)/i, desc: 'SavvyCal booking links' },
    { name: 'acuity',        pattern: /^(?:app\.acuityscheduling\.com\/schedule\.php|[a-z0-9-]+\.as\.me\/schedule\.php)\?(?:[^#&]*&)*owner=\d+(?:[&#]|$)/i, desc: 'Acuity scheduling links' },
];

export function detectPlatform(url) {
    const { url: parsed } = parseSubmittedInput(url);
    if (!parsed) return null;

    const hostname = parsed.hostname.toLowerCase();
    if (
        (hostname === 'music.163.com' || hostname === 'y.music.163.com')
        && /^#\/?(?:song|playlist|album|program|djradio|mv)(?:[/?]|$)/i.test(parsed.hash)
    ) {
        return PLATFORMS.find(platform => platform.name === 'netease') || null;
    }

    if (
        (hostname === 'icloud.com' || hostname === 'www.icloud.com')
        && /^\/sharedalbum\/?$/i.test(parsed.pathname)
        && /^#[A-Za-z0-9]{10,32}(?:[/?&]|$)/.test(parsed.hash)
    ) {
        return PLATFORMS.find(platform => platform.name === 'icloud') || null;
    }

    // Fragment text is client-side only and must never influence routing (except NetEase/iCloud above).
    const routeTarget = `${hostname}${parsed.pathname}${parsed.search}`;
    for (const platform of PLATFORMS) {
        if (platform.matches ? platform.matches(parsed) : platform.pattern.test(routeTarget)) return platform;
    }
    return null;
}

export function listPlatforms() {
    return PLATFORMS.map(platform => ({ name: platform.name, desc: platform.desc }));
}

export async function loadParser(name) {
    const mod = await import(`./modules/${name}.js`);
    return async raw => {
        const { url, error } = parseSubmittedInput(raw);
        if (error) return { error };
        return annotateResult(name, await mod.default(url.href));
    };
}

export function unsupportedUrlReason(url) {
    const { url: parsed, error } = parseSubmittedInput(url);
    return error
        || spotifyUnsupportedReason(parsed)
        || youtubeUnsupportedReason(parsed)
        || 'Unsupported URL. Use --list to see supported platforms.';
}
