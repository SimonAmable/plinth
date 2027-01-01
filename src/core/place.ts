import { newLight, type Doc } from './doc'
import { suns } from './hdr'
import { paperDef } from './papers'
import { envDef } from '../engine/environments'
import { applyRig } from '../engine/rigs'
/** Stands the scene in a place: its reflections, its light and one lamp for its sun, so shadows fall the way they would there. The file has to be loaded first. */
export function putPlace(d: Doc, media: string, o: { show?: boolean; turn?: number; level?: number } = {}) {
  const e = envDef(media),
    s = e?.sun ?? suns.get(media) ?? { az: 40, el: 40, color: '#ffffff', hard: 0.5 },
    soft = 1 - s.hard
  d.rig.envMedia = media
  d.rig.envVisible = false
  d.rig.envLevel = o.level ?? 1
  d.rig.envTurn = o.turn ?? e?.turn ?? 0
  for (const k of Object.keys(d.tracks)) if (/^(light:|rig\/env)/.test(k)) delete d.tracks[k]
  const w = 1 + soft * 5
  d.rig.lights = [
    newLight({
      name: 'Sun of the place',
      env: true,
      az: s.az,
      el: Math.max(22, s.el),
      dist: 8,
      w,
      h: w,
      disc: true,
      power: (70 + 330 * s.hard) / (w * w),
      color: s.color,
      edge: 0.5,
    }),
  ]
  if (o.show !== undefined) showPlace(d, o.show)
}
/** Shows the place behind the device, out of focus as a lens would see it, or takes it away again. */
export function showPlace(d: Doc, on: boolean) {
  d.rig.envVisible = false
  if (on) {
    if (d.bg.kind !== 'env') Object.assign(d.bg, { kind: 'env', blur: 3.2, zoom: 0.5, sat: 1, dim: 1, ox: 0 })
    d.bg.oy = envDef(d.rig.envMedia)?.lift ?? 0
    d.set.kind = 'none'
  } else if (d.bg.kind === 'env') Object.assign(d.bg, { kind: 'color', blur: 0, zoom: 1, sat: 1, dim: 1, oy: 0 })
}
export function leavePlace(d: Doc) {
  const { intensity, rotate, lights, preset } = d.rig,
    own = lights.filter(l => !l.env)
  showPlace(d, false)
  delete d.rig.envMedia
  if (!own.length) {
    applyRig(d, preset)
    d.rig.intensity = intensity
    d.rig.rotate = rotate
  } else d.rig.lights = own
}
/** Hangs a ready-made wallpaper behind the scene, with its own colours and settings. */
export function putPaper(d: Doc, id: string, o: Partial<Doc['bg']> = {}) {
  const p = paperDef(id)
  if (!p) return
  d.set.kind = 'none'
  for (const k of Object.keys(d.tracks)) if (/^bg\/(c\d|detail|grain|zoom|angle|ox|oy)$/.test(k)) delete d.tracks[k]
  Object.assign(d.bg, {
    kind: 'paper',
    paper: p.id,
    style: p.style,
    c0: p.c[0],
    c1: p.c[1],
    c2: p.c[2],
    c3: p.c[3],
    detail: p.detail ?? 0.5,
    zoom: p.zoom ?? 1,
    angle: p.angle ?? 0,
    grain: p.grain ?? 0.06,
    speed: d.bg.kind === 'paper' ? (d.bg.speed ?? 0) : 0,
    ox: 0,
    oy: 0,
    blur: 0,
    sat: 1,
    dim: 1,
    ...o,
  })
}
