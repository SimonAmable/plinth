import { create } from 'zustand'
import {
  evalDoc,
  getProp,
  newDevice,
  newDoc,
  newLight,
  newOverlay,
  newScreen,
  resolvePath,
  uid,
  type DeviceItem,
  type Doc,
  type Key,
  type Overlay,
} from './doc'
import { addFile, library, loadMedia, store as db } from './media'
import { apply, project, restY, sizeOf, standing, models } from './compose'
import { stage } from './stage'
import { TEMPLATES } from './templates'
import { mul, RX, RY, RZ, S, T } from '../engine/geom/cad'
import { importModel } from '../engine/gltf'
import { envIds, restoreEnv } from './hdr'
import { paperDef } from './papers'
import { ENV } from '../engine/environments'
export type Mode = 'auto' | 'realtime' | 'studio'
export interface Toast {
  id: string
  text: string
  bad?: boolean
}
export interface KeyRef {
  path: string
  t: number
}
interface State {
  doc: Doc
  sel: string
  keys: KeyRef[]
  time: number
  playing: boolean
  loop: boolean
  animate: boolean
  mode: Mode
  tool: 'turn' | 'move'
  /** open panel: a library tab, '@' for the settings of what is selected, '' for none */ lib: string
  /** stills: no timeline, export makes a picture */ photo: boolean
  /** motion block being edited */ block: string
  /** further objects picked with Shift */ also: string[]
  gizmo: boolean
  past: Doc[]
  future: Doc[]
  saved: 'saved' | 'saving' | 'unsaved'
  toasts: Toast[]
  media: number
  dialog: '' | 'export' | 'keys' | 'projects' | 'command' | 'agent'
  stage: { spp: number; target: number; engine: 'realtime' | 'studio'; note: string; ms: number }
  guides: boolean
  present: boolean
  live: boolean
  theme: 'system' | 'light' | 'dark'
  /** timeline shown */ dock: boolean
  /** code being edited in the content panel */ code: string
  exporting: boolean
  beats: number[]
  fontPick: { names: string[]; f: (n: string) => void } | null
}
const narrow = typeof window !== 'undefined' && window.innerWidth < 768
export const useApp = create<State>(() => ({
  doc: newDoc(),
  sel: 'cam',
  keys: [],
  time: 0,
  playing: false,
  loop: true,
  animate: false,
  mode: 'auto',
  tool: 'turn',
  lib: narrow ? '' : 'Templates',
  photo: false,
  block: '',
  also: [],
  gizmo: !narrow,
  past: [],
  future: [],
  saved: 'saved',
  toasts: [],
  media: 0,
  dialog: '',
  stage: { spp: 0, target: 0, engine: 'realtime', note: '', ms: 0 },
  guides: false,
  present: false,
  live: false,
  theme: ((typeof localStorage !== 'undefined' && localStorage.getItem('plinth-theme')) || 'dark') as State['theme'],
  dock: !narrow,
  code: '',
  exporting: false,
  beats: [],
  fontPick: null,
}))
export const app = useApp.getState,
  set = useApp.setState
export const toast = (text: string, bad = false) => {
  const id = uid()
  set(s => ({ toasts: [...s.toasts.slice(-2), { id, text, bad }] }))
  setTimeout(() => set(s => ({ toasts: s.toasts.filter(t => t.id !== id) })), bad ? 8000 : 3500)
}
let tag = '',
  tagT = 0,
  saveT: any
