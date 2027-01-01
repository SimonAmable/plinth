// Fluent, composable TypeScript/JS SDK for Plinth Code Mode.
// Shared by Node sandbox (bin/lib/codemode.mjs), CLI (`plinth exec`), and external scripts.

export const LOOK_SYSTEMS = {
  obsidian: {
    note: 'Deep jet-black monochrome obsidian with reflective floor and editorial Serif/Sans typography',
    look: 'cinema',
    stage: {
      set: 'none',
      backdrop: ['#12151e', '#050608'],
      color: '#06070a',
      color2: '#12141a',
      gloss: 0.85,
      light: 'catalog',
      level: 1.6,
      ambient: 0.45,
      exposure: 0.25,
    },
    ink: '#ffffff',
    muted: '#a4abb8',
    behindInk: '#4a5263',
    serif: 'Instrument Serif',
    sans: 'Inter Tight',
    mono: 'JetBrains Mono',
  },
  alabaster: {
    note: 'Swiss gallery white / warm alabaster cyclorama with daylight softbox and crisp dark ink',
    look: 'day',
    stage: {
      set: 'cyc',
      color: '#f2f0eb',
      light: 'daylight',
      level: 1.15,
      ambient: 0.34,
      exposure: 0.1,
    },
    ink: '#121316',
    muted: '#5c606b',
    behindInk: '#d6d2c9',
    serif: 'Instrument Serif',
    sans: 'Inter Tight',
    mono: 'JetBrains Mono',
  },
  'noir-walnut': {
    note: 'Dark editorial walnut desk with hard rim lighting and moody contrast',
    look: 'cinema',
    stage: {
      set: 'walnut',
      color: '#161414',
      light: 'noir',
      level: 0.85,
      ambient: 0.08,
      exposure: 0.25,
    },
    ink: '#ffffff',
    muted: '#a8a29e',
    behindInk: '#36312e',
    serif: 'Instrument Serif',
    sans: 'Inter Tight',
    mono: 'JetBrains Mono',
  },
  'slate-minimal': {
    note: 'Architectural dark slate gloss floor with crisp overhead strip light',
    look: 'cinema',
    stage: {
      set: 'gloss',
      color: '#0c0e13',
      light: 'overhead',
      level: 1.55,
      ambient: 0.24,
      exposure: 0.36,
    },
    ink: '#ffffff',
    muted: '#9ca3b4',
    behindInk: '#3b4150',
    serif: 'Instrument Serif',
    sans: 'Inter Tight',
    mono: 'JetBrains Mono',
  },
}

/** Musical beat-grid calculator so films stay locked to tempo without hand-arithmetic. */
export function beats(bpm = 120, beatsPerBar = 4) {
  const spb = 60 / bpm
  return {
    bpm,
    spb,
    beat: (n = 1) => +(n * spb).toFixed(4),
    bar: (n = 1) => +(n * beatsPerBar * spb).toFixed(4),
    sixteenth: (n = 1) => +(n * spb * 0.25).toFixed(4),
    at: (barIndex, beatOffset = 0) => +((barIndex * beatsPerBar + beatOffset) * spb).toFixed(4),
  }
}

const clone = v => JSON.parse(JSON.stringify(v))

/** Focus-plane offset for tilted laptop / monitor displays so macro shots stay pin-sharp. */
export function screenFocusOffset(deviceName = 'iphone') {
  const d = String(deviceName).toLowerCase()
  if (d.includes('macbook') || d === 'laptop') return [0, 15.2, -14]
  if (d.includes('display') || d === 'monitor') return [0, 28.5, -10]
  if (d.includes('ipad') || d === 'tablet') return [0, 13.5, 0]
  if (d.includes('watch')) return [0, 5.4, 0]
  return [0, 11.2, 2]
}

