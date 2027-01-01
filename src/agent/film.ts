import type { Clip, DeviceItem, Doc, Key, Overlay } from '../core/doc'
import { newDevice, newDoc, newOverlay, newScreen, getProp } from '../core/doc'
import { EASES, type Ease } from '../core/ease'
import { INTROS } from '../core/overlays'
import { TEXT_MATERIALS, textMaterialInfo } from '../core/textmat'
import { restY, sizeOf, standing } from '../core/compose'
import { library } from '../core/media'
import { DEVICES, defaultParams, deviceById, screensOf } from '../engine/devices/library'
import { SOLIDS } from '../engine/shapes'
import { RIGS, applyRig } from '../engine/rigs'
import { SETS } from '../engine/sets'
import { ENV, ENVS, envDef } from '../engine/environments'
import { paperDef, PAPERS, STYLES } from '../core/papers'
import { putPaper, putPlace } from '../core/place'
import { FONTS } from '../fonts'
import { useSet } from '../core/templates'
import { MOVES, moveById, runMove } from '../core/moves'
import { evalDoc } from '../core/doc'
import { defaultGrade, type Grade } from '../engine/types'
import { FX, fxById, fxPath } from '../core/fx'
import { near, readEffect, readFollow, type FollowSpec, type FxSpec, type Key3 } from './effects'

/**
 * A film described the way a crew would talk about it: who is in it, what the stage looks like, and what each shot sees.
 * `compileFilm` turns it into an ordinary Plinth document. Every value lands as a keyframe, so people can keep editing by hand.
 */
export type Vec2 = [number, number]
export type Vec3 = [number, number, number]
/** One camera position. Give `on` to film a display, or `look` to film an object. */
export interface Setup {
  /** Cast member whose display is being filmed. Angles are then measured from that display: 0,0 is straight on. */ on?: string
  /** Aim on the display, 0..1 from its top left. */ at?: Vec2
  /** How much of the display's width fits in the frame: 1 is all of it, 0.1 is a macro. */ width?: number
  /** Cast member or point in cm to aim at. */ look?: string | Vec3
  /** Height of the subject as a share of the frame height, with `look`. */ fill?: number
  /** Distance in cm, instead of `width` or `fill`. */ distance?: number
  /** Around and above, in degrees. */ angle?: Vec2
  roll?: number
  /** Where the subject sits in the frame, 0..1 from the top left. Shifts the lens, so nothing distorts. */ place?: Vec2
  /** Focal length in mm. */ lens?: number
  /** Out-of-focus strength from 0 (all sharp) to 1 (wide open), the same at any distance. */ soft?: number
  /** Real f-number, instead of `soft`. */ fstop?: number
  /** What is sharp: a point on the display, or another cast member. Defaults to the aim. */ focus?: Vec2 | string
  /** Moment inside the shot, 0..1. Waypoints are spread evenly when left out. */ t?: number
}
export interface Stage {
  set?: string
  color?: string
  color2?: string
  rough?: number
  gloss?: number
  light?: string
  level?: number
  turn?: number
  ambient?: number
  exposure?: number
  backdrop?: string | string[]
  /** A ready-made wallpaper behind the cast: its id, or the id with any of its settings changed. */ wallpaper?:
    string | WallpaperSpec
  /** A real place the metal and glass reflect, lit by its sun: its id, or the id with settings. `show` puts it behind the cast too. */ environment?:
    string | EnvironmentSpec
  shadow?: number
}
export interface WallpaperSpec {
  id?: string
  style?: string
  /** up to four, dark to light for most patterns */ colors?: string[]
  /** 0..1 */ detail?: number
  size?: number
  angle?: number
  across?: number
  down?: number
  /** 0..7 */ blur?: number
  /** 0..1 */ grain?: number
  /** how fast it moves, 0 stands still */ speed?: number
}
export interface EnvironmentSpec {
  id: string
  show?: boolean
  level?: number
  /** degrees */ turn?: number
  /** 0..7, when shown */ blur?: number
  /** how narrow the view is: 1 is the camera's own, 0.5 shows twice as much */ zoom?: number
  tilt?: number
  brightness?: number
  saturation?: number
}
export interface Title {
  text: string
  at?: Vec2
  size?: number
  font?: string
  weight?: number
  italic?: boolean
  color?: string
  align?: 'left' | 'center' | 'right'
  width?: number
  leading?: number
  tracking?: number
  enter?: string
  exit?: string
  from?: number
  to?: number
  pace?: number
  behind?: boolean
  drift?: number
  material?: string
  matSpeed?: number
  matDepth?: number
  matColor2?: string
}
export interface Play {
  src?: string
  from?: number
  speed?: number
  props?: Record<string, unknown>
}
export type Pair<T> = T | [T, T] | T[]
export interface Shot {
  name?: string
  seconds: number
  camera: Setup | Setup[]
  ease?: Ease
  /** Cast in this shot. Everyone when left out. */ show?: string[]
  /** 0 tripod, 0.3 calm operator, 1 shoulder. */ hand?: number
  stage?: Stage
  look?: string | Partial<Grade>
  /** Lights turning or changing level during the shot: [from, to]. */ light?: {
    turn?: number | Vec2
    level?: number | Vec2
    /** the environment on its own, in degrees */ environment?: number | Vec2
    /** brightness of the environment */ sky?: number | Vec2
  }
  /** What a display plays from the start of this shot. */ play?: Record<string, Play>
  /** Cast movement: single values hold, lists animate across the shot. */ move?: Record<
    string,
    {
      at?: Vec3 | Vec3[]
      turn?: Pair<number>
      tilt?: Pair<number>
      roll?: Pair<number>
      open?: Pair<number>
      scale?: Pair<number>
      brightness?: Pair<number>
      scroll?: Pair<number>
      lift?: Pair<number>
      halo?: Pair<number>
      /** Strength of a press on the display. */ press?: Pair<number>
      /** How far its wave has run, 0 to 1 of the display's height. */ wave?: Pair<number>
      ease?: Ease
    }
  >
  /** Built-in editor motion blocks (camera, device and light moves from catalog). */ moves?: {
    id: string
    target?: string
    from?: number
    to?: number
  }[]
  /** Effects in this shot. Per display under its cast name, or `lens` and `blueprint` for the picture. A value holds, a list spreads over the shot, `[[seconds, value, ease], …]` are exact keys. */ effects?: Record<
    string,
    FxSpec | Record<string, FxSpec>
  >
  titles?: Title[]
  /** Renderer for this shot. Left out, Plinth picks: Studio for glass, Realtime for the rest. */ engine?:
    'studio' | 'realtime'
}
export interface Actor {
  device?: string
  finish?: string | number
  style?: 'real' | 'clay' | 'glass'
  tint?: string
  frost?: number
  /** Solid 3D type, a logo (SVG or transparent PNG), or a 3D architectural prop shape instead of a device. */ word?: string
  logo?: string
  shape?: string
  material?: Overlay['finish']
  color?: string
  size?: number
  width?: number
  height?: number
  depth?: number
  round?: number
  font?: string
  weight?: number
  at?: Vec3
  turn?: number
  tilt?: number
  roll?: number
  scale?: number
  lay?: boolean
  landscape?: boolean
  open?: number
  params?: Record<string, number>
  /** Image, video, HTML or React file on the display. */ screen?:
    | string
    | (Play & {
        chrome?: 'none' | 'browser' | 'desktop'
        url?: string
        dark?: boolean
        fit?: 'cover' | 'contain' | 'width'
        brightness?: number
        gloss?: number
        glow?: number
        pixels?: number
        status?: boolean
        /** An invented app to stand in until there is a real screen: app:money, app:music, app:travel, app:chat, app:fit, app:board (laptops). */ demo?: string
        /** Wallpaper of a desktop or lock screen, by id. */ wall?: string
        scroll?: number
        /** Light standing in the air round the display, 0 off, 1 strong. */ halo?: number
        /** Reach in cm. */ haloSize?: number
        /** Degrees of hue turn at the edge: pink goes violet, blue goes teal. */ haloHue?: number
        haloColor?: string
        haloMix?: number
        /** Effects on this display: `{ halo: "neon", glass: { style: "clear", y: 0.2 } }`. Names, settings and ranges are in catalog. */ effects?: Record<
          string,
          FxSpec
        >
        /** The pressed spot or box, 0 to 1 from the top left: [x, y] or [x, y, width, height]. Animate it with `press` and `wave` under `move`. */ press?: number[]
      })
}
export interface Film {
  name?: string
  size?: string | Vec2
  fps?: number
  look?: string | Partial<Grade>
  shutter?: number
  stage?: Stage
  cast: Record<string, Actor>
  shots: Shot[]
  /** Built-in editor motion blocks (camera, device and light moves from catalog). */ moves?: {
    id: string
    target?: string
    from?: number
    to?: number
  }[]
  titles?: Title[]
  sound?: {
    src: string
    at?: number
    trim?: number
    seconds?: number
    gain?: number
    fadeIn?: number
    fadeOut?: number
  }[]
  keys?: Record<string, [number, number | string, Ease?][]>
  /** `lens` and `blueprint` for every shot that does not say otherwise. */ effects?: Record<string, FxSpec>
  /** Settings that move by themselves, with the beat, the loudness, a pulse or a drift. */ follow?: FollowSpec[]
}

