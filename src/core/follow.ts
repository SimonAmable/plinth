import type { Doc } from './doc'
import { paramAt } from './fx'
/**
 * A number that moves by itself: with the beat, the loudness of the music, a steady pulse or a slow drift.
 * It adds to whatever the value already is, keyframes included, and depends only on time, so any frame can be drawn on its own.
 */
export interface Follow {
  path: string
  by: 'beat' | 'music' | 'pulse' | 'drift'
  /** added at the strongest moment; negative dips */ amount: number
  /** pulse: swings a second. drift: speed, 1 is calm. beat: beats a minute when there is no music */ rate?: number
  /** beat: act on every nth one */ every?: number
  /** beat: seconds to fall back */ fall?: number
  /** seconds between which it acts; it eases in and out at both ends */ from?: number
  to?: number
}
export const FOLLOW: Record<Follow['by'], { name: string; note: string }> = {
  beat: {
    name: 'The beat',
    note: 'jumps on every beat of the music and falls back; with `rate` it keeps its own tempo',
  },
  music: { name: 'The music', note: 'rises and falls with how loud the music is' },
  pulse: { name: 'A steady pulse', note: 'swings up and back `rate` times a second' },
  drift: { name: 'A slow drift', note: 'wanders gently, never repeating' },
}
/** What was heard in the sound of a project: beats in seconds and loudness 0 to 1, `rate` values a second. */
export interface Heard {
  beats: number[]
  level: number[]
  rate: number
}
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)),
  soft = (x: number) => {
    const q = clamp(x)
    return q * q * (3 - 2 * q)
  }
/** -1..1 for drift, 0..1 for the rest. */
export function followAt(f: Follow, t: number, heard?: Heard): number {
  const a = f.from ?? -1e9,
    b = f.to ?? 1e9,
    edge = Math.min(0.4, (b - a) / 4),
    gate = (f.from === undefined ? 1 : soft((t - a) / edge)) * (f.to === undefined ? 1 : soft((b - t) / edge))
  if (gate <= 0) return 0
  if (f.by === 'pulse') return gate * (0.5 - 0.5 * Math.cos(2 * Math.PI * (f.rate ?? 0.5) * (t - (f.from ?? 0))))
  if (f.by === 'drift') {
    let s = 0
    for (const c of f.path) s = (s * 31 + c.charCodeAt(0)) % 997
    const r = t * (f.rate ?? 1)
    return (
      gate * (0.55 * Math.sin(r * 1.13 + s) + 0.3 * Math.sin(r * 2.31 + s * 1.7) + 0.15 * Math.sin(r * 4.07 + s * 2.9))
    )
  }
  if (f.by === 'music') {
    const l = heard?.level
    if (!l?.length) return 0
    const x = clamp(t * heard!.rate, 0, l.length - 1),
      i = Math.floor(x)
    return gate * (l[i] + ((l[i + 1] ?? l[i]) - l[i]) * (x - i))
  }
  const every = Math.max(1, Math.round(f.every ?? 1)),
    fall = Math.max(0.03, f.fall ?? 0.28),
    hit = (at: number) => {
      const q = t - at
      return q < 0 ? 0 : Math.min(1, q / 0.035) * Math.exp(-Math.max(0, q - 0.035) / fall)
    }
  if (f.rate) {
    const gap = (60 / f.rate) * every,
      o = f.from ?? 0
    return t < o ? 0 : gate * hit(o + Math.floor((t - o) / gap) * gap)
  }
  const bs = heard?.beats ?? []
  let last = -1
  for (let i = 0; i < bs.length && bs[i] <= t; i++) if (i % every === 0) last = i
  return last < 0 ? 0 : gate * hit(bs[last])
}
/** `base` with everything that follows `path` added, kept inside the range of that setting. */
export function following(f: Follow, base: number, t: number, heard?: Heard) {
  const p = paramAt(f.path),
    v = base + f.amount * followAt(f, t, heard)
  return clamp(v, p?.min ?? -1e9, p?.max ?? 1e9)
}
export const needsSound = (d: Doc) => (d.follow ?? []).some(f => f.by === 'music' || (f.by === 'beat' && !f.rate))
/** Make a project that follows its sound ready to play. Throws without sound; returns a remark when the beat is unclear. */
export async function listen(d: Doc): Promise<string | undefined> {
  if (!needsSound(d)) return
  const h = await hear(d)
  if (!h) throw new Error('There is no sound in the project to follow.')
  d.heard = h
  if (d.follow!.some(f => f.by === 'beat' && !f.rate) && h.beats.length < 2)
    return 'No clear beat was found in the music. Give the beat its own rate instead.'
}
/** Listen to the sound of a project once and write down what was heard. Returns null when there is nothing to hear. */
export async function hear(d: Doc): Promise<Heard | null> {
  const [{ library }, { findBeats }] = await Promise.all([import('./media'), import('./palette')]),
    rate = 30,
    sum = new Float32Array(Math.ceil(d.duration * rate) + 1),
    beats: number[] = []
  let any = false
  for (const a of d.audio) {
    const b = await library.get(a.media)?.audioBuffer()
    if (!b) continue
    any = true
    const x = b.getChannelData(0),
      end = Math.min(a.dur, b.duration - a.trim)
    for (const q of findBeats(b)) if (q >= a.trim && q < a.trim + end) beats.push(+(q - a.trim + a.start).toFixed(3))
    for (let i = 0; i < sum.length; i++) {
      const t = i / rate - a.start
      if (t < 0 || t > end) continue
      const c = Math.floor((t + a.trim) * b.sampleRate),
        r = Math.floor(b.sampleRate * 0.035)
      let e = 0,
        k = 0
      for (let j = Math.max(0, c - r); j < Math.min(x.length, c + r); j += 3, k++) e += x[j] * x[j]
      sum[i] += Math.sqrt(e / Math.max(1, k)) * a.gain
    }
  }
  if (!any) return null
  const s = [...sum].sort((p, q) => p - q),
    lo = s[Math.floor(s.length * 0.1)],
    hi = Math.max(lo + 1e-4, s[Math.floor(s.length * 0.97)])
  // quick to rise, slower to fall, the way a meter reads
  let v = 0
  const level = Array.from(sum, q => {
    const u = clamp((q - lo) / (hi - lo))
    v += (u - v) * (u > v ? 0.7 : 0.22)
    return +v.toFixed(3)
  })
  return { beats: beats.sort((p, q) => p - q), level, rate }
}