export class FilmBuilder {
  constructor(name = 'Untitled Film', opts = {}) {
    this._sys = LOOK_SYSTEMS[opts.lookSystem ?? 'obsidian'] ?? LOOK_SYSTEMS.obsidian
    this._film = {
      name,
      size: opts.size ?? '1920x1080',
      fps: opts.fps ?? 24,
      look: opts.look ?? this._sys.look,
      ...(opts.shutter !== undefined ? { shutter: opts.shutter } : {}),
      stage: clone(opts.stage ?? this._sys.stage),
      cast: {},
      shots: [],
      ...(opts.sound ? { sound: Array.isArray(opts.sound) ? opts.sound : [{ src: opts.sound }] } : {}),
    }
    this._seq = 0
  }

  /** Apply a curated Look System (obsidian, alabaster, noir-walnut, slate-minimal). */
  look(systemId) {
    const sys = LOOK_SYSTEMS[systemId]
    if (!sys) throw new Error(`Unknown look system "${systemId}". Available: ${Object.keys(LOOK_SYSTEMS).join(', ')}`)
    this._sys = sys
    this._film.look = sys.look
    this._film.stage = clone(sys.stage)
    return this
  }

  shutter(v = 0.55) {
    this._film.shutter = v
    return this
  }

  stage(s) {
    this._film.stage = { ...this._film.stage, ...s }
    return this
  }

  cast(id, actor) {
    this._film.cast[id] = clone(actor)
    return this
  }

  /** Place a sculptural 3D architectural prop (torus, sphere, cylinder, cube, capsule, cone, pyramid, panel, star, heart, arrow, triangle). */
  prop(id, opts = {}) {
    this._film.cast[id] = clone({
      shape: opts.shape ?? 'torus',
      material: opts.material ?? 'glass',
      color: opts.color ?? '#eef3ff',
      width: opts.width ?? opts.size ?? 10,
      height: opts.height ?? opts.size ?? 10,
      depth: opts.depth ?? opts.size ?? 10,
      round: opts.round ?? 0.14,
      at: opts.at ?? [0, 6, 0],
      ...(opts.turn !== undefined ? { turn: opts.turn } : {}),
      ...(opts.tilt !== undefined ? { tilt: opts.tilt } : {}),
      ...(opts.roll !== undefined ? { roll: opts.roll } : {}),
      ...(opts.scale !== undefined ? { scale: opts.scale } : {}),
    })
    return this
  }

  sound(src, opts = {}) {
    this._film.sound ??= []
    this._film.sound.push({ src, ...opts })
    return this
  }

  shot(name, spec) {
    this._film.shots.push({ name, ...clone(spec) })
    return this
  }

  /** Switch an effect on. `lens`/`blueprint` cover the picture, "phone.halo" a display. With `shot`, only in that shot. */
  effect(what, spec, { shot } = {}) {
    const [who, id] = what.includes('.')
      ? [what.slice(0, what.lastIndexOf('.')), what.slice(what.lastIndexOf('.') + 1)]
      : ['', what]
    let to = this._film
    if (shot !== undefined) {
      to = this._film.shots.find((s, i) => s.name === shot || i === shot)
      if (!to) throw new Error(`effect("${what}"): no shot "${shot}" yet. Add the shot first.`)
    }
    if (!who) to.effects = { ...to.effects, [id]: clone(spec) }
    else if (to !== this._film) to.effects = { ...to.effects, [who]: { ...to.effects?.[who], [id]: clone(spec) } }
    else {
      const a = this._film.cast[who]
      if (!a) throw new Error(`effect("${what}"): nobody in the cast is called "${who}". Add the cast first.`)
      a.screen = typeof a.screen === 'string' ? { src: a.screen } : { ...a.screen }
      a.screen.effects = { ...a.screen.effects, [id]: clone(spec) }
    }
    return this
  }

  /** A look for the glass in front of the camera: "prime", "wide", "vintage", "action", or settings. */
  lens(spec = 'prime', opts) {
    return this.effect('lens', spec, opts)
  }

  /** Let a setting move by itself: follow('phone.halo.amount', 'beat', 0.6, { every: 2 }). */
  follow(what, by, amount, opts = {}) {
    this._film.follow ??= []
    this._film.follow.push({ what, by, amount, ...opts })
    return this
  }

