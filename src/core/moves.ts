import type { Doc, Key } from './doc'
import { getProp } from './doc'
import type { Ease } from './ease'
import { sizeOf, standing } from './compose'
import { NOTICE } from './demo'
/** Motion presets. Each one writes ordinary keyframes around the pose you already framed, so everything stays editable. */
export interface Move {
  id: string
  name: string
  note: string
  for: 'cam' | 'dev' | 'light'
  dur: number
  run: (c: Ctx) => void
  /** works on any object, not only a device */ any?: boolean
  needs?: (d: Doc, id: string) => boolean
}
interface Ctx {
  d: Doc
  id: string
  t: number
  dur: number
  /** value now */ get: (p: string) => number
  /** offsets from the current value: [fraction of the move, offset, ease] */ rel: (
    p: string,
    k: [number, number, Ease?][]
  ) => void
  abs: (p: string, k: [number, number | string, Ease?][]) => void
}
const dev = (d: Doc, id: string) => d.devices.find(v => v.id === id)
/** Speed that starts and ends gently but never stands still in the middle: how a dolly on rails moves. */
const RAIL: Ease = [0.32, 0.12, 0.4, 0.96]
/** Arrives fast and spends a long time settling. */
const SOFT: Ease = [0.08, 0.72, 0.12, 1]
const SWAY: Ease = [0.37, 0, 0.63, 1]
const screenOf = (d: Doc, id: string) => {
  const v = dev(d, id)
  return v && (Object.keys(v.screens)[0] ?? 'main')
}
/** A press that fades while its wave runs out. With a box it names what was pressed; without one it keeps the scene's own. */
function ripple(c: Ctx, box?: Record<'touchX' | 'touchY' | 'touchW' | 'touchH', number>, hard = 1) {
  const p = `dev:${c.id}/screens/${screenOf(c.d, c.id)}/`
  c.abs(p + 'touch', [
    [0, 0, 'out'],
    [0.12, hard, 'smooth'],
    [0.5, hard * 0.9, 'smooth'],
    [1, 0],
  ])
  c.abs(p + 'wave', [
    [0, 0, [0.2, 0.42, 0.45, 1]],
    [1, 1],
  ])
  for (const k of ['touchX', 'touchY', 'touchW', 'touchH'] as const) {
    // an earlier press may have left its box behind
    if (box) c.abs(p + k, [[0, box[k], 'hold']])
    else if (c.d.tracks[p + k]?.length) c.abs(p + k, [[0, Number(getProp(c.d, p + k)), 'hold']])
  }
}
/** The halo, if there is one, breathes out once. */
function swell(c: Ctx) {
  const p = `dev:${c.id}/screens/${screenOf(c.d, c.id)}/halo`,
    v = c.get(p)
  if (v > 0)
    c.abs(p, [
      [0, v, 'out'],
      [0.16, Math.min(2, v * 1.6), 'smooth'],
      [1, v],
    ])
}
export const MOVES: Move[] = [
  // Camera. Two or three axes always travel together: a single axis on its own is what makes a move look like software.
  {
    id: 'push',
    name: 'Slow push',
    note: 'Creeps closer with a slight arc',
    for: 'cam',
    dur: 6,
    run: c => {
      const v = c.get('cam/dist')
      c.abs('cam/dist', [
        [0, v * 1.22, RAIL],
        [1, v],
      ])
      c.rel('cam/az', [
        [0, -5, RAIL],
        [1, 0],
      ])
      c.rel('cam/el', [
        [0, 1.6, RAIL],
        [1, 0],
      ])
    },
  },
  {
    id: 'pull',
    name: 'Pull back',
    note: 'Starts tight, reveals the set',
    for: 'cam',
    dur: 5,
    run: c => {
      const v = c.get('cam/dist')
      c.abs('cam/dist', [
        [0, v * 0.36, 'cine'],
        [1, v],
      ])
      c.rel('cam/az', [
        [0, 16, 'cine'],
        [1, 0],
      ])
      c.rel('cam/el', [
        [0, -Math.min(5, Math.max(0, c.get('cam/el') - 1)), 'cine'],
        [1, 0],
      ])
    },
  },
  {
    id: 'orbit',
    name: 'Orbit',
    note: 'Arcs around the subject',
    for: 'cam',
    dur: 6,
    run: c => {
      const v = c.get('cam/dist')
      c.rel('cam/az', [
        [0, -42, RAIL],
        [1, 0],
      ])
      c.rel('cam/el', [
        [0, 5, RAIL],
        [1, 0],
      ])
      c.abs('cam/dist', [
        [0, v * 1.08, SWAY],
        [0.5, v * 0.94, SWAY],
        [1, v],
      ])
    },
  },
  {
    id: 'drift',
    name: 'Drift',
    note: 'Barely moving, very calm',
    for: 'cam',
    dur: 8,
    run: c => {
      c.rel('cam/az', [
        [0, -7, 'run'],
        [1, 7],
      ])
      const v = c.get('cam/dist')
      c.abs('cam/dist', [
        [0, v * 1.04, 'run'],
        [1, v * 0.96],
      ])
    },
  },
  {
    id: 'crane',
    name: 'Crane down',
    note: 'From overhead to eye level',
    for: 'cam',
    dur: 5,
    run: c => {
      const v = c.get('cam/dist')
      c.rel('cam/el', [
        [0, Math.min(62, 80 - c.get('cam/el')), 'cine'],
        [1, 0],
      ])
      c.rel('cam/az', [
        [0, -30, 'cine'],
        [1, 0],
      ])
      c.abs('cam/dist', [
        [0, v * 1.12, 'cine'],
        [1, v],
      ])
    },
  },
  {
    id: 'rise',
    name: 'Low rise',
    note: 'Lifts from the floor',
    for: 'cam',
    dur: 5,
    run: c => {
      const h = c.get('cam/dist') * 0.09
      c.rel('cam/ty', [
        [0, -h, RAIL],
        [1, 0],
      ])
      c.rel('cam/el', [
        [0, -Math.max(0, c.get('cam/el') - 1), RAIL],
        [1, 0],
      ])
      c.rel('cam/az', [
        [0, 10, RAIL],
        [1, 0],
      ])
    },
  },
  {
    id: 'truck',
    name: 'Glide past',
    note: 'Slides sideways while turning to look',
    for: 'cam',
    dur: 6,
    run: c => {
      const v = ((c.get('cam/dist') * 36) / c.get('cam/focal')) * Math.min(1, c.d.w / c.d.h)
      c.rel('cam/tx', [
        [0, -v * 0.2, 'run'],
        [1, v * 0.06],
      ])
      c.rel('cam/az', [
        [0, 14, 'run'],
        [1, -4],
      ])
    },
  },
  {
    id: 'vertigo',
    name: 'Dolly zoom',
    note: 'Lens widens as it moves in',
    for: 'cam',
    dur: 4,
    run: c => {
      const f = c.get('cam/focal'),
        v = c.get('cam/dist')
      c.abs('cam/focal', [
        [0, f * 1.8, 'smooth'],
        [1, f],
      ])
      c.abs('cam/dist', [
        [0, v * 1.8, 'smooth'],
        [1, v],
      ])
    },
  },
  {
    id: 'rack',
    name: 'Focus pull',
    note: 'Soft to sharp',
    for: 'cam',
    dur: 2.5,
    run: c => {
      c.d.cam.dof = true
      const v = c.get('cam/dist')
      c.rel('cam/focus', [
        [0, v * 0.35, 'cine'],
        [1, 0],
      ])
      c.abs('cam/dist', [
        [0, v * 1.03, RAIL],
        [1, v],
      ])
    },
  },
  {
    id: 'whip',
    name: 'Whip in',
    note: 'Fast arc that settles',
    for: 'cam',
    dur: 1.8,
    run: c => {
      const v = c.get('cam/dist')
      c.rel('cam/az', [
        [0, -115, SOFT],
        [1, 0],
      ])
      c.abs('cam/dist', [
        [0, v * 1.7, SOFT],
        [1, v],
      ])
      c.rel('cam/roll', [
        [0, -7, 'settle'],
        [0.8, 0],
      ])
    },
  },
  {
    id: 'spiral',
    name: 'Spiral in',
    note: 'Circles down onto the product',
    for: 'cam',
    dur: 6,
    run: c => {
      c.rel('cam/az', [
        [0, -150, 'cine'],
        [1, 0],
      ])
      c.rel('cam/el', [
        [0, Math.min(38, 80 - c.get('cam/el')), 'cine'],
        [1, 0],
      ])
      {
        const v = c.get('cam/dist')
        c.abs('cam/dist', [
          [0, v * 1.9, 'cine'],
          [1, v],
        ])
      }
    },
  },
  {
    id: 'overhead',
    name: 'From above',
    note: 'Looks straight down, then drops to eye level',
    for: 'cam',
    dur: 4,
    run: c => {
      c.rel('cam/el', [
        [0, 86 - c.get('cam/el'), 'cine'],
        [1, 0],
      ])
      c.rel('cam/az', [
        [0, -12, 'cine'],
        [1, 0],
      ])
      {
        const v = c.get('cam/dist')
        c.abs('cam/dist', [
          [0, v * 0.86, 'cine'],
          [1, v],
        ])
      }
    },
  },
  {
    id: 'close',
    name: 'Close to wide',
    note: 'Starts against the glass',
    for: 'cam',
    dur: 4,
    run: c => {
      {
        const v = c.get('cam/dist')
        c.abs('cam/dist', [
          [0, v * 0.24, SOFT],
          [1, v],
        ])
      }
      c.rel('cam/az', [
        [0, 34, SOFT],
        [1, 0],
      ])
      c.rel('cam/roll', [
        [0, 6, SOFT],
        [1, 0],
      ])
    },
  },
  {
    id: 'punch',
    name: 'Punch in',
    note: 'One quick step closer, on a beat',
    for: 'cam',
    dur: 0.7,
    run: c => {
      {
        const v = c.get('cam/dist')
        c.abs('cam/dist', [
          [0, v * 1.42, 'snap'],
          [1, v],
        ])
      }
    },
  },
  {
    id: 'dutch',
    name: 'Dutch tilt',
    note: 'Leans over as it closes in',
    for: 'cam',
    dur: 4,
    run: c => {
      c.rel('cam/roll', [
        [0, -14, RAIL],
        [1, 0],
      ])
      c.rel('cam/az', [
        [0, -18, RAIL],
        [1, 0],
      ])
      {
        const v = c.get('cam/dist')
        c.abs('cam/dist', [
          [0, v * 1.16, RAIL],
          [1, v],
        ])
      }
    },
  },
  {
    id: 'swayloop',
    name: 'Sway',
    note: 'Side to side, loops',
    for: 'cam',
    dur: 6,
    run: c => {
      c.rel('cam/az', [
        [0, -9, SWAY],
        [0.5, 9, SWAY],
        [1, -9],
      ])
      c.rel('cam/el', [
        [0, 0, SWAY],
        [0.25, 1.6, SWAY],
        [0.75, -1.2, SWAY],
        [1, 0],
      ])
    },
  },
  {
    id: 'lap',
    name: 'Full lap',
    note: 'All the way round, loops',
    for: 'cam',
    dur: 10,
    run: c => {
      c.rel('cam/az', [
        [0, 0, 'linear'],
        [1, 360],
      ])
    },
  },
  {
    id: 'flyover',
    name: 'Fly over',
    note: 'Comes over the top and tips down to the front',
    for: 'cam',
    dur: 5,
    run: c => {
      c.rel('cam/el', [
        [0, 74 - c.get('cam/el'), 'cine'],
        [1, 0],
      ])
      c.rel('cam/az', [
        [0, 160, 'cine'],
        [1, 0],
      ])
      {
        const v = c.get('cam/dist')
        c.abs('cam/dist', [
          [0, v * 1.5, 'cine'],
          [1, v],
        ])
      }
    },
  },
  {
    id: 'steps',
    name: 'Three stops',
    note: 'Turns in short steps with a rest on each',
    for: 'cam',
    dur: 5,
    run: c => {
      c.rel('cam/az', [
        [0, -54, 'snap'],
        [0.22, -28, 'hold'],
        [0.36, -28, 'snap'],
        [0.6, 6, 'hold'],
        [0.72, 6, 'snap'],
        [1, 0],
      ])
      {
        const v = c.get('cam/dist')
        c.abs('cam/dist', [
          [0, v * 1.2, 'cine'],
          [1, v],
        ])
      }
    },
  },
  {
    id: 'leave',
    name: 'Drift away',
    note: 'Ends the film: backs off and lifts',
    for: 'cam',
    dur: 4,
    run: c => {
      {
        const v = c.get('cam/dist')
        c.abs('cam/dist', [
          [0, v, RAIL],
          [1, v * 1.8],
        ])
      }
      c.rel('cam/el', [
        [0, 0, RAIL],
        [1, Math.min(16, 80 - c.get('cam/el'))],
      ])
      c.rel('cam/az', [
        [0, 0, RAIL],
        [1, 22],
      ])
    },
  },
  {
    id: 'cut3',
    name: 'Three shots',
    note: 'Macro on the screen, a low side angle, then your framing',
    for: 'cam',
    dur: 9,
    needs: d => d.devices.length > 0 && d.duration >= 4,
    run: c =>
      cuts(c, [
        {
          name: 'Macro',
          len: 0.3,
          from: { on: c.d.devices[0].id, tu: 0.26, tv: 0.3, az: 40, el: 14, dist: 0.42, focal: 100, fstop: 2.8 },
          to: { on: c.d.devices[0].id, tu: 0.46, tv: 0.38, az: 31, el: 10, dist: 0.4, focal: 100, fstop: 2.8 },
        },
        {
          name: 'Side',
          len: 0.28,
          from: { on: c.d.devices[0].id, tu: 0.5, tv: 0.5, az: -58, el: 5, dist: 1.5, focal: 70, fstop: 2.8 },
          to: { on: c.d.devices[0].id, tu: 0.5, tv: 0.5, az: -46, el: 4, dist: 1.42, focal: 70, fstop: 2.8 },
        },
        { name: 'Hero', len: 0.42, from: { dist: 1.14, az: -6 }, to: {} },
      ]),
  },
  // Devices. Axes finish at different moments, the way a real object keeps swinging after it has arrived.
  {
    id: 'turn',
    any: true,
    name: 'Full turn',
    note: 'One clean 360',
    for: 'dev',
    dur: 5,
    run: c => {
      c.rel(`dev:${c.id}/ry`, [
        [0, -360, 'cine'],
        [1, 0],
      ])
    },
  },
  {
    id: 'loopturn',
    any: true,
    name: 'Endless turn',
    note: 'Constant speed, loops',
    for: 'dev',
    dur: 8,
    run: c =>
      c.rel(`dev:${c.id}/ry`, [
        [0, 0, 'linear'],
        [1, 360],
      ]),
  },
  {
    id: 'flip',
    any: true,
    name: 'Back to front',
    note: 'Shows the cameras, then the screen',
    for: 'dev',
    dur: 2.6,
    run: c => {
      c.rel(`dev:${c.id}/ry`, [
        [0, -180, 'cine'],
        [1, 0],
      ])
      c.rel(`dev:${c.id}/y`, [
        [0, 0, SWAY],
        [0.45, 1.4, SWAY],
        [1, 0],
      ])
      c.rel(`dev:${c.id}/rz`, [
        [0, 0, SWAY],
        [0.4, -5, SWAY],
        [1, 0],
      ])
    },
  },
  {
    id: 'land',
    any: true,
    name: 'Land',
    note: 'Drops in, tilts and settles',
    for: 'dev',
    dur: 2,
    run: c => {
      c.rel(`dev:${c.id}/y`, [
        [0, 28, SOFT],
        [0.72, 0],
      ])
      c.rel(`dev:${c.id}/rx`, [
        [0, 38, SOFT],
        [0.88, 0],
      ])
      c.rel(`dev:${c.id}/ry`, [
        [0, -84, SOFT],
        [1, 0],
      ])
    },
  },
  {
    id: 'float',
    any: true,
    name: 'Float',
    note: 'Weightless, loops',
    for: 'dev',
    dur: 6,
    run: c => {
      const v = dev(c.d, c.id)
      if (v) v.ground = false
      c.rel(`dev:${c.id}/y`, [
        [0, 0.3, SWAY],
        [0.5, 1.5, SWAY],
        [1, 0.3],
      ])
      c.rel(`dev:${c.id}/rz`, [
        [0, -1.4, SWAY],
        [0.5, 1.4, SWAY],
        [1, -1.4],
      ])
      c.rel(`dev:${c.id}/ry`, [
        [0, 0, SWAY],
        [0.25, 5, SWAY],
        [0.75, -5, SWAY],
        [1, 0],
      ])
    },
  },
  {
    id: 'slide',
    any: true,
    name: 'Slide in',
    note: 'Enters from the side, turns to face you',
    for: 'dev',
    dur: 2,
    run: c => {
      c.rel(`dev:${c.id}/x`, [
        [0, 46, SOFT],
        [0.8, 0],
      ])
      c.rel(`dev:${c.id}/ry`, [
        [0, -70, SOFT],
        [1, 0],
      ])
      c.rel(`dev:${c.id}/rz`, [
        [0, -8, SOFT],
        [0.9, 0],
      ])
    },
  },
  {
    id: 'pop',
    name: 'Pop in',
    note: 'Springs up to size',
    for: 'dev',
    dur: 0.9,
    any: true,
    run: c => {
      {
        const v = c.get(`dev:${c.id}/scale`) || 1
        c.abs(`dev:${c.id}/scale`, [
          [0, v * 0.02, 'spring'],
          [1, v],
        ])
      }
      c.rel(`dev:${c.id}/rz`, [
        [0, -10, 'spring'],
        [1, 0],
      ])
    },
  },
  {
    id: 'spinin',
    name: 'Spin in',
    note: 'Two turns as it grows',
    for: 'dev',
    dur: 2.4,
    any: true,
    run: c => {
      {
        const v = c.get(`dev:${c.id}/scale`) || 1
        c.abs(`dev:${c.id}/scale`, [
          [0, v * 0.05, SOFT],
          [0.7, v],
        ])
      }
      c.rel(`dev:${c.id}/ry`, [
        [0, -720, SOFT],
        [1, 0],
      ])
    },
  },
  {
    id: 'bounce',
    name: 'Bounce',
    note: 'Drops and bounces twice',
    for: 'dev',
    dur: 1.8,
    any: true,
    run: c => {
      c.rel(`dev:${c.id}/y`, [
        [0, 24, 'in'],
        [0.36, 0, 'out'],
        [0.54, 6, 'in'],
        [0.72, 0, 'out'],
        [0.83, 1.6, 'in'],
        [0.94, 0],
      ])
      c.rel(`dev:${c.id}/rz`, [
        [0, 12, SWAY],
        [0.36, -4, SWAY],
        [0.72, 2, SWAY],
        [1, 0],
      ])
    },
  },
  {
    id: 'swing',
    name: 'Swing',
    note: 'Hangs and settles like a sign',
    for: 'dev',
    dur: 2.6,
    any: true,
    run: c => {
      c.rel(`dev:${c.id}/rz`, [
        [0, 26, SWAY],
        [0.28, -14, SWAY],
        [0.52, 7, SWAY],
        [0.76, -3, SWAY],
        [1, 0],
      ])
    },
  },
  {
    id: 'rock',
    name: 'Rock',
    note: 'Turns left and right, loops',
    for: 'dev',
    dur: 5,
    any: true,
    run: c => {
      c.rel(`dev:${c.id}/ry`, [
        [0, -22, SWAY],
        [0.5, 22, SWAY],
        [1, -22],
      ])
    },
  },
  {
    id: 'barrel',
    name: 'Barrel roll',
    note: 'Rolls once on its own axis',
    for: 'dev',
    dur: 1.8,
    any: true,
    run: c => {
      c.rel(`dev:${c.id}/rz`, [
        [0, -360, 'cine'],
        [1, 0],
      ])
      c.rel(`dev:${c.id}/z`, [
        [0, 0, SWAY],
        [0.5, 8, SWAY],
        [1, 0],
      ])
    },
  },
  {
    id: 'risein',
    name: 'Rise',
    note: 'Comes up from below, leaning back',
    for: 'dev',
    dur: 1.8,
    any: true,
    run: c => {
      c.rel(`dev:${c.id}/y`, [
        [0, -30, SOFT],
        [0.86, 0],
      ])
      c.rel(`dev:${c.id}/rx`, [
        [0, -44, SOFT],
        [1, 0],
      ])
    },
  },
  {
    id: 'lean',
    name: 'Lean in',
    note: 'Tips towards the lens and holds',
    for: 'dev',
    dur: 1.6,
    any: true,
    run: c => {
      c.rel(`dev:${c.id}/rx`, [
        [0, 0, 'cine'],
        [1, 14],
      ])
      c.rel(`dev:${c.id}/z`, [
        [0, 0, 'cine'],
        [1, 7],
      ])
    },
  },
  {
    id: 'fallaway',
    name: 'Fall away',
    note: 'Leaves downwards',
    for: 'dev',
    dur: 1.2,
    any: true,
    run: c => {
      c.rel(`dev:${c.id}/y`, [
        [0, 0, 'in'],
        [1, -44],
      ])
      c.rel(`dev:${c.id}/rx`, [
        [0, 0, 'in'],
        [1, 50],
      ])
    },
  },
  {
    id: 'exit',
    name: 'Slide out',
    note: 'Leaves to the side',
    for: 'dev',
    dur: 1.2,
    any: true,
    run: c => {
      c.rel(`dev:${c.id}/x`, [
        [0, 0, 'in'],
        [1, 60],
      ])
      c.rel(`dev:${c.id}/ry`, [
        [0, 0, 'in'],
        [1, 60],
      ])
    },
  },
  {
    id: 'shrink',
    name: 'Shrink out',
    note: 'Turns and disappears',
    for: 'dev',
    dur: 0.9,
    any: true,
    run: c => {
      {
        const v = c.get(`dev:${c.id}/scale`) || 1
        c.abs(`dev:${c.id}/scale`, [
          [0, v, 'in'],
          [1, v * 0.01],
        ])
      }
      c.rel(`dev:${c.id}/ry`, [
        [0, 0, 'in'],
        [1, 120],
      ])
    },
  },
  {
    id: 'cascade',
    name: 'One by one',
    note: 'Every device, a beat apart',
    for: 'dev',
    dur: 2.6,
    needs: d => d.devices.length > 1,
    run: c => {
      const all = [...c.d.devices].sort((a, b) => a.x - b.x),
        n = all.length,
        gap = Math.min(0.14, 0.5 / n),
        span = 1 - gap * (n - 1)
      all.forEach((v, i) => {
        const a = i * gap,
          k = (p: string, by: number, end = 1) =>
            c.rel(`dev:${v.id}/${p}`, [
              [a, by, SOFT],
              [a + span * end, 0],
            ])
        k('y', -26, 0.8)
        k('ry', -60)
        k('rx', -14, 0.9)
      })
    },
  },
  {
    id: 'stand',
    name: 'Stand up',
    note: 'Rises from lying flat',
    for: 'dev',
    dur: 2.4,
    run: c => {
      dev(c.d, c.id)!.ground = true
      c.abs(`dev:${c.id}/rx`, [
        [0, -90, 'cine'],
        [1, c.get(`dev:${c.id}/rx`)],
      ])
      c.rel(`dev:${c.id}/ry`, [
        [0, 24, 'cine'],
        [1, 0],
      ])
    },
    needs: (d, id) => !!dev(d, id) && !standing(dev(d, id)!),
  },
  {
    id: 'open',
    name: 'Open',
    note: 'Unfolds the hinge or lid',
    for: 'dev',
    dur: 2.6,
    run: c => {
      const to = c.get(`dev:${c.id}/params/open`)
      c.abs(`dev:${c.id}/params/open`, [
        [0, 1, 'cine'],
        [1, to || (dev(c.d, c.id)!.def === 'iphone-duo' ? 180 : 108)],
      ])
    },
    needs: (d, id) => ['iphone-duo', 'macbook-pro-14'].includes(dev(d, id)?.def ?? ''),
  },
  {
    id: 'explode',
    name: 'Lift layers',
    note: 'Peels interface layers off the glass',
    for: 'dev',
    dur: 2,
    run: c =>
      c.abs(`dev:${c.id}/explode`, [
        [0, 0, SOFT],
        [1, Math.max(1, c.get(`dev:${c.id}/explode`))],
      ]),
    needs: (d, id) => Object.values(dev(d, id)?.screens ?? {}).some(s => s.layers.length > 0),
  },
  {
    id: 'scroll',
    name: 'Scroll page',
    note: 'Flicks down a tall page the way a thumb does',
    for: 'dev',
    dur: 5,
    run: c =>
      c.abs(`dev:${c.id}/screens/${screenOf(c.d, c.id)}/scroll`, [
        [0, 0, 'settle'],
        [0.3, 0.34, 'settle'],
        [0.62, 0.7, 'settle'],
        [1, 1],
      ]),
  },
  {
    id: 'wake',
    name: 'Wake up',
    note: 'Display fades up',
    for: 'dev',
    dur: 1.2,
    run: c => {
      const k = screenOf(c.d, c.id)!
      c.abs(`dev:${c.id}/screens/${k}/brightness`, [
        [0, 0, 'smooth'],
        [1, dev(c.d, c.id)!.screens[k]?.brightness || 1],
      ])
    },
  },
  {
    id: 'press',
    name: 'Press wave',
    note: 'A touch sends light across the display',
    for: 'dev',
    dur: 2.4,
    run: c => ripple(c),
  },
  {
    id: 'notify',
    name: 'Notification',
    note: 'A message lands and the light answers',
    for: 'dev',
    dur: 2.2,
    run: c => {
      ripple(c, NOTICE, 0.9)
      swell(c)
    },
  },
  {
    id: 'unlock',
    name: 'Unlock',
    note: 'The display wakes as a wave climbs it',
    for: 'dev',
    dur: 2,
    run: c => {
      const k = screenOf(c.d, c.id)!
      c.abs(`dev:${c.id}/screens/${k}/brightness`, [
        [0, 0.02, 'smooth'],
        [0.45, dev(c.d, c.id)!.screens[k]?.brightness || 1],
      ])
      ripple(c, { touchX: 0.5, touchY: 0.97, touchW: 0.34, touchH: 0.005 }, 1)
    },
  },
  {
    id: 'swipe',
    name: 'Swipe up',
    note: 'The page glides and the glass follows',
    for: 'dev',
    dur: 2,
    run: c => {
      const p = `dev:${c.id}/screens/${screenOf(c.d, c.id)}/`,
        from = c.get(p + 'scroll')
      ripple(c, { touchX: 0.5, touchY: 0.78, touchW: 0, touchH: 0 }, 0.7)
      c.abs(p + 'touchY', [
        [0, 0.78, SOFT],
        [0.6, 0.3],
      ])
      c.abs(p + 'scroll', [
        [0.04, from, SOFT],
        [0.9, Math.min(1, from + 0.35)],
      ])
    },
  },
  {
    id: 'form',
    name: 'Form from light',
    note: 'Flowing colour gathers into the picture',
    for: 'dev',
    dur: 2.6,
    run: c => {
      const p = `dev:${c.id}/screens/${screenOf(c.d, c.id)}/`
      c.abs(p + 'melt', [
        [0, 1, 'smooth'],
        [0.18, 1, SWAY],
        [1, 0],
      ])
    },
  },
  {
    id: 'reveal',
    name: 'Blueprint reveal',
    note: 'A drawing fills in and becomes real',
    for: 'dev',
    dur: 3.2,
    run: c =>
      c.abs('grade/wire', [
        [0, 1, 'smooth'],
        [0.14, 1, SWAY],
        [1, 0],
      ]),
  },
  {
    id: 'sweep',
    name: 'Light sweep',
    note: 'Highlights roll across the body',
    for: 'light',
    dur: 5,
    run: c =>
      c.rel('rig/rotate', [
        [0, -80, RAIL],
        [1, 0],
      ]),
  },
  {
    id: 'lightsup',
    name: 'Lights up',
    note: 'From black to full',
    for: 'light',
    dur: 2.5,
    run: c => {
      c.abs('rig/intensity', [
        [0, 0.02, 'smooth'],
        [1, c.get('rig/intensity')],
      ])
      c.rel('rig/rotate', [
        [0, -25, RAIL],
        [1, 0],
      ])
    },
  },
  {
    id: 'dusk',
    name: 'Fall to dusk',
    note: 'Light drops away',
    for: 'light',
    dur: 4,
    run: c => {
      const v = c.get('rig/intensity')
      c.abs('rig/intensity', [
        [0, v, 'smooth'],
        [1, v * 0.18],
      ])
    },
  },
]
/** Hard cuts between framings. `dist` is a multiple: of the display's width when `on` is set, of the current distance otherwise. */
type Framing = Partial<Record<'on' | 'tu' | 'tv' | 'az' | 'el' | 'dist' | 'focal' | 'fstop', number | string>>
function cuts(c: Ctx, shots: { name: string; len: number; from: Framing; to: Framing }[]) {
  const base = Object.fromEntries(
      ['tu', 'tv', 'az', 'el', 'dist', 'focal', 'fstop', 'sx', 'sy', 'roll'].map(k => [k, c.get('cam/' + k)])
    ),
    rows: Record<string, [number, number | string, Ease?][]> = {}
  let a = 0
  c.d.cam.dof = true
  const full = (f: Framing) => {
    const on = String(f.on ?? ''),
      o: Record<string, number | string> = { ...base, ...(on ? { sx: 0, sy: 0, roll: 0 } : {}), ...f, on }
    if (on) {
      const v = dev(c.d, on)!,
        s = sizeOf(v)
      o.dist = +((Number(f.dist) * s[0] * Number(o.focal)) / 36 / Math.min(1, c.d.w / c.d.h)).toFixed(2)
    } else {
      o.az = base.az + Number(f.az ?? 0)
      o.dist = base.dist * Number(f.dist ?? 1)
    }
    return o
  }
  const list: NonNullable<Doc['shots']> = []
  shots.forEach((s, i) => {
    const b = a + s.len,
      p = full(s.from),
      q = full(s.to),
      last = i === shots.length - 1,
      eps = 1e-3 / c.dur
    for (const k in p) (rows[k] ??= []).push([a, p[k], RAIL], [last ? b : b - eps, q[k], last ? undefined : 'hold'])
    list.push({
      id: 'shot' + Math.random().toString(36).slice(2, 7),
      name: s.name,
      start: +(c.t + a * c.dur).toFixed(3),
      end: +(c.t + b * c.dur).toFixed(3),
    })
    a = b
  })
  for (const k in rows) c.abs('cam/' + k, rows[k])
  c.d.shots = [...(c.d.shots ?? []).filter(s => s.end <= c.t || s.start >= c.t + c.dur), ...list].sort(
    (x, y) => x.start - y.start
  )
}
/** Insert keys, replacing whatever the preset overlaps on the same property. */
export function writeKeys(d: Doc, path: string, ks: Key[]) {
  const a = ks[0].t - 1e-3,
    b = ks[ks.length - 1].t + 1e-3
  d.tracks[path] = [...(d.tracks[path] ?? []).filter(k => k.t < a || k.t > b), ...ks].sort((x, y) => x.t - y.t)
}
export function runMove(
  d: Doc,
  m: Move,
  id: string,
  t = 0,
  dur = m.dur,
  now: Doc = d,
  map: (p: string) => string = p => p
) {
  const get = (p: string) => Number(getProp(now, map(p))) || 0,
    abs: Ctx['abs'] = (p, k) =>
      writeKeys(
        d,
        map(p),
        k.map(([u, v, e]) => ({
          t: +(t + u * dur).toFixed(4),
          v: typeof v === 'number' ? +v.toFixed(4) : v,
          ...(e ? { e } : {}),
        }))
      )
  m.run({
    d,
    id,
    t,
    dur,
    get,
    abs,
    rel: (p, k) => {
      const b = get(p)
      abs(
        p,
        k.map(([u, v, e]) => [u, b + v, e])
      )
    },
  })
}
export const moveById = (id: string) => MOVES.find(m => m.id === id)!
