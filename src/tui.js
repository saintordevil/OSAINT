// Full-screen interactive Vein Split TUI for OSAINT with 9 customizable color palettes.
// 3-band layout (no redundant bottom live-activity box):
//   1. Header   - Compact looping OSAINT ASCII logo left + metadata & live status right
//   2. Split    - Left F1-F8 Command Rail | Right Main Viewport (Home, Result, List, etc.)
//   3. Command  - Bottom prompt bar with #accent vertical bar cursor

import {
    BOLD, RST, shimmerText, pulseMetricColor,
    sanitizeTerminalText, stripAnsi, visLen, escapeJsonForTerminal,
} from './colors.js';
import {
    COLOR_PRESETS, getActiveTheme, getActiveColorKey,
    setActiveColorPreset, colorizeArtLines,
} from './themes.js';
import {
    VERSION, DISPLAY_NAMES, COMPACT_LOGO_PAIRS, displayName,
    getActiveBannerName, getBannerStyleNames, loadBannerConfig, setBannerStyle,
    splitResultEntries, fmtLabel, fmtValueParts, kvRows, splitRow,
    panelTop, panelDivider, panelBottom, panelRow,
} from './banner.js';
import {
    getAnimationList, getSelectedAnimations, setLoadingAnimation, setIdleAnimation,
} from './animations.js';
import { detectPlatform, listPlatforms, loadParser, unsupportedUrlReason } from './router.js';
import { parseSubmittedInput } from './input.js';
import { closeTLS } from './modules/_tls.js';

const MAX_INPUT = 2048;
const MAX_HISTORY = 30;
const PULSE_DURATION_SEC = 0.4;

const COMMAND_NAMES = [
    'home', 'overview', 'result', 'list', 'platforms', 'next', 'back', 'page ',
    'history', 'open ', 'json', 'colors', 'color ', 'colours', 'colour ',
    'banner', 'animations', 'anim', 'loading ', 'idle ', 'guide', 'howto',
    'test', 'help', 'commands', 'clear', 'quit', 'exit',
];

export const NAV_TABS = [
    { key: 'overview', fkey: 'F1', label: 'Home' },
    { key: 'result',   fkey: 'F2', label: 'Result' },
    { key: 'list',     fkey: 'F3', label: 'List' },
    { key: 'history',  fkey: 'F4', label: 'History' },
    { key: 'colors',   fkey: 'F5', label: 'Colors' },
    { key: 'banner',   fkey: 'F6', label: 'Banner' },
    { key: 'anim',     fkey: 'F7', label: 'Anim' },
    { key: 'help',     fkey: 'F8', label: 'Help' },
];

export const HELP_COMMANDS = [
    ['<Share Link>',         'Paste any share link directly and press Enter'],
    ['F1 Home',              'Return to the main Overview dashboard'],
    ['F2 Result',            'View the decoded URL sharer and identity details'],
    ['F3 List [query|page]', 'Browse or filter all 86 supported platforms'],
    ['F4 History/Open <n>',  'Browse session lookups or reopen result #n'],
    ['F5 Colors/Color <id>', 'Customize the UI color palette (9 presets)'],
    ['F6 Banner [1-13]',     'Browse or switch the ASCII banner style'],
    ['F7 Anim [page]',       'Browse all 52 loading and idle animations'],
    ['Loading/Idle <1-52>',  'Set the active Loading or Idle animation'],
    ['F8 Help [page]',       'Open or cycle this command reference'],
    ['Next/Back/Page <n>',   'Navigate pages on any multi-page view'],
    ['JSON',                 'Toggle Cards/JSON view inside the Result tab'],
    ['Guide/Howto',          'Platform decoding notes and attribution guide'],
    ['Test',                 'Run the built-in 86-module self-test'],
    ['Clear',                'Clear active result and return Home'],
    ['Quit/Exit',            'Close OSAINT cleanly'],
    ['PgUp/PgDn/Tab/Esc',    'Page navigation, autocomplete, or return Home'],
];

const GUIDE_ITEMS = [
    ['Spotify',         'Wrapped cards (sender), playlists, users & short links'],
    ['YouTube',         'Clips (clipper), user playlists (PL...) & /post/Ugkx...'],
    ['Instagram',       'Reels, posts, instagr.am & /share/ igsh sharer payload'],
    ['TikTok',          'vm/vt/t short links exposing shareUser profile'],
    ['Discord',         'Invite links (inviter) & discord.new templates (creator)'],
    ['Twitch/Kick',     'Clip URLs exposing clipper username, ID, and avatar'],
    ['Steam',           's.team/p/ quick invites & trade URLs -> SteamID64 + XML'],
    ['SoundCloud',      'on.soundcloud.com, app.goo.gl & track/set hydration'],
    ['Deezer',          'Playlists & link.deezer.com short links -> creator profile'],
    ['Snapchat',        't.snapchat.com, /t/, and /add/ links -> public profile'],
    ['Bluesky',         'go.bsky.app starter packs & post links -> DID/handle/avatar'],
    ['iCloud/Google',   'Shared photo albums exposing owner name and account ID'],
    ['Notion/Trello',   'Public pages & shared boards/cards exposing creator'],
    ['GitHub',          'Gists, commits & PR commits exposing author handle & email'],
    ['Developer',       'Stack Exchange, CodeSandbox, CodePen, DEV, Scratch, Kahoot'],
    ['Gaming',          'Roblox, GeoGuessr, Chess.com, Lichess, Speedrun, Modrinth, VRChat'],
    ['Media/Art',       'Vimeo, Dailymotion, Flickr, Tenor, Sketchfab, Civitai, BandLab'],
    ['Events/Booking',  'Partiful, Lu.ma, Eventbrite, Calendly, Cal.com, TidyCal, Acuity'],
    ['Payments/Hubs',   'Cash App, Venmo, PayPal.Me, Monzo.me, Ko-fi, Patreon, Linktree'],
    ['Attribution',     'Identity Role separates actual_sharer from owners/creators'],
];

function shortBannerName(name) {
    return String(name || 'ANSI Shadow')
        .replace(/\s*\(original\)\s*/i, '')
        .replace(/\s*\(modified\)\s*/i, ' Alt')
        .trim();
}

// ─── COMMAND EDITOR ──────────────────────────────────────────────────────────

export class CommandEditor {
    constructor({ limit = MAX_INPUT } = {}) {
        this.text = '';
        this.cursor = 0;
        this.history = [];
        this.historyIndex = 0;
        this.draft = '';
        this.pasting = false;
        this.limit = limit;
    }

    insert(raw) {
        const clean = String(raw || '').replace(/[\r\n\t]+/g, ' ').replace(/[\x00-\x1f\x7f-\x9f]/g, '');
        if (!clean) return;
        const room = Math.max(0, this.limit - this.text.length);
        const add = clean.slice(0, room);
        if (!add) return;
        this.text = this.text.slice(0, this.cursor) + add + this.text.slice(this.cursor);
        this.cursor += add.length;
    }

