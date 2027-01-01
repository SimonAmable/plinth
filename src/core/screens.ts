import type { Doc, DeviceItem, ScreenItem, Clip } from './doc'
import { ease } from './ease'
import { library, readyPictures, type Drawable, type Media } from './media'
import { DECAL_SLOT, deviceById, keyboardDecal, screensOf } from '../engine/devices/library'
import { KEYS } from '../engine/devices/computers'
import { desktop, drawDemo, drawNotice, wearing, type Skin } from './demo'
import { darkDemo, drawApp } from './demoapps'
import { models } from './compose'
import { envIds, restoreEnv } from './hdr'
import { paperDef } from './papers'
import { paperCanvas } from './backdrop'
import { drawScreenFx, screenFxOf } from './screenfx'
/** Turns clips, chrome and fills into the pixels on each display, and only re-uploads what changed. */
export interface ScreenTarget {
  setScreen(slot: number, src: OffscreenCanvas | null): void
}
export const slotKey = (dev: string, scr: string) => dev + '/' + scr
const modelPx = (id: string): [number, number] => {
  const s = models.get(id)?.screen,
    a = s ? s.w / s.h : 1.6
  return a > 1 ? [1800, Math.round(1800 / a)] : [Math.round(1800 * a), 1800]
}
export class Screens {
  slots = new Map<string, number>()
  private canv: OffscreenCanvas[] = []
  private sig: string[] = []
  private wet: string[] = []
  private targetSig = new WeakMap<ScreenTarget, string[]>()
  private decal?: OffscreenCanvas
  /** Longest side of a screen texture. */ max = 2048
  constructor(
    private targets: ScreenTarget[],
    private find: (id: string) => Media | undefined = id => library.get(id)
  ) {}
  addTarget(t: ScreenTarget) {
    this.targets.push(t)
    this.targetSig.set(t, [])
    if (this.decal) t.setScreen(DECAL_SLOT, this.decal)
  }
  private list(d: Doc) {
    const o: {
      key: string
      dev: DeviceItem
      id: string
      px: [number, number]
      land: boolean
      layer?: ScreenItem['layers'][0]
    }[] = []
    for (const v of d.devices) {
      if (v.hidden || v.model) {
        if (!v.model || v.hidden) continue
      }
      const def = deviceById(v.def),
        sc = v.model
          ? [{ id: 'main', px: modelPx(v.model), landscape: true }]
          : screensOf(def, { ...Object.fromEntries(def.params.map(p => [p.id, p.def])), ...v.params })
      for (const s of sc) {
        o.push({ key: slotKey(v.id, s.id), dev: v, id: s.id, px: s.px, land: v.landscape && !v.model && def.rotatable })
        for (const l of v.screens[s.id]?.layers ?? [])
          o.push({ key: slotKey(v.id, s.id) + '#' + l.id, dev: v, id: s.id, px: s.px, land: false, layer: l })
      }
    }
    return o
  }
  /** Assign slots. Twelve displays can carry different content at once; further ones repeat the last. */
  assign(d: Doc) {
    this.slots.clear()
    let n = 0
    for (const s of this.list(d)) this.slots.set(s.key, Math.min(n++, DECAL_SLOT - 1))
    if (!this.decal && d.devices.some(v => !v.model && deviceById(v.def).decal)) {
      this.decal = keyboardDecal(KEYS)
      for (const t of this.targets) t.setScreen(DECAL_SLOT, this.decal)
    }
  }
  /** Draw every display for time t. Returns true when any texture changed. Pass `only` to upload solely to the active renderer. */
  async update(d: Doc, t: number, exact: boolean, only?: ScreenTarget): Promise<boolean> {
    this.assign(d)
    let ch = false
    const jobs: Promise<unknown>[] = readyPictures(
      [
        d.bg.kind === 'image' ? (d.bg.media ?? '') : '',
        ...d.overlays.map(o => (o.kind === 'image' ? (o.media ?? '') : '')),
      ],
      t,
      exact
    )
    for (const id of envIds(d)) {
      const p = restoreEnv(id)
      if (p) jobs.push(p)
    }
    const dest = only ? [only] : this.targets
    const all = this.list(d),
      last = all.findIndex(q => this.slots.get(q.key) === DECAL_SLOT - 1)
    for (const [i, s] of all.entries()) {
      const slot = this.slots.get(s.key)!
      if (slot === DECAL_SLOT - 1 && i !== last) continue
      const it = s.dev.screens[s.id],
        act = s.layer ? [] : activeClips(it, t),
        fr = s.layer
          ? [this.find(s.layer.media)?.frame(0, exact) ?? null]
          : act.map(a => {
              const m = this.find(a.c.media)
              if (m?.meta.kind === 'code') {
                const [W, H] = s.land ? [s.px[1], s.px[0]] : s.px,
                  r = contentRect(it, W, H),
                  d = cssScale(s.dev)
                return m.live(
                  clipTime(a.c, t, m.meta.dur),
                  Math.round(r.w / d),
                  Math.round(r.h / d),
                  Math.round(r.w * Math.min(1, this.max / Math.max(W, H))),
                  exact,
                  a.c.props
                )
              }
              return m ? m.frame(clipTime(a.c, t, m.meta.dur), exact) : null
            })
      const go = (f: (Drawable | null)[]) => {
        const k = Math.min(1, this.max / Math.max(...s.px)),
          lw = s.layer && f[0] ? f[0].width : 0,
          k2 = lw ? Math.min(1, this.max / 2 / Math.max(lw, f[0]!.height)) : 0,
          w = Math.max(2, Math.round(lw ? lw * k2 : s.px[0] * k)),
          h = Math.max(2, Math.round(lw ? f[0]!.height * k2 : s.px[1] * k))
        const sig =
          [
            w,
            h,
            s.land,
            s.key,
            it
              ? [
                  it.fit,
                  it.fill,
                  it.chrome,
                  it.url,
                  it.dark,
                  it.status,
                  it.scroll.toFixed(4),
                  it.demo,
                  it.wall,
                  it.wall && frameId(library.get(it.wall)?.bitmap),
                  it.title,
                  it.note,
                ].join()
              : s.dev.def,
            ...act.map((a, i) => a.c.id + a.p.toFixed(4) + a.s.toFixed(4) + a.c.transition + frameId(f[i])),
          ].join('|') + (s.layer ? frameId(f[0]) : '')
        const needDraw = this.sig[slot] !== sig
        if (needDraw) {
          this.sig[slot] = sig
          ch = true
          let c = this.canv[slot]
          if (!c || c.width !== w || c.height !== h) c = this.canv[slot] = new OffscreenCanvas(w, h)
          const g = c.getContext('2d', { alpha: true })!
          g.setTransform(1, 0, 0, 1, 0, 0)
          g.clearRect(0, 0, w, h)
          g.imageSmoothingQuality = 'high'
          if (s.layer) {
            if (f[0]) g.drawImage(f[0], 0, 0, w, h)
          } else {
            let W = w,
              H = h
            if (s.land) {
              g.setTransform(0, 1, -1, 0, w, 0)
              W = h
              H = w
            }
            wearing(skinOf(it?.wall), () => drawScreen(g, W, H, it, act, f, t, s.dev))
          }
        }
        const c = this.canv[slot],
          R = !s.layer && it ? rectOf(s.dev, s.id) : null,
          F = R && screenFxOf(it, R.w, R.h, t, s.land),
          sigR = F ? sig + '~' + JSON.stringify(F, (_, v) => (typeof v === 'number' ? +v.toFixed(4) : v)) : sig
        if (sigR !== this.wet[slot]) {
          this.wet[slot] = sigR
          ch = true
        }
        if (c)
          for (const q of dest) {
            let ts = this.targetSig.get(q)
            if (!ts) this.targetSig.set(q, (ts = []))
            if (ts[slot] !== sigR) {
              ts[slot] = sigR
              q.setScreen(slot, F ? drawScreenFx(c, F) : c)
            }
          }
      }
      if (fr.some(x => x instanceof Promise)) jobs.push(Promise.all(fr).then(go))
      else go(fr as (Drawable | null)[])
    }
    if (jobs.length) await Promise.all(jobs)
    return ch
  }
  dirty() {
    this.sig = []
    this.wet = []
    this.targetSig = new WeakMap()
  }
}
/** A phone app on a laptop, or the other way round, would be unreadable: each shape gets one that fits. */
const appFor = (id: string, w: number, h: number) => (w > h ? 'app:board' : id === 'app:board' ? 'app:money' : id)
/** Wallpaper of a display: one that ships with the app, or a picture from the library. */
const skinOf = (id?: string): Skin | null => {
  const m = id ? library.get(id)?.bitmap : undefined
  return m
    ? { key: id! + frameId(m), draw: () => m }
    : paperDef(id)
      ? { key: id!, draw: (w, h) => paperCanvas(id!, w, h) }
      : null
}
/** Size of a display in centimetres. */
const rectOf = (v: DeviceItem, id: string): { w: number; h: number } => {
  if (v.model) return models.get(v.model)?.screen ?? { w: 10, h: 10 }
  const def = deviceById(v.def)
  return (
    screensOf(def, { ...Object.fromEntries(def.params.map(p => [p.id, p.def])), ...v.params }).find(s => s.id === id)
      ?.rect ?? { w: 7, h: 15 }
  )
}
const ids = new WeakMap<object, number>()
let nid = 1
const frameId = (o: object | null | undefined) => {
  if (!o) return '-'
  let i = ids.get(o)
  if (!i) ids.set(o, (i = nid++))
  return '@' + i + ((o as any).ver ? '.' + (o as any).ver : '')
}
/** Page size in CSS pixels for a display of `px` device pixels. */
const DPR: Record<string, number> = { Phones: 3, Foldables: 2.5, Tablets: 2, Watches: 2, Computers: 2, Generic: 2 }
export const cssScale = (v: DeviceItem) =>
  v.model ? 1.2 : v.def === 'studio-display' ? 5120 / 1920 : (DPR[deviceById(v.def).group] ?? 2)