  /**
   * Editorial depth-layered manifesto shot:
   * Giant `behind: true` kinetic headlines flash behind hero device(s) + crisp closing punchline.
   */
  manifesto({
    name = 'Manifesto',
    show,
    seconds = 5.2,
    strikes = [
      { word: '$10,000.', sub: 'STUDIO DAY  ·  CREW  ·  LIGHTING RIG', serif: false },
      { word: '6 weeks.', sub: 'KEYFRAMES  ·  RENDER FARM  ·  REVISIONS', serif: true },
      { word: '12 people.', sub: 'FOR ONE THIRTY-SECOND LAUNCH FILM', serif: false },
    ],
    punchline = 'Or three minutes.',
    distance = 86,
    engine = 'realtime',
  } = {}) {
    const ids = show ?? Object.keys(this._film.cast).slice(0, 2)
    const sys = this._sys
    const titles = []
    const punchDur = punchline ? Math.min(1.25, seconds * 0.24) : 0
    const strikeWindow = Math.max(1.2, seconds - punchDur - 0.35)
    const step = strikeWindow / Math.max(1, strikes.length)
    strikes.forEach((st, i) => {
      const a = +(0.3 + i * step).toFixed(2)
      const b = +(a + step - 0.06).toFixed(2)
      titles.push({
        text: st.word,
        font: st.serif ? sys.serif : sys.sans,
        italic: !!st.serif,
        weight: st.serif ? 400 : 800,
        size: st.serif ? 0.3 : 0.27,
        at: [0.5, 0.24],
        color: sys.behindInk,
        behind: true,
        enter: 'pop',
        exit: 'fade',
        pace: 0.22,
        from: a,
        to: b,
      })
      if (st.sub) {
        titles.push({
          text: st.sub,
          font: sys.mono,
          weight: 500,
          size: 0.026,
          at: [0.05, 0.91],
          align: 'left',
          color: sys.muted,
          tracking: 0.08,
          enter: 'wipe',
          exit: 'fade',
          pace: 0.25,
          from: a,
          to: b,
        })
      }
    })
    if (punchline) {
      titles.push({
        text: punchline,
        font: sys.serif,
        italic: true,
        weight: 400,
        size: 0.11,
        at: [0.5, 0.89],
        color: sys.ink,
        enter: 'blur',
        exit: 'fade',
        pace: 0.32,
        from: +(seconds - punchDur).toFixed(2),
        to: +(seconds - 0.05).toFixed(2),
      })
    }
    this._film.shots.push({
      name,
      seconds,
      show: ids,
      engine,
      ease: 'cine',
      stage: clone(sys.stage),
      light: { turn: [-30, 26] },
      camera: [
        { look: [0, 11.2, 2], distance, angle: [-16, 5], lens: 74, soft: 0.08, place: [0.5, 0.43] },
        { look: [0, 11.2, 2], distance: distance + 8, angle: [12, 7], lens: 74, soft: 0.08, place: [0.5, 0.43] },
      ],
      titles,
    })
    return this
  }

