import type { Doc } from '../core/doc'
import { EASES, type Ease } from '../core/ease'
import { FX, fxById, fxPath, type Fx, type FxParam } from '../core/fx'
import { FOLLOW, type Follow } from '../core/follow'
/** How agents name and set effects. One reader for films, `set` and Code Mode, checked against the shared list in core/fx.ts. */
export type Key3 = [seconds: number, value: number | string, ease?: Ease]
/** A plain value holds. A list spreads over the shot. Keys are seconds from its start. */
export type FxValue = number | string | (number | string)[] | Key3[]
/** A style name, or settings on top of one. */
export type FxSpec = string | ({ style?: string } & Record<string, FxValue>)
/** `what` is "phone.halo.amount", "lens.distort" or a full path. */
export type FollowSpec = Omit<Follow, 'path'> & { what: string }
type Err = (at: string, s: string) => void
export const near = (v: string, all: string[]) => {
  const d = (a: string, b: string) => {
    const m = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
    for (let j = 1; j <= b.length; j++) m[0][j] = j
    for (let i = 1; i <= a.length; i++)
      for (let j = 1; j <= b.length; j++)
        m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    return m[a.length][b.length]
  }
  const b = [...all].sort((x, y) => d(v, x) - d(v, y))[0]
  return b && d(v, b) <= Math.max(2, v.length / 2.5) ? ` Did you mean "${b}"?` : ` Use one of: ${all.join(', ')}.`
}
const isHex = (v: unknown) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)
/** Checks one value against its setting. Out of range is a mistake, so nobody wonders why nothing changed. */
function good(p: FxParam, v: unknown, at: string, err: Err) {
  if (typeof p.def === 'string') {
    if (!isHex(v)) err(at, `Needs a colour such as "${p.def}".`)
  } else if (typeof v !== 'number' || !isFinite(v)) err(at, 'Needs a number.')
  else if (v < p.min! || v > p.max!) err(at, `${v} is outside ${p.min} to ${p.max} (${p.note}).`)
}
/** Settings of one effect, style first, then what was asked for on top. */
export function readEffect(f: Fx, spec: FxSpec, at: string, err: Err): [FxParam, FxValue][] {
  const o = typeof spec === 'string' ? { style: spec } : spec
  if (!o || typeof o !== 'object' || Array.isArray(o)) {
    err(at, `Give a style (${Object.keys(f.styles).join(', ')}) or an object of settings.`)
    return []
  }
  const names = Object.keys(f.styles),
    style = (o as any).style as string | undefined
  if (style !== undefined && !f.styles[style]) {
    err(at + '.style', `${f.name} has no style "${style}".${near(String(style), names)}`)
    return []
  }
  const all: Record<string, FxValue> = { ...(style !== undefined ? f.styles[style].set : {}) }
  for (const k in o) if (k !== 'style') all[k] = (o as any)[k]
  // asking for an effect without saying how much means all of it
  if (f.main === 'amount' && all.amount === undefined) all.amount = 1
  const out: [FxParam, FxValue][] = []
  for (const k in all) {
    const p = f.params.find(q => q.key === k)
    if (!p) {
      err(`${at}.${k}`, `${f.name} has no setting "${k}".${near(k, [...f.params.map(q => q.key), 'style'])}`)
      continue
    }
    const v = all[k]
    if (Array.isArray(v)) {
      if (!v.length) err(`${at}.${k}`, 'The list is empty.')
      v.forEach((q, i) => {
        const key = Array.isArray(q)
        good(p, key ? q[1] : q, `${at}.${k}[${i}]`, err)
        if (key && !(Number(q[0]) >= 0))
          err(`${at}.${k}[${i}]`, 'A key is [seconds from the start of the shot, value, ease].')
        if (key && typeof q[2] === 'string' && !EASES[q[2]])
          err(`${at}.${k}[${i}]`, `Unknown ease "${q[2]}".${near(q[2], Object.keys(EASES))}`)
      })
    } else good(p, v, `${at}.${k}`, err)
    out.push([p, v])
  }
  return out
}
const deviceOf = (d: Doc, n: string) => d.devices.find(v => v.id === n || v.name === n)
export const screenPath = (d: Doc, n: string) => {
  const v = deviceOf(d, n)
  return v && `dev:${v.id}/screens/${Object.keys(v.screens)[0] ?? 'main'}`
}
/** "phone.halo" or "lens": the effect and the display it is on. */
export function effectRef(d: Doc, name: string): { fx: Fx; screen: string } | string {
  const parts = name.split('.'),
    id = parts.pop()!,
    fx = fxById(id)
  if (!fx)
    return `There is no effect "${id}".${near(
      id,
      FX.map(f => f.id)
    )}`
  if (fx.on === 'picture') return { fx, screen: '' }
  const who = parts.join('.') || d.devices[0]?.id || '',
    screen = screenPath(d, who)
  return screen
    ? { fx, screen }
    : `Nobody called "${who}" has a display. Write "<device>.${id}".${near(
        who,
        d.devices.map(v => v.id)
      )}`
}
/** "phone.halo.amount" as a document path. Anything with a slash is one already. Throws with a way forward. */
export function pathOf(d: Doc, name: string): string {
  if (name.includes('/')) return name
  const i = name.lastIndexOf('.'),
    key = name.slice(i + 1),
    r = i > 0 ? effectRef(d, name.slice(0, i)) : 'Write "phone.halo.amount", "lens.distort" or a full path.'
  if (typeof r === 'string') throw new Error(`${name}: ${r}`)
  const p = r.fx.params.find(q => q.key === key)
  if (!p)
    throw new Error(
      `${name}: ${r.fx.name} has no setting "${key}".${near(
        key,
        r.fx.params.map(q => q.key)
      )}`
    )
  return fxPath(r.fx, p, r.screen)
}
export function readFollow(d: Doc, s: FollowSpec, at: string, err: Err): Follow | null {
  const { what, ...o } = s ?? {}
  for (const k of Object.keys(o))
    if (!['by', 'amount', 'rate', 'every', 'fall', 'from', 'to'].includes(k))
      err(`${at}.${k}`, `Unknown field.${near(k, ['what', 'by', 'amount', 'rate', 'every', 'fall', 'from', 'to'])}`)
  if (!FOLLOW[o.by]) {
    err(at + '.by', `Cannot follow "${o.by}".${near(String(o.by), Object.keys(FOLLOW))}`)
    return null
  }
  if (typeof o.amount !== 'number') {
    err(at + '.amount', 'Say how much it adds at the strongest moment.')
    return null
  }
  try {
    return { ...o, path: pathOf(d, String(what)) }
  } catch (e) {
    err(at + '.what', (e as Error).message)
    return null
  }
}
/** The part of `catalog` about effects. */
export const effectsText = () =>
  FX.map(
    f =>
      `${f.id} (${f.on === 'screen' ? 'on a display: "<device>.' + f.id + '"' : 'on the picture: "' + f.id + '"'}): ${f.note}\n` +
      `  styles: ${Object.entries(f.styles)
        .map(([k, v]) => `${k} (${v.note})`)
        .join('; ')}\n` +
      f.params
        .map(
          p =>
            `  ${p.key}: ${p.min !== undefined ? `${p.min} to ${p.max}${p.unit ?? ''}, default ${p.def}` : `colour, default ${p.def}`}. ${p.note}`
        )
        .join('\n')
  ).join('\n') +
  '\n\n# What a setting can follow (`follow`: [{ what: "phone.halo.amount", by, amount, rate?, every?, fall?, from?, to? }])\n' +
  Object.entries(FOLLOW)
    .map(([k, v]) => `${k}: ${v.note}`)
    .join('\n')
