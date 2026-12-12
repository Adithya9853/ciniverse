/* eslint-disable */
// Sleepy Cube — Originkit

"use client"

/**
 * SleepyCube — a dark glass cube with a glowing face. It sleeps until the
 * pointer moves, then wakes, blinks and turns to watch the cursor. The
 * cursor paints a hidden grid of glyphs (× □ ▽ ○), and the cube refracts
 * that grid with strong RGB dispersion.
 *
 * Built after a screen recording (linkedin-video.mp4, 1152×720). There is no
 * source to port, so every number was measured from the video frame by frame:
 *  - grid: 32 px cells on a 720 px frame, anchored so the frame centre sits
 *    on a column boundary and a quarter cell into a row
 *  - glyphs: × 18 px, ○ 18 px, □ 16 px, ▽ 24×19 px, stroke ≈1.35 px,
 *    grey ≈220/255 (matched by ink per glyph against the clip)
 *  - trail: round brush, solid core with a ~1-cell glyph rim (8 cells
 *    across); each cell fades linearly in ≈1.9 s, through × → □ (0.13 s)
 *    → ▽ (0.2 s) → ○ (0.3 s) → gone
 *  - face: eyes 45×48 px, 39 px apart; mouth 14 px, 54 px below the eyes;
 *    asleep, eyes are 45 px dashes and the mouth a 54 px dash. Eyes open in
 *    ≈0.13 s, close in ≈0.33 s as the last glyph fades, and blink every
 *    1.5–4 s
 *  - glow: 255 core, ~90 at 4 px, ~40 at 12 px, ~12 at 24 px from a dash
 *  - cube: front face ≈240 px wide, rounded edges; turns toward the cursor as
 *    if looking at a point ≈0.6 H in front of it
 *
 * Shapes: rounded cube (the clip), sphere (face wraps its front as a decal,
 * glow on its surface) and rounded cylinder (face on its flat cap). Each has
 * an exact SDF and level-set hit, and compiles as its own program.
 *
 * Rendering: one WebGL2 canvas. Pass 1 draws the glyph grid, scissored to the
 * live cells. Pass 2 draws a quad around the cube: an analytic rounded box,
 * refracted once per colour channel. Each channel traces to a plane behind
 * the cube and re-evaluates the glyph field there, so the refraction stays
 * crisp with no scene texture to copy. The face and its bloom are analytic
 * (erf-blurred rectangles), so there are no blur passes.
 */

import { useEffect, useRef, useState } from "react"

// ─── Types ──────────────────────────────────────────────────────────────────

export interface SleepyCubePlacement {
    x: number
    y: number
    angle: number
    tilt: number
}

export interface SleepyCubeAdvanced {
    ior: number
    dispersion: number
    thickness: number
    rounding: number
    fov: number
    stroke: number
    glow: number
    rim: number
    transmission: number
    blinkEvery: number
}

export type SleepyCubeShape = "cube" | "sphere" | "cylinder"

export interface SleepyCubeProps {
    /** Ground colour behind everything (CSS, so it costs no GPU fill). */
    background?: string
    /** Grid pitch in px at the 1152×720 reference frame. */
    cellSize?: number
    /** Colour of the glyph trail. */
    glyphColor?: string
    /** Cube size, % of the reference cube. */
    cubeSize?: number
    /** The glass body: rounded cube, sphere, or rounded cylinder (face on its cap). */
    shape?: SleepyCubeShape
    /** Colour of the eyes, mouth and their glow. */
    faceColor?: string
    placement?: Partial<SleepyCubePlacement>
    /** Brush radius on a 0–10 scale. */
    brushSize?: number
    /** Seconds for a freshly painted cell to fade out completely. */
    trailFade?: number
    /** How far the cube turns toward the cursor, 0–10. */
    look?: number
    /** How quickly the turn catches up, 0–10. */
    follow?: number
    /** On: falls asleep when the trail has faded. Off: always awake. */
    sleep?: boolean
    /** A ghost cursor wanders and paints whenever nobody is interacting. */
    autoplay?: boolean
    advanced?: Partial<SleepyCubeAdvanced>
    className?: string
    style?: React.CSSProperties
}

// ─── Defaults (one source of truth for signature and panel) ────────────────

const REF_W = 1152
const REF_H = 720
const REF_ASPECT = REF_W / REF_H

const SHAPE_INDEX: Record<SleepyCubeShape, number> = { cube: 0, sphere: 1, cylinder: 2 }

const DEFAULT_PLACEMENT: SleepyCubePlacement = { x: 0, y: 0, angle: 0, tilt: 0 }

const DEFAULT_ADVANCED: SleepyCubeAdvanced = {
    ior: 1.5,
    dispersion: 0.18,
    thickness: 2.15,
    rounding: 28,
    fov: 50,
    stroke: 1.35,
    glow: 1.12,
    rim: 0.42,
    transmission: 0.94,
    blinkEvery: 3,
}

const DEFAULTS = {
    background: "#000000",
    cellSize: 32,
    glyphColor: "#DCDCDC",
    cubeSize: 100,
    shape: "cube" as SleepyCubeShape,
    faceColor: "#FFFFFF",
    brushSize: 1.4,
    trailFade: 1.4,
    look: 5,
    follow: 5,
    sleep: true,
    autoplay: false,
}

// Glyph thresholds on a cell's remaining life (0–1), measured from the fade
// tail durations above at a linear 1.9 s decay.
const TH_O_T = 0.155
const TH_T_S = 0.26
const TH_S_X = 0.33
// Brush: life = (R − d) / BRUSH_SOFT, so the × core ends one cell inside R
// and the rim of mixed glyphs is about one cell wide, as in the clip.
const BRUSH_SOFT = 3
// Face layout in front-face units (1 = half the face = 130 px at reference).
const EYE_X = 0.327
const EYE_HW = 0.173
const EYE_HH_OPEN = 0.185
const LINE_HH = 0.0115
const EYE_Y = 0.008
const MOUTH_Y = -0.396
const MOUTH_SLEEP_HW = 0.208
const MOUTH_AWAKE_H = 0.054
// Front face of the default cube = 260 px of a 720 px frame (side-face
// widths in the turned frames).
const FACE_SHARE = 260 / 720
// Gaze target sits this far in front of the cube, in reference px.
const LOOK_DIST_PX = 423

// ─── Helpers ────────────────────────────────────────────────────────────────

const colorCache = new Map<string, [number, number, number, number]>()
function parseColor(c: string): [number, number, number, number] {
    const hit = colorCache.get(c)
    if (hit) return hit
    let out: [number, number, number, number] = [1, 1, 1, 1]
    const s = c.trim()
    const hex = /^#([0-9a-f]{3,8})$/i.exec(s)
    if (hex) {
        let h = hex[1]
        if (h.length === 3 || h.length === 4) h = h.split("").map((ch) => ch + ch).join("")
        const n = parseInt(h.slice(0, 6), 16)
        const a = h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1
        out = [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, a]
    } else {
        const m = /rgba?\(([^)]+)\)/i.exec(s)
        if (m) {
            const p = m[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat)
            out = [(p[0] ?? 255) / 255, (p[1] ?? 255) / 255, (p[2] ?? 255) / 255, p[3] ?? 1]
        }
    }
    if (colorCache.size > 64) colorCache.clear()
    colorCache.set(c, out)
    return out
}

