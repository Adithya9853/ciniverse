// Depth Code Stream — Originkit (preserved WebGL2 engine for CINEVERSE)

import { useEffect, useRef, useState, type CSSProperties } from "react"

type RGBA = [number, number, number, number]

const COLOR_CACHE = new Map<string, RGBA | null>()

function parseColor(input: string | undefined, fallback: RGBA): RGBA {
    if (typeof input !== "string") return fallback
    let hit = COLOR_CACHE.get(input)
    if (hit === undefined) {
        hit = parseColorRaw(input)
        COLOR_CACHE.set(input, hit)
    }
    return hit ?? fallback
}

function parseColorRaw(raw: string): RGBA | null {
    let s = raw.trim()
    const v = /^var\(\s*--[^,]+,\s*(.+)\)$/.exec(s)
    if (v) s = v[1].trim()
    if (s[0] === "#") {
        const h = s.slice(1)
        const x = (a: string) => parseInt(a, 16)
        let r: number, g: number, b: number, a = 255
        if (h.length === 3 || h.length === 4) {
            r = x(h[0] + h[0]); g = x(h[1] + h[1]); b = x(h[2] + h[2])
            if (h.length === 4) a = x(h[3] + h[3])
        } else if (h.length === 6 || h.length === 8) {
            r = x(h.slice(0, 2)); g = x(h.slice(2, 4)); b = x(h.slice(4, 6))
            if (h.length === 8) a = x(h.slice(6, 8))
        } else return null
        const out: RGBA = [r / 255, g / 255, b / 255, a / 255]
        return out.every(Number.isFinite) ? out : null
    }
    const m = /^(rgba?|hsla?)\(([^)]*)\)$/i.exec(s)
    if (!m) return null
    const parts = m[2].split(/[\s,/]+/).filter(Boolean)
    if (parts.length < 3) return null
    const num = (p: string, scale: number) =>
        p.endsWith("%") ? (parseFloat(p) / 100) * scale : parseFloat(p)
    const alpha = parts.length > 3 ? num(parts[3], 1) : 1
    let rgb: [number, number, number]
    if (m[1].toLowerCase().startsWith("rgb")) {
        rgb = [num(parts[0], 255) / 255, num(parts[1], 255) / 255, num(parts[2], 255) / 255]
    } else {
        const hh = (((parseFloat(parts[0]) % 360) + 360) % 360) / 360
        const ss = num(parts[1], 1), ll = num(parts[2], 1)
        const q = ll < 0.5 ? ll * (1 + ss) : ll + ss - ll * ss
        const p = 2 * ll - q
        const f = (t: number) => {
            t = (t + 1) % 1
            if (t < 1 / 6) return p + (q - p) * 6 * t
            if (t < 1 / 2) return q
            if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6
            return p
        }
        rgb = [f(hh + 1 / 3), f(hh), f(hh - 1 / 3)]
    }
    const out: RGBA = [rgb[0], rgb[1], rgb[2], alpha]
    return out.every(Number.isFinite) ? out.map((c) => Math.min(1, Math.max(0, c))) as RGBA : null
}

/** Tuning values: the look's constants, every one measured from or tuned against the still. */
const ADVANCED_DEFAULTS = {
    hover: 50,
    grain: 0,
    vignette: 15,
    rowSize: 19,
    vanishOut: 19,
    vanishY: 5,
    band: 24,
    nearBlur: 45,
    farBlur: 12,
    streak: 100,
    scroll: 313,
    spread: 21,
    nearGain: 100,
    farGain: 235,
    layerFade: 55,
    layerBlur: 8,
    glowSpread: 3,
    brightness: 100,
    typing: 30,
    typeMs: 30,
    flashMs: 200,
    flashGain: 140,
    focusShift: 15,
    vanishShift: 8,
    surge: 5,
    parallax: 14,
    lens: 18,
    magnify: 35,
    hoverSlow: 85,
    wordShare: 22,
    lineAlpha: 8,
    seed: 7,
}

type Bag = Record<string, unknown>
const MOVED_CONTROLS: { into: Record<string, string>; out: Record<string, string> } = { into: {}, out: { hover: "advanced" } }
const GROUP_FALLBACKS: Record<string, Bag> = { advanced: ADVANCED_DEFAULTS }
function withMovedControls<T extends object>(props: T): T {
    const src = props as Bag
    const out: Bag = { ...src }
    for (const [k, g] of Object.entries(MOVED_CONTROLS.into)) out[k] = (src[g] as Bag | undefined)?.[k] ?? GROUP_FALLBACKS[g]?.[k]
    for (const [k, g] of Object.entries(MOVED_CONTROLS.out)) {
        if (out[k] !== undefined) out[g] = { ...((out[g] as Bag | undefined) ?? {}), [k]: out[k] }
    }
    return out as T
}

const TEXT_COLORS_DEFAULTS = {
    plainCode: "#2EC4F0",
    variables: "#3A7BFF",
    comments: "#EEDDF5",
    keywords: "#FF4AB0",
    strings: "#3DEB5A",
    functions: "#E8DC48",
    numbers: "#FF8A2E",
    constants: "#FF2A3A",
}
type TextColors = typeof TEXT_COLORS_DEFAULTS

function textColorsOf(p: Props): TextColors {
    const g = (p.textColors ?? {}) as Bag
    const a = (p.advanced ?? {}) as Bag
    const pick = (k: keyof TextColors, ...legacy: unknown[]): string => {
        for (const v of [g[k], ...legacy]) if (typeof v === "string") return v
        return TEXT_COLORS_DEFAULTS[k]
    }
    return {
        plainCode: pick("plainCode", g.code, p.baseColor),
        variables: pick("variables", g.codeShade, a.blueColor),
        comments: pick("comments", g.pale, a.whiteColor),
        keywords: pick("keywords", g.pink, p.accentColor),
        strings: pick("strings", g.green, a.greenColor),
        functions: pick("functions", g.yellow, a.yellowColor),
        numbers: pick("numbers", g.orange, a.orangeColor),
        constants: pick("constants", g.red, a.redColor),
    }
}

/** Main-panel defaults. */
const DEFAULTS = {
    words: ["meanings", "setups", "aniings", "yomea", "aauldaup", "leannieebcess", "catalogue", "eccanings", "meaninggs", "setup"],
    background: "#020203",
    scale: 293,
    depth: 10,
    focus: 0,
    blur: 7,
    glow: 100,
    zoom: 100,
    hover: 50,
    lines: 10,
    speed: 50,
}

const DEFAULT_PLACEMENT = { x: 0, y: 0, angle: 0, tilt: 0 }

export interface SyntaxSquallProps {
    /** Words that appear readable in the wall; the rest is generated code. */
    words?: string[]
    background?: string
    /** Syntax colours of the code and the words, one per colour class. */
    textColors?: Partial<TextColors>
    baseColor?: string
    accentColor?: string
    /** Text Size: how tall each row of code is (the original's `scale`). */
    scale?: number
    /** Depth: how far behind the front wall the two walls behind it stand. 0 is one wall. */
    depth?: number
    /** Where the wall is sharp, in % of the composition's width from its left. */
    focus?: number
    /** Strength of the depth of field on both sides of the focus. */
    blur?: number
    /** Soft light around the type. */
    glow?: number
    /** Scale: how big the wall draws in its frame. */
    zoom?: number
    placement?: Partial<typeof DEFAULT_PLACEMENT>
    /** Strength of the pointer response: the reading lens, lit and paused line, focus pull, parallax. */
    hover?: number
    /** How hard a press makes the code rush away. 0 turns it off. */
    surge?: number
    /** Lines: how many lines of code fill the frame (spacing, and how full each wall is). */
    lines?: number
    speed?: number
    advanced?: Partial<typeof ADVANCED_DEFAULTS> & Record<string, unknown>
    style?: CSSProperties
    className?: string
    /** Track cursor globally across window so fixed non-blocking backgrounds preserve pointer lens & parallax. */
    globalPointer?: boolean
}
type Props = SyntaxSquallProps

const REF_ASPECT = 1200 / 800
const REF_HALF_W = 0.75
const MAX_DPR = 2
const MAX_PIXELS = 2.0e6
const LADDER = [1, 0.85, 0.72, 0.6]
const TIME_WRAP = 3600
const X_REF = -0.077
const GLYPH_SQUEEZE = 0.56
const FOCUS_W = 5.8 / 0.15
const VP_W = 5.8 / 0.45
const PAR_W = 5.8 / 0.35
const PAR_IDLE = 0.35
const LINES_SPACE_MAX = 1.9
const LINES_SPACE_MIN = 1.05
const SURGE_IN = 0.25
const SURGE_OUT = 0.7
const SURGE_SPEED = 4
const SURGE_FLOOR = 2.5
const DECODE_LEN = 16
const DECODE_LEAD = 3
const DECODE_EVERY = 2.4

const ATLAS_ROWS = 24
const ATLAS_U = 32
const ROW_TABLE = 256
const CELL_TX = 8
const STREAK_K = 8
const HAIR_SEGS = 8
const FONT_FAMILY = "Share Tech"
const FONT_STACK = `"Share Tech", "Roboto Condensed", "Arial Narrow", sans-serif`
const FONT_HREF = "https://fonts.googleapis.com/css2?family=Share+Tech&display=block"
const GLYPHS = "aeinoulgpsdtcmnbvwyhrkq"
const BAR_GLYPHS = "lI1ijtfdbhkl|"
const WORD_WEIGHTS = [5, 12, 34, 16, 9, 7, 5, 12]
const CODE_WEIGHTS = [46, 34, 7, 3, 3, 2, 1, 4]

const FRAG = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DArray;
uniform vec2 uRes;
uniform vec2 uCenter;
uniform float uSpx;
uniform vec4 uPlace;
uniform float uPxCss;
uniform float uGrainPx;
uniform sampler2DArray uCov;
uniform sampler2DArray uStrip;
uniform sampler2DArray uCovS;
uniform highp sampler2D uRows;
uniform highp sampler2D uHair;
uniform float uSr;
uniform float uRowH;
uniform float uRowTx;
uniform float uBand;
uniform float uNearK;
uniform float uFarK;
uniform float uStreak;
uniform float uNearGain;
uniform float uFarGain;
uniform float uGlow;
uniform float uGlowSpread;
uniform float uBright;
uniform float uTypeS;
uniform float uFlashS;
uniform float uFlashGain;
uniform float uLine;
uniform vec3 uLineC;
uniform vec3 uBg;
uniform float uGrain;
uniform float uVignette;
uniform float uTime;
uniform vec2 uMouse;
uniform float uHover;
uniform float uFocusX;
uniform vec2 uVp;
uniform float uSurge;
uniform sampler2D uHalf;
uniform sampler2D uBack;
uniform vec2 uHalfUv;
uniform vec2 uBackUv;
uniform vec2 uLayerK;
uniform vec2 uLayerDim;
uniform float uLayers;
uniform float uLayerSoft;
uniform vec2 uPar;
uniform float uSpace;
uniform float uBackShare;
uniform float uLensR;
uniform float uMag;
out vec4 outColor;

