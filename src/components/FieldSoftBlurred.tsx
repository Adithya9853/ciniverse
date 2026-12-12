/* eslint-disable */
// Field Soft Blurred — Originkit (preserved WebGL2/GLSL engine for CINEVERSE Watchlist & Profile)

import { useEffect, useRef, type CSSProperties } from "react"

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

// ══ EFFECT ══════════════════════════════════════════════════════════════════

const ADVANCED_DEFAULTS = {
    hover: 50,
    grain: 0,
    vignette: 0,
    cycleMs: 5100,
    drift: 51,
    sway: 100,
    blobSize: 100,
    hotSpot: 220,
    warmth: 55,
    gain: 200,
    reedWidth: 48,
    jitter: 100,
    magnify: 260,
    stretch: 60,
    bend: 30,
    lineStrength: 100,
    lineWidth: 1,
    seam: 40,
    seed: 0,
    teal: "#07859F",
    navy: "#232C61",
    blue: "#2A3CFF",
    deepRed: "#6B0302",
}

const MOVED_CONTROLS: { into: Record<string, string>; out: Record<string, string> } = { into: {}, out: { hover: "advanced" } }
const GROUP_FALLBACKS: Record<string, any> = { advanced: ADVANCED_DEFAULTS }
function withMovedControls(props: any): any {
    const out = { ...props }
    for (const [k, g] of Object.entries(MOVED_CONTROLS.into)) out[k] = props?.[g]?.[k] ?? GROUP_FALLBACKS[g]?.[k]
    for (const [k, g] of Object.entries(MOVED_CONTROLS.out)) {
        if (out[k] !== undefined) out[g] = { ...(out[g] ?? {}), [k]: out[k] }
    }
    return out
}

interface EffectProps {
    refraction?: number
    glow?: number
    violet?: string
    hover?: number
    advanced?: Partial<typeof ADVANCED_DEFAULTS>
}

function effectUniforms(gl: WebGL2RenderingContext, u: (name: string) => WebGLUniformLocation | null, p: Props): void {
    const adv = { ...ADVANCED_DEFAULTS, ...(p.advanced ?? {}) }
    const n = (v: unknown, d: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, num(v, d)))
    const c3 = (name: string, v: string | undefined, fb: RGBA) => {
        const c = parseColor(v, fb)
        gl.uniform3f(u(name), c[0], c[1], c[2])
    }
    c3("uViolet", p.violet, [0.58, 0.26, 0.92, 1])
    c3("uTeal", adv.teal, [0.03, 0.52, 0.62, 1])
    c3("uNavy", adv.navy, [0.14, 0.17, 0.38, 1])
    c3("uBlue", adv.blue, [0.16, 0.24, 1, 1])
    c3("uRed2", adv.deepRed, [0.42, 0.01, 0.01, 1])
    gl.uniform1f(u("uRefract"), n(p.refraction, 60, 0, 100) / 60)
    gl.uniform1f(u("uGlow"), n(p.glow, 50, 0, 100) / 50)
    gl.uniform1f(u("uHoverAmt"), n(adv.hover, 50, 0, 100) / 50)
    gl.uniform1f(u("uGrain"), n(adv.grain, 0, 0, 100) / 100)
    gl.uniform1f(u("uVignette"), n(adv.vignette, 0, 0, 100) / 100)
    gl.uniform1f(u("uCycle"), n(adv.cycleMs, 5100, 500, 20000) / 1000)
    gl.uniform1f(u("uDrift"), n(adv.drift, 51, 0, 300) / 1000)
    gl.uniform1f(u("uSway"), n(adv.sway, 100, 0, 300) / 100)
    gl.uniform1f(u("uBlobSize"), n(adv.blobSize, 100, 20, 300) / 100)
    gl.uniform1f(u("uHot"), n(adv.hotSpot, 220, 0, 500) / 100)
    gl.uniform1f(u("uWarm"), n(adv.warmth, 55, 0, 200) / 100)
    gl.uniform1f(u("uGain"), n(adv.gain, 200, 20, 600) / 100)
    gl.uniform1f(u("uReed"), n(adv.reedWidth, 48, 6, 300) / 800)
    gl.uniform1f(u("uJitter"), n(adv.jitter, 100, 0, 100) / 100)
    gl.uniform1f(u("uMag"), n(adv.magnify, 260, 30, 500) / 100)
    gl.uniform1f(u("uStretch"), n(adv.stretch, 60, 20, 100) / 100)
    gl.uniform1f(u("uBend"), n(adv.bend, 30, 0, 45) / 100)
    gl.uniform1f(u("uLine"), n(adv.lineStrength, 100, 0, 300) / 100)
    gl.uniform1f(u("uLineW"), n(adv.lineWidth, 1, 1, 8) / 800)
    gl.uniform1f(u("uSeam"), n(adv.seam, 40, 0, 100) / 100)
    gl.uniform1f(u("uSeed"), n(adv.seed, 0, 0, 100))
}

