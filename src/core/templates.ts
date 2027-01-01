import type { DeviceItem, Doc, Overlay } from './doc'
import { newDevice, newDoc, newOverlay, newScreen, resolvePath } from './doc'
import { putPaper, putPlace } from './place'
import { ENV } from '../engine/environments'
import { fxById, fxPath, fxStyle } from './fx'
import { applyRig } from '../engine/rigs'
import { SETS } from '../engine/sets'
import { restY, sizeOf } from './compose'
import { NOTICE } from './demo'
import { moveById, runMove, writeKeys } from './moves'
import type { Ease } from './ease'
import { compileFilm } from '../agent/film'
import { FILMS } from './films'
export interface Template {
  id: string
  name: string
  note: string
  kind: 'Films' | 'Motion' | 'Stills' | 'Store'
  make: () => Doc
  /** moment for the thumbnail */ at?: number
}
export const useSet = (d: Doc, id: string, o: Partial<Doc['set']> = {}) => {
  const s = SETS.find(q => q.id === id) ?? SETS[1]
  d.set = { kind: s.id, color: s.color, color2: s.color2, rough: s.rough, gloss: 0, scale: 1, ...o }
}
const dv = (def: string, o: Partial<DeviceItem> = {}) => {
  const v = newDevice(def, { screens: { main: newScreen() }, ...o })
  if (o.y === undefined && !v.ground) v.y = restY(v)
  return v
}
const flat = (def: string, o: Partial<DeviceItem> = {}) => dv(def, { rx: -90, ground: true, y: 0, ...o })
/** Distance at which `h` cm fills fraction `f` of the frame height. */
const fit = (d: Doc, h: number, f: number) => {
  const a = d.w / d.h
  d.cam.dist = ((h / f) * d.cam.focal) / (36 / Math.max(1, a))
}
interface B {
  w?: number
  h?: number
  dur?: number
  rig: string
  set: string
  so?: Partial<Doc['set']>
  cam: Partial<Doc['cam']>
  fit?: [number, number]
  dev: DeviceItem[]
  ov?: Overlay[]
  ex?: number
  grade?: Partial<Doc['grade']>
  bg?: Partial<Doc['bg']>
  /** wallpaper, with changes */ paper?: [string, Partial<Doc['bg']>?]
  /** environment, shown behind unless `show` is false */ place?: [
    string,
    { show?: boolean; turn?: number; level?: number }?,
  ]
  shadow?: Partial<Doc['shadow']>
  level?: number
  turn?: number
  moves?: [string, number, number, number?][]
  keys?: [string, [number, number | string, Ease?][]][]
  then?: (d: Doc) => void
}
const build = (name: string, b: B) => (): Doc => {
  const d = newDoc({ name, w: b.w ?? 1920, h: b.h ?? 1080, duration: b.dur ?? 6 })
  d.devices = b.dev.map(v => ({ ...structuredClone(v), id: Math.random().toString(36).slice(2, 9) }))
  const back = new Map(b.dev.map((v, i) => [v.id, d.devices[i].id]))
  d.overlays = (b.ov ?? []).map(o => {
    const n = { ...structuredClone(o), id: Math.random().toString(36).slice(2, 9) }
    if (n.anchor) n.anchor.dev = back.get(n.anchor.dev) ?? d.devices[0].id
    return n
  })
  Object.assign(d.cam, b.cam)
  Object.assign(d.bg, b.bg)
  Object.assign(d.shadow, b.shadow)
  applyRig(d, b.rig)
  d.rig.intensity = b.level ?? 1
  d.rig.rotate = b.turn ?? 0
  useSet(d, b.set, b.so)
  if (b.place) putPlace(d, ENV + b.place[0], { show: true, ...b.place[1] })
  if (b.paper) putPaper(d, ...b.paper)
  if (b.place || b.paper) Object.assign(d.bg, b.bg)
  d.exposure = b.ex ?? 0
  Object.assign(d.grade, b.grade)
  if (b.fit) fit(d, ...b.fit)
  b.then?.(d)
  for (const [m, t, dur, i] of b.moves ?? []) runMove(d, moveById(m), d.devices[i ?? 0]?.id ?? '', t, dur)
  for (const [p, k] of b.keys ?? [])
    writeKeys(
      d,
      p
        .replace(/dev:(\d+)/, (_, i) => 'dev:' + d.devices[+i].id)
        .replace(/ov:(\d+)/, (_, i) => 'ov:' + d.overlays[+i].id),
      k.map(([t, v, e]) => ({ t, v, ...(e ? { e } : {}) }))
    )
  return d
}
const P = 'iphone-18-pro'
/** A phone or laptop with an invented app on it. */
const ap = (def: string, demo: string, o: Partial<DeviceItem> = {}, s: Parameters<typeof newScreen>[0] = {}) =>
  dv(def, { screens: { main: newScreen({ demo: 'app:' + demo, ...s }) }, ...o })
