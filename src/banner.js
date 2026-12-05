// Dark blood-hacker terminal renderer for OSAINT.
// Supports all 5 redesign themes dynamically via src/themes.js, while preserving
// OSAINT's compact, disciplined structural geometry and dotted-leader readouts.

import {
    ACCENT, TEXT, MUTED, FAINT, BORDER, SUCCESS, ERROR, EMBER, GOLD,
    BOLD, RST, auroraText, sanitizeTerminalText, stripAnsi, visLen,
} from './colors.js';
import {
    COLOR_PRESETS, getActiveTheme, getActiveColorPreset, colorizeArtLines,
} from './themes.js';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dir = dirname(__filename);
const CONFIG_PATH = join(__dir, '..', '.osaint-config.json');

export const VERSION = 'v2.1.0';
const DEFAULT_BOX_W = 78;

export function resolveBoxWidth(cols = process.stdout?.columns) {
    if (typeof cols === 'number' && cols >= 66) {
        return Math.min(86, cols - 2);
    }
    return DEFAULT_BOX_W;
}

const BOX_W = resolveBoxWidth();

export const DISPLAY_NAMES = {
    // Major social, video, music & chat
    tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube', spotify: 'Spotify',
    discord: 'Discord', snapchat: 'Snapchat', twitch: 'Twitch', kick: 'Kick',
    reddit: 'Reddit', bluesky: 'Bluesky', pinterest: 'Pinterest', soundcloud: 'SoundCloud',
    deezer: 'Deezer', bandlab: 'BandLab', mixcloud: 'Mixcloud', suno: 'Suno',
    vimeo: 'Vimeo', dailymotion: 'Dailymotion', flickr: 'Flickr', tenor: 'Tenor',
    // Cloud, docs, AI & collaboration
    googlephotos: 'Google Photos', icloud: 'iCloud Album', microsoft: 'SharePoint',
    onedrive: 'OneDrive', teams: 'Microsoft Teams', notion: 'Notion', trello: 'Trello',
    claude: 'Claude', perplexity: 'Perplexity', loom: 'Loom',
    // Developer & creator
    githubgist: 'GitHub Gist', githubcommit: 'GitHub Commit', stackexchange: 'Stack Exchange',
    codesandbox: 'CodeSandbox', codepen: 'CodePen', devto: 'DEV Community',
    substack: 'Substack', sketchfab: 'Sketchfab', civitai: 'Civitai',
    scratch: 'Scratch', kahoot: 'Kahoot',
    // Gaming & community
    steaminvite: 'Steam Invite', steamtrade: 'Steam Trade', roblox: 'Roblox',
    medal: 'Medal.tv', geoguessr: 'GeoGuessr', chesscom: 'Chess.com',
    lichess: 'Lichess', speedrun: 'Speedrun.com', modrinth: 'Modrinth', vrchat: 'VRChat',
    // Chinese platforms
    xiaohongshu: 'Xiaohongshu', bilibili: 'Bilibili', baidu: 'Baidu Pan',
    netease: 'NetEase Music', zhihu: 'Zhihu', qqcontact: 'QQ Contact',
    // Messaging
    whatsapp: 'WhatsApp',
    // Events & crowdfunding
    partiful: 'Partiful', luma: 'Lu.ma', eventbrite: 'Eventbrite',
    tickettailor: 'Ticket Tailor', humanitix: 'Humanitix', meetup: 'Meetup',
    ticketleap: 'TicketLeap', eventzilla: 'Eventzilla', universe: 'Universe',
    kickstarter: 'Kickstarter',
    // Payments, support & profile hubs
    cashapp: 'Cash App', venmo: 'Venmo', paypalme: 'PayPal.Me', monzo: 'Monzo.me',
    kofi: 'Ko-fi', buymeacoffee: 'Buy Me a Coffee', patreon: 'Patreon',
    linktree: 'Linktree', beacons: 'Beacons', soloto: 'Solo.to',
    aboutme: 'About.me', gravatar: 'Gravatar',
    // Booking & scheduling
    calendly: 'Calendly', calcom: 'Cal.com', tidycal: 'TidyCal',
    youcanbookme: 'YouCanBookMe', savvycal: 'SavvyCal', acuity: 'Acuity',
};

function displayName(name) { return DISPLAY_NAMES[name] || name; }

// ─── STRUCTURAL BOX PRIMITIVES ───────────────────────────────────────────────

export function wrapPlain(text, width) {
    const safeWidth = Math.max(8, width);
    const words = String(text).replace(/\s+/g, ' ').trim().split(' ');
    const lines = [];
    let current = '';

    function pushHard(value) {
        let rest = value;
        while ([...rest].length > safeWidth) {
            const chars = [...rest];
            lines.push(chars.slice(0, safeWidth).join(''));
            rest = chars.slice(safeWidth).join('');
        }
        return rest;
    }

    for (const word of words) {
        if (!word) continue;
        if ([...word].length > safeWidth) {
            if (current.trimEnd()) lines.push(current.trimEnd());
            current = pushHard(word);
            continue;
        }
        if (!current) {
            current = word;
        } else if ([...current].length + 1 + [...word].length <= safeWidth) {
            current += ` ${word}`;
        } else {
            lines.push(current.trimEnd());
            current = word;
        }
    }

    if (current.trimEnd()) lines.push(current.trimEnd());
    return lines.length ? lines : [''];
}

