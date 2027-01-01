import { useState } from 'react'
import { addMove } from '../core/blocks'
import type { Doc } from '../core/doc'
import { resolvePath } from '../core/doc'
import { FOLLOW, listen, type Follow } from '../core/follow'
import { FX, fxById, fxPath, fxStyle, type Fx, type FxParam } from '../core/fx'
import { app, edit, toast, useApp } from '../core/store'
import { Button } from './components/button'
import { nowDoc, Num, Pick, Prop, PropColor, Row } from './kit'

const OFF = 'off',
  OWN = 'own'
const title = (s: string) => s[0].toUpperCase() + s.slice(1)
const stored = (d: Doc, p: string) => {
  const r = resolvePath(d, p)
  return r?.[0]?.[r[1]]
}
/** Which ready-made style the settings are at, `own` when none, `off` when the effect never shows. */
function styleOf(d: Doc, f: Fx, screen: string) {
  const main = f.params.find(p => p.key === f.main)!,
    at = (p: FxParam) => stored(d, fxPath(f, p, screen)) ?? p.def,
    live = (p: FxParam) =>
      !!d.tracks[fxPath(f, p, screen)]?.length || !!d.follow?.some(q => q.path === fxPath(f, p, screen)),
    off = 'none' in f.styles ? 'none' : OFF
  if (off === OFF && !at(main) && !live(main)) return OFF
  const same = Object.entries(f.styles).find(([, s]) =>
    Object.entries(s.set).every(([k, v]) => {
      const p = f.params.find(q => q.key === k)!
      return (k === f.main && off === OFF) || (!live(p) && at(p) === v)
    })
  )
  return same?.[0] ?? OWN
}
function wear(f: Fx, style: string, screen: string) {
  const paths = f.params.map(p => fxPath(f, p, screen)),
    play = f.id === 'wave' && style !== OFF && !paths.some(p => p.endsWith('/wave') && app().doc.tracks[p]?.length)
  edit(d => {
    if (style === OFF || style === 'none') {
      for (const p of paths) delete d.tracks[p]
      // a move with nothing left to do leaves the timeline
      d.blocks = d.blocks?.filter(b => !b.paths.some(p => paths.includes(p)) || b.paths.some(p => d.tracks[p]?.length))
      d.follow = d.follow?.filter(q => !paths.includes(q.path))
    }
    if (style === OFF) {
      const r = resolvePath(
        d,
        fxPath(
          f,
          f.params.find(p => p.key === f.main)!,
          screen
        )
      )
      if (r) r[0][r[1]] = 0
      return
    }
    const set = fxStyle(f, style, screen)
    for (const p in set) {
      // what already moves keeps its keys, and a wave is nothing until it runs
      if (d.tracks[p]?.length || (play && p.endsWith('/touch'))) continue
      const r = resolvePath(d, p)
      if (r) r[0][r[1]] = set[p]
    }
    if (play) addMove(d, 'press', screen.split('/')[0], app().time, nowDoc())
  })
  if (play) toast('A press was added to the timeline. Move or stretch it there')
}
const setFollow = (path: string, f: Partial<Follow> | null) => {
  const was = app().doc.follow?.find(q => q.path === path),
    next = f && ({ by: 'beat', amount: 0.4, ...was, ...f, path } as Follow)
  const put = (heard?: Doc['heard']) =>
    edit(
      d => {
        const all = d.follow ?? [],
          i = all.findIndex(q => q.path === path)
        d.follow = next
          ? i < 0
            ? [...all, next]
            : all.map((q, k) => (k === i ? next : q))
          : all.filter((_, k) => k !== i)
        if (heard) d.heard = heard
      },
      f?.by || !f ? undefined : 'follow' + path
    )
  if (!next || was?.by === next.by) return put()
  const q = { ...app().doc, follow: [next] }
  listen(q).then(
    s => {
      put(q.heard)
      if (s) toast(s, true)
    },
    () => toast('Add music first, then this can follow it', true)
  )
}
function Moves({ path, label, p }: { path: string; label: string; p: FxParam }) {
  const f = useApp(s => s.doc.follow?.find(q => q.path === path)),
    span = p.max! - p.min!
  return (
    <>
      <Row label={label}>
        <Pick
          label={label}
          value={f?.by ?? ''}
          set={v =>
            setFollow(path, v ? { by: v as Follow['by'], ...(f ? {} : { amount: +(span * 0.2).toFixed(2) }) } : null)
          }
          items={[['', 'Nothing'], ...Object.entries(FOLLOW).map(([k, v]): [string, string] => [k, v.name])]}
        />
      </Row>
      {f && (
        <Row label="By how much">
          <Num
            label={`${label}: by how much`}
            value={f.amount}
            min={-span}
            max={span}
            step={0.01}
            onChange={amount => setFollow(path, { amount })}
          />
        </Row>
      )}
      {f && (f.by === 'pulse' || f.by === 'drift') && (
        <Row label="Speed">
          <Num
            label={`${label}: speed`}
            value={f.rate ?? (f.by === 'pulse' ? 0.5 : 1)}
            min={0.05}
            max={4}
            step={0.05}
            onChange={rate => setFollow(path, { rate })}
          />
        </Row>
      )}
      {f?.by === 'beat' && (
        <Row label="Every">
          <Pick
            label={`${label}: every`}
            value={String(f.every ?? 1)}
            set={v => setFollow(path, { every: Number(v) })}
            items={[
              ['1', 'Beat'],
              ['2', '2nd beat'],
              ['4', '4th beat'],
              ['8', '8th beat'],
            ]}
          />
        </Row>
      )}
    </>
  )
}
const Setting = ({ f, p, screen }: { f: Fx; p: FxParam; screen: string }) => {
  const path = fxPath(f, p, screen)
  return typeof p.def === 'string' ? (
    <PropColor path={path} label={p.label} />
  ) : (
    <Prop
      path={path}
      label={p.label}
      {...(p.pct
        ? { k: 100, min: p.min! * 100, max: p.max! * 100, step: 0.5, unit: '%' }
        : { min: p.min, max: p.max, step: p.step, unit: p.unit })}
    />
  )
}
/** One effect: pick a style, set how much, and open the rest when it matters. Everything comes from the list in core/fx.ts. */
export function Effect({ id, screen = '' }: { id: string; screen?: string }) {
  const f = fxById(id)!,
    style = useApp(s => styleOf(s.doc, f, screen)),
    others = useApp(s => (s.doc.follow ?? []).map(q => q.path).join('|')),
    [all, setAll] = useState(false),
    on = style !== OFF,
    main = f.params.find(p => p.key === f.main)!,
    // those two have their own place under Look
    rest = f.params.filter(p => p !== main && !(f.id === 'lens' && p.path.startsWith('grade/'))),
    near = rest.filter(p => !p.more),
    far = rest.filter(p => p.more),
    moved = rest.filter(p => others.split('|').includes(fxPath(f, p, screen)))
  return (
    <div className="space-y-1.5" data-effect={id}>
      <Row label={f.name}>
        <Pick
          label={f.name}
          value={style}
          set={v => v !== OWN && wear(f, v, screen)}
          items={[
            ...('none' in f.styles ? [] : [[OFF, 'Off'] as [string, string]]),
            ...Object.keys(f.styles).map((k): [string, string] => [k, title(k)]),
            ...(style === OWN ? [[OWN, 'Your own'] as [string, string]] : []),
          ]}
        />
      </Row>
      {on && (
        <>
          <Prop
            path={fxPath(f, main, screen)}
            label={f.main === 'amount' ? 'Amount' : main.label}
            min={main.min}
            max={main.max}
            step={main.step}
          />
          {near.map(p => (
            <Setting key={p.key} f={f} p={p} screen={screen} />
          ))}
          {all && far.map(p => <Setting key={p.key} f={f} p={p} screen={screen} />)}
          {(all || others.split('|').includes(fxPath(f, main, screen))) && (
            <Moves path={fxPath(f, main, screen)} label="Moves with" p={main} />
          )}
          {moved.map(p => (
            <Moves key={p.key} path={fxPath(f, p, screen)} label={p.label} p={p} />
          ))}
          <Button size="sm" variant="ghost" className="w-full" aria-expanded={all} onClick={() => setAll(!all)}>
            {all ? 'Fewer settings' : 'More settings'}
          </Button>
        </>
      )}
    </div>
  )
}
export const ScreenEffects = ({ screen }: { screen: string }) => (
  <>
    {FX.filter(f => f.on === 'screen').map(f => (
      <Effect key={f.id} id={f.id} screen={screen} />
    ))}
  </>
)