function commit(doc: Doc, label: string) {
  const s = app(),
    now = Date.now(),
    join = label && label === tag && now - tagT < 900
  tag = label
  tagT = now
  set({ doc, past: join ? s.past : [...s.past.slice(-120), s.doc], future: [], saved: 'unsaved' })
  clearTimeout(saveT)
  saveT = setTimeout(save, 700)
}
/** Change the document. Edits that share a label within a second become one undo step. */
export function edit(f: (d: Doc) => void, label = '') {
  const d = structuredClone(app().doc)
  f(d)
  commit(d, label)
}
export const endGesture = () => {
  tag = ''
}
export function undo() {
  const s = app(),
    p = s.past[s.past.length - 1]
  if (!p) return
  tag = ''
  set({ doc: p, past: s.past.slice(0, -1), future: [s.doc, ...s.future], saved: 'unsaved', keys: [] })
  fixSel()
  clearTimeout(saveT)
  saveT = setTimeout(save, 700)
}
export function redo() {
  const s = app(),
    n = s.future[0]
  if (!n) return
  tag = ''
  set({ doc: n, past: [...s.past, s.doc], future: s.future.slice(1), saved: 'unsaved', keys: [] })
  fixSel()
  clearTimeout(saveT)
  saveT = setTimeout(save, 700)
}
const fixSel = () => {
  const { sel, doc } = app(),
    [k, id] = sel.split(':')
  if (
    id &&
    !(k === 'dev' ? doc.devices : k === 'ov' ? doc.overlays : k === 'group' ? (doc.groups ?? []) : doc.rig.lights).some(
      (q: any) => q.id === id
    )
  )
    set({ sel: 'cam' })
}
let saves = 0
/** The project is written at once with its previous thumbnail; the new one follows when that project has actually been drawn. */
export async function save() {
  const d = app().doc,
    n = ++saves
  set({ saved: 'saving' })
  try {
    const old = await db.get('docs', d.id),
      row = { id: d.id, doc: d, t: Date.now(), thumb: old?.thumb }
    await db.put('docs', row)
    await db.put('kv', { id: 'last', v: d.id })
    if (app().doc === d) set({ saved: 'saved' })
    const thumb = await thumbnail?.(d.id)
    if (thumb && n === saves) await db.put('docs', { ...row, thumb })
  } catch {
    set({ saved: 'unsaved' })
  }
}
export let thumbnail: ((id: string) => Promise<Blob | undefined>) | undefined
export const setThumbnailer = (f: typeof thumbnail) => {
  thumbnail = f
}
// ── animated properties ─────────────────────────────────────────────────
const at = (k: Key[], t: number) => k.findIndex(q => Math.abs(q.t - t) < 0.008)
export const snapTime = (t: number) => {
  const f = app().doc.fps
  return Math.round(t * f) / f
}
export function putKey(d: Doc, path: string, t: number, v: number | string) {
  const k = (d.tracks[path] ??= []),
    i = at(k, t)
  if (i >= 0) k[i].v = v
  else {
    k.push({ t: +t.toFixed(4), v })
    k.sort((a, b) => a.t - b.t)
  }
}
/** Set a property where you are: writes a keyframe if it is animated (or Animate is on), otherwise the plain value. */
export function setProp(path: string, v: number | string, label = path) {
  edit(d => applyProp(d, path, v), label)
}
export function applyProp(d: Doc, path: string, v: number | string) {
  const s = app(),
    t = snapTime(s.time),
    k = d.tracks[path]
  if (k?.length) putKey(d, path, t, v)
  else if (s.animate) {
    if (t > 0.01) putKey(d, path, 0, getProp(d, path))
    putKey(d, path, t, v)
  }
  const r = resolvePath(d, path)
  if (r && !k?.length) r[0][r[1]] = v
}
export const setProps = (ps: Record<string, number | string>, label: string) =>
  edit(d => {
    for (const p in ps) applyProp(d, p, ps[p])
  }, label)
