import { useEffect, useMemo, useRef, useState } from 'react'
import { app, edit, endGesture, seek, select, snapTime, toast, useApp, type KeyRef } from '../core/store'
import { evalDoc, PROP_NAMES, uid, type Block, type Key } from '../core/doc'
import { ease, EASES, type Ease } from '../core/ease'
import { library } from '../core/media'
import { blocksOf, erase, findBlock, own, retime, room } from '../core/blocks'
import { iconOf, nameOf, setHidden } from './kit'
import { startBlock } from './Motion'
import { create } from 'zustand'
import {
  AudioLines,
  ChevronRight,
  Clapperboard,
  Eye,
  EyeOff,
  Plus,
  Video,
  PanelBottomClose,
  PanelBottomOpen,
  Pause,
  Play,
  Repeat,
  Scissors,
  SkipBack,
  Trash2,
} from 'lucide-react'
import { cn } from '../lib/utils'
import { Button } from './components/button'
import { Input } from './components/input'
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from './components/popover'
import { Slider } from './components/slider'
import { Tip } from './components/tooltip'
/** Pixels per second; 0 fits the whole film. */
const useZoom = create<{ px: number }>(() => ({ px: 0 })),
  LABEL = 210
const same = (a: KeyRef, b: KeyRef) => a.path === b.path && Math.abs(a.t - b.t) < 0.004
export function Timeline() {
  const d = useApp(s => s.doc),
    keys = useApp(s => s.keys),
    sel = useApp(s => s.sel),
    beats = useApp(s => s.beats),
    [open, setOpen] = useState<Record<string, boolean>>({}),
    px = useZoom(q => q.px),
    [ht, setHt] = useState(() => (innerHeight > 860 ? 232 : 188)),
    [rub, setRub] = useState<[number, number, number, number] | null>(null),
    box = useRef<HTMLDivElement>(null),
    [w, setW] = useState(900)
  useEffect(() => {
    const o = new ResizeObserver(() => setW(box.current!.clientWidth))
    o.observe(box.current!)
    return () => o.disconnect()
  }, [])
  useEffect(() => {
    const el = box.current!,
      h = (e: WheelEvent) => {
        if (!e.ctrlKey) return
        e.preventDefault()
        useZoom.setState({ px: Math.min(1200, Math.max(20, scale.current * Math.exp(-e.deltaY * 0.002))) })
      }
    el.addEventListener('wheel', h, { passive: false })
    return () => el.removeEventListener('wheel', h)
  }, [])
  const scale = useRef(20),
    s = (scale.current = px || Math.max(20, (w - LABEL - 24) / d.duration)),
    groups = useMemo(() => {
      const g = new Map<string, string[]>()
      for (const p in d.tracks) {
        if (!d.tracks[p].length) continue
        const t = p.split('/')[0]
        g.set(t, [...(g.get(t) ?? []), p])
      }
      for (const v of d.devices)
        if (Object.values(v.screens).some(q => q.clips.length > 0) && !g.has('dev:' + v.id)) g.set('dev:' + v.id, [])
      for (const v of d.devices.slice(0, 6)) if (!g.has('dev:' + v.id)) g.set('dev:' + v.id, [])
      for (const o of d.overlays) if (!g.has('ov:' + o.id)) g.set('ov:' + o.id, [])
      for (const q of d.groups ?? []) if (!g.has('group:' + q.id)) g.set('group:' + q.id, [])
      if (!g.has('cam')) g.set('cam', [])
      const ord = ['cam', 'group', 'dev', 'ov', 'rig', 'light']
      return [...g].sort(
        (a, b) => (ord.indexOf(a[0].split(':')[0]) + 1 || 9) - (ord.indexOf(b[0].split(':')[0]) + 1 || 9)
      )
    }, [d])
  const snap = (t: number, not?: number) => {
    const c = [app().time, 0, d.duration, ...beats, ...Object.values(d.tracks).flatMap(k => k.map(q => q.t))].filter(
      q => q !== not
    )
    let b = snapTime(t),
      m = 7 / s
    for (const q of c)
      if (Math.abs(q - t) < m) {
        m = Math.abs(q - t)
        b = q
      }
    return b
  }
  const scrub = (e: React.PointerEvent) => {
    const el = e.currentTarget as HTMLElement,
      go = (x: number) => seek(snapTime((x - el.getBoundingClientRect().left) / s))
    el.setPointerCapture(e.pointerId)
    useApp.setState({ playing: false })
    go(e.clientX)
    const mv = (m: PointerEvent) => go(m.clientX),
      up = () => {
        el.removeEventListener('pointermove', mv)
        el.removeEventListener('pointerup', up)
      }
    el.addEventListener('pointermove', mv)
    el.addEventListener('pointerup', up)
  }
  const dragKeys = (e: React.PointerEvent, refs: KeyRef[]) => {
    e.stopPropagation()
    const el = e.currentTarget as HTMLElement
    let cur = keys
    const inSel = refs.every(r => cur.some(k => same(k, r)))
    if (e.shiftKey || e.ctrlKey) cur = inSel ? cur.filter(k => !refs.some(r => same(k, r))) : [...cur, ...refs]
    else if (!inSel) cur = refs
    useApp.setState({ keys: cur })
    void el
    const x0 = e.clientX,
      base = app().doc,
      t0 = refs[0].t,
      orig = cur
    let moved = false
    const mv = (m: PointerEvent) => {
        if (!moved && Math.abs(m.clientX - x0) < 3) return
        moved = true
        const dt = Math.max(-Math.min(...orig.map(k => k.t)), snap(t0 + (m.clientX - x0) / s, t0) - t0)
        edit(q => {
          q.tracks = structuredClone(base.tracks)
          for (const p of new Set(orig.map(k => k.path))) {
            const mine = orig.filter(k => k.path === p),
              rest = q.tracks[p].filter(k => !mine.some(r => Math.abs(r.t - k.t) < 0.004)),
              mv = q.tracks[p]
                .filter(k => mine.some(r => Math.abs(r.t - k.t) < 0.004))
                .map(k => ({ ...k, t: +(k.t + dt).toFixed(4) }))
            q.tracks[p] = [...rest.filter(k => !mv.some(n => Math.abs(n.t - k.t) < 0.004)), ...mv].sort(
              (a, b) => a.t - b.t
            )
          }
        }, 'keys')
        useApp.setState({ keys: orig.map(k => ({ path: k.path, t: +(k.t + dt).toFixed(4) })) })
      },
      up = () => {
        removeEventListener('pointermove', mv)
        removeEventListener('pointerup', up)
        removeEventListener('pointercancel', up)
        endGesture()
        if (!moved) seek(t0)
      }
    addEventListener('pointermove', mv)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', up)
  } // on the window: marks can be rebuilt mid-drag
  const mark = (key: React.Key, refs: KeyRef[], x: number) => (
    <button
      key={key}
      className={'mark' + (refs.some(r => keys.some(k => same(k, r))) ? ' on' : '')}
      style={{ left: x }}
      data-k={JSON.stringify(refs)}
      aria-label={`Keyframe at ${refs[0].t.toFixed(2)} seconds`}
      onPointerDown={e => dragKeys(e, refs)}
    />
  )
  const step = [0.1, 0.25, 0.5, 1, 2, 5, 10].find(q => q * s > 58) ?? 20,
    ticks = Array.from({ length: Math.floor((d.duration / step) * 5) + 1 }, (_, i) => (i * step) / 5),
    W = d.duration * s + 24
  const bar = (
    key: string,
    a: number,
    b: number,
    label: string,
    on: boolean,
    move: (a: number, b: number, what: 'l' | 'r' | 'm') => void,
    click: () => void
  ) => {
    const down = (e: React.PointerEvent) => {
      e.stopPropagation()
      click()
      const el = e.currentTarget as HTMLElement,
        what = ((e.target as HTMLElement).dataset.e ?? 'm') as 'l' | 'r' | 'm',
        x0 = e.clientX
      el.setPointerCapture(e.pointerId)
      const mv = (m: PointerEvent) => {
        const dt = (m.clientX - x0) / s
        if (Math.abs(m.clientX - x0) < 2) return
        if (what === 'l') move(Math.min(b - 0.1, Math.max(0, snap(a + dt))), b, what)
        else if (what === 'r') move(a, Math.max(a + 0.1, snap(b + dt)), what)
        else {
          const n = Math.max(0, snap(a + dt))
          move(n, n + b - a, what)
        }
      }
      const up = () => {
        el.removeEventListener('pointermove', mv)
        el.removeEventListener('pointerup', up)
        endGesture()
      }
      el.addEventListener('pointermove', mv)
      el.addEventListener('pointerup', up)
    }
    return (
      <div
        key={key}
        className={'bar' + (on ? ' on' : '')}
        style={{ left: a * s, width: Math.max(12, (b - a) * s) }}
        title={label}
        onPointerDown={down}
      >
        <u data-e="l" style={{ left: 0 }} />
        {label}
        <u data-e="r" style={{ right: 0 }} />
      </div>
    )
  }
  const gone = (t: string) => {
    const [k, id] = t.split(':')
    return !!(k === 'dev' ? d.devices : k === 'ov' ? d.overlays : (d.groups ?? [])).find((q: any) => q.id === id)
      ?.hidden
  }
  const lanes: React.ReactNode[] = [],
    style = { width: LABEL + W }
  if (d.shots?.length)
    lanes.push(
      <div key="shots" className="lane" style={style}>
        <div className="h">
          <span className="twist" />
          <Clapperboard size={14} />
          Shots
        </div>
        <div className="b">
          {d.shots.map((q, i) => (
            <ShotBlock key={q.id} i={i} s={s} />
          ))}
        </div>
      </div>
    )
  for (const [t, ps] of groups) {
    const all = new Map<string, KeyRef[]>()
    for (const p of ps)
      for (const k of d.tracks[p]) {
        const q = k.t.toFixed(2)
        all.set(q, [...(all.get(q) ?? []), { path: p, t: k.t }])
      }
    const [k, id] = t.split(':'),
      o = k === 'ov' ? d.overlays.find(q => q.id === id) : undefined,
      v = k === 'dev' ? d.devices.find(q => q.id === id) : undefined,
      exp = open[t],
      bl = blocksOf(d, t),
      rows = stack(bl),
      tall = Math.max(1, ...rows.map(r => r + 1)),
      I = iconOf(d, t)
    lanes.push(
      <div
        key={t}
        className={'lane main' + (t === sel ? ' on' : '')}
        style={{ ...style, height: 4 + tall * 26 }}
        data-lane={t}
      >
        <div
          className="h"
          onClick={() =>
            k === 'set' || k === 'bg' || k === 'shadow'
              ? useApp.setState({ lib: 'Background' })
              : k === 'rig'
                ? useApp.setState({ lib: 'Light' })
                : select(['cam', 'dev', 'ov', 'light', 'group'].includes(k) ? t : 'scene')
          }
        >
          <button
            className="twist"
            aria-label={exp ? 'Collapse' : 'Expand'}
            style={{ visibility: ps.length ? 'visible' : 'hidden' }}
            onClick={e => {
              e.stopPropagation()
              setOpen({ ...open, [t]: !exp })
            }}
          >
            <ChevronRight size={12} style={{ rotate: exp ? '90deg' : undefined }} />
          </button>
          <I size={14} strokeWidth={1.75} />
          <span className="truncate">{nameOf(d, t)}</span>
          {['cam', 'dev', 'ov', 'group'].includes(k) && (
            <span className="acts">
              {k !== 'cam' && (
                <button
                  aria-label={(gone(t) ? 'Show ' : 'Hide ') + nameOf(d, t)}
                  onClick={e => {
                    e.stopPropagation()
                    setHidden(t, !gone(t))
                  }}
                >
                  {gone(t) ? <EyeOff size={13} /> : <Eye size={13} />}
                </button>
              )}
              <button
                aria-label={'Add a block for ' + nameOf(d, t)}
                title="Add a motion block at the playhead"
                onClick={e => {
                  e.stopPropagation()
                  select(t)
                  startBlock(t)
                }}
              >
                <Plus size={14} />
              </button>
            </span>
          )}
        </div>
        <div className="b sum">
          {o &&
            o.kind !== 'text3d' &&
            bar(
              'o',
              o.start,
              Math.min(o.end, d.duration),
              '',
              t === sel,
              (a, b) =>
                edit(q => {
                  const z = q.overlays.find(x => x.id === id)!
                  z.start = +a.toFixed(3)
                  z.end = b >= d.duration - 0.01 ? 1e4 : +b.toFixed(3)
                }, 'ovbar'),
              () => select(t)
            )}
          {bl.map((q, i) => {
            const ends = (t: number) =>
              [...all.values()].flat().filter(r => q.paths.includes(r.path) && Math.abs(r.t - t) < 0.006)
            return (
              <MotionBlock
                key={q.id[0] === '~' ? 'free' + i : q.id}
                b={q}
                s={s}
                row={rows[i]}
                snap={snap}
                a={ends(q.t)}
                z={ends(q.t + q.dur)}
                keys={keys}
              />
            )
          })}
          {[...all]
            .filter(([, r]) =>
              r.some(z => !bl.some(q => q.paths.includes(z.path) && z.t > q.t - 0.006 && z.t < q.t + q.dur + 0.006))
            )
            .map(([, r], i) => mark(r.map(z => z.path).join() + r.length + i, r, r[0].t * s))}
        </div>
      </div>
    )
    if (v)
      for (const sid in v.screens) {
        const cs = v.screens[sid].clips
        if (cs.length)
          lanes.push(
            <div key={t + sid} className="lane sub" style={style}>
              <div className="h">{sid === 'main' ? 'Screen' : 'Cover screen'}</div>
              <div className="b">
                {cs.map((c, i) => {
                  const m = library.get(c.media)?.meta,
                    end =
                      cs[i + 1]?.start ??
                      (m?.kind === 'video' && !c.loop
                        ? Math.min(d.duration, c.start + (m.dur - c.trim) / c.speed)
                        : c.to !== c.from
                          ? Math.min(d.duration, c.start + c.dur)
                          : d.duration)
                  return bar(
                    c.id,
                    c.start,
                    end,
                    m?.name ?? '',
                    t === sel,
                    (a, b, what) =>
                      edit(q => {
                        const z = q.devices.find(x => x.id === id)!.screens[sid].clips.find(x => x.id === c.id)!
                        if (what === 'l' && (m?.kind === 'video' || m?.kind === 'code'))
                          z.trim = Math.max(0, +(c.trim + (a - c.start) * c.speed).toFixed(3))
                        if (what === 'r') z.dur = +(b - a).toFixed(3)
                        else z.start = +a.toFixed(3)
                      }, 'clip'),
                    () => select(t)
                  )
                })}
              </div>
            </div>
          )
      }
    if (exp)
      for (const p of ps) {
        const kf = d.tracks[p]
        lanes.push(
          <div key={p} className="lane sub" style={style}>
            <div className="h">{PROP_NAMES[p.split('/').pop()!] ?? p.split('/').pop()}</div>
            <div className="b">
              {kf.length > 1 && (
                <i className="run" style={{ left: kf[0].t * s, width: (kf[kf.length - 1].t - kf[0].t) * s }} />
              )}
              {kf.map((q, i) => mark(i, [{ path: p, t: q.t }], q.t * s))}
            </div>
          </div>
        )
      }
  }
  for (const [i, a] of d.audio.entries()) {
    const m = library.get(a.media)?.meta,
      show = () => useApp.setState({ lib: 'Audio' })
    lanes.push(
      <div key={a.id} className="lane" style={style}>
        <div className="h" onClick={show}>
          <span className="twist" />
          <AudioLines size={14} strokeWidth={1.75} />
          Sound
        </div>
        <div className="b">
          {bar(
            a.id,
            a.start,
            Math.min(d.duration, a.start + a.dur),
            m?.name ?? 'Missing file',
            false,
            (x, y, what) =>
              edit(q => {
                const z = q.audio[i]
                if (what === 'l') {
                  z.trim = Math.max(0, a.trim + x - a.start)
                  z.dur = a.dur - (x - a.start)
                }
                if (what === 'r') z.dur = y - x
                z.start = +x.toFixed(3)
              }, 'aud'),
            show
          )}
        </div>
      </div>
    )
  }
  const marquee = (e: React.PointerEvent) => {
    const el = box.current!,
      r = el.getBoundingClientRect(),
      hit = e.target as HTMLElement
    // from a row, or from the empty space under them
    if (e.button || !(hit.classList.contains('b') || (hit === el && e.clientX > r.left + LABEL))) return
    const at = (m: { clientX: number; clientY: number }) => [
        m.clientX - r.left + el.scrollLeft,
        m.clientY - r.top + el.scrollTop,
      ],
      [x0, y0] = at(e),
      was = e.shiftKey ? keys : []
    el.setPointerCapture(e.pointerId)
    if (!e.shiftKey) useApp.setState({ keys: [] })
    const mv = (m: PointerEvent) => {
        const [x, y] = at(m),
          q: [number, number, number, number] = [Math.min(x, x0), Math.min(y, y0), Math.abs(x - x0), Math.abs(y - y0)]
        if (q[2] + q[3] < 5) return
        setRub(q)
        const got: KeyRef[] = [...was]
        el.querySelectorAll<HTMLElement>('.mark').forEach(k => {
          const b = k.getBoundingClientRect(),
            cx = (b.left + b.right) / 2 - r.left + el.scrollLeft,
            cy = (b.top + b.bottom) / 2 - r.top + el.scrollTop
          if (cx >= q[0] && cx <= q[0] + q[2] && cy >= q[1] && cy <= q[1] + q[3])
            for (const n of JSON.parse(k.dataset.k!) as KeyRef[]) if (!got.some(g => same(g, n))) got.push(n)
        })
        useApp.setState({ keys: got })
      },
      up = () => {
        el.removeEventListener('pointermove', mv)
        el.removeEventListener('pointerup', up)
        setRub(null)
      }
    el.addEventListener('pointermove', mv)
    el.addEventListener('pointerup', up)
  }
  const grip = (e: React.PointerEvent) => {
    const el = e.currentTarget as HTMLElement,
      y = e.clientY
    el.setPointerCapture(e.pointerId)
    const mv = (m: PointerEvent) => setHt(Math.min(innerHeight * 0.6, Math.max(110, ht + y - m.clientY))),
      up = () => {
        el.removeEventListener('pointermove', mv)
        el.removeEventListener('pointerup', up)
      }
    el.addEventListener('pointermove', mv)
    el.addEventListener('pointerup', up)
  }
  return (
    <section
      className="time relative flex shrink-0 flex-col bg-background"
      style={{ height: ht }}
      aria-label="Timeline"
    >
      <div className="grip absolute -top-1 right-0 left-0 z-10 h-2 cursor-ns-resize" onPointerDown={grip} />
      <div className="lanes" ref={box} onPointerDown={marquee}>
        <div className="lane ruler" style={style}>
          <div className="h" />
          <div className="b" onPointerDown={scrub}>
            {ticks.map((t, i) => (
              <i key={i} className={'tick' + (i % 5 ? '' : ' big')} style={{ left: t * s }}>
                {i % 5 ? null : <span>{+t.toFixed(2)}</span>}
              </i>
            ))}
            {beats.map(b => (
              <i key={b} className="tick beat" style={{ left: b * s }} />
            ))}
          </div>
        </div>
        {lanes}
        {rub && <i className="rub" style={{ left: rub[0], top: rub[1], width: rub[2], height: rub[3] }} />}
        {!lanes.length && (
          <p className="nokeys max-w-md px-5 py-3 text-xs leading-relaxed text-muted-foreground">
            Nothing moves yet. Open Motion in the panel and pick a move, or turn on Animate, go to another moment and
            change anything.
          </p>
        )}
        <Playhead s={s} />
      </div>
    </section>
  )
}
const Playhead = ({ s }: { s: number }) => {
  const t = useApp(q => q.time)
  return <i className="head" style={{ left: LABEL + t * s, height: '100%', minHeight: '100%' }} />
}

