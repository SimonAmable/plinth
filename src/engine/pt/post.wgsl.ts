export const resolveWGSL = /* wgsl */ `
struct R { size: vec2u, n: f32, mode: u32 };
@group(0) @binding(0) var<uniform> U: R;
@group(0) @binding(1) var<storage, read> acc: array<vec4f>;
@group(0) @binding(2) var<storage, read_write> color: array<vec4f>;
@group(0) @binding(3) var<storage, read_write> albedo: array<vec4f>;
@group(0) @binding(4) var<storage, read_write> normal: array<vec4f>;
@group(0) @binding(5) var<storage, read_write> shadow: array<vec4f>;
@group(0) @binding(6) var<storage, read_write> screen: array<vec4f>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= U.size.x || g.y >= U.size.y) { return; }
  let i = g.y * U.size.x + g.x; let N = U.size.x * U.size.y; let k = 1.0 / U.n;
  let c = acc[i] * k; let s = acc[i + N] * k; let a = acc[i + 2u * N]; let n = acc[i + 3u * N];
  color[i] = vec4f(c.rgb, 1.0); screen[i] = vec4f(s.rgb, 1.0); albedo[i] = vec4f(clamp(a.rgb * k, vec3f(0.0), vec3f(1.0)), 1.0); normal[i] = vec4f(n.rgb * k, 1.0);
  let r = select(1.0, clamp(a.w / max(n.w, 1e-9), 0.0, 1.0), n.w > 0.0); shadow[i] = vec4f(vec3f(r), s.w);
}`

