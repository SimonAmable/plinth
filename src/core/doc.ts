import type { Ease } from './ease'
import type { Grade } from '../engine/types'
import { defaultGrade } from '../engine/types'
import { FX, fxDefault } from './fx'
import { following, type Follow, type Heard } from './follow'
/** The whole project is one JSON document. Animated values live in tracks keyed "target/prop"; everything else is a plain field. */
export interface Key {
  t: number
  v: number | string
  e?: Ease
}
export type Tracks = Record<string, Key[]>
export interface Clip {
  id: string
  media: string
  start: number
  dur: number
  trim: number
  speed: number
  loop?: boolean
  volume: number
  /** scroll of a tall image, 0 top to 1 bottom */ from: number
  to: number
  ease: Ease
  transition: 'cut' | 'fade' | 'push' | 'slide'
  /** values handed to code content */ props?: Record<string, unknown>
}
export interface ScreenItem {
  clips: Clip[]
  fit: 'cover' | 'contain' | 'width'
  fill: string
  chrome: 'none' | 'browser' | 'desktop'
  url: string
  dark: boolean
  status: boolean
  /** desktop behind the window: a wallpaper's id or a picture's; left out, the plain blue one */ wall?: string
  brightness: number
  glow: number
  gloss: number
  scroll: number
  /** how much of the display's own pixel structure a close lens sees, 0 to 1 */ pixels?: number
  layers: { id: string; media: string; x: number; y: number; w: number; z: number }[]
  /** light standing in the air round the display, 0 off */ halo?: number
  /** reach in cm */ haloSize?: number
  /** turns the colour next to the edge, in degrees: up takes pink to violet and blue to teal, most on the left */ haloHue?: number
  haloColor?: string
  /** how much of `haloColor` replaces the picture's own colours */ haloMix?: number
  /** own colour on the right; left out, the same as `haloColor` */ haloColor2?: string
  haloRainbow?: number
  /** 0 adds light, 1 paints over what is behind, so it shows on white */ haloBody?: number
  /** strength of a press on the display, 0 off */ touch?: number
  /** how far its wave has run, as a share of the display's height */ wave?: number
  /** middle and size of the pressed box, 0 to 1 from the top left */ touchX?: number
  touchY?: number
  touchW?: number
  touchH?: number
  touchLight?: number
  /** 0 a wave of light, 1 a swell of clear glass */ waveGlass?: number
  waveRings?: number
  waveWidth?: number
  /** a piece of liquid glass over the picture, 0 gone. Place and size are shares of the display */ pane?: number
  paneX?: number
  paneY?: number
  paneW?: number
  paneH?: number
  paneRound?: number
  paneBend?: number
  paneZoom?: number
  paneFrost?: number
  paneTint?: number
  paneColor?: string
  paneSplit?: number
  paneShine?: number
  /** the picture turned into flowing light, 0 off */ melt?: number
  meltSize?: number
  meltFlow?: number
  meltVivid?: number
  meltKeep?: number
  /** what an empty display shows: `lock`, `notice`, `notice-light`, or an invented app such as `app:money` */ demo?: string
  title?: string
  note?: string
}
export interface DeviceItem {
  id: string
  name: string
  def: string
  color: number
  custom?: { frame: string; back: string } | null
  style: 'real' | 'clay' | 'glass'
  tint: string
  /** 0 clear to 1 frosted, glass style only */ frost?: number
  params: Record<string, number>
  landscape: boolean
  hidden?: boolean
  locked?: boolean
  ground: boolean
  x: number
  y: number
  z: number
  rx: number
  ry: number
  rz: number
  scale: number
  explode: number
  smudge: number
  screens: Record<string, ScreenItem>
  model?: string
  group?: string
}
/** An invisible parent. Members keep their own place relative to it. */
export interface Group {
  id: string
  name: string
  hidden?: boolean
  x: number
  y: number
  z: number
  rx: number
  ry: number
  rz: number
  scale: number
}
/** A stretch of motion shown as one block on the timeline. The keyframes in `paths` between its ends are the motion itself. */
export interface Block {
  id: string
  name: string
  move?: string
  on: string
  t: number
  dur: number
  /** 1 is the move as designed */ amount: number
  back?: boolean
  paths: string[]
}
export interface Overlay {
  id: string
  name: string
  /** `text3d` is anything solid in the scene: words, or the solid named by `shape`. `shape` is flat, drawn on the picture. */
  kind: 'text' | 'image' | 'callout' | 'text3d' | 'shape'
  shape?: string
  /** height of a flat shape, as a share of the picture's width like `width` */ tall?: number
  /** outline width; 0 is filled in */ stroke?: number
  /** size of a solid before `size` scales it */ w?: number
  h?: number
  d?: number
  /** how soft the corners of a solid are, 0 to 1 */ round?: number
  /** where a 3D label sits round the device it is attached to */ spot?: string
  /** `follow` turns with the device, `billboard` always faces the lens, `fixed` stays where the device started */ face?:
    'follow' | 'billboard' | 'fixed'
  group?: string
  hidden?: boolean
  text: string
  media?: string
  font: string
  weight: number
  italic: boolean
  size: number
  color: string
  align: 'left' | 'center' | 'right'
  width: number
  leading: number
  tracking: number
  bg: string
  pad: number
  radius: number
  shadow: number
  behind: boolean
  x: number
  y: number
  rot: number
  scale: number
  opacity: number
  start: number
  end: number
  intro: string
  outro: string
  introDur: number
  anchor?: { dev: string; x: number; y: number }
  finish: 'chrome' | 'satin' | 'clay' | 'glass' | 'glow' | 'gloss'
  depth: number
  z: number
  rx: number
  ry: number
  attach?: string
  /** x is the left or right edge of the words, following `align`, instead of their middle */ edgeX?: boolean
  /** start and end are hard cuts even in the middle of a move */ edge?: boolean
  /** shader material applied to flat 2D text (`none` or omitted = plain fill) */ material?: string
  /** animation speed multiplier for text shader material */ matSpeed?: number
  /** depth / bevel / refraction strength for text shader material */ matDepth?: number
  /** optional secondary accent colour for dual-tone text shader materials */ matColor2?: string
}
export interface LightItem {
  id: string
  name: string
  on: boolean
  az: number
  el: number
  dist: number
  w: number
  h: number
  power: number
  color: string
  edge: number
  gradient: number
  spread: number
  roll: number
  disc: boolean
  visible: boolean
  gobo: number
  goboScale: number
  goboDist: number
  goboRot: number
  /** the lamp that stands for the sun of the surroundings; it turns with them */ env?: boolean
  seed: number
}
export interface Doc {
  v: 1
  id: string
  name: string
  w: number
  h: number
  fps: number
  duration: number
  cam: {
    tx: number
    ty: number
    tz: number
    az: number
    el: number
    roll: number
    dist: number
    focal: number
    fstop: number
    focus: number
    focusOn: string
    dof: boolean
    sx: number
    sy: number
    blades: number
    anamorph: number
    /** Films a display: aim and angles are measured from the screen of this device, so 0/0 is straight on. */ on?: string
    /** aim on that screen, 0 to 1 from its top left */ tu?: number
    tv?: number
    /** focus point on the screen of `focusOn` */ fu?: number
    fv?: number
    /** operator's hands: 0 is a tripod, 1 is shoulder mounted */ hand?: number
    handRate?: number
    /** lens breathing: framing shifts a little as focus is pulled */ breathe?: number
    /** bows straight lines outwards, as wide lenses do; below 0 inwards */ distort?: number
    /** sharpness lost towards the corners */ edges?: number
    /** how far blur spots squash towards the corners */ catEye?: number
  }
  devices: DeviceItem[]
  overlays: Overlay[]
  groups?: Group[]
  blocks?: Block[]
  bg: {
    /** `paper` is a wallpaper in the four colours, `env` the surroundings of `rig.envMedia` */ kind:
      'color' | 'linear' | 'radial' | 'mesh' | 'image' | 'none' | 'paper' | 'env'
    c0: string
    c1: string
    c2: string
    c3: string
    angle: number
    spread: number
    media?: string
    blur: number
    fade: number
    fit?: 'cover' | 'contain' | 'stretch'
    /** size of a picture or wallpaper; for the surroundings, how narrow the view is (1 is the camera's own) */ zoom?: number
    sat?: number
    dim?: number
    /** shift across and down, as a share of the frame */ ox?: number
    oy?: number
    /** wallpaper: pattern, how busy it is, film grain, and how fast it moves (0 stands still) */ style?: string
    /** the ready-made wallpaper these settings came from */ paper?: string
    detail?: number
    grain?: number
    speed?: number
  }
  set: { kind: string; color: string; color2: string; rough: number; gloss: number; scale: number }
  shadow: { kind: 'floor' | 'wall' | 'none'; strength: number; tint: string; ambient: number; distance: number }
  rig: {
    preset: string
    intensity: number
    rotate: number
    lights: LightItem[]
    sky: string
    ground: string
    ambient: number
    /** black cards that put dark lines into metal and keep glass black */ cards?: number
    /** the surroundings: `env:beach` for one that ships with the app, or the id of a file */ envMedia?: string
    /** how bright they are */ envLevel?: number
    /** turns them, and the sun they came with, without touching the other lamps */ envTurn?: number
    envVisible: boolean
  }
  exposure: number
  motionBlur: number
  grade: Grade
  audio: {
    id: string
    media: string
    start: number
    trim: number
    dur: number
    gain: number
    fadeIn: number
    fadeOut: number
  }[]
  tracks: Tracks
  /** values that move by themselves, on top of their keyframes */ follow?: Follow[]
  /** what was heard in the sound, for the ones that follow it */ heard?: Heard
  /** Named cuts, for the timeline and for agents. The keyframes hold the actual motion. */ shots?: {
    id: string
    name: string
    start: number
    end: number
    engine?: 'studio' | 'realtime'
  }[]
}
export const uid = () => Math.random().toString(36).slice(2, 9)
export const newScreen = (o: Partial<ScreenItem> = {}): ScreenItem => ({
  clips: [],
  fit: 'cover',
  fill: '#000000',
  chrome: 'none',
  url: 'yoursite.com',
  dark: false,
  status: false,
  brightness: 1,
  glow: 0.8,
  gloss: 1,
  scroll: 0,
  layers: [],
  ...o,
})
export const newDevice = (def: string, o: Partial<DeviceItem> = {}): DeviceItem => ({
  id: uid(),
  name: '',
  def,
  color: 0,
  style: 'real',
  tint: '#ece8e1',
  params: {},
  landscape: false,
  ground: false,
  x: 0,
  y: 0,
  z: 0,
  rx: 0,
  ry: 0,
  rz: 0,
  scale: 1,
  explode: 0,
  smudge: 0,
  screens: {},
  ...o,
})
export const newOverlay = (kind: Overlay['kind'], o: Partial<Overlay> = {}): Overlay => ({
  id: uid(),
  name: '',
  kind,
  text: kind === 'callout' ? 'Tap to pay' : 'Say it simply',
  font: 'Inter Tight',
  weight: 600,
  italic: false,
  size: kind === 'callout' ? 34 : kind === 'text3d' ? 3 : 84,
  color: '#ffffff',
  align: 'center',
  width: 0.8,
  leading: 1.08,
  tracking: -0.02,
  bg: '',
  pad: 18,
  radius: 16,
  shadow: 0,
  behind: false,
  x: 0.5,
  y: kind === 'callout' ? 0.3 : 0.14,
  rot: 0,
  scale: 1,
  opacity: 1,
  start: 0,
  end: 1e4,
  intro: 'none',
  outro: 'none',
  introDur: 0.7,
  finish: 'satin',
  depth: 0.6,
  z: 0,
  rx: 0,
  ry: 0,
  matSpeed: 1,
  matDepth: 1,
  ...o,
})
export const newLight = (o: Partial<LightItem> = {}): LightItem => ({
  id: uid(),
  name: 'Softbox',
  on: true,
  az: -45,
  el: 45,
  dist: 3.4,
  w: 2,
  h: 2.6,
  power: 8,
  color: '#ffffff',
  edge: 0.4,
  gradient: 0,
  spread: 0,
  roll: 0,
  disc: false,
  visible: false,
  gobo: 0,
  goboScale: 1,
  goboDist: 1.2,
  goboRot: 0,
  seed: 1,
  ...o,
})
export const newDoc = (o: Partial<Doc> = {}): Doc => ({
  v: 1,
  id: uid(),
  name: 'Untitled',
  w: 1920,
  h: 1080,
  fps: 30,
  duration: 6,
  cam: {
    tx: 0,
    ty: 0,
    tz: 0,
    az: 0,
    el: 6,
    roll: 0,
    dist: 62,
    focal: 85,
    fstop: 5.6,
    focus: 0,
    focusOn: 'auto',
    dof: true,
    sx: 0,
    sy: 0,
    blades: 9,
    anamorph: 1,
  },
  devices: [],
  overlays: [],
  bg: {
    kind: 'color',
    c0: '#e9e6e0',
    c1: '#c9c4bb',
    c2: '#b9c6d2',
    c3: '#d9b8a4',
    angle: 180,
    spread: 0.8,
    blur: 0,
    fade: 0,
  },
  set: { kind: 'cyc', color: '#d9d5cd', color2: '#b8b2a7', rough: 0.6, gloss: 0, scale: 1 },
  shadow: { kind: 'floor', strength: 0.75, tint: '#000000', ambient: 0.35, distance: 6 },
  rig: {
    preset: 'daylight',
    intensity: 1,
    rotate: 0,
    lights: [],
    sky: '#c9ced6',
    ground: '#4a4845',
    ambient: 0.5,
    envVisible: false,
  },
  exposure: 0,
  motionBlur: 0.5,
  grade: { ...defaultGrade },
  audio: [],
  tracks: {},
  ...o,
})

