/**
 * A tiny CAD layer for product surfaces: curvature-continuous outlines, swept profiles with exact normals,
 * lathed parts, and booleans (Manifold) that keep both normals and material slots.
 * Everything here is in millimetres; devices are scaled to centimetres when finished.
 */
import type { MeshData } from './mesh'
import { mergeMeshes } from './mesh'

export interface Pt {
  x: number
  y: number
  nx: number
  ny: number
}
export type Outline = Pt[]
export interface PP {
  d: number
  z: number
  nd: number
  nz: number
}
export interface Raw {
  pos: number[]
  nrm: number[]
  idx: number[]
  slot: string
}

// ── outlines ──────────────────────────────────────────────────────────────
/** Quarter turn whose curvature ramps in and out (a = ramp fraction, 0 gives a circular arc). Unit max curvature. */
function cornerCurve(a: number, n: number) {
  const L = Math.PI / 2 / (1 - a),
    pts: { x: number; y: number; t: number }[] = [],
    sub = 32
  let x = 0,
    y = 0,
    t = 0
  const k = (s: number) => {
    const u = s / L
    return a <= 0 ? 1 : Math.min(1, u / a, (1 - u) / a)
  }
  pts.push({ x, y, t })
  const N = n * sub,
    ds = L / N
  for (let i = 0; i < N; i++) {
    const s = (i + 0.5) * ds,
      tm = t + k(s) * ds * 0.5
    x += Math.cos(tm) * ds
    y += Math.sin(tm) * ds
    t += k(s) * ds
    if ((i + 1) % sub === 0) pts.push({ x, y, t })
  }
  return pts
}
/** Rounded rectangle, counter-clockwise. `smooth` 0 is a plain arc, about 0.5 is a continuous-curvature corner. */
export function rrect(
  w: number,
  h: number,
  r: number | [number, number, number, number],
  smooth = 0.5,
  seg = 28,
  cx = 0,
  cy = 0
): Outline {
  const R = typeof r === 'number' ? [r, r, r, r] : r // [top-right, top-left, bottom-left, bottom-right]
  const out: Outline = [],
    c = cornerCurve(smooth, seg),
    e = c[c.length - 1],
    mid = c[c.length >> 1]
  const D = Math.hypot(e.x - mid.x, mid.y) // apex distance to the sharp corner
  // walk: start right edge going up, corners TR, TL, BL, BR
  const cor = [
    [w / 2, h / 2, Math.PI / 2],
    [-w / 2, h / 2, Math.PI],
    [-w / 2, -h / 2, -Math.PI / 2],
    [w / 2, -h / 2, 0],
  ]
  cor.forEach(([X, Y, ang], i) => {
    const rad = Math.max(R[i], 1e-3)
    let sc = (rad * (Math.SQRT2 - 1)) / D
    const lim = Math.min(w, h) / 2
    if (sc * e.x > lim) sc = lim / e.x
    const ca = Math.cos(ang),
      sa = Math.sin(ang)
    for (const p of c) {
      const lx = (p.x - e.x) * sc,
        ly = p.y * sc
      const x = X + lx * ca - ly * sa,
        y = Y + lx * sa + ly * ca,
        t = p.t + ang
      out.push({ x: x + cx, y: y + cy, nx: Math.sin(t), ny: -Math.cos(t) })
    }
  })
  return dedupe(out)
}
function dedupe(o: Outline) {
  return o.filter((p, i) => {
    const q = o[(i + o.length - 1) % o.length]
    return Math.hypot(p.x - q.x, p.y - q.y) > 1e-5
  })
}
export function circle(r: number, seg = 96, cx = 0, cy = 0): Outline {
  return Array.from({ length: seg }, (_, i) => {
    const a = (i / seg) * Math.PI * 2,
      c = Math.cos(a),
      s = Math.sin(a)
    return { x: cx + c * r, y: cy + s * r, nx: c, ny: s }
  })
}
export function stadium(w: number, h: number, seg = 24, cx = 0, cy = 0) {
  return rrect(w, h, Math.min(w, h) / 2 - 1e-3, 0, seg, cx, cy)
}
export function offset(o: Outline, d: number): Outline {
  return o.map(p => ({ ...p, x: p.x + p.nx * d, y: p.y + p.ny * d }))
}
/** Arbitrary closed polyline to outline, with smoothed normals. */
export function poly(pts: [number, number][]): Outline {
  const n = pts.length
  return pts.map((p, i) => {
    const a = pts[(i + n - 1) % n],
      b = pts[(i + 1) % n],
      dx = b[0] - a[0],
      dy = b[1] - a[1],
      l = Math.hypot(dx, dy) || 1
    return { x: p[0], y: p[1], nx: dy / l, ny: -dx / l }
  })
}

