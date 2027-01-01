import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  AudioLines,
  Aperture,
  Box,
  Camera,
  ChevronDown,
  ChevronRight,
  Image,
  Laptop,
  Lightbulb,
  MapPin,
  Palette,
  Smartphone,
  Square,
  Group as GroupIcon,
  Type,
  type LucideIcon,
} from 'lucide-react'
import { app, edit, endGesture, setProp, snapTime, toggleKey, useApp } from '../core/store'
import { evalDoc, getProp, type DeviceItem, type Doc, type Overlay } from '../core/doc'
import { FLATS, SOLIDS } from '../engine/shapes'
import { deviceById } from '../engine/devices/library'
import { cn } from '../lib/utils'
import { Input } from './components/input'
import { Popover, PopoverContent, PopoverTrigger } from './components/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './components/select'
import { Slider } from './components/slider'
import { Switch } from './components/switch'
import { ToggleGroup, ToggleGroupItem } from './components/toggle-group'

let lastDoc: Doc | null = null,
  lastT = -1,
  lastE: Doc
/** The document as it looks at the playhead, shared by every control. */
export const nowDoc = () => {
  const { doc, time } = app()
  if (doc !== lastDoc || time !== lastT) {
    lastDoc = doc
    lastT = time
    lastE = evalDoc(doc, time, true)
  }
  return lastE
}
export const useNow = <T,>(f: (d: Doc) => T) => useApp(() => f(nowDoc()))

// ── numbers ──────────────────────────────────────────────────────────────

/** Drag to change, click to type. Shift is fine, Ctrl is coarse. */
export function useScrub(get: () => number, set: (v: number) => void, step: number, click?: () => void) {
  return (e: React.PointerEvent) => {
    if (e.button) return
    const el = e.currentTarget as HTMLElement,
      x0 = e.clientX
    let last = x0,
      v = get(),
      moved = false
    el.setPointerCapture(e.pointerId)
    const mv = (m: PointerEvent) => {
      if (!moved && Math.abs(m.clientX - x0) < 3) return
      moved = true
      v += (m.clientX - last) * step * (m.shiftKey ? 0.1 : m.ctrlKey ? 5 : 1)
      last = m.clientX
      set(v)
    }
    const up = () => {
      for (const t of ['pointermove', 'pointerup', 'pointercancel'] as const)
        el.removeEventListener(t, t === 'pointermove' ? mv : up)
      endGesture()
      if (!moved) click?.()
    }
    el.addEventListener('pointermove', mv)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
  }
}

export interface NumP {
  value: number
  onChange: (v: number) => void
  label?: string
  min?: number
  max?: number
  step?: number
  unit?: string
  pre?: string
  /** Letter shown inside the field. */ axis?: string
  /** Limits only guide the slider; typing may go past them. */ soft?: boolean
  /** No slider, only the field. */ bare?: boolean
}
const dpOf = (step: number) => (step >= 1 ? 0 : step >= 0.1 ? 1 : 2)

