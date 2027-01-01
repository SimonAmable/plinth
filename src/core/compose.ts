import type { Doc, DeviceItem, Overlay, ScreenItem } from './doc'
import type {
  Backdrop,
  CameraState,
  EnvData,
  Grade,
  Instance,
  LightDef,
  Material,
  RenderScene,
  V3,
} from '../engine/types'
import { ALL, CAM, DRAWN, REFL, srgb } from '../engine/types'
import { deviceById, deviceMeshes, defaultParams, screensOf, slotMaterials } from '../engine/devices/library'
import { mul, RX, RY, RZ, S, T, type M4 } from '../engine/geom/cad'
import { gradientEnv, blackCards, orbitCamera, softbox } from '../engine/studio'
import { meshBounds, type MeshData } from '../engine/geom/mesh'
import { solid } from '../engine/shapes'
import { buildSet } from '../engine/sets'
import { text3d } from '../engine/text3d'
import { library } from './media'
import { slotKey } from './screens'
import { rippleOf } from './screenfx'

export interface Frame {
  scene: RenderScene
  cam: CameraState
  bg: Backdrop
  grade: Grade
  exposure: number
  world: Map<string, M4>
  radius: number
  top: number
  center: V3
  ids: string[]
  feet: { id: string; box: [V3, V3] }[]
  /** node-to-world matrix and rectangle of every display, by "device/screen" */ panels: Map<string, Panel>
}
export interface Panel {
  M: M4
  rect: { w: number; h: number; cx: number; cy: number }
  lift: number
}
/** World position of a point on a display, 0 to 1 from its top left. */
export const onPanel = (p: Panel, u: number, v: number): V3 =>
  apply(p.M, [p.rect.cx + (u - 0.5) * p.rect.w, p.rect.cy + (0.5 - v) * p.rect.h, p.lift])
export interface Model {
  mesh: MeshData
  mats: Record<string, Material>
  size: V3
  screen?: { w: number; h: number; cx: number; cy: number }
}
export const models = new Map<string, Model>()
export const envs = new Map<string, EnvData>()
const D = Math.PI / 180
export const sizeOf = (v: DeviceItem): V3 => {
  if (v.model) return models.get(v.model)?.size ?? [10, 10, 10]
  const d = deviceById(v.def),
    p = v.params,
    s =
      d.group === 'Generic'
        ? ([(p.width ?? d.params[0].def) / 10, (p.height ?? d.params[1].def) / 10, 0.8] as V3)
        : d.size
  return v.landscape && d.rotatable ? [s[1], s[0], s[2]] : s
}
/** Devices whose origin is on the table rather than at their centre. */
export const standing = (v: DeviceItem) => !v.model && ['macbook-pro-14', 'studio-display'].includes(v.def)
export const restY = (v: DeviceItem) => (standing(v) ? 0 : (sizeOf(v)[1] * v.scale) / 2)
/** Subject radius drives rig and set scale. Taken from the un-animated document so nothing breathes during a move. */
export function subject(d: Doc): { r: number; c: V3 } {
  const a: V3 = [1e9, 1e9, 1e9],
    b: V3 = [-1e9, -1e9, -1e9]
  for (const v of d.devices) {
    if (v.hidden) continue
    const s = sizeOf(v),
      h = (Math.max(...s) * v.scale) / 2,
      g = d.groups?.find(q => q.id === v.group),
      cy = v.y + (standing(v) ? (s[1] * v.scale) / 2 : 0) + (g?.y ?? 0)
    ;[v.x + (g?.x ?? 0), cy, v.z + (g?.z ?? 0)].forEach((q, i) => {
      a[i] = Math.min(a[i], q - h * (i === 1 ? 1 : 0.8))
      b[i] = Math.max(b[i], q + h * (i === 1 ? 1 : 0.8))
    })
  }
  if (a[0] > b[0]) {
    const o = d.overlays.find(q => q.kind === 'text3d' && !q.hidden)
    return o ? { r: Math.max(2.4, o.size * o.scale * 0.8), c: [o.x, o.y, o.z] } : { r: 9, c: [0, 7, 0] }
  }
  return {
    r: Math.min(90, Math.max(2.4, Math.max(b[0] - a[0], b[1] - a[1]) * 0.56)),
    c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
  }
}

