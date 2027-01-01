import { box, finish, lathe, RX, xf, type PP, type Raw } from './geom/cad'
import type { MeshData } from './geom/mesh'
import { text3d } from './text3d'
/** Plain building blocks. Round ones are turned on a lathe; outlines are cut from the same path the flat shapes use, then extruded. */
export const SOLIDS: [string, string][] = [
  ['cube', 'Cube'],
  ['sphere', 'Sphere'],
  ['cylinder', 'Cylinder'],
  ['cone', 'Cone'],
  ['pyramid', 'Pyramid'],
  ['torus', 'Ring'],
  ['capsule', 'Capsule'],
  ['panel', 'Panel'],
  ['arrow', 'Arrow'],
  ['star', 'Star'],
  ['heart', 'Heart'],
  ['triangle', 'Triangle'],
]
export const FLATS: [string, string][] = [
  ['rect', 'Rectangle'],
  ['ellipse', 'Ellipse'],
  ['triangle', 'Triangle'],
  ['star', 'Star'],
  ['heart', 'Heart'],
  ['line', 'Line'],
  ['arrow', 'Arrow'],
  ['curve', 'Curved arrow'],
]
type Path = Pick<
  CanvasRenderingContext2D,
  'moveTo' | 'lineTo' | 'closePath' | 'bezierCurveTo' | 'ellipse' | 'roundRect'
>
/** Closed outline centred on the origin, y down. */
export function outline(g: Path, shape: string, w: number, h: number, r = 0) {
  const x = w / 2,
    y = h / 2
  if (shape === 'ellipse') g.ellipse(0, 0, x, y, 0, 0, Math.PI * 2)
  else if (shape === 'triangle') {
    g.moveTo(0, -y)
    g.lineTo(x, y)
    g.lineTo(-x, y)
    g.closePath()
  } else if (shape === 'star') {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2,
        k = i % 2 ? 0.44 : 1
      g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * x * k, Math.sin(a) * y * k)
    }
    g.closePath()
  } else if (shape === 'heart') {
    g.moveTo(0, y)
    g.bezierCurveTo(-x * 0.5, y * 0.45, -x, y * 0.1, -x, -y * 0.42)
    g.bezierCurveTo(-x, -y * 1.12, -x * 0.2, -y * 1.12, 0, -y * 0.5)
    g.bezierCurveTo(x * 0.2, -y * 1.12, x, -y * 1.12, x, -y * 0.42)
    g.bezierCurveTo(x, y * 0.1, x * 0.5, y * 0.45, 0, y)
    g.closePath()
  } else if (shape === 'arrow') {
    const n = Math.max(0, x - h * 0.9),
      s = y * 0.36
    g.moveTo(-x, -s)
    g.lineTo(n, -s)
    g.lineTo(n, -y)
    g.lineTo(x, 0)
    g.lineTo(n, y)
    g.lineTo(n, s)
    g.lineTo(-x, s)
    g.closePath()
  } else g.roundRect(-x, -y, w, h, Math.min(r, x, y))
}
const pp = (n: number, f: (u: number) => PP) => Array.from({ length: n + 1 }, (_, i) => f(i / n)),
  up = (r: Raw) => xf(r, RX(-Math.PI / 2))
