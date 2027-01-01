import type { MeshData } from './geom/mesh'
export type V3 = [number, number, number]
export interface ScreenRect {
  slot: number
  w: number
  h: number
  r: number
  cx: number
  cy: number
  brightness: number
  glow: number
  /** honour the texture's alpha */ cutout?: boolean
  hole?: { x: number; y: number; hw: number; hh: number; r?: number }
}
/** Light standing in the air round a display: a plane through the glass that gives off colour by its distance from the screen's edge. Lengths are centimetres, angles radians. */
export interface HaloDef {
  slot: number
  /** half width, half height and corner of the screen */ hw: number
  hh: number
  r: number
  size: number
  power: number
  hue: number
  color: V3
  /** own colour on the right */ color2: V3
  mix: number
  rainbow: number
  /** how much it covers what is behind it */ body: number
  reach: number
  /** brightness of the display */ b: number
  wave: Ripple
}
/** A press travelling outwards from a box on the display, y up from its centre. */
export interface Ripple {
  x: number
  y: number
  hw: number
  hh: number
  front: number
  width: number
  amp: number
}
/** Linear-space material. Lengths are centimetres. */
export interface Material {
  kind?: 'pbr' | 'screen' | 'thinGlass' | 'glass' | 'halo'
  color: V3
  color2?: V3
  metal?: number
  rough?: number
  aniso?: number
  spec?: number
  coat?: number
  coatRough?: number
  emission?: V3
  film?: number
  sheen?: number
  smudge?: number
  finish?:
    | 'none'
    | 'blast'
    | 'brushed'
    | 'weave'
    | 'concrete'
    | 'wood'
    | 'plaster'
    | 'ripple'
    | 'leather'
    | 'marble'
    | 'terrazzo'
  finishScale?: number
  finishStrength?: number
  ior?: number
  absorb?: V3
  /** pbr: 2 circular anisotropy, 3 vertical. glass: shadow leak. catcher: ambient weight. */
  misc?: number
  /** printed detail from the decal atlas: mixes color2 over color where the channel is set. Size in cm, centred on the origin of the part. */
  decal?: { w: number; h: number; channel: 0 | 1 }
  tex?: number
  texScale?: number
  screen?: ScreenRect
  halo?: HaloDef
  /** keeps two otherwise equal materials apart when their values change every frame */ tag?: string
}
export const CAM = 1,
  REFL = 2,
  SHADOW = 4,
  CATCH = 8,
  /** part of the cast: turns into a drawing when the frame asks for one */ DRAWN = 32,
  ALL = 7
export interface Instance {
  mesh: MeshData
  matrix: Float32Array
  materials: Material[]
  flags: number
  id?: string
  /** Backdrop walls turn with the camera so no orbit ever sees past their edge. */ spin?: boolean
}
export interface LightDef {
  id?: string
  name?: string
  on?: boolean
  shape: 'rect' | 'disc'
  pos: V3
  u: V3
  v: V3
  n: V3
  w: number
  h: number
  color: V3
  power: number
  edge?: number
  gradient?: number
  spread?: number
  visible?: boolean
  reflect?: boolean
  gobo?: { kind: number; distance: number; scale: number; rotation: number; seed: number }
}
export interface EnvData {
  w: number
  h: number
  data: Float32Array
  gain: number
  rotation: number
  visible: boolean
}
export interface CameraState {
  pos: V3
  x: V3
  y: V3
  z: V3
  fovY: number
  aperture: number
  focus: number
  shift: [number, number]
  blades: number
  bladeRot: number
  anamorph: number
  catEye: number
  /** bow of straight lines: a point at share r of the half diagonal shows what a perfect lens has at r(1 + distort r^2) */ distort?: number
  /** sharpness lost towards the corners, 0 to 1 */ edges?: number
  /** the devices as drawings on one side of a plane; halos stay lit */ wire?: Wire
}
/** Everything with dot(axis, p) above `front` is drawn as a model: `line` on every triangle edge, `fill` between. */
export interface Wire {
  axis: V3
  front: number
  line: V3
  fill: V3
  /** light of the front */ lit: V3
  /** thickness of the lit front, cm */ soft: number
}
export interface RenderScene {
  instances: Instance[]
  lights: LightDef[]
  env: EnvData
}
export interface Backdrop {
  /** `env` and `paper` are painted into an `image` before a renderer sees them */ kind:
    'color' | 'linear' | 'radial' | 'image' | 'mesh' | 'none' | 'env' | 'paper'
  colors: V3[]
  angle?: number
  spread?: number
  center?: [number, number]
  blur?: number
  gain?: number
  fit?: 'cover' | 'contain' | 'stretch'
  zoom?: number
  sat?: number
  dim?: number
  ox?: number
  oy?: number
  shadow: number
  shadowTint?: V3
  transparent?: boolean
  fade?: { x: number; y: number; rx: number; ry: number; soft: number; color?: V3 } | null
}
export const TONES = ['neutral', 'film', 'soft', 'linear'] as const
export interface Grade {
  tone: (typeof TONES)[number]
  bloom: number
  bloomThreshold: number
  halation: number
  vignette: number
  grain: number
  aberration: number
  temperature: number
  tint: number
  contrast: number
  saturation: number
  lift: number
  /** light from bright displays spreading in the lens */ glare?: number
  /** horizontal anamorphic flare */ streak?: number
  /** how much of the devices is still a drawing: 1 all, 0 none, between them a front crosses */ wire?: number
  wireGlow?: number
  wireLine?: string
  wireFill?: string
}
export const defaultGrade: Grade = {
  tone: 'neutral',
  bloom: 0.25,
  bloomThreshold: 1.4,
  halation: 0,
  vignette: 0,
  grain: 0,
  aberration: 0,
  temperature: 0,
  tint: 0,
  contrast: 0,
  saturation: 1,
  lift: 0,
}
export const srgb = (hex: string): V3 => {
  const n = parseInt(hex.replace('#', '').padEnd(6, '0').slice(0, 6), 16)
  return [n >> 16, (n >> 8) & 255, n & 255].map(v => {
    const c = v / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }) as V3
}