    key(name) {
        if (name === 'left') {
            this.cursor = Math.max(0, this.cursor - 1);
        } else if (name === 'right') {
            this.cursor = Math.min(this.text.length, this.cursor + 1);
        } else if (name === 'home') {
            this.cursor = 0;
        } else if (name === 'end') {
            this.cursor = this.text.length;
        } else if (name === 'backspace') {
            if (this.cursor > 0) {
                this.text = this.text.slice(0, this.cursor - 1) + this.text.slice(this.cursor);
                this.cursor -= 1;
            }
        } else if (name === 'delete') {
            if (this.cursor < this.text.length) {
                this.text = this.text.slice(0, this.cursor) + this.text.slice(this.cursor + 1);
            }
        } else if (name === 'clear') {
            this.text = '';
            this.cursor = 0;
        } else if (name === 'word_back') {
            const end = this.cursor;
            while (this.cursor > 0 && /\s/.test(this.text[this.cursor - 1])) this.cursor--;
            while (this.cursor > 0 && !/\s/.test(this.text[this.cursor - 1])) this.cursor--;
            this.text = this.text.slice(0, this.cursor) + this.text.slice(end);
        } else if (name === 'up' || name === 'down') {
            if (this.historyIndex === this.history.length) this.draft = this.text;
            const delta = name === 'up' ? -1 : 1;
            this.historyIndex = Math.max(0, Math.min(this.history.length, this.historyIndex + delta));
            this.text = this.historyIndex < this.history.length ? this.history[this.historyIndex] : this.draft;
            this.cursor = this.text.length;
        } else if (name === 'tab') {
            const prefix = this.text.toLowerCase();
            if (prefix.startsWith('color ') || prefix.startsWith('colour ')) {
                const verb = prefix.split(' ', 1)[0];
                const candidates = COLOR_PRESETS.map(c => `${verb} ${c.key}`).filter(c => c.startsWith(prefix));
                if (candidates.length === 1) {
                    this.text = candidates[0];
                    this.cursor = this.text.length;
                }
            } else if (prefix) {
                const matches = COMMAND_NAMES.filter(c => c.startsWith(prefix));
                if (matches.length === 1) {
                    this.text = matches[0];
                    this.cursor = this.text.length;
                }
            }
        } else if (name === 'enter') {
            if (this.pasting) {
                this.insert(' ');
                return null;
            }
            const value = this.text.trim();
            if (value && this.history.at(-1) !== value) {
                this.history.push(value);
                if (this.history.length > 40) this.history.shift();
            }
            this.text = '';
            this.cursor = 0;
            this.draft = '';
            this.historyIndex = this.history.length;
            return { type: 'submit', value };
        } else if (name === 'escape') {
            if (this.text) {
                this.text = '';
                this.cursor = 0;
                return null;
            }
            return { type: 'view', value: 'overview' };
        } else if (name === 'quit') {
            return { type: 'quit' };
        } else if (/^f[1-8]$/.test(name)) {
            const fMap = {
                f1: 'overview',
                f2: 'result',
                f3: 'list',
                f4: 'history',
                f5: 'colors',
                f6: 'banner',
                f7: 'anim',
                f8: 'help',
            };
            return { type: 'view', value: fMap[name] };
        } else if (name === 'pgup' || name === 'pgdn') {
            return { type: 'page', delta: name === 'pgup' ? -1 : 1 };
        }
        return null;
    }

    feedChunk(chunk) {
        const str = Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk);
        const events = [];
        let i = 0;

        while (i < str.length) {
            if (str.startsWith('\x1b[200~', i)) { this.pasting = true; i += 6; continue; }
            if (str.startsWith('\x1b[201~', i)) { this.pasting = false; i += 6; continue; }

            if (str[i] === '\x1b') {
                const seqMap = [
                    ['\x1b[D', 'left'], ['\x1b[C', 'right'], ['\x1b[A', 'up'], ['\x1b[B', 'down'],
                    ['\x1b[H', 'home'], ['\x1b[F', 'end'], ['\x1bOH', 'home'], ['\x1bOF', 'end'],
                    ['\x1b[1~', 'home'], ['\x1b[4~', 'end'], ['\x1b[7~', 'home'], ['\x1b[8~', 'end'],
                    ['\x1b[3~', 'delete'], ['\x1b[5~', 'pgup'], ['\x1b[6~', 'pgdn'],
                    ['\x1bOP', 'f1'], ['\x1bOQ', 'f2'], ['\x1bOR', 'f3'], ['\x1bOS', 'f4'],
                    ['\x1b[11~', 'f1'], ['\x1b[12~', 'f2'], ['\x1b[13~', 'f3'], ['\x1b[14~', 'f4'],
                    ['\x1b[15~', 'f5'], ['\x1b[17~', 'f6'], ['\x1b[18~', 'f7'], ['\x1b[19~', 'f8'],
                ];
                let matched = false;
                for (const [seq, keyName] of seqMap) {
                    if (str.startsWith(seq, i)) {
                        const ev = this.key(keyName);
                        if (ev) events.push(ev);
                        i += seq.length;
                        matched = true;
                        break;
                    }
                }
                if (matched) continue;

                if (str[i + 1] === '[' || str[i + 1] === 'O') {
                    let j = i + 2;
                    while (j < str.length && !/[A-Za-z~]/.test(str[j])) j++;
                    i = Math.min(str.length, j + 1);
                    continue;
                }

                const ev = this.key('escape');
                if (ev) events.push(ev);
                i += 1;
                continue;
            }

            const ch = str[i];
            if (ch === '\r' || ch === '\n') {
                const ev = this.key('enter');
                if (ev) events.push(ev);
                i += (ch === '\r' && str[i + 1] === '\n') ? 2 : 1;
                continue;
            }

            const ctrl = {
                '\x03': 'quit', '\x04': 'quit', '\x08': 'backspace', '\x7f': 'backspace',
                '\x01': 'home', '\x05': 'end', '\x15': 'clear', '\x17': 'word_back', '\t': 'tab',
            };
            if (ctrl[ch]) {
                const ev = this.key(ctrl[ch]);
                if (ev) events.push(ev);
                i += 1;
                continue;
            }

            let j = i;
            while (j < str.length && str.charCodeAt(j) >= 0x20 && str[j] !== '\x7f' && str[j] !== '\x1b') j++;
            if (j > i) {
                this.insert(str.slice(i, j));
                i = j;
            } else {
                i += 1;
            }
        }
        return events;
    }
}

// ─── ANSI-PRESERVING CELL & TEXT HELPERS ─────────────────────────────────────

