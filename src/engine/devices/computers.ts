import {
  box,
  carve,
  circle,
  dome,
  facets,
  finish,
  lathe,
  mul,
  offset,
  poly,
  rrect,
  RX,
  RY,
  RZ,
  slab,
  stadium,
  sweep,
  T,
  xf,
  type M4,
  type Outline,
  type Raw,
} from '../geom/cad'
import type { MeshData } from '../geom/mesh'

const pocket = (o: Outline, z0: number, top: number, slot: string, ch = 0.06) =>
  sweep(
    o,
    facets([
      [0, z0],
      [0, top - ch],
      [ch, top],
      [ch, top + 3],
    ]),
    slot
  )
/** Keyboard rows in key units; every row adds up to 14.5. Legends are drawn from the same table so they always line up. */
export const KEYS: { w: number; t: string; s?: string }[][] = [
  [{ w: 1.5, t: 'esc' }, ...Array.from({ length: 12 }, (_, i) => ({ w: 1, t: 'F' + (i + 1) })), { w: 1, t: '' }],
  [
    ['~', '`'],
    ['!', '1'],
    ['@', '2'],
    ['#', '3'],
    ['$', '4'],
    ['%', '5'],
    ['^', '6'],
    ['&', '7'],
    ['*', '8'],
    ['(', '9'],
    [')', '0'],
    ['_', '-'],
    ['+', '='],
  ]
    .map(([s, t]) => ({ w: 1, t, s }))
    .concat([{ w: 1.5, t: 'delete', s: '' }]),
  [
    { w: 1.5, t: 'tab' },
    ...'QWERTYUIOP'.split('').map(t => ({ w: 1, t })),
    { w: 1, t: '[', s: '{' },
    { w: 1, t: ']', s: '}' },
    { w: 1, t: '\\', s: '|' },
  ],
  [
    { w: 1.75, t: 'caps lock' },
    ...'ASDFGHJKL'.split('').map(t => ({ w: 1, t })),
    { w: 1, t: ';', s: ':' },
    { w: 1, t: "'", s: '"' },
    { w: 1.75, t: 'return' },
  ],
  [
    { w: 2.25, t: 'shift' },
    ...'ZXCVBNM'.split('').map(t => ({ w: 1, t })),
    { w: 1, t: ',', s: '<' },
    { w: 1, t: '.', s: '>' },
    { w: 1, t: '/', s: '?' },
    { w: 2.25, t: 'shift' },
  ],
  [
    { w: 1, t: 'fn' },
    { w: 1, t: 'control' },
    { w: 1, t: 'option' },
    { w: 1.25, t: 'command' },
    { w: 5, t: '' },
    { w: 1.25, t: 'command' },
    { w: 1, t: 'option' },
    { w: 1, t: '◀' },
    { w: 1, t: '▲▼' },
    { w: 1, t: '▶' },
  ],
]
export interface LaptopSpec {
  w: number
  d: number
  base: number
  lid: number
  r: number
  px: [number, number]
  active: [number, number]
  topBezel: number
  notch?: [number, number]
  pad: [number, number]
  keyY: number
  unit: number
  speakers: boolean
}
export const mbp14: LaptopSpec = {
  w: 312.6,
  d: 221.2,
  base: 11.2,
  lid: 4.1,
  r: 11.5,
  px: [3024, 1964],
  active: [302.4, 196.4],
  topBezel: 4.2,
  notch: [38, 6.6],
  pad: [131, 81],
  keyY: 41.5,
  unit: 18.6,
  speakers: true,
}
/** Laptop base: x right, y towards the hinge, z up. */
export function laptopBase(s: LaptopSpec): MeshData {
  const o = rrect(s.w, s.d, s.r, 0.5, 26),
    H = s.base,
    parts: Raw[] = [],
    cut: Raw[] = [],
    u = s.unit,
    kw = 14.5 * u,
    kh = 6 * u
  const body = sweep(o, slab({ z0: 0, z1: H, r0: 4.6, rd0: 5.2, r1: 0.45, rd1: 0.45, n: 12, sq: 2.3 }), 'frame')
  cut.push(pocket(rrect(kw + 2.6, kh + 2.6, 4.2, 0.4, 14, 0, s.keyY), H - 1.7, H, 'keywell', 0.12))
  const pc = -s.d / 2 + s.pad[1] / 2 + 6.2
  cut.push(pocket(rrect(s.pad[0] + 0.24, s.pad[1] + 0.24, 5.2, 0.5, 16, 0, pc), H - 0.8, H, 'gap', 0.05))
  parts.push(
    sweep(
      rrect(s.pad[0], s.pad[1], 5.1, 0.5, 16, 0, pc),
      slab({ z0: H - 0.75, z1: H - 0.02, r1: 0.12, n: 4 }),
      'trackpad'
    )
  )
  // finger scoop at the front edge
  cut.push(
    xf(
      sweep(
        stadium(66, 5.2, 18),
        facets([
          [0, -4],
          [0.0, 0.0],
          [1.6, 3.4],
        ]),
        'frame'
      ),
      mul(T(0, -s.d / 2 - 0.4, H + 1.35), RX(0))
    )
  )
  // ports. Left: power, two USB-C, headphones. Right: HDMI, USB-C, card slot.
  const side = (x: number, y: number, z: number): M4 =>
      mul(T((x * s.w) / 2, y, z), RY((x * Math.PI) / 2), RZ((x * Math.PI) / 2)),
    port = (x: number, y: number, w: number, h: number, dep = 6, slot = 'port') =>
      cut.push(
        xf(
          sweep(
            stadium(w, h, 12),
            facets([
              [0, -dep],
              [0, -0.1],
              [0.12, 0],
              [0.12, 3],
            ]),
            slot
          ),
          side(x, y, H * 0.5 + 0.4)
        )
      )
  port(-1, 84, 17, 3.4, 2.2)
  port(-1, 63, 9, 3.2)
  port(-1, 47, 9, 3.2)
  port(-1, 31, 3.7, 3.6)
  port(1, 62, 9, 3.2)
  port(1, 34, 24.5, 2.3)
  cut.push(
    xf(
      sweep(
        rrect(15.2, 5.0, 0.9, 0, 6),
        facets([
          [0, -7],
          [0, -0.1],
          [0.12, 0],
          [0.12, 3],
        ]),
        'port'
      ),
      side(1, 82, H * 0.5 + 0.4)
    )
  )
  for (const y of [63, 47])
    parts.push(xf(box(6.7, 0.7, 5, 0.1, 'portTongue'), mul(side(-1, y, H * 0.5 + 0.4), T(0, 0, -3.6))))
  parts.push(xf(box(6.7, 0.7, 5, 0.1, 'portTongue'), mul(side(1, 62, H * 0.5 + 0.4), T(0, 0, -3.6))))
  // keycaps: dished tops, tight radii
  KEYS.forEach((row, j) => {
    let x = -kw / 2
    const y = s.keyY + kh / 2 - (j + 0.5) * u
    for (const k of row) {
      const w = k.w * u - 2.5,
        cx = x + (k.w * u) / 2
      x += k.w * u
      const cap = (cw: number, ch: number, cy: number) =>
        parts.push(
          sweep(
            rrect(cw, ch, 1.7, 0.3, 7, cx, cy),
            slab({ z0: H - 1.65, z1: H - 0.18, r1: 0.26, rd1: 0.34, n: 4 }),
            'key'
          )
        )
      if (k.t === '▲▼') {
        cap(w, u / 2 - 1.6, y + u / 4 - 0.35)
        cap(w, u / 2 - 1.6, y - u / 4 + 0.35)
      } else if (k.t === '◀' || k.t === '▶') cap(w, u / 2 - 1.6, y - u / 4 + 0.35)
      else cap(w, u - 2.5, y)
    }
  })
  parts.push(
    xf(
      lathe(
        facets([
          [5.6, 0.02],
          [5.2, 0.09],
          [0.01, 0.09],
        ]),
        'touchid',
        56,
        { bottom: false, top: false }
      ),
      T(kw / 2 - u / 2, s.keyY + kh / 2 - u / 2, H - 0.18)
    )
  )
  // feet and hinge barrel
  for (const [x, y] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ])
    parts.push(
      xf(
        lathe(
          facets([
            [9, 0.3],
            [8.4, -1.1],
            [0.01, -1.2],
          ]).map(p => ({ ...p, nz: -Math.abs(p.nz) })),
          'rubber',
          56,
          { bottom: false, top: false }
        ),
        T(x * (s.w / 2 - 26), y * (s.d / 2 - 24), 0)
      )
    )
  parts.push(
    xf(
      sweep(circle(3.1, 40), slab({ z0: -s.w * 0.39, z1: s.w * 0.39, r0: 0.3, r1: 0.3, n: 3 }), 'hinge'),
      mul(T(0, s.d / 2 - 4.4, H - 1.5), RY(Math.PI / 2))
    )
  )
  cut.push(xf(box(s.w * 0.79, 8.4, 6, 0.4, 'gap'), T(0, s.d / 2 - 3.9, H + 0.6)))
  parts.push(...carve(body, cut))
  return finish(parts)
}
/** Lid: hinge line at y = 0, display faces +z, shell behind. */
export function laptopLid(s: LaptopSpec): MeshData {
  const hh = s.d - 3.6,
    o = rrect(s.w, hh, [s.r, s.r, s.r * 0.55, s.r * 0.55], 0.5, 26, 0, hh / 2),
    parts: Raw[] = []
  const body = sweep(o, slab({ z0: -s.lid, z1: 0, r0: 2.1, rd0: 2.8, r1: 0.3, n: 10, sq: 2.3 }), 'frame')
  const g = offset(o, -0.75)
  parts.push(sweep(offset(o, -0.86), slab({ z0: -1.1, z1: -0.02, r1: 0.12, n: 4 }), 'screen'))
  const strip = sweep(
    rrect(s.w * 0.785, 5.4, 0.5, 0, 4, 0, 1.6),
    slab({ z0: -s.lid - 0.05, z1: 0.6, r0: 0.4, r1: 0.4, n: 4 }),
    'hinge'
  )
  parts.push(strip)
  parts.push(...carve(body, [pocket(g, -1.2, 0, 'gasket', 0.05)]))
  return finish(parts)
}