// ── profiles (d = outward offset from the outline, z = height) ────────────
const arc = (n: number, f: (t: number) => PP) => Array.from({ length: n + 1 }, (_, i) => f(i / n))
/** Quarter ellipse-like fillet with adjustable squareness. `up`: from side to top; otherwise from bottom to side. */
export function fillet(d: number, z: number, rd: number, rz: number, up: boolean, n = 10, sq = 2.2): PP[] {
  const f = (a: number): PP => {
    const c = Math.cos(a),
      s = Math.sin(a),
      x = Math.pow(Math.max(c, 0), 2 / sq),
      y = Math.pow(Math.max(s, 0), 2 / sq)
    const nx = Math.pow(x, sq - 1) / rd,
      ny = Math.pow(y, sq - 1) / rz,
      l = Math.hypot(nx, ny) || 1
    return { d: d - rd + rd * x, z: up ? z - rz + rz * y : z + rz - rz * y, nd: nx / l, nz: ((up ? 1 : -1) * ny) / l }
  }
  return arc(n, t => f(up ? (t * Math.PI) / 2 : ((1 - t) * Math.PI) / 2))
}
export interface SlabOpts {
  z0: number
  z1: number
  r0?: number
  r1?: number
  rd0?: number
  rd1?: number
  sq?: number
  n?: number
  bulge?: number
}
/** Closed slab profile from z0 to z1 with filleted edges and an optional outward bulge of the side wall. */
export function slab(o: SlabOpts): PP[] {
  const n = o.n ?? 10,
    r0 = o.r0 ?? 0,
    r1 = o.r1 ?? 0,
    p: PP[] = []
  if (r0 > 0) p.push(...fillet(0, o.z0, o.rd0 ?? r0, r0, false, n, o.sq))
  else p.push({ d: 0, z: o.z0, nd: 1, nz: 0 })
  if (o.bulge) {
    const a = o.z0 + r0,
      b = o.z1 - r1,
      m = 12
    for (let i = 1; i < m; i++) {
      const t = i / m,
        h = (b - a) / 2,
        y = t * 2 - 1,
        s = (-2 * y * o.bulge) / h
      const l = Math.hypot(1, s)
      p.push({ d: (1 - y * y) * o.bulge, z: a + t * (b - a), nd: 1 / l, nz: -s / l })
    }
  }
  if (r1 > 0) p.push(...fillet(0, o.z1, o.rd1 ?? r1, r1, true, n, o.sq))
  else p.push({ d: 0, z: o.z1, nd: 1, nz: 0 })
  return p
}
/** A raised pad that grows out of the surface below through a concave cove, then rounds over at the top. */
export function pad(z0: number, h: number, cove: number, round: number, n = 12): PP[] {
  const p: PP[] = []
  const cz = Math.min(cove, h * 0.5),
    rz = Math.min(round, h - cz)
  for (let i = 0; i <= n; i++) {
    const a = ((i / n) * Math.PI) / 2
    p.push({
      d: cove * (1 - Math.sin(a)),
      z: z0 + cz * (1 - Math.cos(a)),
      nd: Math.sin(a) * cz,
      nz: Math.cos(a) * cove,
    })
  }
  for (let i = 0; i <= n; i++) {
    const a = ((i / n) * Math.PI) / 2
    p.push({
      d: -round * (1 - Math.cos(a)),
      z: z0 + h - rz + rz * Math.sin(a),
      nd: Math.cos(a) * rz,
      nz: Math.sin(a) * round,
    })
  }
  return p.map(q => {
    const l = Math.hypot(q.nd, q.nz) || 1
    return { ...q, nd: q.nd / l, nz: q.nz / l }
  })
}
/** Straight-line profile from [d, z] points; every segment is flat shaded. */
export function facets(pts: [number, number][]): PP[] {
  const o: PP[] = []
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b] = [pts[i], pts[i + 1]],
      dx = b[0] - a[0],
      dz = b[1] - a[1],
      l = Math.hypot(dx, dz) || 1,
      nd = dz / l,
      nz = -dx / l
    o.push({ d: a[0], z: a[1], nd, nz }, { d: b[0], z: b[1], nd, nz })
  }
  return o
}