/** Temporal reprojection & variance-clamped history blend for smooth, fast Studio video. */
export const temporalWGSL = /* wgsl */ `
struct TU {
  size: vec2u, hasPrev: u32, blend: f32,
  camPos: vec3f, tanY: f32,
  camX: vec3f, aspect: f32,
  camY: vec3f, shiftX: f32,
  camZ: vec3f, shiftY: f32,
  pPos: vec3f, pTanY: f32,
  pX: vec3f, pAspect: f32,
  pY: vec3f, pShiftX: f32,
  pZ: vec3f, pShiftY: f32,
  bow: vec2f, pad: vec2f,
};
@group(0) @binding(0) var<uniform> U: TU;
@group(0) @binding(1) var<storage, read_write> col: array<vec4f>;
@group(0) @binding(2) var<storage, read> alb: array<vec4f>;
@group(0) @binding(3) var<storage, read> nrm: array<vec4f>;
@group(0) @binding(4) var<storage, read> prevCol: array<vec4f>;
@group(0) @binding(5) var<storage, read> prevAlb: array<vec4f>;
@group(0) @binding(6) var<storage, read> prevNrm: array<vec4f>;
@group(0) @binding(7) var<storage, read> depth: array<f32>;
@group(0) @binding(8) var<storage, read_write> outCol: array<vec4f>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= U.size.x || g.y >= U.size.y) { return; }
  let i = g.y * U.size.x + g.x;
  let c0 = col[i].rgb;
  if (U.hasPrev == 0u) { outCol[i] = vec4f(c0, 1.0); return; }
  let d0 = depth[i];
  let uv = (vec2f(g.xy) + 0.5) / vec2f(U.size);
  let ndc = uv * 2.0 - 1.0;
  let an = U.aspect * U.aspect + 1.0; let bow = 1.0 + U.bow.x * (ndc.x * ndc.x * U.aspect * U.aspect + ndc.y * ndc.y) / an;
  let sx = (ndc.x * bow + U.shiftX) * U.tanY * U.aspect;
  let sy = (-ndc.y * bow + U.shiftY) * U.tanY;
  let rd = normalize(U.camX * sx + U.camY * sy + U.camZ);
  var puv = uv;
  if (d0 > 0.0 && d0 < 1e8) {
    let wp = U.camPos + rd * d0;
    let q = wp - U.pPos;
    let pz = dot(q, U.pZ);
    if (pz > 0.1) {
      let px = dot(q, U.pX) / (pz * U.pTanY * U.pAspect) - U.pShiftX;
      let py = dot(q, U.pY) / (pz * U.pTanY) - U.pShiftY;
      let R = sqrt((px * px * U.aspect * U.aspect + py * py) / an); var r = R; for (var k = 0; k < 5; k++) { r -= (r * (1.0 + U.bow.y * r * r) - R) / max(0.1, 1.0 + 3.0 * U.bow.y * r * r); } let s = select(1.0, r / R, R > 1e-5);
      puv = vec2f(px * s * 0.5 + 0.5, 0.5 - py * s * 0.5);
    }
  }
  if (puv.x < 0.0 || puv.x >= 1.0 || puv.y < 0.0 || puv.y >= 1.0) { outCol[i] = vec4f(c0, 1.0); return; }
  let pi = vec2u(clamp(puv * vec2f(U.size), vec2f(0.0), vec2f(U.size) - 1.0));
  let pidx = pi.y * U.size.x + pi.x;
  let n0 = normalize(nrm[i].rgb * 2.0 - 1.0);
  let n1 = normalize(prevNrm[pidx].rgb * 2.0 - 1.0);
  let aDiff = length(alb[i].rgb - prevAlb[pidx].rgb);
  if (dot(n0, n1) < 0.92 || aDiff > 0.12) { outCol[i] = vec4f(c0, 1.0); return; }
  // 3x3 neighborhood variance clip to prevent ghosting on moving highlights/objects
  var m1 = vec3f(0.0); var m2 = vec3f(0.0);
  for (var dy = -1; dy <= 1; dy++) {
    for (var dx = -1; dx <= 1; dx++) {
      let qx = u32(clamp(i32(g.x) + dx, 0, i32(U.size.x) - 1));
      let qy = u32(clamp(i32(g.y) + dy, 0, i32(U.size.y) - 1));
      let s = col[qy * U.size.x + qx].rgb;
      m1 += s; m2 += s * s;
    }
  }
  m1 /= 9.0; m2 /= 9.0;
  let sig = sqrt(max(m2 - m1 * m1, vec3f(0.0)));
  let hist = clamp(prevCol[pidx].rgb, max(vec3f(0.0), m1 - sig * 1.6), m1 + sig * 1.6);
  outCol[i] = vec4f(mix(c0, hist, U.blend), 1.0);
}`