const float ATLAS_U = ${ATLAS_U.toFixed(1)};
const float ROW_TABLE = ${ROW_TABLE.toFixed(1)};
const float CELLS = 96.0;
const float CELL = ATLAS_U / CELLS;
const float HAIR_SEGS = ${HAIR_SEGS.toFixed(1)};
const int TAPS = 8;
const int BACK_TAPS = 5;
const float KNOCK = 1.6;
const float RIM = 0.7;
const float SLAT = 0.62;
const float LAYER_BOOST = 0.1;
const float LAYER_FAR_FADE = 0.75;
const float HALF_FROM = 1.5;
const float BLUR_MIN = 1.0;
const float NEAR_LIMIT = -0.9;
const float DOF_MAX = 0.62;
const float PERSP = 2.2;
const float GOLDEN = 2.39996323;
const float SURGE_BASE = 0.015;
const float SURGE_SLOPE = 0.22;
const float HEAT_LO = 0.04;
const float HEAT_SPAN = 2.75;
const float LENS_DIM = 0.3;
const float LIT_GAIN = 1.6;
const float HL_BAR = 0.08;

uint hu(uint x) {
    x ^= x >> 16u; x *= 0x7feb352du;
    x ^= x >> 15u; x *= 0x846ca68bu;
    x ^= x >> 16u;
    return x;
}

vec2 worldOf(vec2 frag, out bool ok) {
    vec2 p = vec2(frag.x - uCenter.x, uCenter.y - frag.y);
    float D = PERSP * uSpx;
    float den = D * uPlace.z + p.y * uPlace.w;
    ok = den > 1e-3 * D;
    float v = p.y * D / max(den, 1e-3 * D);
    float u = p.x * (D - v * uPlace.w) / D;
    vec2 q = vec2(u * uPlace.x + v * uPlace.y, -u * uPlace.y + v * uPlace.x);
    return q / uSpx;
}

int rowIndex(float row) {
    return int(row - ROW_TABLE * floor(row / ROW_TABLE));
}
vec4 rowData(float row) {
    return texelFetch(uRows, ivec2(rowIndex(row) * 2, 0), 0);
}

float lineOf(float v, out float f) {
    float row = floor(v / uSpace);
    f = v - row * uSpace - 0.5 * (uSpace - 1.0);
    return row;
}

float lensShape(vec2 w) {
    if (uLensR <= 0.0) return 0.0;
    vec2 d = w - uMouse;
    d.x *= 0.6;
    return 1.0 - smoothstep(0.35 * uLensR, uLensR, length(d));
}

vec2 magnify(vec2 w) {
    float m = clamp(uHover, 0.0, 1.0) * uMag;
    if (m <= 0.0) return w;
    return uMouse + (w - uMouse) * (1.0 - m * lensShape(w));
}

struct Wall { vec2 t; float ju; float jv; float jx; float dn; float df; float b; float L; };

Wall wallAt(vec2 w, float s, float k) {
    Wall o;
    float sr = uSr;
    float rh = uRowH;
    float is = 1.0 / s;
    o.t = k * vec2(sr * sr / rh * (is - 1.0 / sr), (w.y - uVp.y) * sr * is / rh);
    o.ju = k * sr * sr / rh * is * is;
    o.jv = k * sr * is / rh;
    o.jx = o.t.y * is;
    float d = max(uVp.x - s / k, NEAR_LIMIT) - uFocusX;
    float hb = 0.5 * uBand;
    o.dn = min(max(0.0, -d - hb), DOF_MAX);
    o.df = min(max(0.0, d - hb), DOF_MAX);
    o.b = uNearK * o.dn + uFarK * o.df;
    o.L = uStreak * o.df + uSurge * (SURGE_BASE + SURGE_SLOPE * abs(d));
    float lens = clamp(uHover, 0.0, 1.0) * lensShape(w);
    o.b *= 1.0 - lens;
    o.L *= 1.0 - lens;
    return o;
}

float wallGain(Wall o) {
    return uBright * (1.0 + uNearGain * smoothstep(0.0, 0.45, o.dn) + uFarGain * smoothstep(0.0, 0.5, o.df));
}

#if defined(BLUR_PASS) || defined(BACK_PASS)

vec4 blurWall(Wall o, float pxw, float rowOff, float slot, int n) {
    float bpx = (o.b + 0.35 * o.L) / pxw;
    float fvMax = max(0.25, 0.8 * o.jv * o.b);
    float pu = o.ju * pxw;
    float pv = o.jv * pxw;
    float Lu = o.L * o.ju;
    float bu = 2.0 * o.b * o.ju;
    float bv = 2.0 * o.b * o.jv;
    float fn = float(n);
    float fu;
    float fv;
    bool streak = Lu > 2.0 * max(bu, bv);
    if (streak) {
        fv = clamp(max(max(bv * 0.35, pv), Lu / (8.0 * fn)), 1.0 / uRowTx, fvMax);
        fu = 8.0 * fv;
    } else {
        float sp = inversesqrt(fn);
        fv = min(max(bv * sp * 1.5, pv), fvMax);
        fu = max(max(bu * sp, pu), fv);
    }
    float lod = log2(max(fv * uRowTx, 1e-3));
    float lodS = max(log2(max(fu * uRowTx, 1e-3)) - 3.0, 0.0);
    float blurAmt = smoothstep(0.6, 6.0, bpx);
    vec4 acc = vec4(0.0);
    for (int i = 0; i < TAPS; i++) {
        if (i >= n) break;
        float fi = float(i);
        float r = sqrt((fi + 0.5) / fn);
        float a = fi * GOLDEN;
        float ox = o.b * r * cos(a) + o.L * ((fi + 0.5) / fn - 0.5);
        float oy = o.b * r * sin(a);
        vec2 tt = o.t + vec2(o.ju * ox, o.jx * ox + o.jv * oy);
        float f;
        vec4 rdt = rowData(lineOf(tt.y, f) + rowOff);
        float ut = (tt.x - rdt.x) / ATLAS_U;
        vec3 uvw = vec3(ut, 1.0 - clamp(f, 0.0, 1.0), rdt.y);
        bool mine = slot < 0.5 ? rdt.z < 0.5 : rdt.w < uBackShare;
        float on = mine && f > 0.0 && f < 1.0 ? 1.0 : 0.0;
        float c = on * (streak ? textureLod(uCovS, uvw, lod).r : textureLod(uCov, uvw, lod).r);
        vec4 k = textureLod(uStrip, vec3(ut, 0.5, rdt.y), lodS);
        acc += vec4(k.rgb * (c * mix(1.0, HEAT_LO + k.a * HEAT_SPAN, blurAmt)), c);
    }
    return acc / fn;
}

#endif

#ifdef BLUR_PASS
void main() {
    vec2 frag = floor(gl_FragCoord.xy) * 2.0 + 1.0;
    bool ok;
    vec2 w = worldOf(frag, ok);
    w.y = -w.y;
    w = magnify(w);
    float pxw = max(max(length(dFdx(w)), length(dFdy(w))) * 0.5, 1e-6);
    vec4 front = vec4(0.0);
    float s = uVp.x - w.x;
    if (ok && s > 1e-4) {
        Wall o = wallAt(w, s, 1.0);
        if ((o.b + 0.35 * o.L) / pxw > BLUR_MIN) front = blurWall(o, pxw, 0.0, 0.0, TAPS);
    }
    outColor = vec4(sqrt(clamp(front.rgb * 0.25, 0.0, 1.0)), clamp(front.a, 0.0, 1.0));
}
#endif

#ifdef BACK_PASS
void main() {
    vec2 frag = floor(gl_FragCoord.xy) * 4.0 + 2.0;
    bool ok;
    vec2 w = worldOf(frag, ok);
    w.y = -w.y;
    w = magnify(w);
    float pxw = max(max(length(dFdx(w)), length(dFdy(w))) * 0.25, 1e-6);
    vec3 back = vec3(0.0);
    if (ok) {
        for (int L = 2; L >= 1; L--) {
            if (float(L) > uLayers) continue;
            float k = L == 1 ? uLayerK.x : uLayerK.y;
            float behind = 1.0 - 1.0 / k;
            vec2 wl = w + uPar * behind;
            float sl = uVp.x - wl.x;
            if (sl <= 1e-4) continue;
            Wall o = wallAt(wl, sl, k);
            o.b = max(o.b, max(uLayerSoft * behind, 3.0 * pxw));
            vec4 c = blurWall(o, pxw, float(L) * 83.0, float(L), BACK_TAPS);
            float dim = L == 1 ? uLayerDim.x : uLayerDim.y;
            float gain = uBright * (1.0 + LAYER_BOOST * (uNearGain * smoothstep(0.0, 0.45, o.dn) + uFarGain * smoothstep(0.0, 0.5, o.df)));
            dim *= 1.0 - LAYER_FAR_FADE * smoothstep(0.0, 0.5, o.df);
            back = c.rgb * (gain * dim) + back * (1.0 - min(c.a * KNOCK, 1.0));
        }
    }
    outColor = vec4(sqrt(clamp(back * 0.25, 0.0, 1.0)), 1.0);
}
#endif