export const valueNow = (path: string) => getProp(evalDoc(app().doc, app().time, true), path)
export function toggleKey(path: string) {
  const s = app(),
    t = snapTime(s.time),
    v = valueNow(path)
  edit(d => {
    const k = d.tracks[path] ?? [],
      i = at(k, t)
    if (i >= 0) {
      k.splice(i, 1)
      if (!k.length) {
        delete d.tracks[path]
        const r = resolvePath(d, path)
        if (r) r[0][r[1]] = v
      }
    } else putKey(d, path, t, v)
  })
}
export const select = (sel: string) => set(s => ({ sel, keys: [], block: '', also: [], lib: s.lib && '@' }))
export const seek = (t: number) => set(s => ({ time: Math.min(s.doc.duration, Math.max(0, t)) }))
// ── documents ───────────────────────────────────────────────────────────
let blank: Doc | null = null // opened from a template and not changed since: replaced, not kept, when the next one opens
export async function openDoc(d: Doc, fresh = false) {
  if (blank && blank !== d && app().doc === blank) await db.del('docs', blank.id)
  blank = fresh ? d : null
  const places = envIds(d)
  await Promise.all([...places].map(restoreEnv))
  await loadMedia([...mediaIds(d)].filter(i => !places.has(i)))
  await loadModels(d)
  tag = ''
  set(s => ({
    doc: d,
    past: [],
    future: [],
    sel: d.devices[0] ? 'dev:' + d.devices[0].id : 'cam',
    keys: [],
    time: 0,
    playing: false,
    animate: false,
    saved: fresh ? 'unsaved' : 'saved',
    dialog: '',
    media: s.media + 1,
  }))
  if (fresh) {
    await save()
    setTimeout(() => {
      if (app().doc.id === d.id) void save()
    }, 1500)
  }
}
export const mediaIds = (d: Doc) =>
  new Set(
    [
      ...d.devices.flatMap(v => [
        v.model ?? '',
        ...Object.values(v.screens).flatMap(s => [
          s.wall ?? '',
          ...s.clips.map(c => c.media),
          ...s.layers.map(l => l.media),
        ]),
      ]),
      ...d.overlays.map(o => o.media ?? ''),
      d.bg.media ?? '',
      ...envIds(d),
      ...d.audio.map(a => a.media),
    ].filter(i => i && !i.startsWith(ENV) && !paperDef(i))
  )