function fitText(value, maxW) {
    const clean = sanitizeTerminalText(value);
    if ([...clean].length <= maxW) return clean;
    return `${[...clean].slice(0, Math.max(1, maxW - 1)).join('')}…`;
}

function sliceAnsi(str, maxCols) {
    if (maxCols <= 0) return '';
    let out = '';
    let visible = 0;
    let i = 0;
    while (i < str.length && visible < maxCols) {
        if (str[i] === '\x1b' && str[i + 1] === '[') {
            let j = i + 2;
            while (j < str.length && str[j] !== 'm') j++;
            out += str.slice(i, Math.min(str.length, j + 1));
            i = j + 1;
            continue;
        }
        const cp = str.codePointAt(i);
        const ch = String.fromCodePoint(cp);
        out += ch;
        i += ch.length;
        visible += 1;
    }
    return `${out}${RST}`;
}

function padCell(str, width) {
    const len = visLen(str);
    if (len <= width) return `${str}${' '.repeat(width - len)}`;
    return sliceAnsi(str, width);
}

function fitSplitRow(leftText, leftStyle, rightText, rightStyle, width) {
    const leftLen = visLen(leftText);
    const maxRight = Math.max(6, width - leftLen - 2);
    const fittedRight = fitText(rightText, maxRight);
    return splitRow(`${leftStyle}${leftText}${RST}`, `${rightStyle}${fittedRight}${RST}`, width);
}

function metricColor(state, key, nowSec, p) {
    const ts = state.metricChangedAt?.[key];
    if (!ts) return p.text;
    const elapsed = nowSec - ts;
    if (elapsed >= PULSE_DURATION_SEC) return p.text;
    return pulseMetricColor(elapsed / PULSE_DURATION_SEC, p.accentRgb, p.textRgb);
}

function formatPromptContent(state, availableWidth, p, { prefix = '›', placeholder = 'Paste any share link or command' } = {}) {
    const clean = sanitizeTerminalText(state.editor.text);
    const pos = Math.max(0, Math.min(clean.length, state.editor.cursor));
    const prefStr = `${p.accent}${BOLD}${prefix}${RST} `;
    const prefLen = visLen(prefix) + 1;
    const usable = Math.max(8, availableWidth - prefLen);

    if (!clean) {
        const ph = fitText(placeholder, usable);
        return {
            rendered: `${prefStr}${p.faint}${ph}${RST}`,
            caretOffset: prefLen,
        };
    }

    let start = 0;
    if (pos >= usable) start = pos - usable + 1;
    const visible = clean.slice(start, start + usable);
    return {
        rendered: `${prefStr}${p.text}${visible}${RST}`,
        caretOffset: prefLen + (pos - start),
    };
}

// Top-right header line 3: clean blank when resting (no "··· Ready"), only shows brief feedback or errors.
function formatHeaderStatus(state, theme, maxWidth, nowSec) {
    const p = theme.palette;
    if (state.busy) {
        const frames = state.loadingFrames || ['⠋', '⠙', '⠹', '⠸'];
        const frame = frames[state.frameIndex % frames.length];
        const msg = fitText(state.busyDetail || `Scanning ${state.busyTarget || ''}...`, Math.max(10, maxWidth - visLen(frame) - 2));
        return `${p.accent}${frame}${RST} ${shimmerText(msg, nowSec, { baseRgb: p.accentRgb, peakRgb: p.peakRgb })}`;
    }
    if (state.idleUntil && nowSec < state.idleUntil && state.idleMessage) {
        const frames = state.idleFrames || ['⢁', '⠂', '⠔', '⠈'];
        const frame = frames[state.frameIndex % frames.length];
        return `${p.accent}${frame}${RST} ${p.text}${fitText(state.idleMessage, Math.max(10, maxWidth - visLen(frame) - 2))}${RST}`;
    }
    if (state.notice && state.notice.kind === 'error') {
        return `${p.error}${fitText(state.notice.message, Math.max(10, maxWidth))}${RST}`;
    }
    return '';
}

function isResultFlashing(state, nowSec) {
    return Boolean(state.resultFlashUntil && nowSec < state.resultFlashUntil);
}

function flashGradientText(text, theme, nowSec) {
    return shimmerText(text, nowSec, {
        baseRgb: theme.palette.accentRgb,
        peakRgb: [255, 248, 250],
        speed: 1.9,
        width: 0.34,
    });
}

// ─── MAIN VIEWPORT CONTENT BUILDER ───────────────────────────────────────────