// ── solids ────────────────────────────────────────────────────────────────
/** Sweep a profile round an outline. Caps close the first and last rings. */
export function sweep(
  o: Outline,
  prof: PP[],
  slot: string,
  caps: { bottom?: boolean | string; top?: boolean | string } = {}
): Raw & { extra?: Raw[] } {
  const pos: number[] = [],
    nrm: number[] = [],
    idx: number[] = [],
    N = o.length
  for (const q of prof)
    for (const p of o) {
      pos.push(p.x + p.nx * q.d, p.y + p.ny * q.d, q.z)
      nrm.push(p.nx * q.nd, p.ny * q.nd, q.nz)
    }
  for (let j = 0; j + 1 < prof.length; j++) {
    if (Math.abs(prof[j].d - prof[j + 1].d) < 1e-7 && Math.abs(prof[j].z - prof[j + 1].z) < 1e-7) continue
    for (let i = 0; i < N; i++) {
      const a = j * N + i,
        b = j * N + ((i + 1) % N),
        c = b + N,
        d = a + N
      idx.push(a, b, c, a, c, d)
    }
  }
  const cap = (j: number, s: number) => {
    const q = prof[j],
      b = pos.length / 3
    let cx = 0,
      cy = 0
    for (const p of o) {
      cx += p.x
      cy += p.y
    }
    pos.push(cx / N, cy / N, q.z)
    nrm.push(0, 0, s)
    for (const p of o) {
      pos.push(p.x + p.nx * q.d, p.y + p.ny * q.d, q.z)
      nrm.push(0, 0, s)
    }
    for (let i = 0; i < N; i++) {
      const u = b + 1 + i,
        v = b + 1 + ((i + 1) % N)
      if (s > 0) idx.push(b, u, v)
      else idx.push(b, v, u)
    }
  }
  if (caps.bottom !== false) cap(0, -1)
  if (caps.top !== false) cap(prof.length - 1, 1)
  return { pos, nrm, idx, slot }
}
export const lathe = (
  prof: [number, number][] | PP[],
  slot: string,
  seg = 96,
  caps?: { bottom?: boolean; top?: boolean }
) => {
  const p = Array.isArray(prof[0]) ? facets(prof as [number, number][]) : (prof as PP[])
  return sweep(
    circle(0, seg),
    p.map(q => ({ ...q, d: Math.max(q.d, 1e-4) })),
    slot,
    caps
  )
}
/** Spherical cap of radius r and sagitta s sitting at height z (negative s is concave). */
export function dome(r: number, s: number, z: number, slot: string, seg = 72, rings = 14): Raw {
  const a = Math.abs(s),
    R = (r * r + a * a) / (2 * a),
    p: PP[] = [],
    am = Math.asin(Math.min(1, r / R)),
    sg = Math.sign(s)
  for (let i = 0; i <= rings; i++) {
    const t = am * (1 - i / rings),
      x = R * Math.sin(t)
    p.push({ d: x, z: z + sg * (R * Math.cos(t) - (R - a)), nd: sg * Math.sin(t), nz: Math.cos(t) })
  }
  return lathe(p, slot, seg, { bottom: false, top: false })
}
export function box(w: number, h: number, d: number, r: number, slot: string, bev = r * 0.5): Raw {
  return sweep(
    rrect(w, h, Math.max(r, 0.01), 0.3, 8),
    slab({ z0: -d / 2, z1: d / 2, r0: bev, r1: bev, n: 5, sq: 2 }),
    slot
  )
}
/** Fill between an outer outline and an inner one at height z (same point count). */
export function ring(a: Outline, b: Outline, z: number, slot: string, up = 1): Raw {
  const pos: number[] = [],
    nrm: number[] = [],
    idx: number[] = [],
    N = a.length
  for (const o of [a, b])
    for (const p of o) {
      pos.push(p.x, p.y, z)
      nrm.push(0, 0, up)
    }
  for (let i = 0; i < N; i++) {
    const p = i,
      q = (i + 1) % N,
      r = q + N,
      s = p + N
    if (up > 0) idx.push(p, q, r, p, r, s)
    else idx.push(p, r, q, p, s, r)
  }
  return { pos, nrm, idx, slot }
}