/** The field on its own. */
export function NumField({
  value,
  onChange,
  min = -1e6,
  max = 1e6,
  step = 1,
  unit,
  label,
  soft,
  pre,
  axis,
  className,
}: NumP & { className?: string }) {
  const [typing, setTyping] = useState(false),
    ref = useRef(value)
  ref.current = value
  const range = max - min < 1e5
  const lim = (v: number) => Math.min(soft ? 1e6 : max, Math.max(soft ? -1e6 : min, v)),
    round = (v: number) => +(Math.round(v / step) * step).toFixed(4)
  let acc = value
  const down = useScrub(
    () => (acc = ref.current),
    v => {
      acc = lim(v)
      const r = round(acc)
      if (r !== ref.current) onChange(r)
    },
    range ? Math.max(step * 0.25, (max - min) / 260) : step,
    () => setTyping(true)
  )
  const commit = (s: string) => {
    const v = parseFloat(s.replace(',', '.'))
    if (isFinite(v) && v !== +value.toFixed(3)) onChange(lim(v))
    setTyping(false)
  }
  return (
    <div
      className={cn('num', className)}
      role="spinbutton"
      aria-label={label}
      aria-valuenow={+value.toFixed(3)}
      aria-valuemin={range ? min : undefined}
      aria-valuemax={range ? max : undefined}
      tabIndex={typing ? -1 : 0}
      onPointerDown={typing ? undefined : down}
      onKeyDown={e => {
        if (typing) return
        if (e.key === 'Enter' || /^[\d.-]$/.test(e.key)) {
          if (e.key === 'Enter') e.preventDefault()
          e.stopPropagation()
          setTyping(true)
          return
        }
        const k =
          e.key === 'ArrowUp' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? -1 : 0
        if (k) {
          e.preventDefault()
          e.stopPropagation()
          onChange(round(lim(value + k * step * (e.shiftKey ? 10 : 1))))
        }
      }}
    >
      {axis && <span className="axis">{axis}</span>}
      {typing ? (
        <input
          autoFocus
          aria-label={label}
          defaultValue={+value.toFixed(3)}
          onFocus={e => e.target.select()}
          onBlur={e => commit(e.target.value)}
          onKeyDown={e => {
            e.stopPropagation()
            if (e.key === 'Enter') e.currentTarget.blur()
            if (e.key === 'Escape') setTyping(false)
          }}
        />
      ) : (
        <span className="text">
          {pre}
          {value.toFixed(dpOf(step))}
          {unit && <span className="unit">{unit}</span>}
        </span>
      )}
    </div>
  )
}

/** Slider and field together when there is a range, otherwise a field. */
export function Num(p: NumP) {
  const { min = -1e6, max = 1e6, step = 1, value, onChange, label, bare } = p
  if (bare || max - min >= 1e5) return <NumField {...p} className="w-auto! flex-1!" />
  const both = min < 0 && max > 0
  return (
    <>
      <Slider
        aria-label={label + ' slider'}
        min={min}
        max={max}
        step={step}
        value={[Math.min(max, Math.max(min, value))]}
        origin={both ? 0 : undefined}
        onValueChange={([v]) => onChange(+v.toFixed(4))}
        onValueCommit={endGesture}
      />
      <NumField {...p} />
    </>
  )
}

export function KeyBtn({ path }: { path: string | string[] }) {
  const paths = Array.isArray(path) ? path : [path]
  const state = useApp(s => {
    const all = paths.map(p => s.doc.tracks[p] ?? [])
    return all.every(k => !k.length)
      ? ''
      : all.some(k => k.some(q => Math.abs(q.t - snapTime(s.time)) < 0.008))
        ? 'on'
        : 'has'
  })
  const name = paths[0].split('/').pop()
  const flip = () => {
    const s = app(),
      t = snapTime(s.time)
    for (const p of paths) {
      const has = s.doc.tracks[p]?.some(q => Math.abs(q.t - t) < 0.008)
      if (!!has === (state === 'on')) toggleKey(p)
    }
  }
  return (
    <button
      className={cn('key', state)}
      title={state === 'on' ? 'Remove this keyframe' : 'Add a keyframe here'}
      aria-label={(state === 'on' ? 'Remove keyframe for ' : 'Add keyframe for ') + name}
      onClick={flip}
    />
  )
}

// ── rows ─────────────────────────────────────────────────────────────────

/** A labelled control without keyframes. */
export const Row = ({ label, children }: { label: string; children: ReactNode; tall?: boolean }) => (
  <div className="field">
    <span className="name" title={label}>
      {label}
    </span>
    <div className="body">{children}</div>
  </div>
)

/** A number bound to a document path, with its keyframe mark. */
export function Prop({
  path,
  label,
  k = 1,
  ...p
}: { path: string; label: string; k?: number } & Omit<NumP, 'value' | 'onChange'>) {
  const v = useNow(d => Number(getProp(d, path)) || 0)
  return (
    <div className="field">
      <span className="name" title={label}>
        {label}
      </span>
      <div className="body">
        <Num {...p} label={label} value={v * k} onChange={x => setProp(path, x / k)} />
      </div>
      <KeyBtn path={path} />
    </div>
  )
}