#if !defined(BLUR_PASS) && !defined(BACK_PASS)
void main() {
    bool ok;
    vec2 w = worldOf(gl_FragCoord.xy, ok);
    w.y = -w.y;
    w = magnify(w);
    vec2 wx = dFdx(w);
    vec2 wy = dFdy(w);
    float pxw = max(max(length(wx), length(wy)), 1e-6);
    vec2 huv = gl_FragCoord.xy * uHalfUv;
    vec3 col = uBg;
    float s = uVp.x - w.x;

    if (ok) {
        float block = 0.0;
        float spot = 1.0 - LENS_DIM * clamp(uHover, 0.0, 1.0) * (1.0 - lensShape(w));
        if (s > 1e-4) {
            Wall o = wallAt(w, s, 1.0);
            vec2 t = o.t;
            float bpx = (o.b + 0.35 * o.L) / pxw;
            float fl;
            float row = lineOf(t.y, fl);
            vec4 rd = rowData(row);
            float uc = (t.x - rd.x) / ATLAS_U;
            float onRow = rd.z < 0.5 && fl > 0.0 && fl < 1.0 ? 1.0 : 0.0;

            float wHalf = smoothstep(HALF_FROM, HALF_FROM + 1.5, bpx);
            vec3 acc = vec3(0.0);
            vec3 glowC = vec3(0.0);
            if (wHalf < 1.0) {
                vec4 strip0 = textureLod(uStrip, vec3(uc, 0.5, rd.y), 0.0);
                vec2 gx = vec2(o.ju * wx.x, o.jx * wx.x + o.jv * wx.y);
                vec2 gy = vec2(o.ju * wy.x, o.jx * wy.x + o.jv * wy.y);
                float k = 1.0 + bpx;
                vec3 uvw = vec3(uc, 1.0 - clamp(fl, 0.0, 1.0), rd.y);
                float c = onRow * textureGrad(uCov, uvw, vec2(gx.x / ATLAS_U, -gx.y) * k, vec2(gy.x / ATLAS_U, -gy.y) * k).r;

                float typeMul = 1.0;
                vec4 ty = texelFetch(uRows, ivec2(rowIndex(row) * 2 + 1, 0), 0);
                if (ty.x >= 0.0) {
                    float cell = floor(fract(uc) * CELLS);
                    float kc = mod(cell - ty.x, CELLS);
                    if (kc < ty.y) {
                        float dt = ty.z - kc * uTypeS;
                        typeMul = dt < 0.0 ? 0.0 : 1.0 + (uFlashGain - 1.0) * exp(-dt / max(uFlashS, 1e-3));
                    }
                }
                typeMul = mix(1.0, typeMul, 1.0 - smoothstep(0.6, 2.0, bpx));
                acc = strip0.rgb * (c * (1.0 - wHalf) * typeMul);
                block = c * (1.0 - wHalf);

                float glowW = 1.0 - smoothstep(0.6, 3.0, bpx);
                if (glowW > 0.0) {
                    float lodG = log2(max(min(length(gx), length(gy)) * uRowTx, 1e-3)) + uGlowSpread;
                    float gc = onRow * textureLod(uCov, uvw, lodG).r * glowW;
                    glowC = textureLod(uStrip, vec3(uc, 0.5, rd.y), max(lodG - 3.0, 0.0)).rgb * gc;
                    block = max(block, gc * RIM);
                }
            }
            if (wHalf > 0.0) {
                vec4 hv = texture(uHalf, huv);
                acc += hv.rgb * hv.rgb * 4.0 * wHalf;
                block += hv.a * wHalf;
            }

            float edge = 0.12 + o.b * o.jv;
            float band = rd.z < 0.5 ? smoothstep(-0.12 - edge, -0.12 + edge, fl) * (1.0 - smoothstep(1.12 - edge, 1.12 + edge, fl)) : 0.0;
            block = max(block, band * SLAT);

            vec2 mq = uMouse - uVp;
            float lit = 0.0;
            float bar = 0.0;
            if (uHover > 0.0 && mq.x < -1e-4) {
                float mrow = floor(mq.y * uSr / (-mq.x * uRowH) / uSpace);
                float dm = (w.x - uMouse.x) / 0.6;
                float onLine = step(abs(row - mrow), 0.5);
                lit = min(uHover, 1.5) * onLine * exp(-dm * dm);
                bar = clamp(uHover, 0.0, 1.0) * onLine * exp(-dm * dm * 0.25) *
                    smoothstep(-0.3, 0.0, fl) * (1.0 - smoothstep(1.0, 1.3, fl));
            }
            col += uLineC * (HL_BAR * bar);
            col += (acc + glowC * uGlow) * (wallGain(o) * spot * (1.0 + LIT_GAIN * lit));

            float rowPx = uSpace / max(o.jv * pxw, 1e-6);
            float fv = fract(t.y / uSpace);
            float dl = min(fv, 1.0 - fv) * rowPx / uPxCss;
            float line = smoothstep(3.0, 9.0, rowPx / uPxCss) * (1.0 - smoothstep(0.25, 0.9, dl));
            if (line > 0.0) {
                float hair = texelFetch(uHair, ivec2(int(fract(uc) * HAIR_SEGS), int(rd.y)), 0).r;
                col += uLineC * (uLine * hair * line);
            }
        }
        if (uLayers > 0.0) {
            vec3 hb = texture(uBack, gl_FragCoord.xy * uBackUv).rgb;
            col += hb * hb * 4.0 * spot * (1.0 - clamp(block * KNOCK, 0.0, 1.0));
        }
    }

    vec2 fuv = gl_FragCoord.xy / max(uRes, vec2(1.0));
    float vd = length((fuv - 0.5) * 2.0) / 1.4142;
    col *= 1.0 - uVignette * smoothstep(0.35, 1.0, vd);
    if (uGrain > 0.0) {
        vec2 gp = floor(gl_FragCoord.xy / uGrainPx);
        uint gh = hu(uint(int(gp.x)) * 0x8da6b343u ^ uint(int(gp.y)) * 0xd8163841u ^ uint(int(uTime * 24.0)) * 0xcb1ab31fu);
        col += (float(gh) * (1.0 / 4294967295.0) - 0.5) * uGrain * 0.12;
    }
    float mc = max(max(col.r, col.g), col.b);
    if (mc > 1.0) col = mix(col / mc, min(col, vec3(1.0)), clamp((mc - 1.0) * 0.25, 0.0, 0.5));
    outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
#endif
`

const VERT = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`

const PROP_UNIFORMS = [
    "uRes", "uCenter", "uSpx", "uPlace", "uPxCss", "uGrainPx", "uCov", "uStrip", "uRows", "uHalf", "uCovS",
    "uHalfUv", "uSr", "uRowH", "uRowTx", "uBand", "uNearK", "uFarK", "uStreak", "uNearGain",
    "uFarGain", "uGlow", "uGlowSpread", "uBright", "uTypeS", "uFlashS", "uFlashGain", "uLine",
    "uLineC", "uBg", "uGrain", "uVignette", "uHair", "uBack", "uLayerK", "uLayerDim", "uLayers",
    "uLayerSoft", "uBackUv", "uSpace", "uBackShare", "uLensR", "uMag",
] as const
const FRAME_UNIFORMS = ["uTime", "uMouse", "uHover", "uFocusX", "uVp", "uSurge", "uPar"] as const
type UniformName = (typeof PROP_UNIFORMS)[number] | (typeof FRAME_UNIFORMS)[number]

interface TimerExt {
    TIME_ELAPSED_EXT: number
    GPU_DISJOINT_EXT: number
}

interface Pass {
    prog: WebGLProgram
    u: Record<UniformName, WebGLUniformLocation | null>
    last: Float64Array
}

interface GLState {
    gl: WebGL2RenderingContext
    vbo: WebGLBuffer | null
    blur: Pass
    back: Pass
    main: Pass
    timer: TimerExt | null
    pending: WebGLQuery[]
    cov: WebGLTexture | null
    covS: WebGLTexture | null
    strip: WebGLTexture | null
    rows: WebGLTexture | null
    hair: WebGLTexture | null
    half: WebGLTexture | null
    backTex: WebGLTexture | null
    fbo: WebGLFramebuffer | null
    fboB: WebGLFramebuffer | null
    backW: number
    backH: number
    halfW: number
    halfH: number
    rowTx: number
    covKey: string
    stripKey: string
    tableKey: string
}

function buildGL(gl: WebGL2RenderingContext): GLState | null {
    const sh = (type: number, src: string) => {
        const s = gl.createShader(type)
        if (!s) return null
        gl.shaderSource(s, src)
        gl.compileShader(s)
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
            if (!gl.isContextLost()) console.error("SyntaxSquall shader:", gl.getShaderInfoLog(s))
            gl.deleteShader(s)
            return null
        }
        return s
    }
    const vs = sh(gl.VERTEX_SHADER, VERT)
    if (!vs) return null
    const link = (defines: string): Pass | null => {
        const fs = sh(gl.FRAGMENT_SHADER, FRAG.replace("\n", "\n" + defines))
        const prog = gl.createProgram()
        if (!fs || !prog) {
            if (fs) gl.deleteShader(fs)
            if (prog) gl.deleteProgram(prog)
            return null
        }
        gl.attachShader(prog, vs)
        gl.attachShader(prog, fs)
        gl.bindAttribLocation(prog, 0, "aPos")
        gl.linkProgram(prog)
        gl.deleteShader(fs)
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
            if (!gl.isContextLost()) console.error("SyntaxSquall link:", gl.getProgramInfoLog(prog))
            gl.deleteProgram(prog)
            return null
        }
        const u = {} as Record<UniformName, WebGLUniformLocation | null>
        for (const n of PROP_UNIFORMS) u[n] = gl.getUniformLocation(prog, n)
        for (const n of FRAME_UNIFORMS) u[n] = gl.getUniformLocation(prog, n)
        gl.useProgram(prog)
        gl.uniform1i(u.uCov, 0)
        gl.uniform1i(u.uStrip, 1)
        gl.uniform1i(u.uRows, 2)
        gl.uniform1i(u.uHalf, 3)
        gl.uniform1i(u.uCovS, 4)
        gl.uniform1i(u.uHair, 5)
        gl.uniform1i(u.uBack, 6)
        return { prog, u, last: new Float64Array(10).fill(NaN) }
    }
    const blur = link("#define BLUR_PASS\n")
    const backP = link("#define BACK_PASS\n")
    const main = link("")
    gl.deleteShader(vs)
    if (!blur || !backP || !main) {
        if (blur) gl.deleteProgram(blur.prog)
        if (backP) gl.deleteProgram(backP.prog)
        if (main) gl.deleteProgram(main.prog)
        return null
    }
    const vbo = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    const maxTex = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 2048
    const rowTx = maxTex >= ATLAS_U * 128 ? 128 : 64
    const rows = gl.createTexture()
    gl.activeTexture(gl.TEXTURE2)
    gl.bindTexture(gl.TEXTURE_2D, rows)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, ROW_TABLE * 2, 1, 0, gl.RGBA, gl.FLOAT, null)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    const hair = gl.createTexture()
    gl.activeTexture(gl.TEXTURE5)
    gl.bindTexture(gl.TEXTURE_2D, hair)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    const half = gl.createTexture()
    gl.activeTexture(gl.TEXTURE3)
    gl.bindTexture(gl.TEXTURE_2D, half)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    const backTex = gl.createTexture()
    gl.activeTexture(gl.TEXTURE6)
    gl.bindTexture(gl.TEXTURE_2D, backTex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return {
        gl,
        vbo,
        blur,
        back: backP,
        main,
        timer: gl.getExtension("EXT_disjoint_timer_query_webgl2") as TimerExt | null,
        pending: [],
        cov: null,
        covS: null,
        strip: null,
        rows,
        hair,
        half,
        backTex,
        fbo: gl.createFramebuffer(),
        fboB: gl.createFramebuffer(),
        halfW: 0,
        halfH: 0,
        backW: 0,
        backH: 0,
        rowTx,
        covKey: "",
        stripKey: "",
        tableKey: "",
    }
}