/** Put a ready-made effect on, with settings of your own on top. */
const wear = (d: Doc, id: string, style: string, screen = '', more: Record<string, number | string> = {}) => {
  const f = fxById(id)!,
    set = fxStyle(f, style, screen)
  for (const k in more)
    set[
      fxPath(
        f,
        f.params.find(p => p.key === k)!,
        screen
      )
    ] = more[k]
  for (const p in set) {
    const r = resolvePath(d, p)
    if (r) r[0][r[1]] = set[p]
  }
}
export const TEMPLATES: Template[] = [
  ...FILMS.map((f): Template => ({
    id: f.id,
    name: f.name,
    note: f.note,
    kind: 'Films',
    at: f.at,
    make: () => compileFilm({ name: f.name, ...f.film }),
  })),
  {
    id: 'hero',
    name: 'Quiet hero',
    note: 'One phone, soft light, slow arc',
    kind: 'Motion',
    at: 6,
    make: build('Quiet hero', {
      rig: 'daylight',
      set: 'cyc',
      so: { color: '#cdd3c6' },
      cam: { ty: 7, az: 4, el: 5, focal: 90, fstop: 4 },
      fit: [15, 0.84],
      ex: 0.12,
      dev: [ap(P, 'money', { ry: -30 })],
      moves: [['orbit', 0, 6]],
    }),
  },
  {
    id: 'trio',
    name: 'Floating trio',
    note: 'Three screens drift over silk',
    kind: 'Motion',
    at: 4,
    make: build('Floating trio', {
      dur: 8,
      rig: 'catalog',
      set: 'none',
      paper: ['silk', { speed: 0.5 }],
      place: ['studio', { show: false, level: 0.8 }],
      shadow: { kind: 'none' },
      cam: { tx: 0, ty: 7.4, az: -12, el: 2, roll: -4, focal: 70, fstop: 5.6, focus: 1 },
      fit: [15, 0.74],
      dev: [
        ap(P, 'travel', { x: 0, y: 7.6, z: 3, ry: -6, color: 1 }),
        ap(P, 'money', { x: -9.4, y: 5.6, z: -3, ry: 20, rz: 5, color: 2 }),
        ap(P, 'chat', { x: 9.4, y: 9.4, z: -3, ry: -22, rz: 5, color: 0 }),
      ],
      keys: [
        [
          'cam/az',
          [
            [0, -16, 'flow'],
            [8, 14],
          ],
        ],
        [
          'cam/dist',
          [
            [0, 80, 'flow'],
            [8, 66],
          ],
        ],
        [
          'dev:0/y',
          [
            [0, 7.3, 'flow'],
            [4, 8, 'flow'],
            [8, 7.3],
          ],
        ],
        [
          'dev:1/y',
          [
            [0, 6.2, 'flow'],
            [3.4, 5.2, 'flow'],
            [8, 6.3],
          ],
        ],
        [
          'dev:2/y',
          [
            [0, 8.8, 'flow'],
            [4.6, 10, 'flow'],
            [8, 9],
          ],
        ],
        [
          'dev:1/ry',
          [
            [0, 26, 'flow'],
            [8, 14],
          ],
        ],
        [
          'dev:2/ry',
          [
            [0, -14, 'flow'],
            [8, -26],
          ],
        ],
      ],
    }),
  },
  {
    id: 'wall',
    name: 'Wall of screens',
    note: 'Twelve phones on a slant, columns sliding past each other',
    kind: 'Motion',
    at: 3.5,
    make: build('Wall of screens', {
      dur: 8,
      rig: 'daylight',
      set: 'none',
      bg: { kind: 'linear', c0: '#dcd8f5', c1: '#f6ddd2', angle: 60 },
      shadow: { kind: 'wall', strength: 0.6, distance: 1.6 },
      cam: { tx: -3, ty: 8, tz: 0, az: -24, el: 20, roll: -20, focal: 60, fstop: 11 },
      fit: [22, 0.94],
      dev: ['fit', 'travel', 'money', 'chat', 'music', 'chat', 'travel', 'fit', 'money', 'fit', 'music', 'travel'].map(
        (a, i) =>
          ap(
            P,
            a,
            { x: ((i % 4) - 1.5) * 8.3, y: 8 + (((i / 4) | 0) - 1) * 16.4, z: 0, color: [2, 0, 1, 0][i % 4] },
            a === 'travel' && i > 3 ? { scroll: 1 } : {}
          )
      ),
      keys: [
        ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i): [string, [number, number, Ease?][]] => {
          const y = 8 + (((i / 4) | 0) - 1) * 16.4,
            k = i % 2 ? 5 : -5
          return [
            'dev:' + i + '/y',
            [
              [0, y - k, 'flow'],
              [8, y + k],
            ],
          ]
        }),
        [
          'cam/az',
          [
            [0, -28, 'flow'],
            [8, -14],
          ],
        ],
      ],
    }),
  },
  {
    id: 'macro',
    name: 'Into the screen',
    note: 'So close the pixels show, then back out',
    kind: 'Motion',
    at: 2.8,
    make: build('Into the screen', {
      dur: 8,
      rig: 'noir',
      set: 'none',
      paper: ['rose', { dim: 0.32, blur: 5 }],
      shadow: { kind: 'none' },
      cam: { tx: -1.4, ty: 8.6, tz: 0.4, az: 34, el: 6, roll: -6, focal: 90, fstop: 11 },
      ex: 0.4,
      grade: { bloom: 0.35, grain: 0.3 },
      dev: [ap(P, 'music', { color: 0 }, { pixels: 1 })],
      keys: [
        [
          'cam/az',
          [
            [0, 42, 'flow'],
            [3, 30, 'flow'],
            [5, 14, 'flow'],
            [8, -14],
          ],
        ],
        [
          'cam/el',
          [
            [0, 12, 'flow'],
            [3, 4, 'flow'],
            [8, 3],
          ],
        ],
        [
          'cam/roll',
          [
            [0, -11, 'flow'],
            [4, -3, 'flow'],
            [8, 0],
          ],
        ],
        [
          'cam/tx',
          [
            [0, -2.4, 'flow'],
            [3, 1.4, 'flow'],
            [5.6, 0],
            [8, 0],
          ],
        ],
        [
          'cam/ty',
          [
            [0, 9.8, 'flow'],
            [3, 5.4, 'flow'],
            [5.6, 7.3],
            [8, 7.4],
          ],
        ],
        [
          'cam/dist',
          [
            [0, 11, 'flow'],
            [3, 12, 'cine'],
            [6, 86, 'flow'],
            [8, 78],
          ],
        ],
        [
          'dev:0/screens/main/scroll',
          [
            [0, 0, 'linear'],
            [8, 1],
          ],
        ],
      ],
    }),
  },
  {
    id: 'duo',
    name: 'Laptop and phone',
    note: 'The same product on two screens, at dusk',
    kind: 'Motion',
    at: 5,
    make: build('Laptop and phone', {
      dur: 7,
      rig: 'daylight',
      set: 'none',
      place: ['dusk'],
      cam: { tx: 5.6, ty: 9.6, az: -14, el: 7, focal: 60, fstop: 5.6 },
      fit: [23, 0.72],
      dev: [
        ap(
          'macbook-pro-14',
          'board',
          { ry: 8, x: 0, color: 1 },
          { chrome: 'browser', url: 'yourapp.com', brightness: 0.86 }
        ),
        ap(P, 'money', { x: 17.5, z: 11, ry: -16, color: 1 }),
      ],
      moves: [['open', 0.2, 2.4]],
      keys: [
        [
          'cam/az',
          [
            [0, -30, 'cine'],
            [7, 2],
          ],
        ],
        [
          'cam/dist',
          [
            [0, 100, 'cine'],
            [7, 88],
          ],
        ],
        [
          'dev:1/ry',
          [
            [0, 150, 'hold'],
            [1.4, 150, 'settle'],
            [3.6, -16],
          ],
        ],
      ],
    }),
  },
  {
    id: 'city',
    name: 'City lights',
    note: 'Night by the river, neon along the metal',
    kind: 'Motion',
    at: 6.2,
    make: build('City lights', {
      dur: 7,
      rig: 'noir',
      set: 'none',
      place: ['city', { level: 0.6 }],
      shadow: { strength: 0.5 },
      bg: { blur: 4.2 },
      cam: { ty: 7.2, az: -24, el: -3, roll: 5, focal: 70, fstop: 4 },
      fit: [15, 0.8],
      grade: { bloom: 0.3, grain: 0.25 },
      dev: [ap(P, 'fit', { ry: 4, color: 0 }, { gloss: 0.15, brightness: 1.1 })],
      keys: [
        [
          'cam/az',
          [
            [0, -34, 'flow'],
            [7, 22],
          ],
        ],
        [
          'cam/roll',
          [
            [0, 8, 'flow'],
            [7, -4],
          ],
        ],
        [
          'cam/dist',
          [
            [0, 62, 'flow'],
            [3.5, 70, 'flow'],
            [7, 60],
          ],
        ],
      ],
    }),
  },
  {
    id: 'beach',
    name: 'On the sand',
    note: 'Hard sun, real sea behind',
    kind: 'Stills',
    make: build('On the sand', {
      w: 1600,
      h: 2000,
      rig: 'daylight',
      set: 'none',
      place: ['beach'],
      cam: { ty: 7.4, az: 12, el: 5, roll: -3, focal: 60, fstop: 4 },
      fit: [15, 0.62],
      dev: [ap(P, 'travel', { ry: -22, rx: -6, color: 1 })],
      moves: [['drift', 0, 6]],
    }),
  },
  {
    id: 'pair',
    name: 'Watch and phone',
    note: 'A matched pair on black cloth',
    kind: 'Stills',
    make: build('Watch and phone', {
      w: 1600,
      h: 1600,
      rig: 'overhead',
      set: 'none',
      paper: ['ink', { detail: 0.35 }],
      place: ['blackbox', { show: false }],
      cam: { tx: 1.6, ty: 6.4, az: -14, el: 9, focal: 85, fstop: 8 },
      fit: [15, 0.74],
      dev: [
        ap(P, 'fit', { x: -2.2, ry: 16, color: 0 }),
        dv('watch-46', { x: 4.8, z: 9.5, ry: -18, color: 0, ground: true }),
      ],
      moves: [['drift', 0, 6]],
    }),
  },
  {
    id: 'palm',
    name: 'Plinth in the sun',
    note: 'Leaf shadows on plaster',
    kind: 'Stills',
    make: build('Plinth in the sun', {
      w: 1600,
      h: 2000,
      rig: 'palm',
      set: 'plinth',
      so: { color: '#dcc3a4', color2: '#d3b38f' },
      cam: { ty: 6.2, az: 14, el: 9, focal: 80, fstop: 5.6 },
      fit: [15, 0.52],
      dev: [ap(P, 'travel', { ry: -8, color: 1 })],
      moves: [['drift', 0, 6]],
    }),
  },
  {
    id: 'halo',
    name: 'Halo touch',
    note: 'A press sends light through the display and the air',
    kind: 'Motion',
    at: 4.6,
    make: build('Halo touch', {
      dur: 12,
      rig: 'noir',
      set: 'none',
      bg: { kind: 'color', c0: '#1a1a1b' },
      shadow: { strength: 0 },
      cam: { tx: 0.1, ty: 12.7, tz: 0, az: -30, el: -14, roll: 17, dist: 17, focal: 60, fstop: 13 },
      grade: { grain: 0.8, vignette: 0.12 },
      dev: [
        dv(P, {
          screens: {
            main: newScreen({
              demo: 'notice',
              ...NOTICE,
              halo: 1,
              haloSize: 1.15,
              haloHue: 24,
              touch: 0,
              wave: 0,
              glow: 1,
              pixels: 0,
            }),
          },
        }),
      ],
      then: d => {
        d.rig.lights = d.rig.lights.slice(0, 1).map(l => ({ ...l, power: l.power * 0.12, visible: false }))
        d.rig.ambient = 0.03
      },
      keys: [
        [
          'cam/az',
          [
            [0, -32, 'flow'],
            [2.6, -28, 'flow'],
            [5, -14, 'flow'],
            [7, 2, 'flow'],
            [8.6, 16, 'flow'],
            [10.2, -12, 'flow'],
            [12, -30],
          ],
        ],
        [
          'cam/el',
          [
            [0, -16, 'flow'],
            [2.6, -14, 'flow'],
            [5, -4, 'flow'],
            [7, 5, 'flow'],
            [8.6, 3, 'flow'],
            [10.2, -9, 'flow'],
            [12, -15],
          ],
        ],
        [
          'cam/roll',
          [
            [0, 19, 'flow'],
            [2.6, 16, 'flow'],
            [5, 8, 'flow'],
            [7, -3, 'flow'],
            [8.6, -7, 'flow'],
            [10.2, 10, 'flow'],
            [12, 18],
          ],
        ],
        [
          'cam/dist',
          [
            [0, 17, 'flow'],
            [2.6, 17.5, 'flow'],
            [5, 20, 'flow'],
            [7, 31, 'flow'],
            [8.6, 21, 'flow'],
            [10.2, 18, 'flow'],
            [12, 17],
          ],
        ],
        [
          'grade/wire',
          [
            [0, 0, 'hold'],
            [1.3, 1, 'hold'],
            [2.2, 0],
          ],
        ],
        [
          'dev:0/screens/main/touch',
          [
            [2.95, 0, 'out'],
            [3.25, 1, 'smooth'],
            [5.2, 0.85, 'smooth'],
            [9.4, 1, 'smooth'],
            [10.6, 0],
          ],
        ],
        [
          'dev:0/screens/main/wave',
          [
            [2.95, 0, 'settle'],
            [3.9, 0.115, 'inout'],
            [4.9, 0.06, 'inout'],
            [6.1, 0.13, 'inout'],
            [7.4, 0.085, 'inout'],
            [8.6, 0.13, 'inout'],
            [9.4, 0.1, 'inout'],
            [10.6, 0.5],
          ],
        ],
      ],
    }),
  },
  {
    id: 'pearl',
    name: 'Pearl touch',
    note: 'White phone in daylight, a rainbow edge and a swell of glass',
    kind: 'Motion',
    at: 2.3,
    make: build('Pearl touch', {
      dur: 8,
      rig: 'daylight',
      set: 'none',
      bg: { kind: 'color', c0: '#eeecea' },
      shadow: { strength: 0 },
      cam: { tx: 0, ty: 8.2, tz: 0, az: -22, el: 2, roll: 7, dist: 60, focal: 75, fstop: 5.6 },
      dev: [dv(P, { screens: { main: newScreen({ demo: 'notice-light', ...NOTICE, glow: 1, pixels: 0 }) } })],
      then: d => {
        const at = `dev:${d.devices[0].id}/screens/main`
        wear(d, 'halo', 'pearl', at)
        wear(d, 'wave', 'glass', at, { amount: 0 })
        wear(d, 'lens', 'prime')
        d.grade.vignette = 0
      },
      moves: [
        ['notify', 1.5, 2.4],
        ['press', 5, 2.4],
      ],
      keys: [
        [
          'cam/az',
          [
            [0, -26, 'flow'],
            [4, -6, 'flow'],
            [8, 20],
          ],
        ],
        [
          'cam/roll',
          [
            [0, 9, 'flow'],
            [4, 2, 'flow'],
            [8, -6],
          ],
        ],
        [
          'cam/dist',
          [
            [0, 62, 'flow'],
            [4, 50, 'flow'],
            [8, 60],
          ],
        ],
      ],
    }),
  },
  {
    id: 'cutout',
    name: 'Transparent cut-out',
    note: 'Phone and shadow, no backdrop',
    kind: 'Stills',
    make: build('Transparent cut-out', {
      w: 2000,
      h: 2000,
      rig: 'catalog',
      set: 'none',
      bg: { kind: 'none' },
      cam: { ty: 7.4, az: 0, el: 10, focal: 85, fstop: 5.6, dof: false },
      fit: [15, 0.72],
      dev: [ap(P, 'chat', { ry: -30 })],
    }),
  },
  {
    id: 'store',
    name: 'Headline on top',
    note: '1320 × 2868, the whole phone',
    kind: 'Store',
    make: build('Headline on top', {
      w: 1320,
      h: 2868,
      rig: 'catalog',
      set: 'none',
      bg: { kind: 'linear', c0: '#e9f7cf', c1: '#b6e07a', angle: 180 },
      shadow: { kind: 'none' },
      cam: { ty: 8.6, az: 0, el: 0, focal: 100, dof: false },
      fit: [15, 0.74],
      dev: [ap(P, 'money', {}, { gloss: 0.2 })],
      ov: [
        newOverlay('text', {
          text: 'Know where\nit all goes',
          font: 'Schibsted Grotesk',
          weight: 700,
          size: 132,
          leading: 1.02,
          color: '#0c2b20',
          y: 0.105,
          width: 0.9,
        }),
      ],
    }),
  },
  {
    id: 'storetilt',
    name: 'Off the edge',
    note: '1320 × 2868, tilted and cropped over a wallpaper',
    kind: 'Store',
    make: build('Off the edge', {
      w: 1320,
      h: 2868,
      rig: 'daylight',
      set: 'none',
      paper: ['petals', { zoom: 1.5 }],
      shadow: { kind: 'wall', strength: 0.5, distance: 5 },
      cam: { tx: -1.2, ty: 10.4, az: 0, el: 0, focal: 70, dof: false },
      fit: [15, 0.78],
      dev: [ap(P, 'chat', { ry: 24, rz: -10, rx: 6, color: 1 })],
      ov: [
        newOverlay('text', {
          text: 'Closer than\na call',
          font: 'Inter Tight',
          weight: 700,
          size: 142,
          leading: 1,
          color: '#ffffff',
          y: 0.105,
          width: 0.92,
        }),
      ],
    }),
  },
  {
    id: 'storepair',
    name: 'Two screens',
    note: '1320 × 2868, one in front of the other',
    kind: 'Store',
    make: build('Two screens', {
      w: 1320,
      h: 2868,
      rig: 'daylight',
      set: 'none',
      paper: ['haze', { grain: 0.15 }],
      shadow: { kind: 'wall', strength: 0.4, distance: 6 },
      cam: { tx: 0, ty: 10.2, az: 0, el: 0, focal: 85, dof: false },
      fit: [15, 0.54],
      dev: [
        ap(P, 'travel', { x: -2.3, y: 6.6, z: 3, ry: 12, rz: 3, color: 1 }),
        ap(P, 'travel', { x: 2.9, y: 9.2, z: -3, ry: -12, rz: 3, color: 1 }, { scroll: 1 }),
      ],
      ov: [
        newOverlay('text', {
          text: 'Somewhere\nnew by Friday',
          font: 'Fraunces',
          weight: 600,
          size: 128,
          leading: 1.02,
          color: '#4a1b14',
          y: 0.105,
          width: 0.92,
        }),
      ],
    }),
  },
]
void sizeOf