/** Shared tone curves. untone() lets flat backgrounds and UI pixels survive tone mapping unchanged. */
export const toneWGSL = /* wgsl */ `
const NS = 0.76; const ND = 0.15;
fn neutral(c0: vec3f) -> vec3f { // Khronos PBR Neutral
  var c = c0; let x = min(c.r, min(c.g, c.b)); let off = select(0.04, x - 6.25 * x * x, x < 0.08); c -= off; let peak = max(c.r, max(c.g, c.b)); if (peak < NS) { return c; }
  let d = 1.0 - NS; let np = 1.0 - d * d / (peak + d - NS); c *= np / peak; let g = 1.0 - 1.0 / (ND * (peak - np) + 1.0); return mix(c, vec3f(np), g);
}
fn film1(x: vec3f) -> vec3f { let c = max(x, vec3f(0.0)); return (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14); }
fn film(c: vec3f) -> vec3f { return clamp(film1(c * 0.72), vec3f(0.0), vec3f(1.0)); } // per channel, so it has an exact inverse
fn soft(c: vec3f) -> vec3f { let x = max(c, vec3f(0.0)); return x * (1.0 + x / 16.0) / (1.0 + x * 0.62); }
fn tone(c: vec3f, m: u32) -> vec3f { if (m == 0u) { return clamp(neutral(c), vec3f(0.0), vec3f(1.0)); } if (m == 1u) { return film(c); } if (m == 2u) { return clamp(soft(c), vec3f(0.0), vec3f(1.0)); } return clamp(c, vec3f(0.0), vec3f(1.0)); }
/** Exact inverses. */
fn unNeutral(y0: vec3f) -> vec3f { var y = y0; let np = max(y.r, max(y.g, y.b));
  if (np >= NS) { let d = 1.0 - NS; let p = d * d / (1.0 - np) - d + NS; let g = 1.0 - 1.0 / (ND * (p - np) + 1.0); y = max((y - np * g) / (1.0 - g), vec3f(0.0)) * (p / np); }
  let m = min(y.r, min(y.g, y.b)); let off = select(0.04, sqrt(max(m, 0.0) / 6.25) - m, m < 0.04); return y + off; }
fn unFilm1(y: vec3f) -> vec3f { let a = 2.51 - 2.43 * y; let b = 0.03 - 0.59 * y; return (-b + sqrt(max(b * b + 0.56 * a * y, vec3f(0.0)))) / (2.0 * a) / 0.72; }
fn untone(t0: vec3f, m: u32) -> vec3f { if (m == 3u) { return t0; } let t = clamp(t0, vec3f(0.0), vec3f(0.9985)); if (m == 0u) { return unNeutral(t); } if (m == 2u) { let k = 1.0 - 0.62 * t; return 8.0 * (sqrt(k * k + t * 0.25) - k); } return unFilm1(t); }
fn toSrgb(c: vec3f) -> vec3f { return select(1.055 * pow(max(c, vec3f(1e-9)), vec3f(1.0 / 2.4)) - 0.055, c * 12.92, c <= vec3f(0.0031308)); }
fn toLin(c: vec3f) -> vec3f { return select(pow((c + 0.055) / 1.055, vec3f(2.4)), c / 12.92, c <= vec3f(0.04045)); }
fn lum(c: vec3f) -> f32 { return dot(c, vec3f(0.2126, 0.7152, 0.0722)); }
`
const VS = /* wgsl */ `
struct V { @builtin(position) p: vec4f, @location(0) uv: vec2f };
@vertex fn vs(@builtin(vertex_index) i: u32) -> V { var v: V; let q = vec2f(f32((i << 1u) & 2u), f32(i & 2u)); v.p = vec4f(q * 2.0 - 1.0, 0.0, 1.0); v.uv = vec2f(q.x, 1.0 - q.y); return v; }
`
/** Combines lighting, sharp layer, shadow catcher and backdrop into scene-linear HDR. */
export const compositeWGSL =
  toneWGSL +
  VS +
  /* wgsl */ `
struct C {
  size: vec2u, win: vec2u, full: vec2u, tone: u32, bgKind: u32,
  expo: f32, shadow: f32, n: f32, bgBlur: f32,
  shadowTint: vec3f, useDn: f32,
  bgA: vec4f, bgB: vec4f, bgC: vec4f, bgD: vec4f,
  bgAng: f32, bgSoft: f32, bgAspect: f32, transparent: f32,
  fade: vec4f, fadeSoft: f32, fadeOn: f32, bgGain: f32, noise: f32,
  fadeCol: vec4f,
};
@group(0) @binding(0) var<uniform> U: C;
@group(0) @binding(1) var<storage, read> acc: array<vec4f>;
@group(0) @binding(2) var<storage, read> color: array<vec4f>;
@group(0) @binding(3) var<storage, read> shadowB: array<vec4f>;
@group(0) @binding(4) var bgTex: texture_2d<f32>;
@group(0) @binding(5) var smp: sampler;
@group(0) @binding(6) var<storage, read> screen: array<vec4f>;
fn bezierMesh(uv: vec2f) -> vec3f { // four-point colour field with organic warp
  let w = uv + 0.10 * vec2f(sin(uv.y * 5.1 + 1.3), cos(uv.x * 4.3 + 0.4)); let p0 = vec2f(0.12, 0.15); let p1 = vec2f(0.88, 0.22); let p2 = vec2f(0.2, 0.9); let p3 = vec2f(0.85, 0.82);
  let k = 2.6; let a = 1.0 / (pow(distance(w, p0), k) + 0.02); let b = 1.0 / (pow(distance(w, p1), k) + 0.02); let c = 1.0 / (pow(distance(w, p2), k) + 0.02); let d = 1.0 / (pow(distance(w, p3), k) + 0.02); let s = a + b + c + d;
  let q = (sqrt(U.bgA.rgb) * a + sqrt(U.bgB.rgb) * b + sqrt(U.bgC.rgb) * c + sqrt(U.bgD.rgb) * d) / s; return q * q; }
fn backdrop(uv: vec2f) -> vec3f {
  let asp = f32(U.full.x) / f32(U.full.y);
  switch U.bgKind {
    case 0u: { return U.bgA.rgb; }
    case 1u: { let d = vec2f(sin(U.bgAng), -cos(U.bgAng)); let q = (uv - 0.5) * vec2f(asp, 1.0); let ext = abs(d.x) * asp * 0.5 + abs(d.y) * 0.5; let t = smoothstep(0.0, 1.0, clamp(dot(q, d) / ext * 0.5 + 0.5, 0.0, 1.0)); let m = mix(sqrt(U.bgA.rgb), sqrt(U.bgB.rgb), mix(clamp(dot(q, d) / ext * 0.5 + 0.5, 0.0, 1.0), t, 0.4)); return m * m; }
    case 2u: { let q = (uv - U.bgC.xy) * vec2f(asp, 1.0); let t = smoothstep(0.0, max(U.bgSoft, 0.05), length(q)); let m = mix(sqrt(U.bgA.rgb), sqrt(U.bgB.rgb), t); return m * m; }
    case 3u: { var q = uv - 0.5; if (U.bgAspect > asp) { q.x *= asp / U.bgAspect; } else { q.y *= U.bgAspect / asp; } return textureSampleLevel(bgTex, smp, q + 0.5, U.bgBlur).rgb; }
    case 4u: { return bezierMesh(uv); }
    default: { return vec3f(0.0); }
  }
}
struct O { @location(0) hdr: vec4f, @location(1) flat: vec4f };
@fragment fn fs(v: V) -> O {
  let fp = vec2u(v.p.xy); let p = fp - U.win; let i = p.y * U.size.x + p.x; let N = U.size.x * U.size.y; let k = 1.0 / U.n;
  let c = acc[i] * k; let s = vec4f(max(screen[i].rgb, vec3f(0.0)), acc[i + N].w * k); let sh = shadowB[i];
  let Ld = max(select(c.rgb, color[i].rgb, U.useDn > 0.5), vec3f(0.0)) * U.expo;
  let sr = clamp(1.0 - (1.0 - sh.r) * U.shadow, 0.0, 1.0); let cc = min(s.w, c.w);
  let uv = v.p.xy / vec2f(U.full); let bg = backdrop(uv) * U.bgGain;
  let open = 1.0 - c.w; let shMul = mix(U.shadowTint, vec3f(1.0), sr);
  var o: O;
  if (U.transparent > 0.5) { // premultiplied: catcher contributes only darkness
    o.flat = vec4f(s.rgb, 1.0); let hdr = Ld; let a = clamp(1.0 - open - cc * sr, 0.0, 1.0); let la = max(max(a, clamp(lum(tone(Ld, U.tone)), 0.0, 1.0) * step(0.001, cc)), clamp(max(s.r, max(s.g, s.b)), 0.0, 1.0)); /* light in the air has no body but still covers */ o.hdr = vec4f(hdr, la); return o; }
  var flat = s.rgb + bg * (open + cc * shMul);
  var hdr = Ld;
  if (U.fadeOn > 0.5) { let q = (uv - U.fade.xy) / max(U.fade.zw, vec2f(0.01)); let f = smoothstep(1.0, 1.0 + U.fadeSoft, length(q)); let fc = select(bg, U.fadeCol.rgb, U.fadeCol.a > 0.5); hdr *= 1.0 - f; flat = mix(flat, fc, f); }
  // screens and backdrops stay display-referred in their own layer, so no tone curve or bloom ever touches their colours
  // store hero-screen mask in flat.a so Screen glow only emits from real device screens, never the backdrop
  o.hdr = vec4f(hdr, 0.0); o.flat = vec4f(flat, clamp(1.0 - open - cc, 0.0, 1.0)); return o;
}`

