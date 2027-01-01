import { getProp, resolvePath, uid, type Block, type Doc, type Key } from './doc'
import { EASES, type Ease } from './ease'
import { moveById, runMove, type Move } from './moves'
/** Motion as blocks. A block is only a frame round ordinary keyframes: stretching, reversing or strengthening it rewrites those keys, so hand edits survive. */
const E = 0.006
/** Lengths and lens values scale by ratio, or a stronger zoom would pass through zero. */
const RATIO = /\/(dist|focal|fstop|scale)$/
const endOf = (b: Block) => b.t + b.dur
const inside = (b: Block, k: Key) => k.t >= b.t - E && k.t <= endOf(b) + E
const num = (v: unknown): v is number => typeof v === 'number'
/** Still framed by its keys. Deleting or dragging single keyframes can leave a block behind; it then falls back to loose keys. */
const whole = (d: Doc, b: Block) =>
  b.paths.some(p => d.tracks[p]?.some(k => Math.abs(k.t - b.t) < E)) &&
  b.paths.some(p => d.tracks[p]?.some(k => Math.abs(k.t - endOf(b)) < E))

/** Every block of one object: the named ones, and one for each stretch where loose keyframes move something. */
export function blocksOf(d: Doc, on: string): Block[] {
  const own = (d.blocks ?? []).filter(b => b.on === on && whole(d, b)),
    free: { a: number; b: number; paths: Set<string> }[] = []
  for (const p in d.tracks) {
    if (!p.startsWith(on + '/')) continue
    const k = d.tracks[p]
    for (let i = 0; i + 1 < k.length; i++) {
      const a = k[i],
        b = k[i + 1]
      if (a.v === b.v || a.e === 'hold' || b.t - a.t < 0.02) continue
      if (own.some(q => q.paths.includes(p) && a.t >= q.t - E && b.t <= endOf(q) + E)) continue
      free.push({ a: a.t, b: b.t, paths: new Set([p]) })
    }
  }
  free.sort((x, y) => x.a - y.a)
  const out: typeof free = []
  for (const f of free) {
    const l = out[out.length - 1]
    if (l && f.a < l.b - E) {
      l.b = Math.max(l.b, f.b)
      f.paths.forEach(p => l.paths.add(p))
    } else out.push(f)
  }
  return [
    ...own,
    ...out.map(f => ({
      id: `~${on}:${f.a.toFixed(3)}`,
      name: on === 'cam' ? 'Camera' : 'Move',
      on,
      t: f.a,
      dur: f.b - f.a,
      amount: 1,
      paths: [...f.paths],
    })),
  ].sort((x, y) => x.t - y.t)
}
export const findBlock = (d: Doc, id: string) => {
  const own = d.blocks?.find(b => b.id === id)
  if (own) return whole(d, own) ? own : undefined
  return id[0] === '~' ? blocksOf(d, id.slice(1, id.lastIndexOf(':'))).find(b => b.id === id) : undefined
}
/** Loose keys become a named block the moment they are edited as one. */
export function own(d: Doc, b: Block): Block {
  const l = (d.blocks ??= []),
    q = l.find(x => x.id === b.id)
  if (q) return q
  const n = { ...structuredClone(b), id: uid() }
  l.push(n)
  return n
}
/** Free time round a block: up to where the next one on the same properties begins. */
export function room(d: Doc, b: Block): [number, number] {
  let lo = 0,
    hi = Infinity
  for (const q of blocksOf(d, b.on)) {
    if (q.id === b.id || !q.paths.some(p => b.paths.includes(p))) continue
    if (endOf(q) <= b.t + E) lo = Math.max(lo, endOf(q))
    if (q.t >= endOf(b) - E) hi = Math.min(hi, q.t)
  }
  return [lo, hi]
}
export function retime(d: Doc, b: Block, t: number, dur: number) {
  const k = dur / b.dur
  for (const p of b.paths) {
    const all = d.tracks[p] ?? [],
      mine = all.filter(q => inside(b, q)),
      rest = all.filter(q => !inside(b, q))
    if (!mine.length) continue
    // a neighbour that ran into this block still needs the key they shared
    const before = rest.filter(q => q.t < b.t).pop(),
      after = rest.find(q => q.t > endOf(b)),
      first = mine[0],
      last = mine[mine.length - 1]
    if (before && before.v !== first.v && before.e !== 'hold') rest.push({ ...first, e: 'hold' })
    if (after && after.v !== last.v && last.e !== 'hold') rest.push({ ...last })
    const now = mine.map(q => ({ ...q, t: +(t + (q.t - b.t) * k).toFixed(4) })),
      a = now[0].t,
      z = now[now.length - 1].t
    d.tracks[p] = [
      ...rest
        .filter(q => q.t < a + E || q.t > z - E)
        .flatMap(q =>
          Math.abs(q.t - a) < E
            ? q.v === now[0].v
              ? []
              : [{ ...q, t: +(a - 0.002).toFixed(4), e: 'hold' as Ease }]
            : Math.abs(q.t - z) < E
              ? q.v === now[now.length - 1].v
                ? []
                : [{ ...q, t: +(z + 0.002).toFixed(4) }]
              : [q]
        ),
      ...now,
    ].sort((x, y) => x.t - y.t)
  }
  b.t = +t.toFixed(4)
  b.dur = +dur.toFixed(4)
}
/** 1 is the move as designed. The pose it rests on stays put; the distance travelled to or from it grows. */
export function strengthen(d: Doc, b: Block, amount: number) {
  const k = amount / b.amount
  for (const p of b.paths) {
    const mine = (d.tracks[p] ?? []).filter(q => inside(b, q)),
      a = mine[b.back ? 0 : mine.length - 1]?.v
    if (!num(a)) continue
    for (const q of mine)
      if (num(q.v)) q.v = +(RATIO.test(p) && a > 0 && q.v > 0 ? a * (q.v / a) ** k : a + (q.v - a) * k).toFixed(4)
  }
  b.amount = amount
}
const flipEase = (e?: Ease): Ease | undefined => {
  if (e === undefined) return undefined
  const b = Array.isArray(e) ? e : e === 'flow' || e === 'run' || e === 'hold' ? null : EASES[e]?.b
  return b ? ([1 - b[2], 1 - b[3], 1 - b[0], 1 - b[1]].map(v => +v.toFixed(3)) as Ease) : e === 'spring' ? 'smooth' : e
}
export function reverse(d: Doc, b: Block) {
  for (const p of b.paths) {
    const all = d.tracks[p] ?? [],
      mine = all.filter(q => inside(b, q)),
      n = mine.length
    if (!n) continue
    const now = mine
      .map((q, i) => {
        const e = i ? flipEase(mine[i - 1].e ?? 'smooth') : mine[n - 1].e,
          r: Key = { t: +(b.t + endOf(b) - q.t).toFixed(4), v: q.v }
        if (e) r.e = e
        return r
      })
      .reverse()
    d.tracks[p] = [...all.filter(q => !inside(b, q)), ...now].sort((x, y) => x.t - y.t)
  }
  b.back = !b.back
}
/** Take the motion away and leave the object on the pose it rested on. */
export function erase(d: Doc, b: Block) {
  for (const p of b.paths) {
    const all = d.tracks[p] ?? [],
      mine = all.filter(q => inside(b, q)),
      rest = all.filter(q => !inside(b, q)),
      v = mine[b.back ? 0 : mine.length - 1]?.v
    if (rest.length) d.tracks[p] = rest
    else {
      delete d.tracks[p]
      const r = resolvePath(d, p)
      if (r && v !== undefined) r[0][r[1]] = v
    }
  }
  d.blocks = d.blocks?.filter(q => q.id !== b.id)
}
/** Where a new block of `len` seconds fits: here, or straight after what is already playing. Leaves room by making the film longer. */
function slot(d: Doc, on: string, t: number, len: number) {
  if (d.duration - t < 0.3) t = 0
  const hit = blocksOf(d, on).filter(b => t > b.t - E && t < endOf(b) - E)
  if (hit.length) t = Math.max(...hit.map(endOf))
  if (!d.shots?.length && t + len > d.duration && d.duration - t < Math.min(len, 1.5))
    d.duration = Math.ceil((t + len) * 10) / 10
  return [t, Math.max(0.3, Math.min(len, d.duration - t))] as const
}
/** Add a ready-made move as a block. After another block it carries on from where that one ends, so nothing jumps. */
export function addMove(d: Doc, id: string, on: string, time: number, now: Doc, len?: number): Block | null {
  const m: Move = moveById(id),
    // a set of shots is the whole camera: on a film without shots it takes the full length, or the start would belong to no shot
    film = m.id.startsWith('cut') && !d.shots?.length
  if (film) {
    for (const p in d.tracks) if (p.startsWith('cam/')) delete d.tracks[p]
    d.blocks = d.blocks?.filter(b => b.on !== 'cam')
  }
  const [t, dur] = film ? [0, d.duration] : slot(d, on, time, len ?? m.dur),
    prior = on === 'cam' && blocksOf(d, on).some(b => endOf(b) <= t + E),
    had = d.tracks,
    shots = d.shots,
    [kind, oid = ''] = on.split(':')
  d.tracks = {}
  runMove(d, m, oid, t, dur, now, kind === 'ov' || kind === 'group' ? p => reroute(p, on) : undefined)
  const made = d.tracks
  d.tracks = had
  let first: Block | null = null
  const by = new Map<string, string[]>()
  for (const p in made) {
    const ks = made[p]
    if (prior && d.shots === shots && num(ks[0].v)) {
      const cur = Number(getProp(now, p)) || 0,
        z = ks[0].v
      for (const k of ks) if (num(k.v)) k.v = +(RATIO.test(p) && z > 0 ? (k.v * cur) / z : k.v + cur - z).toFixed(4)
    }
    const a = ks[0].t - 1e-3,
      b = ks[ks.length - 1].t + 1e-3
    d.tracks[p] = [...(had[p] ?? []).filter(k => k.t < a || k.t > b), ...ks].sort((x, y) => x.t - y.t)
    const q = p.split('/')[0]
    by.set(q, [...(by.get(q) ?? []), p])
  }
  if (d.shots === shots)
    for (const [q, paths] of by) {
      const ts = paths.flatMap(p => made[p].map(k => k.t)),
        a = Math.min(...ts),
        b: Block = {
          id: uid(),
          name: m.name,
          move: m.id,
          on: q,
          t: a,
          dur: +(Math.max(...ts) - a).toFixed(4),
          amount: 1,
          paths,
        }
      ;(d.blocks ??= []).push(b)
      if (q === on || !first) first = b
    }
  d.blocks = d.blocks?.filter(b => whole(d, b))
  return first
}
const reroute = (p: string, on: string) => {
  const [, ...r] = p.split('/')
  return on + '/' + (on.startsWith('ov:') && r[0] === 'rz' ? 'rot' : r.join('/'))
}
const POSE: Record<string, string[]> = {
  cam: ['tx', 'ty', 'tz', 'az', 'el', 'roll', 'dist', 'focal'],
  dev: ['x', 'y', 'z', 'rx', 'ry', 'rz', 'scale'],
  group: ['x', 'y', 'z', 'rx', 'ry', 'rz', 'scale'],
  ov: ['x', 'y', 'rot', 'scale'],
}
/** An empty block: both ends hold the pose of this moment. Moving the playhead to either end and changing the pose makes the motion. */
export function addPose(d: Doc, on: string, time: number, now: Doc, len = 2): Block {
  const [t, dur] = slot(d, on, time, len),
    kind = on.split(':')[0],
    solid = kind === 'ov' && d.overlays.find(o => 'ov:' + o.id === on)?.kind === 'text3d',
    paths = [
      ...POSE[kind],
      ...(solid ? ['z', 'rx', 'ry'] : []),
      ...(kind === 'cam' && now.cam.on ? ['tu', 'tv'] : []),
    ].map(k => on + '/' + k)
  for (const p of paths) {
    const v = getProp(now, p) ?? 0
    d.tracks[p] = [
      ...(d.tracks[p] ?? []).filter(k => k.t < t - E || k.t > t + dur + E),
      { t: +t.toFixed(4), v },
      { t: +(t + dur).toFixed(4), v },
    ].sort((x, y) => x.t - y.t)
  }
  const b: Block = { id: uid(), name: 'Camera', on, t: +t.toFixed(4), dur: +dur.toFixed(4), amount: 1, paths }
  if (kind !== 'cam') b.name = 'Move'
  ;(d.blocks ??= []).push(b)
  return b
}