/** Three related numbers on one line. */
export function Vec({
  label,
  paths,
  axes = ['X', 'Y', 'Z'],
  names,
  step = 0.1,
  unit,
}: {
  label: string
  paths: string[]
  axes?: string[]
  names: string[]
  step?: number
  unit?: string
}) {
  return (
    <div className="group space-y-1 pt-0.5">
      <div className="flex items-center justify-between text-muted-foreground">
        <span>{label}</span>
        <div className="group">
          <KeyBtn path={paths} />
        </div>
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {paths.map((p, i) => (
          <VecField key={p} path={p} axis={axes[i]} label={names[i]} step={step} unit={unit} />
        ))}
      </div>
    </div>
  )
}
function VecField({ path, ...p }: { path: string; axis: string; label: string; step: number; unit?: string }) {
  const v = useNow(d => Number(getProp(d, path)) || 0)
  return <NumField {...p} value={v} onChange={x => setProp(path, x)} />
}

// ── colour ───────────────────────────────────────────────────────────────

export function ColorField({
  value,
  onChange,
  label,
}: {
  value: string
  onChange: (v: string) => void
  label: string
}) {
  const [text, setText] = useState(value)
  useEffect(() => setText(value), [value])
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md bg-secondary pl-1 focus-within:ring-2 focus-within:ring-ring hover:bg-accent">
      <input
        type="color"
        className="size-5 shrink-0"
        aria-label={label}
        value={value}
        onChange={e => onChange(e.target.value)}
        onBlur={endGesture}
      />
      <Input
        aria-label={label + ' hex'}
        className="bg-transparent px-1 uppercase hover:bg-transparent focus-visible:bg-transparent focus-visible:ring-0"
        value={text}
        spellCheck={false}
        onChange={e => {
          setText(e.target.value)
          const m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(e.target.value.trim())
          if (m) onChange('#' + (m[1].length === 3 ? [...m[1]].map(c => c + c).join('') : m[1]).toLowerCase())
        }}
      />
    </div>
  )
}
export function PropColor({ path, label }: { path: string; label: string }) {
  const v = useNow(d => String(getProp(d, path) || '#000000'))
  return (
    <div className="field">
      <span className="name">{label}</span>
      <div className="body">
        <ColorField label={label} value={v} onChange={x => setProp(path, x)} />
      </div>
      <KeyBtn path={path} />
    </div>
  )
}

// ── choices ──────────────────────────────────────────────────────────────

export const Toggle = ({ on, set, label }: { on: boolean; set: (v: boolean) => void; label: string }) => (
  <div className="flex flex-1 justify-end">
    <Switch checked={on} aria-label={label} onCheckedChange={set} />
  </div>
)