export function panelTop(width, title = '', titleStyle = null, borderStyle = null, rawTitle = false, box = null) {
    const t = getActiveTheme();
    const b = box || t.box;
    const bs = borderStyle || t.palette.border;
    const ts = titleStyle || t.palette.accent;
    const inner = Math.max(2, width - 2);
    if (!title) {
        return `${bs}${b.tl}${b.h.repeat(inner)}${b.tr}${RST}`;
    }
    if (rawTitle) {
        const titleLen = visLen(title);
        const rest = Math.max(0, inner - 1 - titleLen);
        return `${bs}${b.tl}${b.h}${RST}${title}${bs}${b.h.repeat(rest)}${b.tr}${RST}`;
    }
    const cleanTitle = ` ${sanitizeTerminalText(title)} `;
    const maxTitle = Math.max(1, inner - 3);
    const fitted = [...cleanTitle].length > maxTitle
        ? `${[...cleanTitle].slice(0, maxTitle - 1).join('')}…`
        : cleanTitle;
    const titleLen = [...fitted].length;
    const rest = Math.max(0, inner - 1 - titleLen);
    return `${bs}${b.tl}${b.h}${RST}${ts}${fitted}${RST}${bs}${b.h.repeat(rest)}${b.tr}${RST}`;
}

export function panelDivider(width, title = '', titleStyle = null, borderStyle = null, box = null) {
    const t = getActiveTheme();
    const b = box || t.box;
    const bs = borderStyle || t.palette.border;
    const ts = titleStyle || t.palette.accent;
    const inner = Math.max(2, width - 2);
    if (!title) {
        return `${bs}${b.ml}${b.h.repeat(inner)}${b.mr}${RST}`;
    }
    const cleanTitle = ` ${sanitizeTerminalText(title)} `;
    const maxTitle = Math.max(1, inner - 3);
    const fitted = [...cleanTitle].length > maxTitle
        ? `${[...cleanTitle].slice(0, maxTitle - 1).join('')}…`
        : cleanTitle;
    const titleLen = [...fitted].length;
    const rest = Math.max(0, inner - 1 - titleLen);
    return `${bs}${b.ml}${b.h}${RST}${ts}${fitted}${RST}${bs}${b.h.repeat(rest)}${b.mr}${RST}`;
}

export function panelBottom(width, borderStyle = null, box = null) {
    const t = getActiveTheme();
    const b = box || t.box;
    const bs = borderStyle || t.palette.border;
    const inner = Math.max(2, width - 2);
    return `${bs}${b.bl}${b.h.repeat(inner)}${b.br}${RST}`;
}

export function panelRow(content, width, borderStyle = null, padX = 1, box = null) {
    const t = getActiveTheme();
    const b = box || t.box;
    const bs = borderStyle || t.palette.border;
    const inner = Math.max(2, width - 2);
    const usable = Math.max(1, inner - padX * 2);
    const padStr = ' '.repeat(padX);

    if (visLen(content) <= usable) {
        const rightPad = ' '.repeat(Math.max(0, usable - visLen(content)));
        return `${bs}${b.v}${RST}${padStr}${content}${rightPad}${padStr}${bs}${b.v}${RST}`;
    }

    return wrapPlain(stripAnsi(content), usable)
        .map(chunk => {
            const rightPad = ' '.repeat(Math.max(0, usable - visLen(chunk)));
            return `${bs}${b.v}${RST}${padStr}${t.palette.text}${chunk}${RST}${rightPad}${padStr}${bs}${b.v}${RST}`;
        })
        .join('\n');
}

export function panel(rows, {
    title = '',
    titleStyle = null,
    borderStyle = null,
    width = BOX_W,
    padX = 1,
    rawTitle = false,
    box = null,
} = {}) {
    const out = [panelTop(width, title, titleStyle, borderStyle, rawTitle, box)];
    for (const r of rows) {
        if (typeof r === 'string' && r.includes('\n')) {
            for (const sub of r.split('\n')) out.push(panelRow(sub, width, borderStyle, padX, box));
        } else {
            out.push(panelRow(r ?? '', width, borderStyle, padX, box));
        }
    }
    out.push(panelBottom(width, borderStyle, box));
    return out.join('\n');
}

export function outerPanel(blocks, {
    title = '',
    titleStyle = null,
    borderStyle = null,
    width = BOX_W,
    rawTitle = false,
    box = null,
} = {}) {
    const t = getActiveTheme();
    const ts = titleStyle || `${BOLD}${t.palette.accent}`;
    const bs = borderStyle || t.palette.border;
    const out = [panelTop(width, title, ts, bs, rawTitle, box)];
    blocks.forEach((block, index) => {
        if (index > 0) out.push(panelRow('', width, bs, 1, box));
        for (const subLine of String(block).split('\n')) {
            out.push(panelRow(subLine, width, bs, 1, box));
        }
    });
    out.push(panelBottom(width, bs, box));
    return out.join('\n');
}

export function splitRow(left, right, width) {
    const gap = Math.max(1, width - visLen(left) - visLen(right));
    return `${left}${' '.repeat(gap)}${right}`;
}

export function kvRows(label, rawValue, valueColor, contentW, labelW = 18, palette = null) {
    const p = palette || getActiveTheme().palette;
    const safeVal = sanitizeTerminalText(rawValue);
    const colLabel = `${p.muted}${label.padEnd(labelW)}${RST}`;
    const valueW = Math.max(10, contentW - labelW - 2);
    const wrapped = wrapPlain(safeVal, valueW);
    return wrapped.map((chunk, i) => {
        if (i === 0) return `${colLabel}  ${valueColor}${chunk}${RST}`;
        return `${' '.repeat(labelW + 2)}${valueColor}${chunk}${RST}`;
    });
}

