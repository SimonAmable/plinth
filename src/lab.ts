/** Render lab: proves look and speed outside the app. Driven by tools/dev/shot.mjs. Scenes named `doc:<template>` go through the composer; `rt:<template>` through the realtime renderer. */
import { PathTracer, requestGpu } from './engine/pt/tracer'
import { initCad } from './engine/geom/cad'
import wasmUrl from 'manifold-3d/manifold.wasm?url'
import Module from 'manifold-3d'
import { labScenes } from './labScenes'
import { TEMPLATES } from './core/templates'
import { Screens } from './core/screens'
import { compose } from './core/compose'
import { evalDoc } from './core/doc'
import { BackdropImage } from './core/frame'
import { Raster } from './engine/rt/raster'
import { ensureFont } from './fonts'
const W = window as any
W.lab = async (name: string, o: { w: number; h: number; spp: number; dn?: boolean; tile?: number }) => {
  const t0 = performance.now(),
    log: string[] = []
  const lap = (s: string) => {
    const m = `${s} ${(performance.now() - t0).toFixed(0)}ms`
    log.push(m)
  }
  await initCad(() => Module({ locateFile: () => wasmUrl } as any))
  lap('cad')
  const out = (c: HTMLCanvasElement) => {
    document.body.replaceChildren(c)
    return { png: c.toDataURL('image/png'), log: log.join(' | ') }
  }
  const [mode, id, at] = name.split('~')
  const tpl = id ? TEMPLATES.find(t => t.id === id)! : null
  let doc = tpl?.make()
  if (doc) {
    await Promise.all(['Inter Tight', ...doc.overlays.map(o => o.font)].map(f => ensureFont(f, 700)))
    const k = o.h / doc.h
    o.w = Math.round(doc.w * k)
  }
  const t = at ? +at : (tpl?.at ?? 3)
  if (mode === 'rt') {
    const c = document.createElement('canvas')
    c.width = o.w
    c.height = o.h
    const r: Raster = new Raster(c),
      s = new Screens([r])
    await s.update(evalDoc(doc!, t), t, true)
    lap('screens')
    const f = compose(doc!, evalDoc(doc!, t), s.slots)
    lap('compose')
    const bd = new BackdropImage()
    bd.add(r)
    bd.apply(evalDoc(doc!, t), f, t, o.w, o.h)
    r.render(f, o.w, o.h, o.spp)
    r.gl.getContext().finish()
    lap('first')
    const n0 = performance.now()
    for (let i = 0; i < 10; i++) r.render(f, o.w, o.h, 1)
    const px = new Uint8Array(4)
    r.gl.getContext().readPixels(0, 0, 1, 1, 6408, 5121, px)
    log.push(`per frame ${((performance.now() - n0) / 10).toFixed(1)}ms`)
    r.render(f, o.w, o.h, o.spp)
    return out(c)
  }
  const pt: PathTracer = (W.pt ??= await (async () => {
    const d = await requestGpu()
    if (!d) throw new Error('no gpu')
    d.addEventListener('uncapturederror', (e: any) => console.error('GPU', e.error.message))
    const p = new PathTracer(d)
    await p.init()
    return p
  })())
  lap('gpu')
  let sc: any
  if (doc) {
    const s = new Screens([pt])
    await s.update(evalDoc(doc, t), t, true)
    const f = compose(doc, evalDoc(doc, t), s.slots),
      bd = new BackdropImage()
    bd.add(pt)
    bd.apply(evalDoc(doc, t), f, t, o.w, o.h)
    sc = f
  } else sc = await labScenes[name](o.w / o.h, pt)
  lap('build ' + sc.scene.instances.reduce((s: number, i: any) => s + i.mesh.idx.length / 3, 0) + ' tris')
  pt.maxBounces = 8
  pt.resize({ w: o.w, h: o.h })
  pt.setScene(sc.scene)
  pt.setCamera(sc.cam)
  lap('upload')
  for (let i = 0; i < o.spp; i++) {
    pt.sample(o.tile ?? 400000)
    if (i % 4 === 3) await pt.done()
  }
  await pt.done()
  lap('trace')
  if (o.dn !== false) {
    await pt.denoise({ throughput: true })
    lap('denoise')
  }
  pt.composite(sc.bg, sc.exposure ?? 0, sc.grade.tone)
  const px = await pt.readPixels(sc.grade, !!sc.bg.transparent, 1)
  lap('post')
  const c = document.createElement('canvas')
  c.width = o.w
  c.height = o.h
  c.getContext('2d')!.putImageData(new ImageData(px as any, o.w, o.h), 0, 0)
  return out(c)
}
W.templates = TEMPLATES.map(t => t.id)
W.ready = true