function buildViewContent(state, theme, contentW, maxRows, nowSec) {
    const p = theme.palette;
    const selected = getSelectedAnimations();
    const totalMods = Object.keys(DISPLAY_NAMES).length;
    let title = 'Overview';
    let rows = [];
    let totalPages = 1;

    if (state.view === 'result') {
        if (state.busy && state.busyUrl) {
            const pName = state.busyTarget || 'Share Link';
            const frames = state.loadingFrames || ['⠋', '⠙', '⠹', '⠸'];
            const frame = frames[state.frameIndex % frames.length];
            title = `Result · ${pName}`;
            rows = [
                `${p.accent}${frame}${RST}  ${shimmerText(`Analyzing ${pName} share link...`, nowSec, { baseRgb: p.accentRgb, peakRgb: [255, 248, 250], speed: 1.5 })}`,
                '',
                ...kvRows('Platform', pName, p.text, contentW, 12, p),
                ...kvRows('Source URL', state.busyUrl, p.muted, contentW, 12, p),
            ].slice(0, maxRows);
        } else if (!state.currentResult) {
            title = 'Result';
            if (state.lastError) {
                rows = [
                    `${p.accent}${BOLD}▸ Lookup Notice${RST}`,
                    ...kvRows('URL', state.lastError.url || 'Input', p.muted, contentW, 10, p),
                    ...kvRows('Reason', state.lastError.message, p.text, contentW, 10, p),
                    '',
                    `${p.muted}Paste another share link below or press F3 for all 86 platforms.${RST}`,
                ].slice(0, maxRows);
            } else {
                rows = [
                    `${p.accent}${BOLD}▸ No Share Link Analyzed Yet${RST}`,
                    `${p.muted}Paste any supported share link into Command below and press Enter.${RST}`,
                    `${p.muted}Decoded sharer, inviter, clipper, or owner details will appear here.${RST}`,
                    '',
                    `${p.accent}${BOLD}▸ Try One${RST}`,
                    `${p.muted}Spotify   ${RST}${p.text}https://open.spotify.com/playlist/3cEYpjA9oz9GiPac4AsH4n${RST}`,
                    `${p.muted}Discord   ${RST}${p.text}https://discord.new/2TffvPucqHkN${RST}`,
                    `${p.muted}Steam     ${RST}${p.text}https://s.team/p/hj-qp/ABCDEFGH${RST}`,
                ].slice(0, maxRows);
            }
        } else {
            const { platform, url, data, jsonMode } = state.currentResult;
            const pName = displayName(platform);

            if (jsonMode) {
                title = `Result · ${pName} (JSON)`;
                const rawJson = escapeJsonForTerminal(JSON.stringify(data, null, 2)).split('\n');
                const fitsAll = rawJson.length <= maxRows - 1;
                const pageSize = fitsAll ? rawJson.length : Math.max(2, maxRows - 1);
                totalPages = Math.max(1, Math.ceil(rawJson.length / pageSize));
                const page = Math.max(1, Math.min(totalPages, state.page || 1));
                state.page = page;
                rows = rawJson.slice((page - 1) * pageSize, page * pageSize)
                    .map(l => `${p.text}${fitText(l, contentW)}${RST}`);
                rows.push(totalPages > 1
                    ? `${p.muted}Page ${page}/${totalPages} | Next/Back | JSON for Cards${RST}`
                    : `${p.muted}Type JSON to switch back to Cards view${RST}`);
            } else {
                title = `Result · ${pName}`;
                const { identity, intel } = splitResultEntries(data);
                const roleValue = data?.identity_role || null;
                const allRows = [];

                // Clean URL & attribution header at the top of the Result tab
                if (roleValue) {
                    allRows.push(...kvRows('Identity Role', roleValue, p.accent, contentW, 15, p));
                }
                if (url) {
                    allRows.push(...kvRows('Source URL', url, p.muted, contentW, 15, p));
                }

                if (identity.length) {
                    allRows.push('');
                    allRows.push(`${p.accent}${BOLD}▸ Identity${RST}`);
                    for (const [k, v] of identity) {
                        const { text, color } = fmtValueParts(k, v, p);
                        allRows.push(...kvRows(fmtLabel(k), text, color, contentW, 15, p));
                    }
                }

                const filteredIntel = intel.filter(([k]) => k !== 'identity_role' && k !== 'share_url');
                if (filteredIntel.length) {
                    allRows.push('');
                    allRows.push(`${p.accent}${BOLD}▸ Link Details${RST}`);
                    for (const [k, v] of filteredIntel) {
                        const { text, color } = fmtValueParts(k, v, p);
                        allRows.push(...kvRows(fmtLabel(k), text, color, contentW, 15, p));
                    }
                }

                if (!allRows.length) allRows.push(`${p.muted}No displayable fields returned.${RST}`);

                const fitsAll = allRows.length <= maxRows - 1;
                const pageSize = fitsAll ? allRows.length : Math.max(2, maxRows - 1);
                totalPages = Math.max(1, Math.ceil(allRows.length / pageSize));
                const page = Math.max(1, Math.min(totalPages, state.page || 1));
                state.page = page;
                rows = allRows.slice((page - 1) * pageSize, page * pageSize);
                rows.push(totalPages > 1
                    ? `${p.muted}Page ${page}/${totalPages} | Next/Back | JSON${RST}`
                    : `${p.muted}Type JSON for raw output | F4 History${RST}`);
            }
        }
    } else if (state.view === 'list') {
        const all = listPlatforms();
        const filter = (state.listFilter || '').trim().toLowerCase();
        const filtered = filter
            ? all.filter(item => item.name.includes(filter) || displayName(item.name).toLowerCase().includes(filter) || item.desc.toLowerCase().includes(filter))
            : all;
        title = filter ? `Platforms · ${filter} (${filtered.length})` : `Supported Platforms (${all.length})`;
        const pageSize = Math.max(2, maxRows - 1);
        totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
        const page = Math.max(1, Math.min(totalPages, state.page || 1));
        state.page = page;
        const slice = filtered.slice((page - 1) * pageSize, page * pageSize);
        const nameW = Math.min(16, Math.max(11, Math.floor(contentW * 0.28)));
        rows = slice.length
            ? slice.map(item => {
                const label = fitText(displayName(item.name), nameW).padEnd(nameW);
                const descMax = Math.max(8, contentW - nameW - 4);
                return `${p.accent}>>${RST} ${p.text}${label}${RST} ${p.muted}${fitText(item.desc, descMax)}${RST}`;
            })
            : [`${p.muted}No platforms matched "${sanitizeTerminalText(filter)}".${RST}`];
        rows.push(`${p.muted}Page ${page}/${totalPages} | F3 Next | Next/Back | List <query>${RST}`);
    } else if (state.view === 'history') {
        title = `History (${state.history.length})`;
        const pageSize = Math.max(2, maxRows - 1);
        totalPages = Math.max(1, Math.ceil(state.history.length / pageSize));
        const page = Math.max(1, Math.min(totalPages, state.page || 1));
        state.page = page;
        const slice = state.history.slice((page - 1) * pageSize, page * pageSize);
        rows = slice.length
            ? slice.map((item, idx) => {
                const num = (page - 1) * pageSize + idx + 1;
                const plat = fitText(displayName(item.platform), 14).padEnd(14);
                const who = fitText(item.summary || item.url, Math.max(8, contentW - 20));
                return `${p.accent}${String(num).padStart(2)}.${RST} ${p.text}${plat}${RST} ${p.muted}${who}${RST}`;
            })
            : [`${p.muted}No lookups yet. Paste any share link below to begin.${RST}`];
        if (slice.length) rows.push(`${p.muted}Page ${page}/${totalPages} | F4 Next | Next/Back | Open <n>${RST}`);
    } else if (state.view === 'colors') {
        title = `Color Palettes (${COLOR_PRESETS.length})`;
        const pageSize = Math.max(2, maxRows - 1);
        totalPages = Math.max(1, Math.ceil(COLOR_PRESETS.length / pageSize));
        const page = Math.max(1, Math.min(totalPages, state.page || 1));
        state.page = page;
        rows = COLOR_PRESETS.slice((page - 1) * pageSize, page * pageSize).map(c => {
            const active = c.key === theme.colorKey;
            const mark = active ? ` ${c.palette.accent}[Active]${RST}` : '';
            const swatch = `${c.palette.accent}██${c.palette.border}██${RST}`;
            const lead = `${c.palette.accent}${BOLD}${c.id}.${RST} ${swatch} ${p.text}${c.name.padEnd(8)}${RST}`;
            const descMax = Math.max(8, contentW - visLen(lead) - visLen(mark) - 1);
            return `${lead} ${p.muted}${fitText(c.desc, descMax)}${RST}${mark}`;
        });
        rows.push(`${p.muted}Type Color <name|1-9> to switch live${RST}`);
    } else if (state.view === 'guide') {
        const pageSize = Math.max(2, maxRows - 1);
        totalPages = Math.max(1, Math.ceil(GUIDE_ITEMS.length / pageSize));
        const page = Math.max(1, Math.min(totalPages, state.page || 1));
        state.page = page;
        title = `Guide · Page ${page}/${totalPages}`;
        rows = GUIDE_ITEMS.slice((page - 1) * pageSize, page * pageSize)
            .map(([topic, detail]) => fitSplitRow(topic, p.accent, detail, p.muted, contentW));
        rows.push(`${p.muted}Page ${page}/${totalPages} | Next/Back | F1 Home${RST}`);
    } else if (state.view === 'banner') {
        title = 'Banner Styles (13)';
        const names = getBannerStyleNames();
        const active = loadBannerConfig().bannerStyle || 2;
        const pageSize = Math.max(2, maxRows - 1);
        totalPages = Math.max(1, Math.ceil(names.length / pageSize));
        const page = Math.max(1, Math.min(totalPages, state.page || 1));
        state.page = page;
        rows = names.slice((page - 1) * pageSize, page * pageSize).map((name, idx) => {
            const num = (page - 1) * pageSize + idx + 1;
            const mark = num === active ? `  ${p.accent}[Active]${RST}` : '';
            return `${p.accent}${String(num).padStart(2)}${RST}  ${p.text}${name}${RST}${mark}`;
        });
        rows.push(`${p.muted}Page ${page}/${totalPages} | F6 Next | Next/Back | Banner <1-13>${RST}`);
    } else if (state.view === 'anim') {
        const anims = getAnimationList();
        const pageSize = Math.max(2, maxRows - 1);
        totalPages = Math.max(1, Math.ceil(anims.length / pageSize));
        const page = Math.max(1, Math.min(totalPages, state.page || 1));
        state.page = page;
        title = `Animations (${anims.length})`;
        rows = anims.slice((page - 1) * pageSize, page * pageSize).map((a, idx) => {
            const num = (page - 1) * pageSize + idx + 1;
            const isLoad = a.key === selected.loading.key;
            const isIdle = a.key === selected.idle.key;
            const mark = isLoad && isIdle ? ` ${p.accent}[Loading/Idle]${RST}`
                : isLoad ? ` ${p.accent}[Loading]${RST}`
                : isIdle ? ` ${p.text}[Idle]${RST}` : '';
            const nameW = Math.min(16, Math.max(10, Math.floor(contentW * 0.28)));
            const maxSampleW = Math.max(4, contentW - nameW - 6 - visLen(mark));
            let samples = '';
            for (const f of a.frames.slice(0, 6)) {
                const next = samples ? `${samples} ${f}` : f;
                if (visLen(next) > maxSampleW) break;
                samples = next;
            }
            return `${p.accent}${String(num).padStart(2)}${RST}  ${p.text}${fitText(a.name, nameW).padEnd(nameW)}${RST} ${p.muted}${samples}${RST}${mark}`;
        });
        rows.push(`${p.muted}Page ${page}/${totalPages} | F7 Next | Next/Back | Loading <n> | Idle <n>${RST}`);
    } else if (state.view === 'help') {
        const pageSize = Math.max(2, maxRows - 1);
        totalPages = Math.max(1, Math.ceil(HELP_COMMANDS.length / pageSize));
        const page = Math.max(1, Math.min(totalPages, state.page || 1));
        state.page = page;
        title = `Commands · Page ${page}/${totalPages}`;
        rows = HELP_COMMANDS.slice((page - 1) * pageSize, page * pageSize)
            .map(([cmd, desc]) => fitSplitRow(cmd, p.accent, desc, p.muted, contentW));
        rows.push(`${p.muted}Page ${page}/${totalPages} | F8 Next | Next/Back${RST}`);
    } else {
        // F1 Home / Overview
        title = 'Overview';
        const stateText = state.busy
            ? shimmerText(`Scanning ${state.busyTarget || ''}`.trim(), nowSec, { baseRgb: p.accentRgb, peakRgb: p.peakRgb })
            : `${p.text}Ready${RST}`;
        const lastTarget = state.currentResult
            ? `${displayName(state.currentResult.platform)} (${state.currentResult.summary})`
            : 'None';
        const lookC = metricColor(state, 'lookups', nowSec, p);
        const resC = metricColor(state, 'resolved', nowSec, p);
        const tgtC = metricColor(state, 'lastTarget', nowSec, p);
        const bannerLabel = shortBannerName(getActiveBannerName());

        const metricPair = (lA, vA, lB, vB) => {
            if (contentW < 46) return `${p.muted}${lA}${RST} ${vA}  ${p.faint}|${RST}  ${p.muted}${lB}${RST} ${vB}`;
            const half = Math.floor(contentW / 2);
            const left = `${p.muted}${lA.padEnd(10)}${RST} ${vA}`;
            const pad = Math.max(1, half - visLen(left));
            return `${left}${' '.repeat(pad)}${p.muted}${lB.padEnd(10)}${RST} ${vB}`;
        };

        rows.push(metricPair('Modules', `${p.text}${totalMods} Active${RST}`, 'State', stateText));
        rows.push(metricPair('Lookups', `${lookC}${state.lookups}${RST}`, 'Resolved', `${resC}${state.resolved}${RST}`));
        rows.push(metricPair('Color', `${p.text}${theme.colorName}${RST}`, 'Anim', `${p.text}${selected.loading.name}/${selected.idle.name}${RST}`));
        rows.push(metricPair('Target', `${tgtC}${fitText(lastTarget, Math.max(8, Math.floor(contentW / 2) - 13))}${RST}`, 'Banner', `${p.text}${fitText(bannerLabel, Math.max(8, Math.floor(contentW / 2) - 13))}${RST}`));

        if (maxRows >= 9) {
            rows.push('');
            rows.push(`${p.accent}${BOLD}▸ Quick Start${RST}`);
            rows.push(`${p.muted}${fitText('Paste any share link directly below to inspect sharer identity.', contentW)}${RST}`);
            rows.push(`${p.muted}${fitText('Use F1-F8 to jump straight to any tab on the left rail.', contentW)}${RST}`);
            rows.push(`${p.muted}${fitText('Type Color <name> or press F5 to customize the palette live.', contentW)}${RST}`);
        }
        rows = rows.slice(0, maxRows);
    }

    state.totalPages = totalPages;
    return { title, rows, totalPages };
}

