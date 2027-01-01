import { goboWGSL } from '../gobo'
/** The path tracing kernel. One megakernel, one sample per dispatch, bounded tile size. */
export const MAX_SCREENS = 13 // twelve displays and the key legends; with the other three textures this is the 16 every device allows
export const kernelWGSL = /* wgsl */ `
const PI = 3.14159265358979;
const INV_PI = 0.31830988618;
const INF = 1e30; // every loop below is bounded: bad data must give a wrong pixel, never a hung GPU

struct Uniforms {
  camPos: vec3f, tanY: f32,
  camX: vec3f, aspect: f32,
  camY: vec3f, aperture: f32,
  camZ: vec3f, focus: f32,
  shift: vec2f, blades: f32, bladeRot: f32,
  size: vec2u, tileOrg: vec2u,         // accumulation buffer size, dispatch origin
  full: vec2u, winOrg: vec2u,          // full frame size, window origin inside the full frame
  sampleIdx: u32, maxBounces: u32, seed: u32, nLights: u32,
  envRot: vec2f, envGain: f32, envVisible: f32,
  bgBounce: vec3f, clampInd: f32,
  envSize: vec2u, tlasRoot: u32, flags: u32,
  anamorph: f32, catEye: f32, distort: f32, wire: f32,
  wireA: vec4f, wireL: vec4f, wireF: vec4f, wireG: vec4f, // plane and front, line colour and width of the front, fill colour, light of the front
};
struct Node { lmin: vec3f, l: u32, lmax: vec3f, lc: u32, rmin: vec3f, r: u32, rmax: vec3f, rc: u32 };
struct TriV { v0: vec3f, pad0: f32, e1: vec3f, pad1: f32, e2: vec3f, pad2: f32 };
struct TriS { n0: u32, n1: u32, n2: u32, mat: u32, uv0: u32, uv1: u32, uv2: u32, pad: u32 };
struct Inst { inv0: vec4f, inv1: vec4f, inv2: vec4f, fwd0: vec4f, fwd1: vec4f, fwd2: vec4f, root: u32, matOff: u32, flags: u32, pad: u32 };
struct Mat {
  base: vec3f, metal: f32,
  rough: f32, aniso: f32, coat: f32, coatRough: f32,
  emis: vec3f, spec: f32,
  kind: u32, finish: u32, fscale: f32, fstr: f32,
  trans: f32, film: f32, sheen: f32, tex: i32,
  base2: vec3f, ior: f32,
  scr: vec4f,
  isl: vec4f,
  absorb: vec3f, misc: f32,
};
struct Light {
  pos: vec3f, kind: u32,
  u: vec3f, su: f32,
  v: vec3f, sv: f32,
  n: vec3f, spread: f32,
  color: vec3f, edge: f32,
  gobo: vec4f,         // kind, distance, scale, rotation
  grad: f32, vis: u32, area: f32, seed: f32,
};
@group(0) @binding(0) var<uniform> U: Uniforms;
@group(0) @binding(1) var<storage, read> nodes: array<Node>;
@group(0) @binding(2) var<storage, read> triV: array<TriV>;
@group(0) @binding(3) var<storage, read> triS: array<TriS>;
@group(0) @binding(4) var<storage, read> insts: array<Inst>;
@group(0) @binding(5) var<storage, read> mats: array<Mat>;
@group(0) @binding(6) var<storage, read> lights: array<Light>;
@group(0) @binding(7) var<storage, read> envCdf: array<f32>;
// Four planes of size.x*size.y: [lighting rgb, coverage] [sharp display-linear rgb, catcher coverage]
// [albedo rgb, catcher visible light] [normal*0.5+0.5, catcher unoccluded light]
@group(0) @binding(8) var<storage, read_write> acc: array<vec4f>;
@group(0) @binding(9) var<storage, read_write> primaryDepth: array<f32>;

@group(1) @binding(0) var samp: sampler;
@group(1) @binding(1) var envTex: texture_2d<f32>;
@group(1) @binding(2) var matTex: texture_2d_array<f32>;
@group(1) @binding(3) var sampRep: sampler;
@group(1) @binding(${4 + MAX_SCREENS}) var noiseTex: texture_3d<f32>; // 64^3 lattice, texel = values at (x,y),(x+1,y),(x,y+1),(x+1,y+1)
${Array.from({ length: MAX_SCREENS }, (_, i) => `@group(1) @binding(${4 + i}) var scr${i}: texture_2d<f32>;`).join('\n')}

// ───────────────────────── sampling: Owen-scrambled Sobol (Burley 2020) ─────────────────────────
fn hash1(x0: u32) -> u32 { var x = x0; x ^= x >> 16u; x *= 0x7feb352du; x ^= x >> 15u; x *= 0x846ca68bu; x ^= x >> 16u; return x; }
fn hashc(a: u32, b: u32) -> u32 { return hash1(a ^ (b * 0x9e3779b9u + 0x7f4a7c15u + (a << 6u) + (a >> 2u))); }
fn lk(x0: u32, s: u32) -> u32 { var x = x0; x ^= x * 0x3d20adeau; x += s; x *= (s >> 16u) | 1u; x ^= x * 0x05526c56u; x ^= x * 0x53a22864u; return x; }
fn owen(x: u32, s: u32) -> u32 { return reverseBits(lk(reverseBits(x), s)); }
fn sobol1(n0: u32) -> u32 { var n = n0; var v = 0x80000000u; var r = 0u; for (var g = 0; g < 32; g++) { if (n == 0u) { break; } if ((n & 1u) != 0u) { r ^= v; } n >>= 1u; v ^= v >> 1u; } return r; }
var<private> pxSeed: u32; var<private> dimI: u32;
fn rnd2() -> vec2f {
  let s = hashc(pxSeed, dimI); dimI += 1u;
  let i = owen(U.sampleIdx, s);
  let a = owen(reverseBits(i), hashc(s, 1u)); let b = owen(sobol1(i), hashc(s, 2u));
  return min(vec2f(f32(a), f32(b)) * 2.3283064365e-10, vec2f(0.99999994));
}
fn hash3(p: vec3i) -> vec3f {
  var x = bitcast<vec3u>(p) * vec3u(1597334673u, 3812015801u, 2798796415u);
  let h = (x.x ^ x.y ^ x.z);
  let r = vec3u(hash1(h), hash1(h ^ 0x5bd1e995u), hash1(h ^ 0x1b873593u));
  return vec3f(r) * 2.3283064365e-10;
}
/** Value noise with analytic gradient: xyz = d/dp, w = value. Two fetches from a tiling lattice. */
fn nz(p: vec3f) -> vec4f {
  let i = floor(p); let f = p - i; let w = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); let dw = 30.0 * f * f * (f - 1.0) * (f - 1.0); let q = vec3i(i) & vec3i(63);
  let A = textureLoad(noiseTex, q, 0); let B = textureLoad(noiseTex, vec3i(q.xy, (q.z + 1) & 63), 0); let C = mix(A, B, w.z); let D = B - A;
  let x0 = mix(C.x, C.y, w.x); let x1 = mix(C.z, C.w, w.x);
  return vec4f(dw.x * mix(C.y - C.x, C.w - C.z, w.y), dw.y * (x1 - x0), dw.z * mix(mix(D.x, D.y, w.x), mix(D.z, D.w, w.x), w.y), mix(x0, x1, w.y));
}
fn vnoise(p: vec3f) -> f32 { return nz(p).w; }
fn fbmd(p0: vec3f, oct: i32) -> vec4f {
  var p = p0; var a = 0.5; var k = 1.0; var s = vec4f(0.0);
  for (var i = 0; i < oct; i++) { let n = nz(p); let r = i % 3; let g = select(select(n.yzx, n.zxy, r == 1), n.xyz, r == 0); s += a * vec4f(g * k, n.w); p = p.yzx * 2.03 + vec3f(17.1, 3.7, 9.2); k *= 2.03; a *= 0.5; }
  return s; }
fn fbm(p: vec3f, oct: i32) -> f32 { return fbmd(p, oct).w; }
/** Cellular noise: gradient of (F2-F1) in xyz, F2-F1 in w; id and F1 through pointers. */
fn cell(q: vec3f, id: ptr<function, vec3f>, f1: ptr<function, f32>) -> vec4f {
  let i = floor(q); var d1 = 9.0; var d2 = 9.0; var v1 = vec3f(0.0); var v2 = vec3f(0.0);
  for (var k = 0; k < 27; k++) { let g = vec3f(f32(k % 3), f32((k / 3) % 3), f32(k / 9)) - 1.0; let o = hash3(vec3i(i + g)); let v = i + g + o - q; let d = length(v); if (d < d1) { d2 = d1; v2 = v1; d1 = d; v1 = v; *id = fract(o.yzx * 7.31 + o.zxy * 3.7); } else if (d < d2) { d2 = d; v2 = v; } }
  *f1 = d1; return vec4f(v1 / max(d1, 1e-4) - v2 / max(d2, 1e-4), d2 - d1); }
fn lum(c: vec3f) -> f32 { return dot(c, vec3f(0.2126, 0.7152, 0.0722)); }
fn onb(n: vec3f) -> mat3x3f { let s = select(-1.0, 1.0, n.z >= 0.0); let a = -1.0 / (s + n.z); let b = n.x * n.y * a; return mat3x3f(vec3f(1.0 + s * n.x * n.x * a, s * b, -s * n.x), vec3f(b, s + n.y * n.y * a, -n.y), n); }
fn octDec(e: u32) -> vec3f { let f = unpack2x16snorm(e); var n = vec3f(f, 1.0 - abs(f.x) - abs(f.y)); let t = max(-n.z, 0.0); n.x += select(t, -t, n.x >= 0.0); n.y += select(t, -t, n.y >= 0.0); return normalize(n); }

// ───────────────────────── traversal ─────────────────────────
struct Hit { t: f32, inst: i32, tri: u32, u: f32, v: f32 };
fn slab(o: vec3f, id: vec3f, mn: vec3f, mx: vec3f, tm: f32) -> f32 {
  let a = (mn - o) * id; let b = (mx - o) * id; let lo = min(a, b); let hi = max(a, b);
  let t0 = max(max(lo.x, lo.y), max(lo.z, 0.0)); let t1 = min(min(hi.x, hi.y), min(hi.z, tm));
  return select(INF, t0, t0 <= t1 * 1.0000004);
}
fn safeInv(d: vec3f) -> vec3f { let e = select(d, vec3f(1e-12), abs(d) < vec3f(1e-12)); return 1.0 / e; }
var<private> stk: array<u32, 28>;
fn blas(o: vec3f, d: vec3f, root: u32, inst: i32, h: ptr<function, Hit>, anyHit: bool) -> bool {
  let id = safeInv(d); var sp = 0; var cur = root;
  for (var guard = 0; guard < 1024; guard++) {
    let n = nodes[cur];
    var tl = slab(o, id, n.lmin, n.lmax, (*h).t); var tr = slab(o, id, n.rmin, n.rmax, (*h).t);
    for (var side = 0; side < 2; side++) {
      let c = select(n.rc, n.lc, side == 0); let tt = select(tr, tl, side == 0);
      if (c == 0u || c > 0xffffffu || tt >= INF) { continue; }
      let first = select(n.r, n.l, side == 0);
      for (var i = first; i < first + min(c, 64u); i++) {
        let T = triV[i]; let p = cross(d, T.e2); let det = dot(T.e1, p); if (abs(det) < 1e-14) { continue; }
        let inv = 1.0 / det; let s = o - T.v0; let uu = dot(s, p) * inv; if (uu < 0.0 || uu > 1.0) { continue; }
        let q = cross(s, T.e1); let vv = dot(d, q) * inv; if (vv < 0.0 || uu + vv > 1.0) { continue; }
        let t = dot(T.e2, q) * inv;
        if (t > 0.0 && t < (*h).t) { (*h).t = t; (*h).inst = inst; (*h).tri = i; (*h).u = uu; (*h).v = vv; if (anyHit) { return true; } }
      }
      if (side == 0) { tl = INF; } else { tr = INF; }
    }
    let gl = tl < INF && n.lc == 0u; let gr = tr < INF && n.rc == 0u;
    if (gl && gr) { let near = select(n.r, n.l, tl <= tr); let far = select(n.l, n.r, tl <= tr); if (sp < 28) { stk[sp] = far; sp++; } cur = near; }
    else if (gl) { cur = n.l; } else if (gr) { cur = n.r; }
    else { if (sp == 0) { break; } sp--; cur = stk[sp]; }
  }
  return false;
}
// mask bits: 1 camera, 2 reflection/GI, 4 shadow
fn traceScene(o: vec3f, d: vec3f, tmax: f32, mask: u32, anyHit: bool) -> Hit {
  var h = Hit(tmax, -1, 0u, 0.0, 0.0); let id = safeInv(d);
  var st: array<u32, 12>; var sp = 0; var cur = U.tlasRoot;
  for (var guard = 0; guard < 128; guard++) {
    let n = nodes[cur];
    var tl = slab(o, id, n.lmin, n.lmax, h.t); var tr = slab(o, id, n.rmin, n.rmax, h.t);
    for (var k = 0; k < 2; k++) {
      let lft = (k == 0) == (tl <= tr); let c = select(n.rc, n.lc, lft); let tt = select(tr, tl, lft);
      if (c == 0u || c > 0xffffffu || tt >= INF || tt > h.t) { continue; }
      let first = select(n.r, n.l, lft);
      for (var i = first; i < first + min(c, 64u); i++) {
        let I = insts[i]; if ((I.flags & mask) == 0u) { continue; }
        let p = vec4f(o, 1.0); let lo = vec3f(dot(I.inv0, p), dot(I.inv1, p), dot(I.inv2, p));
        let ld = vec3f(dot(I.inv0.xyz, d), dot(I.inv1.xyz, d), dot(I.inv2.xyz, d));
        if (blas(lo, ld, I.root, i32(i), &h, anyHit && (I.flags & 16u) == 0u)) { return h; }
      }
    }
    let gl = tl < h.t && n.lc == 0u; let gr = tr < h.t && n.rc == 0u;
    if (gl && gr) { let near = select(n.r, n.l, tl <= tr); let far = select(n.l, n.r, tl <= tr); if (sp < 12) { st[sp] = far; sp++; } cur = near; }
    else if (gl) { cur = n.l; } else if (gr) { cur = n.r; }
    else { if (sp == 0) { break; } sp--; cur = st[sp]; }
  }
  return h;
}

// ───────────────────────── environment and lights ─────────────────────────
fn envUV(d: vec3f) -> vec2f { let x = d.x * U.envRot.x - d.z * U.envRot.y; let z = d.x * U.envRot.y + d.z * U.envRot.x; return vec2f(atan2(x, z) * 0.5 * INV_PI + 0.5, acos(clamp(d.y, -1.0, 1.0)) * INV_PI); }
fn envDir(uv: vec2f) -> vec3f { let ph = (uv.x - 0.5) * 2.0 * PI; let th = uv.y * PI; let s = sin(th); let x = sin(ph) * s; let z = cos(ph) * s; return vec3f(x * U.envRot.x + z * U.envRot.y, cos(th), -x * U.envRot.y + z * U.envRot.x); }
fn envRad(d: vec3f) -> vec3f { return textureSampleLevel(envTex, sampRep, envUV(d), 0.0).rgb * U.envGain; }
// cdf layout: [marginal h+1][row h * (w+1)]
fn envPdf(d: vec3f) -> f32 {
  let uv = envUV(d); let w = U.envSize.x; let h = U.envSize.y; let x = min(u32(uv.x * f32(w)), w - 1u); let y = min(u32(uv.y * f32(h)), h - 1u);
  let pr = envCdf[y + 1u] - envCdf[y]; let o = h + 1u + y * (w + 1u); let pc = envCdf[o + x + 1u] - envCdf[o + x];
  let s = max(sin((f32(y) + 0.5) / f32(h) * PI), 1e-4); return pr * pc * f32(w) * f32(h) / (2.0 * PI * PI * s);
}
fn cdfFind(off: u32, n: u32, x: f32) -> u32 { var lo = 0u; var hi = n; for (var g = 0; g < 16; g++) { if (hi - lo <= 1u) { break; } let m = (lo + hi) >> 1u; if (envCdf[off + m] <= x) { lo = m; } else { hi = m; } } return lo; }
fn envSample(r: vec2f) -> vec3f {
  let w = U.envSize.x; let h = U.envSize.y; let y = cdfFind(0u, h, r.y); let c0 = envCdf[y]; let c1 = envCdf[y + 1u]; let fy = (r.y - c0) / max(c1 - c0, 1e-12);
  let o = h + 1u + y * (w + 1u); let x = cdfFind(o, w, r.x); let d0 = envCdf[o + x]; let d1 = envCdf[o + x + 1u]; let fx = (r.x - d0) / max(d1 - d0, 1e-12);
  return envDir(vec2f((f32(x) + fx) / f32(w), (f32(y) + fy) / f32(h)));
}
fn sdRR(p: vec2f, b: vec2f, r: f32) -> f32 { let q = abs(p) - b + r; return length(max(q, vec2f(0.0))) + min(max(q.x, q.y), 0.0) - r; }
fn leaf(p: vec2f, a: f32, w: f32, l: f32) -> f32 { let c = cos(a); let s = sin(a); let q = vec2f(p.x * c + p.y * s, -p.x * s + p.y * c); let t = clamp(q.x / l, 0.0, 1.0); let hw = w * sqrt(max(4.0 * t * (1.0 - t), 0.0)) * (1.0 - 0.35 * t); return select(1.0, abs(q.y) - hw, q.x > 0.0 && q.x < l); }
${goboWGSL}
fn goboMask(k: u32, p: vec2f, seed: f32) -> f32 {
  if (k == 1u) { // window: 2x3 panes
    let q = p; if (abs(q.x) > 1.0 || abs(q.y) > 1.5) { return 0.0; }
    let c = abs(fract(vec2f(q.x, q.y) + vec2f(0.0, 0.5)) - 0.5); return select(1.0, 0.0, c.x > 0.455 || c.y > 0.455); }
  if (k == 2u) { return smoothstep(0.30, 0.34, abs(fract(p.y * 2.5) - 0.5)); } // blinds
  if (k == 3u) { // palm fronds
    var m = 1.0;
    for (var f = 0; f < 3; f++) { let ff = f32(f); let o = vec2f(-1.5 + ff * 0.9, -1.1 + 0.5 * sin(ff * 2.3 + seed)); let sa = 0.5 + ff * 0.42 + 0.15 * sin(seed * 1.7 + ff); let dir = vec2f(cos(sa), sin(sa)); let q = p - o; let al = dot(q, dir);
      if (abs(dot(q, vec2f(-dir.y, dir.x))) < 0.018 && al > 0.0 && al < 2.3) { m = 0.0; }
      let k0 = floor(al / 0.13); for (var j = -5; j <= 1; j++) { let t = (k0 + f32(j)) * 0.13; if (t < 0.15 || t > 2.3) { continue; } let b = o + dir * t; let ln = 0.78 * sqrt(max(sin(clamp(t / 2.4, 0.0, 1.0) * PI), 0.0)); 
        if (leaf(p - b, sa + 0.72, 0.034, ln) < 0.0 || leaf(p - b, sa - 0.72, 0.034, ln) < 0.0) { m = 0.0; } } }
    return m; }
  if (k == 4u) { return gLeaves(p, seed); } // foliage
  if (k == 5u) { return select(1.0, 0.0, abs(p.x) > 0.16); } // slit
  if (k == 6u) { return select(0.0, 1.0, dot(p, p) < 0.5); } // iris
  if (k == 7u) { return gCaustic(p, seed); } // light through water
  return 1.0;
}
/** Radiance leaving light L at offset (a,b) in [-1,1]^2 toward direction w (light -> scene). */
fn lightRad(L: Light, a: f32, b: f32, w: vec3f) -> vec3f {
  let c = dot(L.n, w); if (c <= 0.0) { return vec3f(0.0); }
  var e = 1.0;
  if (L.kind == 1u) { let r = sqrt(a * a + b * b); if (r > 1.0) { return vec3f(0.0); } if (L.edge > 0.0) { e = 1.0 - smoothstep(1.0 - L.edge, 1.0, r); } }
  else if (L.edge > 0.0) { let k = 1.0 - L.edge; e = (1.0 - smoothstep(k, 1.0, abs(a))) * (1.0 - smoothstep(k, 1.0, abs(b))); }
  e *= mix(1.0, 0.5 + 0.5 * b, L.grad);
  if (L.spread > 0.0) { e *= pow(c, L.spread); }
  if (L.gobo.x > 0.0) { let d = L.gobo.y; let p = (L.u * a * L.su + L.v * b * L.sv) + w * (d / c); var q = vec2f(dot(p, L.u), dot(p, L.v)) / L.gobo.z; let cr = cos(L.gobo.w); let sr = sin(L.gobo.w); q = vec2f(q.x * cr - q.y * sr, q.x * sr + q.y * cr); e *= goboMask(u32(L.gobo.x), q, L.seed); }
  return L.color * e;
}
struct LHit { t: f32, id: i32, rad: vec3f, pdf: f32 };
fn lightWeight(L: Light, p: vec3f) -> f32 { let d = p - L.pos; let c = dot(d, L.n); let d2 = dot(d, d) + L.area * 0.25; return select(max(c / sqrt(d2), 0.03), 0.0, c < -max(L.su, L.sv)) * lum(L.color) * L.area / d2; }
fn lightHit(o: vec3f, d: vec3f, tmax: f32, cam: bool) -> LHit {
  var r = LHit(tmax, -1, vec3f(0.0), 0.0);
  for (var i = 0u; i < U.nLights; i++) { let L = lights[i]; if ((L.vis & select(2u, 1u, cam)) == 0u) { continue; }
    let dn = dot(d, L.n); if (dn >= -1e-6) { continue; } let t = dot(L.pos - o, L.n) / dn; if (t <= 1e-4 || t >= r.t) { continue; }
    let q = o + d * t - L.pos; let a = dot(q, L.u) / L.su; let b = dot(q, L.v) / L.sv; if (abs(a) > 1.0 || abs(b) > 1.0) { continue; }
    if (L.kind == 1u && a * a + b * b > 1.0) { continue; }
    r.t = t; r.id = i32(i); r.rad = lightRad(L, a, b, -d); r.pdf = t * t / (-dn * L.area); }
  return r;
}
fn pickLight(p: vec3f, r: f32, pdf: ptr<function, f32>) -> i32 {
  var tot = 0.0; for (var i = 0u; i < U.nLights; i++) { tot += lightWeight(lights[i], p); } if (tot <= 0.0) { return -1; }
  var x = r * tot; var last = -1; var lw = 0.0;
  for (var i = 0u; i < U.nLights; i++) { let w = lightWeight(lights[i], p); if (w <= 0.0) { continue; } last = i32(i); lw = w; if (x < w) { break; } x -= w; }
  *pdf = lw / tot; return last;
}
fn pickPdf(p: vec3f, id: i32) -> f32 { var tot = 0.0; for (var i = 0u; i < U.nLights; i++) { tot += lightWeight(lights[i], p); } return lightWeight(lights[id], p) / max(tot, 1e-20); }

// ───────────────────────── surface ─────────────────────────
struct Surf {
  p: vec3f, ng: vec3f, n: vec3f, lp: vec3f, t: vec3f, b: vec3f,
  base: vec3f, metal: f32, ax: f32, ay: f32, coat: f32, ac: f32, nc: vec3f,
  f0: f32, emis: vec3f, kind: u32, trans: f32, film: f32, sheen: f32, ior: f32, sharp: vec3f, absorb: vec3f, back: bool, vis: f32,
};
fn screenTex(i: i32, uv: vec2f, lod: f32) -> vec4f {
  switch i { ${Array.from({ length: MAX_SCREENS }, (_, i) => `case ${i}: { return textureSampleLevel(scr${i}, samp, uv, lod); }`).join(' ')} default: { return vec4f(0.0); } }
}
fn screenDim(i: i32) -> vec2f { switch i { ${Array.from({ length: MAX_SCREENS }, (_, i) => `case ${i}: { return vec2f(textureDimensions(scr${i})); }`).join(' ')} default: { return vec2f(1.0); } } }
var<private> pcoc: f32 = 0.0; // blur disc of the lens at the hit, in cm; only while the camera sees the surface directly
fn box1(x: f32, h: f32, w: f32) -> f32 { return clamp((h - abs(x)) / w + 0.5, 0.0, 1.0); }
/** The display's own structure as a close lens sees it: striped LCD cells or diamond OLED dots. w is the footprint in panel pixels. */
fn panelPx(m: Mat, uv: vec2f, w0: f32) -> vec3f {
  let np = m.base2.x * vec2f(1.0, m.scr.y / m.scr.x); let pq = uv * np; let id = floor(pq); let f = pq - id - 0.5; let w = max(w0, 0.05);
  let c = screenTex(m.tex, (id + 0.5) / np, 0.0).rgb; var k: vec3f;
  if (m.base2.z < 0.5) { k = 3.5 * box1(f.y, 0.41, w) * vec3f(box1(f.x + 0.33, 0.125, w), box1(f.x, 0.125, w), box1(f.x - 0.33, 0.125, w)); }
  else { let odd = fract((id.x + id.y) * 0.5) > 0.25; let g = box1(length(f + vec2f(0.25, 0.0)), 0.18, w); let q = box1(length(f - vec2f(0.25, 0.0)), 0.25, w); k = vec3f(select(6.6, 0.0, odd) * q, 6.6 * g, select(0.0, 6.6, odd) * q); }
  return c * (k + 0.05); }
fn matS(l: i32, uv: vec2f, lod: f32) -> vec4f { return textureSampleLevel(matTex, sampRep, uv, l, lod); }

fn weave(p: vec3f) -> f32 { let w = vec2f(p.x, p.y + p.z); let c = floor(w); let f = fract(w); let o = (i32(c.x) + i32(c.y)) & 1; let a = select(f.x, f.y, o == 0); let b = select(f.y, f.x, o == 0); return sin(a * PI) * (0.55 + 0.45 * sin(b * PI)); }
/** Height gradient of a finish in feature space. */
fn bump(q: vec3f, kind: u32) -> vec3f {
  var sa = vec3f(1.0); var sb = vec3f(1.0); var oc = 0; var ab = 0.0; var g = vec3f(0.0);
  switch kind {
    case 1u: { oc = 2; }                                                    // bead blast
    case 2u: { oc = 2; sa = vec3f(0.015, 1.0, 1.0); }                       // brushed along x
    case 3u: { let v = weave(q); let e = 0.03; g = vec3f(weave(q + vec3f(e, 0.0, 0.0)) - v, weave(q + vec3f(0.0, e, 0.0)) - v, 0.0) / e; g.z = g.y; ab = 0.18; sb = vec3f(6.0); }
    case 4u: { oc = 5; ab = -1.0; sb = vec3f(3.1); }                        // concrete, with pits
    case 5u: { oc = 4; sa = vec3f(0.35, 1.0, 1.0); ab = 0.35; sb = vec3f(0.6, 14.0, 14.0); } // wood
    case 6u: { oc = 5; }                                                    // plaster
    case 7u: { oc = 3; }                                                    // water
    case 8u: { var id: vec3f; var f1: f32; let c = cell(q, &id, &f1); let t = clamp(c.w / 0.35, 0.0, 1.0); g = c.xyz * (6.0 * t * (1.0 - t) / 0.35 * 0.7); ab = 0.2; sb = vec3f(4.0); } // leather
    default: { }
  }
  if (oc > 0) { g += fbmd(q * sa, oc).xyz * sa; }
  if (ab != 0.0) { let n = nz(q * sb); var k = ab; if (ab < 0.0) { let t = clamp((n.w - 0.80) / 0.06, 0.0, 1.0); k = -0.55 * 6.0 * t * (1.0 - t) / 0.06 * 0.25; } g += n.xyz * sb * k; }
  return g;
}
/** Broken stone in cement: three sizes of angular chip, large over small. Same formula in raster.ts. */
fn terrazzo(q: vec3f, base: vec3f, accent: vec3f) -> vec3f {
  var c = base * (0.95 + 0.1 * vnoise(q * 11.0)); var s = 5.6;
  for (var l = 0; l < 3; l++) { var id: vec3f; var f1: f32; let e = cell(q * s + f32(l) * 13.7, &id, &f1).w - 0.12 - 0.45 * id.z * id.z;
    if (id.x < 0.5 && e > 0.0) { let v = fract(id.z * 7.13 + id.x * 3.1); c = accent * (0.6 + 0.6 * v); if (id.y > 0.34) { c = vec3f(0.80, 0.765, 0.71) * (0.86 + 0.2 * v); } if (id.y > 0.60) { c = vec3f(0.46, 0.43, 0.40) * (0.7 + 0.6 * v); } if (id.y > 0.86) { c = vec3f(0.12, 0.11, 0.11) * (0.7 + v); } c *= 0.88 + 0.24 * vnoise(q * 6.0 + id * 9.0); }
    s *= 0.42; }
  return c; }
fn albedoVar(p: vec3f, m: Mat) -> vec3f {
  if (m.finish < 4u || m.finish == 7u || m.finish == 8u) { return m.base; }
  let q = p * m.fscale;
  if (m.finish == 10u) { return terrazzo(q, m.base, m.base2); }
  // shared domain-warped field, parameterised per material
  var s0 = vec3f(0.12); var s1 = vec3f(1.3); var w0 = 0.0; if (m.finish == 5u) { s0 = vec3f(0.018, 0.13, 0.13); s1 = vec3f(0.5, 11.0, 11.0); } if (m.finish == 9u) { s0 = vec3f(0.22); s1 = vec3f(0.30, 0.18, 0.11); w0 = 1.5; }
  let a = fbm(q * s0, 4); let b = fbm(q * s1 + a * w0, 5);
  if (m.finish == 4u) { return mix(m.base, m.base2, clamp((a - 0.32) * 2.2, 0.0, 1.0)) * (0.86 + 0.28 * b); }
  if (m.finish == 5u) { let r = length(vec2f(q.y * 0.42 + 3.4 * (a - 0.5), q.z * 0.5 + 1.7)) * 1.55 + 1.9 * a; let t = fract(r); let g = t * t * (1.0 - smoothstep(0.86, 1.0, t)); let v = 0.35 + 0.65 * fract(sin(floor(r) * 12.9898) * 437.585); return mix(m.base, m.base2, clamp(g * v * 0.95 + (b - 0.5) * 0.85 + 0.55 * smoothstep(0.58, 0.72, b) + (a - 0.5) * 0.5 + 0.12, 0.0, 1.0)); }
  if (m.finish == 6u) { return m.base * (0.9 + 0.2 * a); }
  let v0 = abs(b - 0.49); let gate = smoothstep(0.40, 0.58, a); let cloud = (1.0 - smoothstep(0.0, 0.14, v0)) * 0.30; let line = (1.0 - smoothstep(0.0, 0.012 + 0.03 * gate, v0)) * (0.25 + 0.6 * gate); return mix(m.base * (0.95 + 0.1 * a), m.base2, clamp(cloud * gate + line, 0.0, 1.0)); // marble
}

/** Light round a display. Same formula as HALO in raster.ts. */
fn haloLight(m: Mat, q: vec2f) -> vec4f {
  let sd = sdRR(q, m.scr.xy, m.scr.z); let reach = m.aniso; if (sd > reach) { return vec4f(0.0); }
  let wh = max(m.isl.zw, vec2f(0.01)); let D = sdRR(q - m.isl.xy, wh, min(wh.x, wh.y) * 0.6); let x = (D - m.absorb.x) / max(m.absorb.y, 0.01); let b = exp(-x * x); let a = m.absorb.z;
  let S = m.scr.w * (1.0 + 0.5 * a); let ot = max(sd - a * (0.12 + 0.75 * b) * m.scr.w, 0.0); let it = max(-sd, 0.0);
  let e = clamp(q, -m.scr.xy * 0.82, m.scr.xy * 0.82); let dim = screenDim(m.tex); let lod = max(log2(max(dim.x, dim.y)) - 5.0, 0.0);
  var c = vec3f(0.0); for (var i = 0; i < 16; i++) { let f = f32(i) + 0.5; let g = f * 2.39996; let t = clamp(e + vec2f(cos(g), sin(g)) * sqrt(f / 16.0) * m.scr.x * 0.42, -m.scr.xy * 0.97, m.scr.xy * 0.97) / (2.0 * m.scr.xy); c += screenTex(m.tex, vec2f(t.x + 0.5, 0.5 - t.y), lod).rgb; } c *= m.coat / 16.0; c = max(c - min(c.r, min(c.g, c.b)) * 0.72, vec3f(0.0));
  let an = -m.rough * mix(2.1, 0.1, clamp(0.5 + 0.5 * (q.x + q.y * 0.12) / m.scr.x, 0.0, 1.0)) * exp(-ot / (S * 1.6)); let k = vec3f(0.57735); let cs = cos(an); c = max(c * cs + cross(k, c) * sin(an) + k * dot(k, c) * (1.0 - cs), vec3f(0.0)); let own = mix(m.base, m.base2, smoothstep(0.0, 1.0, 0.5 + 0.5 * (q.x + q.y * 0.3) / (m.scr.x + 0.3 * m.scr.y))); c = mix(c, own, m.metal);
  if (m.coatRough > 0.0) { let ph = 1.15 * (1.0 - exp(-ot / (S * 0.72))) + 0.22 * sin(atan2(q.y / m.scr.y, q.x / m.scr.x) * 2.0 + 0.7) + m.rough * 0.16; let sp = vec3f(0.5) + 0.5 * cos(6.2832 * (vec3f(ph) + vec3f(0.0, 0.33, 0.67))); c = mix(c, mix(sp * sp, vec3f(0.5) + 0.5 * sp, 0.45 * m.spec), m.coatRough); }
  c += dot(c, vec3f(0.3333)) * 0.13;
  let bu = a * (0.12 + 0.75 * b) * m.scr.w + 1e-3; let dip = 1.0 - 0.5 * min(a, 1.0) * smoothstep(0.0, 0.35, sd / bu) * (1.0 - smoothstep(0.6, 1.05, sd / bu));
  let p = dip * (1.15 * exp(-pow(ot / (0.2 * S), 1.5)) + 0.5 * exp(-ot / (0.5 * S))) * exp(-pow(it / (0.13 * min(m.scr.w, 1.15)), 1.05)) * (1.0 - smoothstep(reach * 0.6, reach, sd));
  let g = m.misc * (1.0 + a * (0.1 + 0.45 * b)); let paint = c; c *= p * g * 1.5; let pk = max(c.r, max(c.g, c.b)); c = mix(1.0 - exp(-c), c * (1.0 - exp(-pk)) / max(pk, 1e-4), 0.7);
  let al = 1.0 - exp(-1.7 * p * g); return vec4f(mix(c, min(paint, vec3f(1.0)) * al, m.spec), al * m.spec); }
fn shade(h: Hit, o: vec3f, d: vec3f, cone: f32) -> Surf {
  var s: Surf; let I = insts[h.inst]; let T = triV[h.tri]; let S = triS[h.tri];
  let w = 1.0 - h.u - h.v;
  s.lp = T.v0 + T.e1 * h.u + T.e2 * h.v;
  let lp4 = vec4f(s.lp, 1.0); s.p = vec3f(dot(I.fwd0, lp4), dot(I.fwd1, lp4), dot(I.fwd2, lp4));
  let toW = transpose(mat3x3f(I.inv0.xyz, I.inv1.xyz, I.inv2.xyz)); // columns -> inverse transpose applied below
  let gl = cross(T.e1, T.e2); s.ng = normalize(I.inv0.xyz * gl.x + I.inv1.xyz * gl.y + I.inv2.xyz * gl.z);
  let nl = normalize(octDec(S.n0) * w + octDec(S.n1) * h.u + octDec(S.n2) * h.v);
  s.n = normalize(I.inv0.xyz * nl.x + I.inv1.xyz * nl.y + I.inv2.xyz * nl.z);
  s.back = dot(s.ng, d) > 0.0; if (s.back) { s.ng = -s.ng; } if (dot(s.n, s.ng) < 0.0) { s.n = -s.n; }
  // keep the shading normal on the viewer's side
  let nd = dot(s.n, d); if (nd > -0.01) { s.n = normalize(s.n - d * (nd + 0.012)); }
  let m = mats[I.matOff + S.mat];
  s.kind = m.kind; s.base = m.base; s.metal = m.metal; s.trans = m.trans; s.film = m.film; s.sheen = m.sheen; s.ior = m.ior; s.emis = m.emis; s.f0 = 0.08 * m.spec; s.absorb = m.absorb; s.vis = m.misc;
  var rough = m.rough; var crough = m.coatRough; s.coat = m.coat; s.nc = s.n; s.sharp = vec3f(0.0);
  let foot = cone * h.t / max(abs(dot(s.n, d)), 0.15);
  let uv = unpack2x16float(S.uv0) * w + unpack2x16float(S.uv1) * h.u + unpack2x16float(S.uv2) * h.v;
  if (m.kind == 4u) { let hl = haloLight(m, s.lp.xy); s.sharp = hl.rgb; s.vis = 1.0 - hl.w; return s; }
  if (m.kind == 1u) { // display behind cover glass
    let q = s.lp.xy - m.isl.zw; let sd = sdRR(q, m.scr.xy, m.scr.z); let aa = max(foot * 0.5, 1e-5);
    s.vis = 1.0; var on = select(0.0, 1.0, sd < 0.0 && nl.z > 0.5);
    let hole = m.absorb; // cy, half width, half height of the camera cutout
    if (hole.z > 0.0 && sdRR(q - vec2f(m.scr.w, hole.x), vec2f(hole.y, hole.z), select(min(hole.y, hole.z), m.misc, m.misc > 0.0)) < 0.0) { on = 0.0; }
    if (on > 0.0) {
      var tuv = q / (2.0 * m.scr.xy); tuv = vec2f(tuv.x + 0.5, 0.5 - tuv.y);
      let dim = screenDim(m.tex); let ft = max(foot, pcoc * 0.22); let tx = ft / (2.0 * m.scr.x) * dim.x; let lod = max(log2(max(tx, 1e-4)) - 0.35, 0.0);
      let c = screenTex(m.tex, tuv, lod); var px = c.rgb; let pw = ft / (2.0 * m.scr.x) * m.base2.x; let pk = m.base2.y * (1.0 - smoothstep(0.3, 0.75, pw));
      if (m.base2.x > 0.0 && pk > 0.0) { px = mix(px, panelPx(m, tuv, pw), pk); } s.sharp = px * m.emis.x; s.base = vec3f(0.004); s.vis = select(1.0, c.a, m.emis.z > 0.5);
    }
  } else {
    if (m.tex >= 0) { // photographic texture set: albedo, normal(xy)+rough(z)
      var tuv = uv; if (m.isl.x > 0.0) { let an = abs(nl); let pp = s.lp * m.isl.x; tuv = select(select(pp.xy, pp.zy, an.x > an.z), pp.xz, an.y > max(an.x, an.z)); }
      let dim = f32(textureDimensions(matTex).x); let lod = max(log2(max(foot * max(m.isl.x, 0.02) * dim, 1e-4)), 0.0);
      let a = matS(m.tex, tuv, lod); let nr = matS(m.tex + 1, tuv, lod); s.base = a.rgb * m.base; rough = clamp(rough * nr.z * 2.0, 0.02, 1.0);
      let nt = (nr.xy * 2.0 - 1.0) * m.fstr; let tb = onb(s.n); var T1 = normalize(cross(vec3f(0.0, 0.0, -1.0), s.n)); if (abs(s.n.z) > 0.9) { T1 = vec3f(1.0, 0.0, 0.0); } let B1 = cross(s.n, T1); s.n = normalize(s.n + T1 * nt.x + B1 * nt.y);
    } else if (m.finish > 0u) {
      s.base = albedoVar(s.lp, m);
      if (m.fstr > 0.0) {
        var sc = m.fscale; if (m.finish == 9u || m.finish == 10u) { sc = 0.0; }
        if (sc > 0.0) {
          let feat = 1.0 / sc; let fade = clamp(1.4 - foot / feat * 0.7, 0.0, 1.0); // fade detail under the pixel footprint into roughness
          if (fade > 0.0) { let g = bump(s.lp * sc, m.finish); let gw = I.inv0.xyz * g.x + I.inv1.xyz * g.y + I.inv2.xyz * g.z; let gt = gw - s.n * dot(gw, s.n); let sn = s.n; s.n = normalize(s.n - gt * m.fstr * fade); if (dot(s.n, d) > -0.02) { s.n = normalize(s.n - d * (dot(s.n, d) + 0.03)); } }
          if (m.finish <= 2u) { rough = sqrt(rough * rough + (1.0 - fade) * (1.0 - fade) * m.fstr * m.fstr * 0.22); }
        }
      }
    }
  }
  if (m.trans > 0.5 && nl.z > 0.7) { // printed detail
    let q = s.lp.xy / (2.0 * m.scr.xy); let dim = screenDim(${MAX_SCREENS - 1}); let lod = max(log2(max(foot / (2.0 * m.scr.x) * dim.x, 1e-4)) - 0.5, 0.0); let c = screenTex(${MAX_SCREENS - 1}, vec2f(q.x + 0.5, 0.5 - q.y), lod); let k = select(c.g, c.r, m.trans < 1.5); s.base = mix(s.base, m.base2, k); s.metal *= 1.0 - k; }
  if (m.sheen < 0.0) { // glass handling marks: smudges and fine dust, applied to the coat
    let k = -m.sheen; s.sheen = 0.0; let sm = fbm(s.lp * vec3f(0.55, 0.8, 0.8) + 3.0, 4); let st = fbm(vec3f(s.lp.x * 2.6 + s.lp.y * 0.8, s.lp.y * 0.5, 1.0) + 11.0, 3); let f = smoothstep(0.42, 0.72, sm) * 0.7 + smoothstep(0.5, 0.75, st) * 0.45; crough = crough + k * f * 0.16;
  }
  let al = max(rough * rough, 0.0012); let as1 = sqrt(1.0 - 0.9 * abs(m.aniso)); s.ax = max(al / as1, 0.0012); s.ay = max(al * as1, 0.0012); if (m.aniso < 0.0) { let q = s.ax; s.ax = s.ay; s.ay = q; }
  s.ac = max(crough * crough, 0.0006);
  // tangent frame: anisotropy follows the object's local x axis, or circular around local z for misc == 2
  var tl = vec3f(1.0, 0.0, 0.0); if (m.misc == 2.0) { tl = normalize(vec3f(-s.lp.y, s.lp.x, 0.0) + vec3f(1e-5)); } if (m.misc == 3.0) { tl = vec3f(0.0, 1.0, 0.0); }
  var tw = I.fwd0.xyz * 0.0 + vec3f(dot(I.fwd0.xyz, tl), dot(I.fwd1.xyz, tl), dot(I.fwd2.xyz, tl)); tw = tw - s.n * dot(tw, s.n); if (dot(tw, tw) < 1e-8) { tw = onb(s.n)[0]; }
  s.t = normalize(tw); s.b = cross(s.n, s.t);
  return s;
}

// ───────────────────────── BSDF ─────────────────────────
fn D_ggx(h: vec3f, ax: f32, ay: f32) -> f32 { let q = vec3f(h.x / ax, h.y / ay, h.z); let k = dot(q, q); return 1.0 / (PI * ax * ay * k * k); }
fn lam(v: vec3f, ax: f32, ay: f32) -> f32 { let q = vec2f(v.x * ax, v.y * ay); return (sqrt(1.0 + dot(q, q) / max(v.z * v.z, 1e-9)) - 1.0) * 0.5; }
fn vndf(v: vec3f, ax: f32, ay: f32, r: vec2f) -> vec3f { // Dupuy & Benyoub 2023 spherical caps
  let vh = normalize(vec3f(v.x * ax, v.y * ay, v.z)); let phi = 2.0 * PI * r.x; let z = (1.0 - r.y) * (1.0 + vh.z) - vh.z; let st = sqrt(clamp(1.0 - z * z, 0.0, 1.0)); let c = vec3f(st * cos(phi), st * sin(phi), z); let h = c + vh; return normalize(vec3f(h.x * ax, h.y * ay, max(h.z, 1e-6)));
}
fn pow5(x: f32) -> f32 { let y = x * x; return y * y * x; }
fn filmTint(c: f32, th: f32) -> vec3f { let k = 4.0 * PI * th * 1.38 * sqrt(max(1.0 - (1.0 - c * c) / (1.38 * 1.38), 0.0)); return 0.5 + 0.5 * cos(k / vec3f(0.65, 0.532, 0.45)); }
fn fresM(s: ptr<function, Surf>, c: f32) -> vec3f { // metal/dielectric blended F0
  let F0 = mix(vec3f((*s).f0), (*s).base, (*s).metal); var f = F0 + (max(vec3f(1.0 - 0.0), F0) - F0) * pow5(1.0 - c); if ((*s).film > 0.0) { f *= mix(vec3f(1.0), 1.3 * filmTint(c, (*s).film), 0.62); } return min(f, vec3f(1.0)); }
fn fresC(c: f32) -> f32 { return 0.04 + 0.96 * pow5(1.0 - c); }
struct Lobes { pc: f32, ps: f32, pd: f32, kc: f32 };
fn lobes(s: ptr<function, Surf>, nv: f32, ncv: f32) -> Lobes {
  let fc = (*s).coat * fresC(ncv); let F = fresM(s, nv); let ds = (1.0 - (*s).metal) * lum((*s).base); let sp = lum(F);
  var l: Lobes; l.kc = 1.0 - fc; let c = fc; let b = 1.0 - fc; let sm = max(sp + ds, 1e-5); l.pc = select(0.0, clamp(c * 1.0, 0.18, 0.9), (*s).coat > 0.0); let r = 1.0 - l.pc; l.ps = r * clamp(sp / sm, 0.12, 0.98); if (ds <= 0.0) { l.ps = r; } l.pd = r - l.ps; return l;
}
fn evalB(s: ptr<function, Surf>, V: vec3f, L: vec3f, pdf: ptr<function, f32>) -> vec3f {
  *pdf = 0.0; if (dot((*s).ng, L) <= 0.0) { return vec3f(0.0); }
  let n = (*s).n; let v = vec3f(dot((*s).t, V), dot((*s).b, V), dot(n, V)); let l = vec3f(dot((*s).t, L), dot((*s).b, L), dot(n, L));
  let H = normalize(V + L); let vh = max(dot(V, H), 0.0); let nv = max(v.z, 1e-4);
  let ncv = max(dot((*s).nc, V), 1e-4); let ncl = dot((*s).nc, L); let lb = lobes(s, nv, ncv); var f = vec3f(0.0);
  if ((*s).coat > 0.0 && ncl > 0.0) { let tb = onb((*s).nc); let hc = vec3f(dot(tb[0], H), dot(tb[1], H), dot((*s).nc, H)); let D = D_ggx(hc, (*s).ac, (*s).ac); let vv = vec3f(0.0, sqrt(max(1.0 - ncv * ncv, 0.0)), ncv); let ll = vec3f(0.0, sqrt(max(1.0 - ncl * ncl, 0.0)), ncl); let a = lam(vv, (*s).ac, (*s).ac); let b = lam(ll, (*s).ac, (*s).ac);
    f += vec3f((*s).coat * fresC(vh) * D / ((1.0 + a + b) * 4.0 * ncv)); *pdf += lb.pc * D / ((1.0 + a) * 4.0 * ncv); }
  if (l.z > 0.0) {
    let h = vec3f(dot((*s).t, H), dot((*s).b, H), dot(n, H)); let D = D_ggx(h, (*s).ax, (*s).ay); let a = lam(vec3f(v.xy, nv), (*s).ax, (*s).ay); let b = lam(l, (*s).ax, (*s).ay); let F = fresM(s, vh);
    let kl = 1.0 - (*s).coat * fresC(max(ncl, 0.0)); let kk = lb.kc * kl;
    // multiple-scattering compensation (Turquin 2019, fitted)
    let ra = sqrt((*s).ax * (*s).ay); let Ess = 1.0 - ra * (0.28 + 0.35 * ra) * (1.0 - 0.45 * pow5(1.0 - nv)) * 0.9; let F0 = mix(vec3f((*s).f0), (*s).base, (*s).metal); let ms = 1.0 + F0 * (1.0 / max(Ess, 0.3) - 1.0);
    f += F * ms * (kk * D / ((1.0 + a + b) * 4.0 * nv)); *pdf += lb.ps * D / ((1.0 + a) * 4.0 * nv);
    let kd = (1.0 - (*s).metal) * (1.0 - lum(F)); f += (*s).base * (kd * kk * INV_PI * l.z); *pdf += lb.pd * l.z * INV_PI;
    if ((*s).sheen > 0.0) { let sh = 1.0 - max(h.z, 0.0); let Ds = (2.0 + 3.3) * pow(max(1.0 - h.z * h.z, 0.0), 1.65) * INV_PI * 0.5; f += (*s).sheen * mix(vec3f(1.0), (*s).base, 0.6) * Ds * l.z / (4.0 * (l.z + nv - l.z * nv)); }
  }
  return f;
}
fn sampleB(s: ptr<function, Surf>, V: vec3f, r: vec2f, rl: f32) -> vec3f {
  let nv = max(dot((*s).n, V), 1e-4); let ncv = max(dot((*s).nc, V), 1e-4); let lb = lobes(s, nv, ncv);
  if (rl < lb.pc) { let tb = onb((*s).nc); let v = vec3f(dot(tb[0], V), dot(tb[1], V), ncv); let h = vndf(v, (*s).ac, (*s).ac, r); return reflect(-V, normalize(tb * h)); }
  if (rl < lb.pc + lb.ps) { let v = vec3f(dot((*s).t, V), dot((*s).b, V), nv); let h = vndf(v, (*s).ax, (*s).ay, r); return reflect(-V, normalize((*s).t * h.x + (*s).b * h.y + (*s).n * h.z)); }
  let ph = 2.0 * PI * r.x; let sr = sqrt(r.y); let tb = onb((*s).n); return normalize(tb * vec3f(sr * cos(ph), sr * sin(ph), sqrt(max(1.0 - r.y, 0.0))));
}
fn fresD(c: f32, eta: f32) -> f32 { let g2 = eta * eta - 1.0 + c * c; if (g2 <= 0.0) { return 1.0; } let g = sqrt(g2); let a = (g - c) / (g + c); let b = (c * (g + c) - 1.0) / (c * (g - c) + 1.0); return 0.5 * a * a * (1.0 + b * b); }

fn offs(p: vec3f, n: vec3f, scale: f32) -> vec3f { let e = 2e-4 + 1.2e-6 * max(max(abs(p.x), abs(p.y)), max(abs(p.z), scale)); return p + n * e; }
fn pwr(a: f32, b: f32) -> f32 { let x = a * a; return x / (x + b * b); }

fn lensPoint(r: vec2f) -> vec2f {
  let rr = sqrt(r.x); var p: vec2f;
  if (U.blades >= 3.0) { let n = U.blades; let k = floor(r.y * n); let f = fract(r.y * n); let a0 = (k / n) * 2.0 * PI + U.bladeRot; let a1 = ((k + 1.0) / n) * 2.0 * PI + U.bladeRot; let v0 = vec2f(cos(a0), sin(a0)); let v1 = vec2f(cos(a1), sin(a1)); p = rr * mix(v0, v1, f); // rounded blades
    let th = r.y * 2.0 * PI + U.bladeRot; p = mix(p, rr * vec2f(cos(th), sin(th)), 0.35); }
  else { let th = r.y * 2.0 * PI; p = rr * vec2f(cos(th), sin(th)); }
  return p;
}

@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) gid: vec3u) {
  let px = gid.xy + U.tileOrg; if (px.x >= U.size.x || px.y >= U.size.y) { return; }
  let idx = px.y * U.size.x + px.x; let fp = px + U.winOrg;
  pxSeed = hashc(hashc(fp.x, fp.y), U.seed); dimI = 0u;
  // Gaussian-ish pixel filter via sum of uniforms (tent, radius 1.0 px)
  let rj = rnd2(); let tent = vec2f(select(1.0 - sqrt(2.0 - 2.0 * rj.x), sqrt(2.0 * rj.x) - 1.0, rj.x < 0.5), select(1.0 - sqrt(2.0 - 2.0 * rj.y), sqrt(2.0 * rj.y) - 1.0, rj.y < 0.5));
  let ndc = ((vec2f(fp) + 0.5 + tent * 0.85) / vec2f(U.full)) * 2.0 - 1.0;
  let bow = 1.0 + U.distort * (ndc.x * ndc.x * U.aspect * U.aspect + ndc.y * ndc.y) / (U.aspect * U.aspect + 1.0); // the lens bows the picture
  let sx = (ndc.x * bow + U.shift.x) * U.tanY * U.aspect; let sy = (-ndc.y * bow + U.shift.y) * U.tanY;
  var o = U.camPos; var d = normalize(U.camX * sx + U.camY * sy + U.camZ);
  if (U.aperture > 0.0) {
    var lp = lensPoint(rnd2()); lp.x *= U.anamorph;
    if (U.catEye > 0.0) { let c = vec2f(ndc.x, -ndc.y) * U.catEye; for (var k = 0; k < 4; k++) { if (length(lp + c * 0.9) <= 1.12) { break; } lp = lensPoint(rnd2()); lp.x *= U.anamorph; } }
    let fpnt = o + (U.camX * sx + U.camY * sy + U.camZ) * U.focus; o += (U.camX * lp.x + U.camY * lp.y) * U.aperture; d = normalize(fpnt - o); }
  let cone0 = 2.0 * U.tanY / f32(U.full.y); var cone = cone0;
  var thr = vec3f(1.0); var L = vec3f(0.0); var sharp = vec3f(0.0); var cov = 0.0; var ccov = 0.0; var cV = 0.0; var cU = 0.0; var alb = vec3f(0.0); var nrm = vec3f(0.0); var aov = false;
  var direct = true; var pdfB = 0.0; var spec = true; var inGlass = false; var gAbs = vec3f(0.0); var scatters = 0u; var catchRefl = false; var dead = false; var step = 0u; var firstT = 1e9; var gone = 0.0;
  // Shadow rays are queued and traced by the same call as path rays: one traversal in the program keeps compile time and divergence low.
  var sD: array<vec3f, 3>; var sC: array<vec3f, 3>; var sM: array<f32, 3>; var sN = 0u; var sI = 0u; var sO = vec3f(0.0); var sP = vec3f(0.0); var sT = vec3f(1.0); var sLeft = 0.0; var sCatch = false;
  for (var it = 0u; it < 72u; it++) {
    let sh = sI < sN; if (!sh && (dead || scatters > U.maxBounces || step > U.maxBounces + 8u)) { break; }
    let rd = select(d, sD[min(sI, 2u)], sh);
    var h = traceScene(select(o, sP, sh), rd, select(INF, sLeft, sh), select(select(2u, 1u, direct), 4u, sh), sh);
    if (sh) {
      var next = true;
      if (h.inst < 0) { let c = sC[sI] * sT; if (sCatch) { cV += c.x; } else { L += c; } }
      else { let I = insts[h.inst]; if ((I.flags & 16u) != 0u) { let m = mats[I.matOff + triS[h.tri].mat]; // thin glass attenuates; solid glass leaks a soft tint standing in for caustics
          if (m.kind == 1u && m.emis.z > 0.5) { let T = triV[h.tri]; let q = (T.v0 + T.e1 * h.u + T.e2 * h.v).xy - m.isl.zw; sT *= 1.0 - screenTex(m.tex, vec2f(q.x / (2.0 * m.scr.x) + 0.5, 0.5 - q.y / (2.0 * m.scr.y)), 1.0).a; let e = h.t + 1e-4 + h.t * 1e-6; sP += rd * e; sLeft -= e; next = sLeft <= 0.0 || sT.x < 0.01; }
          if (m.kind >= 2u) { sT *= m.base * select(m.misc, 0.92, m.kind == 2u); let e = h.t + 1e-4 + h.t * 1e-6; sP += rd * e; sLeft -= e; next = sLeft <= 0.0 || max(sT.x, max(sT.y, sT.z)) < 0.01; } } }
      if (next) { sI++; if (sI < sN) { sP = sO; sT = vec3f(1.0); sLeft = sM[sI]; } }
      continue; }
    step++; dimI = 2u + step * 8u;
    let tG = select(h.t, INF, h.inst < 0);
    let lh = lightHit(o, d, tG, direct); let fresh = catchRefl; catchRefl = false; // a floor reflection only shows geometry
    if (lh.id >= 0) { if (fresh) { break; }
      var w = 1.0; if (!spec) { w = pwr(pdfB, lh.pdf * pickPdf(o, lh.id)); } var c = thr * lh.rad * w; if (scatters > 1u) { c = min(c, vec3f(U.clampInd)); } L += c; if (direct) { cov = 1.0; if (!aov) { alb = vec3f(1.0); nrm = -d; aov = true; } } break; }
    if (h.inst < 0) { if (fresh) { break; }
      if (direct && U.envVisible <= 0.0) { cov = 1.0 - lum(thr); break; }
      if (direct) { cov = 1.0; if (firstT > 1e8) { firstT = h.t; } } var w = 1.0; if (!spec) { w = pwr(pdfB, envPdf(d)); } var c = thr * envRad(d) * w; if (scatters > 1u) { c = min(c, vec3f(U.clampInd)); } L += c; break; }
    if (inGlass) { thr *= exp(-gAbs * h.t); }
    h.t += gone; gone = 0.0; // the way through a halo still counts for focus and footprint
    pcoc = select(0.0, 2.0 * U.aperture * abs(h.t * dot(d, U.camZ) - U.focus) / U.focus, direct); var s = shade(h, o, d, cone); let V = -d; let I = insts[h.inst]; let r = rnd2(); let r2 = rnd2();
    if (s.kind == 4u) { if (direct) { sharp += thr * s.sharp; } else { L += min(thr * s.sharp * 0.6, vec3f(U.clampInd)); } thr *= s.vis; o = offs(s.p, d, h.t); gone = h.t; continue; } // light in the air
    let wd = select(-1e9, dot(s.p, U.wireA.xyz) - U.wireA.w, U.wire > 0.5 && direct && (I.flags & 32u) != 0u);
    if (wd > -1e6) { let e = wd / U.wireL.w; sharp += thr * U.wireG.rgb * (exp(-e * e) + 0.22 * exp(-abs(e) * 0.45)); }
    if (wd > 0.0) { // a drawing of it: every triangle outlined
      let T = triV[h.tri]; let ar = length(cross(T.e1, T.e2)); let ed = min(min(h.u * ar / length(T.e2), h.v * ar / length(T.e1)), (1.0 - h.u - h.v) * ar / max(length(T.e1 - T.e2), 1e-6)); let ft = cone * h.t;
      var g = U.wireF.rgb; let m = mats[I.matOff + triS[h.tri].mat];
      if (s.kind != 1u) { g = mix(U.wireL.rgb, g, smoothstep(ft * 0.2, ft * 1.3, ed)); }
      else { let q = s.lp.xy - m.isl.zw; if (sdRR(q, m.scr.xy, m.scr.z) < 0.0) { let uv = vec2f(q.x / (2.0 * m.scr.x) + 0.5, 0.5 - q.y / (2.0 * m.scr.y)); let e = vec2f(0.0016, 0.0016 * m.scr.x / m.scr.y); let k = vec3f(1.0);
        let gx = dot(screenTex(m.tex, uv + vec2f(e.x, 0.0), 1.0).rgb - screenTex(m.tex, uv - vec2f(e.x, 0.0), 1.0).rgb, k); let gy = dot(screenTex(m.tex, uv + vec2f(0.0, e.y), 1.0).rgb - screenTex(m.tex, uv - vec2f(0.0, e.y), 1.0).rgb, k); let gr = (0.5 - abs(fract(q / 0.45) - 0.5)) * 0.45;
        g = mix(mix(g, U.wireL.rgb, 0.48), g, smoothstep(ft * 0.2, ft * 1.3, min(gr.x, gr.y))); g = mix(g, select(U.wireL.rgb * 0.48, U.wireL.rgb, lum(U.wireL.rgb) > lum(U.wireF.rgb)), smoothstep(0.12, 0.6, length(vec2f(gx, gy)))); } }
      cov = 1.0; if (firstT > 1e8) { firstT = h.t; } sharp += thr * g * (0.45 + 0.55 * abs(dot(s.n, V))); break; }
    if (s.kind == 1u && r2.y >= s.vis && s.vis < 1.0) { o = offs(s.p, -s.ng, h.t); continue; } // cut-out artwork
    if (direct) { cov = 1.0; if (firstT > 1e8) { firstT = h.t; } }
    if (s.kind == 2u) { // thin glass
      let F = min(fresD(abs(dot(s.n, V)), 1.5) * 1.8, 1.0);
      let ft = select(vec3f(1.0), mix(vec3f(0.5), 1.1 * filmTint(abs(dot(s.n, V)), max(s.film, 0.001)), 0.6), s.film > 0.0);
      let pr = clamp(F, 0.08, 0.92);
      if (r.x < pr) { thr *= ft * F / pr; o = offs(s.p, s.ng, h.t); d = reflect(d, s.n); direct = false; spec = true; scatters++; if (!aov) { alb = vec3f(1.0); nrm = s.n; aov = true; } }
      else { thr *= s.base * (1.0 - F) / (1.0 - pr); o = offs(s.p, -s.ng, h.t); }
      continue; }
    if (s.kind == 3u) { // solid glass
      let tb = onb(s.n); var hm = s.n; if (s.ax > 0.0015) { let v = vec3f(dot(tb[0], V), dot(tb[1], V), max(dot(s.n, V), 1e-4)); hm = normalize(tb * vndf(v, s.ax, s.ay, r2)); }
      let c = max(dot(hm, V), 1e-4); let eta = select(s.ior, 1.0 / s.ior, s.back); let F = fresD(c, eta);
      if (!aov) { alb = mix(vec3f(1.0), s.base, 0.5); nrm = s.n; aov = true; }
      if (r.x < F) { d = reflect(d, hm); if (dot(d, s.ng) <= 0.0) { break; } o = offs(s.p, s.ng, h.t); direct = false; }
      else { let k = 1.0 / eta; let ct = sqrt(max(1.0 - k * k * (1.0 - c * c), 0.0)); d = normalize(d * k + hm * (k * c - ct)); o = offs(s.p, -s.ng, h.t); inGlass = !s.back; gAbs = s.absorb; thr *= s.base; if (s.ax > 0.03) { direct = false; } }
      spec = true; scatters += 1u; continue; }
    let on = offs(s.p, s.ng, h.t); let isC = (I.flags & 8u) != 0u && direct;
    if (isC) { ccov = lum(thr); if (!aov) { alb = vec3f(0.8); nrm = s.n; aov = true; } }
    else {
      if (s.kind == 1u) { // display light. Seen directly it goes to the sharp layer; otherwise it lights the scene.
        if (direct) { sharp += thr * s.sharp; } else { var c = thr * s.sharp * s.emis.y * (1.0 - s.coat * fresC(max(dot(s.nc, V), 1e-4))); if (scatters > 1u) { c = min(c, vec3f(U.clampInd)); } L += c; } }
      else { L += thr * s.emis; }
      if (!aov) { aov = true; nrm = s.n; let F0 = mix(vec3f(s.f0 + 0.02), s.base, s.metal); alb = clamp(select(s.base * (1.0 - s.metal) + F0, vec3f(0.06), s.kind == 1u), vec3f(0.0), vec3f(1.0)); }
    }
    // light, environment and BSDF directions share one evaluation
    sN = 0u; sI = 0u; sO = on; sP = on; sT = vec3f(1.0); sCatch = isC; dead = true; let r3 = rnd2(); let r4 = rnd2(); let ot = thr; let cap = select(1e9, U.clampInd, scatters > 0u);
    for (var k = 0; k < 3; k++) {
      var w = vec3f(0.0); var rad = vec3f(0.0); var pl = 0.0; var tm = INF; var mis = true;
      if (k == 0) { if (U.nLights == 0u) { continue; } var pk = 0.0; let id = pickLight(on, r2.x, &pk); if (id < 0) { continue; }
        let Lt = lights[id]; let a = r.x * 2.0 - 1.0; let bb = r.y * 2.0 - 1.0; let dl = Lt.pos + Lt.u * a * Lt.su + Lt.v * bb * Lt.sv - on; let d2 = dot(dl, dl); let ds = sqrt(d2); w = dl / ds; let cl = -dot(Lt.n, w); if (cl <= 0.0) { continue; }
        rad = lightRad(Lt, a, bb, -w); pl = d2 / (cl * Lt.area) * pk; tm = ds - 1e-3; mis = (Lt.vis & 2u) != 0u; }
      else if (k == 1) { if (U.envGain <= 0.0) { continue; } w = envSample(r3); pl = envPdf(w); rad = envRad(w); }
      else if (isC) { // cosine ambient keeps contact shadows even with purely directional light
        if (s.vis > 0.0) { let ph = 2.0 * PI * r4.x; let sr = sqrt(r4.y); sD[sN] = normalize(onb(s.n) * vec3f(sr * cos(ph), sr * sin(ph), sqrt(1.0 - r4.y))); sC[sN] = vec3f(s.vis); sM[sN] = 60.0; cU += s.vis; sN++; } continue; }
      else { w = sampleB(&s, V, r4, r2.y); }
      if (dot(s.ng, w) <= 0.0) { continue; }
      if (isC) { if (pl > 0.0) { let c = lum(rad) * max(dot(s.n, w), 0.0) / pl; if (c > 0.0) { cU += c; sD[sN] = w; sC[sN] = vec3f(c); sM[sN] = tm; sN++; } } continue; }
      var pb = 0.0; let f = evalB(&s, V, w, &pb); if (lum(f) <= 0.0) { continue; }
      if (k == 2) { if (pb <= 0.0) { continue; } thr *= f / pb; pdfB = pb; spec = false; o = on; d = w; scatters++; cone = max(cone, sqrt(s.ax * s.ay) * 0.35); dead = false; }
      else if (pl > 0.0) { let c = min(ot * f * rad * (select(1.0, pwr(pl, pb), mis) / pl), vec3f(cap)); if (lum(c) > 1e-6) { sD[sN] = w; sC[sN] = c; sM[sN] = tm; sN++; } }
    }
    sLeft = sM[0]; direct = false;
    if (isC && s.coat > 0.0) { let tb = onb(s.n); let v = vec3f(dot(tb[0], V), dot(tb[1], V), max(dot(s.n, V), 1e-4)); let hm = normalize(tb * vndf(v, s.ac, s.ac, r2)); let nd = reflect(-V, hm); if (dot(nd, s.n) > 0.0) { thr *= s.coat * mix(0.25, 1.0, pow5(1.0 - max(dot(V, hm), 0.0))); o = on; d = nd; spec = true; catchRefl = true; scatters++; dead = false; } }
    if (scatters > 2u && !dead) { let q = clamp(max(thr.x, max(thr.y, thr.z)), 0.05, 0.95); if (rnd2().y > q) { dead = true; } thr /= q; }
  }
  if (any(L != L)) { L = vec3f(0.0); }
  L = min(L, vec3f(400.0));
  let first = U.sampleIdx == 0u;
  let N = U.size.x * U.size.y; let keep = select(1.0, 0.0, first);
  acc[idx] = acc[idx] * keep + vec4f(L, cov);
  acc[idx + N] = acc[idx + N] * keep + vec4f(sharp, ccov);
  acc[idx + 2u * N] = acc[idx + 2u * N] * keep + vec4f(alb, cV);
  acc[idx + 3u * N] = acc[idx + 3u * N] * keep + vec4f(nrm * 0.5 + 0.5, cU);
  if (first) { primaryDepth[idx] = firstT; }
}
`
