import { useEffect, useMemo, useRef, useState } from 'react'
import { create } from 'zustand'
import { Plus, Trash2 } from 'lucide-react'
import { addMove, addPose, erase, findBlock, own, retime, reverse, room, strengthen } from '../core/blocks'
import { app, edit, seek, toast, useApp } from '../core/store'
import { evalDoc, newDevice, newDoc, type Block, type Doc } from '../core/doc'
import { MOVES, runMove, type Move } from '../core/moves'
import { animated, capture, forget, loadOwn, runOwn, useOwn } from '../core/own'
import { cn } from '../lib/utils'
import { Button } from './components/button'
import { Input } from './components/input'
import { nowDoc, Num, Row, Toggle } from './kit'

// ── small stage ──────────────────────────────────────────────────────────
// The preview runs the real keyframes of the move on a stand-in device, so what the tile does is what the scene will do.

const STAND_IN = 'demo'
function rehearse(m: Move): Doc {
  const lap = m.id === 'open' || m.id === 'cut3',
    d = newDoc({ duration: m.dur, w: 4, h: 3 })
  d.devices =
    m.id === 'cascade'
      ? [-9, 0, 9].map((x, i) => newDevice('iphone-18-pro', { id: STAND_IN + (i || ''), x }))
      : [newDevice(lap ? 'macbook-pro-14' : 'iphone-18-pro', { id: STAND_IN })]
  if (lap) d.devices[0].params.open = 108
  Object.assign(d.cam, { az: 0, el: 8, dist: 46, focal: 70, focus: 0, roll: 0, tx: 0, ty: 0, on: '' })
  d.rig.intensity = 1
  d.rig.rotate = 0
  runMove(d, m, STAND_IN, 0, m.dur)
  return d
}
/** What the stand-in looks like at one moment, as CSS. */
function pose(m: Move, d: Doc, t: number) {
  const e = evalDoc(d, t),
    c = e.cam,
    wide = m.id === 'open' || m.id === 'cut3',
    near = c.on ? ((1.5 * 24) / Math.max(6, c.dist)) * (c.focal / 70) : ((46 / c.dist) * c.focal) / 70
  const scene = `scale(${Math.min(5, near).toFixed(3)}) rotateZ(${c.roll}deg) rotateX(${-(c.el - (m.for === 'cam' ? 8 : 0))}deg) rotateY(${-c.az}deg) translate3d(${-c.tx * 2}px,${c.ty * 2}px,0)`
  const at = Math.max(0, Math.min(1, 0.5 + e.rig.rotate / 90))
  return {
    scene,
    blur: m.id === 'rack' ? Math.abs(c.focus) / 5 : 0,
    dim: m.for === 'light' ? Math.min(1, e.rig.intensity) : 1,
    shine: m.for === 'light' ? at : 0.5,
    bodies: e.devices.map(v => ({
      body: `translate3d(${v.x * (wide ? 1 : 1.5)}px,${-v.y * (e.devices.length ? 1.5 : 1)}px,${v.z}px) rotateY(${v.ry}deg) rotateX(${-v.rx}deg) rotateZ(${-v.rz}deg) scale(${Math.max(0.001, v.scale)})`,
      lid: wide ? 90 - Number(v.params.open ?? 108) : 0,
      screen: Object.values(v.screens)[0]?.brightness ?? 1,
      scroll: Object.values(v.screens)[0]?.scroll ?? 0,
      fx: Object.values(v.screens)[0],
      drawn: e.grade.wire ?? 0,
      lift: (v as any).explode ?? 0,
    })),
  }
}
/** One clock drives every tile, at half the display's rate, and rests while the film itself plays. */
const beatNow = create<{ now: number }>(() => ({ now: 0 }))
let watching = 0,
  raf = 0