export const DEVICE_NAMES: Record<string, string> = {
  iphone: 'iphone-18-pro',
  phone: 'iphone-18-pro',
  android: 'pixel-10-pro',
  pixel: 'pixel-10-pro',
  galaxy: 'galaxy-s26-ultra',
  fold: 'iphone-duo',
  ipad: 'ipad-pro-13',
  tablet: 'ipad-pro-13',
  macbook: 'macbook-pro-14',
  laptop: 'macbook-pro-14',
  display: 'studio-display',
  monitor: 'studio-display',
  watch: 'watch-46',
  ultra: 'watch-ultra',
  card: 'card',
}
/** What solid type and logos can be made of. */
export const STUFF = ['chrome', 'satin', 'clay', 'glass', 'glow']
/** Finishing looks. `cinema` is the default: a lens that glows a little, film grain, gentle corners. */
export const LOOKS: Record<string, { note: string; grade: Partial<Grade> }> = {
  clean: { note: 'No lens character, exact colours. For store pictures and documentation', grade: {} },
  cinema: {
    note: 'Bright interface glows into the lens, light grain, soft corners',
    grade: { bloom: 0.35, glare: 0.35, halation: 0.12, vignette: 0.35, grain: 0.22, aberration: 0.25 },
  },
  anamorphic: {
    note: 'Cinema plus blue horizontal flares',
    grade: { bloom: 0.4, glare: 0.4, halation: 0.12, streak: 0.5, vignette: 0.4, grain: 0.24, aberration: 0.35 },
  },
  noir: {
    note: 'High contrast, deep blacks',
    grade: { bloom: 0.35, glare: 0.3, halation: 0.18, vignette: 0.55, grain: 0.3, aberration: 0.25, contrast: 0.28 },
  },
  day: {
    note: 'Airy, for pale sets',
    grade: { bloom: 0.25, glare: 0.12, vignette: 0.15, grain: 0.12, aberration: 0.15, lift: 0.01 },
  },
}
export class FilmError extends Error {
  constructor(public problems: string[]) {
    super(problems.join('\n'))
  }
}
const RUN: Ease = [0.22, 0.32, 0.6, 0.94]
/** Media is found by the name it was added under. */
export const findMedia = (src: string) => {
  if (library.has(src)) return src
  for (const m of library.values()) if (m.meta.name === src) return m.meta.id
  return undefined
}
export const filmSize = (f: Film): Vec2 =>
  Array.isArray(f.size) ? f.size : f.size ? (f.size.split(/[x×]/).map(Number) as Vec2) : [1920, 1080]