  /** Battle-tested 110mm triple-lens camera plateau macro. */
  macroOptics(deviceId, opts = {}) {
    const rack = opts.rackFocus ?? true
    const sec = opts.seconds ?? 0.95
    const label = opts.title ?? 'OPTICS.'
    this._film.shots.push({
      name: opts.name ?? 'Macro Optics',
      seconds: sec,
      show: [deviceId],
      engine: opts.engine ?? 'realtime',
      stage: { set: 'gloss', color: '#090b0f', light: 'overhead', level: 1.55, ambient: 0.15, exposure: 0.72 },
      light: { turn: [-42, 42] },
      move: { [deviceId]: { brightness: 0 } },
      camera: rack
        ? [
            {
              look: [0.6, 12.2, 0],
              distance: 28,
              angle: [144, 15],
              roll: -4,
              lens: 110,
              soft: 0.95,
              place: [0.74, 0.5],
              t: 0,
            },
            {
              look: [0.6, 12.2, 0],
              distance: 25,
              angle: [156, 10],
              roll: -1,
              lens: 110,
              soft: 0.16,
              place: [0.74, 0.5],
              t: 0.28,
            },
            {
              look: [0.6, 12.2, 0],
              distance: 23,
              angle: [168, 7],
              roll: 2,
              lens: 110,
              soft: 0.16,
              place: [0.74, 0.5],
              t: 0.74,
            },
            {
              look: [0.6, 12.2, 0],
              distance: 21,
              angle: [176, 5],
              roll: 4,
              lens: 110,
              soft: 0.95,
              place: [0.74, 0.5],
              t: 1,
            },
          ]
        : [
            { look: [0.6, 12.2, 0], distance: 26, angle: [148, 13], lens: 110, soft: 0.18, place: [0.74, 0.5] },
            { look: [0.6, 12.2, 0], distance: 22, angle: [170, 7], lens: 110, soft: 0.18, place: [0.74, 0.5] },
          ],
      ...(label
        ? {
            titles: [
              {
                text: label,
                font: this._sys.sans,
                weight: 800,
                size: 0.075,
                at: [0.08, 0.5],
                align: 'left',
                color: '#ffffff',
                enter: 'blur',
                exit: 'fade',
                pace: 0.22,
                from: 0.12,
                to: +(sec - 0.1).toFixed(2),
              },
            ],
          }
        : {}),
    })
    return this
  }

  /** Battle-tested 105mm grazing backlit MacBook Pro keyboard macro. */
  macroKeyboard(deviceId, opts = {}) {
    const rack = opts.rackFocus ?? true
    const sec = opts.seconds ?? 0.95
    const label = opts.title ?? 'Precision.'
    this._film.shots.push({
      name: opts.name ?? 'Macro Keyboard',
      seconds: sec,
      show: [deviceId],
      engine: opts.engine ?? 'realtime',
      stage: { set: 'gloss', color: '#090b0f', light: 'catalog', level: 1.85, ambient: 0.28, exposure: 0.48 },
      light: { turn: [-40, 40] },
      camera: rack
        ? [
            {
              look: [-4, 1.8, 4.5],
              distance: 25,
              angle: [-36, 18],
              roll: 4,
              lens: 105,
              soft: 0.95,
              place: [0.5, 0.56],
              t: 0,
            },
            {
              look: [-1, 1.8, 4.0],
              distance: 23,
              angle: [-20, 15],
              roll: 1,
              lens: 105,
              soft: 0.16,
              place: [0.5, 0.56],
              t: 0.28,
            },
            {
              look: [3, 1.8, 3.5],
              distance: 22,
              angle: [-6, 13],
              roll: -2,
              lens: 105,
              soft: 0.16,
              place: [0.5, 0.56],
              t: 0.74,
            },
            {
              look: [6, 1.8, 3.0],
              distance: 21,
              angle: [4, 12],
              roll: -4,
              lens: 105,
              soft: 0.95,
              place: [0.5, 0.56],
              t: 1,
            },
          ]
        : [
            { look: [-3, 1.8, 4.2], distance: 24, angle: [-30, 16], lens: 105, soft: 0.18, place: [0.5, 0.56] },
            { look: [5, 1.8, 3.2], distance: 22, angle: [2, 13], lens: 105, soft: 0.18, place: [0.5, 0.56] },
          ],
      ...(label
        ? {
            titles: [
              {
                text: label,
                font: this._sys.serif,
                italic: true,
                weight: 400,
                size: 0.095,
                at: [0.92, 0.16],
                align: 'right',
                color: '#ffffff',
                enter: 'blur',
                exit: 'fade',
                pace: 0.22,
                from: 0.12,
                to: +(sec - 0.1).toFixed(2),
              },
            ],
          }
        : {}),
    })
    return this
  }

