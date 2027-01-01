/** Leaf and caustic patterns, written once in WGSL and once in TypeScript with the same integer hash, so both renderers cast the same shadow. `seed` moves them: animate it for wind or water. */
export const goboWGSL = /* wgsl */ `
fn gh(x: i32, y: i32, z: i32) -> f32 { var h = bitcast<u32>(x) * 374761393u + bitcast<u32>(y) * 668265263u + bitcast<u32>(z) * 1440662683u; h = (h ^ (h >> 13u)) * 1274126177u; return f32((h ^ (h >> 16u)) & 65535u) / 65535.0; }
fn gn(p: vec3f) -> f32 { let i = vec3i(floor(p)); var f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(gh(i.x, i.y, i.z), gh(i.x + 1, i.y, i.z), f.x), mix(gh(i.x, i.y + 1, i.z), gh(i.x + 1, i.y + 1, i.z), f.x), f.y), mix(mix(gh(i.x, i.y, i.z + 1), gh(i.x + 1, i.y, i.z + 1), f.x), mix(gh(i.x, i.y + 1, i.z + 1), gh(i.x + 1, i.y + 1, i.z + 1), f.x), f.y), f.z); }
fn gLeaves(p: vec2f, seed: f32) -> f32 {
  let q = p * 2.6; let c = vec2i(floor(q));
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { let g = c + vec2i(x, y); let dens = gn(vec3f(vec2f(g) * 0.31 + 5.0, 1.5));
    for (var k = 0; k < 3; k++) { if (gh(g.x, g.y, k + 40) > dens * 2.3 - 0.42) { continue; }
      let o = vec2f(g) + vec2f(gh(g.x, g.y, k), gh(g.x, g.y, k + 10)); let a = gh(g.x, g.y, k + 20) * 6.2832 + 0.25 * sin(seed + f32(k) + o.x); if (leaf(q - o, a, 0.17 + 0.09 * gh(g.x, g.y, k + 30), 0.62 + 0.3 * gh(g.x, g.y, k + 31)) < 0.0) { return 0.06; } } } }
  return 1.0; }
fn gCaustic(p: vec2f, seed: f32) -> f32 {
  let q = p * 2.4; let w = vec2f(gn(vec3f(q * 0.8, seed)), gn(vec3f(q * 0.8 + 19.0, seed))) * 2.2; let a = 1.0 - abs(gn(vec3f(q * 1.3 + w, seed * 0.9)) - 0.5) * 3.4; let b = 1.0 - abs(gn(vec3f(q * 2.1 - w.yx + 7.0, seed * 1.3)) - 0.5) * 3.8;
  return 0.22 + 1.9 * pow(clamp(a, 0.0, 1.0), 7.0) + 0.9 * pow(clamp(b, 0.0, 1.0), 6.0); }
`
const gh = (x: number, y: number, z: number) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1440662683)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) & 65535) / 65535
}
const gn = (x: number, y: number, z: number) => {
  const X = Math.floor(x),
    Y = Math.floor(y),
    Z = Math.floor(z),
    s = (f: number) => f * f * (3 - 2 * f),
    u = s(x - X),
    v = s(y - Y),
    w = s(z - Z),
    m = (a: number, b: number, t: number) => a + (b - a) * t
  return m(
    m(m(gh(X, Y, Z), gh(X + 1, Y, Z), u), m(gh(X, Y + 1, Z), gh(X + 1, Y + 1, Z), u), v),
    m(m(gh(X, Y, Z + 1), gh(X + 1, Y, Z + 1), u), m(gh(X, Y + 1, Z + 1), gh(X + 1, Y + 1, Z + 1), u), v),
    w
  )
}
const leaf = (x: number, y: number, a: number, w: number, l: number) => {
  const c = Math.cos(a),
    s = Math.sin(a),
    u = x * c + y * s,
    v = -x * s + y * c
  if (u <= 0 || u >= l) return 1
  const t = u / l
  return Math.abs(v) - w * Math.sqrt(Math.max(4 * t * (1 - t), 0)) * (1 - 0.35 * t)
}
export function leaves(px: number, py: number, seed: number) {
  const x0 = px * 2.6,
    y0 = py * 2.6,
    cx = Math.floor(x0),
    cy = Math.floor(y0)
  for (let y = -1; y <= 1; y++)
    for (let x = -1; x <= 1; x++) {
      const gx = cx + x,
        gy = cy + y,
        d = gn(gx * 0.31 + 5, gy * 0.31 + 5, 1.5)
      for (let k = 0; k < 3; k++) {
        if (gh(gx, gy, k + 40) > d * 2.3 - 0.42) continue
        const ox = gx + gh(gx, gy, k),
          oy = gy + gh(gx, gy, k + 10)
        if (
          leaf(
            x0 - ox,
            y0 - oy,
            gh(gx, gy, k + 20) * 6.2832 + 0.25 * Math.sin(seed + k + ox),
            0.17 + 0.09 * gh(gx, gy, k + 30),
            0.62 + 0.3 * gh(gx, gy, k + 31)
          ) < 0
        )
          return 0.06
      }
    }
  return 1
}
export function caustic(px: number, py: number, s: number) {
  const x = px * 2.4,
    y = py * 2.4,
    wx = gn(x * 0.8, y * 0.8, s) * 2.2,
    wy = gn(x * 0.8 + 19, y * 0.8 + 19, s) * 2.2,
    a = 1 - Math.abs(gn(x * 1.3 + wx, y * 1.3 + wy, s * 0.9) - 0.5) * 3.4,
    b = 1 - Math.abs(gn(x * 2.1 - wy + 7, y * 2.1 - wx + 7, s * 1.3) - 0.5) * 3.8,
    c = (v: number) => Math.min(1, Math.max(0, v))
  return 0.22 + 1.9 * c(a) ** 7 + 0.9 * c(b) ** 6
}
