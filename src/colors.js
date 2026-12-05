// Disciplined dark blood-hacker TrueColor palette, terminal sanitizers, and arterial motion helpers.
// Strictly monochromatic blood-red + bone-white + ash hierarchy (no competing rainbow hues).

const fg = (r, g, b) => `\x1b[38;2;${r};${g};${b}m`;

// Core Bloodline defaults
export const BLOOD   = fg(234, 24, 52);    // #ea1834 - vivid arterial blood
export const ACCENT  = BLOOD;
export const CRIMSON = fg(176, 18, 40);    // #b01228 - deep crimson
export const VEIN    = fg(122, 20, 36);    // #7a1424 - dark dried blood
export const BORDER  = fg(134, 24, 42);    // #86182a - uniform chassis border
export const EMBER   = BLOOD;              // unified blood accent (no competing orange/gold)
export const GOLD    = BLOOD;              // alias kept for module compatibility
export const TEXT    = fg(238, 232, 234);  // #eee8ea - cold bone white (all data values)
export const MUTED   = fg(138, 126, 130);  // #8a7e82 - smoked ash (labels/descriptions)
export const FAINT   = fg(82, 72, 76);     // #52484c - shadow charcoal (dots/timestamps)
export const SUCCESS = TEXT;               // disciplined monochrome (no clashing neon green)
export const ERROR   = fg(255, 48, 76);    // #ff304c - sharp arterial alert

export const BOLD = '\x1b[1m';
export const DIM  = '\x1b[2m';
export const RST  = '\x1b[0m';
export const CLR  = '\x1b[2K';
export const HIDE = '\x1b[?25l';
export const SHOW = '\x1b[?25h';

// Legacy aliases kept for compatibility
export const R  = CRIMSON;
export const G  = TEXT;
export const Y  = BLOOD;
export const B  = BORDER;
export const M  = BLOOD;
export const C  = BLOOD;
export const W  = TEXT;
export const DG = MUTED;
export const BR = ERROR;
export const BG = TEXT;
export const BY = BLOOD;
export const BB = BORDER;
export const BM = BLOOD;
export const BC = BLOOD;
export const BW = TEXT;

export { fg };

// ─── COLOR INTERPOLATION & ARTERIAL MOTION HELPERS ───────────────────────────

export function clamp01(t) {
    return Math.max(0, Math.min(1, t));
}

export function easeOutCubic(t) {
    const x = clamp01(t);
    return 1 - ((1 - x) ** 3);
}

export function lerpRgb(a, b, t) {
    const u = clamp01(t);
    return [
        Math.round(a[0] + (b[0] - a[0]) * u),
        Math.round(a[1] + (b[1] - a[1]) * u),
        Math.round(a[2] + (b[2] - a[2]) * u),
    ];
}

export function sampleRamp(stops, t) {
    if (!stops || !stops.length) return [234, 24, 52];
    if (stops.length === 1) return stops[0];
    const clamped = clamp01(t);
    const scaled = clamped * (stops.length - 1);
    const idx = Math.min(stops.length - 2, Math.floor(scaled));
    const local = scaled - idx;
    return lerpRgb(stops[idx], stops[idx + 1], local);
}

export function gradientText(text, stops = [[234, 24, 52], [176, 18, 40]], phase = 0) {
    const chars = [...String(text)];
    if (!chars.length) return '';
    const denom = Math.max(1, chars.length - 1);
    let out = '';
    for (let i = 0; i < chars.length; i++) {
        const ch = chars[i];
        if (ch === ' ') { out += ' '; continue; }
        const pos = ((i / denom) + phase) % 1;
        const [r, g, b] = sampleRamp(stops, pos < 0 ? pos + 1 : pos);
        out += `${fg(r, g, b)}${ch}`;
    }
    return `${out}${RST}`;
}

export function auroraText(text, phase = 0) {
    return gradientText(text, [[238, 232, 234], [234, 24, 52], [156, 16, 36]], phase);
}