const bounds = new WeakMap<MeshData, ArrayLike<number>>()
const boundsOf = (m: MeshData) => {
  let b = bounds.get(m)
  if (!b) bounds.set(m, (b = meshBounds(m) as ArrayLike<number>))
  return b
}
const sup = new WeakMap<MeshData, Float32Array>()
function support(m: MeshData) {
  let s = sup.get(m)
  if (s) return s
  const n = 400,
    best = new Float32Array(n).fill(-1e9),
    at = new Int32Array(n),
    dir = Array.from({ length: n }, (_, i) => {
      const y = 1 - ((i + 0.5) / n) * 2,
        r = Math.sqrt(1 - y * y),
        a = i * 2.399963
      return [Math.cos(a) * r, y, Math.sin(a) * r]
    })
  for (let v = 0; v < m.pos.length; v += 9)
    for (let i = 0; i < n; i++) {
      const d = m.pos[v] * dir[i][0] + m.pos[v + 1] * dir[i][1] + m.pos[v + 2] * dir[i][2]
      if (d > best[i]) {
        best[i] = d
        at[i] = v
      }
    }
  const u = [...new Set(at)]
  s = new Float32Array(u.length * 3)
  u.forEach((v, i) => {
    for (let k = 0; k < 3; k++) s![i * 3 + k] = m.pos[v + k]
  })
  sup.set(m, s)
  return s
}
const lowest = (m: MeshData, M: ArrayLike<number>) => {
  const s = support(m)
  let y = 1e9
  for (let i = 0; i < s.length; i += 3) y = Math.min(y, M[1] * s[i] + M[5] * s[i + 1] + M[9] * s[i + 2] + M[13])
  return y
}
/** Height of the glass above the part's origin, read from the triangles that carry the screen. */
const lifts = new WeakMap<MeshData, number>()
function panelLift(m: MeshData) {
  let z = lifts.get(m)
  if (z === undefined) {
    const s = m.slots.indexOf('screen')
    z = -1e9
    for (let t = 0; t < m.mat.length; t++)
      if (m.mat[t] === s) for (let k = 0; k < 3; k++) z = Math.max(z, m.pos[m.idx[t * 3 + k] * 3 + 2])
    if (z < -1e8) z = 0
    lifts.set(m, z)
  }
  return z
}
const PENTILE = new Set(['Phones', 'Foldables', 'Watches'])
const quads = new Map<string, MeshData>()
const quad = (w: number, h: number) => {
  const k = w.toFixed(3) + 'x' + h.toFixed(3)
  let m = quads.get(k)
  if (!m) {
    const a = w / 2,
      b = h / 2
    quads.set(
      k,
      (m = {
        pos: new Float32Array([-a, -b, 0, a, -b, 0, a, b, 0, -a, b, 0]),
        nrm: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]),
        idx: new Uint32Array([0, 1, 2, 0, 2, 3]),
        mat: new Uint16Array(2),
        slots: ['screen'],
      })
    )
  }
  return m
}
const envCache = new Map<string, EnvData>(),
  matCache = new Map<string, Record<string, Material>>(),
  setCache = new Map<string, ReturnType<typeof buildSet>>()