  /** Battle-tested 100mm Watch Digital Crown & glowing rings macro. */
  macroCrown(deviceId, opts = {}) {
    const rack = opts.rackFocus ?? true
    const sec = opts.seconds ?? 0.95
    const label = opts.title ?? 'CRAFT.'
    this._film.shots.push({
      name: opts.name ?? 'Macro Crown',
      seconds: sec,
      show: [deviceId],
      engine: opts.engine ?? 'realtime',
      stage: { set: 'gloss', color: '#090b0f', light: 'catalog', level: 1.65, ambient: 0.26, exposure: 0.34 },
      light: { turn: [-45, 40] },
      move: { [deviceId]: { turn: [-46, 12] } },
      camera: rack
        ? [
            {
              look: [0, 5.4, 0],
              distance: 29,
              angle: [58, 12],
              roll: -4,
              lens: 100,
              soft: 0.95,
              place: [0.38, 0.5],
              t: 0,
            },
            {
              look: [0, 5.4, 0],
              distance: 27,
              angle: [42, 9],
              roll: -1,
              lens: 100,
              soft: 0.14,
              place: [0.38, 0.5],
              t: 0.28,
            },
            {
              look: [0, 5.4, 0],
              distance: 25,
              angle: [26, 7],
              roll: 2,
              lens: 100,
              soft: 0.14,
              place: [0.38, 0.5],
              t: 0.74,
            },
            {
              look: [0, 5.4, 0],
              distance: 24,
              angle: [14, 6],
              roll: 4,
              lens: 100,
              soft: 0.95,
              place: [0.38, 0.5],
              t: 1,
            },
          ]
        : [
            { look: [0, 5.4, 0], distance: 28, angle: [48, 10], lens: 100, soft: 0.14, place: [0.38, 0.5] },
            { look: [0, 5.4, 0], distance: 25, angle: [18, 7], lens: 100, soft: 0.14, place: [0.38, 0.5] },
          ],
      ...(label
        ? {
            titles: [
              {
                text: label,
                font: this._sys.sans,
                weight: 800,
                size: 0.075,
                at: [0.92, 0.5],
                align: 'right',
                color: '#ffffff',
                enter: 'blur',
                exit: 'fade',
                pace: 0.22,
                from: 0.12,
                to: +(sec - 0.1).toFixed(2),
              },
            ],
          }
        : {}),
    })
    return this
  }

  /** Battle-tested 95mm refracting crystal-glass bevel macro. */
  macroGlass(deviceId, opts = {}) {
    const rack = opts.rackFocus ?? true
    const sec = opts.seconds ?? 0.95
    const label = opts.title ?? 'Real glass.'
    this._film.shots.push({
      name: opts.name ?? 'Macro Glass',
      seconds: sec,
      show: [deviceId],
      engine: opts.engine ?? 'realtime',
      stage: { set: 'gloss', color: '#0b0d12', light: 'catalog', level: 1.75, ambient: 0.44, exposure: 0.34 },
      light: { turn: [-50, 45] },
      move: { [deviceId]: { turn: [-48, 22] } },
      camera: rack
        ? [
            {
              look: [0, 9.5, 0],
              distance: 30,
              angle: [-40, 8],
              roll: 5,
              lens: 95,
              soft: 0.95,
              place: [0.68, 0.5],
              t: 0,
            },
            {
              look: [0, 9.5, 0],
              distance: 28,
              angle: [-24, 6],
              roll: 2,
              lens: 95,
              soft: 0.14,
              place: [0.68, 0.5],
              t: 0.28,
            },
            {
              look: [0, 9.5, 0],
              distance: 26,
              angle: [-6, 5],
              roll: -1,
              lens: 95,
              soft: 0.14,
              place: [0.68, 0.5],
              t: 0.74,
            },
            {
              look: [0, 9.5, 0],
              distance: 24,
              angle: [8, 4],
              roll: -4,
              lens: 95,
              soft: 0.95,
              place: [0.68, 0.5],
              t: 1,
            },
          ]
        : [
            { look: [0, 9.5, 0], distance: 29, angle: [-32, 7], lens: 95, soft: 0.14, place: [0.68, 0.5] },
            { look: [0, 9.5, 0], distance: 25, angle: [6, 5], lens: 95, soft: 0.14, place: [0.68, 0.5] },
          ],
      ...(label
        ? {
            titles: [
              {
                text: label,
                font: this._sys.serif,
                italic: true,
                weight: 400,
                size: 0.095,
                at: [0.08, 0.5],
                align: 'left',
                color: '#ffffff',
                enter: 'blur',
                exit: 'fade',
                pace: 0.22,
                from: 0.12,
                to: +(sec - 0.1).toFixed(2),
              },
            ],
          }
        : {}),
    })
    return this
  }

