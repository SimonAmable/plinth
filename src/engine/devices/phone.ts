import {
  carve,
  circle,
  dome,
  facets,
  fillet,
  finish,
  lathe,
  mul,
  offset,
  pad,
  rrect,
  RX,
  RY,
  RZ,
  slab,
  stadium,
  sweep,
  T,
  xf,
  box,
  ring,
  type M4,
  type Raw,
  type Outline,
} from '../geom/cad'
import type { MeshData } from '../geom/mesh'

export interface Lens {
  x: number
  y: number
  r: number
  h?: number
  style?: 'ring' | 'flush' | 'bare'
  elem?: number
}
export interface Btn {
  side: 'l' | 'r' | 't'
  y: number
  len: number
  w?: number
  out?: number
  slot?: string
}
export interface PhoneSpec {
  kind: 'phone' | 'tablet'
  w: number
  h: number
  t: number
  r: number
  smooth?: number
  edge: { front: number; back: number; frontZ?: number; backZ?: number; sq?: number; bulge?: number }
  lip: number
  screen: { px: [number, number]; bezel: number; r?: number; hole?: { x: number; y: number; w: number; h: number } }
  back: {
    type: 'glass' | 'metal' | 'inlay'
    inlay?: { top: number; bottom: number; side: number; r: number }
    edge?: number
  }
  island?: {
    x: number
    y: number
    w: number
    h: number
    r: number
    z: number
    cove: number
    round: number
    glass?: boolean
    slot?: string
    lift2?: number
  }
  lenses: Lens[]
  flash?: { x: number; y: number; r: number }[]
  mic?: { x: number; y: number; r: number }[]
  lidar?: { x: number; y: number; r: number }[]
  buttons: Btn[]
  usb?: boolean
  speakers?: number
  bands?: { side: 'l' | 'r' | 't' | 'b'; at: number }[]
  logo?: boolean
}
const seg = 26

