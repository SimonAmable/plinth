import { Move3d, Rotate3d, Shuffle } from 'lucide-react'
import { edit, useApp } from '../core/store'
import { mixHex } from '../core/doc'
import { SIZES, resizeDoc } from './Inspector'
import { ColorField, Popover, PopoverContent, PopoverTrigger, Seg, useNow } from './kit'
import { cn } from '../lib/utils'
/** The few things people change over and over, right under the picture. */
const PALETTES = [
  ['#e9e6e0', '#c9c4bb', '#b9c6d2', '#d9b8a4'],
  ['#0f1b3d', '#3056d3', '#7aa2ff', '#e2ebff'],
  ['#ff7a45', '#ffb37a', '#ffe1c4', '#d94a2b'],
  ['#0e3b2e', '#1f7a5a', '#a6d9b8', '#f0f5e6'],
  ['#1a1a1c', '#3a3a40', '#6d6d78', '#0c0c0e'],
  ['#f5b8c8', '#f7d9c9', '#c8b6f0', '#fff1ec'],
  ['#0b3a53', '#1b8a9e', '#8fe0d4', '#f3e9d2'],
  ['#5a1d2e', '#b8324f', '#f28a78', '#ffe0c9'],
  ['#f4d35e', '#f7a531', '#fff0c2', '#e4702b'],
  ['#dfe7ee', '#b7c7d8', '#8aa4bf', '#ffffff'],
]
const paint = (p: string[]) =>
  edit(d => {
    if (d.set.kind === 'none') {
      if (d.bg.kind === 'image' || d.bg.kind === 'none' || d.bg.kind === 'env') d.bg.kind = 'mesh'
      ;[d.bg.c0, d.bg.c1, d.bg.c2, d.bg.c3] = p
    } else {
      d.set.color = p[0]
      d.set.color2 = p[1]
    }
    for (const k of ['bg/c0', 'bg/c1', 'bg/c2', 'bg/c3', 'set/color', 'set/color2']) delete d.tracks[k]
  })
const pie = (c: string[]) => `conic-gradient(${c[0]} 0 25%, ${c[1]} 0 50%, ${c[2]} 0 75%, ${c[3]} 0)`
export function StageBar() {
  const tool = useApp(s => s.tool),
    w = useApp(s => s.doc.w),
    h = useApp(s => s.doc.h),
    flat = useApp(s => s.doc.set.kind === 'none'),
    c = useNow(d =>
      (d.set.kind === 'none'
        ? [d.bg.c0, d.bg.c1, d.bg.c2, d.bg.c3]
        : [d.set.color, d.set.color2, d.set.color, d.set.color2]
      ).join()
    ).split(','),
    size = SIZES.find(s => s[1] === w && s[2] === h),
    r = w / h,
    k = 15 / Math.max(w, h)
  const pill =
    'flex h-full shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[12.5px] text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:text-foreground sm:gap-2 sm:px-3 sm:text-[13px]'
  return (
    <div
      className="hud absolute bottom-2 left-1/2 z-[2] flex h-10 max-w-[calc(100%-16px)] -translate-x-1/2 cursor-default items-center gap-1 overflow-x-auto rounded-full border bg-background p-1 shadow-[inset_0_1px_0_var(--lit),0_6px_20px_rgb(0_0_0/.35)] [scrollbar-width:none] sm:h-11"
      onPointerDown={e => e.stopPropagation()}
      onDoubleClick={e => e.stopPropagation()}
    >
      <Seg
        label="Drag does"
        className="h-full! w-[136px]! shrink-0 sm:w-[172px]!"
        value={tool}
        set={v => useApp.setState({ tool: v })}
        items={[
          [
            'turn',
            <>
              <Rotate3d />
              Turn
            </>,
            'Drag a selected device to turn it (R)',
          ],
          [
            'move',
            <>
              <Move3d />
              Move
            </>,
            'Drag a selected device to move it, Shift for depth (V)',
          ],
        ]}
      />
      <Popover>
        <PopoverTrigger className={pill} aria-label="Shape of the picture">
          <i className="block rounded-[2px] border-[1.5px] border-current" style={{ width: w * k, height: h * k }} />
          <span className="whitespace-nowrap">{size ? size[0].replace(/,.*| \d.*$/, '') : r.toFixed(2) + ':1'}</span>
        </PopoverTrigger>
        <PopoverContent side="top" className="max-h-80 w-60 overflow-y-auto p-1.5">
          {SIZES.map(q => (
            <button
              key={q[0]}
              className={cn(
                'flex h-8 w-full items-center gap-2.5 rounded-md px-2 text-left text-[13px] outline-none hover:bg-accent focus-visible:bg-accent',
                q === size && 'bg-secondary font-medium'
              )}
              onClick={() => resizeDoc(q[1], q[2])}
            >
              <span className="grid w-5 place-items-center">
                <i
                  className="block rounded-[2px] border-[1.5px] border-current opacity-60"
                  style={{ width: (q[1] * 16) / Math.max(q[1], q[2]), height: (q[2] * 16) / Math.max(q[1], q[2]) }}
                />
              </span>
              <span className="flex-1 truncate">{q[0]}</span>
              <span className="text-xs text-muted-foreground tabular-nums">
                {q[1]}×{q[2]}
              </span>
            </button>
          ))}
        </PopoverContent>
      </Popover>
      <Popover>
        <PopoverTrigger className={pill} aria-label="Colours">
          Colours
          <i className="block size-[18px] rounded-full ring-1 ring-white/20" style={{ background: pie(c) }} />
        </PopoverTrigger>
        <PopoverContent side="top" className="w-60 space-y-3">
          <div className="grid grid-cols-5 gap-2">
            {PALETTES.map((q, i) => (
              <button
                key={i}
                aria-label={'Palette ' + (i + 1)}
                className="aspect-square rounded-full ring-1 ring-white/15 outline-none hover:scale-105 focus-visible:ring-2 focus-visible:ring-ring"
                style={{ background: pie(q) }}
                onClick={() => paint(q)}
              />
            ))}
          </div>
          {(flat ? [0, 1, 2, 3] : [0, 1]).map(i => (
            <ColorField
              key={i}
              label={'Colour ' + (i + 1)}
              value={c[i]}
              onChange={v =>
                edit(d => {
                  flat ? ((d.bg as any)['c' + i] = v) : ((d.set as any)[i ? 'color2' : 'color'] = v)
                }, 'bar' + i)
              }
            />
          ))}
        </PopoverContent>
      </Popover>
      <button
        className="raise grid size-8 shrink-0 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring sm:size-9"
        aria-label="Shuffle the colours"
        title="Try other colours"
        onClick={() => {
          const p = PALETTES[Math.floor(Math.random() * PALETTES.length)],
            q = PALETTES[Math.floor(Math.random() * PALETTES.length)],
            n = Math.floor(Math.random() * 4)
          paint(p.map((_, i) => mixHex(p[(i + n) % 4], q[(i + n) % 4], 0.25)))
        }}
      >
        <Shuffle className="size-4" />
      </button>
    </div>
  )
}