/* Soft colour blobs drifting under fixed fluted glass: each reed of uneven width re-samples
   the blob field magnified, offset and stretched vertically, with a glowing hairline per edge. */
const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uMouse;
uniform float uHover;
uniform vec3 uBg;
uniform vec3 uBase;
uniform vec3 uAccent;
uniform float uScale;
uniform vec3 uViolet;
uniform vec3 uTeal;
uniform vec3 uNavy;
uniform vec3 uBlue;
uniform vec3 uRed2;
uniform float uRefract;
uniform float uGlow;
uniform float uHoverAmt;
uniform float uGrain;
uniform float uVignette;
uniform float uCycle;
uniform float uDrift;
uniform float uSway;
uniform float uBlobSize;
uniform float uHot;
uniform float uWarm;
uniform float uGain;
uniform float uReed;
uniform float uJitter;
uniform float uMag;
uniform float uStretch;
uniform float uBend;
uniform float uLine;
uniform float uLineW;
uniform float uSeam;
uniform float uSeed;
out vec4 outColor;

const float CW = 0.5625; // one reference frame width, in units of stage height

float h11(float n) { return fract(sin(n * 127.1 + uSeed * 31.7) * 43758.5453); }
float g2(vec2 d, vec2 r) { vec2 q = d / max(r, vec2(1e-4)); return exp(-dot(q, q)); }
float sdt(float t, float T) { float x = t / max(T, 1e-3); return (x - floor(x + 0.5)) * T; }
float env(float s, float a, float b) { return 1.0 - smoothstep(a, b, abs(s)); }

vec3 drifter(vec2 lp, float t, float x, float off, vec3 col, float amp, vec2 r) {
    float f = fract(t * uDrift / 1.8 + off);
    vec2 c = vec2((x + 0.02 * uSway * sin(t * 0.7 + off * 6.2831853)) * CW, f * 1.8 - 0.4);
    float fade = smoothstep(0.0, 0.08, f) * (1.0 - smoothstep(0.92, 1.0, f));
    return col * amp * fade * g2(lp - c, r);
}

vec3 cellField(vec2 p, float j, float t, float T) {
    float k = T / 5.1;
    float hj = h11(j * 7.3 + 1.0);
    float hk = h11(j * 3.1 + 5.0);
    float to = t + (hj - 0.5) * 0.5 * T * step(0.5, abs(j - 1.0));
    vec2 lp = p - vec2(j * CW, (hk - 0.5) * 0.08);
    float S = uBlobSize;
    float slow = to / (3.0 * T) * 6.2831853;
    float s = sdt(to, T);
    vec3 F = vec3(0.0);
    // big red, upper left, always present
    vec2 c = vec2((0.21 + 0.03 * uSway * sin(slow + hj * 6.28)) * CW, 0.27 + 0.08 * uSway * sin(slow + 1.3));
    F += uBase * (0.85 + 0.15 * cos(slow * 2.0)) * g2(lp - c, vec2(0.075, 0.17) * S);
    // cyan column at the peak
    c = vec2(0.40 * CW, 0.59 + 0.04 * s / k);
    F += uAccent * 1.15 * env(s, 0.3 * k, 1.1 * k) * g2(lp - c, vec2(0.032, 0.12) * S);
    // teal diagonal smear, top right
    float st = s + 0.3 * k;
    c = vec2(0.80 * CW, 0.06 + 0.05 * st / k);
    vec2 d = mat2(0.82, 0.57, -0.57, 0.82) * (lp - c);
    F += uTeal * 0.8 * env(st, 0.4 * k, 1.4 * k) * g2(d, vec2(0.035, 0.12) * S);
    // hot spot: stacked red that tone-maps to orange/yellow
    float sh = s - 0.15 * k;
    float eh = env(sh, 0.15 * k, 0.65 * k);
    c = vec2(0.60 * CW, 0.75 - 0.13 * sh / k);
    F += uBase * eh * (uHot * g2(lp - c, vec2(0.022, 0.055) * S) + 0.6 * g2(lp - c, vec2(0.045, 0.1) * S));
    // magenta, falls fast through the centre reeds before the peak
    float sm = s + 0.6 * k;
    vec3 mgc = clamp(vec3(uViolet.r * 1.7, uViolet.g * 0.2, uViolet.b * 0.95), 0.0, 1.0);
    c = vec2(0.42 * CW, 0.70 + 0.7 * sm / k);
    F += mgc * 1.1 * env(sm, 0.1 * k, 0.55 * k) * g2(lp - c, vec2(0.03, 0.08) * S);
    // blue above it
    float sb = s + 0.5 * k;
    c = vec2(0.45 * CW, 0.38 + 0.3 * sb / k);
    F += uBlue * 0.9 * env(sb, 0.2 * k, 0.8 * k) * g2(lp - c, vec2(0.035, 0.12) * S);
    // violet pool at the bottom
    c = vec2(0.40 * CW, 0.97);
    F += uViolet * 0.5 * env(s, 0.2 * k, 0.9 * k) * g2(lp - c, vec2(0.04, 0.06) * S);
    // dim layer that always drifts down
    F += drifter(lp, to, 0.20, 0.30, uRed2, 0.7, vec2(0.05, 0.14) * S);
    F += drifter(lp, to, 0.32, 0.75, uNavy, 0.6, vec2(0.07, 0.13) * S);
    F += drifter(lp, to, 0.68, 0.05, uNavy, 0.5, vec2(0.06, 0.12) * S);
    F += drifter(lp, to, 0.74, 0.45, uTeal, 0.35, vec2(0.03, 0.08) * S);
    return F;
}