// Original OSAINT signature dotted-leader key/value formatter:
// Name ................ JMPerez²
export function dottedKvRows(label, rawValue, valueColor, contentW, colWidth = 19, palette = null) {
    const p = palette || getActiveTheme().palette;
    const safeVal = sanitizeTerminalText(rawValue);
    const dotsCount = Math.max(2, colWidth - label.length);
    const prefix = `${p.muted}${label}${RST} ${p.faint}${'.'.repeat(dotsCount)}${RST} `;
    const prefixW = label.length + 1 + dotsCount + 1;
    const valueW = Math.max(10, contentW - prefixW);
    const wrapped = wrapPlain(safeVal, valueW);
    return wrapped.map((chunk, i) => {
        if (i === 0) return `${prefix}${valueColor}${chunk}${RST}`;
        return `${' '.repeat(prefixW)}${valueColor}${chunk}${RST}`;
    });
}

// Legacy primitives kept for compatibility
function line(c = '=') {
    if (c === '-') return panelDivider(BOX_W);
    if (c === 'bottom') return panelBottom(BOX_W);
    return panelTop(BOX_W);
}
function row(content) { return panelRow(content, BOX_W); }
function empty() { return panelRow('', BOX_W); }

// ─── ALL 13 ASCII BANNER STYLES ──────────────────────────────────────────────
// Stored as [lead, leftO, rightSAINT] pairs so every blood theme + crimson sweep
// colors them cleanly without hardcoding one static palette.

const RAW_STYLES = [
    { name: 'ANSI Shadow (modified)', pairs: [
        [' ', '██████╗  ', '███████╗ █████╗ ██╗███╗  ██╗████████╗'],
        [' ', '██╔══██╗ ', '██╔════╝██╔══██╗██║████╗ ██║╚══██╔══╝'],
        [' ', '██║  ██║ ', '███████╗███████║██║██╔██╗██║   ██║   '],
        [' ', '██║  ██║ ', '╚════██║██╔══██║██║██║╚████║   ██║   '],
        [' ', '╚██████║ ', '███████║██║  ██║██║██║ ╚███║   ██║   '],
        [' ', ' ╚═════╝ ', '╚══════╝╚═╝  ╚═╝╚═╝╚═╝  ╚══╝   ╚═╝   '],
    ]},
    { name: 'ANSI Shadow (original)', pairs: [
        [' ', ' ██████╗ ', '███████╗ █████╗ ██╗███╗   ██╗████████╗'],
        [' ', '██╔═══██╗', '██╔════╝██╔══██╗██║████╗  ██║╚══██╔══╝'],
        [' ', '██║   ██║', '███████╗███████║██║██╔██╗ ██║   ██║   '],
        [' ', '██║   ██║', '╚════██║██╔══██║██║██║╚██╗██║   ██║   '],
        [' ', '╚██████╔╝', '███████║██║  ██║██║██║ ╚████║   ██║   '],
        [' ', ' ╚═════╝ ', '╚══════╝╚═╝  ╚═╝╚═╝╚═╝  ╚═══╝   ╚═╝   '],
    ]},
    { name: 'Bloody', pairs: [
        [' ', '▒█████  ', ' ██████  ▄▄▄       ██▓███▄    █▄▄▄█████▓'],
        [' ', '▒██▒ ██▒', '▒██    ▒ ▒████▄   ▓██▒██ ▀█  █▓ ██▒ ▓▒'],
        [' ', '▒██░ ██▒', '░ ▓██▄   ▒██  ▀█▄ ▒██▓██  ▀███▒▒▓██░ ▒░'],
        [' ', '▒██  ██░', ' ▒  ██▒ ░██▄▄▄▄██░██░▓██▒ ▐▌██░▓██▓ ░ '],
        [' ', '░████▓▒░', '▒██████▒▒▓█  ▓██▒░██░▒██░  ▓██░ ▒██▒ ░'],
    ]},
    { name: 'Unicode Blocks', pairs: [
        ['   ', '█▀▀▀█  ', '█▀▀▀▀ █▀▀▀█ ▀█▀ █▄  █ ▀▀█▀▀'],
        ['   ', '█   █  ', '▀▀▀▀█ █▀▀▀█  █  █ █▄█   █  '],
        ['   ', '▀▀▀▀▀  ', '▀▀▀▀▀ ▀   ▀ ▀▀▀ ▀  ▀▀   ▀  '],
    ]},
    { name: 'Elite', pairs: [
        ['   ', '     ', ' .▄▄ ·  ▄▄▄· ▪   ▐ ▄ ▄▄▄▄▄'],
        ['   ', '▪    ', ' ▐█ ▀. ▐█ ▀█ ██ •█▌▐█•██  '],
        ['   ', ' ▄█▀▄', ' ▄▀▀▀█▄▄█▀▀█ ▐█·▐█▐▐▌ ▐█.▪'],
        ['   ', '▐█▌.▐▌', '▐█▄▪▐█▐█ ▪▐▌▐█▌██▐█▌ ▐█▌·'],
        ['   ', ' ▀█▄▀▪', ' ▀▀▀▀  ▀  ▀ ▀▀▀▀▀ █▪ ▀▀▀ '],
    ]},
    { name: 'Bold Block', pairs: [
        ['   ', '▄▄▄▄▄  ', '▄▄▄▄▄ ▄▄▄▄▄ ▄▄▄ ▄   ▄ ▄▄▄▄▄'],
        ['   ', '█   █  ', '█     █   █  █  █▀▄ █   █  '],
        ['   ', '█   █  ', '▀▀▀█  █▀▀▀█  █  █  ▀█   █  '],
        ['   ', '▀▀▀▀▀  ', '▀▀▀▀▀ ▀   ▀ ▀▀▀ ▀   ▀   ▀  '],
    ]},
    { name: 'Double Box-Drawing', pairs: [
        ['   ', '╔══╗  ', '╔══╗ ╔══╗ ══╦══ ╔══╗ ══╦══'],
        ['   ', '║  ║  ', '╚══╗ ╠══╣   ║   ║  ║   ║  '],
        ['   ', '║  ║  ', '   ║ ║  ║   ║   ║  ║   ║  '],
        ['   ', '╚══╝  ', '╚══╝ ╩  ╩ ══╩══ ╚══╝ ══╩══'],
    ]},
    { name: 'Thick Box-Drawing', pairs: [
        ['   ', '┏━━┓  ', '┏━━┓ ┏━━┓ ━┳━ ┏━┓┓ ━┳━'],
        ['   ', '┃  ┃  ', '┗━━┓ ┣━━┫  ┃  ┃┗┫┃  ┃ '],
        ['   ', '┗━━┛  ', '┗━━┛ ╹  ╹ ━┻━ ╹ ┗╹ ━┻━'],
    ]},
    { name: 'Delta Corps', pairs: [
        [' ', '▄██████▄  ', '▄████████  ▄████████ ▄█  ███▄▄▄▄    ███'],
        [' ', '███  ███  ', '███    ███ ███    ███ ███ ███▀▀▀██▄ ▀███▀▀'],
        [' ', '███  ███  ', '███    █▀  ███    ███ ███▌███   ███  ███  '],
        [' ', '███  ███  ', '▀██████   ▀██████████ ███▌███   ███  ███  '],
        [' ', '███  ███  ', '     ███   ███    ███ ███ ███   ███  ███  '],
        [' ', ' ▀██████▀ ', '▄████████▀  ███    █▀  █▀  ▀█   █▀  ▄████▀'],
    ]},
    { name: 'Slant', pairs: [
        ['  ', '  ____  ', '_____ ___    _____   ________'],
        ['  ', ' / __ \\', '/ ___//   |  /  _/ | / /_  __/'],
        ['  ', '/ / / /', '\\__ \\/ /| |  / //  |/ / / /   '],
        ['  ', '/ /_/ /', '___/ / ___ |_/ // /|  / / /    '],
        ['  ', '\\____/', '/____/_/  |_/___/_/ |_/ /_/     '],
    ]},
    { name: 'Braille Dots', pairs: [
        ['   ', '⣿⣿⣿  ', '⣿⣿⣿ ⣿⣿⣿ ⣿ ⣿⡄⣿ ⣿⣿⣿'],
        ['   ', '⣿ ⣿  ', '⣿    ⣿ ⣿ ⣿ ⣿⣿⣿  ⣿ '],
        ['   ', '⣿ ⣿  ', ' ⣿⣿ ⣿⣿⣿ ⣿ ⣿ ⣿⣿  ⣿ '],
        ['   ', '⣿⣿⣿  ', '⣿⣿⣿ ⣿ ⣿ ⣿ ⣿  ⣿  ⣿ '],
    ]},
    { name: 'Curved Blocks', pairs: [
        [' ', '▄▀▀▀▀▄  ', ' ▄▀▀▀▀▄ ▄▀▀█▄  ▄▀▀█▀▄  ▄▀▀▄ ▀▄ ▄▀▀▀█▀▀▄'],
        [' ', '█    █  ', '█ █  ▐ ▐ ▄▀ ▀▄ █  █  █ █  █ █ ██   █  ▐'],
        [' ', '█    █  ', '   ▀▄    █▄▄▄█ ▐  █  ▐ ▐  █  ▀█ ▐  █   '],
        [' ', '▀▄  ▄▀  ', '▀▄  █   ▄▀  █    █      █  █    █   '],
        [' ', ' ▀▀▀▀   ', ' █▀▀▀  █   ▄▀  ▄▀▀▀▀▀▄ ▄▀  █   ▄▀   '],
    ]},
    { name: 'Banner 3-D', pairs: [
        [' ', ":'#####':", ":'######':::'###'::'####:'##:: ##:'########:"],
        [' ', "'##...##:", "'##...##::'## ##::. ##::'###: ##:...'##..:::"],
        [' ', ' ##:: ##:', " ##:::..:'##:. ##:: ##:: ####:##:::: ##:::::"],
        [' ', ' ##:: ##:', ". #####:'##::: ##:: ##:: ##.####:::: ##:::::"],
        [' ', ' ##:: ##:', ':.....##: ########:: ##:: ##:.###:::: ##:::::'],
        [' ', "'##...##:", "'##:: ##: ##....##:: ##:: ##::. ##:::: ##:::::"],
        [' ', ":'#####':", ". ####:: ##:::: ##:'####: ##:::. #:::: ##:::::"],
    ]},
];