// ── blocks ───────────────────────────────────────────────────────────────

/** Rows so that two moves of one object at the same time sit under each other. */
function stack(l: Block[]) {
  const end: number[] = []
  return l.map(b => {
    let r = end.findIndex(e => e <= b.t + 0.006)
    if (r < 0) r = end.length
    end[r] = b.t + b.dur
    return r
  })
}
/** Drag the middle to move it, either diamond to stretch it. A click opens its settings. */
function MotionBlock({
  b,
  s,
  row,
  snap,
  a,
  z,
  keys,
}: {
  b: Block
  s: number
  row: number
  snap: (t: number, not?: number) => number
  a: KeyRef[]
  z: KeyRef[]
  keys: KeyRef[]
}) {
  const on = useApp(q => q.block === b.id)
  const down = (e: React.PointerEvent) => {
    if (e.button) return
    e.stopPropagation()
    const what = (e.target as HTMLElement).dataset.end as 'a' | 'z' | undefined,
      x0 = e.clientX,
      base = app().doc,
      [lo, hi] = room(base, b),
      end = b.t + b.dur,
      top = Math.min(hi, base.duration)
    let moved = false,
      id = b.id
    const mv = (m: PointerEvent) => {
        if (!moved && Math.abs(m.clientX - x0) < 3) return
        moved = true
        const dt = (m.clientX - x0) / s
        let t = b.t,
          dur = b.dur
        if (what === 'a') {
          t = Math.min(end - 0.1, Math.max(lo, snap(b.t + dt, b.t)))
          dur = end - t
        } else if (what === 'z') dur = Math.max(0.1, Math.min(top, snap(end + dt, end)) - b.t)
        else t = Math.max(lo, Math.min(top - dur, snap(b.t + dt, b.t)))
        edit(d => {
          // always from where the drag began, so passing over other keys leaves them alone
          d.tracks = structuredClone(base.tracks)
          d.blocks = structuredClone(base.blocks)
          const q = own(d, b)
          retime(d, q, t, dur)
          id = q.id
        }, 'block')
        useApp.setState({ block: id })
      },
      up = () => {
        removeEventListener('pointermove', mv)
        removeEventListener('pointerup', up)
        removeEventListener('pointercancel', up)
        endGesture()
        if (moved) return
        select(b.on)
        useApp.setState({ block: b.id, playing: false, keys: what ? (what === 'a' ? a : z) : [] })
        seek(what === 'z' ? end : what === 'a' ? b.t : Math.min(end, Math.max(b.t, app().time)))
      }
    addEventListener('pointermove', mv)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', up)
  }
  const lit = (l: KeyRef[]) => l.some(r => keys.some(k => same(k, r)))
  return (
    <div
      className={'mblock' + (on ? ' on' : '')}
      style={{ left: b.t * s, width: Math.max(14, b.dur * s), top: 4 + row * 26 }}
      title={`${b.name}, ${b.dur.toFixed(1)} s`}
      data-block={b.move ?? 'free'}
      onPointerDown={down}
    >
      <button
        className={'mark a' + (lit(a) ? ' on' : '')}
        data-end="a"
        data-k={JSON.stringify(a)}
        aria-label={`${b.name} starts at ${b.t.toFixed(2)} seconds`}
      />
      <span>
        {b.back ? '↩ ' : ''}
        {b.dur * s > 70 && b.move ? b.name : ''}
      </span>
      <button
        className={'mark z' + (lit(z) ? ' on' : '')}
        data-end="z"
        data-k={JSON.stringify(z)}
        aria-label={`${b.name} ends at ${(b.t + b.dur).toFixed(2)} seconds`}
      />
    </div>
  )
}