vec3 field(vec2 p, float t, float T) {
    float j0 = floor(p.x / CW);
    float fx = p.x / CW - j0;
    float jn = fx < 0.5 ? j0 - 1.0 : j0 + 1.0;
    return cellField(p, j0, t, T) + cellField(p, jn, t, T);
}

vec3 tone(vec3 c) {
    c.g += max(c.r - 0.9, 0.0) * uWarm;
    c.r += max(c.b - 1.0, 0.0) * 0.3;
    return 1.0 - exp(-max(c, vec3(0.0)) * uGain);
}

float bnd(float k, float c) { return c * (k + uJitter * 0.9 * (h11(k * 1.91 + 3.0) - 0.5)); }

void main() {
    float H = max(uRes.y, 1.0);
    vec2 q = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / H;
    float sc = max(uScale, 0.05);
    vec2 p = q / sc;
    float T = max(uCycle, 0.5);
    float t = uTime;

    // pointer: a light that sits behind the glass and bends the reeds near it
    vec2 mq = vec2(uMouse.x * uRes.x / H, 1.0 - uMouse.y) / sc;
    float hv = uHover * uHoverAmt;
    float md = length(p - mq);
    float near = hv * exp(-md * md / 0.03);

    // which reed
    float c = max(uReed, 0.004);
    float i = floor(p.x / c);
    if (p.x < bnd(i, c)) i -= 1.0;
    else if (p.x >= bnd(i + 1.0, c)) i += 1.0;
    float a = bnd(i, c);
    float e = bnd(i + 1.0, c);
    float w = max(e - a, 1e-4);
    float u = (p.x - a) / w - 0.5;
    float r1 = h11(i * 1.37 + 11.0);
    float r2 = h11(i * 2.71 + 23.0);
    float r3 = h11(i * 4.13 + 37.0);
    float r4 = h11(i * 5.9 + 41.0);
    float R = uRefract;
    float mg = max(0.1, mix(1.0, mix(0.6, uMag, r1), R) + near * 1.0);
    float bend = clamp(uBend * R * (r2 - 0.5) * 2.0, -0.45, 0.45);
    float uu = u + bend * u * (1.0 - 4.0 * u * u);
    float xs = a + w * 0.5 + uu * w * mg + (r3 - 0.5) * 0.06 * R;
    float v = max(0.15, mix(1.0, mix(uStretch, 1.0, r4 * 0.5), R));
    float yc = mix(0.3, 0.7, h11(i * 6.7 + 53.0));
    float ys = (p.y - yc) * v + yc + (h11(i * 8.3 + 61.0) - 0.5) * 0.12 * R;
    vec2 sp = vec2(xs, ys);

    vec3 F = field(sp, t, T);
    F += mix(uAccent, uViolet, 0.5) * 0.5 * hv * g2(sp - mq, vec2(0.06, 0.12));
    F *= uGlow * (1.0 + 0.5 * near);
    vec3 col = tone(F);

    // dark seam on each reed edge, then the hairline
    float deq = min(p.x - a, e - p.x) * sc;
    float lw = max(uLineW, 1e-4);
    col *= 1.0 - uSeam * exp(-pow(deq / (lw * 2.0), 2.0));
    if (deq < lw * 4.0) {
        float bidx = (p.x - a < e - p.x) ? i : i + 1.0;
        float bx = bnd(bidx, c);
        float ls = h11(bidx * 9.1 + 71.0);
        float strength = uLine * smoothstep(0.15, 0.6, ls) * (0.5 + ls);
        vec2 hp = vec2(bx + (h11(bidx * 3.3 + 83.0) - 0.5) * 0.12, (p.y - 0.5) * 0.35 + 0.5);
        vec3 HF = field(hp, t, T) * uGlow * 1.6;
        float kk = h11(bidx * 12.7 + 97.0);
        vec3 tint = kk < 0.45 ? uRed2 : (kk < 0.75 ? uBlue * 0.5 : uTeal * 0.6);
        float y0 = h11(bidx * 4.4 + 5.0) * 0.4;
        float y1 = 1.0 - h11(bidx * 6.6 + 9.0) * 0.35;
        float span = smoothstep(y0 - 0.1, y0 + 0.1, q.y) * (1.0 - smoothstep(y1 - 0.1, y1 + 0.1, q.y));
        vec3 lc = tone(HF + tint * 0.35 * span * uGlow);
        col += lc * strength * exp(-pow(deq / lw, 2.0));
    }

    col += uBg;
    vec2 uv = gl_FragCoord.xy / uRes;
    vec2 vd = (uv - 0.5) * vec2(uRes.x / H, 1.0);
    col *= 1.0 - uVignette * smoothstep(0.35, 1.0, length(vd) * 1.3);
    float gn = fract(sin(dot(gl_FragCoord.xy + fract(uTime * 7.0) * vec2(91.7, 47.3), vec2(12.9898, 78.233))) * 43758.5453);
    col += (gn - 0.5) * uGrain * 0.12;
    outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`

// ══ /EFFECT ═════════════════════════════════════════════════════════════════

export interface FieldSoftBlurredProps extends EffectProps {
    background?: string
    baseColor?: string
    accentColor?: string
    speed?: number
    scale?: number
    globalPointer?: boolean
    style?: CSSProperties
}

type Props = FieldSoftBlurredProps

function num(v: unknown, d: number): number {
    return typeof v === "number" && Number.isFinite(v) ? v : d
}

const VERT = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`

export default function FieldSoftBlurred(props: Props) {
    props = withMovedControls(props)
    const {
        background = "#010101",
        baseColor = "#E00000",
        accentColor = "#04E1EE",
        speed = 50,
        scale = 100,
        globalPointer = true,
        style,
    } = props
    void [baseColor, accentColor, speed, scale]
    const rootRef = useRef<HTMLDivElement>(null)
    const canvasRef = useRef<HTMLCanvasElement>(null)
    const propsRef = useRef(props)
    propsRef.current = props

    useEffect(() => {
        const root = rootRef.current
        const canvas = canvasRef.current
        if (!root || !canvas) return
        const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false })
        if (!gl) return
        const reduced = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches

        const sh = (type: number, src: string) => {
            const s = gl.createShader(type)!
            gl.shaderSource(s, src)
            gl.compileShader(s)
            if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error("FieldSoftBlurred shader:", gl.getShaderInfoLog(s))
            return s
        }
        const vsh = sh(gl.VERTEX_SHADER, VERT)
        const fsh = sh(gl.FRAGMENT_SHADER, FRAG)
        const prog = gl.createProgram()!
        gl.attachShader(prog, vsh)
        gl.attachShader(prog, fsh)
        gl.linkProgram(prog)
        gl.deleteShader(vsh)
        gl.deleteShader(fsh)
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
            console.error("FieldSoftBlurred link:", gl.getProgramInfoLog(prog))
            gl.deleteProgram(prog)
            return
        }
        gl.useProgram(prog)
        const buf = gl.createBuffer()
        gl.bindBuffer(gl.ARRAY_BUFFER, buf)
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
        const loc = gl.getAttribLocation(prog, "aPos")
        gl.enableVertexAttribArray(loc)
        gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
        const cache = new Map<string, WebGLUniformLocation | null>()
        const u = (name: string) => {
            if (!cache.has(name)) cache.set(name, gl.getUniformLocation(prog, name))
            return cache.get(name) ?? null
        }

        let W = 0
        let H = 0
        const resize = () => {
            W = root.offsetWidth
            H = root.offsetHeight
            const dpr = Math.min(window.devicePixelRatio || 1, 2)
            canvas.width = Math.max(1, Math.round(W * dpr))
            canvas.height = Math.max(1, Math.round(H * dpr))
        }
        const ro = new ResizeObserver(resize)
        ro.observe(root)
        resize()

        let mx = 0.5
        let my = 0.5
        let tx = 0.5
        let ty = 0.5
        let over = 0
        let hov = 0
        const onWindowMove = (e: PointerEvent) => {
            if (W <= 0 || H <= 0) return
            const rect = root.getBoundingClientRect()
            if (rect.width <= 0 || rect.height <= 0) return
            tx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
            ty = Math.max(0, Math.min(1, 1 - (e.clientY - rect.top) / rect.height))
            over = 1
        }
        const onCanvasMove = (e: PointerEvent) => {
            if (W <= 0 || H <= 0) return
            tx = e.offsetX / W
            ty = 1 - e.offsetY / H
            over = 1
        }
        const onLeave = () => {
            over = 0
        }

        if (globalPointer) {
            window.addEventListener("pointermove", onWindowMove, { passive: true })
            document.addEventListener("pointerleave", onLeave)
            window.addEventListener("blur", onLeave)
        } else {
            canvas.addEventListener("pointermove", onCanvasMove)
            canvas.addEventListener("pointerleave", onLeave)
        }

        let clock = 0
        let raf = 0
        let last = -1
        const frame = (now: number) => {
            raf = requestAnimationFrame(frame)
            const dt = last < 0 ? 0 : Math.min((now - last) / 1000, 1 / 20)
            last = now
            const p = propsRef.current
            clock = (clock + dt * (Math.max(0, Math.min(100, num(p.speed, 50))) / 50) * (reduced ? 0.25 : 1)) % 3600
            const k = 1 - Math.exp(-dt * 6)
            mx += (tx - mx) * k
            my += (ty - my) * k
            hov += (over - hov) * k
            const bg = parseColor(p.background, [0.03, 0.03, 0.04, 1])
            const base = parseColor(p.baseColor, [0.23, 0.18, 0.55, 1])
            const acc = parseColor(p.accentColor, [0.91, 0.42, 0.57, 1])
            gl.viewport(0, 0, canvas.width, canvas.height)
            gl.uniform2f(u("uRes"), canvas.width, canvas.height)
            gl.uniform1f(u("uTime"), clock)
            gl.uniform2f(u("uMouse"), mx, my)
            gl.uniform1f(u("uHover"), hov)
            gl.uniform3f(u("uBg"), bg[0], bg[1], bg[2])
            gl.uniform3f(u("uBase"), base[0], base[1], base[2])
            gl.uniform3f(u("uAccent"), acc[0], acc[1], acc[2])
            gl.uniform1f(u("uScale"), Math.max(10, Math.min(300, num(p.scale, 100))) / 100)
            effectUniforms(gl, u, p)
            gl.drawArrays(gl.TRIANGLES, 0, 3)
        }
        raf = requestAnimationFrame(frame)
        return () => {
            cancelAnimationFrame(raf)
            ro.disconnect()
            window.removeEventListener("pointermove", onWindowMove)
            document.removeEventListener("pointerleave", onLeave)
            window.removeEventListener("blur", onLeave)
            canvas.removeEventListener("pointermove", onCanvasMove)
            canvas.removeEventListener("pointerleave", onLeave)
            if (!gl.isContextLost()) {
                if (buf) gl.deleteBuffer(buf)
                gl.deleteProgram(prog)
            }
        }
    }, [globalPointer])

    return (
        <div
            ref={rootRef}
            style={{
                position: "relative",
                width: "100%",
                height: "100%",
                overflow: "hidden",
                background,
                ...style,
            }}
        >
            <canvas
                ref={canvasRef}
                style={{
                    position: "absolute",
                    inset: 0,
                    width: "100%",
                    height: "100%",
                    display: "block",
                }}
            />
        </div>
    )
}