export const COMPACT_LOGO_PAIRS = [
    ['', '█▀▀█ ', '█▀▀ █▀▀█ ▀█▀ █▄ █ ▀▀█▀▀'],
    ['', '█  █ ', '▀▀█ █▀▀█  █  █ ▀█   █  '],
    ['', '▀▀▀▀ ', '▀▀▀ ▀  ▀ ▀▀▀ ▀  ▀   ▀  '],
];

export function getStyles(theme = getActiveTheme(), nowSec = null) {
    return RAW_STYLES.map(s => ({
        name: s.name,
        pairs: s.pairs,
        art: colorizeArtLines(s.pairs, theme, nowSec),
    }));
}

// ─── CONFIG ──────────────────────────────────────────────────────────────────

export function loadBannerConfig() {
    try {
        if (existsSync(CONFIG_PATH)) return JSON.parse(readFileSync(CONFIG_PATH, 'utf8'));
    } catch {}
    return { bannerStyle: 2, themeId: 1 };
}

function saveConfig(cfg) {
    writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2));
}

export function setBannerStyle(num) {
    const cfg = loadBannerConfig();
    cfg.bannerStyle = num;
    saveConfig(cfg);
}

export function getActiveBannerName() {
    const cfg = loadBannerConfig();
    return (RAW_STYLES[(cfg.bannerStyle || 2) - 1] || RAW_STYLES[1]).name;
}