function disposeGL(g: GLState | null) {
    if (!g) return
    const gl = g.gl
    if (gl.isContextLost()) {
        g.pending.length = 0
        return
    }
    for (const q of g.pending) gl.deleteQuery(q)
    g.pending.length = 0
    if (g.cov) gl.deleteTexture(g.cov)
    if (g.covS) gl.deleteTexture(g.covS)
    if (g.strip) gl.deleteTexture(g.strip)
    if (g.rows) gl.deleteTexture(g.rows)
    if (g.hair) gl.deleteTexture(g.hair)
    if (g.half) gl.deleteTexture(g.half)
    if (g.backTex) gl.deleteTexture(g.backTex)
    if (g.fbo) gl.deleteFramebuffer(g.fbo)
    if (g.fboB) gl.deleteFramebuffer(g.fboB)
    if (g.vbo) gl.deleteBuffer(g.vbo)
    gl.deleteProgram(g.blur.prog)
    gl.deleteProgram(g.back.prog)
    gl.deleteProgram(g.main.prog)
}

function sizeHalf(g: GLState, bw: number, bh: number) {
    const hw = Math.max(1, Math.ceil(bw / 2))
    const hh = Math.max(1, Math.ceil(bh / 2))
    if (hw === g.halfW && hh === g.halfH) return
    const qw = Math.max(1, Math.ceil(bw / 4))
    const qh = Math.max(1, Math.ceil(bh / 4))
    const gl = g.gl
    gl.activeTexture(gl.TEXTURE3)
    gl.bindTexture(gl.TEXTURE_2D, g.half)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, hw, hh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    gl.activeTexture(gl.TEXTURE6)
    gl.bindTexture(gl.TEXTURE_2D, g.backTex)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, qw, qh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, g.fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, g.half, 0)
    gl.bindFramebuffer(gl.FRAMEBUFFER, g.fboB)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, g.backTex, 0)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    g.halfW = hw
    g.halfH = hh
    g.backW = qw
    g.backH = qh
}