// Continuous looping arterial sheen gliding smoothly across the OSAINT ASCII logo.
// Uses a wide soft cosine pulse with a subtle diagonal row offset so the loop seam is invisible.
export function loopingLogoText(text, nowSec, rowIndex = 0, {
    baseStops = [[234, 24, 52], [156, 16, 36]],
    peakRgb = [255, 178, 188],
    cycleSec = 3.2,
    bandWidth = 0.24,
} = {}) {
    const chars = [...String(text)];
    if (!chars.length) return '';
    const phase = ((nowSec / cycleSec) % 1 + 1) % 1;
    // Travels smoothly from -0.35 to 1.35 so the highlight enters and exits cleanly off the edges
    const center = -0.35 + phase * 1.7 + rowIndex * 0.035;
    const denom = Math.max(1, chars.length - 1);
    let out = '';
    for (let i = 0; i < chars.length; i++) {
        const ch = chars[i];
        if (ch === ' ') { out += ' '; continue; }
        const pos = i / denom;
        const base = sampleRamp(baseStops, pos);
        const dist = Math.abs(pos - center);
        const glow = dist < bandWidth ? 0.5 * (1 + Math.cos((Math.PI * dist) / bandWidth)) : 0;
        const [r, g, b] = lerpRgb(base, peakRgb, glow * 0.85);
        out += `${fg(r, g, b)}${ch}`;
    }
    return `${out}${RST}`;
}

// Travelling crimson shimmer for active scanning labels.
export function shimmerText(text, nowSec, {
    baseRgb = [220, 24, 50],
    peakRgb = [255, 210, 216],
    speed = 1.0,
    width = 0.26,
} = {}) {
    const chars = [...String(text)];
    if (!chars.length) return '';
    const cycle = (nowSec * speed) % 1.8;
    const center = -0.35 + cycle;
    const denom = Math.max(1, chars.length - 1);
    let out = '';
    for (let i = 0; i < chars.length; i++) {
        const ch = chars[i];
        if (ch === ' ') { out += ' '; continue; }
        const pos = i / denom;
        const dist = Math.abs(pos - center);
        const glow = dist < width ? 0.5 * (1 + Math.cos((Math.PI * dist) / width)) : 0;
        const [r, g, b] = lerpRgb(baseRgb, peakRgb, glow);
        out += `${fg(r, g, b)}${ch}`;
    }
    return `${out}${RST}`;
}

// Smooth ease-out crimson flash when a metric updates (0 -> blood peak, 1 -> bone white).
export function pulseMetricColor(progress, peakRgb = [234, 24, 52], restRgb = [238, 232, 234]) {
    const eased = easeOutCubic(clamp01(progress));
    const [r, g, b] = lerpRgb(peakRgb, restRgb, eased);
    return fg(r, g, b);
}

// 3-dot crimson heartbeat pulse (only animates when active; dim blood dots when resting).
export function pulsingDots(nowSec, active, accentRgb = [234, 24, 52], dimRgb = [120, 24, 40]) {
    if (!active) {
        return `${fg(dimRgb[0], dimRgb[1], dimRgb[2])}···${RST}`;
    }
    let out = '';
    for (let idx = 0; idx < 3; idx++) {
        const wave = 0.5 + 0.5 * Math.sin(nowSec * 5.2 - idx * 1.05);
        const [r, g, b] = lerpRgb(dimRgb, accentRgb, wave);
        out += `${fg(r, g, b)}·`;
    }
    return `${out}${RST}`;
}

// Theme 1 active scan animation: arterial EKG heartbeat waveform.
export function ekgWaveform(width, nowSec, accentRgb = [234, 24, 52], dimRgb = [120, 22, 38]) {
    const w = Math.max(8, width);
    const pattern = ['─', '─', '─', '╱', '╲', '╱', '─', '─', '─', '─'];
    const shift = Math.floor(nowSec * 12);
    const dim = fg(dimRgb[0], dimRgb[1], dimRgb[2]);
    let out = '';
    for (let i = 0; i < w; i++) {
        const ch = pattern[(i + shift) % pattern.length];
        if (ch === '╱' || ch === '╲') {
            const bright = lerpRgb(accentRgb, [255, 192, 200], ch === '╱' ? 0.5 : 0.15);
            out += `${fg(bright[0], bright[1], bright[2])}${ch}`;
        } else {
            out += `${dim}${ch}`;
        }
    }
    return `${out}${RST}`;
}