function useBeat(on: boolean) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches,
    live = on && !calm
  useEffect(() => {
    if (!live) return
    let odd = false
    if (!watching++) {
      const go = (now: number) => {
        odd = !odd
        if (odd && !app().playing && !document.hidden) beatNow.setState({ now })
        raf = requestAnimationFrame(go)
      }
      raf = requestAnimationFrame(go)
    }
    return () => {
      if (!--watching) cancelAnimationFrame(raf)
    }
  }, [live])
  return beatNow(q => (live ? q.now : -1))
}
export function Preview({ m, on, back }: { m: Move; on: boolean; back?: boolean }) {
  const d = useMemo(() => rehearse(m), [m]),
    base = useMemo(() => evalDoc(d, m.dur).devices[0].y, [d]),
    now = useBeat(on),
    len = m.dur > 3 ? 2.6 : 1.7,
    u = now < 0 ? 0.34 : Math.min(1, ((now / 1000) % (len + 0.6)) / len),
    t = (back ? 1 - u : u) * m.dur
  const p = pose(m, d, t),
    wide = m.id === 'open' || m.id === 'cut3'
  return (
    <span
      className="well grid aspect-[4/3] place-items-center overflow-hidden rounded-lg"
      style={{ perspective: 210, filter: p.blur ? `blur(${p.blur}px)` : undefined }}
      aria-hidden
    >
      <span
        className="relative"
        style={{ transform: p.scene, transformStyle: 'preserve-3d', opacity: 0.15 + 0.85 * p.dim }}
      >
        {p.bodies.map((b, i) => (
          <span
            key={i}
            className="absolute top-0 left-0"
            style={{ transform: `translateY(${base * 1.5}px) ${b.body}`, transformStyle: 'preserve-3d' }}
          >
            {wide ? (
              <>
                <span
                  className="absolute -top-[17px] -left-[26px] h-[34px] w-[52px] origin-bottom rounded-[2.5px] bg-foreground p-[2px]"
                  style={{ transform: `rotateX(${-b.lid}deg)` }}
                >
                  <i className="block size-full rounded-[1px] bg-background/85" />
                </span>
                <span
                  className="absolute top-[17px] -left-[26px] h-[34px] w-[52px] origin-top rounded-[2.5px] bg-muted-foreground"
                  style={{ transform: 'rotateX(78deg)' }}
                />
              </>
            ) : (
              <>
                <span
                  className="absolute -top-[25px] -left-[12px] h-[50px] w-[24px] overflow-hidden rounded-[5px] bg-foreground p-[1.5px] backface-hidden"
                  style={{ transform: 'translateZ(1.5px)' }}
                >
                  <i
                    className="relative block size-full overflow-hidden rounded-[3.5px] bg-background"
                    style={{ opacity: b.screen }}
                  >
                    <i
                      className="absolute inset-x-[3px] top-[7px] block h-20 bg-[repeating-linear-gradient(var(--input)_0_7px,transparent_7px_10px)]"
                      style={{ transform: `translateY(${-b.scroll * 34}px)` }}
                    />
                    {!!b.fx?.melt && (
                      <i
                        className="absolute inset-0 block bg-[linear-gradient(160deg,#ff5a7a,#ffb13d_35%,#6f7bff_70%,#35d6c2)]"
                        style={{ opacity: b.fx.melt }}
                      />
                    )}
                    {!!b.fx?.touch && (
                      <i
                        className="absolute left-1/2 block aspect-square -translate-1/2 rounded-full border-2 border-time"
                        style={{
                          top: `${(b.fx.touchY ?? 0.5) * 100}%`,
                          width: 4 + (b.fx.wave ?? 0) * 90,
                          opacity: Math.min(1, b.fx.touch),
                        }}
                      />
                    )}
                  </i>
                  {b.drawn > 0 && (
                    <i
                      className="absolute inset-0 block rounded-[5px] border border-foreground bg-background bg-[linear-gradient(var(--input)_1px,transparent_1px),linear-gradient(90deg,var(--input)_1px,transparent_1px)] bg-size-[5px_5px]"
                      style={{ clipPath: `inset(0 0 ${(1 - b.drawn) * 100}% 0)` }}
                    />
                  )}
                  {m.for === 'light' && (
                    <i
                      className="absolute inset-0 block"
                      style={{
                        background: `linear-gradient(105deg, transparent ${p.shine * 100 - 26}%, rgb(255 255 255 / .75) ${p.shine * 100}%, transparent ${p.shine * 100 + 26}%)`,
                      }}
                    />
                  )}
                </span>
                <span
                  className="absolute -top-[25px] -left-[12px] h-[50px] w-[24px] rounded-[5px] bg-muted-foreground backface-hidden"
                  style={{ transform: 'rotateY(180deg) translateZ(1.5px)' }}
                >
                  <i className="absolute top-[3px] left-[3px] block size-[8px] rounded-[2.5px] bg-foreground" />
                </span>
                {b.lift > 0 && (
                  <span
                    className="absolute -top-[14px] -left-[9px] h-3 w-[18px] rounded-[2px] bg-time"
                    style={{ transform: `translateZ(${b.lift * 16}px)` }}
                  />
                )}
              </>
            )}
          </span>
        ))}
      </span>
    </span>
  )
}
function MoveTile({ m, onClick }: { m: Move; onClick: () => void }) {
  const ref = useRef<HTMLButtonElement>(null),
    [seen, setSeen] = useState(false)
  useEffect(() => {
    const o = new IntersectionObserver(e => setSeen(e[0].isIntersecting))
    o.observe(ref.current!)
    return () => o.disconnect()
  }, [])
  return (
    <button
      ref={ref}
      className="group/tile rounded-lg text-left outline-none"
      title={m.note}
      data-move={m.id}
      onClick={onClick}
    >
      <span className="block rounded-lg ring-ring group-hover/tile:ring-2 group-focus-visible/tile:ring-2">
        <Preview m={m} on={seen} />
      </span>
      <b className="mt-1 mb-1.5 block truncate text-[11px] font-medium text-muted-foreground group-hover/tile:text-foreground">
        {m.name}
      </b>
    </button>
  )
}

