import type { Backdrop, CameraState, Grade, RenderScene, Material, V3 } from './engine/types'
import { ALL, CATCH, CAM, REFL, defaultGrade, srgb } from './engine/types'
import { buildPhone, type PhoneSpec } from './engine/devices/phone'
import { deviceMaterials, type Colorway } from './engine/devices/materials'
import { cyclorama, gradientEnv, orbitCamera, softbox, plane } from './engine/studio'
import { mul, RX, RY, RZ, T } from './engine/geom/cad'
import type { PathTracer } from './engine/pt/tracer'
import type { MeshData } from './engine/geom/mesh'
export interface Lab {
  scene: RenderScene
  cam: CameraState
  bg: Backdrop
  grade: Grade
  exposure?: number
}
const D = Math.PI / 180
export const pro18: PhoneSpec = {
  kind: 'phone',
  w: 71.9,
  h: 150,
  t: 8.75,
  r: 14.2,
  edge: { front: 1.5, back: 2.6, frontZ: 1.3, backZ: 2.1, sq: 2.25 },
  lip: 1.05,
  screen: { px: [1206, 2622], bezel: 1.42, hole: { x: 0, y: 6.2, w: 17.0, h: 5.4 } },
  back: { type: 'inlay', inlay: { top: 47.5, bottom: 4.2, side: 4.2, r: 10.6 } },
  island: { x: 2.6, y: 2.6, w: 66.7, h: 40.6, r: 12.4, z: 2.0, cove: 1.5, round: 1.35, slot: 'frame' },
  lenses: [
    { x: 12.3, y: 12.6, r: 8.3, h: 2.15 },
    { x: 12.3, y: 32.6, r: 8.3, h: 2.15 },
    { x: 30.2, y: 22.6, r: 8.3, h: 2.15 },
  ],
  flash: [{ x: 58.4, y: 11.6, r: 3.1 }],
  mic: [{ x: 58.4, y: 21.4, r: 0.55 }],
  lidar: [{ x: 58.4, y: 31.6, r: 3.6 }],
  buttons: [
    { side: 'l', y: 40.5, len: 7.2 },
    { side: 'l', y: 24.5, len: 13.6 },
    { side: 'l', y: 8, len: 13.6 },
    { side: 'r', y: 19, len: 20.5 },
    { side: 'r', y: -20.5, len: 17.5, w: 3.4, out: -0.05, slot: 'accent' },
  ],
  bands: [
    { side: 'l', at: 52 },
    { side: 'r', at: 52 },
    { side: 'b', at: -24 },
    { side: 'l', at: -57 },
    { side: 'r', at: -57 },
  ],
}
export function screenMat(s: PhoneSpec, m: Material, slot: number, bright = 1, glow = 1): Material {
  const w = (s.w - 2 * s.lip - 2 * s.screen.bezel) / 10,
    h = (w * s.screen.px[1]) / s.screen.px[0],
    r = s.screen.r ?? (s.r - s.lip - s.screen.bezel) * 0.98
  return {
    ...m,
    screen: {
      slot,
      w,
      h,
      r: r / 10,
      cx: 0,
      cy: 0,
      brightness: bright,
      glow,
      hole: s.screen.hole
        ? {
            x: s.screen.hole.x / 10,
            y: h / 2 - s.screen.hole.y / 10,
            hw: s.screen.hole.w / 20,
            hh: s.screen.hole.h / 20,
          }
        : undefined,
    },
  }
}
const cache = new Map<PhoneSpec, MeshData>()
export function phone(spec: PhoneSpec, cw: Colorway, m: number[], slot = 0, bright = 1, glow = 1) {
  let mesh = cache.get(spec)
  if (!mesh) cache.set(spec, (mesh = buildPhone(spec)))
  const mats = deviceMaterials(cw)
  mats.screen = screenMat(spec, mats.screen, slot, bright, glow)
  return {
    mesh,
    matrix: new Float32Array(m),
    materials: mesh.slots.map(s => mats[s] ?? (console.warn('slot', s), mats.frame)),
    flags: ALL,
  }
}
export function demoScreen(kind = 0): OffscreenCanvas {
  const c = new OffscreenCanvas(1206, 2622),
    g = c.getContext('2d')!
  const f = (s: number, w = 500) => `${w} ${s}px "Segoe UI Variable Display","Segoe UI",sans-serif`
  if (kind === 0) {
    // a calm transit app
    g.fillStyle = '#f3efe6'
    g.fillRect(0, 0, 1206, 2622)
    const gr = g.createLinearGradient(0, 0, 0, 1500)
    gr.addColorStop(0, '#e2532f')
    gr.addColorStop(0.75, '#f0a14e')
    gr.addColorStop(1, '#f6d9a6')
    g.fillStyle = gr
    g.fillRect(0, 0, 1206, 1460)
    g.fillStyle = '#f9e6bd'
    g.beginPath()
    g.arc(820, 900, 210, 0, 7)
    g.fill()
    for (let k = 0; k < 4; k++) {
      g.fillStyle = ['#c0492f', '#8d3a35', '#5c2e38', '#33222f'][k]
      g.beginPath()
      g.moveTo(0, 1120 + k * 90)
      for (let x = 0; x <= 1206; x += 6)
        g.lineTo(x, 1120 + k * 90 + Math.sin(x / (170 - k * 22) + k * 2.1) * 46 + Math.sin(x / 61 + k) * 12)
      g.lineTo(1206, 1480)
      g.lineTo(0, 1480)
      g.fill()
    }
    g.fillStyle = '#fff'
    g.font = f(56, 600)
    g.fillText('9:41', 130, 118)
    g.font = f(148, 600)
    g.fillText('Night train', 84, 420)
    g.font = f(56, 400)
    g.fillText('Lisbon to Porto, 23:10', 90, 520)
    g.fillStyle = '#1f1a1c'
    g.font = f(66, 600)
    g.fillText('Your cabin', 84, 1640)
    const rows = [
      ['Coach 4, berth 12', 'Lower, window side'],
      ['Breakfast', 'Served from 06:30'],
      ['Arrival', 'Campanha, 07:05'],
    ]
    rows.forEach((r, i) => {
      const y = 1710 + i * 208
      g.fillStyle = '#fffdf8'
      g.beginPath()
      g.roundRect(70, y, 1066, 184, 44)
      g.fill()
      g.fillStyle = ['#e2532f', '#e8a13a', '#33222f'][i]
      g.beginPath()
      g.arc(170, y + 92, 46, 0, 7)
      g.fill()
      g.fillStyle = '#1f1a1c'
      g.font = f(48, 600)
      g.fillText(r[0], 256, y + 84)
      g.fillStyle = '#7b716d'
      g.font = f(40, 400)
      g.fillText(r[1], 256, y + 140)
    })
    g.fillStyle = '#1f1a1c'
    g.beginPath()
    g.roundRect(70, 2350, 1066, 150, 75)
    g.fill()
    g.fillStyle = '#fff'
    g.font = f(50, 600)
    g.textAlign = 'center'
    g.fillText('Show ticket', 603, 2442)
  } else {
    const gr = g.createLinearGradient(0, 0, 1206, 2622)
    gr.addColorStop(0, '#0b1020')
    gr.addColorStop(1, '#05060a')
    g.fillStyle = gr
    g.fillRect(0, 0, 1206, 2622)
    g.globalCompositeOperation = 'lighter'
    for (let i = 0; i < 9; i++) {
      const q = g.createRadialGradient(600, 1500 - i * 40, 50, 600, 1300, 900 - i * 60)
      q.addColorStop(0, 'rgba(70,110,255,0.10)')
      q.addColorStop(1, 'rgba(0,0,0,0)')
      g.fillStyle = q
      g.fillRect(0, 0, 1206, 2622)
    }
    g.globalCompositeOperation = 'source-over'
    g.fillStyle = '#fff'
    g.textAlign = 'center'
    g.font = f(330, 300)
    g.fillText('9:41', 603, 640)
    g.font = f(58, 500)
    g.fillText('Tuesday 12 May', 603, 300)
  }
  g.fillStyle = kind ? '#fff' : '#1f1a1c'
  g.beginPath()
  g.roundRect(393, 2575, 420, 14, 7)
  g.fill()
  return c
}
const silver: Colorway = { name: 'Silver', frame: '#c9c8c5', back: '#dcdbd7', metal: 'blast' },
  black: Colorway = { name: 'Black', frame: '#3a3a3d', back: '#1b1b1d', metal: 'blast' },
  burg: Colorway = { name: 'Burgundy', frame: '#5e2a35', back: '#4a1e29', metal: 'blast' }