export interface MonitorSpec {
  w: number
  h: number
  t: number
  r: number
  px: [number, number]
  active: [number, number]
}
export const display27: MonitorSpec = { w: 623, h: 362, t: 19, r: 11, px: [5120, 2880], active: [596.7, 335.7] }
export function monitorPanel(s: MonitorSpec): MeshData {
  const o = rrect(s.w, s.h, s.r, 0.5, 24),
    parts: Raw[] = [],
    body = sweep(o, slab({ z0: -s.t, z1: 0, r0: 2.4, rd0: 2.4, r1: 0.5, n: 10, sq: 2.3 }), 'frame'),
    B = RY(Math.PI)
  parts.push(sweep(offset(o, -1.05), slab({ z0: -1.4, z1: 0.02, r1: 0.18, n: 4 }), 'screen'))
  const cut = [pocket(offset(o, -0.9), -1.5, 0, 'gasket', 0.06)]
  for (let i = 0; i < 4; i++)
    cut.push(
      xf(
        sweep(
          stadium(9.4, 3.4, 12),
          facets([
            [0, -5],
            [0, -0.12],
            [0.15, 0],
            [0.15, 2],
          ]),
          'port'
        ),
        mul(B, T(-200 + i * 17, -118, s.t))
      )
    )
  cut.push(
    xf(
      sweep(
        circle(15, 64),
        facets([
          [0, -1.2],
          [0, -0.15],
          [0.15, 0],
          [0.15, 2],
        ]),
        'gap'
      ),
      mul(B, T(0, -40, s.t))
    )
  ) // power inlet
  for (const y of [-s.h / 2, s.h / 2])
    for (let i = 0; i < 46; i++) {
      const x = -s.w * 0.36 + (i * s.w * 0.72) / 45
      if (y > 0 && i % 2) continue
      cut.push(
        xf(
          sweep(
            stadium(y < 0 ? 6.2 : 9, 2.1, 6),
            facets([
              [0, -3],
              [0, -0.1],
              [0.1, 0],
              [0.1, 2],
            ]),
            'hole'
          ),
          mul(T(x, y, -s.t * 0.52), RX(y < 0 ? Math.PI / 2 : -Math.PI / 2))
        )
      )
    }
  parts.push(...carve(body, cut))
  return finish(parts)
}
/** Thick polyline with rounded bends, as a closed outline in its own plane. */
function bentPlate(path: [number, number][], bend: number, th: number): Outline {
  const c: [number, number][] = [path[0]]
  for (let i = 1; i < path.length - 1; i++) {
    const [p, q, r] = [path[i - 1], path[i], path[i + 1]],
      n = (a: number[], b: number[]) => {
        const l = Math.hypot(b[0] - a[0], b[1] - a[1])
        return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]
      },
      a = n(q, p),
      b = n(q, r),
      A = [q[0] + a[0] * bend, q[1] + a[1] * bend],
      C = [q[0] + b[0] * bend, q[1] + b[1] * bend]
    for (let k = 0; k <= 14; k++) {
      const t = k / 14
      c.push([
        (1 - t) ** 2 * A[0] + 2 * t * (1 - t) * q[0] + t * t * C[0],
        (1 - t) ** 2 * A[1] + 2 * t * (1 - t) * q[1] + t * t * C[1],
      ])
    }
  }
  c.push(path[path.length - 1])
  const N = c.map((_, i) => {
      const a = c[Math.max(0, i - 1)],
        b = c[Math.min(c.length - 1, i + 1)],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]
    }),
    h = th / 2
  const cap = (i: number, s: number): [number, number][] => {
    const p = c[i],
      n = N[i],
      d = [-n[1] * s, n[0] * s]
    return Array.from({ length: 7 }, (_, k) => {
      const a = ((k + 1) / 8) * Math.PI
      return [
        p[0] + (n[0] * Math.cos(a) * s + d[0] * Math.sin(a) * 1) * h,
        p[1] + (n[1] * Math.cos(a) * s + d[1] * Math.sin(a) * 1) * h,
      ] as [number, number]
    })
  }
  return poly([
    ...c.map((p, i) => [p[0] + N[i][0] * h, p[1] + N[i][1] * h] as [number, number]),
    ...cap(c.length - 1, 1),
    ...c.map((p, i) => [p[0] - N[i][0] * h, p[1] - N[i][1] * h] as [number, number]).reverse(),
    ...cap(0, -1),
  ])
}
/** One bent aluminium plate, y up, foot on y = 0. */
export function monitorStand(): MeshData {
  const o = bentPlate(
      [
        [86, 3.2],
        [-72, 3.2],
        [-52, 262],
      ],
      26,
      6.4
    ),
    W = 207 // outline in (z, y)
  const plate = xf(
    sweep(o, slab({ z0: -W / 2, z1: W / 2, r0: 0.9, r1: 0.9, n: 5 }), 'frame'),
    [0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1]
  )
  const arm = xf(
      sweep(circle(11, 56), slab({ z0: -70, z1: 70, r0: 0.8, r1: 0.8, n: 4 }), 'frame'),
      mul(T(0, 258, -44), RY(Math.PI / 2))
    ),
    neck = xf(box(96, 34, 12, 3, 'frame', 1.2), T(0, 258, -31))
  const foot = xf(
    sweep(rrect(196, 148, 6, 0.3, 10), slab({ z0: -0.6, z1: 0.2, n: 3 }), 'rubber'),
    mul(T(0, 0.2, 5), RX(-Math.PI / 2))
  )
  return finish([plate, arm, neck, foot])
}