export function Seg<T extends string>({
  value,
  set,
  items,
  label,
  className,
}: {
  value: T
  set: (v: T) => void
  items: [T, ReactNode, string?][]
  label: string
  className?: string
}) {
  return (
    <ToggleGroup
      type="single"
      aria-label={label}
      value={value}
      onValueChange={v => {
        if (v) set(v as T)
      }}
      className={className}
    >
      {items.map(([v, n, tip]) => (
        <ToggleGroupItem key={v} value={v} title={tip}>
          {n}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

/** Radix keeps the empty string for "nothing chosen", so it travels under another name. */
const NONE = '\u0000'
export function Pick({
  value,
  set,
  items,
  label,
}: {
  value: string
  set: (v: string) => void
  items: [string, string][]
  label: string
}) {
  return (
    <Select value={value || NONE} onValueChange={v => set(v === NONE ? '' : v)}>
      <SelectTrigger aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map(([v, n]) => (
          <SelectItem key={v} value={v || NONE}>
            {n}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

// ── structure ────────────────────────────────────────────────────────────

/** A titled group. `open={false}` starts it folded, for things most people never touch. */
export const Sec = ({ title, children, open = true }: { title: string; children: ReactNode; open?: boolean }) => (
  <details className="group/sec border-t px-3" open={open}>
    <summary className="flex h-10 cursor-pointer list-none items-center text-[13px] font-medium outline-none focus-visible:underline">
      {title}
      <ChevronRight className="ml-auto size-3.5 text-muted-foreground opacity-0 transition group-open/sec:rotate-90 group-hover/sec:opacity-100 group-[:not([open])]/sec:opacity-100" />
    </summary>
    <div className="space-y-1.5 pb-4">{children}</div>
  </details>
)
/** Which cards are open, by name, so moving between two phones does not start over. */
const folded: Record<string, boolean> = {}
export function Card({
  title,
  children,
  id = title,
  open = true,
  side,
}: {
  title: string
  children: ReactNode
  id?: string
  open?: boolean
  side?: ReactNode
}) {
  const [on, setOn] = useState(folded[id] ?? open)
  return (
    <section className="card" data-card={title}>
      <div className="flex items-center pr-3">
        <button
          className="flex h-10 flex-1 items-center gap-2 pl-3 text-[13px] font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:underline"
          aria-expanded={on}
          onClick={() => setOn((folded[id] = !on))}
        >
          {title}
          <ChevronDown className={cn('ml-auto size-4 transition-transform', on && 'rotate-180')} />
        </button>
        {side}
      </div>
      {on && children}
    </section>
  )
}
export const Hint = ({ children, className }: { children: ReactNode; className?: string }) => (
  <p className={cn('text-xs leading-relaxed text-pretty text-muted-foreground', className)}>{children}</p>
)

export const deviceIcon = (v: DeviceItem): LucideIcon =>
  v.model ? Box : ['Computers', 'Tablets'].includes(deviceById(v.def).group) ? Laptop : Smartphone
export const overlayIcon = (o: Overlay): LucideIcon =>
  o.shape ? (o.kind === 'shape' ? Square : Box) : o.kind === 'image' ? Image : o.kind === 'callout' ? MapPin : Type
export const ICONS: Record<string, LucideIcon> = {
  cam: Camera,
  scene: Palette,
  set: Box,
  bg: Box,
  rig: Lightbulb,
  light: Lightbulb,
  grade: Aperture,
  doc: Aperture,
  audio: AudioLines,
  group: GroupIcon,
}
export const nameOf = (d: Doc, t: string): string => {
  const [k, id] = t.split(':')
  if (k === 'dev') {
    const v = d.devices.find(q => q.id === id)
    return v ? v.name || (v.model ? 'Model' : deviceById(v.def).name) : ''
  }
  if (k === 'ov') {
    const o = d.overlays.find(q => q.id === id)
    return o
      ? o.name ||
          (o.shape && (SOLIDS.concat(FLATS).find(q => q[0] === o.shape)?.[1] ?? 'Shape')) ||
          o.text.split('\n')[0] ||
          'Picture'
      : ''
  }
  if (k === 'group') return d.groups?.find(q => q.id === id)?.name ?? ''
  if (k === 'light') return d.rig.lights.find(q => q.id === id)?.name ?? ''
  return (
    {
      cam: 'Camera',
      scene: 'Settings',
      bg: 'Backdrop',
      set: 'Set',
      rig: 'Lights',
      grade: 'Look',
      shadow: 'Shadow',
      doc: 'Exposure',
    }[k] ?? k
  )
}
export const iconOf = (d: Doc, t: string): LucideIcon => {
  const [k, id] = t.split(':')
  if (k === 'dev') {
    const v = d.devices.find(q => q.id === id)
    return v ? deviceIcon(v) : Smartphone
  }
  if (k === 'ov') {
    const o = d.overlays.find(q => q.id === id)
    return o ? overlayIcon(o) : Type
  }
  return ICONS[k] ?? Box
}
export const setHidden = (t: string, hidden: boolean) =>
  edit(d => {
    const [k, id] = t.split(':')
    if (k === 'light') d.rig.lights.find(l => l.id === id)!.on = !hidden
    else {
      const o =
        k === 'group'
          ? d.groups?.find(v => v.id === id)
          : k === 'dev'
            ? d.devices.find(v => v.id === id)
            : d.overlays.find(v => v.id === id)
      if (o) o.hidden = hidden
    }
  })
export { Popover, PopoverContent, PopoverTrigger }