// ─── VEIN SPLIT FRAME RENDERER (NO BOTTOM LIVE-ACTIVITY BOX) ─────────────────

export function renderTuiFrame(state, { cols = 92, rows = 32, now = Date.now() / 1000 } = {}) {
    const width = Math.max(52, Math.min(104, cols - 1));
    const height = Math.max(18, rows - 1);
    const theme = getActiveTheme(state.colorKey);
    const p = theme.palette;
    const b = theme.box;
    const contentW = width - 4;

    const out = [panelTop(width, '', p.accent, p.border, false, b)];
    const compactArt = colorizeArtLines(COMPACT_LOGO_PAIRS, theme, now);
    const statusMaxW = Math.max(20, contentW - 32);
    const rightMeta = [
        `${p.muted}Share Link Intelligence${RST}`,
        `${p.text}${Object.keys(DISPLAY_NAMES).length} Modules${RST} ${p.faint}·${RST} ${p.muted}${VERSION}${RST} ${p.faint}·${RST} ${p.accent}${theme.colorName}${RST}`,
        formatHeaderStatus(state, theme, statusMaxW, now),
    ];

    if (width >= 66 && height >= 19) {
        for (let i = 0; i < compactArt.length; i++) {
            out.push(panelRow(splitRow(compactArt[i], rightMeta[i], contentW), width, p.border, 1, b));
        }
    } else {
        out.push(panelRow(splitRow(`${BOLD}${p.accent}OSAINT${RST}`, rightMeta[1], contentW), width, p.border, 1, b));
    }

    // Split Pane: Left F1-F8 Command Rail (23 cols) | Right Main Viewport
    // Bottom below split: commandDivider(1) + promptRow(1) + bottomBorder(1) = 3 rows! (No live-activity box!)
    const useRail = width >= 68;
    const railW = useRail ? 23 : 0;
    const mainW = useRail ? (width - railW - 3) : contentW;
    const bodyBudget = Math.max(5, height - out.length - 4); // splitTop(1) + body + promptDiv(1) + prompt(1) + bottom(1)

    const { title, rows: viewRows } = buildViewContent(state, theme, useRail ? mainW - 2 : contentW, bodyBudget, now);

    if (useRail) {
        const flashing = isResultFlashing(state, now);
        const railTitle = ' COMMANDS ';
        const rawMainTitle = ` ${sanitizeTerminalText(title)} `;
        const mainTitleRendered = (state.view === 'result' && flashing)
            ? `${BOLD}${flashGradientText(rawMainTitle, theme, now)}`
            : `${BOLD}${p.accent}${rawMainTitle}${RST}`;
        const lFill = Math.max(0, railW - 1 - [...railTitle].length);
        const rFill = Math.max(0, mainW - 1 - [...rawMainTitle].length);
        out.push(
            `${p.border}${b.ml}${b.h}${RST}${BOLD}${p.accent}${railTitle}${RST}${p.border}${b.h.repeat(lFill)}${b.tm}${b.h}${RST}${mainTitleRendered}${p.border}${b.h.repeat(rFill)}${b.mr}${RST}`,
        );

        const badgeCounts = {
            list: ` (${Object.keys(DISPLAY_NAMES).length})`,
            history: ` (${state.history.length})`,
            colors: ` (${COLOR_PRESETS.length})`,
            banner: ' (13)',
            anim: ' (52)',
        };

        const railRows = NAV_TABS.map(tab => {
            const active = state.view === tab.key;
            const fullLabel = `${tab.label}${badgeCounts[tab.key] || ''}`;
            if (tab.key === 'result' && flashing) {
                const prefix = active ? '▸ ' : '  ';
                return `${BOLD}${flashGradientText(`${prefix}${tab.fkey} ${fullLabel}`, theme, now)}`;
            }
            return active
                ? `${p.accent}${BOLD}▸ ${tab.fkey} ${fullLabel}${RST}`
                : `  ${p.accent}${tab.fkey}${RST} ${p.muted}${fullLabel}${RST}`;
        });
        railRows.push(`${p.border}${'━'.repeat(railW - 2)}${RST}`);
        railRows.push(`  ${p.accent}Next/Back${RST} ${p.muted}Pages${RST}`);
        railRows.push(`  ${p.accent}JSON${RST}      ${p.muted}Toggle${RST}`);
        railRows.push(`  ${p.accent}Test${RST}      ${p.muted}Verify${RST}`);
        railRows.push(`  ${p.accent}Quit${RST}      ${p.muted}Exit${RST}`);

        const finalCount = Math.min(bodyBudget, Math.max(viewRows.length, Math.min(railRows.length, bodyBudget)));
        for (let i = 0; i < finalCount; i++) {
            const leftCell = padCell(railRows[i] || '', railW - 2);
            const rightCell = padCell(viewRows[i] || '', mainW - 2);
            out.push(`${p.border}${b.v}${RST} ${leftCell} ${p.border}${b.v}${RST} ${rightCell} ${p.border}${b.v}${RST}`);
        }
        // Connect directly into the Command box (no activity box in between!)
        const cmdTitle = ' Command ';
        const cmdLeftFill = Math.max(0, railW - 1 - [...cmdTitle].length);
        out.push(
            `${p.border}${b.ml}${b.h}${RST}${BOLD}${p.accent}${cmdTitle}${RST}${p.border}${b.h.repeat(cmdLeftFill)}${b.bm}${b.h.repeat(mainW)}${b.mr}${RST}`,
        );
    } else {
        out.push(panelDivider(width, title, `${BOLD}${p.accent}`, p.border, b));
        for (const r of viewRows) out.push(panelRow(r || '', width, p.border, 1, b));
        out.push(panelDivider(width, 'Command', `${BOLD}${p.accent}`, p.border, b));
    }

    const prompt = formatPromptContent(state, contentW, p, { prefix: '›', placeholder: 'Paste any share link or command' });
    const cursorRow = out.length + 1;
    out.push(panelRow(prompt.rendered, width, p.border, 1, b));
    out.push(panelBottom(width, p.border, b));

    return {
        lines: out,
        cursorRow,
        cursorCol: 3 + prompt.caretOffset,
    };
}