export const bloomWGSL =
  VS +
  /* wgsl */ `
@group(0) @binding(0) var src: texture_2d<f32>; @group(0) @binding(1) var smp: sampler; @group(0) @binding(2) var<uniform> P: vec4f; @group(0) @binding(3) var fla: texture_2d<f32>;
@fragment fn down(v: V) -> @location(0) vec4f { let d = 1.0 / vec2f(textureDimensions(src)); var s = vec4f(0.0);
  let o = array<vec3f, 13>(vec3f(0,0,.125), vec3f(-1,-1,.125), vec3f(1,-1,.125), vec3f(-1,1,.125), vec3f(1,1,.125), vec3f(-2,-2,.03125), vec3f(0,-2,.0625), vec3f(2,-2,.03125), vec3f(-2,0,.0625), vec3f(2,0,.0625), vec3f(-2,2,.03125), vec3f(0,2,.0625), vec3f(2,2,.03125));
  for (var i = 0; i < 13; i++) { let c = textureSampleLevel(src, smp, v.uv + o[i].xy * d, 0.0); var k = c.rgb; if (P.z > 0.0) { k = min(k, vec3f(30.0)); let l = max(k.r, max(k.g, k.b)); var sp = k * smoothstep(P.z, P.z * 2.4, l) * P.x; let fv = textureSampleLevel(fla, smp, v.uv + o[i].xy * d, 0.0); let flm = fv.rgb * fv.a; let flL = max(flm.r, max(flm.g, flm.b)); sp += flm * smoothstep(0.66, 1.08, flL) * P.x * 0.42; k = sp + flm * P.w; } s += vec4f(k, 1.0) * o[i].z; } return s; }
@fragment fn up(v: V) -> @location(0) vec4f { let d = P.w / vec2f(textureDimensions(src)); var s = vec3f(0.0);
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { let w = f32((2 - abs(x)) * (2 - abs(y))) / 16.0; s += textureSampleLevel(src, smp, v.uv + vec2f(f32(x), f32(y)) * d, 0.0).rgb * w; } } return vec4f(s, 1.0); }`