export async function loadModels(d: Doc) {
  for (const v of d.devices)
    if (v.model && !models.has(v.model)) {
      const m = library.get(v.model)
      if (m)
        try {
          models.set(v.model, await importModel(await m.blob.arrayBuffer()))
        } catch (e) {
          toast(`${m.meta.name} could not be read as a 3D model.`, true)
          console.warn(e)
        }
    }
}
/** Keep the artwork already placed in `old`: swap it into the new scene in order. */
export function wearArt(d: Doc, old: Doc) {
  const art = old.devices.flatMap(v => Object.values(v.screens).filter(s => s.clips.length))
  let i = 0
  if (art.length)
    for (const v of d.devices)
      for (const k in v.screens)
        v.screens[k] = { ...v.screens[k], ...structuredClone(art[i++ % art.length]), chrome: v.screens[k].chrome }
}
export async function applyTemplate(id: string) {
  const t = TEMPLATES.find(q => q.id === id)!,
    d = t.make()
  wearArt(d, app().doc)
  await openDoc(d, true)
  seek(Math.min(t.at ?? 0, d.duration))
}
export function placeDevice(def: string) {
  let id = ''
  edit(d => {
    const v = newDevice(def, { screens: { main: newScreen() } })
    id = v.id
    v.y = restY(v)
    const right = d.devices.reduce((m, q) => Math.max(m, q.x), -1e9)
    if (d.devices.length) v.x = right + 11
    d.devices.push(v)
  })
  select('dev:' + id)
}
/** Swap the model but keep pose, content and animation. */
export function swapDevice(id: string, def: string) {
  edit(d => {
    const v = d.devices.find(q => q.id === id)!
    const was = restY(v),
      rest = Math.abs(v.y - was) < 0.05
    v.def = def
    v.model = undefined
    v.params = {}
    v.color = 0
    v.custom = null
    if (rest && !v.ground) v.y = restY(v)
    if (!v.screens.main) v.screens.main = newScreen()
    for (const p in d.tracks) if (p.startsWith(`dev:${id}/params/`)) delete d.tracks[p]
  })
}
export function duplicate(sel: string) {
  const [k, id] = sel.split(':')
  let n = ''
  if (k === 'group') return
  edit(d => {
    const a: any[] = k === 'dev' ? d.devices : k === 'ov' ? d.overlays : d.rig.lights,
      o = a.find(q => q.id === id)
    if (!o) return
    const c = structuredClone(o)
    c.id = n = uid()
    if (k === 'dev') c.x += 10
    if (k === 'ov') c.y = Math.min(0.95, c.y + 0.08)
    if (k === 'light') c.az += 40
    a.push(c)
    for (const p in { ...d.tracks })
      if (p.startsWith(sel + '/')) d.tracks[p.replace(sel, `${k}:${n}`)] = structuredClone(d.tracks[p])
  })
  if (n) select(`${k}:${n}`)
}
export function remove(sel: string) {
  const [k, id] = sel.split(':')
  if (!id) return
  edit(d => {
    if (k === 'dev') d.devices = d.devices.filter(q => q.id !== id)
    if (k === 'ov') d.overlays = d.overlays.filter(q => q.id !== id)
    if (k === 'light') d.rig.lights = d.rig.lights.filter(q => q.id !== id)
    if (k === 'group') {
      d.groups = d.groups?.filter(q => q.id !== id)
      d.devices = d.devices.filter(q => q.group !== id)
      d.overlays = d.overlays.filter(q => q.group !== id)
    }
    if (k === 'audio') d.audio = d.audio.filter(q => q.id !== id)
    for (const p in d.tracks) if (p.startsWith(sel + '/')) delete d.tracks[p]
    if (d.cam.focusOn === id) d.cam.focusOn = 'auto'
  })
  select('cam')
}
/** Where the picture has room: the widest gap beside the devices, or the strip above them. */
function room(): { x: number; y: number; w: number } | null {
  const f = stage?.frame,
    d = app().doc
  if (!f || !d.devices.length) return null
  let x0 = 1,
    y0 = 1,
    x1 = 0
  for (const v of d.devices) {
    const M = f.world.get(v.id)
    if (!M || v.hidden) continue
    const s = sizeOf({ ...v, landscape: false }),
      st = standing(v)
    for (let i = 0; i < 8; i++) {
      const p = project(
        f.cam,
        d.w / d.h,
        apply(M, [
          (i & 1 ? 0.5 : -0.5) * s[0],
          (i & 2 ? 0.5 : -0.5) * s[1] + (st ? s[1] / 2 : 0),
          (i & 4 ? 0.5 : -0.5) * s[2],
        ])
      )
      x0 = Math.min(x0, p[0])
      x1 = Math.max(x1, p[0])
      y0 = Math.min(y0, p[1])
    }
  }
  const m = 0.045,
    L = x0 - m * 2,
    R = 1 - x1 - m * 2
  if (Math.max(L, R) > 0.22) return L >= R ? { x: m + L / 2, y: 0.46, w: L } : { x: x1 + m + R / 2, y: 0.46, w: R }
  return { x: 0.5, y: Math.max(0.09, Math.min(0.2, y0 / 2)), w: 0.86 }
}
/** Dark or light ink, whichever reads on what is already there. */
function ink(x: number, y: number) {
  const s = stage
  if (!s?.frame) return '#17201f'
  const c = new OffscreenCanvas(1, 1),
    g = c.getContext('2d')!,
    k = Math.min(s.rtc.width, s.rtc.height) * 0.12
  g.fillStyle = '#fff'
  g.fillRect(0, 0, 1, 1)
  g.drawImage(s.rtc, Math.max(0, x * s.rtc.width - k / 2), Math.max(0, y * s.rtc.height - k / 2), k, k, 0, 0, 1, 1)
  const [r, gg, b] = g.getImageData(0, 0, 1, 1).data
  return r * 0.3 + gg * 0.59 + b * 0.11 > 125 ? '#17201f' : '#ffffff'
}
export function addOverlay(kind: Overlay['kind'], o: Partial<Overlay> = {}) {
  let id = '',
    see = 0
  const at = room()
  edit(d => {
    const n = newOverlay(kind, {
      size:
        kind === 'callout' ? Math.round(d.h * 0.03) : kind === 'text3d' ? 3 : Math.round(Math.min(d.w, d.h) * 0.085),
      color: '#17201f',
      ...o,
    })
    id = n.id
    if (kind === 'callout') {
      const v = d.devices.find(q => 'dev:' + q.id === app().sel) ?? d.devices[0]
      if (v) n.anchor = { dev: v.id, x: 0.5, y: 0.35 }
      n.x = 0.76
      n.y = 0.3
    }
    if (kind === 'text3d' && !o.attach) {
      const c = evalDoc(d, app().time, true).cam,
        a = (c.az * Math.PI) / 180,
        wide = d.w / d.h > 1.2,
        off = wide && at ? Math.max(5, (Math.abs(at.x - 0.5) * 2 * c.dist * 18) / c.focal) * Math.sign(at.x - 0.5) : 0
      n.x = +(c.tx + Math.cos(a) * off).toFixed(2)
      n.z = +(c.tz - Math.sin(a) * off).toFixed(2)
      n.ry = +c.az.toFixed(1)
      n.y = wide ? 5 : +(Math.max(...d.devices.map(v => v.y + sizeOf(v)[1] / 2), 5) + 2).toFixed(1)
      n.color = o.color ?? '#d8653f'
      if (o.shape) n.y = +((n.size * (n.h ?? 1)) / 2).toFixed(2)
    }
    if (kind === 'text' && at) {
      const long = Math.max(...n.text.split('\n').map(l => l.length))
      n.x = +at.x.toFixed(3)
      n.y = +at.y.toFixed(3)
      n.width = +at.w.toFixed(3)
      n.size = Math.round(Math.max(n.size * 0.45, Math.min(n.size, (at.w * d.w) / Math.min(long, 11) / 0.56)))
    }
    if (kind !== 'text3d' && !o.color) n.color = ink(n.x, n.y)
    if (n.intro !== 'none') see = n.start + n.introDur + 0.05
    d.overlays.push(n)
  })
  select('ov:' + id)
  if (app().time < see && !app().playing) seek(see)
}
/** Put objects under one parent, in the middle of them, so they move, turn and animate as one. */
export function group(sels: string[]) {
  const id = uid()
  let ok = false
  edit(d => {
    const list = sels
      .map(s => {
        const [k, q] = s.split(':')
        return {
          s,
          o:
            k === 'dev'
              ? d.devices.find(v => v.id === q)
              : k === 'ov'
                ? d.overlays.find(v => v.id === q && v.kind === 'text3d' && !v.attach)
                : undefined,
        }
      })
      .filter(q => q.o && !q.o.group)
    if (list.length < 2) return
    const c = (['x', 'y', 'z'] as const).map(a => +(list.reduce((n, q) => n + q.o![a], 0) / list.length).toFixed(3))
    ;(d.groups ??= []).push({
      id,
      name: 'Group ' + ((d.groups?.length ?? 0) + 1),
      x: c[0],
      y: c[1],
      z: c[2],
      rx: 0,
      ry: 0,
      rz: 0,
      scale: 1,
    })
    for (const { s, o } of list)
      (['x', 'y', 'z'] as const).forEach((a, i) => {
        o!.group = id
        o![a] -= c[i]
        for (const k of d.tracks[`${s}/${a}`] ?? []) k.v = (k.v as number) - c[i]
      })
    ok = true
  })
  if (ok) select('group:' + id)
  else toast('Shift-click two or more objects in the picture, then group them.', true)
}
/** Take a group apart. Everything stays exactly where it is now. */
export function ungroup(id: string) {
  edit(d => {
    const g = evalDoc(d, app().time).groups?.find(q => q.id === id)
    if (!g) return
    const r = Math.PI / 180,
      G = mul(T(g.x, g.y, g.z), RY(g.ry * r), RX(g.rx * r), RZ(g.rz * r), S(g.scale))
    for (const [k, l] of [
      ['dev', d.devices],
      ['ov', d.overlays],
    ] as const)
      for (const o of l as any[]) {
        if (o.group !== id) continue
        const z = k === 'dev' ? 'rz' : 'rot',
          M = mul(G, T(o.x, o.y, o.z), RY(o.ry * r), RX(o.rx * r), RZ(o[z] * r)),
          s = g.scale,
          fix = (v: number) => +v.toFixed(3)
        for (const q of d.tracks[`${k}:${o.id}/x`] ?? []) q.v = (q.v as number) * s + g.x
        for (const q of d.tracks[`${k}:${o.id}/y`] ?? []) q.v = (q.v as number) * s + g.y
        for (const q of d.tracks[`${k}:${o.id}/z`] ?? []) q.v = (q.v as number) * s + g.z
        o.x = fix(M[12])
        o.y = fix(M[13])
        o.z = fix(M[14])
        o.rx = fix(Math.asin(Math.max(-1, Math.min(1, -M[9] / s))) / r)
        o.ry = fix(Math.atan2(M[8], M[10]) / r)
        o[z] = fix(Math.atan2(M[1], M[5]) / r)
        o.scale *= s
        delete o.group
      }
    d.groups = d.groups!.filter(q => q.id !== id)
    for (const p in d.tracks) if (p.startsWith(`group:${id}/`)) delete d.tracks[p]
  })
  select('cam')
}
export function addLight() {
  let id = ''
  edit(d => {
    const l = newLight({ name: 'Light ' + (d.rig.lights.length + 1), dist: 5, w: 2, h: 2, power: 12, az: 30, el: 35 })
    id = l.id
    d.rig.lights.push(l)
  })
  select('light:' + id)
}
/** Put a media item on a display. */
export function putOnScreen(dev: string, screen: string, media: string, append = false) {
  edit(d => setClip(d, dev, screen, media, append))
}
export function setClip(d: Doc, dev: string, screen: string, media: string, append = false) {
  const m = library.get(media)?.meta
  if (!m) return
  const v = d.devices.find(q => q.id === dev)
  if (!v) return
  const s = (v.screens[screen] ??= newScreen()),
    tall = m.kind === 'image' && m.h / Math.max(1, m.w) > 2.6,
    last = s.clips[s.clips.length - 1],
    start = append && last ? Math.min(d.duration - 0.2, last.start + (last.dur || 2)) : 0,
    clip = {
      id: uid(),
      media,
      start,
      dur: m.kind === 'video' ? m.dur : tall ? Math.min(6, d.duration) : 0,
      trim: 0,
      speed: 1,
      volume: 1,
      from: 0,
      to: tall ? 1 : 0,
      ease: 'inout',
      transition: 'cut' as const,
    }
  if (append) s.clips.push(clip)
  else s.clips = [clip]
  // A cut film keeps its length. A single scene grows with its recording.
  if (!d.shots?.length && m.kind === 'video' && start + m.dur > d.duration)
    d.duration = Math.min(120, Math.ceil((start + m.dur) * 10) / 10)
}
/** Files from drop, paste or the picker. */
export async function takeFiles(files: Iterable<File | Blob>, to?: { dev: string; screen: string }) {
  for (const f of files)
    try {
      const m = await addFile(f)
      set(s => ({ media: s.media + 1 }))
      const k = m.meta.kind
      if (k === 'model') {
        models.set(m.meta.id, await importModel(await f.arrayBuffer()))
        let id = ''
        edit(d => {
          const v = newDevice('card', {
            model: m.meta.id,
            name: m.meta.name.replace(/\.\w+$/, ''),
            screens: { main: newScreen() },
          })
          v.y = restY(v)
          id = v.id
          if (d.devices.length)
            v.x = +(Math.max(...d.devices.map(q => q.x + sizeOf(q)[0] / 2)) + sizeOf(v)[0] / 2 + 2).toFixed(2)
          d.devices.push(v)
        })
        select('dev:' + id)
        toast(`Added ${m.meta.name}`)
      } else if (k === 'audio') {
        edit(d => {
          d.audio.push({
            id: uid(),
            media: m.meta.id,
            start: 0,
            trim: 0,
            dur: m.meta.dur,
            gain: 0.8,
            fadeIn: 0,
            fadeOut: 0.6,
          })
        })
        toast(`Added ${m.meta.name} to the soundtrack`)
      } else {
        const s = app(),
          sd = s.doc.devices.find(v => 'dev:' + v.id === s.sel) ?? s.doc.devices[0],
          t = to ?? (sd ? { dev: sd.id, screen: Object.keys(sd.screens)[0] ?? 'main' } : null)
        if (t) {
          putOnScreen(t.dev, t.screen, m.meta.id)
          select('dev:' + t.dev)
        } else toast(`Added ${m.meta.name} to your library`)
      }
    } catch (e) {
      toast((e as Error).message || 'That file could not be read.', true)
    }
}
export const deviceName = (v: DeviceItem, def: { name: string }) => v.name || def.name
export { db }

export const setTheme = (theme: State['theme']) => {
  localStorage.setItem('plinth-theme', theme)
  set({ theme })
}
