import { PathTracer, requestGpu } from '../engine/pt/tracer'
import { Raster } from '../engine/rt/raster'
import { initCad } from '../engine/geom/cad'
import wasmUrl from 'manifold-3d/manifold.wasm?url'
import Module from 'manifold-3d'
import { compose, type Frame } from './compose'
import { evalDoc, type Doc } from './doc'
import { Screens } from './screens'
import { BackdropImage, lensPasses, type Box } from './frame'
import { drawOverlays } from './overlays'
import { prepareTextMaterials, setOnTextMaterialReady, textMaterialUsesBg } from './textmat'
import { app, setThumbnailer, toast, useApp } from './store'
import { library, setOnFrame } from './media'
/** Drives the viewport: realtime while anything moves, then the path tracer takes over and refines the same picture. */
export class Stage {
  rt!: Raster
  pt: PathTracer | null = null
  screens!: Screens
  bd = new BackdropImage()
  frame: Frame | null = null
  boxes: Box[] = []
  W = 960
  H = 540
  ready = false
  locked = false
  private ctx: GPUCanvasContext | null = null
  private seen: unknown[] = []
  private still = 0
  private refined = 0
  private token = 0
  private last = 0
  private clock = 0
  private audio?: AudioContext
  private nodes: AudioBufferSourceNode[] = []
  private live = 0
  onFrame?: () => void
  private ms = 0
  private dev: GPUDevice | null = null
  constructor(
    public rtc: HTMLCanvasElement,
    public ptc: HTMLCanvasElement,
    public ovc: HTMLCanvasElement
  ) {}
  async init() {
    await initCad(() => Module({ locateFile: () => wasmUrl } as any))
    this.rt = new Raster(this.rtc)
    this.screens = new Screens([this.rt])
    this.bd.add(this.rt)
    setOnFrame(() => {
      this.live++
    })
    setOnTextMaterialReady(() => {
      this.live++
    })
    document.fonts.addEventListener('loadingdone', () => {
      this.live++
      this.screens.dirty()
    })
    setThumbnailer(id => this.thumb(id))
    this.ready = true
    this.last = performance.now()
    requestAnimationFrame(this.tick)
    useApp.subscribe((s, p) => {
      if (s.playing !== p.playing) this.sound(s.playing)
      if (s.playing && s.time < p.time - 0.05) this.sound(true)
    })
    this.studioUp = this.initStudio()
  }
  /** Settles once the studio renderer is running or has been ruled out. */
  studioUp: Promise<void> = Promise.resolve()
  private async initStudio() {
    try {
      const mobile = typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
      if (mobile) {
        this.note('Using fast Realtime renderer on mobile.')
        return
      }
      const d = await requestGpu()
      if (!d) {
        this.note('This browser has no WebGPU, so the studio renderer is off. Realtime still works.')
        return
      }
      this.dev = d
      d.addEventListener('uncapturederror', (e: any) => console.error('GPU', e.error.message))
      void d.lost.then(i => {
        if (i.reason === 'destroyed') return
        this.pt = null
        this.token++
        this.ptc.style.opacity = '0'
        toast(
          'The graphics card reset the studio renderer. Realtime view is still running; reload to bring studio back.',
          true
        )
      })
      this.note('Warming up the studio renderer')
      const p = new PathTracer(d)
      await p.init()
      this.ctx = this.ptc.getContext('webgpu')!
      this.ctx.configure({ device: d, format: navigator.gpu.getPreferredCanvasFormat(), alphaMode: 'premultiplied' })
      this.pt = p
      this.screens.addTarget(p)
      this.bd.add(p)
      this.live++
      this.note('')
    } catch (e) {
      console.warn(e)
      this.note('The studio renderer could not start. Realtime still works.')
    }
  }
  private note(note: string) {
    useApp.setState(s => ({ stage: { ...s.stage, note } }))
  }
  size(w: number, h: number) {
    const k = Math.min(1, Math.sqrt(2.6e6 / (w * h)))
    w = Math.max(16, Math.round(w * k))
    h = Math.max(16, Math.round(h * k))
    if (w === this.W && h === this.H) return
    this.W = w
    this.H = h
    this.ovc.width = w
    this.ovc.height = h
    this.live++
  }
  bump() {
    this.live++
  }
  private tick = (now: number) => {
    requestAnimationFrame(this.tick)
    const dt = Math.min(0.25, (now - this.last) / 1000)
    this.last = now
    if (this.locked || document.hidden) return
    const s = app()
    if (s.playing) {
      let t = s.time + dt
      if (this.audio && this.nodes.length) t = this.clock + this.audio.currentTime
      if (t >= s.doc.duration) {
        if (s.loop) {
          t = 0
          useApp.setState({ time: 0 })
          this.sound(true)
        } else {
          useApp.setState({ playing: false, time: s.doc.duration })
          return
        }
      } else useApp.setState({ time: t })
    }
    const st = app(),
      sig = [st.doc, st.time, this.W, this.H, this.live, st.mode],
      ch = sig.some((v, i) => v !== this.seen[i])
    if (ch) {
      this.seen = sig
      this.still = now
      this.refined = 0
      this.token++
      this.fade(false)
      void this.draw(st.doc, st.time, false)
      return
    }
    if (st.playing) return
    if (!this.refined && now - this.still > 450) {
      this.refined = 1
      void this.draw(st.doc, st.time, true).then(() => {
        if (this.refined === 1 && !app().playing) this.studio()
      })
    }
  }
  /** Sub-frames per frame while things move, adjusted so motion keeps up with the display. */
  private q = 2
  private lastDraw = 0
  private slow = 0
  private quick = 0
  private pace(now: number) {
    const gap = now - this.lastDraw
    this.lastDraw = now
    if (gap > 120) return
    if (gap > 24) {
      this.quick = 0
      if (++this.slow > 2) {
        this.q = Math.max(1, Math.floor(this.q * 0.6))
        this.slow = 0
      }
    } else {
      this.slow = 0
      if (++this.quick > 14) {
        this.q = Math.min(12, this.q + 1)
        this.quick = 0
      }
    }
  }
  private drawing = false
  private again = false
  private async draw(doc: Doc, t: number, fine: boolean, quiet = false) {
    if (this.drawing) {
      this.again = true
      return
    }
    this.drawing = true
    const t0 = performance.now(),
      e = evalDoc(doc, t),
      up = this.screens.update(e, t, fine, this.rt)
    if (fine) {
      await up
      await prepareTextMaterials(e, this.W, this.H)
    }
    const f = compose(doc, e, this.screens.slots),
      { W, H } = this
    this.bd.apply(e, f, t, W, H)
    this.frame = f
    // Single-pass GPU pipeline already includes 4xMSAA, crystal glass, softboxes & bokeh DoF
    if (!fine) this.pace(performance.now())
    const n = 1
    this.rt.render(f, W, H, n, undefined, 1)
    this.overlays(e, f, t)
    this.ms = this.ms * 0.8 + ((performance.now() - t0) / n) * 0.2
    this.drawing = false
    if (this.want?.id === doc.id && (fine || app().playing)) {
      const q = this.want
      this.want = null
      q.done(this.snap())
    }
    this.onFrame?.()
    if (fine && !quiet) useApp.setState(s => ({ stage: { ...s.stage, engine: 'realtime', spp: 0, ms: this.ms } }))
    if (this.again) {
      this.again = false
      this.live++
    }
  }
  private overlays(d: Doc, f: Frame, t: number, bgSrc?: CanvasImageSource) {
    const g = this.ovc.getContext('2d')!
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, this.W, this.H)
    this.boxes = drawOverlays(g, d, f, t, this.W, this.H, false, bgSrc ?? this.rtc)
  }
  private fade(on: boolean) {
    this.ptc.style.transition = on ? 'opacity .22s linear' : 'none'
    this.ptc.style.opacity = on ? '1' : '0'
  }
  private async studio() {
    const s = app(),
      pt = this.pt,
      f = this.frame
    if (!pt || !f || s.mode === 'realtime' || this.locked) return
    const my = this.token,
      ok = () => my === this.token && !this.locked,
      k = Math.min(1, Math.sqrt(1.2e6 / (this.W * this.H))),
      w = Math.round(this.W * k),
      h = Math.round(this.H * k),
      target = s.mode === 'studio' ? 320 : 32
    await new Promise(r => setTimeout(r, 80))
    if (!ok()) return
    if (this.busyPt) {
      await this.busyPt
      if (!ok()) return
    }
    this.busyPt = (async () => {
      try {
        await this.screens.update(evalDoc(s.doc, s.time), s.time, true, pt)
        if (!ok()) return
        if (this.ptc.width !== w || this.ptc.height !== h) {
          this.ptc.width = w
          this.ptc.height = h
        }
        pt.maxBounces = 6
        pt.seed = 1
        pt.resize({ w, h })
        pt.setScene(f.scene)
        pt.setCamera(f.cam)
        const marks = [8, 32, 96, 192, 320].filter(m => m <= target)
        let first = true
        for (const m of marks) {
          while (pt.samples < m) {
            const t0 = performance.now()
            pt.sample(260000)
            await pt.done()
            if (!ok()) return
            const took = performance.now() - t0
            if (pt.samples % 4 === 0)
              useApp.setState(q => ({ stage: { ...q.stage, engine: 'studio', spp: pt.samples, target } }))
            if (took < 7) await 0
            else await new Promise(r => setTimeout(r, 0))
          }
          const ac = new AbortController()
          await pt.denoise({ small: m < 60 })
          if (!ok()) return
          void ac
          pt.composite(f.bg, f.exposure, f.grade.tone)
          pt.finish(this.ctx!.getCurrentTexture(), f.grade, !!f.bg.transparent, 1)
          if (first) {
            first = false
            this.fade(true)
          }
          const cur = evalDoc(s.doc, s.time)
          if (cur.overlays.some(o => o.kind === 'text' && !o.hidden && !o.behind && textMaterialUsesBg(o.material))) {
            this.overlays(cur, f, s.time, this.ptc)
          }
        }
        useApp.setState(q => ({ stage: { ...q.stage, engine: 'studio', spp: target, target } }))
      } catch (e) {
        if (ok()) console.warn(e)
      }
    })()
    await this.busyPt
    this.busyPt = null
  }
  private busyPt: Promise<void> | null = null
  private unlockT: any
  /** Exclusive use of the renderers, for exports. */
  async lock() {
    clearTimeout(this.unlockT)
    this.unlockT = null
    this.locked = true
    this.token++
    useApp.setState({ playing: false })
    await this.busyPt
  }
  unlock() {
    clearTimeout(this.unlockT)
    this.unlockT = null
    this.locked = false
    this.screens.max = 2048
    this.screens.dirty()
    this.live++
    this.seen = []
  }
  /** Release the lock after a short idle grace period (cancelled automatically if another lock() arrives). */
  unlockLater(ms = 4000) {
    clearTimeout(this.unlockT)
    this.unlockT = setTimeout(() => this.unlock(), ms)
  }
  private sound(on: boolean) {
    this.nodes.forEach(n => {
      try {
        n.stop()
      } catch {}
    })
    this.nodes = []
    if (!on) return
    const { doc, time } = app(),
      list = soundtrack(doc)
    if (!list.length) return
    const a = (this.audio ??= new AudioContext())
    void a.resume()
    this.clock = time - a.currentTime
    for (const q of list)
      void library
        .get(q.media)
        ?.audioBuffer()
        .then(b => {
          if (!b || !app().playing) return
          const n = schedule(a, a.destination, b, q, a.currentTime + this.clock, a.currentTime)
          if (n) this.nodes.push(n)
        })
  }
  private want: { id: string; done: (c?: OffscreenCanvas) => void } | null = null
  /** A small picture of project `id`, taken in the same task that draws it so it can never show another project or an empty canvas. */
  private async thumb(id: string) {
    if (this.locked || document.hidden) return
    this.want?.done()
    const c = await new Promise<OffscreenCanvas | undefined>(r => {
      this.want = { id, done: r }
      const s = app()
      if (this.refined && this.seen[0] === s.doc && !this.drawing && !s.playing)
        void this.draw(s.doc, s.time, true, true) // already on screen: redraw underneath, leave Studio alone
      setTimeout(() => {
        if (this.want?.done === r) this.want = null
        r(undefined)
      }, 4000)
    })
    return c?.convertToBlob({ type: 'image/webp', quality: 0.8 })
  }
  private snap() {
    const k = Math.min(1, 480 / Math.max(this.W, this.H)),
      c = new OffscreenCanvas(Math.max(1, this.W * k), Math.max(1, this.H * k)),
      g = c.getContext('2d')!
    g.drawImage(this.rtc, 0, 0, c.width, c.height)
    g.drawImage(this.ovc, 0, 0, c.width, c.height)
    return c
  }
}
export interface Sound {
  media: string
  start: number
  trim: number
  dur: number
  gain: number
  fadeIn: number
  fadeOut: number
  rate: number
}
/** Soundtrack items plus the sound of videos playing on screens. */
export const soundtrack = (d: Doc): Sound[] => [
  ...d.audio.map(a => ({ ...a, rate: 1 })),
  ...d.devices
    .filter(v => !v.hidden)
    .flatMap(v =>
      Object.values(v.screens).flatMap(s =>
        s.clips
          .filter(c => c.volume > 0 && library.get(c.media)?.meta.hasAudio)
          .map((c, i, all) => ({
            media: c.media,
            start: c.start,
            trim: c.trim,
            dur: Math.min((all[i + 1]?.start ?? 1e9) - c.start, (library.get(c.media)!.meta.dur - c.trim) / c.speed),
            gain: c.volume,
            fadeIn: 0,
            fadeOut: 0.05,
            rate: c.speed,
          }))
      )
    ),
]
export function schedule(a: BaseAudioContext, out: AudioNode, b: AudioBuffer, q: Sound, from: number, now: number) {
  const end = q.start + Math.min(q.dur, (b.duration - q.trim) / q.rate)
  if (end <= from) return null
  const n = a.createBufferSource(),
    g = a.createGain()
  n.buffer = b
  n.playbackRate.value = q.rate
  n.connect(g).connect(out)
  const at = (t: number) => Math.max(0, now + t - from),
    off = Math.max(0, from - q.start),
    lv = (t: number) =>
      q.gain * Math.min(1, q.fadeIn ? (t - q.start) / q.fadeIn : 1, q.fadeOut ? (end - t) / q.fadeOut : 1),
    pts = [Math.max(from, q.start), q.start + q.fadeIn, end - q.fadeOut, end]
      .filter(t => t >= from && t >= q.start)
      .sort((x, y) => x - y)
  g.gain.setValueAtTime(Math.max(0, lv(pts[0])), at(pts[0]))
  for (const t of pts.slice(1)) g.gain.linearRampToValueAtTime(Math.max(0, lv(t)), at(t))
  n.start(at(q.start), q.trim + off * q.rate, (end - q.start - off) * q.rate)
  return n
}
export let stage: Stage | null = null
export const setStage = (s: Stage) => {
  stage = s
}