export function getBannerStyleNames() {
    return RAW_STYLES.map(s => s.name);
}

export function getActiveBannerPairs() {
    const cfg = loadBannerConfig();
    return (RAW_STYLES[(cfg.bannerStyle || 2) - 1] || RAW_STYLES[1]).pairs;
}

export function getActiveBannerArt(theme = getActiveTheme(), nowSec = null) {
    return colorizeArtLines(getActiveBannerPairs(), theme, nowSec);
}

// ─── BANNER (CLI ONE-SHOT) ───────────────────────────────────────────────────

export function printBanner() {
    const theme = getActiveTheme();
    const p = theme.palette;
    const art = getActiveBannerArt(theme, null);
    const contentW = BOX_W - 4;
    const footer = splitRow(
        `${p.muted}Share Link Intelligence${RST}`,
        `${p.text}${Object.keys(DISPLAY_NAMES).length} Modules${RST} ${p.faint}·${RST} ${p.muted}${VERSION}${RST}`,
        contentW,
    );

    const lines = [
        '',
        panelTop(BOX_W, '', p.accent, p.border, false, theme.box),
        panelRow('', BOX_W, p.border, 1, theme.box),
        ...art.map(a => panelRow(a, BOX_W, p.border, 1, theme.box)),
        panelRow('', BOX_W, p.border, 1, theme.box),
        panelDivider(BOX_W, '', p.accent, p.border, theme.box),
        panelRow(footer, BOX_W, p.border, 1, theme.box),
        panelBottom(BOX_W, p.border, theme.box),
        '',
    ];
    console.log(lines.join('\n'));
}

// ─── TARGET INFO ─────────────────────────────────────────────────────────────

export function printTargetBox(platform, url) {
    const theme = getActiveTheme();
    const p = theme.palette;
    const safeUrl = sanitizeTerminalText(url);
    const contentW = BOX_W - 4;
    const rows = [
        ...kvRows('Platform', displayName(platform), `${BOLD}${p.text}`, contentW, 10, p),
        ...kvRows('Link', safeUrl, p.accent, contentW, 10, p),
    ];

    console.log(panel(rows, {
        title: 'Target',
        titleStyle: p.accent,
        borderStyle: p.borderHot,
        width: BOX_W,
        box: theme.box,
    }) + '\n');
}

// ─── RESULTS ─────────────────────────────────────────────────────────────────

export const IDENTITY_KEYS = new Set([
    'name', 'display_name', 'sender_name', 'short_sender_name',
    'username', 'handle', 'cashtag', 'user_id', 'account_id', 'owner_id',
    'email', 'email_candidate', 'email_confidence', 'phone_number',
    'profile_url', 'avatar_url', 'photo_url', 'sender_image_url',
    'previous_name', 'verified', 'twitter', 'instagram', 'linkedin', 'website',
]);

export function splitResultEntries(data) {
    const identity = [];
    const intel = [];
    for (const [key, value] of Object.entries(data || {})) {
        if (value === null || value === undefined || value === '') continue;
        if (IDENTITY_KEYS.has(key)) identity.push([key, value]);
        else intel.push([key, value]);
    }
    return { identity, intel };
}

export function buildResultBlocks(data, width, theme = getActiveTheme()) {
    const p = theme.palette;
    const contentW = width - 4;
    const { identity, intel } = splitResultEntries(data);

    const fmtEntry = ([key, value]) => {
        const label = fmtLabel(key);
        const { text, color } = fmtValueParts(key, value, p);
        return dottedKvRows(label, text, color, contentW, 18, p);
    };

    const blocks = [];
    if (identity.length) {
        blocks.push(panel(identity.flatMap(fmtEntry), {
            title: 'Identity',
            titleStyle: `${BOLD}${p.accent}`,
            borderStyle: p.borderHot,
            width,
            box: theme.box,
        }));
    }
    if (intel.length) {
        blocks.push(panel(intel.flatMap(fmtEntry), {
            title: 'Intel',
            titleStyle: p.ember,
            borderStyle: p.border,
            width,
            box: theme.box,
        }));
    }
    if (!blocks.length) {
        blocks.push(panel([`${p.muted}No displayable fields returned.${RST}`], {
            title: 'Intel',
            titleStyle: p.ember,
            borderStyle: p.border,
            width,
            box: theme.box,
        }));
    }
    return blocks;
}

export function printResults(data, platform) {
    const theme = getActiveTheme();
    const p = theme.palette;
    const contentW = BOX_W - 4;
    const { identity, intel } = splitResultEntries(data);

    const lines = [
        panelTop(BOX_W, `${displayName(platform)}`, `${BOLD}${p.accent}`, p.borderHot, false, theme.box),
    ];

    if (identity.length) {
        for (const [k, v] of identity) {
            const { text, color } = fmtValueParts(k, v, p);
            for (const r of dottedKvRows(fmtLabel(k), text, color, contentW, 18, p)) {
                lines.push(panelRow(r, BOX_W, p.borderHot, 1, theme.box));
            }
        }
    }
    if (identity.length && intel.length) {
        lines.push(panelDivider(BOX_W, 'Intel', p.ember, p.border, theme.box));
    }
    if (intel.length) {
        for (const [k, v] of intel) {
            const { text, color } = fmtValueParts(k, v, p);
            for (const r of dottedKvRows(fmtLabel(k), text, color, contentW, 18, p)) {
                lines.push(panelRow(r, BOX_W, p.border, 1, theme.box));
            }
        }
    }
    if (!identity.length && !intel.length) {
        lines.push(panelRow(`${p.muted}No displayable fields returned.${RST}`, BOX_W, p.border, 1, theme.box));
    }
    lines.push(panelBottom(BOX_W, p.border, theme.box), '');
    console.log(lines.join('\n'));
}

