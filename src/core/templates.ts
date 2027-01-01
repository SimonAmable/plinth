import type { DeviceItem, Doc, Overlay } from './doc'
import { newDevice, newDoc, newOverlay, newScreen, resolvePath } from './doc'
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
  d.exposure = b.ex ?? 0
  Object.assign(d.grade, b.grade)
  if (b.fit) fit(d, ...b.fit)
  b.then?.(d)
  for (const [m, t, dur, i] of b.moves ?? []) runMove(d, moveById(m), d.devices[i ?? 0]?.id ?? '', t, dur)
  for (const [p, k] of b.keys ?? [])
    writeKeys(
      d,
      p
        .replace(/dev:(\d)/, (_, i) => 'dev:' + d.devices[+i].id)
        .replace(/ov:(\d)/, (_, i) => 'ov:' + d.overlays[+i].id),
      k.map(([t, v, e]) => ({ t, v, ...(e ? { e } : {}) }))
    )
  return d
}
const P = 'iphone-18-pro'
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
      so: { color: '#d6cfc4' },
      cam: { ty: 7, az: 4, el: 5, focal: 90, fstop: 4 },
      fit: [15, 0.84],
      ex: 0.12,
      dev: [dv(P, { ry: -30 })],
      moves: [['orbit', 0, 6]],
    }),
  },
  {
    id: 'launch',
    name: 'Launch film',
    note: 'Four shots, cut together',
    kind: 'Motion',
    at: 11.4,
    make: build('Launch film', {
      dur: 12,
      rig: 'overhead',
      set: 'gloss',
      so: { color: '#212226' },
      ex: 0.85,
      cam: { tx: -5.9, ty: 7.1, az: 4, el: 4, focal: 100, fstop: 5.6 },
      dev: [dv(P, { ry: -24, color: 2 })],
      ov: [
        newOverlay('text', {
          text: 'Say hello to\nyour new app',
          align: 'left',
          size: 104,
          weight: 600,
          width: 0.42,
          x: 0.29,
          y: 0.46,
          tracking: -0.012,
          leading: 1.04,
          intro: 'words',
          start: 8.7,
          introDur: 1,
        }),
      ],
      keys: [
        [
          'cam/az',
          [
            [0, 112, [0.2, 0.62, 0.58, 0.9]],
            [2.8, 164, 'hold'],
            [2.833, -96, [0.2, 0.62, 0.58, 0.9]],
            [4.9, -58, 'hold'],
            [4.933, 34, 'linear'],
            [7.9, 14, 'hold'],
            [7.933, -12, [0.2, 0.62, 0.58, 0.9]],
            [12, 5],
          ],
        ],
        [
          'cam/el',
          [
            [0, 20, [0.2, 0.62, 0.58, 0.9]],
            [2.8, 8, 'hold'],
            [2.833, 5, 'linear'],
            [4.9, 14, 'hold'],
            [4.933, 7, 'hold'],
            [7.933, 4],
          ],
        ],
        [
          'cam/tx',
          [
            [0, -0.4, 'hold'],
            [2.833, 0, 'hold'],
            [7.933, -5.9],
          ],
        ],
        [
          'cam/ty',
          [
            [0, 12.5, 'hold'],
            [2.833, 9.4, 'inout'],
            [4.9, 11.6, 'hold'],
            [4.933, 8.6, 'linear'],
            [7.9, 7.6, 'hold'],
            [7.933, 7.1],
          ],
        ],
        [
          'cam/dist',
          [
            [0, 43, [0.2, 0.62, 0.58, 0.9]],
            [2.8, 31, 'hold'],
            [2.833, 30, 'linear'],
            [4.9, 35, 'hold'],
            [4.933, 74, 'linear'],
            [7.9, 66, 'hold'],
            [7.933, 104, [0.2, 0.62, 0.58, 0.9]],
            [12, 85],
          ],
        ],
        [
          'cam/focus',
          [
            [0, 1.2, 'hold'],
            [2.833, 0],
          ],
        ],
        [
          'cam/fstop',
          [
            [0, 7, 'hold'],
            [2.833, 18, 'hold'],
            [7.933, 5.6],
          ],
        ],
        [
          'rig/rotate',
          [
            [0, 150, [0.2, 0.62, 0.58, 0.9]],
            [2.8, 196, 'hold'],
            [2.833, -120, 'linear'],
            [4.9, -60, 'hold'],
            [4.933, 0, 'hold'],
            [7.933, -60, [0.2, 0.62, 0.58, 0.9]],
            [12, 0],
          ],
        ],
        [
          'dev:0/ry',
          [
            [0, 0, 'hold'],
            [7.933, -212, 'glide'],
            [10.6, -24],
          ],
        ],
        [
          'dev:0/screens/main/scroll',
          [
            [4.933, 0, 'hold'],
            [5.4, 0, 'inout'],
            [7.6, 1, 'hold'],
            [7.933, 0],
          ],
        ],
      ],
    }),
  },
  {
    id: 'noir',
    name: 'Out of black',
    note: 'Rim lights find the edges',
    kind: 'Motion',
    at: 5,
    make: build('Out of black', {
      rig: 'noir',
      set: 'gloss',
      so: { color: '#2c2d31' },
      cam: { ty: 6.6, az: -8, el: 3, focal: 100, fstop: 4 },
      fit: [15, 0.78],
      dev: [dv(P, { ry: 34 })],
      ex: 0.7,
      moves: [
        ['sweep', 0, 5],
        ['wake', 1.2, 1.4],
        ['push', 0, 6],
      ],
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
      dev: [dv(P, { ry: -8, color: 1 })],
      moves: [['drift', 0, 6]],
    }),
  },
  {
    id: 'desk',
    name: 'Morning desk',
    note: 'Laptop opens in window light',
    kind: 'Motion',
    at: 6,
    make: build('Morning desk', {
      rig: 'window',
      set: 'wood',
      cam: { ty: 8.6, az: 24, el: 15, focal: 60, fstop: 5.6 },
      fit: [24, 0.72],
      ex: 0.35,
      dev: [dv('macbook-pro-14', { ry: 4, color: 1 })],
      moves: [
        ['open', 0.5, 2.8],
        ['orbit', 0, 6],
      ],
    }),
  },
  {
    id: 'scroll',
    name: 'Scroll through',
    note: 'Tight on the page as it moves',
    kind: 'Motion',
    at: 4.7,
    make: build('Scroll through', {
      w: 1080,
      h: 1920,
      rig: 'daylight',
      set: 'cyc',
      so: { color: '#c9d3cf' },
      cam: { ty: 8, az: 20, el: 8, focal: 85, fstop: 2.8 },
      fit: [15, 0.7],
      dev: [dv(P, { ry: -12, color: 2 })],
      moves: [
        ['scroll', 0.8, 4],
        ['truck', 0, 6],
      ],
    }),
  },
  {
    id: 'lineup',
    name: 'Colour line-up',
    note: 'Every finish, shoulder to shoulder',
    kind: 'Stills',
    make: build('Colour line-up', {
      rig: 'overhead',
      set: 'gloss',
      so: { color: '#1b1c1f' },
      cam: { ty: 8.8, az: -4, el: 5, focal: 100, fstop: 11 },
      fit: [15, 1.02],
      ex: 0.75,
      dev: [1, 0, 2, 3].map((c, i) =>
        dv(P, {
          color: c,
          x: (i - 1.5) * 6.1,
          z: i * -0.9,
          ry: 156,
          screens: { main: newScreen({ brightness: 0, glow: 0 }) },
        })
      ),
      moves: [['drift', 0, 6]],
    }),
  },
  {
    id: 'fold',
    name: 'Unfold',
    note: 'Foldable opens to the camera',
    kind: 'Motion',
    at: 5,
    make: build('Unfold', {
      rig: 'daylight',
      set: 'cyc',
      so: { color: '#b9c3c9' },
      cam: { ty: 6, az: 12, el: 9, focal: 85, fstop: 5.6 },
      fit: [12, 0.7],
      dev: [dv('iphone-duo', { params: { open: 158 } })],
      moves: [
        ['open', 0.4, 3],
        ['orbit', 0, 6],
      ],
    }),
  },
  {
    id: 'keys',
    name: 'Across the keys',
    note: 'Low hard light over the deck',
    kind: 'Motion',
    at: 3,
    make: build('Across the keys', {
      rig: 'rake',
      set: 'gloss',
      so: { color: '#33343a' },
      cam: { tx: 1, ty: 1, tz: -1, az: 30, el: 24, focal: 95, fstop: 5.6 },
      fit: [16, 0.8],
      ex: 0.9,
      dev: [dv('macbook-pro-14', { color: 1 })],
      moves: [['truck', 0, 6]],
    }),
  },
  {
    id: 'lens',
    name: 'Camera macro',
    note: 'Glass, coatings and metal up close',
    kind: 'Motion',
    at: 5,
    make: build('Camera macro', {
      rig: 'overhead',
      set: 'gloss',
      so: { color: '#3a3b40' },
      cam: { tx: 0.6, ty: 12.6, az: -26, el: 10, focal: 100, fstop: 4.5, focus: 1.3 },
      fit: [6, 0.9],
      ex: 0.9,
      dev: [dv(P, { ry: 180, color: 2 })],
      moves: [
        ['sweep', 0, 6],
        ['orbit', 0, 6],
      ],
    }),
  },
  {
    id: 'watch',
    name: 'Watch on stone',
    note: 'Terrazzo and a window',
    kind: 'Stills',
    make: build('Watch on stone', {
      w: 1600,
      h: 1600,
      rig: 'window',
      set: 'terrazzo',
      cam: { ty: 2.6, az: -22, el: 14, focal: 90, fstop: 11 },
      fit: [6, 0.7],
      dev: [dv('watch-46', { color: 1, ry: 14, ground: true })],
      moves: [['drift', 0, 6]],
    }),
  },
  {
    id: 'family',
    name: 'The whole range',
    note: 'Display, laptop, tablet and phone',
    kind: 'Stills',
    make: build('The whole range', {
      rig: 'daylight',
      set: 'cyc',
      so: { color: '#dadcdb' },
      cam: { ty: 21, az: 0, el: 7, focal: 85, fstop: 16 },
      fit: [50, 0.72],
      dev: [
        dv('studio-display', { x: 0, z: -14 }),
        dv('macbook-pro-14', { x: 24, z: 14, ry: -14 }),
        dv('ipad-pro-13', { x: -29, z: 8, ry: 16, rx: -10, ground: true }),
        dv(P, { x: -8.5, z: 24, ry: 8, rx: -8, ground: true }),
      ],
      moves: [['push', 0, 6]],
    }),
  },
  {
    id: 'clay',
    name: 'Clay pair',
    note: 'Soft monochrome, no distractions',
    kind: 'Stills',
    make: build('Clay pair', {
      rig: 'daylight',
      set: 'cyc',
      so: { color: '#e59a7c' },
      cam: { ty: 7.6, az: 12, el: 7, focal: 85, fstop: 8 },
      fit: [15, 0.66],
      dev: [
        dv(P, { style: 'clay', tint: '#e8a183', x: -4.6, ry: 14 }),
        dv(P, { style: 'clay', tint: '#e8a183', x: 5, z: -3.4, ry: -162 }),
      ],
      moves: [['orbit', 0, 6]],
    }),
  },
  {
    id: 'glass',
    name: 'Glass body',
    note: 'Solid glass phone, coloured light',
    kind: 'Stills',
    make: build('Glass body', {
      rig: 'duo',
      set: 'gloss',
      so: { color: '#a9a6ad' },
      cam: { ty: 6.8, az: -14, el: 6, focal: 90, fstop: 5.6 },
      fit: [15, 0.78],
      ex: 0.3,
      dev: [dv(P, { style: 'glass', tint: '#cfe4ff', ry: 22, screens: { main: newScreen({ gloss: 0.35 }) } })],
      moves: [['sweep', 0, 6]],
    }),
  },
  {
    id: 'word',
    name: 'Big word',
    note: 'Real 3D type standing behind',
    kind: 'Motion',
    at: 5,
    make: build('Big word', {
      rig: 'golden',
      turn: -58,
      ex: 0.15,
      set: 'cyc',
      so: { color: '#5b9183' },
      cam: { ty: 6.8, az: 10, el: 6, focal: 75, fstop: 8 },
      fit: [15, 0.68],
      dev: [dv(P, { ry: -14, z: 4, x: -9.5, color: 1 })],
      ov: [
        newOverlay('text3d', {
          text: 'Slow',
          font: 'Bricolage Grotesque',
          weight: 800,
          size: 9.5,
          depth: 2.6,
          color: '#f7c98d',
          finish: 'clay',
          x: 5.7,
          y: 5.4,
          z: -6,
        }),
      ],
      moves: [
        ['orbit', 0, 6],
        ['land', 0.2, 1.6],
      ],
    }),
  },
  {
    id: 'linen',
    name: 'Flat lay',
    note: 'From above on woven cloth',
    kind: 'Stills',
    make: build('Flat lay', {
      w: 1600,
      h: 2000,
      rig: 'palm',
      set: 'linen',
      so: { color: '#d2c6b2' },
      cam: { ty: 0, az: 18, el: 74, focal: 85, fstop: 8 },
      fit: [16, 0.56],
      dev: [flat(P, { ry: 8, color: 1 })],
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
    id: 'draft',
    name: 'From the drawing',
    note: 'Ink lines become a phone, colour becomes its screen',
    kind: 'Motion',
    at: 1.7,
    make: build('From the drawing', {
      dur: 8,
      rig: 'daylight',
      set: 'cyc',
      so: { color: '#e4e0d8' },
      cam: { ty: 7.6, az: 24, el: 5, focal: 70, fstop: 5.6 },
      fit: [15, 0.78],
      ex: 0.1,
      dev: [dv(P, { color: 1, ry: -14 })],
      then: d => {
        const at = `dev:${d.devices[0].id}/screens/main`
        wear(d, 'blueprint', 'ink', '', { amount: 0 })
        wear(d, 'melt', 'aura', at, { amount: 0 })
        wear(d, 'glass', 'drop', at, { amount: 0, w: 0.5, h: 0.23, bend: 0.6, zoom: 0.3 })
        wear(d, 'lens', 'prime')
      },
      moves: [
        ['reveal', 0.3, 3],
        ['form', 2.1, 2.6],
      ],
      keys: [
        [
          'cam/az',
          [
            [0, 30, 'flow'],
            [4, 2, 'flow'],
            [8, -20],
          ],
        ],
        [
          'dev:0/screens/main/pane',
          [
            [4.7, 0, 'out'],
            [5.2, 1],
          ],
        ],
        [
          'dev:0/screens/main/paneY',
          [
            [4.7, 0.82, 'flow'],
            [6.6, 0.25, 'flow'],
            [8, 0.235],
          ],
        ],
      ],
    }),
  },
  {
    id: 'gels',
    name: 'Two-tone',
    note: 'Orange and blue from the sides',
    kind: 'Motion',
    at: 5,
    make: build('Two-tone', {
      rig: 'duo',
      set: 'gloss',
      so: { color: '#a19fa8' },
      cam: { ty: 7.2, az: 0, el: 4, focal: 100, fstop: 5.6 },
      fit: [16, 0.8],
      ex: 0.2,
      grade: { bloom: 0.4, halation: 0.3 },
      dev: [dv('galaxy-s26-ultra', { ry: 212 }), dv('galaxy-s26-ultra', { ry: -20, x: -7.5, z: 4 })].map((v, i) => ({
        ...v,
        x: i ? -5.2 : 5.2,
      })),
      moves: [
        ['flip', 0.3, 2.6],
        ['push', 0, 6],
      ],
    }),
  },
  {
    id: 'pool',
    name: 'Pool light',
    note: 'Caustics on still water',
    kind: 'Stills',
    make: build('Pool light', {
      rig: 'water',
      set: 'water',
      cam: { ty: 7.6, az: -16, el: 8, focal: 80, fstop: 5.6 },
      fit: [15, 0.7],
      dev: [dv('pixel-10-pro', { ry: 20, y: 7.4 })],
      moves: [
        ['float', 0, 6],
        ['drift', 0, 6],
      ],
    }),
  },
  {
    id: 'display',
    name: 'Evening studio',
    note: 'Desktop site, blinds, walnut',
    kind: 'Stills',
    make: build('Evening studio', {
      rig: 'blinds',
      set: 'walnut',
      ex: 0.55,
      cam: { ty: 22, az: -20, el: 9, focal: 60, fstop: 5.6 },
      fit: [50, 0.76],
      dev: [dv('studio-display', { ry: 4, screens: { main: newScreen({ chrome: 'desktop', dark: true }) } })],
      moves: [['push', 0, 6]],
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
      dev: [dv(P, { ry: -30 })],
    }),
  },
  {
    id: 'store',
    name: 'Store screenshot',
    note: '1320 × 2868 with a headline',
    kind: 'Store',
    make: build('Store screenshot', {
      w: 1320,
      h: 2868,
      rig: 'catalog',
      set: 'none',
      bg: { kind: 'linear', c0: '#e4f0fc', c1: '#9cc8f3', angle: 180 },
      shadow: { kind: 'none' },
      cam: { ty: 8.6, az: 0, el: 0, focal: 100, dof: false },
      fit: [15, 0.74],
      dev: [dv(P, { screens: { main: newScreen({ gloss: 0.2 }) } })],
      ov: [
        newOverlay('text', {
          text: 'Everything you need,\nat a glance',
          font: 'Schibsted Grotesk',
          weight: 700,
          size: 104,
          color: '#0c2350',
          y: 0.095,
          width: 0.86,
        }),
      ],
    }),
  },
  {
    id: 'storetilt',
    name: 'Store screenshot, angled',
    note: '1320 × 2868, phone runs off the edge',
    kind: 'Store',
    make: build('Store screenshot, angled', {
      w: 1320,
      h: 2868,
      rig: 'daylight',
      set: 'none',
      bg: { kind: 'linear', c0: '#dfe8e0', c1: '#a9c4b4', angle: 180 },
      shadow: { kind: 'wall', strength: 0.5, distance: 5 },
      cam: { tx: -0.6, ty: 9.6, az: 0, el: 0, focal: 70, dof: false },
      fit: [15, 0.66],
      dev: [dv(P, { ry: 26, rz: -9, rx: 6, color: 2 })],
      ov: [
        newOverlay('text', {
          text: 'Made for\nevery day',
          font: 'Fraunces',
          weight: 600,
          size: 128,
          color: '#16352a',
          y: 0.1,
          width: 0.88,
        }),
      ],
    }),
  },
  {
    id: 'callout',
    name: 'Feature callouts',
    note: 'Labels pinned to the device',
    kind: 'Motion',
    at: 4,
    make: (() => {
      const p = dv(P, { ry: 14, x: 0 })
      return build('Feature callouts', {
        rig: 'catalog',
        set: 'cyc',
        so: { color: '#e4e8ea' },
        cam: { ty: 7.5, az: 0, el: 4, focal: 100, fstop: 11 },
        fit: [15, 0.74],
        dev: [p],
        ov: [
          newOverlay('callout', {
            text: 'Big glass clock',
            color: '#13201e',
            x: 0.72,
            y: 0.3,
            anchor: { dev: p.id, x: 0.7, y: 0.28 },
            intro: 'fade',
            start: 0.8,
          }),
          newOverlay('callout', {
            text: 'Light in one tap',
            color: '#13201e',
            x: 0.24,
            y: 0.72,
            align: 'right',
            anchor: { dev: p.id, x: 0.19, y: 0.915 },
            intro: 'fade',
            start: 1.6,
          }),
        ],
        moves: [['orbit', 0, 6]],
      })
    })(),
  },
]
void sizeOf