// ── shots ────────────────────────────────────────────────────────────────

function ShotBlock({ i, s }: { i: number; s: number }) {
  const q = useApp(z => z.doc.shots![i]),
    on = useApp(z => z.time >= q.start - 1e-3 && z.time < q.end - 1e-3),
    [name, setName] = useState(false)
  return (
    <Popover open={name} onOpenChange={setName}>
      <PopoverAnchor asChild>
        <button
          className={'shot' + (on ? ' on' : '')}
          style={{ left: q.start * s + 1, width: Math.max(10, (q.end - q.start) * s - 2) }}
          title={`${q.name}, ${(q.end - q.start).toFixed(1)} s. Double-click to rename`}
          onClick={() => {
            useApp.setState({ playing: false })
            select('cam')
            seek(q.start)
          }}
          onDoubleClick={() => setName(true)}
        >
          {q.name}
        </button>
      </PopoverAnchor>
      <PopoverContent
        className="flex w-56 gap-1.5 p-2"
        onOpenAutoFocus={e => {
          e.preventDefault()
          ;(e.currentTarget as HTMLElement).querySelector('input')?.select()
        }}
      >
        <Input
          aria-label="Shot name"
          defaultValue={q.name}
          onChange={e =>
            edit(d => {
              d.shots![i].name = e.target.value
            }, 'shotname')
          }
          onKeyDown={e => {
            if (e.key === 'Enter') setName(false)
          }}
        />
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            joinShot(i)
            setName(false)
          }}
        >
          Join
        </Button>
      </PopoverContent>
    </Popover>
  )
}
const CAM = [
  'on',
  'tu',
  'tv',
  'tx',
  'ty',
  'tz',
  'az',
  'el',
  'roll',
  'dist',
  'focal',
  'fstop',
  'focusOn',
  'fu',
  'fv',
  'focus',
  'sx',
  'sy',
] as const
/** Cut here: the camera jumps, so what comes after can be framed on its own. */
export function addCut() {
  const { doc, time } = app(),
    t = snapTime(time)
  if (t < 0.1 || t > doc.duration - 0.1) {
    toast('Move the playhead to where the cut should be.', true)
    return
  }
  if (doc.shots?.some(q => Math.abs(q.start - t) < 0.02)) return
  const now = evalDoc(doc, t).cam
  edit(d => {
    for (const k of CAM) {
      const p = 'cam/' + k,
        v = (now as any)[k] ?? (k === 'on' ? '' : 0),
        old = d.tracks[p] ?? []
      d.tracks[p] = [
        ...(old.some(q => q.t < t) ? old.filter(q => q.t < t - 2e-3) : [{ t: 0, v, e: 'hold' }]),
        { t: +(t - 1e-3).toFixed(4), v, e: 'hold' },
        { t, v },
        ...old.filter(q => q.t > t + 2e-3),
      ]
    }
    const list = d.shots?.length ? d.shots : [{ id: uid(), name: 'Shot 1', start: 0, end: d.duration }],
      i = list.findIndex(q => t > q.start && t < q.end)
    d.shots =
      i < 0
        ? list
        : [
            ...list.slice(0, i),
            { ...list[i], end: t },
            { id: uid(), name: `Shot ${list.length + 1}`, start: t, end: list[i].end },
            ...list.slice(i + 1),
          ]
  })
  select('cam')
  useApp.setState({ animate: true, playing: false })
  seek(t)
}
/** Take a cut out again. The shot before it runs on. */
function joinShot(i: number) {
  if (!i) return
  edit(d => {
    const s = d.shots!,
      t = s[i].start
    for (const k of CAM) {
      const p = 'cam/' + k
      if (d.tracks[p]) {
        d.tracks[p] = d.tracks[p].filter(q => Math.abs(q.t - t) > 2e-3)
        if (!d.tracks[p].length) delete d.tracks[p]
      }
    }
    s[i - 1].end = s[i].end
    s.splice(i, 1)
    if (s.length === 1) delete d.shots
  })
}