// ─── ERROR ───────────────────────────────────────────────────────────────────

export function printError(message) {
    const theme = getActiveTheme();
    const p = theme.palette;
    const safeMessage = sanitizeTerminalText(message);
    const contentW = BOX_W - 4;
    const rows = wrapPlain(safeMessage, contentW).map(chunk => `${p.text}${chunk}${RST}`);

    console.log(panel(rows, {
        title: 'Error',
        titleStyle: `${BOLD}${p.error}`,
        borderStyle: p.error,
        width: BOX_W,
        box: theme.box,
    }) + '\n');
}

// ─── PLATFORM LIST ───────────────────────────────────────────────────────────

export function printPlatformList(platforms) {
    const theme = getActiveTheme();
    const p = theme.palette;
    const contentW = BOX_W - 4;
    const nameW = Math.max(16, ...platforms.map(item => displayName(item.name).length + 1));

    const lines = [
        panelTop(BOX_W, `Supported Platforms (${platforms.length})`, `${BOLD}${p.accent}`, p.borderHot, false, theme.box),
    ];
    for (const item of platforms) {
        const label = displayName(item.name).padEnd(nameW);
        const descMax = Math.max(12, contentW - nameW - 4);
        const desc = item.desc.length > descMax ? `${item.desc.slice(0, descMax - 1)}…` : item.desc;
        lines.push(panelRow(`${p.accent}>>${RST} ${p.text}${label}${RST} ${p.muted}${desc}${RST}`, BOX_W, p.border, 1, theme.box));
    }
    lines.push(panelBottom(BOX_W, p.border, theme.box), '');
    console.log(lines.join('\n'));
}

// ─── HELP ────────────────────────────────────────────────────────────────────

export function printHelp() {
    const theme = getActiveTheme();
    const p = theme.palette;
    const contentW = BOX_W - 4;

    const lines = [
        panelTop(BOX_W, 'Usage', `${BOLD}${p.accent}`, p.borderHot, false, theme.box),
        panelRow(splitRow(`${p.text}node osaint.js${RST}`, `${p.muted}Launch interactive UI${RST}`, contentW), BOX_W, p.border, 1, theme.box),
        panelRow(splitRow(`${p.text}node osaint.js ${p.accent}<url>${RST}`, `${p.muted}Analyze one share link${RST}`, contentW), BOX_W, p.border, 1, theme.box),
        panelRow(splitRow(`${p.text}node osaint.js ${p.accent}<url>${RST} ${p.ember}--json${RST}`, `${p.muted}Machine-readable JSON output${RST}`, contentW), BOX_W, p.border, 1, theme.box),
        panelRow(splitRow(`${p.text}node osaint.js ${p.ember}--list${RST}`, `${p.muted}List all ${Object.keys(DISPLAY_NAMES).length} supported platforms${RST}`, contentW), BOX_W, p.border, 1, theme.box),
        panelRow(splitRow(`${p.text}node osaint.js ${p.ember}--colors${RST}`, `${p.muted}Preview all 9 color palettes${RST}`, contentW), BOX_W, p.border, 1, theme.box),
        panelRow(splitRow(`${p.text}node osaint.js ${p.ember}--set-color=name${RST}`, `${p.muted}Customize UI color palette${RST}`, contentW), BOX_W, p.border, 1, theme.box),
        panelRow(splitRow(`${p.text}node osaint.js ${p.ember}--howto${RST}`, `${p.muted}Platform decoding guide${RST}`, contentW), BOX_W, p.border, 1, theme.box),
        panelRow(splitRow(`${p.text}node osaint.js ${p.ember}--test${RST}`, `${p.muted}Run router and parser self-test${RST}`, contentW), BOX_W, p.border, 1, theme.box),
        panelRow(splitRow(`${p.text}node osaint.js ${p.ember}--animations${RST}`, `${p.muted}Preview all 52 animations${RST}`, contentW), BOX_W, p.border, 1, theme.box),
        panelDivider(BOX_W, 'Flags', p.ember, p.border, theme.box),
        panelRow(`${p.ember}-j${RST}  ${p.accent}--json${RST}    ${p.faint}>>${RST} ${p.muted}Output raw JSON for scripting${RST}`, BOX_W, p.border, 1, theme.box),
        panelRow(`${p.ember}-q${RST}  ${p.accent}--quiet${RST}   ${p.faint}>>${RST} ${p.muted}Suppress banner${RST}`, BOX_W, p.border, 1, theme.box),
        panelRow(`${p.ember}-l${RST}  ${p.accent}--list${RST}    ${p.faint}>>${RST} ${p.muted}Show all supported platforms${RST}`, BOX_W, p.border, 1, theme.box),
        panelRow(`${p.ember}-h${RST}  ${p.accent}--help${RST}    ${p.faint}>>${RST} ${p.muted}Show this help${RST}`, BOX_W, p.border, 1, theme.box),
        panelDivider(BOX_W, 'Tip', p.muted, p.border, theme.box),
        panelRow(`${p.muted}Double-click Start.cmd or run node osaint.js for the live UI. Use F1-F8 to jump between tabs.${RST}`, BOX_W, p.border, 1, theme.box),
        panelBottom(BOX_W, p.border, theme.box),
        '',
    ];
    console.log(lines.join('\n'));
}

// ─── COMMANDS ────────────────────────────────────────────────────────────────