export { silver, black, burg }
export const labScenes: Record<string, (aspect: number, pt: PathTracer) => Promise<Lab>> = {
  // reference tns4: hard raking strip behind the top edge, camera low from the bottom of the phone
  async plateau(aspect, pt) {
    pt.setScreen(0, demoScreen())
    return {
      scene: {
        instances: [phone(pro18, silver, mul(RY(180 * D), RX(90 * D)))],
        lights: [
          softbox({ az: 176, el: 21, dist: 60, w: 16, h: 7, power: 210, target: [0, 0, -5], edge: 0.3 }),
          softbox({ az: 170, el: 78, dist: 45, w: 30, h: 12, power: 1.4, target: [0, 0, -5], edge: 0.6 }),
          softbox({ az: -80, el: 24, dist: 40, w: 8, h: 26, power: 1.3, target: [0, 0, -4], edge: 0.6 }),
        ],
        env: gradientEnv(
          [
            [-90, [0.02, 0.02, 0.025]],
            [0, [0.05, 0.055, 0.065]],
            [90, [0.22, 0.23, 0.26]],
          ],
          0.5
        ),
      },
      cam: orbitCamera({ target: [0, 0.4, -4.6], az: 0, el: 44, dist: 27, focal: 85, fstop: 22 }, aspect),
      bg: { kind: 'linear', angle: 0, colors: [srgb('#0c1116'), srgb('#f4f6f7')], shadow: 0 },
      grade: { ...defaultGrade, tone: 'film', bloom: 0.12 },
    }
  },
  // reference kur4: black on black, one broad soft key high left behind
  async noir(aspect, pt) {
    pt.setScreen(0, demoScreen(1))
    return {
      scene: {
        instances: [phone(pro18, black, mul(RZ(-4 * D), RX(6 * D), RY(150 * D)))],
        lights: [
          softbox({ az: 205, el: 52, dist: 40, w: 34, h: 18, power: 26, target: [0, 6, 0], edge: 0.7 }),
          softbox({ az: -78, el: 6, dist: 40, w: 10, h: 40, power: 9, target: [0, 4, 0], edge: 0.7 }),
          softbox({ az: -34, el: 50, dist: 42, w: 24, h: 24, power: 9, target: [0, 7, 0], edge: 0.95, gradient: 0.7 }),
        ],
        env: gradientEnv(
          [
            [-90, [0, 0, 0]],
            [20, [0.01, 0.01, 0.012]],
            [90, [0.09, 0.09, 0.11]],
          ],
          0.5
        ),
      },
      cam: orbitCamera({ target: [-1.6, 4.9, 0], az: 0, el: 6, dist: 32, focal: 90, fstop: 13, focus: 29 }, aspect),
      bg: { kind: 'radial', center: [0.32, 0.72], spread: 0.6, colors: [srgb('#17171a'), srgb('#020203')], shadow: 0 },
      grade: { ...defaultGrade, tone: 'film', bloom: 0.2 },
    }
  },
  // reference tit2: lying on a sweep, camera at table height, polished rail
  async rail(aspect, pt) {
    pt.setScreen(0, demoScreen())
    const m: Material = { color: srgb('#a9a9ab'), rough: 0.55, spec: 0.4 }
    return {
      scene: {
        instances: [
          phone(pro18, { ...silver, metal: 'polished' }, mul(T(0, 0.44, 0), RY(68 * D), RX(90 * D))),
          { mesh: cyclorama(), matrix: new Float32Array(T(0, 0, 0)), materials: [m], flags: ALL },
        ],
        lights: [
          softbox({ az: 150, el: 40, dist: 46, w: 34, h: 16, power: 12, target: [0, 0, 0], edge: 0.6 }),
          softbox({ az: -40, el: 16, dist: 50, w: 50, h: 5, power: 5, target: [0, 0.5, 0], edge: 0.5 }),
        ],
        env: gradientEnv(
          [
            [-90, [0.02, 0.02, 0.02]],
            [90, [0.12, 0.12, 0.13]],
          ],
          0.5
        ),
      },
      cam: orbitCamera(
        { target: [4.4, 1.0, 0], az: 0, el: 9, dist: 30, focal: 100, fstop: 11, focus: [4, 1, 2.4] },
        aspect
      ),
      bg: { kind: 'none', colors: [[0, 0, 0]], shadow: 0 },
      grade: { ...defaultGrade, tone: 'film', bloom: 0.2 },
    }
  },
  async hero(aspect, pt) {
    pt.setScreen(0, demoScreen())
    const cyc = cyclorama(),
      m: Material = { color: srgb('#d8d4cc'), rough: 0.62, spec: 0.4 }
    return {
      scene: {
        instances: [
          phone(pro18, silver, mul(T(0, 7.55, 0), RY(-24 * D), RX(-7 * D))),
          { mesh: cyc, matrix: new Float32Array(T(0, 0, 0)), materials: [m], flags: ALL },
        ],
        lights: [
          softbox({ az: -52, el: 46, dist: 75, w: 44, h: 60, power: 9, target: [0, 7, 0] }),
          softbox({ az: 95, el: 22, dist: 60, w: 14, h: 70, power: 7, target: [0, 7, 0], edge: 0.5 }),
          softbox({ az: 180, el: 70, dist: 70, w: 60, h: 20, power: 6, target: [0, 7, 0] }),
        ],
        env: gradientEnv(
          [
            [-90, [0.1, 0.1, 0.1]],
            [90, [0.5, 0.5, 0.52]],
          ],
          0.5
        ),
      },
      cam: orbitCamera({ target: [0, 7.4, 0], az: 0, el: 7, dist: 60, focal: 105, fstop: 5.6, focus: 58 }, aspect),
      bg: { kind: 'none', colors: [[0, 0, 0]], shadow: 0 },
      grade: { ...defaultGrade, tone: 'neutral' },
    }
  },
}
void [plane, CATCH, CAM, REFL, RZ, black, burg]
export type { V3 }
import {
  DEVICES,
  DECAL_SLOT,
  defaultParams,
  deviceMeshes,
  keyboardDecal,
  screensOf,
  slotMaterials,
} from './engine/devices/library'
import { KEYS } from './engine/devices/computers'
import type { Instance } from './engine/types'
import type { M4 } from './engine/geom/cad'
export function place(
  id: string,
  color: number,
  world: M4,
  params: Record<string, number> = {},
  slot0 = 0,
  style: any = { kind: 'real' }
): Instance[] {
  const d = DEVICES.find(q => q.id === id)!,
    p = { ...defaultParams(d), ...params },
    ms = deviceMeshes(d, p),
    ps = d.pose(p),
    sc = screensOf(d, p),
    mats = slotMaterials(d, d.colors[color], style)
  return Object.keys(ms).map(n => {
    const k = sc.findIndex(s => s.nodes.includes(n))
    return {
      mesh: ms[n],
      matrix: new Float32Array(mul(world, ps[n])),
      flags: ALL,
      materials: ms[n].slots.map(s =>
        s === 'screen' && k >= 0
          ? { ...mats.screen, screen: { ...sc[k].rect, slot: slot0 + k, brightness: 1, glow: 1 } }
          : (mats[s] ?? (console.warn('no material for slot', s), mats.frame))
      ),
    }
  })
}
const deviceShot =
  (
    id: string,
    color: number,
    o: {
      params?: Record<string, number>
      world?: M4
      az?: number
      el?: number
      dist: number
      ty: number
      focal?: number
      style?: any
    }
  ) =>
  async (aspect: number, pt: PathTracer): Promise<Lab> => {
    pt.setScreen(0, demoScreen(0))
    pt.setScreen(1, demoScreen(1))
    if (id === 'macbook-pro-14') pt.setScreen(DECAL_SLOT, keyboardDecal(KEYS))
    const k = o.dist / 60
    return {
      scene: {
        instances: [
          ...place(id, color, o.world ?? mul(RX(0)), o.params, 0, o.style),
          {
            mesh: cyclorama(900, 500, 160 * Math.max(1, k), 90, 500),
            matrix: new Float32Array(T(0, 0, 0)),
            materials: [{ color: srgb('#cfccc6'), rough: 0.6, spec: 0.4 }],
            flags: ALL,
          },
        ],
        lights: [
          softbox({ az: -52, el: 46, dist: 75 * k, w: 44 * k, h: 60 * k, power: 9, target: [0, o.ty, 0] }),
          softbox({ az: 95, el: 22, dist: 60 * k, w: 14 * k, h: 70 * k, power: 7, target: [0, o.ty, 0], edge: 0.5 }),
          softbox({ az: 180, el: 70, dist: 70 * k, w: 60 * k, h: 20 * k, power: 6, target: [0, o.ty, 0] }),
        ],
        env: gradientEnv(
          [
            [-90, [0.1, 0.1, 0.1]],
            [90, [0.5, 0.5, 0.52]],
          ],
          0.5
        ),
      },
      cam: orbitCamera(
        { target: [0, o.ty, 0], az: o.az ?? 28, el: o.el ?? 16, dist: o.dist, focal: o.focal ?? 80, fstop: 16 },
        aspect
      ),
      bg: { kind: 'none', colors: [[0, 0, 0]], shadow: 0 },
      grade: { ...defaultGrade },
    }
  }