// ── transport ────────────────────────────────────────────────────────────

export const play = () =>
  useApp.setState(q => ({ playing: !q.playing, time: !q.playing && q.time >= q.doc.duration - 0.01 ? 0 : q.time }))
const clock = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`
const Clock = () => {
  const t = useApp(q => q.time),
    len = useApp(q => q.doc.duration)
  return (
    <div className="clock flex gap-1.5 px-1.5 text-xs whitespace-nowrap tabular-nums">
      <span className="well rounded-full px-3 py-1.5">{clock(t)}</span>
      <span className="well rounded-full px-3 py-1.5 text-muted-foreground">{clock(len)}</span>
    </div>
  )
}
/** Playback controls. They stay when the timeline is folded away. */
export function Transport() {
  const playing = useApp(q => q.playing),
    loop = useApp(q => q.loop),
    an = useApp(q => q.animate),
    keys = useApp(q => q.keys),
    dock = useApp(q => q.dock)
  return (
    <div className="tbar flex h-12 shrink-0 items-center gap-1 overflow-x-auto border-t bg-background px-2.5 [scrollbar-width:none]">
      <Tip text="To the start" keys="Home" side="top">
        <Button variant="ghost" size="icon-sm" aria-label="Go to start" onClick={() => seek(0)}>
          <SkipBack />
        </Button>
      </Tip>
      <Tip text={playing ? 'Pause' : 'Play'} keys="Space" side="top">
        <Button
          variant="ghost"
          size="icon"
          aria-label={playing ? 'Pause' : 'Play'}
          className="text-foreground"
          onClick={play}
        >
          {playing ? <Pause fill="currentColor" strokeWidth={0} /> : <Play fill="currentColor" strokeWidth={0} />}
        </Button>
      </Tip>
      <Tip text="Loop" side="top">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Loop"
          aria-pressed={loop}
          className={cn(loop && 'text-foreground')}
          style={{ opacity: loop ? 1 : 0.55 }}
          onClick={() => useApp.setState({ loop: !loop })}
        >
          <Repeat />
        </Button>
      </Tip>
      <Clock />
      <span className="mx-1 hidden h-4 w-px bg-border md:block" />
      <Tip text="Every change leaves a keyframe at the playhead" keys="A" side="top">
        <Button
          variant="ghost"
          size="sm"
          className={cn('rec hidden md:inline-flex', an && 'on bg-time-soft text-foreground hover:bg-time-soft')}
          aria-pressed={an}
          onClick={() => useApp.setState({ animate: !an })}
        >
          <i className="size-2 rotate-45 rounded-[1.5px]" style={{ background: an ? 'var(--time)' : 'currentColor' }} />
          Animate
        </Button>
      </Tip>
      <Tip text="Add a camera block at the playhead" keys="B" side="top">
        <Button
          variant="ghost"
          size="sm"
          className="hidden md:inline-flex"
          onClick={() => (select('cam'), startBlock('cam'))}
        >
          <Video />
          Camera
          <Plus className="-ml-1 size-3!" />
        </Button>
      </Tip>
      <Tip text="Start a new shot at the playhead" keys="C" side="top">
        <Button variant="ghost" size="sm" className="hidden md:inline-flex" onClick={addCut}>
          <Scissors className="size-3.5" />
          Cut
        </Button>
      </Tip>
      {keys.length > 0 && <EasePick keys={keys} />}
      <span className="flex-1" />
      <div className="hidden md:flex">
        <Status />
      </div>
      {dock && <Zoom />}
      <Tip text={dock ? 'Hide the timeline' : 'Show the timeline'} keys="T" side="top">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Timeline"
          aria-pressed={dock}
          onClick={() => useApp.setState({ dock: !dock })}
        >
          {dock ? <PanelBottomClose /> : <PanelBottomOpen />}
        </Button>
      </Tip>
    </div>
  )
}
const Zoom = () => {
  const z = useZoom()
  return (
    <div className="ml-2 flex w-28 items-center gap-1">
      <Slider
        aria-label="Timeline zoom"
        min={0}
        max={100}
        step={0.5}
        value={[z.px ? (Math.log(z.px / 20) / Math.log(30)) * 100 : 0]}
        onValueChange={([v]) => useZoom.setState({ px: v ? 20 * 30 ** (v / 100) : 0 })}
      />
    </div>
  )
}
/** What the picture on the stage is made of right now. */
function Status() {
  const st = useApp(s => s.stage),
    playing = useApp(s => s.playing),
    mode = useApp(s => s.mode),
    rt = playing || mode === 'realtime' || st.engine === 'realtime',
    done = st.spp >= st.target
  return (
    <div
      className="meter flex min-w-0 items-center gap-2 truncate text-xs whitespace-nowrap text-muted-foreground tabular-nums"
      role="status"
    >
      {st.note ||
        (rt ? (
          'Preview'
        ) : done ? (
          'Ray traced'
        ) : (
          <>
            Ray tracing
            <i className="h-[3px] w-12 overflow-hidden rounded-full bg-input">
              <u
                className="block h-full bg-foreground/70"
                style={{ width: `${(st.spp / Math.max(1, st.target)) * 100}%` }}
              />
            </i>
          </>
        ))}
    </div>
  )
}

function EasePick({ keys }: { keys: KeyRef[] }) {
  const d = useApp(q => q.doc),
    cur = keys.map(k => d.tracks[k.path]?.find(q => Math.abs(q.t - k.t) < 0.004)).filter(Boolean) as Key[],
    e = cur[0]?.e ?? 'smooth'
  const set = (v: Ease) =>
    edit(q => {
      for (const k of keys) {
        const z = q.tracks[k.path]?.find(x => Math.abs(x.t - k.t) < 0.004)
        if (z) z.e = v
      }
    }, 'ease')
  return (
    <>
      <span className="mx-1 h-4 w-px bg-border" />
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="ghost" size="sm" className="ease text-foreground">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
              <polyline
                points={Array.from({ length: 17 }, (_, i) => `${2 + i * 0.75},${14 - ease(e, i / 16) * 12}`).join(' ')}
              />
            </svg>
            {Array.isArray(e) ? 'Custom' : EASES[e]?.name}
            <span className="text-muted-foreground">
              {keys.length} {keys.length === 1 ? 'key' : 'keys'}
            </span>
          </Button>
        </PopoverTrigger>
        <PopoverContent side="top" align="start" className="flex gap-3">
          <Curve e={e} set={set} />
          <div className="grid max-h-[206px] w-36 content-start overflow-y-auto">
            {Object.entries(EASES).map(([k, q]) => (
              <button
                key={k}
                className={cn(
                  'h-7 rounded-sm px-2 text-[13px] outline-none hover:bg-accent focus-visible:bg-accent',
                  k === e && 'bg-secondary font-medium'
                )}
                onClick={() => set(k)}
              >
                {q.name}
              </button>
            ))}
          </div>
        </PopoverContent>
      </Popover>
      <Button variant="ghost" size="icon-sm" aria-label="Delete keyframes" title="Delete (Del)" onClick={deleteKeys}>
        <Trash2 />
      </Button>
    </>
  )
}
function Curve({ e, set }: { e: Ease; set: (v: Ease) => void }) {
  const S = 206,
    m = 38,
    X = (x: number) => m + x * (S - 2 * m),
    Y = (y: number) => S - m - y * (S - 2 * m),
    b = Array.isArray(e) ? e : (EASES[e]?.b as [number, number, number, number] | undefined),
    pts = Array.from({ length: 61 }, (_, i) => `${X(i / 60)},${Y(ease(e, i / 60))}`).join(' '),
    svg = useRef<SVGSVGElement>(null),
    grab = (i: 0 | 1) => (p: React.PointerEvent) => {
      const el = p.currentTarget as Element
      el.setPointerCapture(p.pointerId)
      const mv = (q: Event) => {
          const r = svg.current!.getBoundingClientRect(),
            z = q as PointerEvent,
            x = Math.min(1, Math.max(0, (z.clientX - r.left - m) / (S - 2 * m))),
            y = Math.min(1.8, Math.max(-0.8, (S - m - (z.clientY - r.top)) / (S - 2 * m))),
            n = [...b!] as [number, number, number, number]
          n[i * 2] = +x.toFixed(3)
          n[i * 2 + 1] = +y.toFixed(3)
          set(n)
        },
        up = () => {
          el.removeEventListener('pointermove', mv)
          el.removeEventListener('pointerup', up)
          endGesture()
        }
      el.addEventListener('pointermove', mv)
      el.addEventListener('pointerup', up)
    }
  return (
    <svg ref={svg} className="curve rounded-md bg-secondary" width={S} height={S}>
      <rect x={m} y={m} width={S - 2 * m} height={S - 2 * m} fill="none" stroke="var(--border)" />
      <polyline points={pts} fill="none" stroke="var(--foreground)" strokeWidth="2" />
      {b &&
        ([0, 1] as const).map(i => (
          <g key={i}>
            <line x1={X(i)} y1={Y(i)} x2={X(b[i * 2])} y2={Y(b[i * 2 + 1])} stroke="var(--time)" />
            <circle
              cx={X(b[i * 2])}
              cy={Y(b[i * 2 + 1])}
              r="6"
              fill="var(--time)"
              stroke="var(--time)"
              style={{ cursor: 'grab' }}
              onPointerDown={grab(i)}
            />
          </g>
        ))}
    </svg>
  )
}
let clip: { path: string; key: Key }[] = []
export function copyKeys() {
  const { keys, doc } = app()
  clip = keys
    .map(k => ({ path: k.path, key: structuredClone(doc.tracks[k.path]?.find(q => Math.abs(q.t - k.t) < 0.004)!) }))
    .filter(q => q.key)
  return clip.length
}
/** Paste at the playhead. Keys from one object land on the selected object of the same kind. */
export function pasteKeys() {
  if (!clip.length) return false
  const { time, sel } = app(),
    t0 = Math.min(...clip.map(c => c.key.t)),
    t = snapTime(time),
    refs: KeyRef[] = []
  edit(d => {
    for (const c of clip) {
      const own = c.path.split('/')[0],
        path = own.includes(':') && sel.split(':')[0] === own.split(':')[0] ? c.path.replace(own, sel) : c.path,
        k = (d.tracks[path] ??= []),
        nt = +(t + c.key.t - t0).toFixed(4)
      d.tracks[path] = [...k.filter(q => Math.abs(q.t - nt) > 0.004), { ...structuredClone(c.key), t: nt }].sort(
        (a, b) => a.t - b.t
      )
      refs.push({ path, t: nt })
    }
  })
  useApp.setState({ keys: refs })
  return true
}
export function deleteKeys() {
  const { keys, block, doc } = app()
  if (!keys.length) {
    const b = block && findBlock(doc, block)
    if (!b) return false
    edit(d => erase(d, b))
    useApp.setState({ block: '' })
    return true
  }
  edit(d => {
    for (const k of keys) {
      const q = d.tracks[k.path]
      if (!q) continue
      const last = q.length === 1 ? q[0].v : null
      d.tracks[k.path] = q.filter(z => Math.abs(z.t - k.t) > 0.004)
      if (!d.tracks[k.path].length) {
        delete d.tracks[k.path]
        if (last !== null) {
          const [tg, ...r] = k.path.split('/'),
            [a, id] = tg.split(':')
          let o: any =
            a === 'dev'
              ? d.devices.find(z => z.id === id)
              : a === 'ov'
                ? d.overlays.find(z => z.id === id)
                : a === 'light'
                  ? d.rig.lights.find(z => z.id === id)
                  : a === 'doc'
                    ? d
                    : (d as any)[a]
          for (const x of r.slice(0, -1)) o = o?.[x]
          if (o) o[r[r.length - 1]] = last
        }
      }
    }
  })
  useApp.setState({ keys: [] })
  return true
}