function hash2(i: number, j: number): number {
    let h = (i * 374761393 + j * 668265263) | 0
    h = Math.imul(h ^ (h >>> 13), 1274126177)
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

// ─── Shaders ────────────────────────────────────────────────────────────────

const VS_FULL = `#version 300 es
void main(){
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`

// Quad in layout px (x0,y0,x1,y1), y down.
const VS_QUAD = `#version 300 es
uniform vec4 uQuad;
uniform vec2 uView;
void main(){
  int i = gl_VertexID;
  vec2 c = vec2((i == 1 || i == 2 || i == 4) ? 1.0 : 0.0, (i == 2 || i == 4 || i == 5) ? 1.0 : 0.0);
  vec2 p = mix(uQuad.xy, uQuad.zw, c);
  gl_Position = vec4(p.x / uView.x * 2.0 - 1.0, 1.0 - p.y / uView.y * 2.0, 0.0, 1.0);
}`

const FIELD_GLSL = `
uniform highp sampler2D uCells;
uniform ivec2 uGrid;
uniform vec2 uOrigin;   // layout px of cell (0,0)'s corner
uniform float uPitch;   // layout px per cell
uniform float uHalfStroke;
uniform vec3 uTh;
uniform vec2 uView;     // layout size
uniform float uBuf;     // buffer px per layout px

float glyphD(vec2 q, float L){
  float P = uPitch;
  if (L >= uTh.z) {                       // ×
    vec2 a = abs(q);
    float t = clamp((a.x + a.y) * 0.5, 0.0, 0.266 * P);
    // the clip's diagonals carry ~2/3 the ink of the square: thinner stroke
    return length(a - vec2(t)) + 0.3 * uHalfStroke;
  } else if (L >= uTh.y) {                // □
    vec2 d = abs(q) - vec2(0.21 * P);
    return abs(length(max(d, 0.0)) + min(max(d.x, d.y), 0.0));
  } else if (L >= uTh.x) {                // ▽ (y down)
    // outline of an isosceles triangle, apex down: by symmetry one slanted
    // side and the base (same distance as three segments, cheaper)
    vec2 t = vec2(0.335 * P, 0.54 * P);           // half base, height
    vec2 pp = vec2(abs(q.x), 0.27 * P - q.y);      // apex at origin, base at y = t.y
    vec2 a = pp - t * clamp(dot(pp, t) / dot(t, t), 0.0, 1.0);
    vec2 b = pp - t * vec2(clamp(pp.x / t.x, 0.0, 1.0), 1.0);
    return sqrt(min(dot(a, a), dot(b, b))) + 0.15 * uHalfStroke;
  }
  return abs(length(q) - 0.24 * P);       // ○
}

// Coverage of the glyph stroke at layout point p, AA width aa (layout px).
float field(vec2 p, float aa){
  vec2 g = (p - uOrigin) / uPitch;
  ivec2 c = ivec2(floor(g));
  if (c.x < 0 || c.y < 0 || c.x >= uGrid.x || c.y >= uGrid.y) return 0.0;
  float L = texelFetch(uCells, c, 0).r;
  if (L < 0.003) return 0.0;
  vec2 q = (fract(g) - 0.5) * uPitch;
  float d = glyphD(q, L);
  // box-filtered stroke: the old 1-px ramp while aa <= the stroke, and the
  // true average ink when one pixel spans more (glass squeezing glyphs)
  float hi = min(d + 0.5 * aa, uHalfStroke), lo = max(d - 0.5 * aa, -uHalfStroke);
  return clamp((hi - lo) / aa, 0.0, 1.0);
}
vec2 fragLayout(){ return vec2(gl_FragCoord.x, uView.y * uBuf - gl_FragCoord.y) / uBuf; }
`

const FS_FIELD = `#version 300 es
precision highp float;
precision highp int;
${FIELD_GLSL}
uniform vec3 uGlyphCol;
out vec4 o;
void main(){
  float c = field(fragLayout(), 1.0 / uBuf);
  o = vec4(uGlyphCol * c, c);
}`

const GLOW_GLSL = `
float erf_(float x){
  float a = abs(x), t = 1.0 / (1.0 + 0.3275911 * a);
  float y = 1.0 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * exp(-a * a);
  return sign(x) * y;
}
float blurRect(vec2 p, vec2 hs, float s){
  float k = 0.70710678 / s;
  return 0.25 * (erf_((p.x + hs.x) * k) - erf_((p.x - hs.x) * k)) * (erf_((p.y + hs.y) * k) - erf_((p.y - hs.y) * k));
}
// A box blurred by a Gaussian much wider than itself is itself a Gaussian of
// variance sigma^2 + a^2/3 (centre value within 1% of the erf form for the
// two wide terms here); one exp instead of four erfs.
float wideBlur(vec2 d, vec2 hs, float s){
  vec2 v = vec2(s * s) + hs * hs / 3.0;
  return (4.0 * hs.x * hs.y) / (6.2831853 * sqrt(v.x * v.y)) * exp(-0.5 * dot(d * d, 1.0 / v));
}
// Four Gaussians fitted (NNLS) to the clip's glow profiles round an open eye
// and a sleeping dash: sigma 3, 10, 25, 60 px at 130 px per face unit.
float bloom(vec2 p, vec2 c, vec2 hs){
  vec2 d = p - c;
  float g = 0.462 * wideBlur(d, hs, 0.1923) + 1.374 * wideBlur(d, hs, 0.4615);
  // the two narrow terms vanish 4 sigma past the shape: skip them there
  vec2 ad = abs(d) - hs;
  if (max(ad.x, ad.y) < 0.31) g += 0.887 * blurRect(d, hs, 0.0231) + 0.585 * blurRect(d, hs, 0.0769);
  return g;
}
`

// Glow baked in face space (it depends on the eye/mouth shapes, never on
// the pose): rebuilt only when the face changes, so a turning cube pays one
// texture read per pixel. 16-bit fixed point split over R and G (bilinear
// filtering stays linear), stored / 4.
const GLOW_SPAN = 1.8
const GLOW_RES = 512
const FS_GLOW = `#version 300 es
precision highp float;
${GLOW_GLSL}
uniform float uEyeH;
uniform vec2 uMouth;
out vec4 o;
void main(){
  vec2 uv = (gl_FragCoord.xy / float(GLOW_RES) * 2.0 - 1.0) * GLOW_SPAN;
  vec2 eh = vec2(EYE_HW, uEyeH);
  float v = bloom(uv, vec2(-EYE_X, EYE_Y), eh) + bloom(uv, vec2(EYE_X, EYE_Y), eh) + bloom(uv, vec2(0.0, MOUTH_Y), uMouth);
  float e = clamp(v * 0.25, 0.0, 1.0) * 255.0;
  o = vec4(floor(e) / 255.0, fract(e), 0.0, 1.0);
}`
    .replace(/GLOW_RES/g, GLOW_RES.toFixed(1))
    .replace(/GLOW_SPAN/g, GLOW_SPAN.toFixed(3))
    .replace(/EYE_X/g, EYE_X.toFixed(4))
    .replace(/EYE_HW/g, EYE_HW.toFixed(4))
    .replace(/EYE_Y/g, EYE_Y.toFixed(4))
    .replace(/MOUTH_Y/g, MOUTH_Y.toFixed(4))

const FS_CUBE = `#version 300 es
#define SHAPE SHAPE_ID
precision highp float;
precision highp int;
${FIELD_GLSL}
uniform vec3 uGlyphCol;
uniform vec3 uFaceCol;
uniform mat3 uRot;        // cube local -> camera space
uniform vec2 uCenter;     // cube centre on screen, layout px
uniform vec2 uRoll;       // cos, sin of placement angle
uniform float uFocal;     // layout px
uniform float uCamZ;      // camera distance from cube centre
uniform float uH;         // half size
uniform float uR;         // edge radius
uniform vec3 uIor;        // per channel
uniform float uThick;     // transmission path length, world units
uniform float uTrans;
uniform float uRim;
uniform float uGlow;
uniform sampler2D uGlowTex;
uniform float uEyeH;      // eye half height (face units)
uniform vec2 uMouth;      // mouth half size (face units)
uniform float uScaleS;    // S / 720
out vec4 o;

float sdRB(vec3 p){
  vec3 q = abs(p) - vec3(uH - uR);
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - uR;
}
vec2 slab(vec3 ro, vec3 rd, float h){
  vec3 inv = 1.0 / mix(rd, vec3(1e-7), lessThan(abs(rd), vec3(1e-7)));
  vec3 t0 = (-vec3(h) - ro) * inv, t1 = (vec3(h) - ro) * inv;
  vec3 mn = min(t0, t1), mx = max(t0, t1);
  return vec2(max(mn.x, max(mn.y, mn.z)), min(mx.x, min(mx.y, mx.z)));
}
vec3 nRB(vec3 p){
  vec3 q = abs(p) - vec3(uH - uR);
  vec3 w = max(q, 0.0);
  if (dot(w, w) > 1e-12) return sign(p) * w / length(w);
  if (q.x > q.y && q.x > q.z) return vec3(sign(p.x), 0.0, 0.0);
  if (q.y > q.z) return vec3(0.0, sign(p.y), 0.0);
  return vec3(0.0, 0.0, sign(p.z));
}
// Exact ray / rounded-box intersection (after Inigo Quilez's
// roundedboxIntersect): bounding box, then flat faces, edge cylinders and
// corner spheres in the first octant. Replaces a 24-step sphere trace that
// gave up at grazing angles and left gaps along the silhouette.
// rad may differ from uR: the SDF level set at -d (+d) of a rounded box is
// the same inner box with radius uR - d (uR + d), so this also tests
// "within d of the surface" exactly.
float rbHit(vec3 ro, vec3 rd, float rad){
  vec3 size = vec3(uH - uR);
  vec3 m = 1.0 / mix(rd, vec3(1e-7), lessThan(abs(rd), vec3(1e-7)));
  vec3 n = m * ro;
  vec3 k = abs(m) * (size + rad);
  vec3 t1 = -n - k, t2 = -n + k;
  float tN = max(max(t1.x, t1.y), t1.z);
  float tF = min(min(t2.x, t2.y), t2.z);
  if (tN > tF || tF < 0.0) return -1.0;
  float t = tN;
  vec3 pos = ro + t * rd;
  vec3 sg = sign(pos);
  ro *= sg; rd *= sg; pos *= sg;
  pos -= size;
  pos = max(pos.xyz, pos.yzx);
  if (min(min(pos.x, pos.y), pos.z) < 0.0) return t;
  vec3 oc = ro - size;
  vec3 dd = rd * rd, oo = oc * oc, od = oc * rd;
  float ra2 = rad * rad;
  t = 1e20;
  { float b = od.x + od.y + od.z; float c = oo.x + oo.y + oo.z - ra2; float h = b * b - c;
    if (h > 0.0) t = -b - sqrt(h); }
  { float a = dd.y + dd.z; float b = od.y + od.z; float c = oo.y + oo.z - ra2; float h = b * b - a * c;
    if (h > 0.0) { h = (-b - sqrt(h)) / a; if (h > 0.0 && h < t && abs(ro.x + rd.x * h) < size.x) t = h; } }
  { float a = dd.z + dd.x; float b = od.z + od.x; float c = oo.z + oo.x - ra2; float h = b * b - a * c;
    if (h > 0.0) { h = (-b - sqrt(h)) / a; if (h > 0.0 && h < t && abs(ro.y + rd.y * h) < size.y) t = h; } }
  { float a = dd.x + dd.y; float b = od.x + od.y; float c = oo.x + oo.y - ra2; float h = b * b - a * c;
    if (h > 0.0) { h = (-b - sqrt(h)) / a; if (h > 0.0 && h < t && abs(ro.z + rd.z * h) < size.z) t = h; } }
  return t > 1e19 ? -1.0 : t;
}
// ---- shape layer: exact SDF, normal and level-set hit per shape ----
// hitS(ro, rd, off) returns the entry of { sdS <= off }: off = 0 is the
// surface, -d / +d the surface shrunk / grown by d (used to find the band
// round the outline). Each shape compiles as its own program (SHAPE define)
// so no device runs the other shapes' code.
#if SHAPE == 1
// Sphere of radius uH: exact SDF, normal and quadratic hit.
float sdS(vec3 p){ return length(p) - uH; }
vec3 nS(vec3 p){ return p / max(length(p), 1e-6); }
float hitS(vec3 ro, vec3 rd, float off){
  float R = uH + off;
  float b = dot(ro, rd), c = dot(ro, ro) - R * R, h = b * b - c;
  if (h < 0.0) return -1.0;
  float t = -b - sqrt(h);
  return t > 0.0 ? t : -1.0;
}
#elif SHAPE == 2
// Rounded cylinder, axis toward the viewer (radius and half-length uH,
// edge radius uR): exact SDF. The hit is a sphere trace bounded by the box;
// grazing rays that a trace cannot settle all sit in the outline band,
// where the hit is re-solved exactly by bisection below.
float sdS(vec3 p){
  vec2 d = vec2(length(p.xy) - (uH - uR), abs(p.z) - (uH - uR));
  return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)) - uR;
}
vec3 nS(vec3 p){
  float l = length(p.xy);
  vec2 rad = l > 1e-6 ? p.xy / l : vec2(1.0, 0.0);
  vec2 d = vec2(l - (uH - uR), abs(p.z) - (uH - uR));
  vec2 w = max(d, 0.0);
  if (dot(w, w) > 1e-12) { w /= length(w); return vec3(rad * w.x, sign(p.z) * w.y); }
  return d.x > d.y ? vec3(rad, 0.0) : vec3(0.0, 0.0, sign(p.z));
}
float hitS(vec3 ro, vec3 rd, float off){
  vec2 sl = slab(ro, rd, uH + max(off, 0.0) + 1e-3 * uH);
  if (sl.x > sl.y || sl.y < 0.0) return -1.0;
  float t = max(sl.x, 0.0);
  for (int i = 0; i < 40; i++) {
    float d = sdS(ro + rd * t) - off;
    if (d < 2e-4 * uH) return t;
    t += d;
    if (t > sl.y) return -1.0;
  }
  return -1.0;
}
#else
// Rounded cube: exact analytic hit.
float sdS(vec3 p){ return sdRB(p); }
vec3 nS(vec3 p){ return nRB(p); }
float hitS(vec3 ro, vec3 rd, float off){ return rbHit(ro, rd, max(uR + off, 1e-4 * uH)); }
#endif

// camera-space point -> layout px
vec2 project(vec3 P){
  vec2 s = vec2(P.x, -P.y) * (uFocal / (uCamZ - P.z));
  s = vec2(uRoll.x * s.x - uRoll.y * s.y, uRoll.y * s.x + uRoll.x * s.y);
  return uCenter + s;
}
float rectMask(vec2 p, vec2 c, vec2 hs, vec2 fw){
  vec2 d = abs(p - c) - hs;
  vec2 m = clamp(0.5 - d / max(fw, 1e-5), 0.0, 1.0);
  return m.x * m.y;
}

vec3 sampleStudioEnv(vec3 d){
  float topSoft = smoothstep(0.28, 0.92, d.y) * smoothstep(-0.7, 0.45, d.z);
  float diagKey = exp(-pow((d.x * 0.72 - d.y * 0.68 + 0.12) * 3.6, 2.0)) * smoothstep(-0.35, 0.75, d.y + 0.35);
  float horizon = exp(-abs(d.y) * 4.8) * (0.45 + 0.55 * smoothstep(-0.15, 0.85, abs(d.x)));
  float lowerFill = smoothstep(-0.15, -0.85, d.y) * 0.24;
  vec3 env = vec3(0.035, 0.044, 0.064);
  env += vec3(0.88, 0.93, 1.00) * (topSoft * 0.56);
  env += vec3(0.96, 0.98, 1.00) * (diagKey * 0.46);
  env += vec3(0.62, 0.78, 0.98) * (horizon * 0.38);
  env += vec3(0.34, 0.42, 0.58) * lowerFill;
  return env;
}

void main(){
  vec2 p = fragLayout();
  float aa = 1.0 / uBuf;
  // direct glyph field under the quad (the cube replaces it where it covers)
  float direct;

  // ray in camera space (undo placement roll)
  vec2 s = p - uCenter;
  s = vec2(uRoll.x * s.x + uRoll.y * s.y, -uRoll.y * s.x + uRoll.x * s.y);
  vec3 rdC = normalize(vec3(s.x, -s.y, -uFocal));
  vec3 roC = vec3(0.0, 0.0, uCamZ);
  mat3 inv = transpose(uRot);
  vec3 ro = inv * roC, rd = inv * rdC;

  // face plane (local z = h), in uniform control flow for derivatives
  float tf = (uH - ro.z) / (abs(rd.z) < 1e-6 ? -1e-6 : rd.z);
  vec2 fuv = (ro.xy + rd.xy * tf) / uH;
  float facing = clamp(-rd.z * 4.0, 0.0, 1.0) * step(0.0, tf);

  // ---- hit the shape (exact) ----
  float th = hitS(ro, rd, 0.0);
  // Signed screen distance to the silhouette, in device px: the deepest the
  // ray dips into the box (min of the exact SDF along it, a convex function,
  // found by golden-section search) over the size of a pixel at that depth.
  // At the outline the SDF changes 1:1 with a sideways step, so this is the
  // true distance there: it gives an exact, even anti-aliased edge and a rim
  // line of constant width all the way round, whatever the faces' angles.
  // Only a ~3 px band round the outline needs the search: two exact tests
  // against the box grown and shrunk by 3 px settle every other pixel.
  float sPx = 1e4, tStar = 0.0, sdMin = 1e4;
  vec2 sl = slab(ro, rd, 1.06 * uH);
  bool nearBox = sl.x < sl.y && sl.y > 0.0;
  float band = 3.0 * length(ro) / (uFocal * uBuf);
  bool deep = th > 0.0 && hitS(ro, rd, -band) > 0.0;
  bool far_ = th <= 0.0 && hitS(ro, rd, band) <= 0.0;
  if (deep) { sPx = -10.0; tStar = th; sdMin = -band; }
  if (nearBox && !deep && !far_) {
    float a = max(sl.x, 0.0), b = sl.y;
    float c = b - 0.618034 * (b - a), d = a + 0.618034 * (b - a);
    float a0 = a;
    float fc = sdS(ro + rd * c), fd = sdS(ro + rd * d);
    for (int i = 0; i < 12; i++) {
      if (fc < fd) { b = d; d = c; fd = fc; c = b - 0.618034 * (b - a); fc = sdS(ro + rd * c); }
      else         { a = c; c = d; fc = fd; d = a + 0.618034 * (b - a); fd = sdS(ro + rd * d); }
    }
    tStar = 0.5 * (a + b);
    sdMin = min(fc, fd);
    sPx = sdMin / max(tStar / (uFocal * uBuf), 1e-6);
    // the ray enters the shape: solve the entry exactly (the SDF falls
    // monotonically from the box entry to its minimum), so every shape's
    // edge pixels shade from the true surface point
    if (sdMin < 0.0 && th <= 0.0) {
      float lo = a0, hi = tStar;
      for (int i = 0; i < 14; i++) {
        float m = 0.5 * (lo + hi);
        if (sdS(ro + rd * m) > 0.0) lo = m; else hi = m;
      }
      th = hi;
    }
  }
  float cov = clamp(0.5 - sPx, 0.0, 1.0);
  vec3 srd = rd;
  // shading point: the exact hit, or (for edge pixels whose centre just
  // misses) the surface point nearest the ray, so the edge stays continuous
  vec3 pm = ro + rd * tStar;
  vec3 ph = th > 0.0 ? ro + rd * th : pm - nS(pm) * sdMin;
  if (far_) ph = ro + rd * max(-dot(ro, rd), 0.0);
  vec3 n = nS(ph);
  float cosi = clamp(-dot(srd, n), 0.0, 1.0);
  float iorMid = max(uIor.y, 1.05);
  float F0 = pow((iorMid - 1.0) / (iorMid + 1.0), 2.0);
  float F = mix(max(F0, 0.055), 1.0, pow(1.0 - cosi, 4.2));
#if SHAPE == 1
  // the sphere has no flat face: the eyes sit on its front as a decal,
  // projected straight along its axis, and fade before the limb
  float faceHit = th > 0.0 ? smoothstep(0.12, 0.3, n.z) : 0.0;
  vec2 duv = ph.xy / uH;
  float bevel = pow(1.0 - cosi, 2.2);
  float cornerFactor = 0.0;
#elif SHAPE == 2
  // cube and cylinder: the flat front face (or cap)
  float faceHit = th > 0.0 ? step(0.999, n.z) : 0.0;
  vec2 duv = fuv;
  vec2 cylD = vec2(max(length(ph.xy) - (uH - uR), 0.0), max(abs(ph.z) - (uH - uR), 0.0)) / max(uR, 1e-4);
  float bevel = smoothstep(0.02, 0.42, cylD.x * cylD.y);
  float cornerFactor = 0.0;
#else
  // cube and cylinder: the flat front face (or cap)
  float faceHit = th > 0.0 ? step(0.999, n.z) : 0.0;
  vec2 duv = fuv;
  vec3 edgeQ = max(abs(ph) - vec3(uH - uR), 0.0) / max(uR, 1e-4);
  float edgeMix = edgeQ.x * edgeQ.y + edgeQ.y * edgeQ.z + edgeQ.z * edgeQ.x;
  float bevel = smoothstep(0.02, 0.42, edgeMix);
  float cornerFactor = smoothstep(0.45, 0.88, edgeMix);
#endif
  vec2 dfw = fwidth(duv);
  vec3 phC = uRot * ph, nC = uRot * n, sdC = uRot * srd;
  vec2 q1 = vec2(0.0);
  if (nearBox) q1 = project(phC + refract(sdC, nC, 1.0 / iorMid) * uThick);
  float sq = min(length(fwidth(q1)), 0.45 * uPitch);
  vec3 cube = vec3(0.0); float cubeA = 0.0;
  float crystalBodyA = 0.0;
  if (cov > 0.0) {
    vec2 q0 = project(phC + refract(sdC, nC, 1.0 / uIor.x) * uThick);
    vec2 q2 = project(phC + refract(sdC, nC, 1.0 / uIor.z) * uThick);
    vec3 trans = vec3(
      field(q0, max(max(aa, 2.2 * uScaleS), sq)),
      field(q1, max(max(aa, 1.0 * uScaleS), sq)),
      field(q2, max(max(aa, 3.0 * uScaleS), sq))) * uGlyphCol;

    // Optical thickness along refracted ray inside the glass volume
    vec3 refrLocal = refract(rd, n, 1.0 / iorMid);
    vec2 innerSlab = slab(ph + refrLocal * (1e-3 * uH), refrLocal, uH);
    float pathNorm = clamp(max(innerSlab.y, 0.0) / max(2.0 * uH, 1e-4), 0.15, 1.35);

    // Studio environment reflections with subtle prismatic RGB dispersion on bevels
    vec3 dispAxis = normalize(vec3(nC.y - nC.x * 0.35, -nC.x, 0.25) + vec3(1e-4));
    float dispAmt = (uIor.z - uIor.x) * (0.045 + 0.13 * bevel);
    vec3 envRefl = vec3(
      sampleStudioEnv(reflect(sdC, normalize(nC + dispAxis * dispAmt))).r,
      sampleStudioEnv(reflect(sdC, nC)).g,
      sampleStudioEnv(reflect(sdC, normalize(nC - dispAxis * dispAmt))).b
    );

    // Directional studio key + kicker specular highlights
    vec3 viewC = -sdC;
    vec3 keyDir = normalize(vec3(-0.52, 0.72, 0.46));
    vec3 kickDir = normalize(vec3(0.66, -0.32, 0.48));
    vec3 hKey = normalize(keyDir + viewC);
    vec3 hKick = normalize(kickDir + viewC);
    float specKey = pow(max(dot(nC, hKey), 0.0), 84.0) * 0.85 + pow(max(dot(nC, hKey), 0.0), 16.0) * 0.14;
    float specKick = pow(max(dot(nC, hKick), 0.0), 56.0) * 0.45;
    vec3 specCol = vec3(0.96, 0.98, 1.0) * specKey + vec3(0.70, 0.84, 1.0) * specKick;

    // Luminous crystal silhouette rim, inner glass-wall thickness line, and rounded bevel highlights
    float cssIn = -sPx / max(uBuf, 1.0);
    float rl = (cssIn - 0.85) / 0.85;
    float outerRim = exp(-rl * rl);
    float rlInner = (cssIn - 3.6) / 1.7;
    float wallEdge = exp(-rlInner * rlInner) * (0.28 + 0.42 * bevel);
    float edgeGlint = bevel * (0.24 + 0.76 * pow(1.0 - cosi, 1.35)) * (1.0 + 0.35 * cornerFactor);
    vec3 prismTint = mix(vec3(0.84, 0.91, 1.0), vec3(0.96, 0.98, 1.0), cosi);
    vec3 edgeLight =
      vec3(outerRim * (uRim * 1.15 + 0.24)) * prismTint +
      vec3(wallEdge * 0.32) * vec3(0.76, 0.88, 1.0) +
      vec3(edgeGlint * 0.38) * mix(vec3(0.72, 0.84, 1.0), envRefl + 0.35, 0.65);

    // Subtle internal glass depth glow (no solid neon blowout)
    float coreRadial = exp(-dot(ph.xy / max(uH, 1e-4), ph.xy / max(uH, 1e-4)) * 1.35);
    float innerDepth = (0.030 + 0.036 * coreRadial) * (0.75 + 0.25 * pathNorm) + 0.042 * (1.0 - cosi) * pathNorm;
    vec3 innerGlow = mix(vec3(0.54, 0.70, 0.92), uFaceCol, 0.45) * innerDepth;

    // Smoked optical crystal body opacity: preserves visibility of animated background code while ensuring strong foreground contrast
    crystalBodyA = clamp(0.26 + 0.10 * pathNorm + 0.38 * F + 0.22 * bevel, 0.26, 0.84);
    vec3 glassTint = vec3(0.018, 0.025, 0.038) * crystalBodyA;

    cube =
      glassTint +
      trans * (1.0 - F * 0.65) * uTrans +
      envRefl * (F * 0.92 + 0.05) +
      specCol * (0.40 + 0.60 * bevel + 0.35 * F) +
      edgeLight +
      innerGlow;

    float lightAlpha = max(cube.r, max(cube.g, cube.b));
    cubeA = clamp(max(crystalBodyA, lightAlpha), 0.0, 1.0);
    cube = min(cube, vec3(cubeA));
  }
  if (cov < 1.0) direct = field(p, aa); else direct = 0.0;

  vec3 col = mix(uGlyphCol * direct, cube, cov);
  float alpha = mix(direct, cubeA, cov);

  // ---- face ----
  vec2 eL = vec2(-EYE_X, EYE_Y), eR = vec2(EYE_X, EYE_Y), mc = vec2(0.0, MOUTH_Y);
  vec2 eh = vec2(EYE_HW, uEyeH);
  float face = 0.0;
  if (faceHit > 0.0) {
    face = faceHit * max(rectMask(duv, eL, eh, dfw), max(rectMask(duv, eR, eh, dfw), rectMask(duv, mc, uMouth, dfw)));
  }
#if SHAPE == 1
  vec3 pcl = ro + rd * max(-dot(ro, rd), 0.0);
  float dcl = length(pcl);
  vec3 limb = pcl / max(dcl, 1e-6) * uH;
  vec2 guv = th > 0.0 ? ph.xy / uH : limb.xy / uH;
  float gzf = th > 0.0 ? n.z : limb.z / uH;
  float gw = smoothstep(-0.05, 0.25, gzf) * (th > 0.0 ? 1.0 : exp(-max(dcl - uH, 0.0) / (0.22 * uH)));
  float glod = th > 0.0 ? 0.0 : clamp((dcl - uH) / (0.035 * uH), 0.0, 5.0);
#else
  vec2 guv = fuv; float gw = facing; float glod = 0.0;
#endif
  vec2 gt = guv / (2.0 * GLOW_SPAN) + 0.5;
  vec4 gs = textureLod(uGlowTex, gt, glod);
  vec2 ge = smoothstep(0.0, 0.04, gt) * smoothstep(0.0, 0.04, 1.0 - gt);
  float glow = (gs.r + gs.g / 255.0) * 4.0 * ge.x * ge.y * uGlow * gw;
  // Subtle optical contrast cushion inside the glass around the eyes/mouth so bright moving code never washes out expressions
  float faceContrast = cov * clamp(glow * 0.42, 0.0, 0.22);
  col *= (1.0 - faceContrast * (1.0 - face));
  alpha = clamp(alpha + faceContrast * 0.72, 0.0, 1.0);
  vec3 light = uFaceCol * (face * 1.06 + glow * 1.18);
  col = col * (1.0 - face) + light;
  alpha = max(alpha, clamp(max(light.r, max(light.g, light.b)), 0.0, 1.0));
  col = min(col, vec3(alpha));
  float dz = (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
  float lit = step(1.5 / 255.0, alpha);
  col = max(col + dz * lit, 0.0); alpha = max(alpha + dz * lit, 0.0);
  o = vec4(col, alpha);
}`
    .replace(/GLOW_SPAN/g, GLOW_SPAN.toFixed(3))
    .replace(/EYE_X/g, EYE_X.toFixed(4))
    .replace(/EYE_HW/g, EYE_HW.toFixed(4))
    .replace(/EYE_Y/g, EYE_Y.toFixed(4))
    .replace(/MOUTH_Y/g, MOUTH_Y.toFixed(4))

// ─── Component ──────────────────────────────────────────────────────────────

export default function SleepyCube(props: SleepyCubeProps) {
    const {
        background = DEFAULTS.background,
        cellSize = DEFAULTS.cellSize,
        glyphColor = DEFAULTS.glyphColor,
        cubeSize = DEFAULTS.cubeSize,
        shape = DEFAULTS.shape,
        faceColor = DEFAULTS.faceColor,
        placement,
        brushSize = DEFAULTS.brushSize,
        trailFade = DEFAULTS.trailFade,
        look = DEFAULTS.look,
        follow = DEFAULTS.follow,
        sleep = DEFAULTS.sleep,
        autoplay = DEFAULTS.autoplay,
        advanced,
        className,
        style,
    } = props

    const rootRef = useRef<HTMLDivElement>(null)
    const canvasRef = useRef<HTMLCanvasElement>(null)
    const [webglAvailable, setWebglAvailable] = useState(true)

    // Props merged at render; the loop reads this ref every frame (live).
    const cfg = {
        cellSize,
        glyphColor: parseColor(glyphColor),
        cubeSize,
        shape,
        faceColor: parseColor(faceColor),
        placement: { ...DEFAULT_PLACEMENT, ...placement },
        brushSize,
        trailFade,
        look,
        follow,
        sleep,
        autoplay,
        adv: { ...DEFAULT_ADVANCED, ...advanced },
    }
    const cfgRef = useRef(cfg)
    cfgRef.current = cfg
    const wakeRef = useRef<() => void>(() => {})

    // Any prop change wakes the loop for a redraw.
    useEffect(() => {
        wakeRef.current()
    })

    useEffect(() => {
        const root = rootRef.current
        const canvas = canvasRef.current
        if (!root || !canvas) return

        const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")

        // ── state ──
        let W = root.clientWidth || REF_W
        let H = root.clientHeight || REF_H
        let shown = 1
        let quality = 1
        let bufScale = 1
        let raf = 0
        let timer = 0
        let running = false
        let visible = document.visibilityState !== "hidden"
        let onScreen = true
        let lost = false

        // grid
        let cols = 0, rows = 0, pitch = 32, ox = 0, oy = 0
        let life = new Float32Array(0)
        let bytes = new Uint8Array(0)
        let jitter = new Float32Array(0)
        let gridDirty = true
        let liveCount = 0
        let liveBox = [0, 0, 0, 0]

        // pointer (layout px); null when outside
        let ptrClient: [number, number] | null = null
        let ptrMoved = false
        let ptr: [number, number] | null = null
        let lastStamp: [number, number] | null = null
        let lastInput = -1e9
        let rect = root.getBoundingClientRect()

        // gaze spring (yaw, pitch), radians
        const gz = { y: 0, p: 0, vy: 0, vp: 0 }
        let lookTarget: [number, number] = [0, 0]
        // face
        let awake = 0 // 0 asleep … 1 awake (eased)
        let awakeTarget = 0
        let blink = 0 // 0 open … 1 closed
        let blinkT = -1
        let nextBlink = 2
        let seed = 12345
        const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296

        let clock = 0
        let lastNow = 0
        let lastDraw = 0
        let cadence = 16.7
        let ghostT = 0
        let frameEma = 0
        let slowFor = 0
        let goodFor = 0
        let cadMin = 16.7
        let probeAt = -1
        let probeQ = 1
        let probeEma = 0
        let banUntil = 0
        let drawn = 0
        // draw-on-change: a frame is painted only when something visible moved
        let force = true
        const sig = [NaN, NaN, NaN, NaN]
        let prevPainted = false
        let nDiv = 1

        // ── GL ──
        let gl: WebGL2RenderingContext | null = null
        // GPU frame timer: the ladder steps down only when the GPU is the cost
        let timerExt: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null = null
        const pendingQ: WebGLQuery[] = []
        let gpuEma = 0
        let progField: WebGLProgram | null = null
        // one program per shape, compiled the first time that shape is drawn
        let shapeProgs: (WebGLProgram | null | undefined)[] = []
        const progFor = (i: number) => {
            if (shapeProgs[i] === undefined && gl) shapeProgs[i] = compile(gl, VS_QUAD, FS_CUBE.replace("SHAPE_ID", String(i)))
            return shapeProgs[i] ?? null
        }
        let progGlow: WebGLProgram | null = null
        let glowTex: WebGLTexture | null = null
        let glowFbo: WebGLFramebuffer | null = null
        const glowKey = [NaN, NaN, NaN]
        let tex: WebGLTexture | null = null
        let vao: WebGLVertexArrayObject | null = null
        const uni = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>()

        const compile = (g: WebGL2RenderingContext, vs: string, fs: string) => {
            const mk = (type: number, src: string) => {
                const s = g.createShader(type)
                if (!s) return null
                g.shaderSource(s, src)
                g.compileShader(s)
                if (!g.getShaderParameter(s, g.COMPILE_STATUS)) {
                    if (!g.isContextLost()) console.warn("SleepyCube shader:", g.getShaderInfoLog(s))
                    g.deleteShader(s)
                    return null
                }
                return s
            }
            const vsObj = mk(g.VERTEX_SHADER, vs)
            const fsObj = mk(g.FRAGMENT_SHADER, fs)
            if (!vsObj || !fsObj) {
                if (vsObj) g.deleteShader(vsObj)
                if (fsObj) g.deleteShader(fsObj)
                return null
            }
            const p = g.createProgram()
            if (!p) {
                g.deleteShader(vsObj)
                g.deleteShader(fsObj)
                return null
            }
            g.attachShader(p, vsObj)
            g.attachShader(p, fsObj)
            g.linkProgram(p)
            g.deleteShader(vsObj)
            g.deleteShader(fsObj)
            if (!g.getProgramParameter(p, g.LINK_STATUS)) {
                if (!g.isContextLost()) console.warn("SleepyCube link:", g.getProgramInfoLog(p))
                g.deleteProgram(p)
                return null
            }
            uni.set(p, new Map())
            return p
        }
        const U = (p: WebGLProgram, name: string) => {
            const m = uni.get(p)!
            if (!m.has(name)) m.set(name, gl!.getUniformLocation(p, name))
            return m.get(name)!
        }

        const disposeGL = () => {
            const g = gl
            if (!g || g.isContextLost()) return
            while (pendingQ.length) {
                const q = pendingQ.pop()
                if (q) g.deleteQuery(q)
            }
            if (progField) { g.deleteProgram(progField); progField = null }
            if (progGlow) { g.deleteProgram(progGlow); progGlow = null }
            for (let i = 0; i < shapeProgs.length; i++) {
                const sp = shapeProgs[i]
                if (sp) g.deleteProgram(sp)
            }
            shapeProgs = []
            if (glowTex) { g.deleteTexture(glowTex); glowTex = null }
            if (glowFbo) { g.deleteFramebuffer(glowFbo); glowFbo = null }
            if (tex) { g.deleteTexture(tex); tex = null }
            if (vao) { g.deleteVertexArray(vao); vao = null }
            uni.clear()
        }

        const initGL = () => {
            let g: WebGL2RenderingContext | null = null
            try {
                g = canvas.getContext("webgl2", {
                    alpha: true,
                    antialias: false,
                    premultipliedAlpha: true,
                    preserveDrawingBuffer: false,
                    powerPreference: "low-power",
                    depth: false,
                    stencil: false,
                })
            } catch {
                g = null
            }
            if (!g) return false
            gl = g
            timerExt = g.getExtension("EXT_disjoint_timer_query_webgl2")
            pendingQ.length = 0
            gpuEma = 0
            uni.clear()
            progField = compile(g, VS_FULL, FS_FIELD)
            shapeProgs = []
            const firstShape = progFor(SHAPE_INDEX[cfgRef.current.shape] ?? 0)
            progGlow = compile(g, VS_FULL, FS_GLOW)
            if (!progField || !firstShape || !progGlow) {
                disposeGL()
                gl = null
                return false
            }
            glowTex = g.createTexture()
            g.bindTexture(g.TEXTURE_2D, glowTex)
            g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, GLOW_RES, GLOW_RES, 0, g.RGBA, g.UNSIGNED_BYTE, null)
            g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR)
            g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR)
            g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE)
            g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE)
            g.generateMipmap(g.TEXTURE_2D)
            glowFbo = g.createFramebuffer()
            g.bindFramebuffer(g.FRAMEBUFFER, glowFbo)
            g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, glowTex, 0)
            g.bindFramebuffer(g.FRAMEBUFFER, null)
            glowKey[0] = NaN
            vao = g.createVertexArray()
            tex = g.createTexture()
            g.bindTexture(g.TEXTURE_2D, tex)
            g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.NEAREST)
            g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.NEAREST)
            g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE)
            g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE)
            g.pixelStorei(g.UNPACK_ALIGNMENT, 1)
            gridDirty = true
            texAlloc = [0, 0]
            return true
        }
        let texAlloc: [number, number] = [0, 0]

        // ── layout ──
        const unitS = () => Math.min(H, W / REF_ASPECT)
        const buildGrid = () => {
            const S = unitS()
            const p = Math.max(4, (cfgRef.current.cellSize / REF_H) * S)
            // Reference anchoring: frame centre on a column boundary, a quarter
            // cell into a row (1152/32 = 36 cols, 720/32 = 22.5 rows).
            const cx = W / 2, cy = H / 2
            const startX = cx - Math.ceil(cx / p) * p
            const startY = cy - 0.25 * p - Math.ceil((cy - 0.25 * p) / p) * p
            const nc = Math.ceil((W - startX) / p) + 1
            const nr = Math.ceil((H - startY) / p) + 1
            if (nc === cols && nr === rows && Math.abs(p - pitch) < 1e-6 && startX === ox && startY === oy) return
            const old = life, oc = cols, or_ = rows, oldOx = ox, oldOy = oy, oldP = pitch
            cols = nc; rows = nr; pitch = p; ox = startX; oy = startY
            life = new Float32Array(cols * rows)
            bytes = new Uint8Array(cols * rows)
            jitter = new Float32Array(cols * rows)
            for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) jitter[j * cols + i] = (hash2(i, j) - 0.5) * 0.12
            // carry the live trail across a resize by cell centre
            if (old.length && oldP > 0) {
                for (let j = 0; j < or_; j++) for (let i = 0; i < oc; i++) {
                    const v = old[j * oc + i]
                    if (v <= 0) continue
                    const x = oldOx + (i + 0.5) * oldP, y = oldOy + (j + 0.5) * oldP
                    const ni = Math.floor((x - ox) / pitch), nj = Math.floor((y - oy) / pitch)
                    if (ni >= 0 && nj >= 0 && ni < cols && nj < rows) life[nj * cols + ni] = Math.max(life[nj * cols + ni], v)
                }
            }
            gridDirty = true
        }

        const sizeCanvas = () => {
            const dpr = Math.min(window.devicePixelRatio || 1, 2)
            let sc = dpr * shown * quality
            const budget = 4.2e6
            if (W * H * sc * sc > budget) sc = Math.sqrt(budget / (W * H))
            const bw = Math.max(1, Math.round(W * sc)), bh = Math.max(1, Math.round(H * sc))
            if (canvas.width !== bw || canvas.height !== bh) {
                canvas.width = bw
                canvas.height = bh
                force = true
            }
            bufScale = bw / W
        }

        // ── trail ──
        const stamp = (ax: number, ay: number, bx: number, by: number) => {
            const c = cfgRef.current
            const R = 1.5 + 0.56 * Math.max(0, Math.min(10, c.brushSize))
            const gx0 = (ax - ox) / pitch, gy0 = (ay - oy) / pitch
            const gx1 = (bx - ox) / pitch, gy1 = (by - oy) / pitch
            const i0 = Math.max(0, Math.floor(Math.min(gx0, gx1) - R - 1))
            const i1 = Math.min(cols - 1, Math.ceil(Math.max(gx0, gx1) + R + 1))
            const j0 = Math.max(0, Math.floor(Math.min(gy0, gy1) - R - 1))
            const j1 = Math.min(rows - 1, Math.ceil(Math.max(gy0, gy1) + R + 1))
            const dx = gx1 - gx0, dy = gy1 - gy0
            const len2 = dx * dx + dy * dy
            for (let j = j0; j <= j1; j++) {
                for (let i = i0; i <= i1; i++) {
                    const px = i + 0.5 - gx0, py = j + 0.5 - gy0
                    const t = len2 > 1e-9 ? Math.max(0, Math.min(1, (px * dx + py * dy) / len2)) : 0
                    const ex = px - t * dx, ey = py - t * dy
                    const d = Math.sqrt(ex * ex + ey * ey)
                    if (d >= R) continue
                    const k = j * cols + i
                    const v = Math.min(1, (R - d) / BRUSH_SOFT + jitter[k])
                    if (v > life[k]) life[k] = v
                }
            }
        }

        const decay = (dt: number) => {
            const rate = dt / Math.max(0.1, cfgRef.current.trailFade)
            let n = 0
            let changed = false
            let x0 = cols, y0 = rows, x1 = -1, y1 = -1
            for (let j = 0; j < rows; j++) {
                const row = j * cols
                for (let i = 0; i < cols; i++) {
                    const k = row + i
                    let v = life[k]
                    if (v <= 0) {
                        if (bytes[k] !== 0) { bytes[k] = 0; changed = true }
                        continue
                    }
                    v -= rate
                    if (v < 0) v = 0
                    life[k] = v
                    // Upload the glyph class, not the life: the texture (and the
                    // frame) only changes when a cell actually changes shape.
                    // Bytes sit mid-band of the shader thresholds.
                    const cls = v >= TH_S_X ? 255 : v >= TH_T_S ? 75 : v >= TH_O_T ? 50 : v > 0.004 ? 20 : 0
                    if (bytes[k] !== cls) { bytes[k] = cls; changed = true }
                    if (cls > 0) {
                        n++
                        if (i < x0) x0 = i
                        if (i > x1) x1 = i
                        if (j < y0) y0 = j
                        if (j > y1) y1 = j
                    }
                }
            }
            if (changed) gridDirty = true
            liveCount = n
            liveBox = [x0, y0, x1, y1]
        }

        // ── pointer ──
        const toLayout = (cx: number, cy: number): [number, number] => [
            ((cx - rect.left) / Math.max(1, rect.width)) * W,
            ((cy - rect.top) / Math.max(1, rect.height)) * H,
        ]
        let lastClient = [NaN, NaN]
        const onMove = (e: PointerEvent) => {
            // Chrome re-sends moves at identical coordinates after layout.
            if (e.clientX === lastClient[0] && e.clientY === lastClient[1]) return
            lastClient = [e.clientX, e.clientY]
            ptrClient = [e.clientX, e.clientY]
            ptrMoved = true
            wake()
        }
        const onLeave = () => {
            ptrClient = null
            ptr = null
            lastStamp = null
            lastClient = [NaN, NaN]
        }
        root.addEventListener("pointermove", onMove)
        root.addEventListener("pointerdown", onMove)
        root.addEventListener("pointerleave", onLeave)
        root.addEventListener("pointercancel", onLeave)

        // ── simulation ──
        const step = (dt: number) => {
            const c = cfgRef.current
            const S = unitS()
            const pl = c.placement
            const centerX = W / 2 + (pl.x / 100) * W
            const centerY = H / 2 + (pl.y / 100) * H

            // pointer → stamps
            if (ptrClient && ptrMoved) {
                // One rect read per frame while the pointer moves: a preview's
                // scale changes with no resize or scroll event, and a stale
                // rect misplaced the brush and left whole rows unpainted.
                rect = root.getBoundingClientRect()
                const ns = Math.max(1, Math.min(2, rect.width / W))
                if (Math.abs(ns - shown) / shown > 0.05) { shown = ns; sizeCanvas() }
                ptr = toLayout(ptrClient[0], ptrClient[1])
                if (lastStamp) stamp(lastStamp[0], lastStamp[1], ptr[0], ptr[1])
                else stamp(ptr[0], ptr[1], ptr[0], ptr[1])
                lastStamp = ptr
                lastInput = clock
                ptrMoved = false
            }

            // ghost cursor
            const ghost = c.autoplay && !(reduced && reduced.matches) && clock - lastInput > 2.5
            if (ghost) {
                ghostT += dt
                const t = ghostT
                const gx = W / 2 + S * REF_ASPECT * 0.36 * (Math.sin(t * 0.61) * 0.8 + Math.sin(t * 1.37 + 1.3) * 0.2)
                const gy = H / 2 + S * 0.34 * (Math.sin(t * 0.83 + 0.6) * 0.75 + Math.sin(t * 1.91) * 0.25)
                const g: [number, number] = [gx, gy]
                if (lastStamp && !ptrClient) stamp(lastStamp[0], lastStamp[1], gx, gy)
                else stamp(gx, gy, gx, gy)
                if (!ptrClient) lastStamp = g
                ptr = g
            }

            decay(dt)

            // wake / sleep
            const active = liveCount > 0 || clock - lastInput < 0.2 || ghost
            awakeTarget = !c.sleep || active ? 1 : 0
            if (awake < awakeTarget) awake = Math.min(1, awake + dt / 0.13)
            else if (awake > awakeTarget) awake = Math.max(0, awake - dt / 0.33)

            // blink
            const rm = reduced && reduced.matches
            if (awake >= 1 && !rm) {
                if (blinkT < 0) {
                    nextBlink -= dt
                    if (nextBlink <= 0) blinkT = 0
                }
                if (blinkT >= 0) {
                    blinkT += dt
                    const T = blinkT
                    blink = T < 0.07 ? T / 0.07 : Math.max(0, 1 - (T - 0.07) / 0.1)
                    if (T >= 0.17) {
                        blinkT = -1
                        blink = 0
                        nextBlink = c.adv.blinkEvery * (0.5 + rnd() * 0.9)
                    }
                }
            } else {
                blink = 0
                blinkT = -1
            }

            // gaze target
            const fov = (c.adv.fov * Math.PI) / 180
            const focal = S / (2 * Math.tan(fov / 2))
            const camZ = 1 + 1 / (FACE_SHARE * Math.tan(fov / 2)) // keeps the reference face width at any fov
            const lookK = Math.max(0, c.look) / 5
            if (awakeTarget > 0 && ptr) {
                let dx = ptr[0] - centerX, dy = ptr[1] - centerY
                const a = (pl.angle * Math.PI) / 180
                const ca = Math.cos(a), sa = Math.sin(a)
                const rx = ca * dx + sa * dy, ry = -sa * dx + ca * dy
                dx = rx; dy = ry
                // px at the cube's plane → world units
                const toWorld = camZ / focal
                const D = (LOOK_DIST_PX / REF_H) * S * toWorld
                lookTarget = [Math.atan2(dx * toWorld * lookK, D), Math.atan2(-dy * toWorld * lookK, D)]
            } else if (awakeTarget === 0) {
                lookTarget = [0, 0]
            }

            // critically damped spring, 4 ms substeps
            // asleep: drift home slowly (the clip barely moves once the eyes shut)
            // Follow 5 settles a turn to 90% in ~0.15 s (was ~0.33 s, read as lag)
            const omega = awakeTarget > 0 ? 6 + 4 * Math.max(0, Math.min(10, c.follow)) : 3.5
            let rem = dt
            while (rem > 1e-6) {
                const h = Math.min(0.004, rem)
                rem -= h
                const ay = omega * omega * (lookTarget[0] - gz.y) - 2 * omega * gz.vy
                const ap = omega * omega * (lookTarget[1] - gz.p) - 2 * omega * gz.vp
                gz.vy += ay * h; gz.vp += ap * h
                gz.y += gz.vy * h; gz.p += gz.vp * h
            }
            if (Math.abs(lookTarget[0] - gz.y) < 4e-4 && Math.abs(gz.vy) < 4e-3 && Math.abs(lookTarget[1] - gz.p) < 4e-4 && Math.abs(gz.vp) < 4e-3) {
                gz.y = lookTarget[0]; gz.p = lookTarget[1]; gz.vy = 0; gz.vp = 0
            }
        }

        const busy = () =>
            liveCount > 0 ||
            awake !== awakeTarget ||
            blinkT >= 0 ||
            gz.vy !== 0 || gz.vp !== 0 ||
            gz.y !== lookTarget[0] || gz.p !== lookTarget[1] ||
            ptrMoved ||
            (cfgRef.current.autoplay && !(reduced && reduced.matches))

        // ── draw ──
        const rot = new Float32Array(9)
        const project = (x: number, y: number, z: number, f: number, camZ: number, cx: number, cy: number, ca: number, sa: number): [number, number] => {
            const k = f / (camZ - z)
            const sx = x * k, sy = -y * k
            return [cx + ca * sx - sa * sy, cy + sa * sx + ca * sy]
        }

        const draw = () => {
            const progCube = gl ? progFor(SHAPE_INDEX[cfgRef.current.shape] ?? 0) : null
            if (!gl || !progField || !progCube || !progGlow || lost) return
            const g = gl
            const c = cfgRef.current
            const S = unitS()
            const pl = c.placement
            const adv = c.adv

            if (gridDirty) {
                g.bindTexture(g.TEXTURE_2D, tex)
                if (texAlloc[0] !== cols || texAlloc[1] !== rows) {
                    g.texImage2D(g.TEXTURE_2D, 0, g.R8, cols, rows, 0, g.RED, g.UNSIGNED_BYTE, bytes)
                    texAlloc = [cols, rows]
                } else {
                    g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, cols, rows, g.RED, g.UNSIGNED_BYTE, bytes)
                }
                gridDirty = false
            }

            // face shape → re-bake the glow only when it changed
            const open = awake * (1 - blink)
            const eyeH = LINE_HH + (EYE_HH_OPEN - LINE_HH) * open
            const mouthW = MOUTH_SLEEP_HW + (MOUTH_AWAKE_H - MOUTH_SLEEP_HW) * awake
            const mouthH = LINE_HH + (MOUTH_AWAKE_H - LINE_HH) * awake
            g.disable(g.BLEND)
            g.disable(g.SCISSOR_TEST)
            g.bindVertexArray(vao)
            if (eyeH !== glowKey[0] || mouthW !== glowKey[1] || mouthH !== glowKey[2]) {
                g.bindFramebuffer(g.FRAMEBUFFER, glowFbo)
                g.viewport(0, 0, GLOW_RES, GLOW_RES)
                g.useProgram(progGlow)
                g.uniform1f(U(progGlow, "uEyeH"), eyeH)
                g.uniform2f(U(progGlow, "uMouth"), mouthW, mouthH)
                g.drawArrays(g.TRIANGLES, 0, 3)
                g.bindFramebuffer(g.FRAMEBUFFER, null)
                g.bindTexture(g.TEXTURE_2D, glowTex)
                g.generateMipmap(g.TEXTURE_2D)
                glowKey[0] = eyeH; glowKey[1] = mouthW; glowKey[2] = mouthH
            }

            g.viewport(0, 0, canvas.width, canvas.height)
            g.clearColor(0, 0, 0, 0)
            g.clear(g.COLOR_BUFFER_BIT)
            g.bindVertexArray(vao)
            g.activeTexture(g.TEXTURE0)
            g.bindTexture(g.TEXTURE_2D, tex)

            const halfStroke = Math.max(0.35, ((adv.stroke / REF_H) * S) / 2)
            const setField = (p: WebGLProgram) => {
                g.uniform1i(U(p, "uCells"), 0)
                g.uniform2i(U(p, "uGrid"), cols, rows)
                g.uniform2f(U(p, "uOrigin"), ox, oy)
                g.uniform1f(U(p, "uPitch"), pitch)
                g.uniform1f(U(p, "uHalfStroke"), halfStroke)
                g.uniform3f(U(p, "uTh"), TH_O_T, TH_T_S, TH_S_X)
                g.uniform2f(U(p, "uView"), W, H)
                g.uniform1f(U(p, "uBuf"), bufScale)
                g.uniform3f(U(p, "uGlyphCol"), c.glyphColor[0] * c.glyphColor[3], c.glyphColor[1] * c.glyphColor[3], c.glyphColor[2] * c.glyphColor[3])
            }

            // pass 1: glyph field, scissored to live cells
            if (liveCount > 0) {
                const x0 = Math.max(0, Math.floor((ox + liveBox[0] * pitch) * bufScale) - 2)
                const x1 = Math.min(canvas.width, Math.ceil((ox + (liveBox[2] + 1) * pitch) * bufScale) + 2)
                const yTop = (oy + liveBox[1] * pitch) * bufScale
                const yBot = (oy + (liveBox[3] + 1) * pitch) * bufScale
                const y0 = Math.max(0, Math.floor(canvas.height - yBot) - 2)
                const y1 = Math.min(canvas.height, Math.ceil(canvas.height - yTop) + 2)
                if (x1 > x0 && y1 > y0) {
                    g.enable(g.SCISSOR_TEST)
                    g.scissor(x0, y0, x1 - x0, y1 - y0)
                    g.useProgram(progField)
                    setField(progField)
                    g.drawArrays(g.TRIANGLES, 0, 3)
                    g.disable(g.SCISSOR_TEST)
                }
            }

            // pass 2: cube
            const fov = (adv.fov * Math.PI) / 180
            const focal = S / (2 * Math.tan(fov / 2))
            const camZ = 1 + 1 / (FACE_SHARE * Math.tan(fov / 2))
            const h = Math.max(0.2, c.cubeSize / 100)
            const r = Math.max(0, Math.min(0.95, adv.rounding / 100)) * h
            const cx = W / 2 + (pl.x / 100) * W
            const cy = H / 2 + (pl.y / 100) * H
            const ang = (pl.angle * Math.PI) / 180
            const ca = Math.cos(ang), sa = Math.sin(ang)

            // orientation: look direction from gaze, then placement tilt
            const fx = Math.sin(gz.y) * Math.cos(gz.p), fy = Math.sin(gz.p), fz = Math.cos(gz.y) * Math.cos(gz.p)
            // right = normalize(cross(up, f)), up = (0,1,0)
            let rx = fz, rz = -fx
            const rl = Math.hypot(rx, rz) || 1
            rx /= rl; rz /= rl
            // up' = cross(f, right)
            const m = [rx, 0, rz, fy * rz, fz * rx - fx * rz, -fy * rx, fx, fy, fz] // columns: right, up, forward
            const tl = (-pl.tilt * Math.PI) / 180
            const ct = Math.cos(tl), st = Math.sin(tl)
            // rot = Rx(tl) * M (column-major)
            for (let col = 0; col < 3; col++) {
                const x = m[col * 3], y = m[col * 3 + 1], z = m[col * 3 + 2]
                rot[col * 3] = x
                rot[col * 3 + 1] = ct * y - st * z
                rot[col * 3 + 2] = st * y + ct * z
            }

            // screen bbox of the box corners + glow margin
            let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity
            for (let i = 0; i < 8; i++) {
                const lx = i & 1 ? h : -h, ly = i & 2 ? h : -h, lz = i & 4 ? h : -h
                const X = rot[0] * lx + rot[3] * ly + rot[6] * lz
                const Y = rot[1] * lx + rot[4] * ly + rot[7] * lz
                const Z = rot[2] * lx + rot[5] * ly + rot[8] * lz
                const [sx, sy] = project(X, Y, Z, focal, camZ, cx, cy, ca, sa)
                if (sx < bx0) bx0 = sx
                if (sx > bx1) bx1 = sx
                if (sy < by0) by0 = sy
                if (sy > by1) by1 = sy
            }
            // widest glow Gaussian is 60 px at reference: 2.5 sigma clears it
            const margin = adv.glow > 0 ? (170 / REF_H) * S * h : 4
            bx0 = Math.max(0, bx0 - margin); by0 = Math.max(0, by0 - margin)
            bx1 = Math.min(W, bx1 + margin); by1 = Math.min(H, by1 + margin)

            if (bx1 > bx0 && by1 > by0) {
                g.useProgram(progCube)
                setField(progCube)
                const pc = progCube
                g.uniform4f(U(pc, "uQuad"), bx0, by0, bx1, by1)
                g.uniform3f(U(pc, "uFaceCol"), c.faceColor[0] * c.faceColor[3], c.faceColor[1] * c.faceColor[3], c.faceColor[2] * c.faceColor[3])
                g.uniformMatrix3fv(U(pc, "uRot"), false, rot)
                g.uniform2f(U(pc, "uCenter"), cx, cy)
                g.uniform2f(U(pc, "uRoll"), ca, sa)
                g.uniform1f(U(pc, "uFocal"), focal)
                g.uniform1f(U(pc, "uCamZ"), camZ)
                g.uniform1f(U(pc, "uH"), h)
                g.uniform1f(U(pc, "uR"), Math.max(r, 1e-4))
                const disp = adv.dispersion
                g.uniform3f(U(pc, "uIor"), adv.ior - disp, adv.ior, adv.ior + disp)
                g.uniform1f(U(pc, "uThick"), adv.thickness * h)
                g.uniform1f(U(pc, "uTrans"), adv.transmission)
                // Keep crisp crystal edge illumination even while asleep, brightening further on wake
                g.uniform1f(U(pc, "uRim"), adv.rim * (0.42 + 0.58 * awake))
                g.uniform1f(U(pc, "uGlow"), adv.glow)
                g.activeTexture(g.TEXTURE1)
                g.bindTexture(g.TEXTURE_2D, glowTex)
                g.uniform1i(U(pc, "uGlowTex"), 1)
                g.activeTexture(g.TEXTURE0)
                g.uniform1f(U(pc, "uEyeH"), eyeH)
                g.uniform2f(U(pc, "uMouth"), mouthW, mouthH)
                g.uniform1f(U(pc, "uScaleS"), S / REF_H)
                g.drawArrays(g.TRIANGLES, 0, 6)
            }
        }

        // ── loop ──
        const frame = (now: number) => {
            raf = 0
            if (!running) return
            const gap = lastNow ? now - lastNow : 16.7
            lastNow = now
            if (gap > 0 && gap < 100) {
                cadence = cadence * 0.9 + Math.min(gap, 50) * 0.1
                // display rate = floor of tick gaps (a slow GPU slows rAF itself)
                cadMin = Math.min(gap, cadMin + 0.05)
            }
            // vsync-locked 60 fps: whole ticks per frame on high-refresh panels
            // 60 fps while anything is live; 30 fps for the slow drift home
            // while asleep, which cannot be told apart at that rate
            const period = awakeTarget === 0 && liveCount === 0 && awake === 0 ? 33.33 : 16.67
            // whole vsyncs per frame, with hysteresis so a ~165 Hz panel does
            // not flip between 2 and 3 ticks (55 <-> 82 fps reads as stutter)
            const x = period / Math.max(4, cadence)
            if (x < nDiv - 0.6 || x >= nDiv + 0.6) nDiv = Math.max(1, Math.round(x))
            const n = nDiv
            if (lastDraw && now - lastDraw < (n - 0.5) * cadence) {
                raf = requestAnimationFrame(frame)
                return
            }
            const dt = Math.min(0.1, lastDraw ? (now - lastDraw) / 1000 : 1 / 60)
            const late = lastDraw ? now - lastDraw : 16.7
            lastDraw = now
            clock += dt
            step(dt)
            // Nothing visible changed (glyph classes, pose, eyes): skip the paint.
            // A fading trail only repaints when a cell changes shape.
            const paint = force || gridDirty || gz.y !== sig[0] || gz.p !== sig[1] || awake !== sig[2] || blink !== sig[3]
            if (!paint) {
                prevPainted = false
                if (busy()) raf = requestAnimationFrame(frame)
                else park()
                return
            }
            const measured = prevPainted
            prevPainted = true
            // Resolution ladder. Every step down is a probe: kept only if frames
            // speed up within 1.5 s, else reverted and banned for 30 s, so
            // editor or main-thread jank never blurs the canvas.
            // first frames include shader compile and warm-up: not a GPU verdict
            if (++drawn < 45) frameEma = late
            // only back-to-back paints say anything about frame cost
            if (measured) frameEma = frameEma ? frameEma * 0.9 + late * 0.1 : late
            const target = Math.min(33.4, Math.max(16.7, Math.round(period / Math.max(4, cadMin)) * cadMin))
            // with a GPU timer, late frames count only when the GPU is a real
            // share of the frame (main-thread jank in an editor is not)
            const gpuBound = !timerExt || gpuEma > target * 0.6
            if (drawn < 45) { slowFor = 0; goodFor = 0 } else if (frameEma > target * 1.35 && gpuBound) { slowFor += dt; goodFor = 0 } else { goodFor += dt; slowFor = 0 }
            if (probeAt >= 0 && clock - probeAt > 1.5) {
                if (frameEma > probeEma * 0.87) { quality = probeQ; banUntil = clock + 30; sizeCanvas() }
                probeAt = -1
            } else if (probeAt < 0 && slowFor > 0.5 && quality > 0.6 && clock > banUntil) {
                probeQ = quality; probeEma = frameEma; probeAt = clock
                quality = Math.max(0.6, quality - 0.2); slowFor = 0; sizeCanvas()
            } else if (probeAt < 0 && goodFor > 4 && quality < 1) {
                quality = Math.min(1, quality + 0.2); goodFor = 0; sizeCanvas()
            }
            const g = gl
            let q: WebGLQuery | null = null
            if (g && timerExt && pendingQ.length < 4 && !lost) {
                q = g.createQuery()
                if (q) g.beginQuery(timerExt.TIME_ELAPSED_EXT, q)
            }
            draw()
            sig[0] = gz.y; sig[1] = gz.p; sig[2] = awake; sig[3] = blink
            force = false
            if (g && timerExt && q) {
                g.endQuery(timerExt.TIME_ELAPSED_EXT)
                pendingQ.push(q)
            }
            while (g && timerExt && pendingQ.length && g.getQueryParameter(pendingQ[0], g.QUERY_RESULT_AVAILABLE)) {
                const done = pendingQ.shift()!
                if (!g.getParameter(timerExt.GPU_DISJOINT_EXT)) {
                    const ms = g.getQueryParameter(done, g.QUERY_RESULT) / 1e6
                    gpuEma = gpuEma ? gpuEma * 0.85 + ms * 0.15 : ms
                }
                g.deleteQuery(done)
            }
            if (busy()) raf = requestAnimationFrame(frame)
            else park()
        }

        function park() {
            lastDraw = 0
            lastNow = 0
            running = false
            prevPainted = false
            // awake with sleep off: wake for the next blink only
            if (awake >= 1 && !(reduced && reduced.matches)) {
                timer = window.setTimeout(wake, Math.max(50, nextBlink * 1000))
            }
        }

        function wake() {
            if (!gl || lost || !visible || !onScreen) return
            if (timer) { clearTimeout(timer); timer = 0 }
            if (!running) {
                running = true
                lastDraw = 0
                lastNow = 0
            }
            if (!raf) raf = requestAnimationFrame(frame)
        }
        wakeRef.current = () => {
            if (!gl) return
            buildGrid()
            sizeCanvas()
            force = true
            wake()
        }

        // ── observers ──
        const ro = new ResizeObserver((entries) => {
            const cr = entries[0].contentRect
            W = Math.max(1, cr.width)
            H = Math.max(1, cr.height)
            rect = root.getBoundingClientRect()
            const s = rect.width / W
            const ns = Math.max(1, Math.min(2, s))
            if (Math.abs(ns - shown) / shown > 0.05) shown = ns
            if (!gl) return
            buildGrid()
            sizeCanvas()
            // redraw synchronously so a resized (wiped) buffer is never shown
            draw()
            wake()
        })
        ro.observe(root)
        const io = new IntersectionObserver((es) => {
            onScreen = es[0].isIntersecting
            if (onScreen) wake()
            else {
                running = false
                if (raf) { cancelAnimationFrame(raf); raf = 0 }
                if (timer) { clearTimeout(timer); timer = 0 }
            }
        })
        io.observe(root)
        const onVis = () => {
            visible = document.visibilityState !== "hidden"
            if (visible) wake()
            else {
                running = false
                if (raf) { cancelAnimationFrame(raf); raf = 0 }
                if (timer) { clearTimeout(timer); timer = 0 }
            }
        }
        document.addEventListener("visibilitychange", onVis)

        const onReducedChange = () => {
            force = true
            wake()
        }
        reduced?.addEventListener?.("change", onReducedChange)

        const onLost = (e: Event) => {
            e.preventDefault()
            lost = true
            running = false
            if (raf) cancelAnimationFrame(raf)
            raf = 0
            if (timer) { clearTimeout(timer); timer = 0 }
        }
        const onRestored = () => {
            lost = false
            force = true
            if (initGL()) {
                setWebglAvailable(true)
                buildGrid()
                sizeCanvas()
                draw()
                wake()
            } else {
                setWebglAvailable(false)
            }
        }
        canvas.addEventListener("webglcontextlost", onLost)
        canvas.addEventListener("webglcontextrestored", onRestored)

        if (initGL()) {
            buildGrid()
            sizeCanvas()
            draw()
            wake()
        } else {
            setWebglAvailable(false)
        }

        return () => {
            running = false
            if (raf) cancelAnimationFrame(raf)
            if (timer) clearTimeout(timer)
            ro.disconnect()
            io.disconnect()
            document.removeEventListener("visibilitychange", onVis)
            reduced?.removeEventListener?.("change", onReducedChange)
            root.removeEventListener("pointermove", onMove)
            root.removeEventListener("pointerdown", onMove)
            root.removeEventListener("pointerleave", onLeave)
            root.removeEventListener("pointercancel", onLeave)
            canvas.removeEventListener("webglcontextlost", onLost)
            canvas.removeEventListener("webglcontextrestored", onRestored)
            disposeGL()
            gl = null
            wakeRef.current = () => {}
        }
    }, [])

    const pl = { ...DEFAULT_PLACEMENT, ...placement }
    const fallbackSize = Math.max(96, Math.round(210 * (cubeSize / 100)))

    return (
        <div
            ref={rootRef}
            className={className}
            style={{
                position: "relative",
                width: "100%",
                height: "100%",
                aspectRatio: `${REF_W} / ${REF_H}`,
                overflow: "hidden",
                background,
                touchAction: "pan-y",
                ...style,
            }}
        >
            <canvas
                ref={canvasRef}
                aria-hidden="true"
                style={{
                    position: "absolute",
                    inset: 0,
                    width: "100%",
                    height: "100%",
                    display: webglAvailable ? "block" : "none",
                }}
            />
            {!webglAvailable && (
                <div
                    role="img"
                    aria-label="CINEVERSE glass cube emblem"
                    style={{
                        position: "absolute",
                        inset: 0,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        pointerEvents: "none",
                    }}
                >
                    <div
                        style={{
                            width: `${fallbackSize}px`,
                            height: `${fallbackSize}px`,
                            borderRadius: shape === "sphere" ? "9999px" : "24%",
                            transform: `translate(${pl.x}%, ${pl.y}%) rotate(${pl.angle}deg)`,
                            border: "1px solid rgba(226, 238, 255, 0.42)",
                            background:
                                "radial-gradient(circle at 32% 28%, rgba(255, 255, 255, 0.14), rgba(14, 18, 28, 0.52) 64%, rgba(6, 8, 14, 0.72) 100%)",
                            backdropFilter: "blur(6px)",
                            boxShadow:
                                "inset 0 1px 1px rgba(255, 255, 255, 0.28), inset 0 -1px 1px rgba(140, 180, 255, 0.14), 0 0 42px rgba(180, 210, 255, 0.12)",
                            position: "relative",
                        }}
                    >
                        <span
                            style={{
                                position: "absolute",
                                left: "25%",
                                top: "48%",
                                width: "17%",
                                height: "2.5px",
                                borderRadius: "2px",
                                backgroundColor: faceColor,
                                boxShadow: `0 0 14px ${faceColor}`,
                            }}
                        />
                        <span
                            style={{
                                position: "absolute",
                                right: "25%",
                                top: "48%",
                                width: "17%",
                                height: "2.5px",
                                borderRadius: "2px",
                                backgroundColor: faceColor,
                                boxShadow: `0 0 14px ${faceColor}`,
                            }}
                        />
                        <span
                            style={{
                                position: "absolute",
                                left: "50%",
                                bottom: "29%",
                                transform: "translateX(-50%)",
                                width: "21%",
                                height: "2.5px",
                                borderRadius: "2px",
                                backgroundColor: faceColor,
                                boxShadow: `0 0 14px ${faceColor}`,
                            }}
                        />
                    </div>
                </div>
            )}
        </div>
    )
}