/** Camera stack: machined ring, dark bezel, cover glass, stepped barrel and coated elements. z = 0 is the surface it stands on. */
export function lens(L: Lens): Raw[] {
  const R = L.r,
    h = L.h ?? 1.5,
    out: Raw[] = [],
    N = 112
  if (L.style === 'flush') {
    // glass disc set into the surface with a thin metal lip
    out.push(
      lathe(
        [
          ...pad(-0.1, h + 0.1, 0.12, 0.32, 8).map(p => ({ ...p, d: R + p.d })),
          ...facets([
            [R - 0.32, h],
            [R - 0.85, h],
            [R - 0.95, h - 0.12],
          ]),
        ],
        'lensRing',
        N,
        { bottom: false, top: false }
      )
    )
    out.push(
      lathe(
        facets([
          [R - 0.92, h - 0.1],
          [0.01, h - 0.1],
        ]),
        'lensGlass',
        N,
        { bottom: false, top: false }
      )
    )
  } else if (L.style === 'bare') {
    out.push(
      lathe(
        [
          ...slab({ z0: -0.1, z1: h, r1: 0.35, n: 8 }).map(p => ({ ...p, d: R + p.d })),
          ...facets([
            [R - 0.35, h],
            [R - 0.7, h],
            [R - 0.75, h - 0.15],
          ]),
        ],
        'lensRing',
        N,
        { bottom: false, top: false }
      )
    )
    out.push(
      lathe(
        facets([
          [R - 0.74, h - 0.08],
          [0.01, h - 0.08],
        ]),
        'lensGlass',
        N,
        { bottom: false, top: false }
      )
    )
  } else {
    // raised anodised ring: soft shoulder, one machined groove, polished inner chamfer, recessed glass
    out.push(
      lathe(
        [
          ...pad(-0.05, h * 0.56 + 0.05, 0.22, 0.05, 6).map(p => ({ ...p, d: R + p.d })),
          ...facets([
            [R - 0.05, h * 0.56],
            [R - 0.13, h * 0.57],
            [R - 0.13, h * 0.6],
            [R - 0.04, h * 0.61],
          ]),
          ...pad(h * 0.61, h * 0.39, 0.0, 0.34, 12)
            .slice(1)
            .map(p => ({ ...p, d: R - 0.04 + p.d })),
        ],
        'lensRing',
        N,
        { bottom: false, top: false }
      )
    )
    out.push(
      lathe(
        facets([
          [R - 0.38, h],
          [R - 1.02, h],
        ]),
        'lensRing',
        N,
        { bottom: false, top: false }
      )
    )
    out.push(
      lathe(
        facets([
          [R - 1.02, h],
          [R - 1.14, h - 0.11],
          [R - 1.14, h - 0.6],
        ]),
        'lensRing2',
        N,
        { bottom: false, top: false }
      )
    )
    out.push(
      lathe(
        facets([
          [R - 1.32, h - 0.17],
          [0.01, h - 0.17],
        ]),
        'lensGlass',
        N,
        { bottom: false, top: false }
      )
    )
    out.push(
      lathe(
        facets([
          [R - 1.32, h - 0.62],
          [R - 1.32, h - 0.17],
        ]),
        'lensMask',
        N,
        { bottom: false, top: false }
      )
    )
  }
  const g = h - 0.42,
    q = R - (L.style === 'ring' || !L.style ? 1.32 : 0.9),
    e = L.elem ?? 0.5
  // printed mask under the glass, a machined trim, then a stepped barrel whose baffles catch thin arcs of light
  const q1 = q * 0.8,
    qe = q * e
  out.push(
    lathe(
      facets([
        [q, g + 0.18],
        [q1, g + 0.18],
        [q1, g],
      ]),
      'lensMask',
      N,
      { bottom: false, top: false }
    )
  )
  out.push(
    lathe(
      [
        ...fillet(q1 + 0.02, g + 0.1, 0.07, 0.07, true, 4),
        ...facets([
          [q1 - 0.05, g + 0.1],
          [q1 - 0.09, g - 0.02],
        ]),
      ],
      'lensTrim',
      N,
      { bottom: false, top: false }
    )
  )
  const b: [number, number][] = [[q1, g]]
  let z = g,
    r = q1
  const steps = 7
  for (let i = 0; i < steps; i++) {
    z -= 0.16
    b.push([r, z])
    r -= (q1 - qe * 1.04) / steps
    b.push([r, z - 0.05])
    z -= 0.05
  }
  b.push([r, z - 0.9])
  out.push(lathe(facets(b), 'lensBarrel', N, { bottom: false, top: false }))
  // three coated elements behind each other, separated by blackened retaining rings
  out.push(dome(qe * 1.03, qe * 0.42, z - 0.5, 'lensAR', 96, 22))
  out.push(
    lathe(
      facets([
        [qe * 1.05, z - 0.9],
        [qe * 0.7, z - 1.0],
        [qe * 0.7, z - 1.5],
      ]),
      'lensBarrel',
      N,
      { bottom: false, top: false }
    )
  )
  out.push(dome(qe * 0.72, qe * 0.26, z - 1.35, 'lensAR2', 80, 16))
  out.push(
    lathe(
      facets([
        [qe * 0.73, z - 1.5],
        [qe * 0.42, z - 1.62],
        [qe * 0.42, z - 2.1],
      ]),
      'lensMask',
      N,
      { bottom: false, top: false }
    )
  )
  out.push(dome(qe * 0.44, qe * 0.2, z - 2.0, 'lensElem2', 64, 12))
  return out
}
export function flashParts(r: number): Raw[] {
  // reflector cup, phosphor and a shallow fresnel lens under a clear disc
  const cup = [
      [r, 0.02],
      [r * 0.93, -0.05],
      [r * 0.74, -0.3],
    ] as [number, number][],
    k = r * 0.74,
    n = 5,
    fr: [number, number][] = [],
    led: [number, number][] = []
  for (let i = 0; i < n; i++) {
    const a = k - ((k - r * 0.4) * i) / n,
      b = k - ((k - r * 0.4) * (i + 1)) / n
    fr.push([a, -0.3], [a * 0.99, -0.255], [b, -0.29])
  }
  for (let i = 0; i <= 8; i++) {
    const t = i / 8
    led.push([Math.max(0.01, r * 0.4 * (1 - t)), -0.29 + 0.15 * Math.sin((t * Math.PI) / 2)])
  }
  return [
    lathe(facets(cup), 'flashCup', 72, { bottom: false, top: false }),
    lathe(facets(fr), 'flash', 72, { bottom: false, top: false }),
    lathe(facets(led), 'flashLed', 72, { bottom: false, top: false }),
    lathe(
      facets([
        [r, 0.02],
        [0.01, 0.02],
      ]),
      'flashGlass',
      72,
      { bottom: false, top: false }
    ),
  ]
}

/** Cutter that leaves a hairline chamfer where it meets the surface at height `top`. */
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

