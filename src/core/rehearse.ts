import { Raster } from '../engine/rt/raster'
import { compose } from './compose'
import { evalDoc, type Doc } from './doc'
import { BackdropImage } from './frame'
import { envIds, restoreEnv } from './hdr'
import { library, Media } from './media'
import { drawOverlays } from './overlays'
import { Screens } from './screens'
import { stage } from './stage'
import { app, mediaIds, wearArt } from './store'
import { TEMPLATES } from './templates'
import { prepareTextMaterials } from './textmat'
import { ensureFont } from '../fonts'
/**
 * Plays a template in its library tile with the artwork of the open project on its displays.
 * It has a small renderer and its own decoders, so the picture on the stage never moves or starts over.
 */
const copies = new Map<string, Media>()
let kit: { c: OffscreenCanvas; rt: Raster; screens: Screens; bd: BackdropImage } | null = null,
  turn = 0,
  rest: ReturnType<typeof setTimeout> | undefined
function open() {
  if (kit) return kit
  const c = new OffscreenCanvas(320, 240),
    rt = new Raster(c),
    bd = new BackdropImage(),
    screens = new Screens([rt], id => copies.get(id) ?? library.get(id))
  screens.max = 640
  bd.add(rt)
  return (kit = { c, rt, screens, bd })
}
/** Graphics memory goes back a minute after the last look. */
function close() {
  kit?.rt.dispose()
  kit = null
  for (const m of copies.values()) m.dispose()
  copies.clear()
}
/** True when the open project has artwork that a template would take over. */
export const hasArt = (d: Doc) => d.devices.some(v => Object.values(v.screens).some(s => s.clips.length))
/** Draws into `out` until the returned function is called. `ready` fires with the first picture, `fail` when there will be none. */
export function rehearse(id: string, out: HTMLCanvasElement, ready: () => void, fail: () => void): () => void {
  const my = ++turn,
    live = () => my === turn
  clearTimeout(rest)
  const stop = () => {
    if (live()) turn++
    clearTimeout(rest)
    rest = setTimeout(close, 60000)
  }
  void (async () => {
    // moving across the list should not start a renderer for every tile on the way
    await new Promise(r => setTimeout(r, 90))
    if (!live()) return
    if (!stage?.ready || stage.locked) return fail()
    const d = TEMPLATES.find(t => t.id === id)!.make()
    wearArt(d, app().doc)
    for (const m of mediaIds(d)) {
      const o = library.get(m)
      if (!o || copies.has(m) || (o.meta.kind !== 'video' && o.meta.kind !== 'code')) continue
      const q = new Media({ ...o.meta }, o.blob)
      q.quiet = true
      await q.open()
      copies.set(m, q)
    }
    await Promise.all([...envIds(d)].map(restoreEnv))
    await Promise.all(
      d.overlays.filter(o => o.kind === 'text' || o.kind === 'callout').map(o => ensureFont(o.font, o.weight, o.italic))
    )
    if (!live()) return
    const { c, rt, screens, bd } = open(),
      k = Math.max(out.width / d.w, out.height / d.h),
      W = Math.round(d.w * k),
      H = Math.round(d.h * k),
      g = out.getContext('2d')!,
      at = Math.min(TEMPLATES.find(t => t.id === id)!.at ?? 0, d.duration),
      still = !Object.keys(d.tracks).length
    const draw = async (t: number, exact: boolean) => {
      const e = evalDoc(d, t),
        up = screens.update(e, t, exact, rt)
      if (exact) {
        await up
        await prepareTextMaterials(e, W, H)
        if (!live() || stage?.locked) return
      }
      const f = compose(d, e, screens.slots)
      bd.apply(e, f, t, W, H)
      rt.render(f, W, H, 1, undefined, 1)
      const x = (out.width - W) / 2,
        y = (out.height - H) / 2
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.clearRect(0, 0, out.width, out.height)
      g.drawImage(c, x, y)
      if (e.overlays.some(o => !o.hidden && !o.behind)) {
        over ??= new OffscreenCanvas(W, H)
        const q = over.getContext('2d')!
        q.setTransform(1, 0, 0, 1, 0, 0)
        q.clearRect(0, 0, W, H)
        drawOverlays(q as any, e, f, t, W, H, false, c)
        g.drawImage(over, x, y)
      }
    }
    let over: OffscreenCanvas | undefined
    await draw(still ? at : 0, true)
    if (!live()) return
    ready()
    if (still) return
    const t0 = performance.now()
    let last = t0
    const go = (now: number) => {
      if (!live()) return
      requestAnimationFrame(go)
      if (document.hidden || stage?.locked || now - last < 30) return
      last = now
      void draw(((now - t0) / 1000) % d.duration, false)
    }
    requestAnimationFrame(go)
  })().catch(e => {
    console.warn(e)
    if (live()) fail()
  })
  return stop
}
