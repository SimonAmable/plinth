import type { Instance, Material, V3 } from './types'
import { ALL, CATCH, srgb } from './types'
import type { MeshData } from './geom/mesh'
import { finish, lathe, mul, rrect, RX, RY, slab, sweep, T, S, pad } from './geom/cad'
import { cyclorama, plane } from './studio'
/** Physical sets. Everything is procedural, so no texture downloads and no licences to track. */
export interface SetDef {
  id: string
  name: string
  note: string
  color: string
  color2: string
  rough: number
  floorTop?: number
}
export const SETS: SetDef[] = [
  {
    id: 'none',
    name: 'Backdrop only',
    note: 'Flat colour, gradient or transparent',
    color: '#ffffff',
    color2: '#ffffff',
    rough: 0.6,
  },
  { id: 'cyc', name: 'Infinity cove', note: 'Seamless painted sweep', color: '#d9d5cd', color2: '#b8b2a7', rough: 0.6 },
  {
    id: 'gloss',
    name: 'Gloss floor',
    note: 'Lacquer that mirrors the device',
    color: '#1a1a1c',
    color2: '#101012',
    rough: 0.4,
  },
  { id: 'plinth', name: 'Plinths', note: 'Stacked round pedestals', color: '#d8cfc2', color2: '#c7b9a6', rough: 0.62 },
  { id: 'steps', name: 'Blocks', note: 'Stepped rectangular forms', color: '#cfd4d6', color2: '#b4bcc0', rough: 0.62 },
  { id: 'concrete', name: 'Concrete', note: 'Cast slab and wall', color: '#9b9891', color2: '#7f7c76', rough: 0.72 },
  { id: 'wood', name: 'Oak table', note: 'Long grain, satin oil', color: '#b8936c', color2: '#8a6542', rough: 0.45 },
  { id: 'walnut', name: 'Walnut desk', note: 'Dark timber', color: '#6f5442', color2: '#3b2b22', rough: 0.42 },
  { id: 'marble', name: 'Marble', note: 'Honed white stone', color: '#ece9e4', color2: '#8b8a8c', rough: 0.2 },
  { id: 'terrazzo', name: 'Terrazzo', note: 'Chips in pale cement', color: '#e6ddd0', color2: '#b8674a', rough: 0.35 },
  { id: 'linen', name: 'Linen', note: 'Woven cloth, soft folds', color: '#cdc3b3', color2: '#b0a591', rough: 0.85 },
  { id: 'leather', name: 'Leather', note: 'Pebbled desk pad', color: '#3b2a22', color2: '#251a15', rough: 0.5 },
  {
    id: 'water',
    name: 'Still water',
    note: 'Thin film with ripples',
    color: '#5fa9b5',
    color2: '#3f8896',
    rough: 0.05,
  },
]
const cache = new Map<string, MeshData>()
const once = (k: string, f: () => MeshData) => {
  let m = cache.get(k)
  if (!m) cache.set(k, (m = f()))
  return m
}
const M = (m: number[]) => new Float32Array(m)
/** Cloth: gentle folds as a displaced grid that stays flat near the middle so devices sit on it. */
function cloth(): MeshData {
  const n = 180,
    W = 160,
    pos: number[] = [],
    nrm: number[] = [],
    idx: number[] = [],
    f = (x: number, z: number) => {
      const r = Math.hypot(x, z * 1.1),
        k = Math.min(1, Math.max(0, (r - 13) / 26)),
        e = k * k * (3 - 2 * k),
        w = x * 0.16 + z * 0.07
      return (
        e *
        (1.5 * Math.pow(0.5 + 0.5 * Math.sin(w + 0.9 * Math.sin(z * 0.05 + 1)), 2.2) +
          0.8 * Math.pow(0.5 + 0.5 * Math.sin(x * -0.09 + z * 0.19 + 2), 3))
      )
    }
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= n; i++) {
      const x = (i / n - 0.5) * W,
        z = (j / n - 0.5) * W,
        h = 0.25,
        y = f(x, z),
        a = (f(x + h, z) - f(x - h, z)) / (2 * h),
        b = (f(x, z + h) - f(x, z - h)) / (2 * h),
        l = Math.hypot(a, 1, b)
      pos.push(x, y, z)
      nrm.push(-a / l, 1 / l, -b / l)
    }
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const a = j * (n + 1) + i,
        b = a + 1,
        c = a + n + 1,
        d = c + 1
      idx.push(a, c, b, b, c, d)
    }
  return {
    pos: new Float32Array(pos),
    nrm: new Float32Array(nrm),
    idx: new Uint32Array(idx),
    mat: new Uint16Array(idx.length / 3),
    slots: ['floor'],
  }
}
export interface SetOpts {
  kind: string
  color: string
  color2: string
  rough: number
  gloss: number
  scale: number
}
export interface SetResult {
  instances: Instance[]
  /** height of the surface devices stand on */ top: number
}
/** `r` is the subject radius in cm; props scale with it. */
export function buildSet(
  o: SetOpts,
  r: number,
  shadow: { kind: string; ambient: number; distance: number },
  reflect = 0
): SetResult {
  const c = srgb(o.color),
    c2 = srgb(o.color2),
    k = Math.max(0.42, r / 9),
    q = k * o.scale,
    base: Material = {
      color: c,
      color2: c2,
      rough: o.rough,
      spec: 0.42,
      coat: o.gloss,
      coatRough: 0.06 + (1 - o.gloss) * 0.2,
    },
    one = (mesh: MeshData, mat: Material, m = T(0, 0, 0)): Instance => ({
      mesh,
      matrix: M(m),
      materials: mesh.slots.map(() => mat),
      flags: ALL,
    })
  const cyc = (m: Material) =>
      one(
        once('cyc', () => cyclorama(1400, 700, 130, 80, 700)),
        m,
        S(Math.max(1, k * 0.8))
      ),
    turn = (i: Instance): Instance => ({ ...i, spin: true })
  const wall = (v: V3): Instance => {
    const i = cyc({ color: v, rough: 0.7 })
    i.matrix = M(mul(T(0, -0.8, 0), S(Math.max(1, k))))
    return i
  }
  const flat = (m: Material) =>
    one(
      once('flat', () => plane(1600, 1600)),
      m
    )
  const out = build()
  out.instances = out.instances.map(i => (i.mesh === cache.get('cyc') || i.mesh === cache.get('wall') ? turn(i) : i))
  return out
  function build(): SetResult {
    switch (o.kind) {
      case 'none': {
        if (shadow.kind === 'none' && reflect <= 0) return { instances: [], top: 0 }
        const m: Material = {
            color: [0.8, 0.8, 0.8],
            rough: 0.8,
            misc: shadow.kind === 'none' ? 0 : shadow.ambient * 2,
            coat: reflect,
            coatRough: 0.12,
          },
          i =
            shadow.kind === 'wall'
              ? one(
                  once('flat', () => plane(1600, 1600)),
                  { ...m, coat: 0 },
                  mul(T(0, 0, -shadow.distance), RX(Math.PI / 2))
                )
              : flat(m)
        i.flags = CATCH | 1
        return { instances: [i], top: 0 }
      }
      case 'gloss':
        return { instances: [cyc({ ...base, coat: Math.max(o.gloss, 0.85), coatRough: 0.05, rough: 0.55 })], top: 0 }
      case 'concrete':
        return {
          instances: [
            flat({ ...base, finish: 'concrete', finishScale: 1.1 / q, finishStrength: 0.12 }),
            one(
              once('wall', () =>
                finish([sweep(rrect(9000, 5000, 2, 0, 3), slab({ z0: -80, z1: 0, r1: 1.5, n: 3 }), 'floor')])
              ),
              { ...base, finish: 'concrete', finishScale: 0.8 / q, finishStrength: 0.12 },
              T(0, 200, -30 * k - 12)
            ),
          ],
          top: 0,
        }
      case 'wood':
      case 'walnut': {
        const w = once('plank', () =>
            finish([sweep(rrect(6000, 235, 1.2, 0, 3), slab({ z0: -40, z1: 0, r1: 0.7, n: 3 }), 'floor')])
          ),
          m: Material = {
            ...base,
            finish: 'wood',
            finishScale: 1.6 / o.scale,
            finishStrength: 0.035,
            coat: Math.max(o.gloss, 0.25),
            coatRough: 0.22,
          }
        const inst = [cyc({ color: o.kind === 'wood' ? [0.6, 0.56, 0.5] : [0.2, 0.18, 0.16], rough: 0.7 })]
        inst[0].matrix = M(mul(T(0, -4.2, 0), S(Math.max(1, k))))
        for (let i = -3; i <= 3; i++)
          inst.push(
            one(
              w,
              m,
              mul(
                T(((i * 37) % 11) * 9, 0, i * 23.6 * Math.max(1, k * 0.7)),
                S(1, 1, Math.max(1, k * 0.7)),
                RX(-Math.PI / 2)
              )
            )
          )
        return { instances: inst, top: 0 }
      }
      case 'marble':
        return {
          instances: [
            flat({ ...base, finish: 'marble', finishScale: 0.6 / q, coat: 0.7, coatRough: 0.09 }),
            cyc({ color: c.map(v => v * 0.92) as V3, rough: 0.7 }),
          ].map((x, i) => (i ? ((x.matrix = M(mul(T(0, -0.6, 0), S(Math.max(1, k))))), x) : x)),
          top: 0,
        }
      case 'terrazzo':
        return {
          instances: [
            flat({ ...base, finish: 'terrazzo', finishScale: 0.62 / q, coat: 0.5, coatRough: 0.12 }),
            wall([0.62, 0.58, 0.52]),
          ],
          top: 0,
        }
      case 'linen':
        return {
          instances: [
            one(
              once('cloth', cloth),
              { ...base, finish: 'weave', finishScale: 3.4 / o.scale, finishStrength: 0.5, sheen: 0.35, spec: 0.2 },
              S(Math.max(1, k))
            ),
            wall(c.map(v => v * 0.9 + 0.05) as V3),
          ],
          top: 0,
        }
      case 'leather':
        return {
          instances: [
            flat({
              ...base,
              color: c.map(v => v * 0.7) as V3,
              finish: 'wood',
              finishScale: 1.4,
              finishStrength: 0.03,
              color2: c2.map(v => v * 0.6) as V3,
            }),
            one(
              once('mat', () =>
                finish([
                  sweep(rrect(780, 420, 14, 0.4, 14), slab({ z0: 0, z1: 3.2, r1: 1.4, n: 8 }), 'floor', {
                    bottom: false,
                  }),
                ])
              ),
              {
                ...base,
                finish: 'leather',
                finishScale: 11 / o.scale,
                finishStrength: 0.1,
                coat: 0.25,
                coatRough: 0.3,
              },
              mul(S(Math.max(1, k * 0.9)), RX(-Math.PI / 2))
            ),
            wall([0.3, 0.26, 0.23]),
          ],
          top: 0.32 * Math.max(1, k * 0.9),
        }
      case 'water':
        return {
          instances: [
            flat({
              color: c,
              rough: 0.5,
              coat: 1,
              coatRough: 0.01,
              finish: 'ripple',
              finishScale: 0.3 / q,
              finishStrength: 0.008,
            }),
            cyc({ color: c2 as V3, rough: 0.8 }),
          ].map((x, i) => (i ? ((x.matrix = M(mul(T(0, -1, 0), S(Math.max(1.6, k))))), x) : x)),
          top: 0,
        }
      case 'plinth': {
        const d = (rr: number, h: number) =>
            once(`pl${rr}-${h}`, () =>
              finish([
                lathe([...slab({ z0: 0, z1: h, r1: 1.6, n: 8 }).map(p => ({ ...p, d: rr + p.d }))], 'floor', 160, {
                  bottom: false,
                }),
              ])
            ),
          up = RX(-Math.PI / 2)
        const s = Math.max(0.5, k)
        return {
          instances: [
            cyc(base),
            one(d(118, 42), base, mul(S(s), up)),
            one(d(84, 26), { ...base, color: c2 }, mul(S(s), T(0, 4.2, 0), up)),
            one(d(46, 120), { ...base, color: c2 }, mul(S(s), T(-17, 0, -11), up)),
            one(d(30, 64), base, mul(S(s), T(15.5, 0, -6), up)),
          ],
          top: 6.8 * s,
        }
      }
      case 'steps': {
        const b = (w: number, h: number, t: number) =>
            once(`bx${w}-${h}-${t}`, () =>
              finish([sweep(rrect(w, h, 3, 0.4, 8), slab({ z0: 0, z1: t, r1: 1.4, n: 6 }), 'floor', { bottom: false })])
            ),
          up = RX(-Math.PI / 2),
          s = Math.max(0.5, k)
        return {
          instances: [
            cyc(base),
            one(b(260, 150, 50), base, mul(S(s), up)),
            one(b(90, 90, 160), { ...base, color: c2 }, mul(S(s), T(-13, 0, -11), RY(0.1), up)),
            one(b(120, 80, 100), base, mul(S(s), T(11, 0, -12), up)),
          ],
          top: 5 * s,
        }
      }
      default:
        return { instances: [cyc(base)], top: 0 }
    }
  }
}
void pad