export function buildPhone(s: PhoneSpec): MeshData {
  const { w, h, t } = s,
    o = rrect(w, h, s.r, s.smooth ?? 0.5, seg),
    Z = t / 2,
    parts: Raw[] = [],
    cut: Raw[] = [],
    bands: Raw[] = []
  const E = s.edge,
    prof = slab({
      z0: -Z,
      z1: Z,
      r0: E.backZ ?? E.back,
      rd0: E.back,
      r1: E.frontZ ?? E.front,
      rd1: E.front,
      sq: E.sq ?? 2.3,
      n: 14,
      bulge: E.bulge,
    })
  const body = sweep(o, prof, 'frame')
  const fz = Z + 0.02
  const bx = (x: number) => x - w / 2,
    by = (y: number) => h / 2 - y
  // every lens sits in a real bore through island, glass and body, so nothing shows behind it
  const bores = (top: number) =>
      s.lenses.map(l =>
        xf(
          lathe(
            facets([
              [l.r - (l.style && l.style !== 'ring' ? 0.85 : 1.2), -5.2],
              [l.r - (l.style && l.style !== 'ring' ? 0.85 : 1.2), 1.2],
            ]),
            'lensMask',
            64
          ),
          T(bx(l.x), by(l.y), top)
        )
      ),
    top0 = Z + (s.island ? s.island.z + (s.island.glass ? 0.12 : 0) : 0)
  // front glass sits in a pocket with a dark gasket line
  cut.push(pocket(offset(o, -s.lip), Z - 1.1, Z, 'gasket', 0.05))
  const gl = offset(o, -(s.lip + 0.07))
  parts.push(sweep(gl, slab({ z0: Z - 1.0, z1: fz, r1: 0.42, rd1: 0.55, n: 7 }), 'screen'))
  const B: M4 = mul(RY(Math.PI)) // back-local frame: x right, y up, z out of the back
  if (s.back.type === 'glass') {
    const bl = s.back.edge ?? s.lip
    cut.push(xf(pocket(offset(rrect(w, h, s.r, s.smooth ?? 0.5, seg), -bl), Z - 0.9, Z, 'gasket', 0.05), B))
    for (const p of carve(
      sweep(offset(o, -(bl + 0.06)), slab({ z0: Z - 0.85, z1: Z + 0.01, r1: 0.36, rd1: 0.5, n: 7 }), 'back'),
      bores(top0)
    ))
      parts.push(xf(p, B))
  } else if (s.back.type === 'inlay') {
    const k = s.back.inlay!,
      iw = w - 2 * k.side,
      ih = h - k.top - k.bottom,
      cy = (k.bottom - k.top) / 2,
      io = rrect(iw, ih, k.r, 0.5, seg, 0, cy)
    cut.push(xf(pocket(io, Z - 0.8, Z, 'gasket', 0.05), B))
    parts.push(xf(sweep(offset(io, -0.05), slab({ z0: Z - 0.75, z1: Z + 0.005, r1: 0.14, rd1: 0.2, n: 5 }), 'back'), B))
  }
  // ports and grilles on the bottom edge. Tool frame: x along the edge, z outwards.
  const bot = (x: number): M4 => mul(T(x, -h / 2, 0), RX(Math.PI / 2)),
    cutB = (ol: Outline, x: number, depth: number, slot: string, ch = 0.12) =>
      cut.push(
        xf(
          sweep(
            ol,
            facets([
              [0, -depth],
              [0, -ch],
              [ch, 0],
              [ch, 2],
            ]),
            slot
          ),
          bot(x)
        )
      )
  if (s.usb !== false) {
    cutB(stadium(9.0, 3.25, 18), 0, 6.5, 'port', 0.16)
    parts.push(xf(box(6.7, 0.7, 5.2, 0.12, 'portTongue'), mul(bot(0), T(0, 0, -3.8))))
    const n = s.speakers ?? 5,
      wide = s.kind === 'tablet'
    for (const sd of [-1, 1])
      for (let i = 0; i < n; i++)
        cutB(circle(wide ? 0.85 : 0.8, 28), sd * (wide ? w * 0.3 + i * 2.8 : 13.2 + i * 2.55), 2.4, 'hole', 0.08)
    if (!wide)
      for (const sd of [-1, 1]) {
        cutB(circle(0.85, 28), sd * 8.4, 0.5, 'screw', 0.07)
        parts.push(
          xf(
            lathe(
              facets([
                [0.72, -0.42],
                [0.66, -0.36],
                [0.28, -0.36],
                [0.24, -0.62],
                [0.01, -0.62],
              ]),
              'screwHead',
              40,
              { bottom: false, top: false }
            ),
            mul(bot(sd * 8.4))
          )
        )
      }
  }
  for (const b of s.buttons) {
    const bw = b.w ?? 3.1,
      out = b.out ?? 0.35,
      M: M4 =
        b.side === 't'
          ? mul(T(b.y, h / 2, 0), RX(-Math.PI / 2))
          : b.side === 'l'
            ? mul(T(-w / 2 - (E.bulge ?? 0), b.y, 0), RY(-Math.PI / 2), RZ(Math.PI / 2))
            : mul(T(w / 2 + (E.bulge ?? 0), b.y, 0), RY(Math.PI / 2), RZ(Math.PI / 2))
    cut.push(
      xf(
        sweep(
          stadium(b.len + 0.3, bw + 0.3, 16),
          facets([
            [0, -1.6],
            [0, -0.07],
            [0.07, 0],
            [0.07, 2],
          ]),
          'gap'
        ),
        M
      )
    )
    parts.push(
      xf(
        sweep(
          stadium(b.len, bw, 18),
          slab({ z0: -1.4, z1: out, r1: Math.min(0.42, 0.3 + Math.max(out, 0) * 0.4), rd1: 0.55, n: 8 }),
          b.slot ?? 'button'
        ),
        M
      )
    )
  }
  for (const b of s.bands ?? []) {
    const L = 8,
      bw = 0.85
    bands.push(
      b.side === 'l' || b.side === 'r'
        ? xf(box(L, bw, t + 4, 0.01, 'antenna', 0), T((b.side === 'l' ? -1 : 1) * (w / 2 + L / 2 - 2.2), b.at, 0))
        : xf(box(bw, L, t + 4, 0.01, 'antenna', 0), T(b.at, (b.side === 'b' ? -1 : 1) * (h / 2 + L / 2 - 2.2), 0))
    )
  }
  // camera island
  let topZ = Z
  if (s.island) {
    const I = s.island,
      io = rrect(I.w, I.h, I.r, 0.45, seg, bx(I.x + I.w / 2), by(I.y + I.h / 2))
    const slot = I.slot ?? (s.back.type === 'glass' ? 'back' : 'frame')
    topZ = Z + I.z
    for (const p of carve(sweep(io, pad(Z - 0.02, I.z + 0.02, I.cove, I.round, 14), slot), bores(topZ)))
      parts.push(xf(p, B))
    if (I.glass) {
      const gi = offset(io, -(I.round + 0.35))
      for (const p of carve(
        sweep(gi, slab({ z0: topZ - 0.2, z1: topZ + 0.12, r1: 0.1, n: 4 }), 'islandGlass'),
        bores(top0)
      ))
        parts.push(xf(p, B))
      topZ += 0.12
    }
  }
  cut.push(...bores(topZ).map(b => xf(b, B)))
  const at = (x: number, y: number) => mul(B, T(bx(x), by(y), topZ))
  for (const l of s.lenses) {
    for (const p of lens(l)) parts.push(xf(p, at(l.x, l.y)))
  }
  for (const f of s.flash ?? []) for (const p of flashParts(f.r)) parts.push(xf(p, mul(at(f.x, f.y), T(0, 0, 0.36))))
  for (const f of s.flash ?? [])
    parts.push(
      xf(
        lathe(
          [
            ...pad(0, 0.36, 0.05, 0.08, 4).map(p => ({ ...p, d: f.r + 0.16 + p.d })),
            ...facets([
              [f.r + 0.08, 0.36],
              [f.r, 0.36],
            ]),
          ],
          'lensRing',
          64,
          { bottom: false, top: false }
        ),
        at(f.x, f.y)
      )
    )
  for (const m of s.mic ?? [])
    parts.push(
      xf(
        lathe(
          facets([
            [m.r, 0.008],
            [0.01, 0.008],
          ]),
          'hole',
          28,
          { bottom: false, top: false }
        ),
        at(m.x, m.y)
      )
    )
  for (const m of s.lidar ?? [])
    parts.push(
      xf(
        lathe(
          facets([
            [m.r, 0],
            [m.r, 0.06],
            [0.01, 0.06],
          ]),
          'islandGlass',
          64,
          { bottom: false, top: false }
        ),
        at(m.x, m.y)
      )
    )
  parts.push(...carve(body, cut, bands))
  return finish(parts)
}
export { ring }