// ─── STATE & COMMAND DISPATCHER ──────────────────────────────────────────────

function summarizeResult(data) {
    return data.name || data.display_name || data.sender_name || data.username || data.handle || data.user_id || 'Identity Found';
}

export function createTuiState() {
    const selected = getSelectedAnimations();
    return {
        view: 'overview',
        page: 1,
        totalPages: 1,
        colorKey: getActiveColorKey(),
        listFilter: '',
        lookups: 0,
        resolved: 0,
        metricChangedAt: {},
        busy: false,
        busyTarget: '',
        busyDetail: '',
        busyUrl: '',
        resultFlashUntil: 0,
        idleUntil: 0,
        idleMessage: '',
        frameIndex: 0,
        loadingFrames: selected.loading.frames,
        idleFrames: selected.idle.frames,
        currentResult: null,
        lastError: null,
        notice: null,
        history: [],
        editor: new CommandEditor(),
    };
}

// Pressing any tab's F-key switches to that tab; pressing it again rotates pages if multi-page.
export function applyViewEvent(state, viewValue) {
    const target = viewValue === 'cycle_list' ? 'list'
        : (viewValue === 'cycle_help' ? 'help' : viewValue);
    if (state.view === target) {
        const total = Math.max(1, state.totalPages || 1);
        if (total > 1) {
            state.page = (state.page % total) + 1;
        }
        return;
    }
    state.view = target;
    state.page = 1;
}