const memo = <T>(m: Map<string, T>, k: string, f: () => T, cap = 60): T => {
  let v = m.get(k)
  if (!v) {
    if (m.size > cap) m.clear()
    m.set(k, (v = f()))
  }
  return v
}
export function textMaterial(o: Overlay): Material {
  const c = srgb(o.color)
  return o.finish === 'chrome'
    ? { color: c.map(v => v * 0.9 + 0.02) as V3, metal: 1, rough: 0.07 }
    : o.finish === 'clay'
      ? { color: c, rough: 0.65, spec: 0.4 }
      : o.finish === 'gloss'
        ? { color: c, rough: 0.38, spec: 0.5, coat: 1, coatRough: 0.06 }
        : o.finish === 'glass'
          ? {
              kind: 'glass',
              color: [1, 1, 1],
              ior: 1.5,
              rough: 0.05,
              absorb: c.map(v => (1 - v) * 1.2) as V3,
              misc: 0.8,
            }
          : o.finish === 'glow'
            ? { color: [0, 0, 0], rough: 0.5, emission: c.map(v => v * 4) as V3 }
            : { color: c, metal: 1, rough: 0.3 }
}

/** The eight places a label can take round a device, in the device's own space. */
export const SPOTS = ['lt', 'lm', 'lb', 't', 'b', 'rt', 'rm', 'rb'] as const
const boxes = new WeakMap<MeshData, Float32Array>()
function besides(spot: string, m: MeshData, k: number, s: V3, stands: boolean): V3 {
  let b = boxes.get(m)
  if (!b) boxes.set(m, (b = Float32Array.from(meshBounds(m) as ArrayLike<number>)))
  const w = (b[3] - b[0]) * k,
    h = (b[4] - b[1]) * k,
    gap = Math.min(1.6, s[0] * 0.12),
    mid = stands ? s[1] / 2 : 0,
    side = spot[0] === 'l' ? -1 : spot[0] === 'r' ? 1 : 0,
    c: V3 = side
      ? [
          side * (s[0] / 2 + gap + w / 2),
          mid + (spot[1] === 't' ? 1 : spot[1] === 'b' ? -1 : 0) * (s[1] * 0.4 - h / 2),
          0,
        ]
      : [0, mid + (spot === 't' ? 1 : -1) * (s[1] / 2 + gap + h / 2), 0]
  // the mesh may not be centred on its origin
  return [c[0] - ((b[3] + b[0]) / 2) * k, c[1] - ((b[4] + b[1]) / 2) * k, 0]
}
/** Evaluated document -> everything a renderer needs. `base` is the un-animated document. */
export function compose(base: Doc, d: Doc, slots: Map<string, number>, opts: { transparent?: boolean } = {}): Frame {
  const seen = new Map([...d.devices, ...d.overlays].map(q => [q.id, q.hidden])),
    pick = <Q extends { id: string; hidden?: boolean }>(l: Q[]) =>
      l.map(q => (!!seen.get(q.id) === !!q.hidden ? q : { ...q, hidden: seen.get(q.id) })),
    sub = subject({ ...base, devices: pick(base.devices), overlays: pick(base.overlays) }),
    inst: Instance[] = [],
    ids: string[] = [],
    world = new Map<string, M4>(),
    panels = new Map<string, Panel>(),
    aspect = d.w / d.h
  const set = memo(
      setCache,
      JSON.stringify([d.set, d.shadow.kind, d.shadow.ambient, d.shadow.distance, sub.r.toFixed(1)]),
      () => buildSet({ ...d.set, scale: d.set.scale || 1 }, sub.r, d.shadow, d.set.kind === 'none' ? d.set.gloss : 0)
    ),
    top = opts.transparent && d.set.kind !== 'none' ? set.top : set.top
  const gone = new Set<string>()
  for (const g of d.groups ?? []) {
    if (g.hidden) gone.add(g.id)
    world.set(g.id, mul(T(g.x, g.y + top, g.z), RY(g.ry * D), RX(g.rx * D), RZ(g.rz * D), S(g.scale)))
  }
  const rest: M4 = T(0, top, 0),
    parent = (q: { group?: string }) => (q.group && world.get(q.group)) || rest,
    place = (v: DeviceItem) =>
      mul(
        parent(v),
        T(v.x, v.y, v.z),
        RY(v.ry * D),
        RX(v.rx * D),
        RZ(v.rz * D),
        S(v.scale),
        v.landscape && deviceById(v.def).rotatable && !v.model ? RZ(Math.PI / 2) : T(0, 0, 0)
      )
  for (const v of d.devices) {
    if (v.hidden || (v.group && gone.has(v.group))) continue
    const def = deviceById(v.def),
      mod = v.model ? models.get(v.model) : undefined
    if (v.model && !mod) continue
    const p = { ...defaultParams(def), ...v.params },
      ms: Record<string, MeshData> = mod ? { body: mod.mesh } : deviceMeshes(def, p),
      pose: Record<string, M4> = mod ? { body: T(0, 0, 0) } : def.pose(p),
      col = v.custom
        ? { ...def.colors[0], ...v.custom, accent: v.custom.frame }
        : def.colors[v.color % def.colors.length]
    let W = place(v)
    if (v.ground) {
      let y = 1e9
      for (const n in ms) y = Math.min(y, lowest(ms[n], mul(W, pose[n])))
      W = mul(T(0, top - y, 0), W)
    }
    world.set(v.id, W)
    const mats = mod
        ? mod.mats
        : memo(
            matCache,
            JSON.stringify([def.id, col, v.style, v.style === 'real' ? 0 : v.tint, v.style === 'glass' ? v.frost : 0]),
            () => slotMaterials(def, col, { kind: v.style, tint: srgb(v.tint), finish: v.frost })
          ),
      sc = mod
        ? mod.screen
          ? [{ id: 'main', nodes: ['body'], px: [0, 0] as [number, number], rect: { ...mod.screen, r: 0.02 } }]
          : []
        : screensOf(def, p)
    for (const n in ms) {
      const q = sc.find(s => s.nodes.includes(n)),
        it = q && v.screens[q.id],
        M = mul(W, pose[n])
      inst.push({
        mesh: ms[n],
        matrix: new Float32Array(M),
        flags: ALL,
        id: v.id,
        materials: ms[n].slots.map(s => {
          if (s === 'screen' && q) {
            const g = it?.gloss ?? 1
            return {
              ...(mats.screen ?? {}),
              kind: 'screen',
              color: [0.004, 0.004, 0.005],
              rough: 0.4,
              spec: 0.3 * g,
              coat: 0.08 + 0.92 * g,
              coatRough: 0.018 + (1 - g) * (1 - g) * 0.42,
              smudge: v.smudge,
              color2: [mod ? 0 : q.px[0], it?.pixels ?? 0.85, PENTILE.has(def.group) ? 1 : 0],
              screen: {
                ...q.rect,
                slot: slots.get(slotKey(v.id, q.id)) ?? 0,
                brightness: it?.brightness ?? 1,
                glow: it?.glow ?? 0.8,
              },
            } as Material
          }
          const m = mats[s] ?? mats.frame ?? { color: [0.5, 0.5, 0.5] as V3 }
          return v.smudge && m.coat && s === 'back' ? { ...m, smudge: v.smudge } : m
        }),
      })
      ids.push(v.id)
      if (q && !panels.has(slotKey(v.id, q.id)))
        panels.set(slotKey(v.id, q.id), {
          M,
          rect: q.rect,
          lift: panelLift(ms[n]),
        })
      if (q && it?.halo && it.halo > 0.001) {
        const R = q.rect,
          size = Math.max(0.1, it.haloSize ?? 1.2),
          reach = Math.ceil(size * 5),
          m: Material = {
            kind: 'halo',
            color: [0, 0, 0],
            tag: slotKey(v.id, q.id),
            halo: {
              slot: slots.get(slotKey(v.id, q.id)) ?? 0,
              hw: R.w / 2,
              hh: R.h / 2,
              r: R.r,
              size,
              power: it.halo,
              hue: (it.haloHue ?? 24) * D,
              color: srgb(it.haloColor ?? '#b06bff'),
              mix: it.haloMix ?? 0,
              reach,
              b: Math.min(1.6, it.brightness),
              wave: rippleOf(it, R.w, R.h, !!v.landscape),
              color2: srgb(it.haloColor2 ?? it.haloColor ?? '#b06bff'),
              rainbow: it.haloRainbow ?? 0,
              body: it.haloBody ?? 0,
            },
          }
        inst.push({
          mesh: quad(Math.ceil(R.w) + reach * 2, Math.ceil(R.h) + reach * 2),
          // light stands in front of the display; one that paints stands behind the device and frames it
          matrix: new Float32Array(
            mul(
              M,
              T(
                R.cx,
                R.cy,
                panelLift(ms[n]) + 0.03 - (it.haloBody ?? 0) * (n === 'body' ? Math.min(2, def.size[2]) + 0.1 : 0.6)
              )
            )
          ),
          flags: CAM | REFL,
          id: slotKey(v.id, q.id) + '~halo',
          materials: [m],
        })
      }
      if (q && it?.layers.length)
        for (const l of it.layers) {
          const md = library.get(l.media)?.meta
          if (!md) continue
          const w = q.rect.w * l.w,
            h = (w * md.h) / Math.max(1, md.w)
          inst.push({
            mesh: quad(w, h),
            matrix: new Float32Array(
              mul(
                M,
                T(
                  q.rect.cx + (l.x - 0.5) * q.rect.w,
                  q.rect.cy + (0.5 - l.y) * q.rect.h,
                  0.06 + (def.size[2] / 2) * (n === 'body' ? 1 : 0) + v.explode * l.z
                )
              )
            ),
            flags: ALL,
            id: v.id,
            materials: [
              {
                kind: 'screen',
                color: [0.004, 0.004, 0.004],
                rough: 0.5,
                coat: 0.6,
                coatRough: 0.1,
                screen: {
                  slot: slots.get(slotKey(v.id, q.id) + '#' + l.id) ?? 0,
                  w,
                  h,
                  r: 0.01,
                  cx: 0,
                  cy: 0,
                  brightness: 1,
                  glow: 0.4,
                  cutout: true,
                },
              },
            ],
          })
          ids.push(v.id)
        }
    }
  }
  /** labels that turn to the lens, finished once the lens is known */
  const boards: { i: Instance; o: Overlay; at: V3 }[] = []
  for (const o of d.overlays) {
    if (o.kind !== 'text3d' || o.hidden || (o.group && gone.has(o.group))) continue
    const mesh = o.shape
        ? solid(o.shape, o.w ?? 1, o.h ?? 1, o.d ?? 1, o.round)
        : text3d(
            o.text,
            o.font,
            o.weight,
            o.italic,
            o.depth / Math.max(0.2, o.size),
            o.tracking,
            o.media ? library.get(o.media)?.bitmap : undefined,
            o.media
          ),
      dev = o.attach ? d.devices.find(q => q.id === o.attach) : undefined,
      still = o.face === 'fixed' && dev ? base.devices.find(q => q.id === o.attach) : undefined,
      at = still ? place(still) : o.attach && world.get(o.attach),
      k = o.size * o.scale
    let p: V3 = [o.x, o.y, o.z],
      up = at ? at : parent(o)
    if (dev && at && o.spot) {
      const land = dev.landscape && !dev.model && deviceById(dev.def).rotatable,
        q = besides(o.spot, mesh, k, sizeOf(dev), standing(dev))
      if (land) up = mul(at, RZ(-Math.PI / 2))
      p = [p[0] + q[0], p[1] + q[1], p[2] + q[2]]
    }
    const M = mul(up, T(...p), RY(o.ry * D), RX(o.rx * D), RZ(o.rot * D), S(k)),
      it: Instance = { mesh, matrix: new Float32Array(M), flags: ALL, id: o.id, materials: [textMaterial(o)] }
    inst.push(it)
    if (o.face === 'billboard') boards.push({ i: it, o, at: [M[12], M[13], M[14]] })
    ids.push(o.id)
    world.set(o.id, M)
  }
  const cast = inst.length
  const hm = d.cam.on ? world.get(d.cam.on) : undefined,
    waz = hm ? ((d.cam.az + Math.atan2(hm[8], hm[10]) / D + 540) % 360) - 180 : d.cam.az,
    over = Math.max(0, Math.abs(waz) - 28),
    spin = ((-Math.sign(waz) * over * over) / (over + 14)) * D
  inst.push(
    ...(spin
      ? set.instances.map(i => (i.spin ? { ...i, matrix: new Float32Array(mul(RY(-spin), [...i.matrix] as M4)) } : i))
      : set.instances)
  )
  // lights: multiples of the subject radius, turned together by the rig
  const c: V3 = [sub.c[0], sub.c[1] + top, sub.c[2]],
    r = sub.r,
    lights: LightDef[] = d.rig.lights
      .filter(l => l.on)
      .map(l =>
        softbox({
          name: l.name,
          az: l.az + d.rig.rotate + (l.env ? (d.rig.envTurn ?? 0) : 0),
          el: l.el,
          dist: l.dist * r,
          target: c,
          w: l.w * r,
          h: l.h * r,
          power: l.power * d.rig.intensity,
          color: srgb(l.color),
          roll: l.roll,
          edge: l.edge,
          gradient: l.gradient,
          spread: l.spread,
          disc: l.disc,
          visible: l.visible,
          gobo: l.gobo
            ? { kind: l.gobo, distance: l.goboDist * r, scale: l.goboScale * r, rotation: l.goboRot * D, seed: l.seed }
            : undefined,
        })
      )
  const em = d.rig.envMedia ? envs.get(d.rig.envMedia) : undefined,
    env: EnvData = em
      ? { ...em }
      : {
          ...memo(envCache, d.rig.sky + d.rig.ground + (d.rig.cards ?? 0).toFixed(2), () => {
            const a = srgb(d.rig.sky),
              b = srgb(d.rig.ground),
              m = a.map((v, i) => v * 0.45 + b[i] * 0.55) as V3
            return blackCards(
              gradientEnv(
                [
                  [-90, b],
                  [-8, m],
                  [35, a.map(v => v * 0.85) as V3],
                  [90, a],
                ],
                1
              ),
              d.rig.cards ?? 0
            )
          }),
        }
  env.gain = (em ? (d.rig.envLevel ?? d.rig.ambient * 1.4) : d.rig.ambient) * d.rig.intensity
  env.rotation = (d.rig.rotate + (em ? (d.rig.envTurn ?? 0) : 0)) * D
  // the place itself is painted into the backdrop (core/frame.ts), so both renderers show the same one
  env.visible = false
  const k = d.cam,
    panel = (id: string) => {
      for (const [n, p] of panels) if (n.startsWith(id + '/')) return p
      return undefined
    },
    held = k.on ? panel(k.on) : undefined,
    on = k.focusOn !== 'auto' ? world.get(k.focusOn) : undefined,
    fp = k.fu !== undefined && k.fu >= 0 ? panel(k.focusOn !== 'auto' ? k.focusOn : (k.on ?? '')) : undefined
  const tgt: V3 = held ? onPanel(held, k.tu ?? 0.5, k.tv ?? 0.5) : [k.tx, k.ty + top, k.tz],
    spot: V3 = fp
      ? onPanel(fp, k.fu!, k.fv ?? 0.5)
      : on
        ? [on[12], on[13] + (standing(d.devices.find(v => v.id === k.focusOn)!) ? 10 : 0), on[14]]
        : tgt,
    o0: V3 = [0, 0, 0]
  const lens = {
      roll: k.roll,
      dist: k.dist,
      focal: k.focal * (1 + (k.breathe ?? 0) * 0.004 * k.focus),
      fstop: k.dof ? k.fstop : 0,
      shift: [k.sx, k.sy] as [number, number],
      blades: k.blades,
      anamorph: k.anamorph,
      catEye: k.catEye,
    },
    cam = orbitCamera({ target: held ? o0 : tgt, az: k.az, el: k.el, ...lens, focus: held ? o0 : spot }, aspect)
  if (held) {
    const M = held.M,
      col = (i: number): V3 => {
        const l = Math.hypot(M[i], M[i + 1], M[i + 2]) || 1
        return [M[i] / l, M[i + 1] / l, M[i + 2] / l]
      },
      X = col(0),
      Y = col(4),
      Z = col(8),
      R = (p: V3): V3 => [0, 1, 2].map(i => X[i] * p[0] + Y[i] * p[1] + Z[i] * p[2]) as V3
    cam.pos = R([cam.pos[0] + k.tx, cam.pos[1] + k.ty, cam.pos[2] + k.tz]).map((q, i) => q + tgt[i]) as V3
    cam.x = R(cam.x)
    cam.y = R(cam.y)
    cam.z = R(cam.z)
    if (cam.pos[1] < 0.4) cam.pos[1] = 0.4
    const q = spot.map((s, i) => s - cam.pos[i])
    cam.focus = Math.abs(q[0] * cam.z[0] + q[1] * cam.z[1] + q[2] * cam.z[2])
  }
  cam.focus = Math.max(0.6, cam.focus - k.focus)
  cam.distort = Math.min(0.8, Math.max(-0.3, k.distort ?? 0))
  cam.edges = Math.min(1, Math.max(0, k.edges ?? 0))
  const drawn = d.grade.wire ?? 0
  if (drawn > 0.001) {
    const own = inst.slice(0, cast).filter(i => i.materials[0].kind !== 'halo'),
      up = d.devices.find(v => !v.hidden && world.has(v.id)),
      M = up && world.get(up.id)!,
      o = up && up.landscape && !standing(up) ? 0 : 4,
      l = M ? Math.hypot(M[o], M[o + 1], M[o + 2]) || 1 : 1,
      axis: V3 = M ? [M[o] / l, M[o + 1] / l, M[o + 2] / l] : [0, 1, 0]
    let lo = 1e9,
      hi = -1e9
    for (const i of own) {
      i.flags |= DRAWN
      const b = boundsOf(i.mesh)
      for (let c = 0; c < 8; c++) {
        const p = apply(i.matrix, [b[c & 1 ? 3 : 0], b[c & 2 ? 4 : 1], b[c & 4 ? 5 : 2]]),
          q = p[0] * axis[0] + p[1] * axis[1] + p[2] * axis[2]
        lo = Math.min(lo, q)
        hi = Math.max(hi, q)
      }
    }
    const soft = Math.max(0.04, (hi - lo) * 0.014),
      part = drawn < 0.999,
      line = srgb(d.grade.wireLine ?? '#5c5c5d'),
      fill = srgb(d.grade.wireFill ?? '#8b8b8c'),
      // the front takes the paler of the two colours, at full strength
      pale = Math.max(...line) > Math.max(...fill) ? line : fill,
      k = part ? (d.grade.wireGlow ?? 0.6) / Math.max(...pale, 1e-3) : 0
    cam.wire = {
      axis,
      front: part ? lo - soft * 3 + (1 - drawn) * (hi - lo + soft * 6) : -1e8,
      line,
      fill,
      lit: pale.map(v => v * k) as V3,
      soft,
    }
  }
  for (const { i, o, at } of boards) {
    // the text's own right side has to stay on the right, so its z axis runs from the subject towards the lens
    const M = mul([...cam.x, 0, ...cam.y, 0, ...cam.z.map(v => -v), 0, ...at, 1], RZ(o.rot * D), S(o.size * o.scale))
    i.matrix = new Float32Array(M)
    world.set(o.id, M)
  }
  const b = d.bg,
    place_ = (b.kind === 'env' || d.rig.envVisible) && d.set.kind === 'none',
    bg: Backdrop = {
      kind: place_ ? (em ? 'env' : 'color') : b.kind === 'env' ? 'color' : b.kind,
      colors: [b.c0, b.c1, b.c2, b.c3].map(srgb),
      angle: b.angle,
      spread: b.spread,
      blur: b.blur,
      fit: b.fit,
      zoom: b.zoom,
      sat: b.sat,
      dim: b.dim,
      ox: b.ox,
      oy: b.oy,
      shadow: d.shadow.kind === 'none' ? 0 : d.shadow.strength,
      shadowTint: srgb(d.shadow.tint),
      transparent: opts.transparent || (b.kind === 'none' && !place_),
      fade:
        b.fade > 0
          ? (() => {
              let color: V3 | undefined
              if (d.set.kind !== 'none') {
                const sc = srgb(d.set.color),
                  lum = sc[0] * 0.2126 + sc[1] * 0.7152 + sc[2] * 0.0722,
                  k = lum < 0.16 ? 0.06 : lum < 0.4 ? 0.35 : 0.88
                color = [sc[0] * k, sc[1] * k, sc[2] * k]
              }
              return {
                x: 0.5,
                y: 0.5,
                rx: 0.92 - b.fade * 0.42,
                ry: 0.92 - b.fade * 0.42,
                soft: 0.75,
                color,
              }
            })()
          : null,
    }
  if (bg.kind === 'radial') bg.center = [0.5, 0.5]
  if (b.kind === 'none' && !opts.transparent) bg.colors = [[1, 1, 1]]
  return {
    scene: { instances: inst, lights, env },
    cam,
    bg,
    grade: d.grade,
    exposure: d.exposure,
    world,
    radius: r,
    top,
    center: c,
    ids,
    panels,
    feet: d.devices
      .filter(v => world.has(v.id))
      .map(v => {
        const s = sizeOf({ ...v, landscape: false }),
          st = standing(v)
        return {
          id: v.id,
          box: [
            [-s[0] / 2, st ? 0 : -s[1] / 2, -s[2] / 2],
            [s[0] / 2, st ? s[1] : s[1] / 2, s[2] / 2],
          ] as [V3, V3],
        }
      }),
  }
}
/** World point -> 0..1 screen coordinates (y down), plus depth. */
export function project(cam: CameraState, aspect: number, p: V3): [number, number, number] {
  const [x, y, z] = pinhole(cam, aspect, p),
    k = cam.distort ?? 0
  if (!k || z <= 0) return [x, y, z]
  const u = (x * 2 - 1) * aspect,
    v = y * 2 - 1,
    R = Math.hypot(u, v) / Math.hypot(aspect, 1)
  let r = R
  for (let i = 0; i < 6; i++) r -= (r * (1 + k * r * r) - R) / Math.max(0.1, 1 + 3 * k * r * r)
  const s = R > 1e-6 ? r / R : 1
  return [((u * s) / aspect + 1) / 2, (v * s + 1) / 2, z]
}
/** Direction through a point of the picture (0..1 from the top left), not normalised: one unit along the view axis. */
export function rayOf(cam: CameraState, aspect: number, x: number, y: number): V3 {
  const t = Math.tan(cam.fovY / 2),
    u = x * 2 - 1,
    v = y * 2 - 1,
    b = 1 + ((cam.distort ?? 0) * (u * u * aspect * aspect + v * v)) / (aspect * aspect + 1),
    a = (u * b + cam.shift[0]) * t * aspect,
    c = (cam.shift[1] - v * b) * t
  return [0, 1, 2].map(i => cam.z[i] + cam.x[i] * a + cam.y[i] * c) as V3
}
function pinhole(cam: CameraState, aspect: number, p: V3): [number, number, number] {
  const q = [p[0] - cam.pos[0], p[1] - cam.pos[1], p[2] - cam.pos[2]],
    dot = (a: V3) => a[0] * q[0] + a[1] * q[1] + a[2] * q[2],
    z = dot(cam.z),
    t = Math.tan(cam.fovY / 2)
  return [(dot(cam.x) / (z * t * aspect) - cam.shift[0] + 1) / 2, (1 - (dot(cam.y) / (z * t) - cam.shift[1])) / 2, z]
}
export const apply = (M: ArrayLike<number>, p: V3): V3 =>
  [0, 1, 2].map(k => M[k] * p[0] + M[k + 4] * p[1] + M[k + 8] * p[2] + M[k + 12]) as V3