export function compileFilm(f: Film, resolve: (src: string) => string | undefined = findMedia): Doc {
  const bad: string[] = [],
    err = (at: string, s: string) => {
      bad.push(`${at}: ${s}`)
    }
  if (!f || typeof f !== 'object') throw new FilmError(['The film must be a JSON object.'])
  const [w, h] = filmSize(f),
    fps = f.fps ?? 24,
    snap = (t: number) => Math.round(t * fps) / fps
  if (!(w >= 16 && h >= 16)) err('size', 'Write it as "1920x1080".')
  if (!f.cast || !Object.keys(f.cast).length)
    err('cast', 'Name at least one device, for example { "laptop": { "device": "macbook" } }.')
  if (!f.shots?.length) err('shots', 'Add at least one shot.')
  if (bad.length) throw new FilmError(bad)
  const media = (src: string | undefined, at: string) => {
    if (!src) return undefined
    const id = resolve(src)
    if (!id) err(at, `"${src}" has not been loaded. Check the path; it is read relative to the film file.`)
    return id
  }
  const known = (o: object, keys: string, at: string) => {
    const all = keys.split(' ')
    for (const k of Object.keys(o)) if (!all.includes(k)) err(`${at}.${k}`, `Unknown field.${near(k, all)}`)
  }
  known(f, 'name size fps look shutter stage cast shots titles sound keys effects follow', 'film')
  const total = snap(f.shots.reduce((s, q) => s + (Number(q.seconds) || 0), 0)),
    d = newDoc({ name: f.name ?? 'Untitled film', w, h, fps, duration: total })
  d.motionBlur = f.shutter ?? 0.5
  const grade = (l: Film['look'], at: string): Grade => {
    if (typeof l === 'string' && !LOOKS[l]) {
      err(at, `Unknown look "${l}".${near(l, Object.keys(LOOKS))}`)
      return { ...defaultGrade }
    }
    return {
      ...defaultGrade,
      bloom: 0,
      ...(typeof l === 'object' ? { ...LOOKS.cinema.grade, ...l } : LOOKS[l ?? 'cinema'].grade),
    }
  }
  d.grade = grade(f.look, 'look')

  const screenIds = FX.filter(q => q.on === 'screen').map(q => q.id),
    pictureIds = FX.filter(q => q.on === 'picture').map(q => q.id),
    screenFx = (k: string, at: string) => {
      const q = fxById(k)
      if (q?.on === 'screen') return q
      err(
        at,
        q
          ? `"${k}" belongs to the whole picture. Put it under "effects" of the film or a shot.`
          : `There is no effect "${k}".${near(k, screenIds)}`
      )
      return null
    }
  // ── cast ────────────────────────────────────────────────────────────
  const names = Object.keys(f.cast),
    dev = new Map<string, DeviceItem>(),
    sol = new Map<string, Overlay>(),
    rest = new Map<string, number>()
  for (const n of names) {
    const a = f.cast[n],
      at = `cast.${n}`
    if (!/^[a-z][\w-]*$/i.test(n)) err(at, 'Use a short name made of letters, digits and dashes.')
    known(
      a,
      'device finish style tint frost word logo shape material color size width height depth round font weight at turn tilt roll scale lay landscape open params screen',
      at
    )
    if (a.word !== undefined || a.logo || a.shape !== undefined) {
      const stuff = a.material === ('neon' as string) ? 'glow' : (a.material ?? 'satin')
      if (!STUFF.includes(stuff)) err(at + '.material', `Unknown material "${a.material}".${near(stuff, STUFF)}`)
      const solidIds = SOLIDS.map(s => s[0])
      if (a.shape !== undefined && !solidIds.includes(a.shape))
        err(at + '.shape', `Unknown 3D shape "${a.shape}".${near(a.shape, solidIds)}`)
      const isShape = a.shape !== undefined
      const sw = a.width ?? a.size ?? 8
      const sh = a.height ?? a.size ?? 8
      const sd = a.depth ?? a.size ?? 8
      const o = newOverlay('text3d', {
        id: n,
        name: n,
        text: isShape ? '' : (a.word ?? ''),
        media: isShape ? undefined : media(a.logo, at + '.logo'),
        ...(isShape ? { shape: a.shape, w: sw, h: sh, d: sd, round: a.round ?? 0.14 } : {}),
        font: a.font ?? 'Inter Tight',
        weight: a.weight ?? 700,
        size: isShape ? 1 : (a.size ?? 6),
        depth: isShape ? 1 : (a.depth ?? 1),
        color: a.color ?? '#ffffff',
        finish: stuff,
        x: a.at?.[0] ?? 0,
        y: a.at?.[1] ?? (isShape ? sh / 2 : (a.size ?? 6) / 2),
        z: a.at?.[2] ?? 0,
        ry: a.turn ?? 0,
        rx: a.tilt ?? 0,
        rot: a.roll ?? 0,
        scale: a.scale ?? 1,
        tracking: -0.02,
      })
      d.overlays.push(o)
      sol.set(n, o)
      continue
    }
    const id = DEVICE_NAMES[a.device ?? ''] ?? a.device ?? ''
    if (!DEVICES.some(q => q.id === id)) {
      err(
        at + '.device',
        `Unknown device "${a.device}".${near(String(a.device), [...Object.keys(DEVICE_NAMES), ...DEVICES.map(q => q.id)])}`
      )
      continue
    }
    const def = deviceById(id),
      color =
        typeof a.finish === 'string'
          ? def.colors.findIndex(c => c.name.toLowerCase() === (a.finish as string).toLowerCase())
          : (a.finish ?? 0)
    if (color < 0) err(at + '.finish', `${def.name} comes in ${def.colors.map(c => c.name).join(', ')}.`)
    const v = newDevice(id, {
      id: n,
      name: n,
      color: Math.max(0, color),
      style: a.style ?? 'real',
      tint: a.tint ?? '#ece8e1',
      frost: a.frost,
      scale: a.scale ?? 1,
      landscape: !!a.landscape,
      ry: a.turn ?? 0,
      rx: a.lay ? -90 : (a.tilt ?? 0),
      rz: a.roll ?? 0,
      ground: !!a.lay,
      params: { ...a.params, ...(a.open !== undefined ? { open: a.open } : {}) },
    })
    v.x = a.at?.[0] ?? 0
    v.z = a.at?.[2] ?? 0
    rest.set(n, a.lay ? 0 : restY(v))
    v.y = rest.get(n)! + (a.at?.[1] ?? 0)
    const s = typeof a.screen === 'string' ? { src: a.screen } : (a.screen ?? {})
    known(
      s,
      'src from speed props chrome url dark fit brightness gloss glow pixels status halo haloSize haloHue haloColor haloMix press effects demo wall scroll',
      at + '.screen'
    )
    const box = s.press
    if (box && (!Array.isArray(box) || (box.length !== 2 && box.length !== 4) || box.some(q => !(q >= 0 && q <= 1))))
      err(at + '.screen.press', 'Use [x, y] or [x, y, width, height], each 0 to 1 from the top left of the display.')
    const clips: Clip[] = [],
      m = media(s.src, at + '.screen')
    if (m) clips.push(clip(m, 0, s, total))
    v.screens.main = newScreen({
      clips,
      chrome: s.chrome ?? 'none',
      url: s.url ?? 'yoursite.com',
      dark: !!s.dark,
      fit: s.fit ?? 'cover',
      brightness: s.brightness ?? 1,
      gloss: s.gloss ?? 1,
      glow: s.glow ?? 0.8,
      pixels: s.pixels ?? 0.85,
      status: !!s.status,
      ...(s.demo ? { demo: s.demo } : {}),
      ...(s.wall ? { wall: s.wall } : {}),
      ...(s.scroll !== undefined ? { scroll: s.scroll } : {}),
      ...(s.halo !== undefined ? { halo: s.halo } : {}),
      ...(s.haloSize !== undefined ? { haloSize: s.haloSize } : {}),
      ...(s.haloHue !== undefined ? { haloHue: s.haloHue } : {}),
      ...(s.haloColor ? { haloColor: s.haloColor, haloMix: s.haloMix ?? 1 } : {}),
      ...(Array.isArray(box) ? { touchX: box[0], touchY: box[1], touchW: box[2] ?? 0, touchH: box[3] ?? 0 } : {}),
    })
    for (const k in s.effects ?? {}) {
      const p = `${at}.screen.effects.${k}`,
        fx = screenFx(k, p)
      if (!fx) continue
      for (const [q, x] of readEffect(fx, s.effects![k], p, err))
        if (Array.isArray(x))
          err(`${p}.${q.key}`, 'A screen starts with plain values. Animate it under "effects" in a shot.')
        else (v.screens.main as any)[q.path] = x
    }
    d.devices.push(v)
    dev.set(n, v)
  }
  const isCast = (n: string, at: string, disp = false) => {
    if (!names.includes(n)) {
      err(at, `Nobody called "${n}" in the cast.${near(n, names)}`)
      return false
    }
    if (disp && !dev.has(n)) {
      if (sol.has(n)) err(at, `"${n}" has no display.`)
      return false
    }
    return true
  }

  // ── stage ───────────────────────────────────────────────────────────
  const stageOf = (s: Stage, at: string) => {
    known(s, 'set color color2 rough gloss light level turn ambient exposure backdrop wallpaper environment shadow', at)
    const q = newDoc()
    if (s.set && !SETS.some(x => x.id === s.set))
      err(
        at + '.set',
        `Unknown set "${s.set}".${near(
          s.set,
          SETS.map(x => x.id)
        )}`
      )
    if (s.light && !RIGS.some(x => x.id === s.light))
      err(
        at + '.light',
        `Unknown light "${s.light}".${near(
          s.light,
          RIGS.map(x => x.id)
        )}`
      )
    applyRig(q, s.light ?? 'overhead')
    useSet(q, s.set ?? 'gloss', {
      ...(s.color ? { color: s.color } : {}),
      ...(s.color2 ? { color2: s.color2 } : {}),
      ...(s.rough !== undefined ? { rough: s.rough } : {}),
      ...(s.gloss !== undefined ? { gloss: s.gloss } : {}),
    })
    q.rig.intensity = s.level ?? 1
    q.rig.rotate = s.turn ?? 0
    if (s.ambient !== undefined) q.rig.ambient = s.ambient
    q.exposure = s.exposure ?? 0
    if (s.shadow !== undefined) q.shadow.strength = s.shadow
    const b = s.backdrop
    if (b) {
      const c = Array.isArray(b) ? b : [b]
      q.bg = {
        ...q.bg,
        kind: c.length > 2 ? 'mesh' : c.length > 1 ? 'linear' : 'color',
        c0: c[0],
        c1: c[1] ?? c[0],
        c2: c[2] ?? c[0],
        c3: c[3] ?? c[1] ?? c[0],
      }
    }
    const e = typeof s.environment === 'string' ? { id: s.environment } : s.environment
    if (e) {
      known(e, 'id show level turn blur zoom tilt brightness saturation', at + '.environment')
      if (!envDef(ENV + e.id))
        err(
          at + '.environment',
          `Unknown environment "${e.id}".${near(
            String(e.id),
            ENVS.map(x => x.id)
          )}`
        )
      else {
        // its own sun replaces the lamps, unless a light was asked for as well
        const own = q.rig.lights
        putPlace(q, ENV + e.id, { show: e.show, turn: e.turn, level: e.level })
        if (s.light) q.rig.lights = own
        if (e.show) {
          const g = q.bg
          g.blur = e.blur ?? g.blur
          g.zoom = e.zoom ?? g.zoom
          g.oy = e.tilt ?? g.oy
          g.dim = e.brightness ?? g.dim
          g.sat = e.saturation ?? g.sat
        }
      }
    }
    const p = typeof s.wallpaper === 'string' ? { id: s.wallpaper } : s.wallpaper
    if (p) {
      known(p, 'id style colors detail size angle across down blur grain speed', at + '.wallpaper')
      if (p.id && !paperDef(p.id))
        err(
          at + '.wallpaper',
          `Unknown wallpaper "${p.id}".${near(
            p.id,
            PAPERS.map(x => x.id)
          )}`
        )
      else if (p.style && !STYLES.includes(p.style as any))
        err(at + '.wallpaper.style', `Unknown pattern "${p.style}".${near(p.style, [...STYLES])}`)
      else {
        putPaper(q, p.id ?? PAPERS.find(x => x.style === p.style)?.id ?? 'silk')
        const g = q.bg
        p.colors?.slice(0, 4).forEach((c, k) => (g[`c${k}` as 'c0'] = c))
        if (p.style) g.style = p.style
        g.detail = p.detail ?? g.detail
        g.zoom = p.size ?? g.zoom
        g.angle = p.angle ?? g.angle
        g.ox = p.across ?? g.ox
        g.oy = p.down ?? g.oy
        g.blur = p.blur ?? g.blur
        g.grain = p.grain ?? g.grain
        g.speed = p.speed ?? g.speed
      }
    }
    return q
  }
  const stages = f.shots.map((s, i) => ({ ...f.stage, ...s.stage, i })),
    sig = stages.map(({ i: _, ...s }) => JSON.stringify(s)),
    firstOf = sig.map(s => sig.indexOf(s)),
    docs = stages.map(({ i, ...s }) =>
      firstOf[i] === i ? stageOf(s, f.shots[i].stage ? `shots[${i}].stage` : 'stage') : null
    ),
    stage = (i: number) => docs[firstOf[i]]!
  d.set = stage(0).set
  d.bg = stage(0).bg
  d.shadow = stage(0).shadow
  d.rig = { ...stage(0).rig, lights: [] }
  d.exposure = stage(0).exposure
  docs.forEach((q, i) =>
    q?.rig.lights.forEach((l, k) => {
      l.id = `s${i + 1}-${k + 1}`
      d.rig.lights.push(l)
    })
  )

  // ── shots ───────────────────────────────────────────────────────────
  const rows = new Map<string, Map<number, [number, number | string, Ease?][]>>(),
    put = (p: string, i: number, k: [number, number | string, Ease?][]) => {
      let r = rows.get(p)
      if (!r) rows.set(p, (r = new Map()))
      r.set(i, k)
    },
    aspect = w / h,
    field = (focal: number) => (36 / focal) * Math.min(1, aspect),
    starts: number[] = []
  let T = 0
  for (const s of f.shots) {
    starts.push(T)
    T = snap(T + (Number(s.seconds) || 0))
  }
  starts.push(T)
  f.shots.forEach((s, i) => {
    const at = `shots[${i}]`
    known(s, 'name seconds camera ease show hand stage look light play move moves effects titles engine', at)
    if (!(s.seconds > 0)) err(at + '.seconds', 'Give the shot a length.')
    if (s.engine && !['studio', 'realtime'].includes(s.engine)) err(at + '.engine', 'Use "studio" or "realtime".')
    const ez = (e: Ease | undefined, p: string): Ease | undefined => {
      if (typeof e === 'string' && !EASES[e]) err(p, `Unknown ease "${e}".${near(e, Object.keys(EASES))}`)
      return e
    }
    if (s.show) s.show.forEach(n => isCast(n, at + '.show'))
    if (names.length > 1 || s.show)
      for (const n of names)
        put(`${dev.has(n) ? 'dev' : 'ov'}:${n}/hidden`, i, [[0, !s.show || s.show.includes(n) ? 0 : 1]])
    if (docs.filter(Boolean).length > 1) {
      const q = stage(i)
      for (const k of ['kind', 'color', 'color2', 'rough', 'gloss'] as const) put('set/' + k, i, [[0, q.set[k]]])
      for (const k of ['kind', 'c0', 'c1', 'c2', 'c3', 'angle', 'blur'] as const) put('bg/' + k, i, [[0, q.bg[k]]])
      if (docs.some(o => o && (o.bg.kind === 'paper' || o.bg.kind === 'env' || o.rig.envMedia))) {
        put('bg/style', i, [[0, q.bg.style ?? 'silk']])
        put('rig/envMedia', i, [[0, q.rig.envMedia ?? '']])
        for (const k of ['zoom', 'sat', 'dim', 'ox', 'oy', 'detail', 'grain', 'speed'])
          put('bg/' + k, i, [[0, Number(getProp(q, 'bg/' + k))]])
      }
      for (const k of ['sky', 'ground', 'ambient', 'cards'] as const) put('rig/' + k, i, [[0, q.rig[k] ?? 0]])
      put('shadow/strength', i, [[0, q.shadow.strength]])
      put('doc/exposure', i, [[0, q.exposure]])
      docs.forEach((o, j) => o?.rig.lights.forEach(l => put(`light:${l.id}/on`, i, [[0, firstOf[i] === j ? 1 : 0]])))
    }
    const rg = stage(i).rig,
      vv = (v: number | Vec2 | undefined, b: number): Vec2 =>
        v === undefined ? [b, b] : typeof v === 'number' ? [v, v] : v
    for (const [k, v] of [
      ['rotate', vv(s.light?.turn, rg.rotate)],
      ['intensity', vv(s.light?.level, rg.intensity)],
      ...(docs.some(o => o?.rig.envMedia)
        ? ([
            ['envTurn', vv(s.light?.environment, rg.envTurn ?? 0)],
            ['envLevel', vv(s.light?.sky, rg.envLevel ?? 1)],
          ] as const)
        : []),
    ] as const)
      put(
        'rig/' + k,
        i,
        v[0] === v[1]
          ? [[0, v[0]]]
          : [
              [0, v[0], RUN],
              [1, v[1]],
            ]
      )
    if (f.shots.some(q => q.look)) {
      const g = grade(s.look ?? f.look, at + '.look')
      for (const k in { ...defaultGrade, glare: 0, streak: 0 }) put('grade/' + k, i, [[0, (g as any)[k] ?? 0]])
    }

    // effects: what the film says first, then the shot
    const effect = (screen: string, id: string, spec: FxSpec, p: string) => {
      for (const [q, x] of readEffect(fxById(id)!, spec, p, err)) {
        const path = fxPath(fxById(id)!, q, screen)
        if (!Array.isArray(x)) put(path, i, [[0, x]])
        else if (Array.isArray(x[0]))
          put(
            path,
            i,
            (x as Key3[]).map(([t, v, e], k) => [t / s.seconds, v, k < x.length - 1 ? (e ?? 'smooth') : undefined])
          )
        else
          put(
            path,
            i,
            (x as (number | string)[]).map((v, k) => [
              x.length > 1 ? k / (x.length - 1) : 0,
              v,
              k < x.length - 1 ? (x.length > 2 ? 'flow' : 'smooth') : undefined,
            ])
          )
      }
    }
    for (const k in f.effects ?? {})
      if (!pictureIds.includes(k))
        err(
          'effects.' + k,
          screenIds.includes(k)
            ? `"${k}" belongs to a display. Put it under "effects" of a screen, or in a shot as { "${names[0]}": { "${k}": … } }.`
            : `There is no effect "${k}".${near(k, pictureIds)}`
        )
      else if (!s.effects?.[k]) effect('', k, f.effects![k], 'effects.' + k)
    for (const k in s.effects ?? {}) {
      const p = `${at}.effects.${k}`,
        v = s.effects![k]
      if (pictureIds.includes(k)) effect('', k, v as FxSpec, p)
      else if (dev.has(k)) {
        if (!v || typeof v !== 'object') err(p, `Name an effect, for example { "${k}": { "halo": "neon" } }.`)
        else
          for (const id in v as Record<string, FxSpec>)
            if (screenFx(id, p + '.' + id))
              effect(`dev:${k}/screens/main`, id, (v as Record<string, FxSpec>)[id], p + '.' + id)
      } else
        err(
          p,
          screenIds.includes(k)
            ? `"${k}" belongs to a display. Write { "${[...dev.keys()][0]}": { "${k}": … } }.`
            : `Neither a device in the cast nor an effect.${near(k, [...dev.keys(), ...pictureIds])}`
        )
    }

    // camera
    const list = Array.isArray(s.camera) ? s.camera : s.camera ? [s.camera] : []
    if (!list.length) {
      err(at + '.camera', 'Say what the camera sees, for example { "on": "laptop", "at": [0.5, 0.4], "width": 0.5 }.')
      return
    }
    let c: Setup = {}
    const pts = list
      .map((q, k) => {
        const p = `${at}.camera${Array.isArray(s.camera) ? `[${k}]` : ''}`
        known(q, 'on at width look fill distance angle roll place lens soft fstop focus t', p)
        c = {
          ...c,
          ...q,
          ...(q.on
            ? { look: undefined, fill: undefined }
            : q.look !== undefined
              ? { on: undefined, at: undefined, width: undefined, focus: q.focus }
              : {}),
          ...(q.width !== undefined || q.fill !== undefined ? { distance: q.distance } : {}),
          ...(q.soft !== undefined ? { fstop: q.fstop } : q.fstop !== undefined ? { soft: undefined } : {}),
        }
        return camera(c, p)
      })
      .filter(Boolean) as Record<string, number | string>[]
    if (!pts.length) return
    const ts = list.map((q, k) => q.t ?? (list.length > 1 ? k / (list.length - 1) : 0)),
      e = ez(s.ease, at + '.ease') ?? (list.length > 2 ? 'run' : RUN)
    for (const k in pts[0])
      put(
        'cam/' + k,
        i,
        pts.every(q => q[k] === pts[0][k])
          ? [[0, pts[0][k]]]
          : pts.map((q, j) => [ts[j], q[k], j < pts.length - 1 ? e : undefined])
      )
    put('cam/hand', i, [[0, s.hand ?? 0]])

    // movement
    for (const n in s.move ?? {}) {
      const m = s.move![n],
        p = `${at}.move.${n}`
      if (!isCast(n, p)) continue
      known(m, 'at turn tilt roll open scale brightness scroll lift halo press wave ease', p)
      const t = `${dev.has(n) ? 'dev' : 'ov'}:${n}/`,
        e = ez(m.ease, p + '.ease') ?? 'settle',
        go = (path: string, v: number | number[]) => {
          const a = Array.isArray(v) ? v : [v]
          put(
            t + path,
            i,
            a.length === 1
              ? [[0, a[0]]]
              : a.map((x, k) => [
                  k / (a.length - 1),
                  x,
                  k < a.length - 1 ? (a.length > 2 && !m.ease ? 'flow' : e) : undefined,
                ])
          )
        }
      if (m.at) {
        const lift = rest.get(n) ?? 0,
          a = ((Array.isArray(m.at[0]) ? m.at : [m.at]) as Vec3[]).map(q => [q[0], q[1] + lift, q[2]])
        ;['x', 'y', 'z'].forEach((k, j) =>
          go(
            k,
            a.map(q => q[j])
          )
        )
      }
      if (m.turn !== undefined) go('ry', m.turn)
      if (m.tilt !== undefined) go('rx', m.tilt)
      if (m.roll !== undefined) go(dev.has(n) ? 'rz' : 'rot', m.roll)
      if (m.scale !== undefined) go('scale', m.scale)
      if (m.open !== undefined) go('params/open', m.open)
      if (m.lift !== undefined) go('explode', m.lift)
      if (m.brightness !== undefined) go('screens/main/brightness', m.brightness)
      if (m.scroll !== undefined) go('screens/main/scroll', m.scroll)
      if (m.halo !== undefined) go('screens/main/halo', m.halo)
      if (m.press !== undefined) go('screens/main/touch', m.press)
      if (m.wave !== undefined) go('screens/main/wave', m.wave)
    }
    for (const n in s.play ?? {}) {
      const q = s.play![n],
        p = `${at}.play.${n}`
      if (!isCast(n, p, true)) continue
      known(q, 'src from speed props', p)
      const sc = dev.get(n)!.screens.main,
        own = f.cast[n].screen,
        src = q.src ?? (typeof own === 'string' ? own : own?.src),
        m = media(src, p)
      if (!src) err(p, `"${n}" has nothing on its screen yet. Give a src.`)
      if (m) {
        const t0 = starts[i]
        sc.clips = sc.clips.filter(k => Math.abs(k.start - t0) > 1e-3)
        sc.clips.push({ ...clip(m, t0, { ...(typeof own === 'object' ? { props: own.props } : {}), ...q }, total) })
      }
    }
    for (const t of s.titles ?? []) title(t, starts[i], starts[i + 1], at + '.titles')
  })
  for (const t of f.titles ?? []) title(t, 0, total, 'titles')

  function camera(c: Setup, p: string): Record<string, number | string> | null {
    const focal = c.lens ?? 85,
      [az, el] = c.angle ?? [0, 0]
    let dist = c.distance ?? 0,
      on = '',
      look: Vec3 = [0, 0, 0],
      width = 10
    if (c.on) {
      if (!isCast(c.on, p + '.on', true)) return null
      on = c.on
      const v = dev.get(on)!,
        r = screensOf(deviceById(v.def), { ...defaultParams(deviceById(v.def)), ...v.params })[0].rect,
        rw = (v.landscape ? r.h : r.w) * v.scale
      width = (c.width ?? 1) * rw
      if (!dist) dist = width / field(focal)
    } else {
      if (typeof c.look === 'string') {
        if (!isCast(c.look, p + '.look')) return null
        const v = dev.get(c.look),
          o = sol.get(c.look)
        if (v) {
          const s = sizeOf(v)
          look = [v.x, v.ground ? s[2] / 2 : v.y + (standing(v) ? (s[1] * v.scale) / 2 : 0), v.z]
          if (!dist) dist = ((s[1] * v.scale) / (c.fill ?? 0.7) / field(focal)) * aspect
        } else if (o) {
          look = [o.x, o.y, o.z]
          if (!dist) dist = ((o.size * o.scale) / (c.fill ?? 0.4) / field(focal)) * aspect
        }
      } else if (c.look) {
        look = c.look
        if (!dist) {
          err(p, 'Aiming at a point also needs a distance.')
          return null
        }
      } else {
        err(p, 'Needs "on" (a display) or "look" (a cast member or point).')
        return null
      }
      width = dist * field(focal)
    }
    const foc = c.focus ?? undefined
    let focusOn = 'auto',
      fu = -1,
      fv = 0.5
    if (Array.isArray(foc)) {
      if (!on) {
        err(p + '.focus', 'A focus point needs "on". To focus on somebody, give their name.')
        return null
      }
      focusOn = on
      ;[fu, fv] = foc
    } else if (typeof foc === 'string') {
      if (!isCast(foc, p + '.focus')) return null
      focusOn = foc
    }
    const soft = c.soft ?? 0.3,
      fstop = c.fstop ?? Math.min(90, Math.max(0.5, focal / 10 / (2 * Math.max(1e-4, soft * 0.075 * dist))))
    void width
    return {
      on,
      tu: c.at?.[0] ?? 0.5,
      tv: c.at?.[1] ?? 0.5,
      tx: look[0],
      ty: look[1],
      tz: look[2],
      az,
      el,
      roll: c.roll ?? 0,
      dist: +dist.toFixed(3),
      focal,
      fstop: +fstop.toFixed(3),
      focusOn,
      fu,
      fv,
      sx: 1 - 2 * (c.place?.[0] ?? 0.5),
      sy: 2 * (c.place?.[1] ?? 0.5) - 1,
      focus: 0,
    }
  }
  function title(t: Title, a: number, b: number, p: string) {
    known(
      t,
      'text at size font weight italic color align width leading tracking enter exit from to pace behind drift material matSpeed matDepth matColor2',
      p
    )
    if (t.material && t.material !== 'none' && !textMaterialInfo(t.material))
      err(
        p,
        `Unknown title material "${t.material}".${near(
          t.material,
          TEXT_MATERIALS.map(m => m.id)
        )}`
      )
    for (const k of [t.enter, t.exit])
      if (k && !INTROS.some(q => q[0] === k))
        err(
          p,
          `Unknown title animation "${k}".${near(
            k,
            INTROS.map(q => q[0])
          )}`
        )
    if (t.font && !FONTS.includes(t.font)) {
      /* installed fonts are allowed */
    }
    const id = `title${d.overlays.length + 1}`,
      start = a + (t.from ?? 0),
      end = Math.min(b, t.to !== undefined ? a + t.to : b),
      al = t.align ?? 'center',
      W = t.width ?? 0.8,
      x = t.at?.[0] ?? 0.5
    const o = newOverlay('text', {
      id,
      name: t.text.split('\n')[0].slice(0, 24),
      text: t.text,
      font: t.font ?? 'Inter Tight',
      weight: t.weight ?? 600,
      italic: !!t.italic,
      size: ((t.size ?? 0.09) * h) / Math.max(1, aspect < 1 ? 1.6 : 1),
      color: t.color ?? '#ffffff',
      align: al,
      width: W,
      leading: t.leading ?? 1.06,
      tracking: t.tracking ?? -0.03,
      x,
      y: t.at?.[1] ?? 0.5,
      start: +start.toFixed(4),
      end: +(end - 1e-3).toFixed(4),
      intro: t.enter ?? 'soft',
      outro: t.exit ?? (Math.abs(end - b) < 0.02 ? 'none' : 'fade'),
      introDur: t.pace ?? 0.9,
      behind: !!t.behind,
      edge: true,
      edgeX: true,
      ...(t.material && t.material !== 'none'
        ? {
            material: t.material,
            matSpeed: t.matSpeed ?? 1,
            matDepth: t.matDepth ?? 1,
            matColor2: t.matColor2 ?? textMaterialInfo(t.material)?.defaultColor2,
          }
        : {}),
    })
    d.overlays.push(o)
    const g = t.drift ?? 0.025
    if (g)
      d.tracks[`ov:${id}/scale`] = [
        { t: +start.toFixed(4), v: 1, e: 'linear' },
        { t: +end.toFixed(4), v: 1 + g },
      ]
  }

  // rows to keyframes: every shot states its own value, so a cut is a clean jump
  for (const [p, r] of rows) {
    const base = getProp(d, p) ?? 0,
      out: Key[] = []
    f.shots.forEach((_, i) => {
      const k = r.get(i) ?? ([[0, base]] as [number, number | string, Ease?][]),
        a = starts[i],
        b = starts[i + 1],
        last = i === f.shots.length - 1,
        A = i ? a - 5e-4 : a,
        B = last ? b : b - 1e-3
      k.forEach(([u, v, e], j) =>
        out.push({
          t: +(u <= 0 ? A : u >= 1 ? B : a + u * (b - a)).toFixed(5),
          v,
          ...(j === k.length - 1 ? { e: 'hold' } : e ? { e } : {}),
        })
      )
    })
    const tidy = out.filter((k, i) => !(i && out[i - 1].v === k.v && out[i - 1].e === 'hold' && k.e === 'hold'))
    if (tidy.length === 1) {
      const [o, q] = target(d, p)
      if (o) o[q] = tidy[0].v
    } else d.tracks[p] = tidy
  }
  for (const p in f.keys ?? {}) {
    const q = p.replace(/^([\w-]+)\//, (m, n) => (dev.has(n) ? `dev:${n}/` : sol.has(n) ? `ov:${n}/` : m))
    if (!target(d, q)[0]) {
      err(`keys.${p}`, 'No such property.')
      continue
    }
    d.tracks[q] = f.keys![p].map(([t, v, e]) => ({ t, v, ...(e ? { e } : {}) }))
  }
  // Apply built-in editor motion blocks (`shots[i].moves`) onto compiled keyframes
  f.shots.forEach((s, i) => {
    const a = starts[i],
      b = starts[i + 1]
    ;(s.moves ?? []).forEach((mv, j) => {
      const p = `shots[${i}].moves[${j}]`
      known(mv, 'id target from to', p)
      const m = moveById(mv.id)
      if (!m) {
        err(
          p + '.id',
          `Unknown move "${mv.id}".${near(
            mv.id,
            MOVES.map(x => x.id)
          )}`
        )
        return
      }
      const pad = i > 0 && !(mv.from && mv.from > 0) ? 0.002 : 0,
        t0 = a + (mv.from ?? 0) + pad,
        dur = Math.max(0.05, (mv.to !== undefined ? a + mv.to : b - 0.002) - t0),
        tid =
          mv.target && mv.target !== 'camera' && mv.target !== 'cam' && mv.target !== 'light'
            ? mv.target
            : (s.show?.[0] ?? d.devices[0]?.id ?? '')
      if (m.for === 'dev' && !dev.has(tid)) {
        err(p + '.target', `Move "${mv.id}" needs a device target.${near(tid, [...dev.keys()])}`)
        return
      }
      const had = new Set(Object.keys(d.tracks).filter(q => d.tracks[q].length)),
        was = evalDoc(d, t0, true)
      runMove(d, m, tid, t0, dur, was)
      // a move belongs to its shot: what it drives for the first time stays as it was in the shots before
      if (i > 0)
        for (const q in d.tracks) {
          if (had.has(q) || !d.tracks[q].length) continue
          const first = d.tracks[q][0],
            v = getProp(was, q)
          if (v === undefined || first.t <= a + 1e-4) continue
          d.tracks[q].unshift(
            { t: 0, v: v as number | string, e: 'hold' },
            ...(first.t > a + 0.01 ? [{ t: +(a + 0.002).toFixed(4), v: first.v, e: 'hold' as const }] : [])
          )
        }
    })
  })
  for (const v of d.devices) for (const s of Object.values(v.screens)) s.clips.sort((a, b) => a.start - b.start)
  ;(f.sound ?? []).forEach((s, i) => {
    known(s, 'src at trim seconds gain fadeIn fadeOut', `sound[${i}]`)
    const m = media(s.src, `sound[${i}].src`)
    if (m)
      d.audio.push({
        id: `sound${i + 1}`,
        media: m,
        start: s.at ?? 0,
        trim: s.trim ?? 0,
        dur: Math.min(s.seconds ?? 1e9, library.get(m)!.meta.dur - (s.trim ?? 0), total - (s.at ?? 0)),
        gain: s.gain ?? 1,
        fadeIn: s.fadeIn ?? 0,
        fadeOut: s.fadeOut ?? 0,
      })
  })
  const fl = (f.follow ?? [])
    .map((q, i) => {
      const o = readFollow(d, q, `follow[${i}]`, err)
      if (o && !f.sound?.length && (o.by === 'music' || (o.by === 'beat' && !o.rate)))
        err(
          `follow[${i}]`,
          `There is no sound to follow. Add "sound", or give a beat its own "rate" in beats a minute.`
        )
      return o
    })
    .filter(q => !!q)
  if (fl.length) {
    d.follow = fl
  }
  d.shots = f.shots.map((s, i) => ({
    id: `shot${i + 1}`,
    name: s.name ?? `Shot ${i + 1}`,
    start: starts[i],
    end: starts[i + 1],
    ...(s.engine ? { engine: s.engine } : {}),
  }))
  if (bad.length) throw new FilmError(bad)
  return d
}
const clip = (media: string, start: number, p: Play, total: number): Clip => ({
  id: Math.random().toString(36).slice(2, 9),
  media,
  start,
  dur: total,
  trim: p.from ?? 0,
  speed: p.speed ?? 1,
  volume: 0,
  from: 0,
  to: 0,
  ease: 'linear',
  transition: 'cut',
  ...(p.props ? { props: p.props } : {}),
})
const target = (d: Doc, path: string): [any, string] => {
  const [t, ...r] = path.split('/')
  let o: any = t === 'doc' ? d : (d as any)[t]
  if (t.includes(':')) {
    const [k, id] = t.split(':')
    o = (k === 'dev' ? d.devices : k === 'ov' ? d.overlays : k === 'light' ? d.rig.lights : ([] as any[])).find(
      (q: any) => q.id === id
    )
  }
  for (let i = 0; o && i < r.length - 1; i++) o = o[r[i]] ??= {}
  return [o, r[r.length - 1]]
}