export function setNotice(state, message, kind = 'info') {
    state.notice = { message, kind };
}

function touchMetric(state, key, nowSec = Date.now() / 1000) {
    state.metricChangedAt[key] = nowSec;
}

export function applyColorSwitch(state, idOrName) {
    const chosen = setActiveColorPreset(idOrName);
    if (!chosen) return null;
    state.colorKey = chosen.key;
    setNotice(state, `Color set to ${chosen.name}`, 'info');
    return chosen;
}

export async function executeTuiCommand(state, rawCommand, { onRender = () => {}, onQuit = () => {}, onColorChange = () => {} } = {}) {
    const input = String(rawCommand || '').trim();
    if (!input) return;

    const parts = input.split(/\s+/);
    const verb = parts[0].toLowerCase();
    const rest = input.slice(parts[0].length).trim();

    if (verb === 'quit' || verb === 'exit' || verb === 'q') {
        onQuit();
        return;
    }

    if (verb === 'overview' || verb === 'home') {
        state.view = 'overview';
        state.page = 1;
        return;
    }

    if (verb === 'result' || verb === 'results') {
        state.view = 'result';
        state.page = 1;
        return;
    }

    if (verb === 'colors' || verb === 'color' || verb === 'colours' || verb === 'colour') {
        if (!rest) {
            state.view = 'colors';
            state.page = 1;
            return;
        }
        const chosen = applyColorSwitch(state, rest);
        if (!chosen) {
            setNotice(state, 'Invalid color (1-9 or Blood, Violet, Ice...)', 'error');
            return;
        }
        onColorChange(getActiveTheme(state.colorKey));
        return;
    }

    if (verb === 'next' || verb === 'n') {
        const total = Math.max(1, state.totalPages || 1);
        if (state.page >= total) {
            setNotice(state, `Last page (${state.page}/${total})`, 'info');
        } else {
            state.page += 1;
        }
        return;
    }

    if (verb === 'back' || verb === 'prev' || verb === 'previous' || verb === 'b') {
        const total = Math.max(1, state.totalPages || 1);
        if (state.page <= 1) {
            setNotice(state, `First page (1/${total})`, 'info');
        } else {
            state.page -= 1;
        }
        return;
    }

    if (verb === 'page') {
        const total = Math.max(1, state.totalPages || 1);
        const num = /^\d+$/.test(rest) ? Number(rest) : -1;
        if (num < 1 || num > total) {
            setNotice(state, `Invalid page (1-${total})`, 'error');
        } else {
            state.page = num;
        }
        return;
    }

    if (verb === 'clear' || verb === 'cls') {
        state.currentResult = null;
        state.lastError = null;
        state.notice = null;
        state.view = 'overview';
        state.page = 1;
        state.idleUntil = 0;
        return;
    }

    if (verb === 'help' || verb === 'commands' || verb === 'cmd' || verb === '?') {
        state.view = 'help';
        state.page = /^\d+$/.test(rest) ? Number(rest) : 1;
        return;
    }

    if (verb === 'guide' || verb === 'howto' || verb === 'how') {
        state.view = 'guide';
        state.page = /^\d+$/.test(rest) ? Number(rest) : 1;
        return;
    }

    if (verb === 'list' || verb === 'platforms') {
        state.view = 'list';
        if (!rest) {
            state.listFilter = '';
            state.page = 1;
        } else if (/^\d+$/.test(rest)) {
            state.page = Number(rest);
        } else {
            state.listFilter = rest;
            state.page = 1;
        }
        return;
    }

    if (verb === 'history' || verb === 'hist') {
        state.view = 'history';
        state.page = /^\d+$/.test(rest) ? Number(rest) : 1;
        return;
    }

    if (verb === 'open') {
        const idx = /^\d+$/.test(rest) ? Number(rest) - 1 : -1;
        const item = state.history[idx];
        if (!item) {
            setNotice(state, 'Use Open <number> from History', 'error');
            return;
        }
        state.currentResult = { ...item, jsonMode: false };
        state.lastError = null;
        state.view = 'result';
        state.page = 1;
        setNotice(state, `Opened ${displayName(item.platform)}`, 'info');
        return;
    }

    if (verb === 'json') {
        if (!state.currentResult) {
            setNotice(state, 'No active result yet', 'error');
            return;
        }
        state.currentResult.jsonMode = !state.currentResult.jsonMode;
        state.view = 'result';
        state.page = 1;
        setNotice(state, `Result view: ${state.currentResult.jsonMode ? 'JSON' : 'Cards'}`, 'info');
        return;
    }

    if (verb === 'banner') {
        const names = getBannerStyleNames();
        if (!rest) {
            state.view = 'banner';
            state.page = 1;
            return;
        }
        const num = /^\d+$/.test(rest) ? Number(rest) : -1;
        if (num < 1 || num > names.length) {
            setNotice(state, `Invalid banner (1-${names.length})`, 'error');
            return;
        }
        setBannerStyle(num);
        setNotice(state, `Banner: ${names[num - 1]}`, 'info');
        return;
    }

    if (verb === 'animations' || verb === 'anim' || verb === 'animation') {
        state.view = 'anim';
        state.page = /^\d+$/.test(rest) ? Number(rest) : 1;
        return;
    }

    if (verb === 'loading') {
        const list = getAnimationList();
        const num = /^\d+$/.test(rest) ? Number(rest) : -1;
        if (num < 1 || num > list.length) {
            setNotice(state, `Invalid loading anim (1-${list.length})`, 'error');
            return;
        }
        setLoadingAnimation(num);
        state.loadingFrames = list[num - 1].frames;
        setNotice(state, `Loading anim: ${list[num - 1].name}`, 'info');
        return;
    }

    if (verb === 'idle') {
        const list = getAnimationList();
        const num = /^\d+$/.test(rest) ? Number(rest) : -1;
        if (num < 1 || num > list.length) {
            setNotice(state, `Invalid idle anim (1-${list.length})`, 'error');
            return;
        }
        setIdleAnimation(num);
        state.idleFrames = list[num - 1].frames;
        state.idleMessage = `Idle: ${list[num - 1].name}`;
        state.idleUntil = Date.now() / 1000 + 2.5;
        setNotice(state, `Idle anim: ${list[num - 1].name}`, 'info');
        return;
    }

    if (verb === 'test') {
        if (state.busy) {
            setNotice(state, 'Operation already running', 'error');
            return;
        }
        state.busy = true;
        state.busyTarget = 'Modules';
        state.busyDetail = 'Verifying 86 modules...';
        onRender();
        try {
            const platforms = listPlatforms();
            let loaded = 0;
            for (const p of platforms) {
                const parser = await loadParser(p.name);
                if (parser) loaded++;
            }
            state.busy = false;
            state.busyTarget = '';
            state.busyDetail = '';
            state.idleMessage = `Self-test OK (${loaded}/${platforms.length})`;
            state.idleUntil = Date.now() / 1000 + 2.5;
            setNotice(state, `Self-test passed: ${loaded}/${platforms.length} modules`, 'info');
        } catch (err) {
            state.busy = false;
            state.busyTarget = '';
            state.busyDetail = '';
            setNotice(state, `Self-test failed: ${err.message}`, 'error');
        }
        return;
    }

    const rawUrl = (verb === 'analyze' || verb === 'check') && rest ? rest : input;
    const submitted = parseSubmittedInput(rawUrl);
    if (submitted.error) {
        if (!/[./:]/.test(rawUrl) && rawUrl.length < 24) {
            setNotice(state, `Unknown command "${sanitizeTerminalText(rawUrl)}"`, 'error');
        } else {
            state.currentResult = null;
            state.lastError = { url: rawUrl, message: submitted.error };
            state.view = 'result';
            state.page = 1;
            setNotice(state, 'Invalid URL', 'error');
        }
        return;
    }

    const url = submitted.url.href;
    const platform = detectPlatform(url);
    if (!platform) {
        const reason = unsupportedUrlReason(url);
        state.currentResult = null;
        state.lastError = { url, message: reason };
        state.view = 'result';
        state.page = 1;
        setNotice(state, 'Unsupported URL (see Result)', 'error');
        return;
    }

    if (state.busy) {
        setNotice(state, 'Wait for current lookup to finish', 'error');
        return;
    }

    const pName = displayName(platform.name);
    state.lookups += 1;
    touchMetric(state, 'lookups');
    state.busy = true;
    state.busyTarget = pName;
    state.busyDetail = `Scanning ${pName}...`;
    state.busyUrl = url;
    state.lastError = null;
    state.view = 'result';
    state.page = 1;
    onRender();

    try {
        const parser = await loadParser(platform.name);
        const result = await parser(url);
        const doneAt = Date.now() / 1000;
        state.busy = false;
        state.busyTarget = '';
        state.busyDetail = '';
        state.busyUrl = '';

        if (result.error) {
            state.currentResult = null;
            state.lastError = { url, message: `${pName}: ${result.error}` };
            state.view = 'result';
            state.page = 1;
            setNotice(state, `${pName}: lookup failed`, 'error');
            return;
        }

        const summary = summarizeResult(result.data);
        const entry = {
            platform: platform.name,
            url,
            data: result.data,
            summary,
            jsonMode: false,
        };
        state.resolved += 1;
        touchMetric(state, 'resolved', doneAt);
        touchMetric(state, 'lastTarget', doneAt);
        state.currentResult = entry;
        state.lastError = null;
        state.history.unshift(entry);
        if (state.history.length > MAX_HISTORY) state.history.pop();
        state.view = 'result';
        state.page = 1;
        state.resultFlashUntil = doneAt + 1.6;
        state.idleMessage = `${pName}: ${summary}`;
        state.idleUntil = doneAt + 2.5;
        setNotice(state, `${pName} resolved: ${summary}`, 'info');
    } catch (err) {
        state.busy = false;
        state.busyTarget = '';
        state.busyDetail = '';
        state.busyUrl = '';
        state.currentResult = null;
        state.lastError = { url, message: `${pName} error: ${err.message}` };
        state.view = 'result';
        state.page = 1;
        setNotice(state, `${pName} error`, 'error');
    }
}