const back = (h: number, y = 22) => mul(T(0, h, 0), RY((180 + y) * D))
Object.assign(labScenes, {
  air: deviceShot('iphone-air', 2, { world: back(7.9), dist: 46, ty: 7.9 }),
  pixel: deviceShot('pixel-10-pro', 1, { world: back(7.7), dist: 46, ty: 7.7 }),
  galaxy: deviceShot('galaxy-s26-ultra', 2, { world: back(8.25), dist: 48, ty: 8.2 }),
  duo: deviceShot('iphone-duo', 0, { world: T(0, 6, 0), params: { open: 118 }, dist: 44, ty: 6 }),
  duoback: deviceShot('iphone-duo', 0, { world: mul(T(0, 6, 0), RY(160 * D)), params: { open: 150 }, dist: 44, ty: 6 }),
  ipad: deviceShot('ipad-pro-13', 0, { world: back(14.1), dist: 80, ty: 14 }),
  mac: deviceShot('macbook-pro-14', 0, { dist: 78, ty: 8, el: 24 }),
  keys: deviceShot('macbook-pro-14', 0, { dist: 34, ty: 1, el: 42, az: 20, focal: 70 }),
  display: deviceShot('studio-display', 0, { dist: 150, ty: 22, el: 10 }),
  displayback: deviceShot('studio-display', 0, { dist: 150, ty: 22, el: 12, az: 205 }),
  watch: deviceShot('watch-46', 1, { world: mul(T(0, 5.4, 0), RX(-12 * D)), dist: 26, ty: 3.8, focal: 90 }),
  generic: deviceShot('phone-generic', 2, { world: T(0, 7.5, 0), dist: 46, ty: 7.5 }),
  card: deviceShot('card', 0, { world: T(0, 5, 0), dist: 46, ty: 5 }),
  clay: deviceShot('iphone-18-pro', 0, { world: back(7.5), dist: 46, ty: 7.5, style: { kind: 'clay' } }),
  glass: deviceShot('iphone-18-pro', 0, { world: back(7.5), dist: 46, ty: 7.5, style: { kind: 'glass' } }),
})