/** Lens and grade: bloom, chromatic aberration, vignette, tone curve, grain, dither. */
export const finalWGSL =
  toneWGSL +
  VS +
  /* wgsl */ `
struct F { size: vec2f, tone: u32, transparent: f32, bloom: f32, vignette: f32, grain: f32, ca: f32, temp: f32, tint: f32, contrast: f32, sat: f32, seed: f32, halation: f32, lift: f32, streak: f32, edges: f32, p0: f32, p1: f32, p2: f32 };
@group(0) @binding(0) var<uniform> U: F; @group(0) @binding(1) var src: texture_2d<f32>; @group(0) @binding(2) var blo: texture_2d<f32>; @group(0) @binding(3) var smp: sampler; @group(0) @binding(4) var fla: texture_2d<f32>;
fn h1(p: vec2f) -> f32 { var q = fract(vec3f(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn gn(p: vec2f) -> f32 { return (h1(p) + h1(p + 17.3) + h1(p + 41.7) + h1(p + 91.1)) * 0.5 - 1.0; }
fn take(s0: texture_2d<f32>, uv: vec2f, k: vec2f, r: f32) -> vec3f { // the corners lose sharpness, each colour from its own place
  if (r < 0.0004) { return vec3f(textureSampleLevel(s0, smp, uv - k, 0.0).r, textureSampleLevel(s0, smp, uv, 0.0).g, textureSampleLevel(s0, smp, uv + k, 0.0).b); }
  var c = vec3f(0.0); for (var i = 0; i < 20; i++) { let f = (f32(i) + 0.5) / 20.0; let a = f32(i) * 2.39996; let o = vec2f(cos(a) * U.size.y / U.size.x, sin(a)) * sqrt(f) * r; c += vec3f(textureSampleLevel(s0, smp, uv + o - k, 0.0).r, textureSampleLevel(s0, smp, uv + o, 0.0).g, textureSampleLevel(s0, smp, uv + o + k, 0.0).b); } return c / 20.0; }
@fragment fn fs(v: V) -> @location(0) vec4f {
  let q = v.uv - 0.5; let asp = U.size.x / U.size.y; let r2 = dot(q * vec2f(asp, 1.0), q * vec2f(asp, 1.0));
  var c0 = textureSampleLevel(src, smp, v.uv, 0.0); var c = c0.rgb; var fl = textureSampleLevel(fla, smp, v.uv, 0.0).rgb;
  if (U.ca > 0.0 || U.edges > 0.0) { let k = q * r2 * U.ca * 0.02; let rn = r2 * 4.0 / (asp * asp + 1.0); let r = U.edges * 0.011 * rn * sqrt(rn); c = take(src, v.uv, k, r); fl = take(fla, v.uv, k, r); }
  let b = textureSampleLevel(blo, smp, v.uv, 0.0).rgb; c += b * U.bloom + b * vec3f(1.0, 0.28, 0.08) * U.halation;
  if (U.streak > 0.0) { var k = vec3f(0.0); for (var i = -14; i <= 14; i++) { let x = f32(i) / 14.0; let w = exp(-abs(x) * 3.6); k += textureSampleLevel(blo, smp, v.uv + vec2f(x * abs(x) * 0.42, 0.0), 0.0).rgb * w; } let e = max(k - vec3f(0.25), vec3f(0.0)); c += vec3f(dot(e, vec3f(0.3, 0.5, 0.2))) * vec3f(0.42, 0.68, 1.0) * U.streak * 0.02 + e * U.streak * 0.008; }
  if (U.vignette > 0.0) { let vg = mix(1.0, pow(1.0 / (1.0 + r2 * 1.6), 2.0), U.vignette); c *= vg; fl *= vg; }
  let wb = vec3f(1.0 + U.temp * 0.16, 1.0 + U.tint * 0.06, 1.0 - U.temp * 0.18);
  var t = min(tone(c * wb, U.tone) + fl * wb, vec3f(1.0));
  if (U.sat != 1.0) { t = clamp(mix(vec3f(lum(t)), t, U.sat), vec3f(0.0), vec3f(1.0)); }
  var s = toSrgb(t); if (U.contrast != 0.0) { let k = 1.0 + U.contrast; s = clamp(mix(s, s * s * (3.0 - 2.0 * s), U.contrast), vec3f(0.0), vec3f(1.0)); }
  s = mix(vec3f(U.lift), vec3f(1.0), s);
  if (U.grain > 0.0) { let sc = max(U.size.y / 1080.0, 1.0); let g = gn(floor(v.p.xy / sc * 1.0) + U.seed * 13.7); s += g * U.grain * 0.09 * (1.0 - abs(2.0 * lum(s) - 0.9) * 0.6); }
  s += (h1(v.p.xy + U.seed * 7.1) + h1(v.p.xy + 5.5 + U.seed) - 1.0) / 255.0;
  s = clamp(s, vec3f(0.0), vec3f(1.0)); var a = 1.0;
  if (U.transparent > 0.5) { a = c0.a; s = s * step(0.002, a); s = min(s, vec3f(1.0)); s *= 1.0; if (a < 0.999) { s = min(s, vec3f(1.0)); s = s * 1.0; } }
  return vec4f(s, a);
}`