export interface WatchSpec {
  w: number
  h: number
  t: number
  r: number
  px: [number, number]
  active: [number, number, number]
  /** scalloped band: how deep, and how far apart */ rib?: [number, number]
}
export const watch46: WatchSpec = { w: 39, h: 46, t: 9.7, r: 12.6, px: [416, 496], active: [32.6, 38.9, 9.4] }
export function watchCase(s: WatchSpec): MeshData {
  const o = rrect(s.w, s.h, s.r, 0.55, 30),
    Z = s.t / 2,
    parts: Raw[] = [],
    cut: Raw[] = []
  const body = sweep(
    o,
    slab({ z0: -Z, z1: Z - 1.4, r0: 3.4, rd0: 3.2, r1: 1.2, rd1: 0.9, n: 16, sq: 2.1, bulge: 0.35 }),
    'frame'
  )
  parts.push(sweep(offset(o, -0.72), slab({ z0: Z - 2.4, z1: Z, r1: 2.3, rd1: 3.6, n: 18, sq: 2.05 }), 'screen'))
  cut.push(pocket(offset(o, -0.62), Z - 2.6, Z - 1.4, 'gasket', 0.05))
  // sensor crystal
  parts.push(
    xf(
      sweep(circle(14.5, 96), slab({ z0: 0, z1: 1.1, r1: 1.0, rd1: 7, n: 12 }), 'islandGlass', { bottom: false }),
      mul(RY(Math.PI), T(0, 0, Z - 0.1))
    )
  )
  // crown with 60 knurls, set in a scooped recess
  const cM = mul(T(s.w / 2, 7.6, 0.6), RY(Math.PI / 2)),
    kn: [number, number][] = []
  for (let i = 0; i < 240; i++) {
    const a = (i / 240) * Math.PI * 2,
      r = 3.55 + 0.09 * Math.max(-0.4, Math.cos(a * 60))
    kn.push([Math.cos(a) * r, Math.sin(a) * r])
  }
  parts.push(
    xf(sweep(poly(kn), slab({ z0: -0.6, z1: 1.35, r1: 0.34, n: 6 }), 'crown', { bottom: false }), cM),
    xf(
      lathe(
        facets([
          [2.7, 1.352],
          [2.5, 1.3],
          [0.01, 1.3],
        ]),
        'crownCap',
        56,
        { bottom: false, top: false }
      ),
      cM
    )
  )
  cut.push(
    xf(
      sweep(
        circle(3.95, 72),
        facets([
          [0, -1.3],
          [0, -0.05],
          [0.4, 0.5],
          [0.4, 3],
        ]),
        'gap'
      ),
      cM
    )
  )
  const bM = mul(T(s.w / 2 + 0.33, -7.4, 0.4), RY(Math.PI / 2), RZ(Math.PI / 2))
  cut.push(
    xf(
      sweep(
        stadium(13.4, 3.5, 14),
        facets([
          [0, -1],
          [0, -0.05],
          [0.06, 0.02],
          [0.06, 2],
        ]),
        'gap'
      ),
      bM
    )
  )
  parts.push(xf(sweep(stadium(13.1, 3.2, 14), slab({ z0: -0.9, z1: 0.12, r1: 0.3, n: 5 }), 'button'), bM))
  parts.push(...carve(body, cut))
  return finish(parts)
}
const shift = (r: Raw, x: number) => xf(r, T(x, 0, 0))
/** Flat crystal behind a raised titanium lip, with the crown and side button set in a guard. 49 x 44 mm including the guard. */
export const ultra49: WatchSpec = {
  w: 41.6,
  h: 49,
  t: 12,
  r: 13.4,
  px: [422, 514],
  active: [32.9, 40.05, 9.1],
  rib: [0.62, 7.4],
}
export function ultraCase(s: WatchSpec): MeshData {
  const o = rrect(s.w, s.h, s.r, 0.55, 30),
    Z = s.t / 2,
    parts: Raw[] = [],
    cut: Raw[] = []
  const body = sweep(
    o,
    slab({ z0: -Z, z1: Z, r0: 4.4, rd0: 4.2, r1: 1.5, rd1: 1.15, n: 16, sq: 2.1, bulge: 0.25 }),
    'frame'
  )
  // the crystal is flat and sits a hair below the lip that protects it
  parts.push(sweep(offset(o, -1.95), slab({ z0: Z - 1.6, z1: Z - 0.14, r1: 0.16, n: 4 }), 'screen'))
  cut.push(pocket(offset(o, -1.85), Z - 1.7, Z, 'gasket', 0.16))
  parts.push(
    xf(
      sweep(circle(15, 96), slab({ z0: 0, z1: 1.3, r1: 1.1, rd1: 7, n: 12 }), 'islandGlass', { bottom: false }),
      mul(RY(Math.PI), T(0, 0, Z - 0.1))
    )
  )
  // right side: along the edge, across it, outwards
  const side = (x: number, y: number, z = -0.3): M4 =>
      mul(T((x * s.w) / 2, y, z), RY((x * Math.PI) / 2), RZ((x * Math.PI) / 2)),
    top = 2.35,
    gM = side(1, 1.2)
  const well = (o: Outline, depth: number, slot = 'gap') =>
    sweep(
      o,
      facets([
        [0, top - depth],
        [0, top - 0.12],
        [0.12, top],
        [0.12, top + 3],
      ]),
      slot
    )
  const guard = sweep(rrect(31, 8.9, 3.9, 0.45, 18), slab({ z0: -1.6, z1: top, r1: 0.95, rd1: 0.8, n: 8 }), 'frame'),
    CY = 8.2,
    BY = -6.6
  // a tool turned by the side frame has its first axis pointing down the case on one side and up on the other
  const up = gM[1] > 0 ? 1 : -1
  for (const p of carve(guard, [
    well(circle(5.15, 84, up * CY, 0), 3.2),
    shift(well(stadium(13.3, 5.5, 18), 1.3), up * BY),
  ]))
    parts.push(xf(p, gM))
  cut.push(xf(well(circle(5.15, 84, up * CY, 0), 3.6), gM))
  parts.push(
    xf(
      shift(
        sweep(stadium(12.8, 5.0, 20), slab({ z0: 0.6, z1: top + 0.22, r1: 0.5, rd1: 0.6, n: 8 }), 'button'),
        up * BY
      ),
      gM
    )
  )
  // crown: 24 deep, rounded teeth, a painted ring and a flat cap
  const teeth: [number, number][] = []
  for (let i = 0; i < 360; i++) {
    const a = (i / 360) * Math.PI * 2,
      r = 4.5 + 0.42 * Math.min(0.5, Math.cos(a * 24))
    teeth.push([Math.cos(a) * r, Math.sin(a) * r])
  }
  const cM = mul(gM, T(up * CY, 0, 0))
  parts.push(
    xf(
      sweep(poly(teeth), slab({ z0: -0.9, z1: top + 1.15, r1: 0.55, rd1: 0.5, n: 8 }), 'crown', { bottom: false }),
      cM
    ),
    xf(
      lathe(
        facets([
          [3.75, top + 1.152],
          [3.7, top + 1.2],
          [3.28, top + 1.2],
          [3.24, top + 1.15],
        ]),
        'orange',
        72,
        { bottom: false, top: false }
      ),
      cM
    ),
    xf(
      lathe(
        facets([
          [3.24, top + 1.15],
          [3.18, top + 1.24],
          [0.01, top + 1.24],
        ]),
        'crownCap',
        72,
        { bottom: false, top: false }
      ),
      cM
    ),
    xf(
      lathe(
        facets([
          [0.5, top + 0.01],
          [0.01, top + 0.01],
        ]),
        'hole',
        24,
        { bottom: false, top: false }
      ),
      mul(gM, T(up * 1.35, 0, 0))
    )
  )
  // left side: action button between two speaker slots
  const aM = side(-1, 0)
  const slotCut = (w: number, h: number, depth: number, slot: string) =>
    sweep(
      stadium(w, h, 16),
      facets([
        [0, -depth],
        [0, 0.15],
        [0.1, 0.25],
        [0.1, 3],
      ]),
      slot
    )
  cut.push(xf(slotCut(13.4, 4.1, 1.1, 'gap'), aM))
  parts.push(xf(sweep(stadium(13, 3.7, 20), slab({ z0: -0.9, z1: 0.62, r1: 0.45, n: 8 }), 'orange'), aM))
  for (const y of [-12.6, 12.6]) cut.push(xf(slotCut(4.6, 1.15, 2, 'hole'), side(-1, y)))
  parts.push(...carve(body, cut))
  return finish(parts)
}
/** Moulded sport band following a worn loop: flush at the lugs, easing to the strap width, flat enough underneath to stand on. */
export function watchBand(s: WatchSpec): MeshData {
  const n = s.rib ? 720 : 220,
    m = 9,
    pos: number[] = [],
    nrm: number[] = [],
    idx: number[] = [],
    y0 = s.h / 2 - (s.rib ? 3.6 : 1.5), // tucked in further where the case corners fall away
    W = s.w / 2 - 6.1,
    D = 51,
    by = s.h / 2 + 4.8
  const bez = (a: number[], b: number[], c: number[], d: number[], t: number) =>
    [0, 1].map(k => (1 - t) ** 3 * a[k] + 3 * (1 - t) ** 2 * t * b[k] + 3 * (1 - t) * t * t * c[k] + t ** 3 * d[k])
  const half: number[][] = []
  for (let i = 0; i <= n / 4; i++)
    half.push(bez([y0, -0.5], [y0 + 3.6, -2.2], [by - 0.4, -7.5], [by, -18], i / (n / 4)))
  for (let i = 1; i <= n / 4; i++) half.push(bez([by, -18], [by + 0.6, -36], [by - 9, -D], [0, -D], i / (n / 4)))
  const pts = [
      ...half,
      ...half
        .slice(0, -1)
        .reverse()
        .map(p => [-p[0], p[1]]),
    ],
    N = pts.length - 1,
    len = [0]
  for (let i = 1; i <= N; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
  const ring: [number, number, number, number][] = [] // unit rounded section: side sign, corner cos, side sign, corner sin
  for (const [sx, sy, a0] of [
    [1, 1, 0],
    [-1, 1, 1],
    [-1, -1, 2],
    [1, -1, 3],
  ])
    for (let k = 0; k <= m; k++) {
      const a = ((a0 + k / m) * Math.PI) / 2
      ring.push([sx, Math.cos(a), sy, Math.sin(a)])
    }
  for (let i = 0; i <= N; i++) {
    const a = pts[Math.max(0, i - 1)],
      b = pts[Math.min(N, i + 1)],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
      ny = -(b[1] - a[1]) / l,
      nz = (b[0] - a[0]) / l,
      k = Math.min(len[i], len[N] - len[i]),
      e = Math.exp(-((k / 11) ** 2)),
      w = 11.6 + (W - 11.6) * e,
      // scallops: rounded crests with narrow valleys, fading out where the band meets the case
      u = s.rib ? (Math.PI * k) / s.rib[1] : 0,
      c0 = Math.abs(Math.sin(u)),
      rb = s.rib ? s.rib[0] * (1 - Math.min(1, e * 1.6)) : 0,
      h = 1.25 + 0.75 * e + rb * (Math.sqrt(c0 + 0.02) * 1.5 - 0.5),
      dir = len[i] < len[N] / 2 ? 1 : -1,
      dh = s.rib
        ? (dir * rb * 0.75 * Math.cos(u) * Math.sign(Math.sin(u) || 1) * (Math.PI / s.rib[1])) / Math.sqrt(c0 + 0.02)
        : 0,
      ty = (b[0] - a[0]) / l,
      tz = (b[1] - a[1]) / l,
      r = Math.min(h, 1.25 + 0.75 * e) * 0.86
    for (const [sx, c, sy, q] of ring) {
      const x = sx * (w - r) + c * r,
        y = sy * (h - r) + q * r,
        crown = 0.16 * (1 - (x / w) ** 2) * sy
      pos.push(x, pts[i][0] + ny * (y + crown), pts[i][1] + nz * (y + crown))
      const g = -dh * Math.abs(q),
        nl = Math.hypot(c, q, g) || 1
      nrm.push(c / nl, (ny * q + ty * g) / nl, (nz * q + tz * g) / nl)
    }
  }
  const M = ring.length
  for (let i = 0; i < N; i++)
    for (let j = 0; j < M; j++) {
      const a = i * M + j,
        b = i * M + ((j + 1) % M),
        c = b + M,
        d = a + M
      idx.push(a, c, b, a, d, c)
    }
  // orient windings to the normals
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3],
      e = [0, 1, 2].map(k => pos[b + k] - pos[a + k]),
      f = [0, 1, 2].map(k => pos[c + k] - pos[a + k]),
      G = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]],
      u = [0, 1, 2].map(k => nrm[a + k] + nrm[b + k] + nrm[c + k])
    if (G[0] * u[0] + G[1] * u[1] + G[2] * u[2] < 0) {
      const t = idx[i + 1]
      idx[i + 1] = idx[i + 2]
      idx[i + 2] = t
    }
  }
  const pin = xf(
    lathe(
      [
        ...slab({ z0: 0, z1: 0.75, r1: 0.45, n: 6 }).map(p => ({ ...p, d: 3.1 + p.d })),
        ...facets([
          [2.65, 0.75],
          [0.01, 0.75],
        ]),
      ],
      'crownCap',
      56,
      { bottom: false, top: false }
    ),
    mul(T(0, 0, -D - 1.35), RY(Math.PI))
  )
  return finish([{ pos, nrm, idx, slot: 'band' }, pin])
}
export { dome }