// ── transforms ────────────────────────────────────────────────────────────
export type M4 = number[]
export const T = (x: number, y: number, z: number): M4 => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]
export const RX = (a: number): M4 => {
  const c = Math.cos(a),
    s = Math.sin(a)
  return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]
}
export const RY = (a: number): M4 => {
  const c = Math.cos(a),
    s = Math.sin(a)
  return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]
}
export const RZ = (a: number): M4 => {
  const c = Math.cos(a),
    s = Math.sin(a)
  return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
}
export const S = (x: number, y = x, z = x): M4 => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1]
export function mul(...ms: M4[]): M4 {
  return ms.reduce((a, b) => {
    const o = new Array(16).fill(0)
    for (let c = 0; c < 4; c++)
      for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]
    return o
  })
}
/** Apply a rigid (or uniformly scaled) transform. */
export function xf<R extends Raw>(r: R, m: M4): R {
  const pos = new Array(r.pos.length),
    nrm = new Array(r.nrm.length)
  for (let i = 0; i < pos.length; i += 3) {
    const [x, y, z] = [r.pos[i], r.pos[i + 1], r.pos[i + 2]],
      [a, b, c] = [r.nrm[i], r.nrm[i + 1], r.nrm[i + 2]]
    for (let k = 0; k < 3; k++) {
      pos[i + k] = m[k] * x + m[k + 4] * y + m[k + 8] * z + m[k + 12]
      nrm[i + k] = m[k] * a + m[k + 4] * b + m[k + 8] * c
    }
    const l = Math.hypot(nrm[i], nrm[i + 1], nrm[i + 2]) || 1
    nrm[i] /= l
    nrm[i + 1] /= l
    nrm[i + 2] /= l
  }
  return { ...r, pos, nrm }
}
export const reslot = (r: Raw, slot: string): Raw => ({ ...r, slot })

// ── booleans ──────────────────────────────────────────────────────────────
let wasm: any
export async function initCad(load: () => Promise<any>) {
  if (!wasm) {
    wasm = await load()
    wasm.setup()
  }
  return wasm
}
export function toManifold(r: Raw, ids: Map<number, string>) {
  const n = r.pos.length / 3,
    vp = new Float32Array(n * 6)
  for (let i = 0; i < n; i++)
    for (let k = 0; k < 3; k++) {
      vp[i * 6 + k] = r.pos[i * 3 + k]
      vp[i * 6 + 3 + k] = r.nrm[i * 3 + k]
    }
  const id = wasm.Manifold.reserveIDs(1)
  ids.set(id, r.slot)
  let m = new wasm.Mesh({
    numProp: 6,
    vertProperties: vp,
    triVerts: new Uint32Array(r.idx),
    runIndex: new Uint32Array([0, r.idx.length]),
    runOriginalID: new Uint32Array([id]),
  })
  const q = m.merge()
  if (q && q.vertProperties) m = q
  return new wasm.Manifold(m)
}
function fromManifold(m: any, ids: Map<number, string>, force?: string): Raw[] {
  const g = m.getMesh(),
    np = g.numProp,
    by = new Map<string, Raw>()
  const runs = g.runOriginalID.length
  for (let r = 0; r < runs; r++) {
    const slot = force ?? ids.get(g.runOriginalID[r]) ?? 'body',
      back = g.runFlags && g.runFlags[r] & 1,
      a = g.runIndex[r],
      b = g.runIndex[r + 1] ?? g.triVerts.length
    if (b <= a) continue
    let out = by.get(slot + (back ? '-' : '+'))
    if (!out) by.set(slot + (back ? '-' : '+'), (out = { pos: [], nrm: [], idx: [], slot }))
    const map = new Map<number, number>()
    for (let i = a; i < b; i++) {
      const v = g.triVerts[i]
      let k = map.get(v)
      if (k === undefined) {
        k = out.pos.length / 3
        map.set(v, k)
        const o = v * np,
          s = back ? -1 : 1
        out.pos.push(g.vertProperties[o], g.vertProperties[o + 1], g.vertProperties[o + 2])
        const [x, y, z] = [g.vertProperties[o + 3] * s, g.vertProperties[o + 4] * s, g.vertProperties[o + 5] * s],
          l = Math.hypot(x, y, z) || 1
        out.nrm.push(x / l, y / l, z / l)
      }
      out.idx.push(k)
    }
  }
  return [...by.values()]
}
/** body minus tools. `bands` are boxes that turn the part of the body they overlap into another slot. */
export function carve(body: Raw, tools: Raw[], bands: Raw[] = []): Raw[] {
  const ids = new Map<number, string>()
  let m = toManifold(body, ids)
  if (tools.length) {
    const t = tools.map(x => toManifold(x, ids))
    m = m.subtract(wasm.Manifold.union(t))
  }
  const out: Raw[] = []
  if (bands.length) {
    const b = wasm.Manifold.union(bands.map(x => toManifold(x, ids)))
    const inner = m.intersect(b)
    out.push(...fromManifold(inner, ids, bands[0].slot))
    m = m.subtract(b)
  }
  out.push(...fromManifold(m, ids))
  return out
}
export function finish(parts: Raw[], scale = 0.1): MeshData {
  return mergeMeshes(
    parts
      .filter(p => p.idx.length)
      .map(p => ({
        pos: Float32Array.from(p.pos, v => v * scale),
        nrm: Float32Array.from(p.nrm),
        idx: Uint32Array.from(p.idx),
        mat: new Uint16Array(p.idx.length / 3),
        slots: [p.slot],
      }))
  )
}