// ── animated access ───────────────────────────────────────────────────────
export function resolvePath(d: any, path: string): [any, string] | null {
  const [tg, ...rest] = path.split('/')
  let o: any
  if (tg === 'cam' || tg === 'bg' || tg === 'grade' || tg === 'rig' || tg === 'shadow' || tg === 'set') o = d[tg]
  else if (tg === 'doc') o = d
  else {
    const [k, id] = tg.split(':')
    o = (
      k === 'dev'
        ? d.devices
        : k === 'ov'
          ? d.overlays
          : k === 'light'
            ? d.rig.lights
            : k === 'group'
              ? (d.groups ?? [])
              : []
    ).find((q: any) => q.id === id)
  }
  if (!o) return null
  for (let i = 0; i < rest.length - 1; i++) {
    o = o[rest[i]] ??= {}
  }
  return [o, rest[rest.length - 1]]
}
/** What a value is when a document does not mention it. */
const REST: Record<string, number> = {
  'bg/zoom': 1,
  'bg/sat': 1,
  'bg/dim': 1,
  'bg/ox': 0,
  'bg/oy': 0,
  'bg/detail': 0.5,
  'bg/grain': 0.06,
  'bg/speed': 0,
  'rig/envLevel': 1,
  'rig/envTurn': 0,
}
export const getProp = (d: Doc, path: string): number | string => {
  const r = resolvePath(d, path)
  return r
    ? (r[0][r[1]] ??
        (r[1] === 'haloColor2' ? r[0].haloColor : undefined) ??
        (r[1] === 'matSpeed' || r[1] === 'matDepth' ? 1 : undefined) ??
        REST[path] ??
        fxDefault(path)!)
    : 0
}
const hx = (s: string) => {
  const n = parseInt(s.slice(1), 16)
  return [n >> 16, (n >> 8) & 255, n & 255]
}
export function mixHex(a: string, b: string, t: number) {
  const [p, q] = [hx(a), hx(b)]
  return (
    '#' +
    p
      .map((v, i) =>
        Math.round(Math.sqrt(Math.max(0, v * v + (q[i] * q[i] - v * v) * t)))
          .toString(16)
          .padStart(2, '0')
      )
      .join('')
  )
}
import { ease } from './ease'
const isHex = (v: unknown) => typeof v === 'string' && v[0] === '#'
/** Speed through key i when the path flows: the neighbours decide, and it never overshoots. */
function tangent(k: Key[], i: number) {
  const p = k[i - 1],
    q = k[i],
    r = k[i + 1]
  const on = (e?: Ease) => e === 'flow' || e === 'run'
  if (!p || !on(p.e)) return q.e === 'run' && r ? ((r.v as number) - (q.v as number)) / (r.t - q.t) : 0
  if (!r || !on(q.e)) return p.e === 'run' ? ((q.v as number) - (p.v as number)) / (q.t - p.t) : 0
  const h0 = q.t - p.t,
    h1 = r.t - q.t,
    d0 = ((q.v as number) - (p.v as number)) / h0,
    d1 = ((r.v as number) - (q.v as number)) / h1
  if (d0 * d1 <= 0) return 0
  const w1 = 2 * h1 + h0,
    w2 = h1 + 2 * h0
  return (w1 + w2) / (w1 / d0 + w2 / d1)
}
export function sampleTrack(k: Key[], t: number): number | string {
  if (t <= k[0].t) return k[0].v
  const n = k.length
  if (t >= k[n - 1].t) return k[n - 1].v
  let i = 0
  while (k[i + 1].t <= t) i++
  const a = k[i],
    b = k[i + 1]
  if ((a.e === 'flow' || a.e === 'run') && typeof a.v === 'number') {
    const h = b.t - a.t,
      s = (t - a.t) / h,
      s2 = s * s,
      s3 = s2 * s
    return (
      (2 * s3 - 3 * s2 + 1) * a.v +
      (s3 - 2 * s2 + s) * h * tangent(k, i) +
      (3 * s2 - 2 * s3) * (b.v as number) +
      (s3 - s2) * h * tangent(k, i + 1)
    )
  }
  if (typeof a.v === 'string' && !isHex(a.v)) return a.v
  const u = ease(a.e, (t - a.t) / (b.t - a.t))
  return typeof a.v === 'number'
    ? a.v + ((b.v as number) - a.v) * u
    : mixHex(a.v, b.v as string, Math.min(1, Math.max(0, u)))
}
/** Document with every track applied at time t, then everything that follows something. Only touched branches are cloned. `still` leaves the followers out: what a person set, not what it does by itself. */
export function evalDoc(d: Doc, t: number, still = false): Doc {
  const fs = still ? [] : (d.follow ?? [])
  if (!Object.keys(d.tracks).length && !d.cam.hand && !fs.length) return d
  const o: Doc = {
    ...d,
    cam: { ...d.cam },
    bg: { ...d.bg },
    set: { ...d.set },
    shadow: { ...d.shadow },
    grade: { ...d.grade },
    rig: { ...d.rig, lights: d.rig.lights.map(l => ({ ...l })) },
    devices: d.devices.map(x => ({
      ...x,
      params: { ...x.params },
      screens: Object.fromEntries(Object.entries(x.screens).map(([k, s]) => [k, { ...s }])),
    })),
    overlays: d.overlays.map(x => ({ ...x })),
    ...(d.groups ? { groups: d.groups.map(x => ({ ...x })) } : {}),
  }
  for (const p in d.tracks) {
    const k = d.tracks[p]
    if (!k.length) continue
    const r = resolvePath(o, p)
    if (r) r[0][r[1]] = sampleTrack(k, t)
  }
  for (const f of fs) {
    const r = resolvePath(o, f.path),
      v = r && (r[0][r[1]] ?? REST[f.path] ?? fxDefault(f.path))
    if (r && typeof v === 'number') r[0][r[1]] = following(f, v, t, d.heard)
  }
  if (o.cam.hand) handheld(o.cam, t)
  return o
}
/** Slow sway from breathing and weight shifts with a little tremor on top. Sines at unrelated speeds, so it never visibly repeats and any frame can be asked for on its own. */
function handheld(c: Doc['cam'], t: number) {
  const a = c.hand!,
    r = t * (c.handRate ?? 1),
    n = (s: number, f: number) => {
      const q = r * f
      return (
        0.52 * Math.sin(q * 1.9 + s) +
        0.3 * Math.sin(q * 3.37 + s * 2.3) +
        0.13 * Math.sin(q * 7.1 + s * 3.9) +
        0.05 * Math.sin(q * 17.3 + s * 5.1)
      )
    },
    k = 24 / Math.max(12, c.focal)
  c.az += n(1.7, 1) * 1.5 * a * k
  c.el += n(4.1, 0.86) * 1.1 * a * k
  c.roll += n(8.3, 0.61) * 0.7 * a * k
  c.sx += n(2.9, 0.93) * 0.022 * a
  c.sy += n(6.7, 1.07) * 0.026 * a
  c.dist *= 1 + n(9.9, 0.43) * 0.008 * a
}
export const targetOf = (path: string) => path.split('/')[0]
export const PROP_NAMES: Record<string, string> = {
  ...Object.fromEntries(
    FX.flatMap(f =>
      f.params.map(p => [p.path.split('/').pop()!, p.key === f.main ? p.label : `${f.name}: ${p.label.toLowerCase()}`])
    )
  ),
  tx: 'Aim across',
  ty: 'Aim up',
  tz: 'Aim depth',
  az: 'Orbit',
  el: 'Height angle',
  roll: 'Roll',
  dist: 'Distance',
  focal: 'Focal length',
  fstop: 'Aperture',
  focus: 'Nudge focus',
  tu: 'Aim across screen',
  tv: 'Aim down screen',
  fu: 'Focus across screen',
  fv: 'Focus down screen',
  hand: 'Handheld',
  pixels: 'Pixel structure',
  sx: 'Shift across',
  sy: 'Shift up',
  smudge: 'Fingerprints',
  x: 'Across',
  y: 'Up',
  z: 'Depth',
  rx: 'Tilt',
  ry: 'Turn',
  rz: 'Roll',
  scale: 'Scale',
  explode: 'Explode',
  open: 'Open',
  tilt: 'Tilt',
  height: 'Height',
  scroll: 'Scroll',
  brightness: 'Brightness',
  glow: 'Spill',
  opacity: 'Opacity',
  rot: 'Rotation',
  power: 'Power',
  c0: 'Colour 1',
  c1: 'Colour 2',
  c2: 'Colour 3',
  c3: 'Colour 4',
  color: 'Colour',
  rotate: 'Rotate lights',
  envTurn: 'Turn surroundings',
  envLevel: 'Surroundings',
  zoom: 'Size',
  sat: 'Saturation',
  dim: 'Brightness',
  ox: 'Across',
  oy: 'Down',
  detail: 'Detail',
  grain: 'Grain',
  speed: 'Speed',
  intensity: 'Light level',
  exposure: 'Exposure',
  angle: 'Angle',
  fade: 'Fade',
  strength: 'Shadow',
  width: 'Width',
  tall: 'Height',
  w: 'Width',
  h: 'Height',
  d: 'Depth',
  matSpeed: 'Material speed',
  matDepth: 'Material depth',
  matColor2: 'Material accent',
}