function rng(seed: number): () => number {
    let a = (seed * 2654435761 + 1013904223) >>> 0
    return () => {
        a = (a + 0x6d2b79f5) >>> 0
        let t = a
        t = Math.imul(t ^ (t >>> 15), t | 1)
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
}

function pickClass(r: number, weights: number[]): number {
    let total = 0
    for (const w of weights) total += w
    let x = r * total
    for (let i = 0; i < weights.length; i++) {
        x -= weights[i]
        if (x <= 0) return i
    }
    return 0
}

interface Run {
    x0: number
    x1: number
    cls: number
    lum: number
    heat: number
}

interface Atlas {
    cov: Uint8Array
    covS: Uint8Array
    runs: Run[][]
}

function drawAtlas(rowTx: number, words: string[], seed: number, wordShare: number, family: string): Atlas | null {
    if (typeof document === "undefined") return null
    const R = rowTx
    const W = ATLAS_U * R
    const c = document.createElement("canvas")
    c.width = W
    c.height = ATLAS_ROWS * R
    const ctx = c.getContext("2d", { willReadFrequently: true })
    if (!ctx) return null
    const rnd = rng(seed)
    ctx.fillStyle = "#000"
    ctx.fillRect(0, 0, c.width, c.height)
    ctx.fillStyle = "#fff"
    ctx.textBaseline = "alphabetic"
    ctx.textAlign = "left"
    const list = words.map((w) => String(w ?? "").trim()).filter(Boolean)
    const garble = (min: number, max: number, set: string) => {
        let s = ""
        const len = min + Math.floor(rnd() * (max - min + 1))
        for (let i = 0; i < len; i++) s += set[Math.floor(rnd() * set.length)]
        return s
    }
    const font = (px: number) => `400 ${px.toFixed(1)}px ${family}`
    const runs: Run[][] = []
    for (let r = 0; r < ATLAS_ROWS; r++) {
        const top = r * R
        const rowRuns: Run[] = []
        const mood = rnd()
        const sparse = 0.7 + rnd() * 0.9
        const x0 = rnd() * R
        let x = x0
        ctx.save()
        ctx.beginPath()
        ctx.rect(0, top, W, R)
        ctx.clip()
        const paint = (text: string, px: number, bx: number, by: number, sx = 1, sy = 1, alpha = 1) => {
            ctx.globalAlpha = alpha
            ctx.font = font(px)
            const tw = ctx.measureText(text).width * sx
            if (bx + tw > W + x0 - R * 0.3) {
                ctx.globalAlpha = 1
                return -1
            }
            for (const ox of [0, -W]) {
                if (ox && bx + tw < W) continue
                if (sx === 1 && sy === 1) ctx.fillText(text, bx + ox, by)
                else {
                    ctx.save()
                    ctx.translate(bx + ox, by)
                    ctx.scale(sx, sy)
                    ctx.fillText(text, 0, 0)
                    ctx.restore()
                }
            }
            ctx.globalAlpha = 1
            return tw
        }
        let done = false
        for (let guard = 0; guard < 120 && !done; guard++) {
            const wordSeg = rnd() < wordShare * (1.3 - mood)
            const cls = pickClass(rnd(), wordSeg ? WORD_WEIGHTS : CODE_WEIGHTS)
            const count = wordSeg ? 1 + Math.floor(rnd() * 3) : 1 + Math.floor(rnd() * 4)
            for (let i = 0; i < count; i++) {
                let w = 0
                let lum = 1
                let rc = cls
                if (wordSeg) {
                    const px = R * (0.74 + rnd() * 0.08)
                    const text = list.length && rnd() < 0.85 ? list[Math.floor(rnd() * list.length)] : garble(4, 9, GLYPHS)
                    w = paint(text, px, x, top + R * 0.74)
                    lum = 0.88 + rnd() * 0.12
                } else {
                    if (rnd() < 0.2) rc = cls === 0 ? 1 : cls === 1 ? 0 : cls
                    const k = rnd()
                    if (k < 0.45 * (0.6 + mood)) {
                        const px = R * (0.44 + rnd() * 0.08)
                        w = paint(garble(8, 20, GLYPHS + "0123456789"), px, x, top + R * 0.72)
                        lum = 0.55 + rnd() * 0.2
                    } else if (k < 0.75) {
                        const px = R * (0.52 + rnd() * 0.14)
                        const n = 1 + Math.floor(rnd() * 3)
                        const parts: string[] = []
                        for (let j = 0; j < n; j++) parts.push(garble(3, 8, GLYPHS))
                        w = paint(parts.join(" "), px, x, top + R * 0.72)
                        lum = 0.6 + rnd() * 0.25
                    } else {
                        const px = R * (0.4 + rnd() * 0.08)
                        w = paint(garble(6, 16, BAR_GLYPHS), px, x, top + R * 0.8, 0.6, 1.55)
                        lum = 0.55 + rnd() * 0.25
                    }
                }
                if (w < 0) {
                    done = true
                    break
                }
                rowRuns.push({ x0: x, x1: x + w, cls: rc, lum, heat: wordSeg ? 0.85 + rnd() * 0.15 : 0.04 + rnd() * 0.1 })
                x += w + R * (wordSeg ? 0.28 + rnd() * 0.4 : 0.2 + rnd() * 0.6)
                if (x > W + x0 - R * 0.35) {
                    done = true
                    break
                }
            }
            x += R * (rnd() < 0.16 ? 2.5 + rnd() * 4 : (0.5 + rnd() * 1.5) * sparse)
            if (x > W + x0 - R * 0.35) done = true
        }
        ctx.restore()
        runs.push(rowRuns)
    }
    const img = ctx.getImageData(0, 0, c.width, c.height).data
    const cov = new Uint8Array(c.width * c.height)
    for (let i = 0, j = 0; i < cov.length; i++, j += 4) cov[i] = img[j]
    const sw = W / STREAK_K
    const covS = new Uint8Array(sw * c.height)
    for (let y = 0; y < c.height; y++) {
        const row = y * W
        for (let x = 0; x < sw; x++) {
            let sum = 0
            for (let k = 0, o = row + x * STREAK_K; k < STREAK_K; k++) sum += cov[o + k]
            covS[y * sw + x] = Math.round(sum / STREAK_K)
        }
    }
    c.width = 1
    c.height = 1
    return { cov, covS, runs }
}

function buildStrip(runs: Run[][], rowTx: number, palette: number[][]): Uint8Array {
    const W = ATLAS_U * rowTx
    const cells = W / CELL_TX
    const out = new Uint8Array(cells * ATLAS_ROWS * 4)
    const owner = new Int32Array(cells)
    for (let r = 0; r < ATLAS_ROWS; r++) {
        owner.fill(-1)
        const rr = runs[r] ?? []
        rr.forEach((run, i) => {
            const a = Math.floor(run.x0 / CELL_TX)
            const b = Math.ceil(run.x1 / CELL_TX)
            for (let c = a; c < b; c++) owner[((c % cells) + cells) % cells] = i
        })
        const fill = new Int32Array(cells).fill(-1)
        const dist = new Int32Array(cells).fill(1 << 30)
        for (let pass = 0; pass < 2; pass++) {
            let last = -1
            let lastAt = 0
            for (let k = 0; k < cells * 2; k++) {
                const c = pass === 0 ? k % cells : (cells * 2 - 1 - k) % cells
                if (owner[c] >= 0) {
                    last = owner[c]
                    lastAt = k
                }
                if (last >= 0 && k - lastAt < dist[c]) {
                    dist[c] = k - lastAt
                    fill[c] = last
                }
            }
        }
        for (let c = 0; c < cells; c++) {
            const o = (r * cells + c) * 4
            const run = fill[c] >= 0 ? rr[fill[c]] : null
            const p = run ? palette[run.cls] ?? palette[0] : palette[0]
            const l = run ? run.lum : 0
            out[o] = Math.round(p[0] * l * 255)
            out[o + 1] = Math.round(p[1] * l * 255)
            out[o + 2] = Math.round(p[2] * l * 255)
            out[o + 3] = Math.round((run ? run.heat : 0) * 255)
        }
    }
    return out
}

let fontPromise: Promise<boolean> | null = null
function loadFont(): Promise<boolean> {
    if (fontPromise) return fontPromise
    fontPromise = new Promise<boolean>((resolve) => {
        if (typeof document === "undefined" || !document.fonts) return resolve(false)
        const spec = `400 64px "${FONT_FAMILY}"`
        let has = false
        document.fonts.forEach((f) => {
            if (f.family.replace(/["']/g, "") === FONT_FAMILY && f.status === "loaded") has = true
        })
        if (has) return resolve(true)
        const go = () => document.fonts.load(spec).then((l) => resolve(l.length > 0), () => resolve(false))
        if (!document.getElementById("syntax-squall-font")) {
            const link = document.createElement("link")
            link.id = "syntax-squall-font"
            link.rel = "stylesheet"
            link.href = FONT_HREF
            link.onload = go
            link.onerror = () => resolve(false)
            document.head.appendChild(link)
        } else go()
    })
    return fontPromise
}

function num(v: unknown, d: number): number {
    return typeof v === "number" && Number.isFinite(v) ? v : d
}

function clamp(v: number, lo: number, hi: number): number {
    return Math.max(lo, Math.min(hi, v))
}

function hash3(a: number, b: number, c: number): number {
    let h = Math.imul(a | 0, 0x8da6b343) ^ Math.imul(b | 0, 0xd8163841) ^ Math.imul(c | 0, 0xcb1ab31f)
    h ^= h >>> 16
    h = Math.imul(h, 0x7feb352d)
    h ^= h >>> 15
    h = Math.imul(h, 0x846ca68b)
    h ^= h >>> 16
    return (h >>> 0) / 4294967296
}

function surgeOf(p: Props): number {
    return clamp(num(p.advanced?.surge, num(p.surge, ADVANCED_DEFAULTS.surge)), 0, 10)
}

function median(src: Float64Array, n: number, scratch: Float64Array): number {
    for (let i = 0; i < n; i++) {
        const v = src[i]
        let j = i - 1
        while (j >= 0 && scratch[j] > v) {
            scratch[j + 1] = scratch[j]
            j--
        }
        scratch[j + 1] = v
    }
    return scratch[n >> 1]
}

function isInteractiveTarget(target: EventTarget | null): boolean {
    if (!(target instanceof Element)) return false
    return Boolean(
        target.closest(
            'a, button, input, textarea, select, option, label, [role="button"], [role="link"], [contenteditable="true"]'
        )
    )
}

function __OriginkitBase_SyntaxSquall(props: Props) {
    props = withMovedControls(props)
    const {
        words = DEFAULTS.words,
        background = DEFAULTS.background,
        scale = DEFAULTS.scale,
        focus = DEFAULTS.focus,
        blur = DEFAULTS.blur,
        glow = DEFAULTS.glow,
        zoom = DEFAULTS.zoom,
        hover = DEFAULTS.hover,
        lines = DEFAULTS.lines,
        speed = DEFAULTS.speed,
        style,
        className,
        globalPointer = false,
    } = props
    void [words, scale, lines, focus, blur, glow, zoom, hover, speed]

    const merged = useRef({ adv: ADVANCED_DEFAULTS, place: DEFAULT_PLACEMENT })
    merged.current = {
        adv: { ...ADVANCED_DEFAULTS, ...(props.advanced ?? {}) },
        place: { ...DEFAULT_PLACEMENT, ...(props.placement ?? {}) },
    }
    const rootRef = useRef<HTMLDivElement>(null)
    const canvasRef = useRef<HTMLCanvasElement>(null)
    const propsRef = useRef(props)
    propsRef.current = props
    const wakeRef = useRef<(() => void) | null>(null)
    const [webglUnavailable, setWebglUnavailable] = useState(false)

    useEffect(() => {
        const root = rootRef.current
        const canvas = canvasRef.current
        if (!root || !canvas) return

        const reducedMql = typeof window.matchMedia === "function" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null
        let reduced = reducedMql?.matches ?? false
        let motionK = reduced ? 0.25 : 1

        let W = 0
        let H = 0
        let shown = 1
        let level = 0
        let dirty = true
        let rate = 0
        let clock = 0
        let mCx = 0
        let mCy = 0
        let mSpx = 1
        let mAc = 1
        let mAs = 0
        let mTc = 1
        let mTs = 0
        let mSr = 1
        let mRowH = 1
        let mSpace = 1
        let focusBase = 0
        let vpX = 1.15
        let vpYBase = 0.1
        let hoverK = 1
        let follow = 1
        let vpFollow = 0.08

        let cx = 0
        let cy = 0
        let moved = false
        let scrolled = false
        let inside = false
        let held = false
        let tu = 0.5
        let tv = 0.5
        let hov = 0
        let pwx = 0
        let pwy = 0
        let fX = 0
        let fV = 0
        let vY = 0.1
        let vV = 0
        let surgeAmt = 0
        let parX = 0
        let parY = 0
        let parVX = 0
        let parVY = 0
        let parAmt = 0.08
        let layersOn = 2
        let springsReady = false

        const rowSpeed = new Float64Array(ROW_TABLE)
        const rowShift = new Float64Array(ROW_TABLE)
        const rowLayer = new Float32Array(ROW_TABLE)
        const rowPickA = new Float32Array(ROW_TABLE)
        const rowPickB = new Float32Array(ROW_TABLE)
        let frontShare = 0.81
        const rowBuf = new Float32Array(ROW_TABLE * 8)
        const rowTypeH = new Float64Array(ROW_TABLE)
        const rowPeriod = new Float64Array(ROW_TABLE)
        const rowPhase = new Float64Array(ROW_TABLE)
        let typingShare = 0
        let tableSeed = 0
        let spreadKey = NaN
        const rowHold = new Float64Array(ROW_TABLE)
        let holding = false
        let decRow = -1
        let decCell = 0
        let decT = 0

        const gaps = new Float64Array(15)
        const draws = new Float64Array(9)
        const costs = new Float64Array(9)
        const scratch = new Float64Array(15)
        let gapN = 0
        let drawN = 0
        let costN = 0
        let period = 1000 / 60
        let basePeriod = 1000
        let tick = 0
        let lastTick = -1
        let lastDraw = -1
        let drawn = 0
        let slowSince = -1
        let fastSince = -1
        let lastRaise = -1e9
        let bannedUntil = 0
        let running = false
        let visible = true
        let raf = 0

        let fontReady = false
        let atlas: Atlas | null = null
        let atlasKey = ""
        let atlasTimer = 0
        let atlasAt = 0
        let disposed = false

        let G: GLState | null = null
        const showCanvas = () => {
            canvas.style.visibility = G && G.covKey ? "visible" : "hidden"
        }

        const init = () => {
            if (G) {
                disposeGL(G)
                G = null
            }
            const gl = canvas.getContext("webgl2", {
                alpha: false,
                antialias: false,
                depth: false,
                stencil: false,
                powerPreference: "low-power",
                preserveDrawingBuffer: false,
            })
            G = gl && !gl.isContextLost() ? buildGL(gl) : null
            setWebglUnavailable(!G)
            showCanvas()
            dirty = true
        }

        const sizeCanvas = () => {
            if (!G || W <= 0 || H <= 0) return
            const dpr = Math.min(MAX_DPR, (window.devicePixelRatio || 1) * clamp(shown, 1, 2))
            let k = dpr * LADDER[level]
            const px = W * H * k * k
            if (px > MAX_PIXELS) k *= Math.sqrt(MAX_PIXELS / px)
            k = Math.max(1, k)
            const bw = Math.max(1, Math.round(W * k))
            const bh = Math.max(1, Math.round(H * k))
            if (canvas.width !== bw || canvas.height !== bh) {
                canvas.width = bw
                canvas.height = bh
            }
            sizeHalf(G, bw, bh)
            dirty = true
            if (running) {
                applyProps(G)
                dirty = false
                draw(G)
            }
        }

        const atlasInputs = () => {
            const p = propsRef.current
            const { adv } = merged.current
            const list = Array.isArray(p.words) ? p.words.map((w) => String(w ?? "")) : DEFAULTS.words
            const seed = Math.round(clamp(num(adv.seed, ADVANCED_DEFAULTS.seed), 0, 999))
            const share = clamp(num(adv.wordShare, ADVANCED_DEFAULTS.wordShare), 0, 100) / 100
            return { list, seed, share }
        }

        const ensureAtlas = (g: GLState) => {
            if (!fontReady) return
            const { list, seed, share } = atlasInputs()
            const key = [g.rowTx, seed, share, list.join("\u0001")].join("|")
            if (key === atlasKey && atlas) {
                if (g.covKey !== key) uploadAtlas(g, key)
                return
            }
            const now = performance.now()
            const wait = atlas ? 120 - (now - atlasAt) : 0
            if (wait > 0) {
                if (!atlasTimer) atlasTimer = window.setTimeout(() => {
                    atlasTimer = 0
                    if (!disposed) wake()
                }, wait)
                return
            }
            const a = drawAtlas(g.rowTx, list, seed, share, FONT_STACK)
            atlasAt = performance.now()
            if (!a) return
            atlas = a
            atlasKey = key
            uploadAtlas(g, key)
        }

        const uploadAtlas = (g: GLState, key: string) => {
            if (!atlas) return
            const gl = g.gl
            const R = g.rowTx
            if (!g.cov) g.cov = gl.createTexture()
            gl.activeTexture(gl.TEXTURE0)
            gl.bindTexture(gl.TEXTURE_2D_ARRAY, g.cov)
            gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
            gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.R8, ATLAS_U * R, R, ATLAS_ROWS, 0, gl.RED, gl.UNSIGNED_BYTE, atlas.cov)
            gl.generateMipmap(gl.TEXTURE_2D_ARRAY)
            gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
            gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
            gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT)
            gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
            if (!g.covS) g.covS = gl.createTexture()
            gl.activeTexture(gl.TEXTURE4)
            gl.bindTexture(gl.TEXTURE_2D_ARRAY, g.covS)
            gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.R8, (ATLAS_U * R) / STREAK_K, R, ATLAS_ROWS, 0, gl.RED, gl.UNSIGNED_BYTE, atlas.covS)
            gl.generateMipmap(gl.TEXTURE_2D_ARRAY)
            gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
            gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
            gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT)
            gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
            gl.activeTexture(gl.TEXTURE0)
            const ext = gl.getExtension("EXT_texture_filter_anisotropic")
            if (ext) {
                const maxA = Number(gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) || 1
                gl.texParameterf(gl.TEXTURE_2D_ARRAY, ext.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, maxA))
            }
            g.covKey = key
            g.stripKey = ""
            showCanvas()
        }

        const ensureStrip = (g: GLState) => {
            if (!atlas) return
            const t = textColorsOf(propsRef.current)
            const cols = [t.plainCode, t.variables, t.comments, t.keywords, t.strings, t.functions, t.numbers, t.constants]
            const key = g.covKey + "|" + cols.join(",")
            if (key === g.stripKey) return
            const palette = cols.map((c) => {
                const v = parseColor(typeof c === "string" ? c : undefined, [1, 1, 1, 1])
                return [v[0], v[1], v[2]]
            })
            const data = buildStrip(atlas.runs, g.rowTx, palette)
            const gl = g.gl
            if (!g.strip) g.strip = gl.createTexture()
            gl.activeTexture(gl.TEXTURE1)
            gl.bindTexture(gl.TEXTURE_2D_ARRAY, g.strip)
            gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
            gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, (ATLAS_U * g.rowTx) / CELL_TX, 1, ATLAS_ROWS, 0, gl.RGBA, gl.UNSIGNED_BYTE, data)
            gl.generateMipmap(gl.TEXTURE_2D_ARRAY)
            gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
            gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
            gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT)
            gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
            g.stripKey = key
        }

        const ensureTable = (g: GLState) => {
            const { adv } = merged.current
            const seed = Math.round(clamp(num(adv.seed, ADVANCED_DEFAULTS.seed), 0, 999))
            const spread = clamp(num(adv.spread, ADVANCED_DEFAULTS.spread), 0, 50) / 100
            const key = String(seed)
            if (key !== g.tableKey) {
                const rnd = rng(seed * 7 + 3)
                for (let r = 0; r < ROW_TABLE; r++) {
                    let l = Math.floor(rnd() * ATLAS_ROWS)
                    for (let tries = 0; tries < ATLAS_ROWS; tries++) {
                        let clash = false
                        for (let b = 1; b <= 4 && b <= r; b++) if (rowLayer[r - b] === l) clash = true
                        if (!clash) break
                        l = (l + 1) % ATLAS_ROWS
                    }
                    rowLayer[r] = l
                    rowPickA[r] = rnd()
                    rowPickB[r] = rnd()
                    rowShift[r] = rnd() * ATLAS_U
                    rowTypeH[r] = rnd()
                    rowPeriod[r] = 5 + rnd() * 7
                    rowPhase[r] = rnd()
                }
                const hair = new Uint8Array(HAIR_SEGS * ATLAS_ROWS)
                for (let i = 0; i < hair.length; i++) hair[i] = rnd() < 0.45 ? 0 : Math.round((0.3 + rnd() * 0.7) * 255)
                const gl = g.gl
                gl.activeTexture(gl.TEXTURE5)
                gl.bindTexture(gl.TEXTURE_2D, g.hair)
                gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, HAIR_SEGS, ATLAS_ROWS, 0, gl.RED, gl.UNSIGNED_BYTE, hair)
                tableSeed = seed
                g.tableKey = key
                spreadKey = NaN
            }
            if (spread !== spreadKey) {
                const rnd = rng(seed * 13 + 11)
                for (let r = 0; r < ROW_TABLE; r++) rowSpeed[r] = 1 + spread * (rnd() * 2 - 1)
                spreadKey = spread
            }
        }

        const uploadRows = (g: GLState) => {
            for (let r = 0; r < ROW_TABLE; r++) {
                const o = r * 8
                rowBuf[o] = rowShift[r]
                rowBuf[o + 1] = rowLayer[r]
                rowBuf[o + 2] = layersOn > 0 && rowPickA[r] >= frontShare ? 1 : 0
                rowBuf[o + 3] = rowPickB[r]
                let c0 = -1
                let len = 0
                let e = 0
                if (rowTypeH[r] < typingShare) {
                    const period = rowPeriod[r]
                    const tt = clock + rowPhase[r] * period
                    const ev = Math.floor(tt / period)
                    e = tt - ev * period
                    c0 = Math.floor(hash3(r, ev, tableSeed) * 96)
                    len = 6 + Math.floor(hash3(r + 977, ev, tableSeed) * 12)
                }
                if (r === decRow) {
                    c0 = decCell
                    len = DECODE_LEN
                    e = decT
                }
                rowBuf[o + 4] = c0
                rowBuf[o + 5] = len
                rowBuf[o + 6] = e
            }
            const gl = g.gl
            gl.activeTexture(gl.TEXTURE2)
            gl.bindTexture(gl.TEXTURE_2D, g.rows)
            gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, ROW_TABLE * 2, 1, gl.RGBA, gl.FLOAT, rowBuf)
        }

        const worldAt = (fx: number, fy: number) => {
            const px = fx - mCx
            const py = mCy - fy
            const D = 2.2 * mSpx
            const den = Math.max(D * mTc + py * mTs, 1e-3 * D)
            const v = (py * D) / den
            const u = (px * (D - v * mTs)) / D
            pwx = (u * mAc + v * mAs) / mSpx
            pwy = -(-u * mAs + v * mAc) / mSpx
        }

        const applyProps = (g: GLState) => {
            const p = propsRef.current
            const { adv, place } = merged.current
            const gl = g.gl
            const each = (fn: (u: Pass["u"]) => void) => {
                for (const P of [g.blur, g.back, g.main]) {
                    gl.useProgram(P.prog)
                    fn(P.u)
                }
            }
            const f = (n: UniformName, v: number) => each((u) => gl.uniform1f(u[n], v))
            const c3 = (n: UniformName, v: unknown, d: string) => {
                const c = parseColor(typeof v === "string" ? v : d, [0, 0, 0, 1])
                each((u) => gl.uniform3f(u[n], c[0], c[1], c[2]))
            }
            ensureAtlas(g)
            ensureStrip(g)
            ensureTable(g)
            gl.activeTexture(gl.TEXTURE0)
            gl.bindTexture(gl.TEXTURE_2D_ARRAY, g.cov)
            gl.activeTexture(gl.TEXTURE1)
            gl.bindTexture(gl.TEXTURE_2D_ARRAY, g.strip)
            gl.activeTexture(gl.TEXTURE2)
            gl.bindTexture(gl.TEXTURE_2D, g.rows)
            gl.activeTexture(gl.TEXTURE4)
            gl.bindTexture(gl.TEXTURE_2D_ARRAY, g.covS)
            gl.activeTexture(gl.TEXTURE5)
            gl.bindTexture(gl.TEXTURE_2D, g.hair)

            rate = (clamp(num(p.speed, DEFAULTS.speed), 0, 100) / 50) * motionK
            const bw = canvas.width
            const bh = canvas.height
            each((u) => {
                gl.uniform2f(u.uRes, bw, bh)
                gl.uniform2f(u.uHalfUv, 0.5 / Math.max(1, g.halfW), 0.5 / Math.max(1, g.halfH))
                gl.uniform2f(u.uBackUv, 0.25 / Math.max(1, g.backW), 0.25 / Math.max(1, g.backH))
            })
            c3("uBg", p.background, DEFAULTS.background)

            const S = Math.min(bh, bw / REF_ASPECT)
            const z = clamp(num(p.zoom, DEFAULTS.zoom), 30, 100) / 100
            mSpx = S * z
            f("uSpx", mSpx)
            const ox = (clamp(num(place.x, 0), -50, 50) / 100) * bw
            const oy = (clamp(num(place.y, 0), -50, 50) / 100) * bh
            mCx = bw - REF_HALF_W * mSpx + ox
            mCy = bh / 2 - oy
            each((u) => gl.uniform2f(u.uCenter, mCx, mCy))
            const a = (clamp(num(place.angle, 0), -180, 180) * Math.PI) / 180
            const t = (clamp(num(place.tilt, 0), -60, 60) * Math.PI) / 180
            mAc = Math.cos(a)
            mAs = Math.sin(a)
            mTc = Math.cos(t)
            mTs = Math.sin(t)
            each((u) => gl.uniform4f(u.uPlace, mAc, mAs, mTc, mTs))
            const pxCss = W > 0 ? bw / W : 1
            f("uPxCss", pxCss)
            f("uGrainPx", Math.max(1, Math.round(pxCss)))

            vpX = REF_HALF_W + clamp(num(adv.vanishOut, ADVANCED_DEFAULTS.vanishOut), 5, 400) / 100
            vpYBase = clamp(num(adv.vanishY, ADVANCED_DEFAULTS.vanishY), -50, 50) / 100
            const sRef = vpX - X_REF
            const sr = sRef / GLYPH_SQUEEZE
            const pitch = (clamp(num(adv.rowSize, ADVANCED_DEFAULTS.rowSize), 4, 200) / 800) * (clamp(num(p.scale, DEFAULTS.scale), 10, 300) / 100)
            mSr = sr
            mRowH = (pitch * sr) / sRef
            f("uSr", sr)
            f("uRowH", mRowH)
            f("uRowTx", g.rowTx)
            f("uLensR", clamp(num(adv.lens, ADVANCED_DEFAULTS.lens), 0, 60) / 100)
            f("uMag", clamp(num(adv.magnify, ADVANCED_DEFAULTS.magnify), 0, 45) / 100)
            focusBase = (clamp(num(p.focus, DEFAULTS.focus), 0, 100) / 100 - 0.5) * 2 * REF_HALF_W
            const blurK = clamp(num(p.blur, DEFAULTS.blur), 0, 100) / 60
            f("uBand", clamp(num(adv.band, ADVANCED_DEFAULTS.band), 0, 200) / 100)
            f("uNearK", (blurK * clamp(num(adv.nearBlur, ADVANCED_DEFAULTS.nearBlur), 0, 300)) / 1000)
            f("uFarK", (blurK * clamp(num(adv.farBlur, ADVANCED_DEFAULTS.farBlur), 0, 300)) / 1000)
            f("uStreak", (blurK * clamp(num(adv.streak, ADVANCED_DEFAULTS.streak), 0, 500)) / 1000)
            f("uNearGain", clamp(num(adv.nearGain, ADVANCED_DEFAULTS.nearGain), 0, 500) / 100)
            f("uFarGain", clamp(num(adv.farGain, ADVANCED_DEFAULTS.farGain), 0, 800) / 100)
            f("uGlow", (clamp(num(p.glow, DEFAULTS.glow), 0, 100) / 50) * 0.45)
            f("uGlowSpread", clamp(num(adv.glowSpread, ADVANCED_DEFAULTS.glowSpread), 0, 6))
            f("uBright", clamp(num(adv.brightness, ADVANCED_DEFAULTS.brightness), 0, 300) / 100)
            typingShare = clamp(num(adv.typing, ADVANCED_DEFAULTS.typing), 0, 100) / 100
            f("uTypeS", clamp(num(adv.typeMs, ADVANCED_DEFAULTS.typeMs), 1, 500) / 1000)
            f("uFlashS", clamp(num(adv.flashMs, ADVANCED_DEFAULTS.flashMs), 1, 2000) / 1000)
            f("uFlashGain", clamp(num(adv.flashGain, ADVANCED_DEFAULTS.flashGain), 100, 400) / 100)
            f("uLine", clamp(num(adv.lineAlpha, ADVANCED_DEFAULTS.lineAlpha), 0, 100) / 100)
            c3("uLineC", textColorsOf(p).comments, TEXT_COLORS_DEFAULTS.comments)
            f("uGrain", clamp(num(adv.grain, ADVANCED_DEFAULTS.grain), 0, 100) / 100)
            f("uVignette", clamp(num(adv.vignette, ADVANCED_DEFAULTS.vignette), 0, 100) / 100)
            hoverK = clamp(num(adv.hover, DEFAULTS.hover), 0, 100) / 50
            follow = clamp((clamp(num(adv.focusShift, ADVANCED_DEFAULTS.focusShift), 0, 50) / 50) * hoverK, 0, 1)
            vpFollow = (clamp(num(adv.vanishShift, ADVANCED_DEFAULTS.vanishShift), 0, 50) / 100) * hoverK
            const depth = clamp(num(p.depth, DEFAULTS.depth), 0, 10)
            layersOn = depth > 0 ? 2 : 0
            each((u) => {
                gl.uniform1f(u.uLayers, layersOn)
                gl.uniform2f(u.uLayerK, 1 + 0.12 * depth, 1 + 0.3 * depth)
            })
            const fade = clamp(num(adv.layerFade, ADVANCED_DEFAULTS.layerFade), 0, 100) / 100
            each((u) => gl.uniform2f(u.uLayerDim, 1 - 0.55 * fade, 1 - fade))
            f("uLayerSoft", clamp(num(adv.layerBlur, ADVANCED_DEFAULTS.layerBlur), 0, 60) / 1000)
            const dens = clamp(num(p.lines, DEFAULTS.lines), 0, 10) / 10
            mSpace = LINES_SPACE_MAX - (LINES_SPACE_MAX - LINES_SPACE_MIN) * dens
            f("uSpace", mSpace)
            frontShare = 0.6 + 0.3 * dens
            f("uBackShare", 0.25 + 0.55 * dens)
            parAmt = (clamp(num(adv.parallax, ADVANCED_DEFAULTS.parallax), 0, 30) / 100) * motionK
            if (!springsReady) {
                fX = focusBase
                vY = vpYBase
                springsReady = true
            }
        }

        const draw = (g: GLState) => {
            const gl = g.gl
            const ext = g.timer
            if (!g.covKey || !g.strip) return
            if (ext) {
                while (g.pending.length) {
                    const q = g.pending[0]
                    if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break
                    const okT = !gl.getParameter(ext.GPU_DISJOINT_EXT)
                    const ns = gl.getQueryParameter(q, gl.QUERY_RESULT) as number
                    gl.deleteQuery(q)
                    g.pending.shift()
                    if (okT) costs[costN++ % costs.length] = ns / 1e6
                }
            }
            let q: WebGLQuery | null = null
            if (ext && g.pending.length < 4) {
                q = gl.createQuery()
                if (q) gl.beginQuery(ext.TIME_ELAPSED_EXT, q)
            }
            uploadRows(g)
            const hv = hov * hoverK
            const sg = surgeAmt * (surgeOf(propsRef.current) / 5)
            const frameUniforms = (P: Pass) => {
                const u = P.u
                const l = P.last
                if (clock !== l[0]) gl.uniform1f(u.uTime, (l[0] = clock))
                if (pwx !== l[1] || pwy !== l[2]) gl.uniform2f(u.uMouse, (l[1] = pwx), (l[2] = pwy))
                if (hv !== l[3]) gl.uniform1f(u.uHover, (l[3] = hv))
                if (fX !== l[4]) gl.uniform1f(u.uFocusX, (l[4] = fX))
                if (vpX !== l[5] || vY !== l[6]) gl.uniform2f(u.uVp, (l[5] = vpX), (l[6] = vY))
                if (sg !== l[7]) gl.uniform1f(u.uSurge, (l[7] = sg))
                if (parX !== l[8] || parY !== l[9]) gl.uniform2f(u.uPar, (l[8] = parX), (l[9] = parY))
            }
            gl.bindFramebuffer(gl.FRAMEBUFFER, g.fbo)
            gl.viewport(0, 0, g.halfW, g.halfH)
            gl.useProgram(g.blur.prog)
            frameUniforms(g.blur)
            gl.drawArrays(gl.TRIANGLES, 0, 3)
            if (layersOn > 0) {
                gl.bindFramebuffer(gl.FRAMEBUFFER, g.fboB)
                gl.viewport(0, 0, g.backW, g.backH)
                gl.useProgram(g.back.prog)
                frameUniforms(g.back)
                gl.drawArrays(gl.TRIANGLES, 0, 3)
            }
            gl.bindFramebuffer(gl.FRAMEBUFFER, null)
            gl.viewport(0, 0, canvas.width, canvas.height)
            gl.useProgram(g.main.prog)
            frameUniforms(g.main)
            gl.activeTexture(gl.TEXTURE3)
            gl.bindTexture(gl.TEXTURE_2D, g.half)
            gl.activeTexture(gl.TEXTURE6)
            gl.bindTexture(gl.TEXTURE_2D, g.backTex)
            gl.drawArrays(gl.TRIANGLES, 0, 3)
            if (q && ext) {
                gl.endQuery(ext.TIME_ELAPSED_EXT)
                g.pending.push(q)
            }
            drawn++
        }

        const adapt = (now: number, interval: number) => {
            if (!G || drawn < 30) return
            let slow = false
            let fast = false
            if (G.timer) {
                if (costN < costs.length) return
                const med = median(costs, costs.length, scratch)
                slow = med > 0.85 * interval
                fast = med < 0.4 * interval
            } else {
                if (drawN < draws.length) return
                const N = Math.max(1, Math.floor(1000 / 60 / Math.max(basePeriod, 4) + 0.1))
                const med = median(draws, draws.length, scratch)
                slow = med > N * basePeriod * 1.4
                fast = med < N * basePeriod * 1.1
            }
            if (slow) {
                fastSince = -1
                if (slowSince < 0) slowSince = now
                if (now - slowSince > 500 && level < LADDER.length - 1) {
                    if (now - lastRaise < 3000) bannedUntil = now + 20000
                    level++
                    slowSince = -1
                    costN = 0
                    drawN = 0
                    sizeCanvas()
                }
            } else {
                slowSince = -1
                if (fast && level > 0 && now > bannedUntil) {
                    if (fastSince < 0) fastSince = now
                    if (now - fastSince > 2500) {
                        level--
                        lastRaise = now
                        fastSince = -1
                        costN = 0
                        drawN = 0
                        sizeCanvas()
                    }
                } else fastSince = -1
            }
        }

        const frame = (now: number) => {
            raf = 0
            if (!running || !G) return
            raf = requestAnimationFrame(frame)
            if (lastTick >= 0) {
                const gap = now - lastTick
                if (gap > 0 && gap < 200) {
                    gaps[gapN++ % gaps.length] = gap
                    if (gapN >= gaps.length && gapN % 15 === 0) {
                        period = median(gaps, gaps.length, scratch)
                        basePeriod = Math.min(basePeriod, period)
                    }
                }
            }
            lastTick = now
            tick++
            const N = Math.max(1, Math.floor(1000 / 60 / Math.max(period, 4) + 0.1))

            if ((moved || scrolled) && inside) {
                const r = root.getBoundingClientRect()
                if (r.width > 0 && r.height > 0) {
                    tu = (cx - r.left) / r.width
                    tv = (cy - r.top) / r.height
                    if (W > 0) shown = r.width / W
                }
            }
            moved = false
            scrolled = false
            if (tick % N !== 0 && !dirty) return

            const dt = lastDraw < 0 ? 0 : Math.min((now - lastDraw) / 1000, 0.05)
            if (lastDraw >= 0) draws[drawN++ % draws.length] = now - lastDraw
            lastDraw = now
            if (dirty) {
                applyProps(G)
                dirty = false
            }
            const p = propsRef.current

            worldAt(tu * canvas.width, (1 - tv) * canvas.height)
            const hovTarget = inside ? 1 : 0
            hov += (hovTarget - hov) * (1 - Math.exp(-dt * 6))
            if (hov < 1e-3 && !inside) hov = 0

            const fT = inside ? focusBase + (pwx - focusBase) * follow : focusBase
            {
                const d0 = fX - fT
                const e = Math.exp(-FOCUS_W * dt)
                const k = fV + FOCUS_W * d0
                fX = fT + (d0 + k * dt) * e
                fV = (fV - FOCUS_W * k * dt) * e
                if (Math.abs(fX - fT) < 1e-5 && Math.abs(fV) < 1e-4) {
                    fX = fT
                    fV = 0
                }
            }
            const vT = vpYBase + (inside ? (0.5 - tv) * 2 * vpFollow : 0)
            {
                const d0 = vY - vT
                const e = Math.exp(-VP_W * dt)
                const k = vV + VP_W * d0
                vY = vT + (d0 + k * dt) * e
                vV = (vV - VP_W * k * dt) * e
                if (Math.abs(vY - vT) < 1e-5 && Math.abs(vV) < 1e-4) {
                    vY = vT
                    vV = 0
                }
            }
            const pk = layersOn > 0 ? parAmt : 0
            const pxT = (inside ? -pwx * hoverK * hov : 0) * pk + Math.sin(clock * 0.57) * PAR_IDLE * pk * 0.5
            const pyT = (inside ? -pwy * hoverK * hov : 0) * pk + Math.sin(clock * 0.89 + 1.3) * PAR_IDLE * pk * 0.25
            {
                const e = Math.exp(-PAR_W * dt)
                const dx = parX - pxT
                const kx = parVX + PAR_W * dx
                parX = pxT + (dx + kx * dt) * e
                parVX = (parVX - PAR_W * kx * dt) * e
                const dy = parY - pyT
                const ky = parVY + PAR_W * dy
                parY = pyT + (dy + ky * dt) * e
                parVY = (parVY - PAR_W * ky * dt) * e
                if (Math.abs(dx) < 1e-5 && Math.abs(dy) < 1e-5 && Math.abs(parVX) + Math.abs(parVY) < 1e-4) {
                    parX = pxT
                    parY = pyT
                    parVX = parVY = 0
                }
            }
            surgeAmt += ((held ? 1 : 0) - surgeAmt) * (1 - Math.exp(-dt / (held ? SURGE_IN : SURGE_OUT)))
            if (!held && surgeAmt < 1e-3) surgeAmt = 0
            const sg = surgeAmt * (surgeOf(p) / 5)

            clock = (clock + dt * rate) % TIME_WRAP
            const { adv } = merged.current
            const flow = dt * (clamp(num(adv.scroll, ADVANCED_DEFAULTS.scroll), 0, 1000) / 100) * (rate * (1 + SURGE_SPEED * sg) + SURGE_FLOOR * sg * motionK)
            let pIdx = -1
            const mqx = pwx - vpX
            if (inside && mqx < -1e-4) {
                const mrow = Math.floor(((pwy - vY) * mSr) / (-mqx * mRowH) / mSpace)
                pIdx = ((mrow % ROW_TABLE) + ROW_TABLE) % ROW_TABLE
            }
            const readK = hov * Math.min(hoverK, 1)
            if (pIdx >= 0 && readK > 0.05) {
                const uw = ((mSr * mSr) / mRowH) * (1 / -mqx - 1 / mSr)
                const uc = (uw - rowShift[pIdx]) / ATLAS_U
                const cell = Math.floor((uc - Math.floor(uc)) * 96)
                if (pIdx !== decRow || decT > DECODE_EVERY) {
                    decRow = pIdx
                    decCell = (cell - DECODE_LEAD + 96) % 96
                    decT = 0
                } else decT += dt
            } else decRow = -1
            const holdEase = 1 - Math.exp(-dt * 8)
            const pause = clamp(num(adv.hoverSlow, ADVANCED_DEFAULTS.hoverSlow), 0, 100) / 100
            holding = false
            for (let r = 0; r < ROW_TABLE; r++) {
                let target = 0
                if (pIdx >= 0) {
                    const dr = Math.abs(((r - pIdx + 128 + ROW_TABLE * 4) % ROW_TABLE) - 128)
                    target = dr === 0 ? readK : dr === 1 ? 0.35 * readK : 0
                }
                let h = rowHold[r] + (target - rowHold[r]) * holdEase
                if (target === 0 && h < 1e-3) h = 0
                rowHold[r] = h
                if (h > 0) holding = true
                if (flow !== 0) {
                    let v = rowShift[r] + flow * rowSpeed[r] * (1 - pause * h)
                    if (v >= ATLAS_U) v -= ATLAS_U * Math.floor(v / ATLAS_U)
                    rowShift[r] = v
                }
            }

            draw(G)
            if (drawn % 60 === 0 && W > 0) {
                const r = root.getBoundingClientRect()
                const s = r.width / W
                if (r.width > 0 && Math.abs(clamp(s, 1, 2) - clamp(shown, 1, 2)) > 0.05) {
                    shown = s
                    sizeCanvas()
                }
            }
            adapt(now, N * period)

            const settled =
                Math.abs(hovTarget - hov) < 0.003 && fV === 0 && vV === 0 && fX === fT && vY === vT && surgeAmt === 0 && !held &&
                parVX === 0 && parVY === 0 && !holding
            if ((rate <= 0 || !G.covKey) && settled && !dirty && !atlasTimer) stop()
        }

        const start = () => {
            if (running || !visible || document.hidden || !G) return
            running = true
            lastTick = -1
            lastDraw = -1
            raf = requestAnimationFrame(frame)
        }
        const stop = () => {
            running = false
            if (raf) cancelAnimationFrame(raf)
            raf = 0
        }
        const wake = () => {
            dirty = true
            start()
        }
        wakeRef.current = wake

        init()
        loadFont().then(() => {
            if (disposed) return
            fontReady = true
            wake()
        })
        const fontTimer = window.setTimeout(() => {
            if (!fontReady) {
                fontReady = true
                wake()
                loadFont().then((ok) => {
                    if (ok && !disposed) {
                        atlasKey = ""
                        atlas = null
                        wake()
                    }
                })
            }
        }, 2000)

        const ro = new ResizeObserver((entries) => {
            const cr = entries[entries.length - 1].contentRect
            if (cr.width === W && cr.height === H) return
            W = cr.width
            H = cr.height
            const r = root.getBoundingClientRect()
            if (W > 0 && r.width > 0) shown = r.width / W
            sizeCanvas()
            start()
        })
        ro.observe(root)

        const io =
            typeof IntersectionObserver !== "undefined"
                ? new IntersectionObserver((es) => {
                      visible = es[es.length - 1].isIntersecting
                      if (visible) start()
                      else stop()
                  })
                : null
        io?.observe(root)
        const onVis = () => {
            if (document.hidden) stop()
            else start()
        }
        document.addEventListener("visibilitychange", onVis)

        const onMotionChange = (e: MediaQueryListEvent) => {
            reduced = e.matches
            motionK = reduced ? 0.25 : 1
            wake()
        }
        reducedMql?.addEventListener("change", onMotionChange)

        const onMove = (e: PointerEvent) => {
            if (inside && e.clientX === cx && e.clientY === cy) return
            cx = e.clientX
            cy = e.clientY
            moved = true
            inside = true
            start()
        }
        const onDown = (e: PointerEvent) => {
            onMove(e)
            moved = true
            if (globalPointer) {
                // In global non-blocking background mode, do not capture pointers or intercept interactive foreground controls.
                if (e.button === 0 && !isInteractiveTarget(e.target)) {
                    held = true
                }
            } else {
                held = true
                try {
                    root.setPointerCapture(e.pointerId)
                } catch {
                    // Capture is a nicety; without it pointerleave still ends the press.
                }
            }
            start()
        }
        const onLeave = () => {
            inside = false
            held = false
            start()
        }
        const onUp = (e: PointerEvent) => {
            held = false
            if (e.pointerType !== "mouse") onLeave()
            start()
        }
        const onScroll = () => {
            scrolled = true
        }

        if (globalPointer) {
            window.addEventListener("pointermove", onMove, { passive: true, capture: true })
            window.addEventListener("pointerdown", onDown, { passive: true, capture: true })
            window.addEventListener("pointerup", onUp, { passive: true, capture: true })
            window.addEventListener("pointercancel", onLeave, { passive: true, capture: true })
            window.addEventListener("blur", onLeave)
            document.addEventListener("mouseleave", onLeave)
        } else {
            root.addEventListener("pointermove", onMove, { passive: true })
            root.addEventListener("pointerdown", onDown, { passive: true })
            root.addEventListener("pointerup", onUp)
            root.addEventListener("pointerleave", onLeave)
            root.addEventListener("pointercancel", onLeave)
        }
        window.addEventListener("scroll", onScroll, { passive: true, capture: true })

        const onLost = (e: Event) => {
            e.preventDefault()
            stop()
            G = null
        }
        const onRestored = () => {
            init()
            sizeCanvas()
            start()
        }
        canvas.addEventListener("webglcontextlost", onLost)
        canvas.addEventListener("webglcontextrestored", onRestored)

        return () => {
            disposed = true
            stop()
            wakeRef.current = null
            window.clearTimeout(fontTimer)
            if (atlasTimer) window.clearTimeout(atlasTimer)
            ro.disconnect()
            io?.disconnect()
            document.removeEventListener("visibilitychange", onVis)
            reducedMql?.removeEventListener("change", onMotionChange)
            if (globalPointer) {
                window.removeEventListener("pointermove", onMove, { capture: true })
                window.removeEventListener("pointerdown", onDown, { capture: true })
                window.removeEventListener("pointerup", onUp, { capture: true })
                window.removeEventListener("pointercancel", onLeave, { capture: true })
                window.removeEventListener("blur", onLeave)
                document.removeEventListener("mouseleave", onLeave)
            } else {
                root.removeEventListener("pointermove", onMove)
                root.removeEventListener("pointerdown", onDown)
                root.removeEventListener("pointerup", onUp)
                root.removeEventListener("pointerleave", onLeave)
                root.removeEventListener("pointercancel", onLeave)
            }
            window.removeEventListener("scroll", onScroll, { capture: true })
            canvas.removeEventListener("webglcontextlost", onLost)
            canvas.removeEventListener("webglcontextrestored", onRestored)
            disposeGL(G)
            G = null
        }
    }, [globalPointer])

    useEffect(() => {
        wakeRef.current?.()
    })

    return (
        <div
            ref={rootRef}
            className={className}
            aria-hidden="true"
            style={{
                position: "relative",
                width: "100%",
                height: "100%",
                aspectRatio: "1200 / 800",
                overflow: "hidden",
                touchAction: "pan-y",
                userSelect: "none",
                WebkitTapHighlightColor: "transparent",
                background,
                ...style,
            }}
        >
            {webglUnavailable ? (
                <div
                    style={{
                        position: "absolute",
                        inset: 0,
                        background:
                            "radial-gradient(ellipse 68% 58% at 70% 45%, rgba(46, 196, 240, 0.08) 0%, rgba(58, 123, 255, 0.04) 42%, rgba(2, 2, 3, 0.96) 100%)",
                    }}
                />
            ) : null}
            <canvas
                ref={canvasRef}
                style={{
                    position: "absolute",
                    inset: 0,
                    width: "100%",
                    height: "100%",
                    display: webglUnavailable ? "none" : "block",
                }}
            />
        </div>
    )
}