  /**
   * Automatic spatial speed-ramped one-take shot across multiple stations.
   * Computes non-photobombing X spacing from FOV, locks exact focal Z for tilted laptops/monitors,
   * inserts silky 0.55 s motion-blurred whip-ramps, and times all titles cleanly.
   */
  speedRampOneTake(stations, opts = {}) {
    if (!stations?.length) throw new Error('speedRampOneTake requires at least one station')
    const whipSec = opts.whipSeconds ?? 0.55
    const spacing = opts.spacing ?? 125
    const total = +(
      stations.reduce((s, q) => s + (q.seconds ?? 4), 0) +
      Math.max(0, stations.length - 1) * whipSec
    ).toFixed(3)
    const startX = -((stations.length - 1) * spacing) / 2
    const show = []
    const camera = []
    const titles = []
    const move = {}
    let curT = 0

    stations.forEach((st, idx) => {
      const cx = +(startX + idx * spacing).toFixed(1)
      const dur = st.seconds ?? 4
      const ids = Array.isArray(st.actors) ? st.actors : st.actor ? [st.actor] : []
      // Position each actor relative to station center cx
      ids.forEach((entry, k) => {
        const id = typeof entry === 'string' ? entry : (entry.id ?? `st${idx}_${k}`)
        if (typeof entry === 'object') {
          const baseAt = entry.at ?? [0, 0, 0]
          const actor = clone(entry)
          delete actor.id
          actor.at = [cx + baseAt[0], baseAt[1], baseAt[2]]
          this._film.cast[id] = actor
        } else if (this._film.cast[id]) {
          const a = this._film.cast[id].at ?? [0, 0, 0]
          this._film.cast[id].at = [cx + a[0], a[1], a[2]]
        }
        show.push(id)
      })
      if (st.move) Object.assign(move, clone(st.move))
      const firstId = typeof ids[0] === 'string' ? ids[0] : (ids[0]?.id ?? show[show.length - 1])
      const devKind = this._film.cast[firstId]?.device ?? 'iphone'
      const [fx, fy, fz] = st.focusOffset ?? screenFocusOffset(devKind)
      const look = [cx + fx, fy, fz]
      const dist = st.distance ?? (devKind === 'macbook' ? 62 : devKind === 'display' ? 116 : 86)
      const distEnd = st.distanceEnd ?? dist + 8
      const lens = st.lens ?? (devKind === 'macbook' ? 78 : 74)
      const soft = st.soft ?? (devKind === 'macbook' || devKind === 'display' ? 0.03 : 0.08)
      const place = st.place ?? [0.5, 0.44]
      const [yaw0, pitch0] = st.angleStart ?? [-14, 5]
      const [yaw1, pitch1] = st.angleEnd ?? [12, 6]
      const roll0 = st.rollStart ?? 0
      const roll1 = st.rollEnd ?? roll0

      const t0 = +(curT / total).toFixed(4)
      const t1 = +((curT + dur) / total).toFixed(4)
      camera.push(
        { look, distance: dist, angle: [yaw0, pitch0], roll: roll0, lens, soft, place, t: t0 },
        { look, distance: distEnd, angle: [yaw1, pitch1], roll: roll1, lens, soft, place, t: t1 }
      )
      if (st.title) {
        titles.push({
          text: st.title,
          font: st.serif ? this._sys.serif : this._sys.sans,
          italic: !!st.serif,
          weight: st.serif ? 400 : 700,
          size: st.serif ? 0.096 : 0.074,
          at: [0.5, 0.89],
          color: this._sys.ink,
          enter: 'blur',
          exit: 'fade',
          pace: 0.35,
          from: +(curT + 0.4).toFixed(2),
          to: +(curT + dur - 0.1).toFixed(2),
        })
      }
      if (st.behindWord) {
        titles.push({
          text: st.behindWord,
          font: st.behindSerif ? this._sys.serif : this._sys.sans,
          italic: !!st.behindSerif,
          weight: st.behindSerif ? 400 : 800,
          size: st.behindSerif ? 0.3 : 0.25,
          at: [0.5, 0.28],
          color: this._sys.behindInk,
          behind: true,
          enter: 'blur',
          exit: 'fade',
          pace: 0.38,
          from: +(curT + 0.2).toFixed(2),
          to: +(curT + dur - 0.1).toFixed(2),
        })
      }
      curT += dur + whipSec
    })

    if (opts.blurOut) {
      const last = clone(camera[camera.length - 1])
      camera[camera.length - 1].t = Math.max(0, +(last.t - 0.03).toFixed(4))
      camera.push({ ...last, soft: 0.92, t: 1 })
    }
    this._film.shutter = opts.shutter ?? 0.55
    this._film.shots.push({
      name: opts.name ?? 'One Take',
      seconds: total,
      show,
      engine: opts.engine ?? 'realtime',
      ease: 'run',
      hand: opts.hand ?? 0.04,
      stage: clone(this._sys.stage),
      light: { turn: [-32, 32] },
      ...(Object.keys(move).length ? { move } : {}),
      camera,
      titles,
    })
    return this
  }

