import { create } from 'zustand'
import type { Doc, Key } from './doc'
import { getProp } from './doc'
import { writeKeys, type Move } from './moves'
import { db } from './store'
/** Moves people save from their own keyframes. Values are kept relative to the last key, so a saved move ends on whatever pose it is given. */
type Rel = 'offset' | 'ratio' | 'exact'
export interface OwnMove {
  id: string
  name: string
  for: Move['for']
  dur: number
  tracks: Record<string, { rel: Rel; keys: Key[] }>
}
export const useOwn = create<{ list: OwnMove[] }>(() => ({ list: [] }))
export const loadOwn = async () => useOwn.setState({ list: (await db.get('kv', 'moves'))?.v ?? [] })
const store = (list: OwnMove[]) => {
  useOwn.setState({ list })
  return db.put('kv', { id: 'moves', v: list })
}
export const prefix = (f: Move['for'], id: string) => (f === 'cam' ? 'cam/' : f === 'light' ? 'rig/' : `dev:${id}/`)
export const animated = (d: Doc, f: Move['for'], id: string) =>
  Object.keys(d.tracks).filter(p => p.startsWith(prefix(f, id)) && d.tracks[p].length > 1)
const relOf = (k: string, v: unknown): Rel =>
  typeof v !== 'number' || /^(screens|params)\/|^explode$|^fstop$/.test(k)
    ? 'exact'
    : /^(dist|focal|scale|intensity)$/.test(k) && v > 0
      ? 'ratio'
      : 'offset'
export function capture(d: Doc, f: Move['for'], id: string, name: string) {
  const ps = animated(d, f, id)
  if (!ps.length) return
  const all = ps.flatMap(p => d.tracks[p].map(k => k.t)),
    a = Math.min(...all),
    b = Math.max(...all),
    tracks: OwnMove['tracks'] = {}
  for (const p of ps) {
    const k = d.tracks[p],
      end = k[k.length - 1].v,
      s = p.slice(prefix(f, id).length),
      rel = relOf(s, end)
    tracks[s] = {
      rel,
      keys: k.map(q => ({
        ...q,
        t: +(q.t - a).toFixed(3),
        v: rel === 'offset' ? Number(q.v) - Number(end) : rel === 'ratio' ? Number(q.v) / Number(end) : q.v,
      })),
    }
  }
  return store([
    ...useOwn.getState().list,
    { id: Math.random().toString(36).slice(2, 9), name, for: f, dur: +(b - a).toFixed(3), tracks },
  ])
}
export const forget = (id: string) => store(useOwn.getState().list.filter(m => m.id !== id))
export function runOwn(d: Doc, m: OwnMove, id: string, t: number, now: Doc) {
  for (const [s, { rel, keys }] of Object.entries(m.tracks)) {
    const p = prefix(m.for, id) + s,
      v = Number(getProp(now, p)) || 0
    writeKeys(
      d,
      p,
      keys.map(k => ({
        ...k,
        t: +(t + k.t).toFixed(3),
        v: rel === 'offset' ? v + Number(k.v) : rel === 'ratio' ? v * Number(k.v) : k.v,
      }))
    )
  }
}
