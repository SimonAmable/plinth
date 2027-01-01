import type { Doc } from './doc'
import { evalDoc } from './doc'
import { compose, type Frame } from './compose'
import { drawOverlays, type Box } from './overlays'
import { library, picture } from './media'
import { drawPano, drawPaper, drawPicture } from './backdrop'
import { panos } from './hdr'
import { paintBackdrop, type Raster } from '../engine/rt/raster'
import type { PathTracer } from '../engine/pt/tracer'
/** Photos, wallpapers, the surroundings and layers that sit behind the device are flattened into one picture both renderers use. */
export class BackdropImage {
  private c?: OffscreenCanvas
  private bc?: OffscreenCanvas
  private key = ''
  private bKey = ''
  private targets: { setBackdropImage(c: any): void; setBehindImage?(c: OffscreenCanvas | null): void }[] = []
  add(t: { setBackdropImage(c: any): void; setBehindImage?(c: OffscreenCanvas | null): void }) {
    this.targets.push(t)
    this.key = ''
    this.bKey = ''
  }
  /** `end` is the frame at the moment the shutter closes: the surroundings smear with the camera. */
  apply(d: Doc, f: Frame, t: number, W: number, H: number, end?: Frame) {
    const hasBehind = d.overlays.some(
        o => o.behind && !o.hidden && (o.kind === 'text' || o.kind === 'image' || o.kind === 'shape')
      ),
      behind = d.set.kind === 'none' && hasBehind,
      setBehind = d.set.kind !== 'none' && hasBehind,
      kind = f.bg.kind,
      img = kind === 'image' ? picture(d.bg.media) : null,
      pano = kind === 'env' ? panos.get(d.rig.envMedia!) : undefined,
      paper = kind === 'paper'
    if (kind === 'env' || paper || (kind === 'image' && !img)) f.bg = { ...f.bg, kind: 'color' }
    if (setBehind) {
      const s = Math.min(1, 2048 / Math.max(W, H)),
        bw = Math.max(2, Math.round(W * s)),
        bh = Math.max(2, Math.round(H * s)),
        bk = JSON.stringify([bw, bh, d.overlays.filter(o => o.behind), t, document.fonts.status])
      if (bk !== this.bKey) {
        this.bKey = bk
        if (!this.bc || this.bc.width !== bw || this.bc.height !== bh) this.bc = new OffscreenCanvas(bw, bh)
        const bg = this.bc.getContext('2d')!
        bg.clearRect(0, 0, bw, bh)
        drawOverlays(bg, d, f, t, bw, bh, true)
        for (const q of this.targets) q.setBehindImage?.(this.bc)
      }
    } else if (this.bKey !== '') {
      this.bKey = ''
      for (const q of this.targets) q.setBehindImage?.(null)
    }
    if (!behind && !img && !pano && !paper) return
    if (f.bg.transparent && !behind) return
    const s = Math.min(1, 4096 / Math.max(W, H)),
      w = Math.max(2, Math.round(W * s)),
      h = Math.max(2, Math.round(H * s)),
      key = JSON.stringify([
        d.bg,
        w,
        h,
        f.bg.transparent,
        behind ? d.overlays.filter(o => o.behind) : 0,
        behind || (img && library.get(d.bg.media ?? '')?.meta.kind === 'video') || (paper && d.bg.speed) ? t : 0,
        img?.width,
        pano && [d.rig.envMedia, f.scene.env.rotation, f.cam, end?.cam],
        behind && document.fonts.status,
      ])
    if (key !== this.key) {
      this.key = key
      if (!this.c || this.c.width !== w || this.c.height !== h) this.c = new OffscreenCanvas(w, h)
      const g = this.c.getContext('2d')!
      paintBackdrop(g, w, h, kind === 'image' ? { ...f.bg, kind: 'color' } : f.bg, null)
      if (img) drawPicture(g, w, h, img, f.bg)
      const b = d.bg,
        gl = pano
          ? drawPano(w, h, pano, f.scene.env.rotation, f.bg, f.cam, end?.cam)
          : paper
            ? drawPaper(w, h, {
                style: b.style ?? 'silk',
                c: [b.c0, b.c1, b.c2, b.c3],
                detail: b.detail ?? 0.5,
                zoom: b.zoom ?? 1,
                angle: b.angle,
                ox: b.ox ?? 0,
                oy: b.oy ?? 0,
                grain: b.grain ?? 0.06,
                t: t * (b.speed ?? 0),
              })
            : null
      // the lens of a place blurs by itself; a wallpaper is a picture like any other
      if (gl && paper) drawPicture(g, w, h, gl as OffscreenCanvas, { ...f.bg, fit: 'cover', zoom: 1, ox: 0, oy: 0 })
      else if (gl) g.drawImage(gl, 0, 0)
      if (behind) drawOverlays(g, d, f, t, w, h, true, this.c)
      for (const q of this.targets) q.setBackdropImage(this.c)
    }
    f.bg = { ...f.bg, kind: 'image', blur: 0, fit: 'cover', zoom: 1, ox: 0, oy: 0, sat: 1, dim: 1 }
  }
}
export const moving = (a: Frame, b: Frame) => {
  const c = a.cam,
    d = b.cam
  if (
    c.pos.some((v, i) => Math.abs(v - d.pos[i]) > 1e-5) ||
    c.x.some((v, i) => Math.abs(v - d.x[i]) > 1e-6) ||
    c.fovY !== d.fovY ||
    c.focus !== d.focus
  )
    return true
  return a.scene.instances.some((q, i) => {
    const r = b.scene.instances[i]
    return !r || q.matrix.some((v, k) => Math.abs(v - r.matrix[k]) > 1e-5)
  })
}
/** Realtime blur is a stack of lens positions, so a wide blur needs more of them or the copies show. */
export function lensPasses(f: Frame, h: number, base: number, cap = 112) {
  const c = f.cam,
    d = Math.hypot(...f.center.map((v, i) => v - c.pos[i])),
    near = Math.max(d * 0.3, d - f.radius * 0.9),
    px = ((c.aperture * 2 * Math.abs(c.focus - near)) / near / (2 * c.focus * Math.tan(c.fovY / 2))) * h
  return base <= 12 ? base : Math.max(base, Math.min(cap, Math.ceil(px * 1.6)))
}
/** Longest streak, in pixels, that any device corner draws while the shutter is open. */
function streak(a: Frame, b: Frame, w: number, h: number) {
  const px = (f: Frame, m: ArrayLike<number>, p: number[]) => {
    const c = f.cam,
      q = [0, 1, 2].map(i => m[i] * p[0] + m[4 + i] * p[1] + m[8 + i] * p[2] + m[12 + i] - c.pos[i]),
      dot = (v: number[]) => v[0] * q[0] + v[1] * q[1] + v[2] * q[2],
      z = Math.max(0.5, dot(c.z)),
      t = Math.tan(c.fovY / 2)
    return [((dot(c.x) / z / t) * h) / 2, ((dot(c.y) / z / t) * h) / 2]
  }
  let most = 0
  const other = new Map(b.scene.instances.filter(i => i.id).map(i => [i.id! + i.mesh.pos.length, i]))
  for (const i of a.scene.instances) {
    const j = i.id ? other.get(i.id + i.mesh.pos.length) : undefined
    if (!j || i.materials[0].halo) continue
    const P = i.mesh.pos,
      n = P.length / 3,
      st = Math.max(1, (n / 24) | 0)
    for (let k = 0; k < n; k += st) {
      const p = [P[k * 3], P[k * 3 + 1], P[k * 3 + 2]],
        u = px(a, i.matrix, p),
        v = px(b, j.matrix, p)
      most = Math.max(most, Math.hypot(u[0] - v[0], u[1] - v[1]))
    }
  }
  return Math.min(most, Math.hypot(w, h))
}
export interface ShotOpts {
  w: number
  h: number
  spp: number
  transparent?: boolean
  seed?: number
  /** Film grain pattern, new for every frame */ grain?: number
  shutter?: number
  small?: boolean
  denoise?: boolean
  /** Fraction of output size to trace at in Studio video (e.g. 0.75), upscaled cleanly before 2D overlays. */ traceScale?: number
  /** Previous frame camera/time for temporal reprojection in Studio video. */ temporal?: boolean
  signal?: AbortSignal
  onSpp?: (n: number) => void
}
export const aborted = () => new DOMException('Cancelled', 'AbortError')
/** Path traced frame into `target`. Large frames are traced in overlapping tiles. */
export async function shootStudio(
  pt: PathTracer,
  doc: Doc,
  slots: Map<string, number>,
  bd: BackdropImage,
  t: number,
  target: (w: number, h: number) => GPUTexture,
  o: ShotOpts
): Promise<Frame> {
  const f = compose(doc, evalDoc(doc, t), slots, { transparent: o.transparent }),
    e = evalDoc(doc, t)
  const sh = o.shutter ?? 0,
    end = sh > 0 ? compose(doc, evalDoc(doc, t + sh), slots, { transparent: o.transparent }) : f,
    blur = sh > 0 && moving(f, end)
  bd.apply(e, f, t, o.w, o.h, blur ? end : undefined)
  const steps = blur ? Math.min(o.spp, 16) : 1
  const sc = o.traceScale && o.traceScale < 0.99 ? o.traceScale : 1,
    rw = Math.max(16, Math.round((o.w * sc) / 2) * 2),
    rh = Math.max(16, Math.round((o.h * sc) / 2) * 2)
  const max = 2048,
    pad = 40,
    nx = Math.ceil(rw / (rw > max ? max - pad * 2 : max)),
    ny = Math.ceil(rh / (rh > max ? max - pad * 2 : max)),
    cw = Math.ceil(rw / nx),
    ch = Math.ceil(rh / ny),
    tw = nx > 1 ? Math.min(rw, Math.ceil((cw + pad * 2) / 16) * 16) : rw,
    th = ny > 1 ? Math.min(rh, Math.ceil((ch + pad * 2) / 16) * 16) : rh
  let n = 0
  const total = nx * ny * o.spp
  pt.seed = o.seed ?? 1
  pt.maxBounces = o.spp <= 32 ? 6 : 8
  for (let y = 0; y < ny; y++)
    for (let x = 0; x < nx; x++) {
      const x0 = x * cw,
        y0 = y * ch,
        wx = Math.min(Math.max(0, x0 - pad), rw - tw),
        wy = Math.min(Math.max(0, y0 - pad), rh - th)
      pt.resize({ w: rw, h: rh }, { x: wx, y: wy, w: tw, h: th })
      pt.setScene(f.scene)
      pt.setCamera(f.cam)
      for (let i = 0; i < o.spp; i++) {
        if (blur && (i === 0 || Math.floor((i * steps) / o.spp) !== Math.floor(((i - 1) * steps) / o.spp))) {
          const u = (Math.floor((i * steps) / o.spp) + 0.5) / steps,
            g = compose(doc, evalDoc(doc, t + sh * u), slots, { transparent: o.transparent })
          pt.setScene(g.scene, i > 0)
          pt.setCamera(g.cam, i > 0)
        }
        pt.sample(1 << 20)
        n++
        if (i % 4 === 3) {
          await pt.done()
          if (o.signal?.aborted) throw aborted()
          o.onSpp?.(n / total)
        }
      }
      await pt.done()
      if (o.temporal && nx === 1 && ny === 1) pt.reproject(f.cam)
      if (o.denoise !== false) await pt.denoise({ throughput: true, small: o.small })
      pt.composite(
        f.bg,
        f.exposure,
        f.grade.tone,
        { x: x0 - wx, y: y0 - wy, w: Math.min(cw, rw - x0), h: Math.min(ch, rh - y0) },
        x === 0 && y === 0
      )
    }
  pt.finish(target(o.w, o.h), f.grade, !!f.bg.transparent, o.grain ?? o.seed ?? 1)
  return f
}
export function shootRealtime(
  r: Raster,
  doc: Doc,
  slots: Map<string, number>,
  bd: BackdropImage,
  t: number,
  o: ShotOpts
): Frame {
  const e = evalDoc(doc, t),
    mk = (q: number) => compose(doc, evalDoc(doc, q), slots, { transparent: o.transparent }),
    f = mk(t)
  const sh = o.shutter ?? 0,
    end = sh > 0 ? mk(t + sh) : f,
    blur = sh > 0 && moving(f, end),
    // Single-pass GPU pipeline handles 4xMSAA, analytical softboxes, crystal glass, velocity motion blur & bokeh DoF.
    // Only high-SPP hero stills use light multi-pass supersampling.
    n = !sh && o.spp >= 64 ? Math.min(8, Math.max(4, Math.round(o.spp / 16))) : 1
  bd.apply(e, f, t, o.w, o.h, blur ? end : undefined)
  r.render(
    f,
    o.w,
    o.h,
    n,
    blur
      ? u => {
          const g = mk(t + sh * u)
          g.bg = f.bg
          return g
        }
      : undefined,
    o.grain ?? o.seed ?? 1
  )
  return f
}
export type { Box }
