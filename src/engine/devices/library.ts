import type { Material, ScreenRect, V3 } from '../types'
import { srgb } from '../types'
import type { MeshData } from '../geom/mesh'
import { finish, offset, rrect, RX, RY, slab, sweep, T, mul, type M4 } from '../geom/cad'
import { buildPhone, type PhoneSpec } from './phone'
import {
  display27,
  laptopBase,
  laptopLid,
  mbp14,
  monitorPanel,
  monitorStand,
  ultra49,
  ultraCase,
  watch46,
  watchBand,
  watchCase,
} from './computers'
import { duo, foldCover, foldHalf, foldSpine } from './foldable'
import { deviceMaterials, clay, mixC, type Colorway } from './materials'

/** Decals (keyboard legends, speaker dots) live in the last screen slot. */
export const DECAL_SLOT = 12
export interface ScreenDef {
  id: string
  name: string
  nodes: string[]
  px: [number, number]
  /** cm, in node space */ rect: Omit<ScreenRect, 'slot' | 'brightness' | 'glow'>
  landscape?: boolean
}
export interface ParamDef {
  id: string
  name: string
  min: number
  max: number
  def: number
  step?: number
  unit?: string
  /** changing it rebuilds geometry */ geo?: boolean
}
export interface DeviceDef {
  id: string
  name: string
  group: 'Phones' | 'Foldables' | 'Tablets' | 'Computers' | 'Watches' | 'Generic'
  blurb: string
  colors: Colorway[]
  screens: ScreenDef[] | ((p: Record<string, number>) => ScreenDef[])
  params: ParamDef[]
  build(p: Record<string, number>): Record<string, MeshData>
  /** node -> matrix in cm, device space: screen faces +z, y up */
  pose(p: Record<string, number>): Record<string, M4>
  /** overall size in cm for framing */ size: V3
  /** turn the device a quarter for landscape */ rotatable: boolean
  decal?: 'keyboard'
  slots?: (c: Colorway) => Record<string, Material>
}
const I = T(0, 0, 0),
  D = Math.PI / 180