// ── panel ────────────────────────────────────────────────────────────────

const startAt = (d: Doc) => (app().time >= d.duration - 0.3 ? 0 : app().time)
/** Settings of the block picked on the timeline. */
function BlockCard({ b }: { b: Block }) {
  const m = MOVES.find(q => q.id === b.move),
    up = (f: (d: Doc, b: Block) => void, l = '') =>
      edit(d => {
        const q = own(d, findBlock(d, b.id) ?? b)
        f(d, q)
        useApp.setState({ block: q.id })
      }, l),
    [lo, hi] = room(app().doc, b)
  return (
    <div className="blockcard well mb-3 space-y-1.5 rounded-xl p-2.5" aria-label="Selected block">
      <div className="flex items-center gap-2.5 pb-1">
        {m && (
          <span className="w-16 shrink-0">
            <Preview m={m} on back={b.back} />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <b className="block truncate font-medium">{b.name}</b>
          <span className="text-xs text-muted-foreground tabular-nums">
            {b.t.toFixed(1)} to {(b.t + b.dur).toFixed(1)} s
          </span>
        </span>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Delete block"
          onClick={() => {
            edit(d => erase(d, findBlock(d, b.id) ?? b))
            useApp.setState({ block: '' })
          }}
        >
          <Trash2 />
        </Button>
      </div>
      <Row label="Length">
        <Num
          label="Length"
          value={b.dur}
          min={0.2}
          max={Math.max(0.4, Math.min(20, Math.min(hi, app().doc.duration) - b.t))}
          step={0.1}
          unit="s"
          onChange={v => up((d, q) => retime(d, q, q.t, v), 'blen')}
        />
      </Row>
      <Row label="Starts at">
        <Num
          label="Starts at"
          value={b.t}
          min={lo}
          max={Math.max(lo + 0.1, Math.min(hi, app().doc.duration) - b.dur)}
          step={0.1}
          unit="s"
          onChange={v => up((d, q) => retime(d, q, v, q.dur), 'bat')}
        />
      </Row>
      <Row label="Strength">
        <Num
          label="Strength"
          value={b.amount * 100}
          min={10}
          max={250}
          step={5}
          unit="%"
          onChange={v => up((d, q) => strengthen(d, q, v / 100), 'bamt')}
        />
      </Row>
      <Row label="Reverse">
        <Toggle label="Play backwards" on={!!b.back} set={() => up(reverse)} />
      </Row>
    </div>
  )
}
/** Motion presets for one object. Each becomes a block on the timeline. */
export function Moves({ kind, id, on }: { kind: Move['for']; id: string; on?: string }) {
  const d = useApp(s => s.doc),
    sel = useApp(s => s.block),
    target = on ?? (kind === 'cam' ? 'cam' : kind === 'light' ? 'rig' : 'dev:' + id),
    block = sel ? findBlock(d, sel) : undefined,
    list = MOVES.filter(
      m => m.for === kind && (target.startsWith('dev:') || kind !== 'dev' ? !m.needs || m.needs(d, id) : m.any)
    )
  const go = (m: Move) => {
    let b: Block | null = null
    edit(q => {
      b = addMove(q, m.id, target, startAt(d), nowDoc())
    })
    const made = b as Block | null
    useApp.setState({ playing: true, block: made?.id ?? '', time: made?.t ?? startAt(d) })
  }
  return (
    <div className="moves space-y-3">
      {block && block.on === target && <BlockCard b={block} />}
      {kind !== 'light' && (
        <Button className="w-full" onClick={() => startBlock(target)}>
          <Plus />
          {kind === 'cam' ? 'Add a camera block' : 'Add a motion block'}
        </Button>
      )}
      <div className="grid grid-cols-3 gap-x-2">
        {list.map(m => (
          <MoveTile key={m.id} m={m} onClick={() => go(m)} />
        ))}
      </div>
      {(kind !== 'dev' || target.startsWith('dev:')) && <Own kind={kind} id={id} />}
    </div>
  )
}
/** New block at the playhead, with the playhead left on its far end: whatever is posed next is where it travels to. */
export function startBlock(on: string) {
  let b: Block | null = null
  edit(d => {
    b = addPose(d, on, startAt(d), nowDoc())
  })
  const q = b as Block | null
  if (!q) return
  useApp.setState({ block: q.id, playing: false })
  seek(q.t + q.dur)
  toast(on === 'cam' ? 'Now frame where the camera should end up.' : 'Now pose where it should end up.')
}
function Own({ kind, id }: { kind: Move['for']; id: string }) {
  const d = useApp(s => s.doc),
    list = useOwn(s => s.list).filter(m => m.for === kind),
    [name, setName] = useState<string | null>(null),
    can = animated(d, kind, id).length > 0
  useEffect(() => {
    void loadOwn()
  }, [])
  const save = () => {
    if (!name?.trim()) return
    void capture(app().doc, kind, id, name.trim())
    setName(null)
    toast('Saved. It is under Your moves in every project.')
  }
  const run = (m: (typeof list)[number]) => {
    const t = startAt(d)
    edit(q => {
      q.duration = Math.max(q.duration, Math.ceil((t + m.dur) * 10) / 10)
      runOwn(q, m, id, t, nowDoc())
    })
    seek(t)
    useApp.setState({ playing: true })
  }
  return (
    <>
      {list.length > 0 && (
        <div>
          <p className="mb-1 text-xs text-muted-foreground">Your moves</p>
          {list.map(m => (
            <div key={m.id} className="own group/own -mx-2 flex items-center rounded-md hover:bg-secondary">
              <button
                className="flex h-8 flex-1 items-center gap-2 px-2 outline-none focus-visible:underline"
                onClick={() => run(m)}
              >
                <b className="font-medium">{m.name}</b>
                <span className="text-xs text-muted-foreground tabular-nums">{m.dur.toFixed(1)} s</span>
              </button>
              <Button
                variant="ghost"
                size="icon-sm"
                className={cn('opacity-0 group-hover/own:opacity-100 focus-visible:opacity-100')}
                aria-label={'Delete ' + m.name}
                onClick={() => void forget(m.id)}
              >
                <Trash2 />
              </Button>
            </div>
          ))}
        </div>
      )}
      {can &&
        (name === null ? (
          <Button size="sm" className="w-full" onClick={() => setName('')}>
            Save these keyframes as a move
          </Button>
        ) : (
          <div className="flex gap-1.5">
            <Input
              autoFocus
              aria-label="Name of the move"
              placeholder="Name it"
              value={name}
              onChange={e => setName(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') save()
                if (e.key === 'Escape') setName(null)
              }}
            />
            <Button size="sm" variant="default" disabled={!name.trim()} onClick={save}>
              Save
            </Button>
          </div>
        ))}
    </>
  )
}