  /** Sculptural 3D satin-chrome wordmark finale with optional rack-focus entry & editorial end copy. */
  endCard({
    word = 'PLINTH',
    subtitle = 'Free. Open source. In your browser.',
    lead = 'No studio.  No subscription.  No watermark.',
    seconds = 5.4,
    rackIn = true,
    personalLogo = null,
    engine = 'realtime',
  } = {}) {
    const id = `endWord_${++this._seq}`
    const show = [id]
    this._film.cast[id] = {
      word,
      font: this._sys.sans,
      weight: 800,
      size: 10.5,
      depth: 2.4,
      material: 'satin',
      color: '#f4f6fa',
      at: [0, 14.5, 0],
    }
    const move = { [id]: { turn: [-28, 6], ease: 'settle' } }
    if (personalLogo) {
      const pid = `endSig_${this._seq}`
      this._film.cast[pid] = {
        logo: personalLogo,
        size: 2.6,
        depth: 0.7,
        material: 'satin',
        color: '#b4bccb',
        at: [16, 2.0, 5],
      }
      move[pid] = { turn: [-18, 12], ease: 'settle' }
      show.push(pid)
    }
    const titles = []
    if (lead) {
      titles.push({
        text: lead,
        font: this._sys.sans,
        weight: 500,
        size: 0.048,
        at: [0.5, 0.72],
        color: this._sys.muted,
        enter: 'words',
        exit: 'fade',
        pace: 0.65,
        from: 0.45,
        to: +(seconds * 0.48).toFixed(2),
      })
    }
    if (subtitle) {
      titles.push({
        text: subtitle,
        font: this._sys.serif,
        italic: true,
        weight: 400,
        size: 0.088,
        at: [0.5, 0.73],
        color: this._sys.ink,
        enter: 'blur',
        pace: 0.45,
        from: lead ? +(seconds * 0.52).toFixed(2) : 0.45,
        to: seconds,
      })
    }
    this._film.shots.push({
      name: 'The Drop',
      seconds,
      show,
      engine,
      ease: 'cine',
      stage: clone(this._sys.stage),
      light: { turn: [-36, 36] },
      move,
      camera: rackIn
        ? [
            {
              look: [0, 13.5, 0],
              distance: 110,
              angle: [-16, 5],
              roll: 0,
              lens: 76,
              soft: 0.95,
              place: [0.5, 0.36],
              t: 0,
            },
            {
              look: [0, 13.5, 0],
              distance: 100,
              angle: [-8, 5],
              roll: 0,
              lens: 76,
              soft: 0.08,
              place: [0.5, 0.36],
              t: 0.14,
            },
            {
              look: [0, 13.5, 0],
              distance: 92,
              angle: [10, 6],
              roll: 0,
              lens: 76,
              soft: 0.08,
              place: [0.5, 0.36],
              t: 1,
            },
          ]
        : [
            { look: [0, 13.5, 0], distance: 102, angle: [-14, 5], lens: 76, soft: 0.08, place: [0.5, 0.36] },
            { look: [0, 13.5, 0], distance: 92, angle: [10, 6], lens: 76, soft: 0.08, place: [0.5, 0.36] },
          ],
      titles,
    })
    return this
  }