function pyramid(): Raw {
  const pos: number[] = [],
    nrm: number[] = [],
    idx: number[] = [],
    c = [
      [-0.5, 0.5],
      [0.5, 0.5],
      [0.5, -0.5],
      [-0.5, -0.5],
    ],
    face = (p: number[][], n: number[]) => {
      const b = pos.length / 3
      for (const q of p) {
        pos.push(...q)
        nrm.push(...n)
      }
      for (let i = 1; i + 1 < p.length; i++) idx.push(b, b + i, b + i + 1)
    },
    l = Math.hypot(1, 0.5)
  c.forEach((a, i) => {
    const b = c[(i + 1) % 4],
      m = [(a[0] + b[0]) * 1, (a[1] + b[1]) * 1]
    face(
      [
        [a[0], -0.5, a[1]],
        [b[0], -0.5, b[1]],
        [0, 0.5, 0],
      ],
      [m[0] / l, 0.5 / l, m[1] / l]
    )
  })
  face(c.map(q => [q[0], -0.5, q[1]]).reverse(), [0, -1, 0])
  return { pos, nrm, idx, slot: 'text' }
}
const cache = new Map<string, MeshData>()
/** A solid that fills w by h by d, centred on its origin. */
export function solid(shape: string, w: number, h: number, d: number, round = 0.12): MeshData {
  const key = [shape, w.toFixed(2), h.toFixed(2), d.toFixed(2), round.toFixed(2)].join()
  let m = cache.get(key)
  if (m) return m
  const S = Math.PI / 2,
    s = 'text'
  if (shape === 'cube' || shape === 'panel') {
    const k = Math.min(w, h),
      r = round * k * 0.5
    m = finish([box(w, h, d, Math.max(r, k * 0.004), s, Math.min(r, d * 0.45, k * 0.25))], 1)
  } else if (['arrow', 'star', 'heart', 'triangle'].includes(shape)) {
    const c = new OffscreenCanvas(
        Math.max(8, Math.round((900 * w) / Math.max(w, h))),
        Math.max(8, Math.round((900 * h) / Math.max(w, h)))
      ),
      g = c.getContext('2d')!
    g.translate(c.width / 2, c.height / 2)
    g.beginPath()
    outline(g, shape, c.width - 4, c.height - 4)
    g.fill()
    const q = text3d('', 'Inter', 400, false, d / h, 0, c, 'solid' + key)
    m = { ...q, pos: q.pos.map(v => v * h) }
  } else {
    let r: Raw
    if (shape === 'sphere')
      r = up(
        lathe(
          pp(40, u => {
            const a = (u * 2 - 1) * S
            return { d: Math.cos(a) * 0.5, z: Math.sin(a) * 0.5, nd: Math.cos(a), nz: Math.sin(a) }
          }),
          s,
          80,
          { bottom: false, top: false }
        )
      )
    else if (shape === 'capsule') {
      const k = Math.min(0.5, w / h / 2)
      r = up(
        lathe(
          [...pp(20, u => [u - 1, -1] as any), ...pp(20, u => [u, 1] as any)].map((q: any) => {
            const a = q[0] * S
            return { d: Math.cos(a) * 0.5, z: q[1] * (0.5 - k) + Math.sin(a) * k, nd: Math.cos(a), nz: Math.sin(a) }
          }),
          s,
          80,
          { bottom: false, top: false }
        )
      )
    } else if (shape === 'torus')
      r = lathe(
        pp(36, u => {
          const a = u * Math.PI * 2,
            k = 0.13
          return { d: 0.5 - k + Math.cos(a) * k, z: Math.sin(a) * 0.5, nd: Math.cos(a), nz: Math.sin(a) }
        }),
        s,
        112,
        { bottom: false, top: false }
      )
    else if (shape === 'cone')
      r = up(
        lathe(
          [
            [0.485, -0.5],
            [0.5, -0.485],
            [0.004, 0.5],
          ],
          s,
          96
        )
      )
    else if (shape === 'pyramid') r = pyramid()
    else {
      const b = 0.02 + round * 0.12,
        q = (z: number, a0: number) =>
          pp(8, u => {
            const a = a0 + u * S
            return { d: 0.5 - b + Math.cos(a) * b, z: z + Math.sin(a) * b, nd: Math.cos(a), nz: Math.sin(a) }
          })
      r = up(lathe([...q(-0.5 + b, -S), ...q(0.5 - b, 0)], s, 96))
    }
    m = finish([r], 1)
    const k = [w, h, d]
    for (let i = 0; i < m.pos.length; i += 3) {
      let l = 0
      for (let j = 0; j < 3; j++) {
        m.pos[i + j] *= k[j]
        m.nrm[i + j] /= k[j]
        l += m.nrm[i + j] ** 2
      }
      l = Math.sqrt(l) || 1
      for (let j = 0; j < 3; j++) m.nrm[i + j] /= l
    }
  }
  if (cache.size > 60) cache.delete(cache.keys().next().value!)
  cache.set(key, m)
  return m
}