// ─── LIVE INTERACTIVE TERMINAL LOOP ──────────────────────────────────────────

export async function runInteractiveTui() {
    const state = createTuiState();
    let prevLines = [];
    let prevSize = '';
    let animTimer = null;
    let closed = false;

    const stdout = process.stdout;
    const stdin = process.stdin;

    function applyCursorColor(theme) {
        stdout.write(`\x1b]12;${theme.cursorHex}\x07`);
    }

    function draw(forceClear = false) {
        if (closed) return;
        const cols = stdout.columns || 92;
        const rows = stdout.rows || 32;
        const sizeKey = `${cols}x${rows}:${state.colorKey}`;
        const fullRedraw = forceClear || sizeKey !== prevSize;
        const frame = renderTuiFrame(state, { cols, rows, now: Date.now() / 1000 });

        let out = '\x1b[?25l';
        if (fullRedraw) {
            out += '\x1b[2J\x1b[H';
            prevLines = [];
            prevSize = sizeKey;
        }

        const maxLen = Math.max(prevLines.length, frame.lines.length);
        for (let idx = 0; idx < maxLen; idx++) {
            const nextLine = frame.lines[idx] ?? '';
            if (fullRedraw || prevLines[idx] !== nextLine) {
                out += `\x1b[${idx + 1};1H\x1b[2K${nextLine}`;
            }
        }
        prevLines = frame.lines;

        out += `\x1b[${frame.cursorRow};${frame.cursorCol}H\x1b[?25h`;
        stdout.write(out);
    }

    return new Promise((resolve) => {
        async function shutdown() {
            if (closed) return;
            closed = true;
            if (animTimer) { clearInterval(animTimer); animTimer = null; }
            stdin.off('data', onData);
            stdout.off('resize', onResize);
            try { if (stdin.isTTY) stdin.setRawMode(false); } catch {}
            stdin.pause();
            stdout.write('\x1b[?2004l\x1b[0 q\x1b]112\x07\x1b[?25h\x1b[?1049l');
            try { await closeTLS(); } catch {}
            resolve();
        }

        const onResize = () => draw(true);

        const onData = (chunk) => {
            const events = state.editor.feedChunk(chunk);
            for (const ev of events) {
                if (ev.type === 'quit') {
                    shutdown();
                    return;
                }
                if (ev.type === 'view') {
                    applyViewEvent(state, ev.value);
                } else if (ev.type === 'page') {
                    const total = Math.max(1, state.totalPages || 1);
                    state.page = Math.max(1, Math.min(total, (state.page || 1) + ev.delta));
                } else if (ev.type === 'submit' && ev.value) {
                    executeTuiCommand(state, ev.value, {
                        onRender: () => draw(false),
                        onQuit: shutdown,
                        onColorChange: (theme) => applyCursorColor(theme),
                    }).finally(() => draw(false));
                }
            }
            draw(false);
        };

        const initialTheme = getActiveTheme(state.colorKey);
        stdout.write(`\x1b[?1049h\x1b[?25l\x1b[?2004h\x1b[2J\x1b[H\x1b[6 q\x1b]12;${initialTheme.cursorHex}\x07`);
        if (stdin.isTTY) stdin.setRawMode(true);
        stdin.resume();
        stdin.on('data', onData);
        stdout.on('resize', onResize);
        draw(true);

        animTimer = setInterval(() => {
            state.frameIndex++;
            draw(false);
        }, 120);
        animTimer.unref?.();
    });
}