// Theme 2 active scan animation: tactical crosshair radar sweep.
export function radarBar(width, nowSec, accentRgb = [235, 32, 38], dimRgb = [122, 24, 28]) {
    const inner = Math.max(6, width - 2);
    const dim = fg(dimRgb[0], dimRgb[1], dimRgb[2]);
    const hot = fg(accentRgb[0], accentRgb[1], accentRgb[2]);
    const pos = Math.round(((Math.sin(nowSec * 4.4) + 1) / 2) * (inner - 1));
    let bar = '';
    for (let i = 0; i < inner; i++) {
        const d = Math.abs(i - pos);
        if (d === 0) bar += `${fg(255, 220, 220)}╋`;
        else if (d <= 2) bar += `${hot}━`;
        else bar += `${dim}─`;
    }
    return `${dim}[${bar}${dim}]${RST}`;
}

// Theme 4 horizontal rule: uniform crimson border when resting, live arterial sweep when scanning.
export function scanProgressBar(width, nowSec, active, accentRgb = [217, 28, 75], borderRgb = [120, 24, 48]) {
    const w = Math.max(8, width);
    const dim = fg(borderRgb[0], borderRgb[1], borderRgb[2]);
    if (!active) return `${dim}${'─'.repeat(w)}${RST}`;
    const span = Math.max(4, Math.floor(w * 0.25));
    const head = Math.floor((nowSec * 16) % (w + span)) - span;
    let out = '';
    for (let i = 0; i < w; i++) {
        if (i >= head && i < head + span) {
            const ratio = (i - head) / Math.max(1, span - 1);
            const [r, g, b] = lerpRgb(borderRgb, accentRgb, ratio);
            out += `${fg(r, g, b)}${i === head + span - 1 ? '╾' : '━'}`;
        } else {
            out += `${dim}─`;
        }
    }
    return `${out}${RST}`;
}

// Theme 5 active scan animation: cyberdeck crimson hex/pulse telemetry strip.
export function hexTelemetryStrip(width, nowSec, accentRgb = [230, 15, 53], dimRgb = [122, 22, 38]) {
    const glyphs = ['░', '▒', '▓', '█', '▓', '▒', '░', '·'];
    const step = Math.floor(nowSec * 10);
    const hex = `0x${((step * 37 + 0xA4) & 0xff).toString(16).toUpperCase().padStart(2, '0')}`;
    const blocksW = Math.max(4, width - hex.length - 1);
    let bar = '';
    for (let i = 0; i < blocksW; i++) {
        const idx = (i + step) % glyphs.length;
        const g = glyphs[idx];
        const intensity = idx === 3 ? 1 : (idx === 2 || idx === 4 ? 0.65 : 0.2);
        const [r, gr, b] = lerpRgb(dimRgb, accentRgb, intensity);
        bar += `${fg(r, gr, b)}${g}`;
    }
    return `${bar}${RST} ${fg(accentRgb[0], accentRgb[1], accentRgb[2])}${hex}${RST}`;
}

// ─── TERMINAL SANITIZATION & MEASUREMENT ─────────────────────────────────────

const OSC_RE = /\x1b\][^\x07]*(?:\x07|\x1b\\)/g;
const CSI_RE = /\x1b\[[0-?]*[ -/]*[@-~]/g;
const ESC_RE = /\x1b[@-_]/g;
const BIDI_CONTROL_RE = /[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/gi;
const TERMINAL_JSON_ESCAPE_RE = /[\u007f-\u009f\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069]/gi;

export function stripAnsi(s) {
    return String(s).replace(OSC_RE, '').replace(CSI_RE, '').replace(ESC_RE, '');
}

export function escapeJsonForTerminal(s) {
    return String(s).replace(TERMINAL_JSON_ESCAPE_RE, char =>
        `\\u${char.codePointAt(0).toString(16).padStart(4, '0')}`,
    );
}

export function sanitizeTerminalText(s) {
    return stripAnsi(s)
        .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g, '')
        .replace(BIDI_CONTROL_RE, '')
        .replace(/[\r\n\t]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

export function visLen(s) {
    return [...stripAnsi(s)].length;
}
