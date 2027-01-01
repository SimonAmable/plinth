import earcut, { deviation } from 'earcut'
import { ensureFont, family } from '../fonts'
import type { MeshData } from './geom/mesh'
/** Extruded type from any font the browser can draw: rasterise, trace the edge with sub-pixel marching squares, extrude and bevel. */
const cache = new Map<string, MeshData>()
export function text3d(
  text: string,
  font: string,
  weight: number,
  italic: boolean,
  depth: number,
  tracking = 0,
  pic?: ImageBitmap | OffscreenCanvas,
  picId = ''
): MeshData {
  void ensureFont(font, weight, italic)
  const key = [
      text,
      font,
      weight,
      italic,
      depth,
      tracking,
      document.fonts.check(`${weight} 40px ${family(font)}`),
      pic ? picId : '',
    ].join('|'),
    hit = cache.get(key)
  if (hit) return hit
  const lines = (text || ' ').split('\n'),
    px = 420,
    lh = px * 1.08,
    c = new OffscreenCanvas(8, 8)
  let g = c.getContext('2d')!
  const f = `${italic ? 'italic ' : ''}${weight} ${px}px ${family(font)}`
  g.font = f
  ;(g as any).letterSpacing = tracking * px + 'px'
  const pk = pic ? 900 / Math.max(pic.width, pic.height) : 0,
    w = pic ? Math.ceil(pic.width * pk) + 20 : Math.ceil(Math.max(...lines.map(l => g.measureText(l).width))) + 60,
    h = pic ? Math.ceil(pic.height * pk) + 20 : Math.ceil(lh * lines.length + px * 0.5)
  c.width = w
  c.height = h
  g = c.getContext('2d', { willReadFrequently: true })!
  g.font = f
  ;(g as any).letterSpacing = tracking * px + 'px'
  g.fillStyle = '#fff'
  g.textAlign = 'center'
  if (pic) {
    g.imageSmoothingQuality = 'high'
    g.drawImage(pic, 10, 10, w - 20, h - 20)
  } else lines.forEach((l, i) => g.fillText(l, w / 2, px * 0.95 + i * lh))
  const a = g.getImageData(0, 0, w, h).data,
    v = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : a[(y * w + x) * 4 + 3] / 255),
    next = new Map<string, [number, number, string]>(),
    id = (e: number, x: number, y: number) => `${e}:${x}:${y}`
  // edges: 0 horizontal (x..x+1, y), 1 vertical (x, y..y+1). Inside stays on the left.
  for (let y = -1; y < h; y++)
    for (let x = -1; x < w; x++) {
      const A = v(x, y),
        B = v(x + 1, y),
        C = v(x + 1, y + 1),
        D = v(x, y + 1),
        k = (A > 0.5 ? 1 : 0) | (B > 0.5 ? 2 : 0) | (C > 0.5 ? 4 : 0) | (D > 0.5 ? 8 : 0)
      if (!k || k === 15) continue
      const T = (p: number, q: number) => (0.5 - p) / (q - p),
        top: [string, number, number] = [id(0, x, y), x + T(A, B), y],
        rt: typeof top = [id(1, x + 1, y), x + 1, y + T(B, C)],
        bt: typeof top = [id(0, x, y + 1), x + T(D, C), y + 1],
        lf: typeof top = [id(1, x, y), x, y + T(A, D)],
        L = (p: typeof top, q: typeof top) => next.set(p[0], [p[1], p[2], q[0]])
      switch (k) {
        case 1:
          L(top, lf)
          break
        case 2:
          L(rt, top)
          break
        case 3:
          L(rt, lf)
          break
        case 4:
          L(bt, rt)
          break
        case 5:
          L(top, rt)
          L(bt, lf)
          break
        case 6:
          L(bt, top)
          break
        case 7:
          L(bt, lf)
          break
        case 8:
          L(lf, bt)
          break
        case 9:
          L(top, bt)
          break
        case 10:
          L(lf, top)
          L(rt, bt)
          break
        case 11:
          L(rt, bt)
          break
        case 12:
          L(lf, rt)
          break
        case 13:
          L(top, rt)
          break
        case 14:
          L(lf, top)
          break
      }
    }
  const loops: [number, number][][] = []
  while (next.size) {
    const s = next.keys().next().value!
    let k = s
    const p: [number, number][] = []
    for (;;) {
      const n = next.get(k)
      if (!n) break
      next.delete(k)
      p.push([n[0], n[1]])
      k = n[2]
      if (k === s) break
    }
    if (p.length > 8) loops.push(corners(simplify(smooth(p), 0.22)))
  }
  const area = (p: [number, number][]) =>
      p.reduce((s, q, i) => {
        const n = p[(i + 1) % p.length]
        return s + q[0] * n[1] - n[0] * q[1]
      }, 0) / 2,
    inside = (q: [number, number], p: [number, number][]) => {
      let r = false
      for (let i = 0, j = p.length - 1; i < p.length; j = i++)
        if (
          p[i][1] > q[1] !== p[j][1] > q[1] &&
          q[0] < ((p[j][0] - p[i][0]) * (q[1] - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]
        )
          r = !r
      return r
    }
  const L = loops.filter(l => Math.abs(area(l)) > 20),
    depthOf = L.map(l => L.filter(o => o !== l && inside(l[0], o)).length),
    outer = L.filter((_, i) => depthOf[i] % 2 === 0),
    holes = L.filter((_, i) => depthOf[i] % 2 === 1)
  const pos: number[] = [],
    nrm: number[] = [],
    idx: number[] = [],
    K = pic ? 1 / (h - 20) : 1 / px,
    X = (x: number) => (x - w / 2) * K,
    Y = (y: number) => (h / 2 - y) * K,
    bevel = Math.min(0.018, depth * 0.3)
  for (const o of outer) {
    let bev = bevel
    const set = [
      o,
      ...holes.filter(
        q => inside(q[0], o) && !outer.some(z => z !== o && Math.abs(area(z)) < Math.abs(area(o)) && inside(q[0], z))
      ),
    ].map((l, i) => {
      const ccw = area(l) < 0
      return (i === 0) === ccw ? l : [...l].reverse()
    }) // ccw in y-up space for the outline, cw for holes
    const rings = set.map(l => {
      const p = l.map(q => [X(q[0]), Y(q[1])]),
        n = p.length,
        en = p.map((q, i) => {
          const r = p[(i + 1) % n],
            d = Math.hypot(r[0] - q[0], r[1] - q[1]) || 1
          return [(r[1] - q[1]) / d, -(r[0] - q[0]) / d]
        })
      const vn = p.map((_, i) => {
        const a = en[(i + n - 1) % n],
          b = en[i],
          s = [a[0] + b[0], a[1] + b[1]],
          d = Math.hypot(s[0], s[1]) || 1,
          k = 1 / Math.max(0.5, d / 2)
        return { x: (s[0] / d) * k, y: (s[1] / d) * k, sharp: a[0] * b[0] + a[1] * b[1] < 0.8 }
      })
      return { p, vn, en, ins: inset(p, vn, bev) }
    })
    let flat: number[] = [],
      hi: number[] = [],
      tri: number[] = []
    for (let go = 0; go < 6; go++) {
      if (go) {
        bev *= go < 5 ? 0.6 : 0
        for (const r of rings) r.ins = inset(r.p, r.vn, bev)
      }
      flat = []
      hi = []
      for (const r of rings) {
        if (flat.length) hi.push(flat.length / 2)
        r.ins.forEach(q => flat.push(q[0], q[1]))
      }
      tri = earcut(flat, hi)
      if (deviation(flat, hi, 2, tri) < 0.004) break
    }
    for (const s of [1, -1]) {
      const b = pos.length / 3
      for (let i = 0; i < flat.length; i += 2) {
        pos.push(flat[i], flat[i + 1], (s * depth) / 2)
        nrm.push(0, 0, s)
      }
      for (let i = 0; i < tri.length; i += 3) {
        const [p, q, r] = [tri[i], tri[i + 1], tri[i + 2]],
          ar =
            (flat[q * 2] - flat[p * 2]) * (flat[r * 2 + 1] - flat[p * 2 + 1]) -
            (flat[r * 2] - flat[p * 2]) * (flat[q * 2 + 1] - flat[p * 2 + 1])
        if (ar > 0 === s > 0) idx.push(b + p, b + q, b + r)
        else idx.push(b + p, b + r, b + q)
      }
    }
    for (const r of rings) {
      const n = r.p.length,
        prof = [
          [-depth / 2, bev, 0.7, -0.7],
          [-depth / 2 + bev, 0, 0.7, -0.7],
          [-depth / 2 + bev, 0, 1, 0],
          [depth / 2 - bev, 0, 1, 0],
          [depth / 2 - bev, 0, 0.7, 0.7],
          [depth / 2, bev, 0.7, 0.7],
        ]
      for (let k = 0; k < 6; k += 2)
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n,
            b = pos.length / 3
          for (const [q, pr] of [
            [i, k],
            [j, k],
            [j, k + 1],
            [i, k + 1],
          ]) {
            const P = prof[pr],
              V = r.vn[q],
              N = V.sharp ? r.en[i] : [V.x, V.y],
              l = Math.hypot(N[0], N[1]) || 1
            const B = P[1] ? r.ins[q] : r.p[q]
            pos.push(B[0], B[1], P[0])
            nrm.push((N[0] / l) * P[2], (N[1] / l) * P[2], P[3])
          }
          idx.push(b, b + 1, b + 2, b, b + 2, b + 3)
        }
    }
  }
  if (!idx.length) {
    pos.push(0, 0, 0, 0, 0, 0, 0, 0, 0)
    nrm.push(0, 0, 1, 0, 0, 1, 0, 0, 1)
    idx.push(0, 1, 2)
  }
  const m: MeshData = {
    pos: new Float32Array(pos),
    nrm: new Float32Array(nrm),
    idx: new Uint32Array(idx),
    mat: new Uint16Array(idx.length / 3),
    slots: ['text'],
  }
  if (cache.size > 40) cache.delete(cache.keys().next().value!)
  cache.set(key, m)
  return m
}
/** Moves an outline inwards. Edges too short for the bevel would turn inside out, so each such run collapses to one corner. */
function inset(p: number[][], vn: { x: number; y: number }[], b: number) {
  const n = p.length,
    q = p.map((a, i) => [a[0] - vn[i].x * b, a[1] - vn[i].y * b])
  for (let pass = 0; pass < 6; pass++) {
    const bad = q.map((a, i) => {
      const j = (i + 1) % n,
        ex = p[j][0] - p[i][0],
        ey = p[j][1] - p[i][1],
        fx = q[j][0] - a[0],
        fy = q[j][1] - a[1]
      return Math.hypot(fx, fy) > 1e-7 && ex * fx + ey * fy < 0
    })
    const s = bad.indexOf(false)
    if (s < 0 || !bad.includes(true)) break
    for (let k = 1; k <= n; k++) {
      let i = (s + k) % n
      if (!bad[i]) continue
      const run = [i]
      while (bad[i] && run.length < n) {
        i = (i + 1) % n
        run.push(i)
        k++
      }
      const m = run.reduce((a, r) => [a[0] + q[r][0] / run.length, a[1] + q[r][1] / run.length], [0, 0])
      for (const r of run) q[r] = [m[0], m[1]]
    }
  }
  return q
}
/** Tracing rounds every corner by about a pixel. Put the true corner back where the two straight sides meet. */
function corners(p: [number, number][]) {
  const n = p.length,
    len = p.map((a, i) => Math.hypot(p[(i + 1) % n][0] - a[0], p[(i + 1) % n][1] - a[1])),
    short = len.map(l => l < 3.2),
    s = short.indexOf(false)
  if (s < 0) return p
  const out: [number, number][] = []
  for (let k = 1; k <= n; k++) {
    const i = (s + k) % n
    if (!short[i]) {
      out.push(p[i])
      continue
    }
    let e = i,
      c = 0,
      L = 0
    while (short[e] && c < n) {
      L += len[e]
      e = (e + 1) % n
      c++
    }
    const A = p[(i + n - 1) % n],
      B = p[i],
      C = p[e],
      D = p[(e + 1) % n],
      ux = B[0] - A[0],
      uy = B[1] - A[1],
      vx = D[0] - C[0],
      vy = D[1] - C[1],
      x = ux * vy - uy * vx,
      cos = (ux * vx + uy * vy) / (Math.hypot(ux, uy) * Math.hypot(vx, vy) || 1)
    if (cos < 0.86 && L < 9 && Math.abs(x) > 1e-6) {
      const t = ((C[0] - B[0]) * vy - (C[1] - B[1]) * vx) / x,
        q: [number, number] = [B[0] + ux * t, B[1] + uy * t]
      out.push(t >= 0 && Math.hypot(q[0] - B[0], q[1] - B[1]) < 7 ? q : [(B[0] + C[0]) / 2, (B[1] + C[1]) / 2])
    } else for (let j = 0; j <= c; j++) out.push(p[(i + j) % n])
    k += c
  }
  return out
}
const smooth = (p: [number, number][]) =>
  p.map((q, i) => {
    const a = p[(i + p.length - 1) % p.length],
      b = p[(i + 1) % p.length]
    return [(a[0] + 2 * q[0] + b[0]) / 4, (a[1] + 2 * q[1] + b[1]) / 4] as [number, number]
  })
function simplify(p: [number, number][], eps: number) {
  const keep = new Uint8Array(p.length),
    n = p.length
  let far = 0,
    fd = 0
  for (let i = 1; i < n; i++) {
    const d = Math.hypot(p[i][0] - p[0][0], p[i][1] - p[0][1])
    if (d > fd) {
      fd = d
      far = i
    }
  }
  keep[0] = keep[far] = 1
  const st = [
    [0, far],
    [far, n],
  ]
  while (st.length) {
    const [a, b] = st.pop()!,
      A = p[a],
      B = p[b % n],
      dx = B[0] - A[0],
      dy = B[1] - A[1],
      l = Math.hypot(dx, dy) || 1
    let m = 0,
      mi = -1
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((p[i][0] - A[0]) * dy - (p[i][1] - A[1]) * dx) / l
      if (d > m) {
        m = d
        mi = i
      }
    }
    if (m > eps) {
      keep[mi] = 1
      st.push([a, mi], [mi, b])
    }
  }
  return p.filter((_, i) => keep[i])
}
