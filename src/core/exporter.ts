import {
  AudioBufferSource,
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  MovOutputFormat,
  Output,
  StreamTarget,
  WebMOutputFormat,
  canEncodeVideo,
  canEncodeAudio,
  type VideoCodec,
} from 'mediabunny'
import { zip } from 'fflate'
import { GIFEncoder, applyPalette, quantize } from 'gifenc'
import { app, useApp } from './store'
import { schedule, soundtrack, stage } from './stage'
import { aborted, shootRealtime, shootStudio } from './frame'
import { drawOverlays } from './overlays'
import { prepareTextMaterials } from './textmat'
import { evalDoc, type Doc } from './doc'
import { ensureFont } from '../fonts'
import { library } from './media'
export type StillFormat = 'png' | 'jpeg' | 'webp'
export type VideoFormat = 'mp4' | 'hevc' | 'av1' | 'webm' | 'webm-alpha' | 'prores' | 'gif' | 'png-seq'
export const FORMATS: {
  id: VideoFormat
  name: string
  note: string
  ext: string
  codec?: VideoCodec
  alpha?: boolean
}[] = [
  { id: 'mp4', name: 'MP4, H.264', note: 'Plays everywhere', ext: 'mp4', codec: 'avc' },
  { id: 'hevc', name: 'MP4, H.265', note: 'Smaller, sharper', ext: 'mp4', codec: 'hevc' },
  { id: 'av1', name: 'MP4, AV1', note: 'Best size for the web', ext: 'mp4', codec: 'av1' },
  { id: 'webm', name: 'WebM, VP9', note: 'For web pages', ext: 'webm', codec: 'vp9' },
  {
    id: 'webm-alpha',
    name: 'WebM, transparent',
    note: 'Floats over a web page',
    ext: 'webm',
    codec: 'vp9',
    alpha: true,
  },
  { id: 'prores', name: 'ProRes 4444', note: 'For editing, keeps transparency', ext: 'mov', alpha: true },
  { id: 'png-seq', name: 'PNG frames', note: 'Zip of numbered images', ext: 'zip', alpha: true },
  { id: 'gif', name: 'GIF', note: 'Short loops only', ext: 'gif' },
]
export const QUALITY = [
  { id: 'draft', name: 'Draft', spp: 12, note: 'Quick check' },
  { id: 'good', name: 'Good', spp: 32, note: 'Fine for social' },
  { id: 'high', name: 'High', spp: 96, note: 'Clean at full size' },
  { id: 'max', name: 'Best', spp: 320, note: 'For print and hero images' },
] as const
export interface Job {
  kind: 'still' | 'video'
  w: number
  h: number
  engine: 'auto' | 'studio' | 'realtime'
  spp: number
  transparent: boolean
  still: StillFormat
  video: VideoFormat
  fps: number
  from: number
  to: number
  bitrate: number
  blur: boolean
  audio: boolean
  time: number
  signal?: AbortSignal
  onProgress?: (p: number, preview?: OffscreenCanvas) => void
  sink?: FileSystemWritableFileStream
}
export const isAlpha = (f: VideoFormat) => !!FORMATS.find(q => q.id === f)!.alpha
const even = (v: number) => Math.max(2, Math.round(v / 2) * 2)
/** Which renderer a moment needs in `auto` mode: Realtime handles glass now, so Studio only runs on shots that explicitly ask for it. */
export function shotEngineAt(d: Doc, t: number): 'studio' | 'realtime' {
  const s = d.shots?.find(q => t >= q.start - 1e-6 && t < q.end - 1e-6)
  return s?.engine ?? 'realtime'
}
/** One finished frame, layers included, on a 2D canvas. */
export class Shooter {
  out: OffscreenCanvas
  private gpu?: OffscreenCanvas
  private gctx?: GPUCanvasContext
  private lastStudioT = NaN
  constructor(
    private d: Doc,
    private j: Job
  ) {
    this.out = new OffscreenCanvas(j.w, j.h)
  }
  async shot(t: number, onSpp?: (n: number) => void, forceEngine?: 'studio' | 'realtime') {
    const S = stage!,
      { j, d } = this,
      eng = forceEngine ?? (j.engine === 'auto' ? shotEngineAt(d, t) : j.engine),
      useStudio = eng === 'studio' && !!S.pt
    const evald = evalDoc(d, t)
    await S.screens.update(evald, t, true, useStudio ? S.pt! : S.rt)
    await prepareTextMaterials(evald, j.w, j.h)
    const isVid = j.kind === 'video',
      shutter = isVid && j.blur ? d.motionBlur / j.fps : 0,
      stepDt = 1 / Math.max(1, j.fps),
      sameCut =
        isVid &&
        Number.isFinite(this.lastStudioT) &&
        Math.abs(t - this.lastStudioT - stepDt) < stepDt * 0.25 &&
        d.shots?.find(q => t >= q.start - 1e-6 && t < q.end - 1e-6) ===
          d.shots?.find(q => this.lastStudioT >= q.start - 1e-6 && this.lastStudioT < q.end - 1e-6)
    if (useStudio && !sameCut) S.pt!.resetTemporal()
    const o = {
      w: j.w,
      h: j.h,
      spp: useStudio && isVid && sameCut ? Math.max(8, Math.round(j.spp * 0.68)) : j.spp,
      transparent: j.transparent,
      seed: 1,
      grain: 1 + Math.round(t * d.fps),
      shutter,
      small: false,
      traceScale: useStudio && isVid && j.spp <= 32 && Math.max(j.w, j.h) >= 1280 ? 0.75 : 1,
      temporal: useStudio && isVid,
      signal: j.signal,
      onSpp,
    }
    let src: CanvasImageSource, f
    if (useStudio) {
      if (!this.gpu) {
        this.gpu = new OffscreenCanvas(j.w, j.h)
        this.gctx = this.gpu.getContext('webgpu') as unknown as GPUCanvasContext
        this.gctx.configure({
          device: S.pt!.dev,
          format: navigator.gpu.getPreferredCanvasFormat(),
          alphaMode: 'premultiplied',
        })
      }
      f = await shootStudio(S.pt!, d, S.screens.slots, S.bd, t, () => this.gctx!.getCurrentTexture(), o)
      this.lastStudioT = t
      src = this.gpu
    } else {
      f = shootRealtime(S.rt, d, S.screens.slots, S.bd, t, o)
      this.lastStudioT = NaN
      src = S.rtc
    }
    const g = this.out.getContext('2d', {
      willReadFrequently: j.kind === 'video' && ['prores', 'gif'].includes(j.video),
    })!
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, j.w, j.h)
    g.drawImage(src, 0, 0)
    if (evald.overlays.some(ov => !ov.hidden && ov.kind !== 'text3d' && !ov.behind && ov.start <= t && ov.end >= t))
      drawOverlays(g, evald, f, t, j.w, j.h, false, this.out)
    return this.out
  }
}
export async function mixAudio(d: Doc, from: number, to: number): Promise<AudioBuffer | null> {
  const list = soundtrack(d)
  if (!list.length) return null
  const a = new OfflineAudioContext(2, Math.ceil((to - from) * 48000), 48000)
  let any = false
  for (const q of list) {
    const b = await library.get(q.media)?.audioBuffer()
    if (b && schedule(a, a.destination, b, q, from, 0)) any = true
  }
  return any ? a.startRendering() : null
}
export async function runJob(j: Job, d: Doc = app().doc): Promise<Blob | null> {
  if (d.bg.kind === 'none' && d.set.kind === 'none' && (j.kind === 'still' ? j.still === 'jpeg' : !isAlpha(j.video))) {
    d = structuredClone(d)
    d.bg.kind = 'color'
    d.bg.c0 = '#ffffff'
  } // formats without transparency get white paper
  const S = stage!
  if (j.engine === 'studio' || j.engine === 'auto') {
    await S.studioUp
    if (j.engine === 'studio' && !S.pt)
      throw new Error(
        'The studio renderer needs WebGPU, which is not available here. Choose the realtime renderer to export.'
      )
  }
  await S.lock()
  useApp.setState({ exporting: true })
  S.screens.max = Math.max(1920, Math.min(2560, Math.max(j.w, j.h) * 1.25))
  S.screens.dirty()
  try {
    await Promise.all(d.overlays.map(o => ensureFont(o.font, o.weight, o.italic)))
    if (j.kind === 'still') {
      const s = new Shooter(d, j),
        c = await s.shot(j.time, p => j.onProgress?.(p))
      j.onProgress?.(1, c)
      return await c.convertToBlob({ type: 'image/' + j.still, quality: 0.95 })
    }
    j.w = even(j.w)
    j.h = even(j.h)
    if (!isAlpha(j.video)) j.transparent = false
    const F = FORMATS.find(q => q.id === j.video)!,
      n = Math.max(1, Math.round((j.to - j.from) * j.fps)),
      s = new Shooter(d, j),
      step = async (i: number) => {
        if (j.signal?.aborted) throw aborted()
        const c = await s.shot(j.from + i / j.fps, p => j.onProgress?.((i + p) / n))
        j.onProgress?.((i + 1) / n, c)
        return c
      }
    if (j.video === 'png-seq') {
      const files: Record<string, Uint8Array> = {}
      for (let i = 0; i < n; i++)
        files[`frame-${String(i + 1).padStart(4, '0')}.png`] = new Uint8Array(
          await (await (await step(i)).convertToBlob({ type: 'image/png' })).arrayBuffer()
        )
      return new Blob(
        [(await new Promise<Uint8Array>((ok, no) => zip(files, { level: 0 }, (e, b) => (e ? no(e) : ok(b))))) as any],
        { type: 'application/zip' }
      )
    }
    if (j.video === 'gif') {
      const g = GIFEncoder()
      let pal: number[][] | null = null
      for (let i = 0; i < n; i++) {
        const c = await step(i),
          px = c.getContext('2d')!.getImageData(0, 0, j.w, j.h).data
        pal = i % 10 === 0 || !pal ? quantize(px, 256) : pal
        dither(px, j.w, j.h)
        g.writeFrame(applyPalette(px, pal), j.w, j.h, { palette: pal, delay: Math.round(1000 / j.fps) })
      }
      g.finish()
      return new Blob([g.bytes() as any], { type: 'image/gif' })
    }
    const target = j.sink
        ? new StreamTarget(new WritableStream({ write: (c: any) => j.sink!.write(c), close: () => j.sink!.close() }), {
            chunked: true,
          })
        : new BufferTarget(),
      out = new Output({
        format:
          F.ext === 'webm'
            ? new WebMOutputFormat()
            : F.ext === 'mov'
              ? new MovOutputFormat({ fastStart: false })
              : new Mp4OutputFormat({ fastStart: j.sink ? false : 'in-memory' }),
        target,
      })
    const audio = j.audio ? await mixAudio(d, j.from, j.to) : null
    let as: AudioBufferSource | null = null
    if (audio) {
      const codec = F.ext === 'webm' ? ('opus' as const) : F.ext === 'mov' ? ('pcm-s16' as const) : ('aac' as const)
      if (
        codec === 'aac' &&
        !(await canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: audio.sampleRate, bitrate: 192000 }))
      )
        (await import('@mediabunny/aac-encoder')).registerAacEncoder()
      as = new AudioBufferSource({ codec, bitrate: 192000 } as any)
    }
    let put: (i: number, c: OffscreenCanvas) => Promise<void>,
      fin = async () => {}
    if (j.video === 'prores') {
      const { proresSource } = await import('./prores')
      const p = proresSource(j.w, j.h, j.fps)
      out.addVideoTrack(p.source, { frameRate: j.fps })
      put = (i, c) => p.add(c, i / j.fps, 1 / j.fps)
    } else {
      const hw = F.codec === 'avc' || F.codec === 'hevc' ? 'prefer-hardware' : 'no-preference'
      const v = new CanvasSource(s.out, {
        codec: F.codec!,
        bitrate: Math.round(j.bitrate * 1e6),
        keyFrameInterval: 2,
        alpha: F.alpha ? 'keep' : 'discard',
        hardwareAcceleration: hw,
        latencyMode: 'quality',
        contentHint: 'detail',
      } as any)
      out.addVideoTrack(v, { frameRate: j.fps })
      put = i => v.add(i / j.fps, 1 / j.fps)
      fin = async () => {
        v.close()
      }
    }
    if (as) out.addAudioTrack(as)
    await out.start()
    if (as) {
      await as.add(audio!)
      as.close()
    }
    try {
      for (let i = 0; i < n; i++) await put(i, await step(i))
      await fin()
      await out.finalize()
    } catch (e) {
      await out.cancel().catch(() => {})
      throw e
    }
    return j.sink
      ? null
      : new Blob([(target as BufferTarget).buffer!], {
          type: F.ext === 'webm' ? 'video/webm' : F.ext === 'mov' ? 'video/quicktime' : 'video/mp4',
        })
  } finally {
    S.unlock()
    useApp.setState({ exporting: false })
  }
}
/** Ordered dither, enough to hide GIF banding in backdrops. */
function dither(p: Uint8ClampedArray, w: number, h: number) {
  const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i += 4) {
      const d = (B[(y & 3) * 4 + (x & 3)] - 7.5) * 0.7
      p[i] += d
      p[i + 1] += d
      p[i + 2] += d
    }
}
/** What this browser can encode at this size. */
export async function usable(w: number, h: number): Promise<Set<VideoFormat>> {
  const o = new Set<VideoFormat>(['prores', 'png-seq', 'gif'])
  await Promise.all(
    FORMATS.map(async f => {
      if (
        f.codec &&
        (await canEncodeVideo(f.codec, { width: even(w), height: even(h), bitrate: 12e6 }).catch(() => false))
      )
        o.add(f.id)
    })
  )
  return o
}
export const suggestBitrate = (w: number, h: number, fps: number, f: VideoFormat) =>
  Math.max(2, Math.round((w * h * fps * (f === 'mp4' ? 0.2 : 0.13)) / 1e6))
export async function saveBlob(b: Blob, name: string) {
  const a = document.createElement('a'),
    u = URL.createObjectURL(b)
  a.href = u
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(u), 60000)
}
/** Seconds one export frame takes, measured on this scene. */
export const safeName = (s: string) => s.replace(/[^\p{L}\p{N} ._-]+/gu, '').trim() || 'plinth'