const __originkitPresetProps: SyntaxSquallProps = {
    advanced: {
        band: 24,
        seed: 7,
        grain: 0,
        scroll: 313,
        spread: 21,
        streak: 100,
        typeMs: 30,
        typing: 30,
        farBlur: 12,
        farGain: 235,
        flashMs: 200,
        rowSize: 19,
        vanishY: 5,
        nearBlur: 45,
        nearGain: 100,
        redColor: "#FF2A3A",
        vignette: 15,
        blueColor: "#3A7BFF",
        flashGain: 140,
        lineAlpha: 8,
        vanishOut: 19,
        wordShare: 22,
        brightness: 100,
        focusShift: 15,
        glowSpread: 3,
        greenColor: "#3DEB5A",
        whiteColor: "#EEDDF5",
        orangeColor: "#FF8A2E",
        vanishShift: 8,
        yellowColor: "#E8DC48",
    },
}

export function SyntaxSquall(props: SyntaxSquallProps) {
    const mergedProps: SyntaxSquallProps = {
        ...__originkitPresetProps,
        ...props,
        advanced: {
            ...(__originkitPresetProps.advanced ?? {}),
            ...(props.advanced ?? {}),
        },
    }
    return <__OriginkitBase_SyntaxSquall {...mergedProps} />
}

export default SyntaxSquall