/** Where content sits on the display once a browser window is drawn around it. */
function contentRect(it: ScreenItem | undefined, W: number, H: number) {
  if (!it || it.chrome === 'none') return { w: W, h: H }
  const u = W / 1512,
    bar = 52 * u
  return it.chrome === 'desktop' ? { w: W * 0.86, h: H * 0.76 - bar } : { w: W, h: H - bar }
}
const clipTime = (c: Clip, t: number, dur: number) => {
  const u = c.trim + Math.max(0, t - c.start) * c.speed
  return c.loop && dur > 0 ? u % dur : u
}
export const TRANS = 0.45
/** Clips under the playhead, oldest first, with scroll position s and transition progress p. A lone still shows for the whole project. */
export function activeClips(it: ScreenItem | undefined, t: number): { c: Clip; p: number; s: number }[] {
  if (!it?.clips.length) return []
  const cs = [...it.clips].sort((a, b) => a.start - b.start)
  let i = cs.findIndex((c, k) => t >= c.start && (k === cs.length - 1 || t < cs[k + 1].start))
  if (i < 0) i = 0
  const c = cs[i],
    sc = (q: Clip) =>
      q.from +
      (q.to - q.from) * ease(q.ease, Math.min(1, Math.max(0, (t - q.start) / Math.max(q.dur, 1e-3)))) +
      it.scroll,
    p = i > 0 && c.transition !== 'cut' ? Math.min(1, (t - c.start) / TRANS) : 1
  return p < 1
    ? [
        { c: cs[i - 1], p: 1, s: sc(cs[i - 1]) },
        { c, p: ease('glide', p), s: sc(c) },
      ]
    : [{ c, p: 1, s: sc(c) }]
}
function drawScreen(
  g: OffscreenCanvasRenderingContext2D,
  W: number,
  H: number,
  it: ScreenItem | undefined,
  act: ReturnType<typeof activeClips>,
  fr: (Drawable | null)[],
  t: number,
  dev: DeviceItem
) {
  if (!it || (!act.length && it.chrome === 'none')) {
    if (it?.demo?.startsWith('notice') && H > W) {
      const pale = it.demo === 'notice-light'
      drawNotice(g, W, H, it.title ?? 'Notification', it.note ?? 'Your film is ready', pale)
      statusBar(g, W, H, false)
    } else if (it?.demo?.startsWith('app:') && !dev.def.startsWith('watch')) {
      const id = appFor(it.demo, W, H)
      drawApp(g, W, H, id, it.scroll)
      if (W / H < 0.6) statusBar(g, W, H, darkDemo(id))
    } else drawDemo(g, W, H, dev.def, it?.scroll ?? 0)
    return
  }
  g.fillStyle = it.fill
  g.fillRect(0, 0, W, H)
  let x = 0,
    y = 0,
    w = W,
    h = H
  if (it.chrome === 'desktop') {
    const q = wallpaper(g, W, H)
    x = q.x
    y = q.y
    w = q.w
    h = q.h
  }
  const win = it.chrome !== 'none'
  if (win) {
    const u = W / 1512,
      bar = 52 * u,
      r = it.chrome === 'desktop' ? 12 * u : 0
    if (it.chrome === 'desktop') {
      g.save()
      g.shadowColor = 'rgba(0,0,0,.35)'
      g.shadowBlur = 50 * u
      g.shadowOffsetY = 18 * u
      g.fillStyle = '#000'
      g.beginPath()
      g.roundRect(x, y, w, h, r)
      g.fill()
      g.restore()
    }
    g.save()
    g.beginPath()
    g.roundRect(x, y, w, h, r)
    g.clip()
    browserBar(g, x, y, w, bar, u, it.url, it.dark)
    y += bar
    h -= bar
    g.fillStyle = it.fill
    g.fillRect(x, y, w, h)
  }
  g.save()
  g.beginPath()
  g.rect(x, y, w, h)
  g.clip()
  if (!act.length) {
    g.save()
    g.translate(x, y)
    if (it.demo?.startsWith('app:')) drawApp(g, w, h, appFor(it.demo, w, h), it.scroll)
    else drawDemo(g, w, h, 'site', it.scroll)
    g.restore()
  }
  act.forEach((a, i) => {
    const f = fr[i]
    if (!f) return
    g.save()
    const p = a.p,
      tr = a.c.transition
    if (tr === 'fade') g.globalAlpha = p
    if (p < 1 && tr === 'push') g.translate((1 - p) * w, 0)
    if (p < 1 && tr === 'slide') {
      g.shadowColor = 'rgba(0,0,0,.4)'
      g.shadowBlur = 60
      g.translate(0, (1 - p) * h)
    }
    const nx = act[i + 1]
    if (nx && nx.c.transition === 'push') g.translate(-nx.p * w * 0.35, 0)
    const ar = f.width / f.height,
      br = w / h
    let dw = w,
      dh = h
    if (it.fit === 'contain' ? ar < br : ar > br) dw = h * ar
    else dh = w / ar
    if (it.fit === 'width') {
      dw = w
      dh = w / ar
    }
    const over = dh - h,
      dx = x + (w - dw) / 2,
      dy =
        over > 1
          ? y -
            over *
              Math.min(
                1,
                Math.max(
                  0,
                  it.fit === 'cover' && !a.c.from && !a.c.to && !it.scroll ? (over / h < 0.25 ? 0.5 : 0) : a.s
                )
              )
          : y + (it.fit === 'width' ? 0 : (h - dh) / 2)
    g.drawImage(f, dx, dy, dw, dh)
    g.restore()
  })
  g.restore()
  if (win) g.restore()
  if (it.status && !win && H > W) statusBar(g, W, H, it.dark)
  void t
}
function browserBar(
  g: OffscreenCanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  b: number,
  u: number,
  url: string,
  dark: boolean
) {
  g.fillStyle = dark ? '#2a2b2d' : '#f3f3f2'
  g.fillRect(x, y, w, b)
  g.fillStyle = dark ? '#000' : '#dcdcda'
  g.fillRect(x, y + b - u, w, u)
  ;['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => {
    g.fillStyle = c
    g.beginPath()
    g.arc(x + (24 + i * 20) * u, y + b / 2, 6 * u, 0, 7)
    g.fill()
  })
  const pw = Math.min(560 * u, w * 0.45)
  g.fillStyle = dark ? '#1b1c1d' : '#e4e4e2'
  g.beginPath()
  g.roundRect(x + (w - pw) / 2, y + b * 0.21, pw, b * 0.58, 9 * u)
  g.fill()
  g.fillStyle = dark ? '#e8e8e8' : '#333'
  g.font = `500 ${14 * u}px "Inter Tight Variable",sans-serif`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(url, x + w / 2, y + b / 2, pw * 0.9)
  g.textAlign = 'left'
  g.strokeStyle = dark ? '#aaa' : '#666'
  g.lineWidth = 1.8 * u
  g.lineCap = 'round'
  for (const [i, s] of [
    [0, -1],
    [1, 1],
  ]) {
    const cx = x + (112 + i * 34) * u
    g.beginPath()
    g.moveTo(cx - 3.5 * s * u, y + b / 2 - 6 * u)
    g.lineTo(cx + 3 * s * u, y + b / 2)
    g.lineTo(cx - 3.5 * s * u, y + b / 2 + 6 * u)
    g.stroke()
  }
}
function wallpaper(g: OffscreenCanvasRenderingContext2D, W: number, H: number) {
  desktop(g, W, H, true)
  return { x: W * 0.07, y: H * 0.07, w: W * 0.86, h: H * 0.76 }
}
function statusBar(g: OffscreenCanvasRenderingContext2D, W: number, H: number, dark: boolean) {
  const u = W / 402
  g.fillStyle = dark ? '#fff' : '#000'
  g.font = `600 ${17 * u}px "Inter Tight Variable",sans-serif`
  g.textBaseline = 'middle'
  g.fillText('9:41', 50 * u, 32 * u)
  for (let i = 0; i < 4; i++) {
    g.beginPath()
    g.roundRect((302 + i * 5) * u, (37 - 3 - i * 2.6) * u, 3.2 * u, (3 + i * 2.6) * u, 1 * u)
    g.fill()
  }
  g.lineWidth = 1 * u
  g.strokeStyle = g.fillStyle
  g.beginPath()
  g.roundRect(331 * u, 26 * u, 24 * u, 12 * u, 3.6 * u)
  g.stroke()
  g.beginPath()
  g.roundRect(333 * u, 28 * u, 20 * u, 8 * u, 2 * u)
  g.fill()
  g.beginPath()
  g.roundRect(W * 0.325, H - 13 * u, W * 0.35, 5 * u, 3 * u)
  g.fill()
}