const phoneScreen = (s: PhoneSpec): ScreenDef => {
  const w = (s.w - 2 * s.lip - 2 * s.screen.bezel) / 10,
    h = (w * s.screen.px[1]) / s.screen.px[0]
  return {
    id: 'main',
    name: 'Screen',
    nodes: ['body'],
    px: s.screen.px,
    rect: {
      w,
      h,
      r: (s.screen.r ?? (s.r - s.lip - s.screen.bezel) * 0.98) / 10,
      cx: 0,
      cy: 0,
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
const phoneDef = (
  id: string,
  name: string,
  group: DeviceDef['group'],
  blurb: string,
  s: PhoneSpec,
  colors: Colorway[]
): DeviceDef => ({
  id,
  name,
  group,
  blurb,
  colors,
  screens: [phoneScreen(s)],
  params: [],
  build: () => ({ body: buildPhone(s) }),
  pose: () => ({ body: I }),
  size: [s.w / 10, s.h / 10, s.t / 10],
  rotatable: true,
})

// ── phones ────────────────────────────────────────────────────────────────
const pro18: PhoneSpec = {
  kind: 'phone',
  w: 71.9,
  h: 150,
  t: 8.75,
  r: 14.2,
  edge: { front: 1.5, back: 2.6, frontZ: 1.3, backZ: 2.1, sq: 2.25 },
  lip: 1.05,
  screen: { px: [1206, 2622], bezel: 1.42, hole: { x: 0, y: 6.2, w: 17.0, h: 5.4 } },
  back: { type: 'inlay', inlay: { top: 47.5, bottom: 4.2, side: 4.2, r: 10.6 } },
  island: { x: 2.6, y: 2.6, w: 66.7, h: 40.6, r: 12.4, z: 2.0, cove: 1.9, round: 2.0, slot: 'frame' },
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
    { side: 'r', y: -20.5, len: 17.5, w: 3.4, out: -0.05 },
  ],
  bands: [
    { side: 'l', at: 52 },
    { side: 'r', at: 52 },
    { side: 'b', at: -24 },
    { side: 'l', at: -57 },
    { side: 'r', at: -57 },
  ],
}
const promax: PhoneSpec = {
  ...pro18,
  w: 78,
  h: 163.4,
  screen: { ...pro18.screen, px: [1320, 2868] },
  back: { type: 'inlay', inlay: { top: 48, bottom: 4.4, side: 4.4, r: 10.6 } },
  island: { ...pro18.island!, w: 72.8 },
  flash: [{ x: 64.4, y: 11.6, r: 3.1 }],
  mic: [{ x: 64.4, y: 21.4, r: 0.55 }],
  lidar: [{ x: 64.4, y: 31.6, r: 3.6 }],
  buttons: [
    { side: 'l', y: 47, len: 7.2 },
    { side: 'l', y: 31, len: 13.6 },
    { side: 'l', y: 14.5, len: 13.6 },
    { side: 'r', y: 25, len: 20.5 },
    { side: 'r', y: -20.5, len: 17.5, w: 3.4, out: -0.05 },
  ],
  bands: [
    { side: 'l', at: 58.5 },
    { side: 'r', at: 58.5 },
    { side: 'b', at: -27 },
    { side: 'l', at: -63.5 },
    { side: 'r', at: -63.5 },
  ],
}
const air: PhoneSpec = {
  kind: 'phone',
  w: 74.7,
  h: 156.2,
  t: 5.64,
  r: 14.6,
  edge: { front: 1.1, back: 1.1, frontZ: 1.0, backZ: 1.0, sq: 2.3 },
  lip: 1.0,
  screen: { px: [1260, 2736], bezel: 1.5, hole: { x: 0, y: 6.4, w: 17.2, h: 5.5 } },
  back: { type: 'glass', edge: 1.0 },
  island: { x: 3.0, y: 3.0, w: 68.7, h: 21.8, r: 10.8, z: 2.4, cove: 2.6, round: 1.5, slot: 'back' },
  lenses: [{ x: 15.2, y: 13.9, r: 8.4, h: 1.7 }],
  flash: [{ x: 58.5, y: 13.9, r: 3.1 }],
  mic: [{ x: 49.6, y: 13.9, r: 0.55 }],
  speakers: 2,
  buttons: [
    { side: 'l', y: 43, len: 7, w: 2.4 },
    { side: 'l', y: 27.5, len: 13, w: 2.4 },
    { side: 'l', y: 11.5, len: 13, w: 2.4 },
    { side: 'r', y: 21, len: 20, w: 2.4 },
    { side: 'r', y: -20, len: 17, w: 2.7, out: -0.05 },
  ],
  bands: [
    { side: 'l', at: 53 },
    { side: 'r', at: 53 },
    { side: 'l', at: -60 },
    { side: 'r', at: -60 },
  ],
}
const pixel: PhoneSpec = {
  kind: 'phone',
  w: 72,
  h: 152.8,
  t: 8.6,
  r: 13.4,
  edge: { front: 1.2, back: 1.3, sq: 2.3 },
  lip: 1.0,
  screen: { px: [1280, 2856], bezel: 1.5, hole: { x: 0, y: 5.6, w: 3.9, h: 3.9 } },
  back: { type: 'glass', edge: 1.1 },
  island: { x: 5.0, y: 13.2, w: 62, h: 23.6, r: 11.7, z: 3.1, cove: 0.35, round: 1.1, slot: 'frame', glass: true },
  lenses: [
    { x: 18.4, y: 25, r: 7.0, h: 0.02, style: 'bare', elem: 0.55 },
    { x: 33.6, y: 25, r: 7.0, h: 0.02, style: 'bare', elem: 0.5 },
    { x: 47.0, y: 25, r: 5.6, h: 0.02, style: 'bare', elem: 0.5 },
  ],
  flash: [{ x: 58.6, y: 21, r: 2.6 }],
  mic: [{ x: 58.6, y: 29.4, r: 1.0 }],
  speakers: 4,
  buttons: [
    { side: 'r', y: 30, len: 11 },
    { side: 'r', y: 7, len: 22 },
  ],
  bands: [
    { side: 'l', at: 55 },
    { side: 'r', at: 55 },
    { side: 'b', at: 25 },
    { side: 'l', at: -55 },
    { side: 'r', at: -55 },
  ],
}
const galaxy: PhoneSpec = {
  kind: 'phone',
  w: 78.1,
  h: 163.6,
  t: 7.9,
  r: 9.2,
  smooth: 0.35,
  edge: { front: 0.9, back: 0.9, sq: 2.4 },
  lip: 0.85,
  screen: { px: [1440, 3120], bezel: 1.15, r: 6.2, hole: { x: 0, y: 5.2, w: 3.6, h: 3.6 } },
  back: { type: 'glass', edge: 0.9 },
  lenses: [
    { x: 13.6, y: 17.2, r: 8.0, h: 1.9, style: 'bare' },
    { x: 13.6, y: 36.8, r: 8.0, h: 1.9, style: 'bare' },
    { x: 13.6, y: 56.4, r: 8.0, h: 1.9, style: 'bare' },
    { x: 32.2, y: 27, r: 5.2, h: 1.0, style: 'bare', elem: 0.6 },
    { x: 32.2, y: 46.6, r: 5.2, h: 1.0, style: 'bare', elem: 0.55 },
  ],
  flash: [{ x: 32.2, y: 13.4, r: 2.5 }],
  speakers: 5,
  buttons: [
    { side: 'r', y: 37, len: 22 },
    { side: 'r', y: 13, len: 11 },
  ],
  bands: [
    { side: 'l', at: 62 },
    { side: 'r', at: 62 },
    { side: 't', at: 24 },
    { side: 'l', at: -62 },
    { side: 'r', at: -62 },
  ],
}
const ipad: PhoneSpec = {
  kind: 'tablet',
  w: 215.5,
  h: 281.6,
  t: 5.1,
  r: 17.5,
  edge: { front: 0.75, back: 0.95, sq: 2.3 },
  lip: 0.75,
  screen: { px: [2064, 2752], bezel: 7.4, r: 9.4 },
  back: { type: 'metal' },
  island: { x: 6.2, y: 6.2, w: 30.5, h: 30.5, r: 9.4, z: 1.9, cove: 0.1, round: 0.5, glass: true, slot: 'frame' },
  lenses: [{ x: 16.2, y: 16.2, r: 6.6, h: 0.02, style: 'bare', elem: 0.5 }],
  flash: [{ x: 28.2, y: 14.6, r: 2.5 }],
  lidar: [{ x: 28.2, y: 27.6, r: 2.8 }],
  mic: [{ x: 16.4, y: 29.4, r: 0.55 }],
  speakers: 10,
  buttons: [
    { side: 't', y: 88, len: 20, w: 2.3 },
    { side: 'r', y: 112, len: 13, w: 2.2 },
    { side: 'r', y: 95, len: 13, w: 2.2 },
  ],
}
const C = (name: string, frame: string, back: string, o: Partial<Colorway> = {}): Colorway => ({
  name,
  frame,
  back,
  metal: 'blast',
  ...o,
})
const laptopColors = [C('Space Black', '#3b3b3e', '#2f2f31'), C('Silver', '#d2d3d5', '#d2d3d5')]
const genericScreen = (p: Record<string, number>): ScreenDef[] => {
  const w = p.width / 10,
    h = p.height / 10,
    b = p.bezel / 10
  return [
    {
      id: 'main',
      name: 'Screen',
      nodes: ['body'],
      px: [Math.round(p.width * 16), Math.round(p.height * 16)],
      rect: { w: w - 2 * b, h: h - 2 * b, r: Math.max(0.01, (p.corner - p.bezel) / 10), cx: 0, cy: 0 },
    },
  ]
}

export const DEVICES: DeviceDef[] = [
  phoneDef('iphone-18-pro', 'iPhone 18 Pro', 'Phones', 'Aluminium unibody, full-width camera plateau', pro18, [
    C('Silver', '#cbcac7', '#e3e2de'),
    C('Black', '#38383b', '#19191b'),
    C('Glacier', '#8fa9bd', '#a9c1d2'),
    C('Burgundy', '#61303b', '#4d2029'),
  ]),
  phoneDef('iphone-18-pro-max', 'iPhone 18 Pro Max', 'Phones', 'The large one', promax, [
    C('Silver', '#cbcac7', '#e3e2de'),
    C('Black', '#38383b', '#19191b'),
    C('Glacier', '#8fa9bd', '#a9c1d2'),
    C('Burgundy', '#61303b', '#4d2029'),
  ]),
  phoneDef('iphone-air', 'iPhone Air', 'Phones', '5.6 mm thin, polished titanium rail', air, [
    C('Space Black', '#4a4a4d', '#18181a', { metal: 'polished' }),
    C('Cloud White', '#e2e1de', '#eeedea', { metal: 'polished' }),
    C('Light Gold', '#e2cda6', '#f1e9d8', { metal: 'polished' }),
    C('Sky Blue', '#b9cddd', '#dce8f0', { metal: 'polished' }),
  ]),
  phoneDef('pixel-10-pro', 'Pixel 10 Pro', 'Phones', 'Polished rail, floating camera bar', pixel, [
    C('Obsidian', '#3a3b3d', '#26272a', { metal: 'polished' }),
    C('Porcelain', '#d9d0c1', '#ece6db', { metal: 'polished' }),
    C('Moonstone', '#7f8894', '#7b8592', { metal: 'polished' }),
    C('Jade', '#d8cf9f', '#c9d3b4', { metal: 'polished' }),
  ]),
  phoneDef('galaxy-s26-ultra', 'Galaxy S26 Ultra', 'Phones', 'Flat sides, individual lenses', galaxy, [
    C('Black', '#434346', '#202124', { metal: 'satin' }),
    C('White', '#d6d5d2', '#e9e8e5', { metal: 'satin' }),
    C('Violet', '#8b86a3', '#8a84a6', { metal: 'satin' }),
    C('Sky', '#a9bccb', '#b8ccda', { metal: 'satin' }),
  ]),
  {
    id: 'iphone-duo',
    name: 'iPhone Duo',
    group: 'Foldables',
    blurb: 'Book fold with inner and cover displays',
    colors: [
      C('Star White', '#d5d1c9', '#eceae5', { metal: 'polished' }),
      C('Night Sky', '#43464f', '#1b1f2a', { metal: 'polished' }),
    ],
    screens: [
      {
        id: 'main',
        name: 'Inner display',
        nodes: ['left', 'right'],
        px: duo.inner,
        landscape: true,
        rect: {
          w: (duo.w * 2 - 6.6) / 10,
          h: (duo.h - 6.6) / 10,
          r: 0.9,
          cx: 0,
          cy: 0,
          hole: { x: 6.9, y: 4.75, hw: 0.19, hh: 0.19 },
        },
      },
      {
        id: 'cover',
        name: 'Cover display',
        nodes: ['cover'],
        px: duo.cover,
        rect: {
          w: (duo.w - 5.4) / 10,
          h: (duo.h - 5.4) / 10,
          r: 0.95,
          cx: 0,
          cy: 0,
          hole: { x: 0, y: 4.98, hw: 0.19, hh: 0.19 },
        },
      },
    ],
    params: [{ id: 'open', name: 'Fold', min: 0, max: 180, def: 180, unit: '°' }],
    build: () => ({ left: foldHalf('left'), right: foldHalf('right'), cover: foldCover(), spine: foldSpine() }),
    pose: p => {
      const a = ((180 - (p.open ?? 180)) / 2) * D,
        L = mul(T(-0.045 * Math.sin(a), 0, 0), RY(a))
      return {
        left: L,
        right: mul(T(0.045 * Math.sin(a), 0, 0), RY(-a)),
        cover: mul(L, T(-duo.w / 20, 0, -duo.t / 10), RY(Math.PI)),
        spine: I,
      }
    },
    size: [16.46, 11.78, 0.52],
    rotatable: true,
  },
  {
    ...phoneDef('ipad-pro-13', 'iPad Pro 13″', 'Tablets', 'Tandem OLED slab, 5.1 mm', ipad, [
      C('Space Black', '#3b3b3e', '#3b3b3e'),
      C('Silver', '#d3d4d6', '#d3d4d6'),
    ]),
  },
  {
    id: 'macbook-pro-14',
    name: 'MacBook Pro 14″',
    group: 'Computers',
    blurb: 'Full keyboard deck, movable lid',
    colors: laptopColors,
    decal: 'keyboard',
    screens: [
      {
        id: 'main',
        name: 'Display',
        nodes: ['lid'],
        px: mbp14.px,
        landscape: true,
        rect: {
          w: 30.24,
          h: 19.64,
          r: 0.62,
          cx: 0,
          cy: (mbp14.d - 3.6 - mbp14.topBezel - 98.2) / 10,
          hole: { x: 0, y: 9.82, hw: 1.9, hh: 0.66, r: 0.22 },
        },
      },
    ],
    params: [{ id: 'open', name: 'Lid', min: 0, max: 135, def: 108, unit: '°' }],
    build: () => ({ base: laptopBase(mbp14), lid: laptopLid(mbp14) }),
    pose: p => {
      const h = mbp14
      return {
        base: mul(T(0, 0.12, 0), RX(-Math.PI / 2)),
        lid: mul(T(0, h.base / 10 + 0.15, -(h.d / 2 - 4.2) / 10), RX(-((p.open ?? 108) - 90) * D)),
      }
    },
    size: [31.26, 21, 22.1],
    rotatable: false,
  },
  {
    id: 'studio-display',
    name: 'Studio Display',
    group: 'Computers',
    blurb: '27-inch 5K with a bent-plate stand',
    colors: [C('Silver', '#cfd0d2', '#cfd0d2'), C('Space Black', '#3b3b3e', '#3b3b3e')],
    screens: [
      {
        id: 'main',
        name: 'Display',
        nodes: ['panel'],
        px: display27.px,
        landscape: true,
        rect: { w: 59.67, h: 33.57, r: 0.04, cx: 0, cy: 0 },
      },
    ],
    params: [
      { id: 'tilt', name: 'Tilt', min: -5, max: 25, def: 4, unit: '°' },
      { id: 'height', name: 'Height', min: -6, max: 6, def: 0, step: 0.1, unit: 'cm' },
    ],
    build: () => ({ panel: monitorPanel(display27), stand: monitorStand() }),
    pose: p => ({ panel: mul(T(0, 27.2 + (p.height ?? 0), -1.1), RX(-(p.tilt ?? 4) * D)), stand: T(0, 0, 0) }),
    size: [62.3, 45.6, 16.8],
    rotatable: false,
  },
  {
    id: 'watch-46',
    name: 'Watch Series 11',
    group: 'Watches',
    blurb: 'Domed crystal, knurled crown, sport band',
    colors: [
      C('Jet Black', '#1c1c1e', '#1a1a1c', { metal: 'polished', accent: '#1b1b1d' }),
      C('Silver', '#d0d0d1', '#d0d0d1', { metal: 'blast', accent: '#e6e3dd' }),
      C('Rose Gold', '#e3bfae', '#e3bfae', { metal: 'blast', accent: '#e8cfc4' }),
      C('Slate', '#5a5752', '#5a5752', { metal: 'polished', accent: '#3c4a55' }),
    ],
    screens: [
      {
        id: 'main',
        name: 'Screen',
        nodes: ['case'],
        px: watch46.px,
        rect: { w: 3.26, h: 3.89, r: 0.94, cx: 0, cy: 0 },
      },
    ],
    params: [],
    build: () => ({ case: watchCase(watch46), band: watchBand(watch46) }),
    pose: () => ({ case: I, band: I }),
    size: [3.9, 5.8, 5.8],
    rotatable: false,
  },
  {
    id: 'watch-ultra',
    name: 'Watch Ultra 4',
    group: 'Watches',
    blurb: 'Flat crystal in titanium, guarded crown, scalloped band',
    colors: [
      C('Natural', '#b5aca1', '#b5aca1', { metal: 'blast', accent: '#d5d0c6' }),
      C('Black', '#3a3a3c', '#2c2c2e', { metal: 'blast', accent: '#1c1c1e' }),
      C('Natural, navy band', '#b5aca1', '#b5aca1', { metal: 'blast', accent: '#26344d' }),
    ],
    screens: [
      {
        id: 'main',
        name: 'Screen',
        nodes: ['case'],
        px: ultra49.px,
        rect: { w: 3.29, h: 4.005, r: 0.91, cx: 0, cy: 0 },
      },
    ],
    params: [],
    build: () => ({ case: ultraCase(ultra49), band: watchBand(ultra49) }),
    pose: () => ({ case: I, band: I }),
    size: [4.4, 6.2, 6],
    rotatable: false,
  },
  {
    id: 'phone-generic',
    name: 'Any phone',
    group: 'Generic',
    blurb: 'Set the size, corners and bezel yourself',
    colors: [
      C('Graphite', '#48484b', '#2a2a2c', { metal: 'satin' }),
      C('Light', '#d4d4d3', '#e8e8e6', { metal: 'satin' }),
      C('Coral', '#e58269', '#ef937b', { metal: 'satin' }),
    ],
    screens: p => genericScreen({ ...p, bezel: p.bezel + 1, corner: p.corner }),
    params: [
      { id: 'width', name: 'Width', min: 40, max: 260, def: 72, unit: 'mm', geo: true },
      { id: 'height', name: 'Height', min: 40, max: 320, def: 150, unit: 'mm', geo: true },
      { id: 'depth', name: 'Thickness', min: 4, max: 20, def: 8, step: 0.1, unit: 'mm', geo: true },
      { id: 'corner', name: 'Corner', min: 3, max: 36, def: 13, step: 0.5, unit: 'mm', geo: true },
      { id: 'bezel', name: 'Bezel', min: 0.6, max: 20, def: 1.8, step: 0.1, unit: 'mm', geo: true },
    ],
    build: p => ({
      body: buildPhone({
        kind: 'phone',
        w: p.width,
        h: p.height,
        t: p.depth,
        r: p.corner,
        edge: { front: Math.min(1.4, p.depth / 4), back: Math.min(2, p.depth / 3.5), sq: 2.3 },
        lip: 1,
        screen: { px: [1000, 2000], bezel: p.bezel },
        back: { type: 'glass', edge: 1.3 },
        lenses: [],
        buttons: [],
        usb: false,
      }),
    }),
    pose: () => ({ body: I }),
    size: [7.2, 15, 0.8],
    rotatable: true,
  },
  {
    id: 'card',
    name: 'Floating screen',
    group: 'Generic',
    blurb: 'Just your design as a physical card',
    colors: [
      C('White', '#f2f2f2', '#f2f2f2', { metal: 'satin' }),
      C('Black', '#141416', '#141416', { metal: 'satin' }),
    ],
    screens: genericScreen,
    params: [
      { id: 'width', name: 'Width', min: 20, max: 640, def: 160, unit: 'mm', geo: true },
      { id: 'height', name: 'Height', min: 20, max: 640, def: 100, unit: 'mm', geo: true },
      { id: 'depth', name: 'Thickness', min: 0.4, max: 20, def: 2.4, step: 0.1, unit: 'mm', geo: true },
      { id: 'corner', name: 'Corner', min: 0, max: 60, def: 6, step: 0.5, unit: 'mm', geo: true },
      { id: 'bezel', name: 'Bezel', min: 0, max: 12, def: 0, step: 0.1, unit: 'mm', geo: true },
    ],
    build: p => {
      const o = rrect(p.width, p.height, Math.max(p.corner, 0.05), 0.5, 22),
        r = Math.min(0.3, p.depth / 4),
        z = p.depth / 2
      return {
        body: finish([
          sweep(o, slab({ z0: -z, z1: z - 0.02, r0: r, r1: r, n: 5 }), 'cardBody'),
          sweep(offset(o, -r), slab({ z0: z - 0.1, z1: z, n: 2 }), 'screen'),
        ]),
      }
    },
    pose: () => ({ body: I }),
    size: [16, 10, 0.24],
    rotatable: false,
  },
]
export const deviceById = (id: string) => DEVICES.find(d => d.id === id) ?? DEVICES[0]
export const screensOf = (d: DeviceDef, p: Record<string, number>) =>
  typeof d.screens === 'function' ? d.screens(p) : d.screens
export const defaultParams = (d: DeviceDef) => Object.fromEntries(d.params.map(p => [p.id, p.def]))

const meshes = new Map<string, Record<string, MeshData>>()
/** Geometry is generated once per device, or once per shape for the adjustable ones. */
export function deviceMeshes(d: DeviceDef, p: Record<string, number>) {
  const k =
    d.id +
    d.params
      .filter(q => q.geo)
      .map(q => ':' + (p[q.id] ?? q.def))
      .join('')
  let m = meshes.get(k)
  if (!m) {
    m = d.build({ ...defaultParams(d), ...p })
    if (d.params.some(q => q.geo)) for (const o of meshes.keys()) if (o.startsWith(d.id + ':')) meshes.delete(o)
    meshes.set(k, m)
  }
  return m
}
export interface Style {
  kind: 'real' | 'clay' | 'glass'
  tint?: V3
  finish?: number
}
const decalRect = { w: mbp14.w / 10, h: mbp14.d / 10 }
/** All slot materials for a device in a given style. Screens are filled in by the caller. */
export function slotMaterials(d: DeviceDef, c: Colorway, style: Style): Record<string, Material> {
  const m = deviceMaterials(c),
    black: V3 = [0.012, 0.012, 0.013],
    fr = srgb(c.frame)
  m.keywell = { color: black, rough: 0.5 }
  m.key = {
    color: [0.014, 0.014, 0.0155],
    rough: 0.5,
    spec: 0.45,
    color2: [0.62, 0.62, 0.62],
    decal: { ...decalRect, channel: 1 },
    finish: 'blast',
    finishScale: 90,
    finishStrength: 0.05,
  }
  m.touchid = { color: [0.01, 0.01, 0.011], rough: 0.12, coat: 1, coatRough: 0.05 }
  if (d.decal) m.frame = { ...m.frame, color2: [0.004, 0.004, 0.004], decal: { ...decalRect, channel: 0 } }
  m.trackpad = { ...m.frame, decal: undefined, metal: 0.9, rough: 0.4, finishStrength: 0.02, coat: 0.3, coatRough: 0.3 }
  m.rubber = { color: [0.016, 0.016, 0.017], rough: 0.75 }
  m.hinge = { color: mixC(fr, black, 0.86), metal: 0.8, rough: 0.42 }
  m.hingeMetal = { ...m.lensRing2, aniso: 0, misc: 0, rough: 0.2 }
  m.crown = { ...m.frame, rough: 0.22, finish: 'none' }
  m.orange = { color: srgb('#ee6a2c'), rough: 0.38, spec: 0.5 }
  m.crownCap = { ...m.frame, rough: 0.16, finish: 'none' }
  m.band = {
    color: srgb(c.accent ?? '#222224'),
    rough: 0.58,
    spec: 0.42,
    sheen: 0.05,
    finish: 'blast',
    finishScale: 45,
    finishStrength: 0.02,
  }
  m.cardBody = { color: srgb(c.back), rough: 0.45, spec: 0.5 }
  if (c.metal === 'satin' && d.group === 'Generic') m.frame = { ...m.frame, rough: 0.3 }
  if (style.kind === 'clay') {
    const base = style.tint ?? srgb('#e9e6e1'),
      dark = base.map(v => v * 0.82) as V3
    for (const k of Object.keys(m)) {
      if (k === 'screen') continue
      const deep = /gasket|gap|hole|port|lensMask|lensBarrel|keywell|hinge$/.test(k),
        a = clay(
          deep ? (base.map(v => v * 0.35) as V3) : /lens|flash|island|key|button|trackpad|crown/.test(k) ? dark : base
        )
      m[k] = a
    }
  }
  if (style.kind === 'glass') {
    const t = style.tint ?? [0.92, 0.95, 0.98]
    for (const k of ['frame', 'back', 'button', 'cardBody', 'band', 'crown', 'trackpad', 'islandGlass'])
      m[k] = {
        kind: 'glass',
        color: [1, 1, 1],
        ior: 1.46,
        rough: 0.02 + 0.65 * (style.finish ?? 0.4),
        absorb: t.map(v => (1 - v) * 1.6 + 0.02) as V3,
        misc: 0.7,
      }
    for (const k of ['port', 'portTongue', 'hole', 'screw', 'screwHead', 'lensMask'])
      m[k] = { color: mixC(t, [0.5, 0.5, 0.52], 0.4), rough: 0.6 }
    for (const k of ['lensRing', 'lensRing2', 'antenna', 'gasket', 'gap'])
      m[k] = { color: mixC(t, [1, 1, 1], 0.4), rough: 0.5 }
  }
  return m
}

/** Keyboard legends (green) and speaker perforation (red), drawn in deck space so they register with the geometry. */
export function keyboardDecal(KEYS: { w: number; t: string; s?: string }[][]): OffscreenCanvas {
  const W = 4096,
    k = W / mbp14.w,
    H = Math.round(mbp14.d * k),
    c = new OffscreenCanvas(W, H),
    g = c.getContext('2d')!
  g.fillStyle = '#000'
  g.fillRect(0, 0, W, H)
  const X = (x: number) => (x + mbp14.w / 2) * k,
    Y = (y: number) => (mbp14.d / 2 - y) * k,
    u = mbp14.unit,
    kw = 14.5 * u,
    kh = 6 * u
  g.fillStyle = '#f00'
  for (const s of [-1, 1])
    for (let i = 0; i < 10; i++)
      for (let j = 0; j < 82; j++) {
        const x = s * (kw / 2 + 3.6 + i * 1.12),
          y = mbp14.keyY + kh / 2 - 1 - j * 1.35 - (i & 1) * 0.67
        g.beginPath()
        g.arc(X(x), Y(y), 0.31 * k, 0, 7)
        g.fill()
      }
  g.fillStyle = '#0f0'
  g.textBaseline = 'middle'
  const f = (mm: number, w = 400) => `${w} ${mm * k}px "Segoe UI","Helvetica Neue",Arial,sans-serif`
  KEYS.forEach((row, j) => {
    let x = -kw / 2
    const y = mbp14.keyY + kh / 2 - (j + 0.5) * u
    for (const q of row) {
      const cx = x + (q.w * u) / 2,
        w = q.w * u - 2.5,
        L = x + 1.25,
        R = L + w
      x += q.w * u
      if (!q.t) continue
      if (q.t === '▲▼') {
        for (const s of [1, -1]) tri(cx, y + s * (u / 4 - 0.35), s > 0 ? 0 : 2)
      } else if (q.t === '◀') tri(cx, y - u / 4 + 0.35, 3)
      else if (q.t === '▶') tri(cx, y - u / 4 + 0.35, 1)
      else if (q.t.length > 1 && !/^F\d/.test(q.t)) {
        const right = cx > 60 || (j === 5 && cx > 0)
        g.font = f(2.35)
        g.textAlign = right ? 'right' : 'left'
        g.fillText(q.t, X(right ? R - 1.6 : L + 1.6), Y(y - u / 2 + 4.1))
      } else if (/^F\d/.test(q.t)) {
        g.font = f(2.0)
        g.textAlign = 'center'
        g.fillText(q.t, X(cx), Y(y - 4.4))
        fIcon(+q.t.slice(1), X(cx), Y(y + 1.4))
      } else if (q.s) {
        g.font = f(3.7)
        g.textAlign = 'center'
        g.fillText(q.s, X(cx), Y(y + 3.2))
        g.fillText(q.t, X(cx), Y(y - 3.0))
      } else {
        g.font = f(4.9)
        g.textAlign = 'center'
        g.fillText(q.t, X(cx), Y(y - 0.2))
      }
    }
  })
  function fIcon(n: number, x: number, y: number) {
    // small generic function glyphs
    g.save()
    g.translate(x, y)
    g.lineWidth = 0.3 * k
    g.strokeStyle = '#0f0'
    g.lineCap = 'round'
    const L = (...p: number[]) => {
        g.beginPath()
        g.moveTo(p[0] * k, p[1] * k)
        for (let i = 2; i < p.length; i += 2) g.lineTo(p[i] * k, p[i + 1] * k)
        g.stroke()
      },
      O = (r: number, a = 0, b = 7) => {
        g.beginPath()
        g.arc(0, 0, r * k, a, b)
        g.stroke()
      },
      P = (x0: number, s: number) => {
        g.beginPath()
        g.moveTo(x0 * k, -1 * k)
        g.lineTo((x0 + 1.5 * s) * k, 0)
        g.lineTo(x0 * k, 1 * k)
        g.fill()
      }
    if (n < 3) {
      O(n * 0.32 + 0.3)
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4,
          r = n * 0.32 + 0.95
        L(Math.cos(a) * r, Math.sin(a) * r, Math.cos(a) * (r + 0.4), Math.sin(a) * (r + 0.4))
      }
    } else if (n === 3) {
      g.strokeRect(-1.8 * k, -1.2 * k, 2 * k, 1.6 * k)
      g.strokeRect(0.6 * k, -1.2 * k, 1.2 * k, 1 * k)
      g.strokeRect(-0.6 * k, 0.8 * k, 2.4 * k, 0.8 * k)
    } else if (n === 4) {
      O(1.05)
      L(0.8, 0.8, 1.7, 1.7)
    } else if (n === 5) {
      g.beginPath()
      g.roundRect(-0.6 * k, -1.7 * k, 1.2 * k, 2.2 * k, 0.6 * k)
      g.stroke()
      O(1.2, 0.2, 2.94)
      L(0, 1.2, 0, 1.8)
    } else if (n === 6) {
      O(1.3, 0.4, 4.4)
      g.beginPath()
      g.arc(0.8 * k, -0.5 * k, 1.1 * k, 1.5, 3.4)
      g.stroke()
    } else if (n === 7) {
      P(0, -1)
      P(1.6, -1)
    } else if (n === 8) {
      P(-1.7, 1)
      L(0.5, -0.9, 0.5, 0.9)
      L(1.3, -0.9, 1.3, 0.9)
    } else if (n === 9) {
      P(0, 1)
      P(-1.6, 1)
    } else {
      L(-1.7, -0.5, -1, -0.5, 0, -1.3, 0, 1.3, -1, 0.5, -1.7, 0.5, -1.7, -0.5)
      if (n > 10) {
        g.beginPath()
        g.arc(0, 0, 1.1 * k, -0.7, 0.7)
        g.stroke()
      }
      if (n > 11) {
        g.beginPath()
        g.arc(0, 0, 1.9 * k, -0.7, 0.7)
        g.stroke()
      }
    }
    g.restore()
  }
  function tri(x: number, y: number, r: number) {
    g.save()
    g.translate(X(x), Y(y))
    g.rotate((r * Math.PI) / 2)
    g.beginPath()
    g.moveTo(0, -1.05 * k)
    g.lineTo(1.15 * k, 0.8 * k)
    g.lineTo(-1.15 * k, 0.8 * k)
    g.fill()
    g.restore()
  }
  return c
}
