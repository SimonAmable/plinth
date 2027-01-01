import type { CameraState, EnvData, LightDef, V3 } from './types'
import type { MeshData } from './geom/mesh'
const D = Math.PI / 180
export const sub3 = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const norm3 = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
export const cross3 = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
export const mad = (a: V3, b: V3, k: number): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]

export interface SoftboxOpts {
  name?: string
  az: number
  el: number
  dist: number
  target?: V3
  w: number
  h: number
  power: number
  color?: V3
  roll?: number
  edge?: number
  gradient?: number
  spread?: number
  disc?: boolean
  visible?: boolean
  gobo?: LightDef['gobo']
}
/** Studio light aimed at a target. az 0 is camera side, 90 is camera right, 180 is behind. */
export function softbox(o: SoftboxOpts): LightDef {
  const t = o.target ?? [0, 0, 0],
    a = o.az * D,
    e = o.el * D,
    dir: V3 = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)],
    pos = mad(t, dir, o.dist),
    n: V3 = [-dir[0], -dir[1], -dir[2]]
  let u = cross3([0, 1, 0], dir)
  if (Math.hypot(...u) < 1e-3) u = [1, 0, 0]
  u = norm3(u)
  let v = cross3(dir, u)
  const r = (o.roll ?? 0) * D,
    c = Math.cos(r),
    s = Math.sin(r)
  const uu: V3 = [u[0] * c + v[0] * s, u[1] * c + v[1] * s, u[2] * c + v[2] * s]
  v = [v[0] * c - u[0] * s, v[1] * c - u[1] * s, v[2] * c - u[2] * s]
  return {
    name: o.name,
    shape: o.disc ? 'disc' : 'rect',
    pos,
    u: uu,
    v,
    n,
    w: o.w,
    h: o.h,
    color: o.color ?? [1, 1, 1],
    power: o.power,
    edge: o.edge ?? 0.35,
    gradient: o.gradient ?? 0,
    spread: o.spread ?? 0,
    visible: o.visible ?? false,
    reflect: true,
    gobo: o.gobo,
  }
}
/** Equirect dome built from a vertical gradient. Stops are [elevation degrees, colour]. */
export function gradientEnv(stops: [number, V3][], gain = 1, w = 64, h = 64): EnvData {
  const data = new Float32Array(w * h * 3),
    st = [...stops].sort((a, b) => a[0] - b[0])
  for (let y = 0; y < h; y++) {
    const el = 90 - ((y + 0.5) / h) * 180
    let i = 0
    while (i < st.length - 2 && el > st[i + 1][0]) i++
    const [a, b] = [st[i], st[Math.min(i + 1, st.length - 1)]]
    let t = b[0] === a[0] ? 0 : Math.min(1, Math.max(0, (el - a[0]) / (b[0] - a[0])))
    t = t * t * (3 - 2 * t)
    for (let x = 0; x < w; x++)
      for (let c = 0; c < 3; c++) data[(y * w + x) * 3 + c] = a[1][c] + (b[1][c] - a[1][c]) * t
  }
  return { w, h, data, gain, rotation: 0, visible: false }
}
/** Black cards: a dark sector in front of the subject and one either side behind it, as photographers flag a white room to give metal its contrast. */
export function blackCards(e: EnvData, k: number): EnvData {
  if (k <= 0) return e
  const s = (a: number, b: number, x: number) => {
      const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
      return t * t * (3 - 2 * t)
    },
    data = new Float32Array(e.data)
  for (let y = 0; y < e.h; y++) {
    const el = 90 - ((y + 0.5) / e.h) * 180,
      v = s(-40, -14, el) * (1 - s(34, 56, el))
    if (v > 0)
      for (let x = 0; x < e.w; x++) {
        const az = Math.abs(((x + 0.5) / e.w) * 360 - 180),
          q = 1 - 0.97 * k * v * Math.max(1 - s(52, 68, az), s(108, 120, az) * (1 - s(142, 154, az)))
        for (let c = 0; c < 3; c++) data[(y * e.w + x) * 3 + c] *= q
      }
  }
  return { ...e, data }
}
export interface OrbitCam {
  target: V3
  az: number
  el: number
  roll?: number
  dist: number
  /** full-frame equivalent focal length in mm */ focal: number
  fstop?: number
  focus?: number | V3
  shift?: [number, number]
  blades?: number
  anamorph?: number
  catEye?: number
  pan?: number
  tilt?: number
  sensor?: number
}
export function orbitCamera(o: OrbitCam, aspect: number): CameraState {
  const a = o.az * D,
    e = o.el * D,
    dir: V3 = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)],
    pos = mad(o.target, dir, o.dist)
  let z: V3 = [-dir[0], -dir[1], -dir[2]],
    x = norm3(cross3(z, Math.abs(dir[1]) > 0.9995 ? [-Math.sin(a), 0, -Math.cos(a)] : [0, 1, 0])),
    y = cross3(x, z)
  const rot = (p: V3, q: V3, r: number): [V3, V3] => {
    const c = Math.cos(r),
      s = Math.sin(r)
    return [
      [p[0] * c + q[0] * s, p[1] * c + q[1] * s, p[2] * c + q[2] * s],
      [q[0] * c - p[0] * s, q[1] * c - p[1] * s, q[2] * c - p[2] * s],
    ]
  }
  if (o.pan) [z, x] = rot(z, x, o.pan * D)
  if (o.tilt) [z, y] = rot(z, y, o.tilt * D)
  if (o.roll) [x, y] = rot(x, y, o.roll * D)
  // 36 mm wide sensor for landscape, 36 mm tall for portrait, so framing stays comparable across formats
  const long = 36 / o.focal,
    fovY = 2 * Math.atan((aspect >= 1 ? long / aspect : long) / 2)
  const focus =
    typeof o.focus === 'number' ? o.focus : o.focus ? sub3(o.focus, pos).reduce((s, v, i) => s + v * z[i], 0) : o.dist
  // true thin lens: aperture radius in cm from focal length and f-number, scaled for product-size subjects
  const aperture = o.fstop ? o.focal / 10 / (2 * o.fstop) : 0
  return {
    pos,
    x,
    y,
    z,
    fovY,
    aperture,
    focus: Math.max(focus, 0.5),
    shift: o.shift ?? [0, 0],
    blades: o.blades ?? 9,
    bladeRot: 0.3,
    anamorph: o.anamorph ?? 1,
    catEye: o.catEye ?? 0.35,
  }
}
/** Infinity cove: floor, quarter-round, back wall. Faces +Z. */
export function cyclorama(w = 600, depth = 300, back = 90, r = 60, hgt = 300): MeshData {
  const prof: [number, number, number, number][] = [[depth, 0, 0, 1]]
  const n = 40
  for (let i = 0; i <= n; i++) {
    const a = ((i / n) * Math.PI) / 2
    prof.push([-back + r - r * Math.sin(a), r - r * Math.cos(a), Math.sin(a), Math.cos(a)])
  }
  prof.push([-back, hgt, 1, 0])
  const pos: number[] = [],
    nrm: number[] = [],
    idx: number[] = []
  for (const [z, y, nz, ny] of prof)
    for (const x of [-w / 2, w / 2]) {
      pos.push(x, y, z)
      nrm.push(0, ny, nz)
    }
  for (let i = 0; i + 1 < prof.length; i++) {
    const a = i * 2
    idx.push(a, a + 1, a + 3, a, a + 3, a + 2)
  }
  return {
    pos: new Float32Array(pos),
    nrm: new Float32Array(nrm),
    idx: new Uint32Array(idx),
    mat: new Uint16Array(idx.length / 3),
    slots: ['floor'],
  }
}
export function plane(w: number, d: number): MeshData {
  const a = w / 2,
    b = d / 2
  return {
    pos: new Float32Array([-a, 0, b, a, 0, b, a, 0, -b, -a, 0, -b]),
    nrm: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]),
    uv: new Float32Array([0, 1, 1, 1, 1, 0, 0, 0]),
    idx: new Uint32Array([0, 1, 2, 0, 2, 3]),
    mat: new Uint16Array(2),
    slots: ['floor'],
  }
}
