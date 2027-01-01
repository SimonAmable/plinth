import {
  carve,
  circle,
  facets,
  finish,
  lathe,
  mul,
  offset,
  pad,
  rrect,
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
import { flashParts, lens } from './phone'
/** Book foldable. Each half has the hinge axis at x = 0 on the inner display plane (z = 0) and its shell behind it. */
export const duo = {
  w: 82.3,
  h: 117.8,
  t: 5.2,
  r: 12.5,
  inner: [2904, 2064] as [number, number],
  cover: [1400, 2040] as [number, number],
}
const pocket = (o: Outline, z0: number, top: number, slot: string, ch = 0.05) =>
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
export function foldHalf(side: 'left' | 'right'): MeshData {
  const { w, h, t, r } = duo,
    s = side === 'left' ? -1 : 1,
    rr: [number, number, number, number] = side === 'left' ? [1.0, r, r, 1.0] : [r, 1.0, 1.0, r],
    o = rrect(w, h, rr, 0.5, 24, (s * w) / 2, 0),
    parts: Raw[] = [],
    cut: Raw[] = []
  const body = sweep(o, slab({ z0: -t, z1: 0, r0: 1.5, rd0: 1.2, r1: 1.0, rd1: 0.8, n: 12, sq: 2.3 }), 'frame'),
    B: M4 = mul(T(0, 0, -t), RY(Math.PI))
  // inner display runs right up to the hinge so the two halves read as one sheet
  const inner = rrect(
    w - 1.3,
    h - 2.6,
    side === 'left' ? [0.05, r - 1.4, r - 1.4, 0.05] : [r - 1.4, 0.05, 0.05, r - 1.4],
    0.5,
    24,
    (s * (w - 1.3)) / 2,
    0
  )
  cut.push(
    xf(
      pocket(
        rrect(
          w - 1.1,
          h - 2.4,
          side === 'left' ? [0.05, r - 1.3, r - 1.3, 0.05] : [r - 1.3, 0.05, 0.05, r - 1.3],
          0.5,
          24,
          (s * (w - 1.1)) / 2,
          0
        ),
        -0.8,
        0,
        'gasket'
      ),
      T(-s * 0.02, 0, 0)
    )
  )
  parts.push(sweep(inner, slab({ z0: -0.75, z1: -0.02, r1: 0.05, n: 2 }), 'screen'))
  const ob = rrect(
    w - 2.2,
    h - 2.2,
    side === 'left' ? [r - 1.1, 0.8, 0.8, r - 1.1] : [0.8, r - 1.1, r - 1.1, 0.8],
    0.5,
    24,
    (-s * w) / 2,
    0
  ) // mirrored by the half turn
  cut.push(xf(pocket(offset(ob, 0.08), -0.8, 0, 'gasket'), B))
  if (side === 'right') {
    parts.push(xf(sweep(ob, slab({ z0: -0.75, z1: 0.01, r1: 0.3, rd1: 0.4, n: 6 }), 'back'), B))
    // horizontal camera bar on the back of the right half; x runs outwards from the hinge after the turn
    const iw = 74,
      ih = 18.4,
      cx = -w / 2,
      cy = h / 2 - 14.6,
      z = 2.1,
      io = rrect(iw, ih, 9.1, 0.3, 24, cx, cy)
    const lx = [cx - 26.6, cx - 8.2],
      bores = lx.map(x =>
        xf(
          lathe(
            facets([
              [6.0, -3.4],
              [6.0, 1.2],
            ]),
            'lensMask',
            64
          ),
          T(x, cy, z)
        )
      )
    for (const p of carve(sweep(io, pad(-0.02, z + 0.02, 1.1, 1.1, 12), 'frame'), bores)) parts.push(xf(p, B))
    cut.push(...bores.map(b => xf(b, B)))
    for (const x of lx)
      for (const p of lens({ x: 0, y: 0, r: 7.2, h: 1.5, elem: 0.5 })) parts.push(xf(p, mul(B, T(x, cy, z))))
    for (const p of flashParts(2.7)) parts.push(xf(p, mul(B, T(cx + 24, cy, z + 0.36))))
    parts.push(
      xf(
        lathe(
          [
            ...pad(0, 0.36, 0.05, 0.08, 4).map(p => ({ ...p, d: 2.86 + p.d })),
            ...facets([
              [2.78, 0.36],
              [2.7, 0.36],
            ]),
          ],
          'lensRing',
          64,
          { bottom: false, top: false }
        ),
        mul(B, T(cx + 24, cy, z))
      )
    )
    parts.push(
      xf(
        lathe(
          facets([
            [0.55, 0.01],
            [0.01, 0.01],
          ]),
          'hole',
          24,
          { bottom: false, top: false }
        ),
        mul(B, T(cx + 15, cy, z))
      )
    )
  }
  const btn = (y: number, len: number) => {
    const M: M4 =
      s < 0
        ? mul(T(-w, y, -t * 0.5), RY(-Math.PI / 2), RZ(Math.PI / 2))
        : mul(T(w, y, -t * 0.5), RY(Math.PI / 2), RZ(Math.PI / 2))
    cut.push(
      xf(
        sweep(
          stadium(len + 0.3, 2.3, 12),
          facets([
            [0, -1.2],
            [0, -0.06],
            [0.06, 0],
            [0.06, 2],
          ]),
          'gap'
        ),
        M
      )
    )
    parts.push(xf(sweep(stadium(len, 2.0, 12), slab({ z0: -1.1, z1: 0.28, r1: 0.3, n: 6 }), 'button'), M))
  }
  if (side === 'right') {
    btn(24, 16)
    btn(2, 11)
  }
  parts.push(...carve(body, cut))
  return finish(parts)
}
/** Cover display glass, facing +z in its own space, centred on the half. */
export function foldCover(): MeshData {
  const { w, h, r } = duo
  return finish([
    sweep(
      rrect(w - 2.2, h - 2.2, [r - 1.1, 0.8, 0.8, r - 1.1], 0.5, 24),
      slab({ z0: -0.75, z1: 0.01, r1: 0.3, rd1: 0.4, n: 6 }),
      'screen'
    ),
  ])
}
export function foldSpine(): MeshData {
  const { h, t } = duo
  return finish([
    xf(
      sweep(circle(t * 0.47, 40), slab({ z0: -h / 2 + 0.8, z1: h / 2 - 0.8, r0: 0.5, r1: 0.5, n: 4 }), 'hingeMetal'),
      mul(T(0, 0, -t * 0.52), [1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1])
    ),
  ])
}
