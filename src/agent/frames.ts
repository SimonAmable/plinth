import {
  AudioBufferSource,
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  WebMOutputFormat,
  canEncodeAudio,
} from 'mediabunny'
import { evalDoc, type Doc } from '../core/doc'
import { FORMATS, mixAudio, Shooter } from '../core/exporter'
import { app } from '../core/store'
import { stage } from '../core/stage'
import { ensureFont } from '../fonts'
/** Long Studio renders keep every finished frame on disk. A frame is named after everything that shapes it, so edits only cost the frames they touch. */
export const LOOK_VERSION = 7
function hash(s: string) {
  let a = 0xdeadbeef,
    b = 0x41c6ce57
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    a = Math.imul(a ^ c, 2654435761)
    b = Math.imul(b ^ c, 1597334677)
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36)
}
export function frameKey(d: Doc, t: number, o: { w: number; h: number; spp: number; fps: number; engine: string }) {
  const r = (v: number) => +v.toFixed(4),
    at = (q: number) => {
      const e = evalDoc(d, q)
      return {
        w: e.w,
        h: e.h,
        cam: e.cam,
        rig: { ...e.rig, lights: e.rig.lights.filter(l => l.on) },
        set: e.set,
        bg: e.bg,
        sh: e.shadow,
        ex: e.exposure,
        g: e.grade,
        dev: e.devices
          .filter(v => !v.hidden)
          .map(v => ({
            ...v,
            screens: Object.values(v.screens).map(s => {
              const past = s.clips.filter(c => c.start <= t + 1e-6),
                live = past.slice(-2)
              return { ...s, clips: live.map(c => ({ ...c, id: 0, start: r(t - c.start) })) }
            }),
          })),
        ov: e.overlays
          .filter(l => !l.hidden && l.start <= t && l.end >= t)
          .map(l => ({ ...l, start: r(t - l.start), end: r(l.end - t) })),
        hand:
          e.cam.hand ||
          // moves by itself: a drifting wallpaper, a film behind the scene
          (e.bg.kind === 'paper' && e.bg.speed) ||
          e.bg.kind === 'image' ||
          e.devices.some(v => !v.hidden && Object.values(v.screens).some(s => s.melt && s.meltFlow))
            ? r(t)
            : 0,
      }
    }
  return (
    hash(
      JSON.stringify([LOOK_VERSION, o.w, o.h, o.spp, o.engine, at(t), at(t + d.motionBlur / o.fps)], (_, v) =>
        typeof v === 'number' ? +v.toFixed(5) : v
      )
    ) +
    '-' +
    (Math.round(t * o.fps) % 97)
  )
}
/** What a frame needs. Realtime handles crystal/frosted glass now, so `auto` uses Studio only on shots that explicitly ask for it. */
export function engineAt(d: Doc, t: number): 'studio' | 'realtime' {
  const s = d.shots?.find(q => t >= q.start - 1e-6 && t < q.end - 1e-6)
  return s?.engine ?? 'realtime'
}
let shooter: { d: Doc; k: string; s: Shooter } | null = null
/** One frame as a lossless picture. */
export async function frameBlob(j: {
  t: number
  w: number
  h: number
  spp: number
  fps: number
  engine: 'studio' | 'realtime'
  onProgress?: (p: number) => void
}) {
  const S = stage!,
    d = app().doc,
    k = [j.w, j.h, j.spp, j.engine, j.fps].join()
  await S.studioUp
  if (j.engine === 'studio' && !S.pt)
    throw new Error('Studio needs WebGPU, which this computer does not offer. Use --engine realtime.')
  if (!S.locked) await S.lock()
  else S.unlockLater(60000)
  S.screens.max = Math.max(1920, Math.min(2560, Math.max(j.w, j.h) * 1.25))
  try {
    if (shooter?.d !== d || shooter.k !== k) {
      S.screens.dirty()
      await Promise.all(d.overlays.map(o => ensureFont(o.font, o.weight, o.italic)))
      shooter = {
        d,
        k,
        s: new Shooter(d, { kind: 'video', blur: true, transparent: false, video: 'mp4', ...j } as any),
      }
    }
    return await (await shooter.s.shot(j.t)).convertToBlob({ type: 'image/png' })
  } finally {
    S.unlockLater(4000)
  }
}
/** Finished frames (cached Studio URLs and/or live Realtime timestamps) plus the soundtrack, as one file. */
export async function encodeFrames(j: {
  urls?: string[]
  items?: ({ url: string } | { t: number; spp: number })[]
  w: number
  h: number
  fps: number
  from: number
  video: string
  bitrate: number
  /** leave the project's own sound out */ silent?: boolean
  onProgress?: (p: number) => void
}) {
  const items = j.items ?? (j.urls ?? []).map(url => ({ url })),
    F = FORMATS.find(f => f.id === j.video)!,
    target = new BufferTarget(),
    out = new Output({
      format: F.ext === 'webm' ? new WebMOutputFormat() : new Mp4OutputFormat({ fastStart: 'in-memory' }),
      target,
    }),
    c = new OffscreenCanvas(j.w, j.h),
    g = c.getContext('2d')!,
    v = new CanvasSource(c, {
      codec: F.codec!,
      bitrate: Math.round(j.bitrate * 1e6),
      keyFrameInterval: 2,
      hardwareAcceleration: F.codec === 'avc' || F.codec === 'hevc' ? 'prefer-hardware' : 'no-preference',
      latencyMode: 'quality',
      contentHint: 'detail',
    } as any)
  out.addVideoTrack(v, { frameRate: j.fps })
  const d = app().doc,
    audio = j.silent ? null : await mixAudio(d, j.from, j.from + items.length / j.fps)
  let as: AudioBufferSource | null = null
  if (audio) {
    const codec = F.ext === 'webm' ? ('opus' as const) : ('aac' as const)
    if (
      codec === 'aac' &&
      !(await canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: audio.sampleRate, bitrate: 192000 }))
    )
      (await import('@mediabunny/aac-encoder')).registerAacEncoder()
    as = new AudioBufferSource({ codec, bitrate: 192000 })
    out.addAudioTrack(as)
  }
  const hasLive = items.some(it => 't' in it)
  const S = stage!
  let rtShooter: Shooter | null = null
  if (hasLive) {
    if (!S.locked) await S.lock()
    S.screens.max = Math.max(1920, Math.min(2560, Math.max(j.w, j.h) * 1.25))
    S.screens.dirty()
    await Promise.all(d.overlays.map(o => ensureFont(o.font, o.weight, o.italic)))
    rtShooter = new Shooter(d, {
      kind: 'video',
      w: j.w,
      h: j.h,
      engine: 'realtime',
      spp: 4,
      transparent: false,
      still: 'png',
      video: j.video as any,
      fps: j.fps,
      from: j.from,
      to: j.from + items.length / j.fps,
      bitrate: j.bitrate,
      blur: true,
      audio: false,
      time: j.from,
    })
  }
  await out.start()
  if (as) {
    await as.add(audio!)
    as.close()
  }
  try {
    for (let i = 0; i < items.length; i++) {
      const it = items[i]
      if ('url' in it) {
        const b = await createImageBitmap(await (await fetch(it.url)).blob())
        g.drawImage(b, 0, 0)
        b.close()
      } else {
        const pic = await rtShooter!.shot(it.t, undefined, 'realtime')
        g.drawImage(pic, 0, 0)
      }
      await v.add(i / j.fps, 1 / j.fps)
      j.onProgress?.((i + 1) / items.length)
    }
    v.close()
    await out.finalize()
  } finally {
    if (hasLive) S.unlock()
  }
  return new Blob([target.buffer!], { type: F.ext === 'webm' ? 'video/webm' : 'video/mp4' })
}
