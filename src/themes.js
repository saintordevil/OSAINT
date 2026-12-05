// Vein Split theme engine with 9 customizable 3-tier color palettes for OSAINT.
// Every color preset follows strict 3-tier discipline:
//   1. One primary accent + one matching uniform heavy-box border shade
//   2. Bone white for all data values & logo 'O'
//   3. Smoked ash / charcoal for labels, descriptions, and metadata

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { fg, RST, loopingLogoText, gradientText } from './colors.js';

const __filename = fileURLToPath(import.meta.url);
const __dir = dirname(__filename);
const CONFIG_PATH = join(__dir, '..', '.osaint-config.json');

function makePalette({ accentRgb, deepRgb, borderRgb, peakRgb, textRgb = [238, 234, 236], mutedRgb = [138, 128, 134], faintRgb = [80, 72, 76] }) {
    const accent = fg(...accentRgb);
    const border = fg(...borderRgb);
    const text   = fg(...textRgb);
    const muted  = fg(...mutedRgb);
    const faint  = fg(...faintRgb);
    return {
        accentRgb,
        deepRgb,
        borderRgb,
        peakRgb,
        textRgb,
        mutedRgb,
        faintRgb,
        accent,
        deep:      fg(...deepRgb),
        border,
        borderHot: border,
        ember:     accent,
        text,
        muted,
        faint,
        success:   text,
        error:     accent,
        logoStops: [accentRgb, deepRgb],
    };
}

export const COLOR_PRESETS = [
    {
        id: 1,
        key: 'blood',
        name: 'Blood',
        desc: 'Arterial crimson with dried-vein borders (Default)',
        cursorHex: '#ea1834',
        palette: makePalette({
            accentRgb: [234, 24, 52],
            deepRgb:   [152, 16, 36],
            borderRgb: [134, 24, 42],
            peakRgb:   [255, 184, 194],
        }),
    },
    {
        id: 2,
        key: 'scarlet',
        name: 'Scarlet',
        desc: 'Hazard red tactical phosphor with steel-blood borders',
        cursorHex: '#eb2328',
        palette: makePalette({
            accentRgb: [235, 35, 40],
            deepRgb:   [148, 18, 22],
            borderRgb: [132, 24, 28],
            peakRgb:   [255, 190, 190],
        }),
    },
    {
        id: 3,
        key: 'ruby',
        name: 'Ruby',
        desc: 'Deep neon ruby-magenta with velvet wine borders',
        cursorHex: '#e01246',
        palette: makePalette({
            accentRgb: [224, 18, 70],
            deepRgb:   [142, 12, 46],
            borderRgb: [126, 20, 48],
            peakRgb:   [255, 182, 202],
        }),
    },
    {
        id: 4,
        key: 'ember',
        name: 'Ember',
        desc: 'Molten crimson-orange with burnt rust borders',
        cursorHex: '#e84a27',
        palette: makePalette({
            accentRgb: [232, 74, 39],
            deepRgb:   [152, 44, 20],
            borderRgb: [130, 42, 24],
            peakRgb:   [255, 196, 174],
        }),
    },
    {
        id: 5,
        key: 'violet',
        name: 'Violet',
        desc: 'Dark cyber amethyst with midnight plum borders',
        cursorHex: '#a855f7',
        palette: makePalette({
            accentRgb: [168, 85, 247],
            deepRgb:   [108, 48, 172],
            borderRgb: [94, 46, 140],
            peakRgb:   [228, 204, 255],
        }),
    },
    {
        id: 6,
        key: 'ice',
        name: 'Ice',
        desc: 'Cryo cyan-blue with cold abyssal slate borders',
        cursorHex: '#38bdf8',
        palette: makePalette({
            accentRgb: [56, 189, 248],
            deepRgb:   [26, 118, 166],
            borderRgb: [34, 105, 138],
            peakRgb:   [198, 238, 255],
        }),
    },
    {
        id: 7,
        key: 'venom',
        name: 'Venom',
        desc: 'Tactical terminal green with dark forest borders',
        cursorHex: '#22c55e',
        palette: makePalette({
            accentRgb: [34, 197, 94],
            deepRgb:   [22, 122, 60],
            borderRgb: [24, 106, 56],
            peakRgb:   [182, 248, 206],
        }),
    },
    {
        id: 8,
        key: 'gold',
        name: 'Gold',
        desc: 'Brushed dark gold with oxidized bronze borders',
        cursorHex: '#eab308',
        palette: makePalette({
            accentRgb: [234, 179, 8],
            deepRgb:   [150, 112, 10],
            borderRgb: [125, 96, 18],
            peakRgb:   [255, 236, 170],
        }),
    },
    {
        id: 9,
        key: 'ghost',
        name: 'Ghost',
        desc: 'Pure monochrome silver-white with graphite steel borders',
        cursorHex: '#d4d0d2',
        palette: makePalette({
            accentRgb: [216, 212, 214],
            deepRgb:   [134, 128, 132],
            borderRgb: [108, 102, 106],
            peakRgb:   [255, 255, 255],
        }),
    },
];

export const VEIN_SPLIT_BOX = {
    tl: '┏', tr: '┓', bl: '┗', br: '┛',
    h: '━', v: '┃', ml: '┣', mr: '┫', tm: '┳', bm: '┻', x: '╋',
};

function loadConfig() {
    try {
        if (existsSync(CONFIG_PATH)) return JSON.parse(readFileSync(CONFIG_PATH, 'utf8'));
    } catch {}
    return { bannerStyle: 2, colorPreset: 'blood' };
}

function saveConfig(cfg) {
    writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2));
}

export function listColorPresets() {
    return COLOR_PRESETS;
}

export function resolveColorInput(raw) {
    const clean = String(raw || '').trim().toLowerCase();
    if (!clean) return null;
    if (/^\d+$/.test(clean)) {
        const num = Number(clean);
        return COLOR_PRESETS.find(c => c.id === num) || null;
    }
    return COLOR_PRESETS.find(c =>
        c.key === clean
        || c.name.toLowerCase() === clean
        || c.name.toLowerCase().startsWith(clean),
    ) || null;
}

export function getActiveColorKey() {
    const cfg = loadConfig();
    const found = resolveColorInput(cfg.colorPreset);
    return found ? found.key : 'blood';
}

export function getActiveColorPreset(overrideKey = null) {
    const key = overrideKey || getActiveColorKey();
    return resolveColorInput(key) || COLOR_PRESETS[0];
}

export function setActiveColorPreset(idOrName) {
    const found = resolveColorInput(idOrName);
    if (!found) return null;
    const cfg = loadConfig();
    cfg.colorPreset = found.key;
    delete cfg.themeId;
    saveConfig(cfg);
    return found;
}

export function getActiveTheme(overrideColorKey = null) {
    const preset = getActiveColorPreset(overrideColorKey);
    return {
        name: 'Vein Split',
        colorKey: preset.key,
        colorName: preset.name,
        cursorHex: preset.cursorHex,
        box: VEIN_SPLIT_BOX,
        palette: preset.palette,
    };
}

export function colorizeArtLines(rawPairs, theme, nowSec = null) {
    const p = theme.palette;
    return rawPairs.map(([lead, leftPart, rightPart], idx) => {
        const rightColored = typeof nowSec === 'number'
            ? loopingLogoText(rightPart, nowSec, idx, {
                baseStops: p.logoStops,
                peakRgb: p.peakRgb,
            })
            : gradientText(rightPart, p.logoStops, 0);
        return `${lead}${p.text}${leftPart}${RST}${rightColored}`;
    });
}