export function printCommands() {
    const theme = getActiveTheme();
    const p = theme.palette;
    const contentW = BOX_W - 4;

    const rows = [
        [`${p.ember}--help${RST} ${p.faint}-h${RST}`, 'Quick usage guide'],
        [`${p.ember}--howto${RST} ${p.faint}--how${RST}`, 'Detailed guide per platform'],
        [`${p.ember}--commands${RST} ${p.faint}--cmd${RST}`, 'This command reference'],
        [`${p.ember}--list${RST} ${p.faint}-l${RST}`, 'Show all supported platforms'],
        [`${p.ember}--colors${RST}`, 'Preview all 9 color palettes'],
        [`${p.ember}--set-color=name${RST}`, 'Set UI color palette'],
        [`${p.ember}--test${RST}`, 'Run built-in self-test suite'],
        [`${p.ember}--banner${RST}`, 'Preview all 13 ASCII banner styles'],
        [`${p.ember}--set-banner=N${RST}`, 'Set banner to style N'],
        [`${p.ember}--animations${RST}`, 'Preview all 52 animation styles'],
        [`${p.ember}--anim-demo=N${RST}`, 'Live demo of animation N'],
        [`${p.ember}--set-loading=N${RST}`, 'Set loading animation to N'],
        [`${p.ember}--set-idle=N${RST}`, 'Set idle animation to N'],
    ];

    console.log(panel(
        rows.map(([left, right]) => splitRow(left, `${p.muted}${right}${RST}`, contentW)),
        { title: 'Commands', titleStyle: `${BOLD}${p.accent}`, borderStyle: p.borderHot, width: BOX_W, box: theme.box },
    ) + '\n');
}

// ─── HOW TO ──────────────────────────────────────────────────────────────────

export function printHowTo() {
    const theme = getActiveTheme();
    const p = theme.palette;

    const lines = [
        panelTop(BOX_W, 'Guide', `${BOLD}${p.accent}`, p.borderHot, false, theme.box),
        panelRow(`${p.muted}Public share links can expose the sharer, referrer, inviter, clipper, or owner.${RST}`, BOX_W, p.border, 1, theme.box),
        panelRow(`${p.muted}Every relationship is labeled explicitly as ${p.accent}Identity Role${p.muted}.${RST}`, BOX_W, p.border, 1, theme.box),
        panelDivider(BOX_W, 'Coverage', p.ember, p.border, theme.box),
        panelRow(`${p.text}Spotify${RST}        ${p.faint}>>${RST} ${p.muted}Wrapped cards (sender), playlists, users & spotify.link${RST}`, BOX_W, p.border, 1, theme.box),
        panelRow(`${p.text}YouTube${RST}        ${p.faint}>>${RST} ${p.muted}Clips (clipper), user playlists (list=PL...) & /post/Ugkx...${RST}`, BOX_W, p.border, 1, theme.box),
        panelRow(`${p.text}Instagram${RST}      ${p.faint}>>${RST} ${p.muted}Reels, posts & /share/ links with igsh sharer payload${RST}`, BOX_W, p.border, 1, theme.box),
        panelRow(`${p.text}TikTok${RST}         ${p.faint}>>${RST} ${p.muted}vm/vt/t short links exposing shareUser profile${RST}`, BOX_W, p.border, 1, theme.box),
        panelRow(`${p.text}Discord${RST}        ${p.faint}>>${RST} ${p.muted}Invite codes revealing inviter account & snowflake date${RST}`, BOX_W, p.border, 1, theme.box),
        panelRow(`${p.text}Twitch/Kick${RST}    ${p.faint}>>${RST} ${p.muted}Clip URLs exposing clipper username, ID, and avatar${RST}`, BOX_W, p.border, 1, theme.box),
        panelRow(`${p.text}Steam${RST}          ${p.faint}>>${RST} ${p.muted}s.team/p/ quick invites & trade URLs -> SteamID64 + XML${RST}`, BOX_W, p.border, 1, theme.box),
        panelRow(`${p.text}SoundCloud${RST}     ${p.faint}>>${RST} ${p.muted}on.soundcloud.com short links & tracks/sets hydration${RST}`, BOX_W, p.border, 1, theme.box),
        panelRow(`${p.text}Deezer${RST}         ${p.faint}>>${RST} ${p.muted}Playlists & link.deezer.com short links -> creator profile${RST}`, BOX_W, p.border, 1, theme.box),
        panelRow(`${p.text}iCloud/Google${RST}  ${p.faint}>>${RST} ${p.muted}Shared photo albums exposing owner name and ID${RST}`, BOX_W, p.border, 1, theme.box),
        panelRow(`${p.text}Notion/Trello${RST}  ${p.faint}>>${RST} ${p.muted}Public pages & shared boards exposing creator/members${RST}`, BOX_W, p.border, 1, theme.box),
        panelRow(`${p.text}GitHub${RST}         ${p.faint}>>${RST} ${p.muted}Gists & commit URLs exposing author handle, ID, email${RST}`, BOX_W, p.border, 1, theme.box),
        panelRow(`${p.text}More${RST}           ${p.faint}>>${RST} ${p.muted}Type ${p.ember}List${p.muted} inside the UI or ${p.ember}--list${p.muted} to see all ${Object.keys(DISPLAY_NAMES).length} modules${RST}`, BOX_W, p.border, 1, theme.box),
        panelBottom(BOX_W, p.border, theme.box),
        '',
    ];
    console.log(lines.join('\n'));
}

// ─── COLOR PREVIEWS (CLI) ────────────────────────────────────────────────────