  build() {
    return clone(this._film)
  }
}

export function film(name, opts) {
  return new FilmBuilder(name, opts)
}

/**
 * Deterministic self-healing geometry pass over a Film JSON using review() notes.
 * Automatically backs out clipped cameras, clears title-vs-device collisions, and pads clipped titles.
 */
export function autoFixFilm(filmObj, notes = []) {
  const f = clone(filmObj)
  const fixes = []
  const byShot = i => f.shots?.[i - 1]
  for (const n of notes) {
    const m = /^Shot (\d+)\b/.exec(n)
    if (!m) continue
    const idx = Number(m[1])
    const s = byShot(idx)
    if (!s) continue
    const cams = Array.isArray(s.camera) ? s.camera : [s.camera]

    // 1. Device touches/clips frame edge -> back camera distance out cleanly
    const clip = /just touches the edge.*?\((\d+)% is cut off\)/.exec(n)
    if (clip) {
      const pct = Math.min(40, Math.max(5, Number(clip[1])))
      const mult = +(1 + (pct / 100) * 1.15 + 0.08).toFixed(3)
      for (const c of cams) {
        if (typeof c.distance === 'number') c.distance = +(c.distance * mult).toFixed(2)
        else if (typeof c.width === 'number') c.width = +(c.width * mult).toFixed(3)
        else if (typeof c.fill === 'number') c.fill = +(c.fill / mult).toFixed(3)
      }
      fixes.push(`Shot ${idx}: backed camera out ×${mult} to clear ${pct}% edge clip`)
      continue
    }

    // 2. Title crosses device edge -> lift subject slightly upward & push bottom title cleanly down
    const cross = /"([^"]+)" crosses the edge of/.exec(n)
    if (cross) {
      const prefix = cross[1]
      const t = (s.titles ?? []).find(q => q.text.startsWith(prefix))
      if (t) {
        const y = t.at?.[1] ?? 0.5
        if (y >= 0.72) {
          t.at = [t.at?.[0] ?? 0.5, Math.min(0.91, +(y + 0.03).toFixed(2))]
          for (const c of cams) {
            const p = c.place ?? [0.5, 0.5]
            c.place = [p[0], Math.max(0.35, +(p[1] - 0.04).toFixed(2))]
            if (typeof c.distance === 'number') c.distance = +(c.distance * 1.09).toFixed(2)
          }
          fixes.push(`Shot ${idx}: separated "${prefix}" from device (lifted place & backed distance ×1.09)`)
        } else if (y <= 0.25) {
          t.at = [t.at?.[0] ?? 0.5, Math.max(0.08, +(y - 0.02).toFixed(2))]
          for (const c of cams) {
            const p = c.place ?? [0.5, 0.5]
            c.place = [p[0], Math.min(0.58, +(p[1] + 0.04).toFixed(2))]
          }
          fixes.push(`Shot ${idx}: separated top label "${prefix}" from device`)
        }
      }
      continue
    }

    // 3. Title runs out of frame or sits against edge -> clamp safely inside margins
    const edge = /"([^"]+)" (runs out of the frame|sits against the edge)/.exec(n)
    if (edge) {
      const prefix = edge[1]
      const t = (s.titles ?? []).find(q => q.text.startsWith(prefix))
      if (t) {
        const x = t.at?.[0] ?? 0.5,
          y = t.at?.[1] ?? 0.5
        t.at = [Math.min(0.92, Math.max(0.08, x)), Math.min(0.91, Math.max(0.08, y))]
        if ((t.size ?? 0.08) > 0.06) t.size = +((t.size ?? 0.08) * 0.88).toFixed(3)
        fixes.push(`Shot ${idx}: clamped "${prefix}" inside safe area`)
      }
    }
  }
  return { film: f, fixes }
}