export function showColorPreviews() {
    const theme = getActiveTheme();
    const activeColor = getActiveColorPreset();
    const rows = COLOR_PRESETS.map(c => {
        const badge = c.key === activeColor.key ? ` ${c.palette.accent}[Active]${RST}` : '';
        const swatch = `${c.palette.accent}██${c.palette.border}██${RST}`;
        return `${c.palette.accent}${BOLD}${c.id}.${RST} ${swatch} ${BOLD}${c.palette.text}${c.name.padEnd(9)}${RST} ${c.palette.muted}${c.desc}${RST}${badge}`;
    });

    console.log('\n' + panel([
        ...rows,
        '',
        `${theme.palette.muted}Switch inside UI:${RST} ${theme.palette.accent}Color <name|1-9>${RST} ${theme.palette.faint}or open${RST} ${theme.palette.accent}F5 Colors${RST}`,
        `${theme.palette.muted}Switch via CLI:${RST}   ${theme.palette.text}node osaint.js ${theme.palette.accent}--set-color=<name|1-9>${RST}`,
    ], {
        title: 'Color Palettes (9)',
        titleStyle: `${BOLD}${theme.palette.accent}`,
        borderStyle: theme.palette.border,
        width: BOX_W,
        box: theme.box,
    }) + '\n');
}

// ─── FORMATTING HELPERS ──────────────────────────────────────────────────────

const LABELS = {
    user_id: 'User ID', username: 'Username', name: 'Name', display_name: 'Display Name',
    sender_name: 'Sender Name', short_sender_name: 'Short Sender', email: 'Email',
    profile_url: 'Profile', avatar_url: 'Avatar', sender_image_url: 'Sender Avatar',
    created_at: 'Created', country: 'Country', device: 'Device',
    share_method: 'Share Method', shared_at: 'Shared At',
    follower_count: 'Followers', following_count: 'Following',
    video_count: 'Videos', heart_count: 'Hearts', private_account: 'Private',
    dm_available: 'DMs Open', bio: 'Bio', signature: 'Signature',
    previous_name: 'Prev Name', profile_set_up_at: 'Profile Set Up',
    reader_installed_at: 'Reader Installed', photo_url: 'Photo', handle: 'Handle',
    share_token: 'Share Token', share_source: 'Share Source',
    post_id: 'Post ID', resolved_url: 'Resolved URL',
    clip_id: 'Clip ID', channel: 'Channel', title: 'Title',
    subreddit: 'Subreddit', profile_sharing: 'Profile Sharing',
    share_red_id: 'Share Red ID', author_share: 'Author Share',
    share_id: 'Share ID', device_id: 'Device ID', file_id: 'File ID',
    content_id: 'Content ID', content_creator_id: 'Content Creator',
    listened_songs: 'Listened Songs', share_type: 'Share Type',
    start_time_ms: 'Start Ms', end_time_ms: 'End Ms',
    tenant_id: 'Tenant ID', meeting_id: 'Meeting ID', host_count: 'Host Count',
    organization_id: 'Organization ID', super_organizer: 'Super Organizer',
    instagram: 'Instagram', twitter: 'Twitter', linkedin: 'LinkedIn',
    website: 'Website', on_partiful: 'On Partiful', verified: 'Verified',
    phone_number: 'Phone', account_id: 'Account ID', owner_id: 'Owner ID',
    event_id: 'Event ID', booking_id: 'Booking ID', box_office: 'Box Office',
    cashtag: 'Cashtag',
    identity_role: 'Identity Role', share_url: 'Share URL', clip_title: 'Clip Title',
    is_sharer_identity: 'Sharer Identity', identity_confidence: 'Confidence',
    account_validation: 'Account Check', post_validation: 'Post Check',
    created_text: 'Created', view_count: 'Views', site: 'Site', post_type: 'Post Type',
    reputation: 'Reputation', user_type: 'User Type', site_slug: 'Site Slug',
    email_candidate: 'Email Candidate', email_confidence: 'Email Confidence',
    share_card_id: 'Card ID', share_card_text: 'Card Text', story_type: 'Story Type',
};

export function fmtLabel(key) {
    return (LABELS[key] || key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()));
}

export function fmtValueParts(key, value, palette = null) {
    const p = palette || getActiveTheme().palette;
    if (typeof value === 'boolean') {
        return { text: value ? 'Yes' : 'No', color: p.text };
    }
    if (typeof value === 'number') {
        return { text: value.toLocaleString(), color: p.text };
    }
    const s = sanitizeTerminalText(value);
    if (key === 'username' || key === 'handle' || key === 'cashtag' || key === 'identity_role') {
        return { text: s, color: p.accent };
    }
    if (key === 'name' || key === 'display_name' || key === 'sender_name') {
        return { text: s, color: `${BOLD}${p.text}` };
    }
    return { text: s, color: p.text };
}

// ─── BANNER PREVIEWS ─────────────────────────────────────────────────────────

export function showBannerPreviews() {
    const theme = getActiveTheme();
    const p = theme.palette;
    const cfg = loadBannerConfig();
    const styles = getStyles(theme, null);
    const contentW = BOX_W - 4;
    const footer = splitRow(
        `${p.muted}Share Link Intelligence${RST}`,
        `${p.text}${Object.keys(DISPLAY_NAMES).length} Modules${RST} ${p.faint}·${RST} ${p.muted}${VERSION}${RST}`,
        contentW,
    );

    for (let i = 0; i < styles.length; i++) {
        const st = styles[i];
        const active = (cfg.bannerStyle || 2) === i + 1;
        const badge = active ? ' · Active' : '';
        console.log('\n' + panel([
            '',
            ...st.art,
            '',
            `${p.faint}${'─'.repeat(contentW)}${RST}`,
            footer,
        ], {
            title: `Style ${i + 1}: ${st.name}${badge}`,
            titleStyle: active ? `${BOLD}${p.accent}` : p.muted,
            borderStyle: active ? p.borderHot : p.border,
            width: BOX_W,
            box: theme.box,
        }));
    }

    console.log(`\n  ${p.accent}>>${RST} ${p.muted}Set banner:${RST} ${p.text}node osaint.js ${p.ember}--set-banner=<number>${RST}\n`);
}

export { line, row, empty, BOX_W, displayName, auroraText };
