import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  AudioLines,
  Box,
  Bot,
  Captions,
  Code,
  Camera,
  CircleHelp,
  Image,
  ImageUp,
  Redo2,
  Search,
  Shapes,
  SlidersHorizontal,
  Undo2,
  Images,
  LayoutGrid,
  Lightbulb,
  Link,
  MapPin,
  MonitorUp,
  Plus,
  Smartphone,
  SunMedium,
  Trash2,
  Type,
  X,
  type LucideIcon,
} from 'lucide-react'
import {
  addLight,
  addOverlay,
  app,
  applyTemplate,
  edit,
  endGesture,
  group,
  placeDevice,
  putOnScreen,
  redo,
  select,
  swapDevice,
  takeFiles,
  toast,
  undo,
  useApp,
} from '../core/store'
import { TEMPLATES, useSet as putSet } from '../core/templates'
import { DEVICES } from '../engine/devices/library'
import { applyRig, RIGS } from '../engine/rigs'
import { SETS } from '../engine/sets'
import { addFile, library, type Media } from '../core/media'
import { palette } from '../core/palette'
import { mixHex, newOverlay } from '../core/doc'
import { TEXT_MATERIALS } from '../core/textmat'
import { FLATS, outline, SOLIDS } from '../engine/shapes'
import { cn } from '../lib/utils'
import { Button } from './components/button'
import { Input, Textarea } from './components/input'
import { Hint, Num, Pick, Prop, PropColor, Row, Seg, Toggle, useNow } from './kit'
import { Moves } from './Motion'

const ICON: Record<string, LucideIcon> = {
  Templates: LayoutGrid,
  Devices: Smartphone,
  Media: Images,
  Shapes: Shapes,
  Text: Type,
  Background: Image,
  Light: Lightbulb,
  Audio: AudioLines,
}
export const TABS = Object.keys(ICON)
export const dur = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
export function pickFiles(accept: string, multiple = true): Promise<File[]> {
  return new Promise(ok => {
    const i = document.createElement('input')
    i.type = 'file'
    i.accept = accept
    i.multiple = multiple
    i.onchange = () => ok([...(i.files ?? [])])
    i.oncancel = () => ok([])
    i.click()
  })
}

/** Everything starts here. A second click on the open one folds the panel away and gives the room to the picture. */
const RAIL: [string, LucideIcon, string?][] = [
  ['Templates', LayoutGrid],
  ['Devices', Smartphone],
  ['Camera', Camera, 'cam'],
  ['Media', Images],
  ['Shapes', Shapes],
  ['Text', Type],
  ['Background', Image],
  ['Light', Lightbulb],
  ['Audio', AudioLines],
  ['Settings', SlidersHorizontal, 'scene'],
]
/** Library a selected object belongs to: where the back arrow goes, and which tile stays lit. */
export const homeOf = (sel: string) => {
  const [k, id] = sel.split(':')
  if (k === 'dev') return 'Devices'
  if (k === 'light') return 'Light'
  if (k === 'group') return 'Shapes'
  if (k === 'ov') {
    const o = app().doc.overlays.find(q => q.id === id)
    return o?.shape || o?.kind === 'image' ? 'Shapes' : 'Text'
  }
  return k === 'scene' ? 'Settings' : 'Camera'
}
const RailBtn = ({
  I,
  text,
  on,
  small,
  dot,
  name,
  ...p
}: {
  I: LucideIcon
  text: string
  on?: boolean
  small?: boolean
  dot?: boolean
  name?: string
} & React.ComponentProps<'button'>) => (
  <button
    aria-label={name ?? text}
    aria-pressed={on}
    className={cn(
      'rail relative flex w-[70px] shrink-0 flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-35',
      small ? 'h-[42px]' : 'h-[50px]',
      on && 'raise text-foreground'
    )}
    {...p}
  >
    <I className={small ? 'size-[17px]' : 'size-[19px]'} strokeWidth={1.75} />
    <span>{text}</span>
    {dot && <i className="absolute top-1.5 right-4 size-2 rounded-full bg-go" />}
  </button>
)
export function Rail({ menu }: { menu: ReactNode }) {
  const tab = useApp(s => s.lib),
    sel = useApp(s => s.sel),
    past = useApp(s => s.past.length),
    fut = useApp(s => s.future.length),
    live = useApp(s => s.live),
    lit = tab === '@' ? homeOf(sel) : tab
  return (
    <div className="flex w-[82px] shrink-0 flex-col items-center border-r bg-background max-md:h-14 max-md:w-full max-md:flex-row max-md:border-t max-md:border-r-0 max-md:px-1">
      <div className="flex h-14 shrink-0 items-center max-md:h-12 max-md:pr-1">{menu}</div>
      <nav
        className="flex min-h-0 flex-1 flex-col items-center gap-0.5 overflow-y-auto [scrollbar-width:none] max-md:min-w-0 max-md:flex-row max-md:overflow-x-auto max-md:overflow-y-hidden"
        aria-label="Library"
      >
        {RAIL.map(([t, I, obj]) => (
          <RailBtn
            key={t}
            I={I}
            text={t}
            on={t === lit}
            onClick={() => {
              if (t === lit && (tab !== '@' || obj)) return useApp.setState({ lib: '', code: '' })
              if (obj) {
                select(obj)
                useApp.setState({ lib: '@', code: '' })
              } else useApp.setState({ lib: t, code: '' })
            }}
          />
        ))}
      </nav>
      <div className="flex flex-col items-center py-2 max-md:hidden">
        <RailBtn small I={Undo2} text="Undo" title="Ctrl Z" disabled={!past} onClick={undo} />
        <RailBtn small I={Redo2} text="Redo" title="Ctrl Shift Z" disabled={!fut} onClick={redo} />
        <RailBtn small I={Search} text="Ctrl+K" name="Search" onClick={() => useApp.setState({ dialog: 'command' })} />
        <RailBtn
          small
          I={Bot}
          text="Agent"
          dot={live}
          title={live ? 'An agent is connected' : 'Let an agent drive'}
          onClick={() => useApp.setState({ dialog: 'agent' })}
        />
        <RailBtn small I={CircleHelp} text="Help" onClick={() => useApp.setState({ dialog: 'keys' })} />
      </div>
    </div>
  )
}

export function Library() {
  const tab = useApp(s => s.lib),
    code = useApp(s => s.code)
  return (
    <aside
      className={cn(
        'lib flex shrink-0 flex-col overflow-hidden border-r bg-background max-md:fixed max-md:inset-x-0 max-md:bottom-14 max-md:z-40 max-md:h-[46dvh] max-md:w-full max-md:rounded-t-2xl max-md:border-t max-md:border-r-0 max-md:shadow-2xl',
        code ? 'w-[440px]' : 'w-[300px]'
      )}
      aria-label={tab}
    >
      <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-border md:hidden" />
      {code ? (
        <CodeEditor key={code} id={code} />
      ) : (
        <div className="shelf flex-1 overflow-y-auto px-3 pt-4 pb-8" key={tab}>
          <div className="mb-3 flex items-center justify-between px-1">
            <h2 className="text-[15px] font-semibold">{tab}</h2>
            <Button
              variant="ghost"
              size="icon-sm"
              className="md:hidden"
              aria-label="Close panel"
              onClick={() => useApp.setState({ lib: '' })}
            >
              <X />
            </Button>
          </div>
          {tab === 'Templates' ? (
            <Templates />
          ) : tab === 'Devices' ? (
            <Devices />
          ) : tab === 'Media' ? (
            <Content />
          ) : tab === 'Shapes' ? (
            <ShapeShelf />
          ) : tab === 'Background' ? (
            <Sets />
          ) : tab === 'Light' ? (
            <Light />
          ) : tab === 'Text' ? (
            <Text />
          ) : (
            <Audio />
          )}
        </div>
      )}
    </aside>
  )
}

// ── pieces ───────────────────────────────────────────────────────────────

const Head = ({ children }: { children: ReactNode }) => (
  <h3 className="mt-6 mb-2 px-1 text-xs text-muted-foreground first:mt-0">{children}</h3>
)
const Tiles = ({ children }: { children: ReactNode }) => (
  <div className="tiles grid grid-cols-2 gap-x-2 gap-y-3">{children}</div>
)
function Tile({
  src,
  name,
  note,
  on,
  tall,
  onClick,
}: {
  src: string
  name: string
  note?: string
  on?: boolean
  tall?: boolean
  onClick: () => void
}) {
  return (
    <button
      className={cn('tile group/tile block w-full rounded-md text-left outline-none', on && 'on')}
      title={note}
      aria-pressed={on}
      onClick={onClick}
    >
      <span
        className={cn(
          'block overflow-hidden rounded-md bg-secondary ring-offset-2 ring-offset-background transition-shadow group-focus-visible/tile:ring-2 group-focus-visible/tile:ring-ring',
          tall ? 'aspect-[3/5]' : 'aspect-[4/3]',
          on && 'ring-[1.5px] ring-foreground'
        )}
      >
        <img
          src={`thumbs/${src}.webp`}
          alt=""
          loading="lazy"
          className="size-full object-cover transition-transform duration-300 group-hover/tile:scale-[1.035]"
          onError={e => {
            e.currentTarget.style.visibility = 'hidden'
          }}
        />
      </span>
      <b
        className={cn(
          'mt-1.5 block truncate text-xs font-medium',
          !on && 'text-muted-foreground group-hover/tile:text-foreground'
        )}
      >
        {name}
      </b>
    </button>
  )
}
const Line = ({
  icon: I,
  title,
  note,
  onClick,
}: {
  icon: LucideIcon
  title: string
  note: string
  onClick: () => void
}) => (
  <button
    className="-mx-2 flex w-[calc(100%+16px)] items-center gap-3 rounded-md px-2 py-2 text-left outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
    onClick={onClick}
  >
    <I className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
    <span>
      <b className="block font-medium">{title}</b>
      <span className="text-xs text-muted-foreground">{note}</span>
    </span>
  </button>
)

function Templates() {
  return (
    <>
      {(['Films', 'Motion', 'Stills', 'Store'] as const).map(k => (
        <div key={k} className="mb-6">
          <Head>{k === 'Store' ? 'App store' : k}</Head>
          <Tiles>
            {TEMPLATES.filter(t => t.kind === k && t.id !== 'fold').map(t => (
              <Tile
                key={t.id}
                src={'t-' + t.id}
                name={t.name}
                note={t.note}
                tall={k === 'Store'}
                onClick={() => void applyTemplate(t.id)}
              />
            ))}
          </Tiles>
        </div>
      ))}
    </>
  )
}

function Devices() {
  const sel = useApp(s => s.sel),
    cur = useApp(s => s.doc.devices.find(v => 'dev:' + v.id === s.sel)?.def),
    [mode, setMode] = useState<'swap' | 'add'>('swap')
  const can = sel.startsWith('dev:'),
    m = can ? mode : 'add',
    groups = [...new Set(DEVICES.map(d => d.group))]
  return (
    <>
      {can && (
        <Seg
          label="What a click does"
          value={mode}
          set={setMode}
          className="mb-5"
          items={[
            ['swap', 'Replace'],
            ['add', 'Add'],
          ]}
        />
      )}
      {groups.map(g => (
        <div key={g} className="mb-6">
          <Head>{g}</Head>
          <Tiles>
            {DEVICES.filter(d => d.group === g && d.id !== 'iphone-duo').map(d => (
              <Tile
                key={d.id}
                src={'d-' + d.id}
                name={d.name}
                note={d.blurb}
                on={m === 'swap' && cur === d.id}
                onClick={() => (m === 'swap' ? swapDevice(sel.slice(4), d.id) : placeDevice(d.id))}
              />
            ))}
          </Tiles>
        </div>
      ))}
      <Line
        icon={Box}
        title="Open your own model"
        note="GLB. A mesh named “screen” becomes a display"
        onClick={() => void pickFiles('.glb,.gltf', false).then(takeFiles)}
      />
    </>
  )
}

// ── content ──────────────────────────────────────────────────────────────

const STARTER = `import { between, spring } from 'plinth'

export const width = 1280

// t is the time in seconds. Return what the screen shows at that moment.
export default function Screen({ t }) {
  const n = Math.round(between(t, 0.4, 2.4, 0, 12840, 'settle'))
  return (
    <main className="grid h-full place-items-center bg-white">
      <div style={{ transform: \`translateY(\${(1 - spring(t)) * 40}px)\` }}>
        <p className="text-2xl text-neutral-500">Revenue today</p>
        <h1 className="text-8xl font-semibold tabular-nums">\${n.toLocaleString()}</h1>
      </div>
    </main>
  )
}
`
const target = () => {
  const { doc, sel } = app(),
    v = doc.devices.find(q => 'dev:' + q.id === sel) ?? doc.devices[0]
  return v ? { dev: v.id, screen: Object.keys(v.screens)[0] ?? 'main' } : null
}

async function record() {
  try {
    const st = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 60 }, audio: true }),
      r = new MediaRecorder(st, { mimeType: 'video/webm;codecs=vp9', videoBitsPerSecond: 2e7 }),
      c: Blob[] = []
    r.ondataavailable = e => c.push(e.data)
    r.onstop = () => {
      st.getTracks().forEach(t => t.stop())
      const n = new Date()
      void takeFiles([
        new File(c, `Screen recording ${n.getHours()}.${String(n.getMinutes()).padStart(2, '0')}.webm`, {
          type: 'video/webm',
        }),
      ])
    }
    st.getVideoTracks()[0].onended = () => r.state !== 'inactive' && r.stop()
    r.start()
    toast('Recording. Press “Stop sharing” in the browser bar when you are done.')
  } catch {
    /* picker dismissed */
  }
}

function Content() {
  useApp(s => s.media)
  const items = [...library.values()].filter(m => ['image', 'video', 'code'].includes(m.meta.kind)).reverse(),
    used = useApp(s => {
      const v = s.doc.devices.find(q => 'dev:' + q.id === s.sel) ?? s.doc.devices[0]
      return v
        ? Object.values(v.screens)
            .flatMap(q => q.clips.map(c => c.media))
            .join()
        : ''
    })
  const show = (m: Media, add: boolean) => {
    const t = target()
    t ? putOnScreen(t.dev, t.screen, m.meta.id, add) : toast('Add a device first, then place content on it.', true)
  }
  const write = async () => {
    const m = await addFile(
      new File([STARTER], `Screen ${items.filter(i => i.meta.kind === 'code').length + 1}.jsx`, { type: 'text/plain' })
    )
    useApp.setState(s => ({ media: s.media + 1, code: m.meta.id }))
    show(m, false)
  }
  return (
    <>
      <button
        className="drop mb-2 flex w-full flex-col items-center gap-2 rounded-lg well px-4 py-6 text-center outline-none hover:brightness-125 focus-visible:ring-2 focus-visible:ring-ring"
        onClick={() => void pickFiles('image/*,video/*,.html,.htm,.jsx,.tsx').then(takeFiles)}
      >
        <ImageUp className="size-5 text-muted-foreground" strokeWidth={1.75} />
        <span>
          <b className="block font-medium">Add images, video or code</b>
          <span className="text-xs text-muted-foreground">Drop anywhere, or paste a screenshot</span>
        </span>
      </button>
      <Line
        icon={Code}
        title="Write a screen in code"
        note="React or HTML, rendered live on the glass"
        onClick={() => void write()}
      />
      <Line icon={MonitorUp} title="Record a window" note="Capture any tab or app" onClick={() => void record()} />
      <Line
        icon={Link}
        title="Film a running site"
        note="A local dev server or public address"
        onClick={() => useApp.setState({ dialog: 'agent' })}
      />
      {items.length > 0 && (
        <>
          <Head>In this project</Head>
          <div className="media grid grid-cols-3 gap-1.5">
            {items.map(m => (
              <div key={m.meta.id} className="group/m relative">
                <button
                  className={cn(
                    'm relative block aspect-square w-full overflow-hidden rounded-md bg-secondary bg-cover bg-center outline-none ring-offset-2 ring-offset-background hover:opacity-85 focus-visible:ring-2 focus-visible:ring-ring',
                    used.includes(m.meta.id) && 'ring-[1.5px] ring-foreground'
                  )}
                  title={m.meta.name + '\nShift-click to play it after what is there'}
                  aria-label={'Show ' + m.meta.name}
                  style={{ backgroundImage: m.meta.thumb ? `url(${m.meta.thumb})` : undefined }}
                  onClick={e => show(m, e.shiftKey)}
                >
                  {m.meta.kind === 'code' && (
                    <span className="grid size-full place-items-center p-1 text-center text-[11px] leading-tight break-all text-muted-foreground">
                      <Code className="size-4" />
                      {m.meta.name}
                    </span>
                  )}
                  {m.meta.kind === 'video' && (
                    <i className="absolute right-1 bottom-1 rounded bg-black/65 px-1 text-[10px] text-white not-italic tabular-nums">
                      {dur(m.meta.dur)}
                    </i>
                  )}
                </button>
                {m.meta.kind === 'code' && (
                  <button
                    className="absolute top-1 right-1 rounded bg-background px-1.5 py-0.5 text-[11px] font-medium opacity-0 shadow-sm outline-none group-hover/m:opacity-100 focus-visible:opacity-100"
                    aria-label={'Edit ' + m.meta.name}
                    onClick={() => useApp.setState({ code: m.meta.id })}
                  >
                    Edit
                  </button>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </>
  )
}

/** Edit a screen while it plays on the device next to it. */
function CodeEditor({ id }: { id: string }) {
  const m = library.get(id),
    [src, setSrc] = useState(m?.src ?? ''),
    [name, setName] = useState(m?.meta.name ?? ''),
    [error, setError] = useState(''),
    first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    const h = setTimeout(() => {
      void (async () => {
        const old = library.get(id)
        await addFile(new File([src], name || 'Screen.jsx', { type: 'text/plain' }), name || 'Screen.jsx', id)
        old?.dispose()
        useApp.setState(s => ({ media: s.media + 1, doc: { ...s.doc } }))
      })()
    }, 350)
    return () => clearTimeout(h)
  }, [src, name])
  useEffect(() => {
    const h = setInterval(() => setError(library.get(id)?.problems[0] ?? ''), 400)
    return () => clearInterval(h)
  }, [])
  const tab = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Tab' || e.shiftKey) return
    e.preventDefault()
    document.execCommand('insertText', false, '  ')
  }
  return (
    <>
      <header className="flex h-12 shrink-0 items-center gap-2 pr-2.5 pl-3">
        <Input
          aria-label="File name"
          className="flex-1 bg-transparent font-medium"
          value={name}
          onChange={e => setName(e.target.value)}
        />
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Close the editor"
          onClick={() => {
            endGesture()
            useApp.setState({ code: '' })
          }}
        >
          <X />
        </Button>
      </header>
      <Textarea
        aria-label="Code"
        spellCheck={false}
        wrap="off"
        value={src}
        onChange={e => setSrc(e.target.value)}
        onKeyDown={tab}
        className="flex-1 overflow-auto rounded-none bg-secondary px-4 py-3 font-mono text-xs leading-[1.65] select-text hover:bg-secondary focus-visible:bg-secondary focus-visible:ring-0"
      />
      <div
        className={cn(
          'shrink-0 border-t px-4 py-2.5 text-xs text-pretty',
          error ? 'text-destructive' : 'text-muted-foreground'
        )}
        role="status"
      >
        {error ||
          'Runs on its own clock, so every frame of the film shows the exact moment. Tailwind works. Import helpers from “plinth”.'}
      </div>
    </>
  )
}

// ── set ──────────────────────────────────────────────────────────────────

function Sets() {
  const s = useApp(q => q.doc.set),
    bg = useApp(q => q.doc.bg),
    sh = useApp(q => q.doc.shadow),
    flat = s.kind === 'none'
  const image = async () => {
    const [f] = await pickFiles('image/*,video/*', false)
    if (!f) return
    const m = await addFile(f)
    edit(d => {
      if (d.set.kind !== 'none') putSet(d, 'none')
      d.bg.kind = 'image'
      d.bg.media = m.meta.id
    })
  }
  const brand = () => {
    const dd = app().doc.devices,
      sd = dd.find(v => 'dev:' + v.id === app().sel) ?? dd[0],
      on = [sd, ...dd]
        .filter(Boolean)
        .flatMap(v => Object.values(v.screens).flatMap(q => q.clips.map(c => library.get(c.media)))),
      m = [...on, ...[...library.values()].reverse()].find(q => q?.bitmap)
    if (!m) {
      toast('Add a screenshot first. Colours are picked from it.', true)
      return
    }
    const p = palette(m.bitmap!)
    edit(d => {
      if (d.set.kind === 'none') {
        d.bg.kind = 'mesh'
        ;[d.bg.c0, d.bg.c1, d.bg.c2, d.bg.c3] = [p[0], p[1], p[2], p[3]]
      } else {
        d.set.color = p[0]
        d.set.color2 = p[1]
      }
    })
  }
  return (
    <>
      <Line
        icon={ImageUp}
        title="Picture or video backdrop"
        note="Fills the frame. Videos loop"
        onClick={() => void image()}
      />
      <Head>Sets</Head>
      <Tiles>
        {SETS.map(q => (
          <Tile
            key={q.id}
            src={'s-' + q.id}
            name={q.name}
            note={q.note}
            on={q.id === s.kind}
            onClick={() => edit(d => putSet(d, q.id))}
          />
        ))}
      </Tiles>
      {flat ? (
        <>
          <Head>Backdrop</Head>
          <div className="card space-y-1.5 p-3">
            <Pick
              label="Backdrop kind"
              value={bg.kind}
              set={v =>
                v === 'image' && !bg.media
                  ? void image()
                  : edit(d => {
                      d.bg.kind = v as any
                    })
              }
              items={[
                ['color', 'One colour'],
                ['linear', 'Gradient'],
                ['radial', 'Glow'],
                ['mesh', 'Soft blend of four'],
                ['image', 'Picture or video'],
                ['none', 'Transparent'],
              ]}
            />
            {bg.kind === 'image' ? (
              <>
                <Button className="w-full" size="sm" onClick={() => void image()}>
                  Change picture or video
                </Button>
                <Prop path="bg/blur" label="Blur" min={0} max={7} step={0.1} />
              </>
            ) : (
              bg.kind !== 'none' && (
                <>
                  <PropColor path="bg/c0" label="Colour" />
                  {bg.kind !== 'color' && <PropColor path="bg/c1" label="Second" />}
                  {bg.kind === 'mesh' && (
                    <>
                      <PropColor path="bg/c2" label="Third" />
                      <PropColor path="bg/c3" label="Fourth" />
                    </>
                  )}
                  {bg.kind === 'linear' && <Prop path="bg/angle" label="Angle" min={0} max={360} unit="°" />}
                  {bg.kind === 'radial' && <Prop path="bg/spread" label="Spread" min={0.1} max={2} step={0.01} />}
                </>
              )
            )}
          </div>
          <Head>Shadow</Head>
          <div className="card space-y-1.5 p-3">
            <Seg
              label="Shadow falls on"
              value={sh.kind}
              set={v =>
                edit(d => {
                  d.shadow.kind = v
                })
              }
              items={[
                ['floor', 'Floor'],
                ['wall', 'Wall'],
                ['none', 'None'],
              ]}
            />
            {sh.kind !== 'none' && (
              <>
                <Prop path="shadow/strength" label="Strength" min={0} max={1} step={0.01} />
                <PropColor path="shadow/tint" label="Tint" />
              </>
            )}
            {sh.kind === 'wall' && <Prop path="shadow/distance" label="Distance" min={0.5} max={40} step={0.1} />}
            {sh.kind !== 'wall' && <Prop path="set/gloss" label="Reflection" min={0} max={1} step={0.01} />}
          </div>
        </>
      ) : (
        <>
          <Head>Surface</Head>
          <div className="card space-y-1.5 p-3">
            <PropColor path="set/color" label="Colour" />
            <PropColor path="set/color2" label="Second" />
            <Prop path="set/rough" label="Roughness" min={0.05} max={1} step={0.01} />
            <Prop path="set/gloss" label="Lacquer" min={0} max={1} step={0.01} />
            <Prop path="set/scale" label="Scale" min={0.3} max={3} step={0.01} />
          </div>
        </>
      )}
      <Button className="mt-5 w-full" onClick={brand}>
        Match colours to my screenshot
      </Button>
    </>
  )
}

// ── light ────────────────────────────────────────────────────────────────

function Light() {
  const rig = useApp(s => s.doc.rig)
  const env = async () => {
    const [f] = await pickFiles('.hdr', false)
    if (!f) return
    const { loadHdr } = await import('../core/hdr')
    try {
      const id = await loadHdr(f)
      edit(d => {
        d.rig.envMedia = id
        d.rig.envVisible = false
      })
    } catch {
      toast('That is not a Radiance .hdr file this app can read.', true)
    }
  }
  return (
    <>
      <Tiles>
        {RIGS.map(r => (
          <Tile
            key={r.id}
            src={'l-' + r.id}
            name={r.name}
            note={r.note}
            on={r.id === rig.preset}
            onClick={() => edit(d => applyRig(d, r.id))}
          />
        ))}
      </Tiles>
      <Head>All lights</Head>
      <div className="card space-y-1.5 p-3">
        <Prop path="rig/intensity" label="Level" min={0} max={3} step={0.01} />
        <Prop path="rig/rotate" label="Rotate" min={-180} max={180} unit="°" />
        <Prop path="rig/ambient" label="Ambient" min={0} max={2} step={0.01} />
        <Prop path="rig/cards" label="Black cards" min={0} max={1} step={0.01} />
        <PropColor path="rig/sky" label="Sky" />
        <PropColor path="rig/ground" label="Ground" />
      </div>
      <Head>Lamps</Head>
      <div>
        {rig.lights.map(l => (
          <button
            key={l.id}
            className="-mx-2 flex h-8 w-[calc(100%+16px)] items-center gap-2.5 rounded-md px-2 outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
            onClick={() => select('light:' + l.id)}
          >
            <i className="size-3.5 rounded-full ring-1 ring-black/15" style={{ background: l.color }} />
            {l.name}
          </button>
        ))}
        <button
          className="-mx-2 flex h-8 w-[calc(100%+16px)] items-center gap-2 rounded-md px-2 text-muted-foreground outline-none hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          onClick={addLight}
        >
          <Plus className="size-4" />
          Add a lamp
        </button>
      </div>
      <Head>Movement</Head>
      <Moves kind="light" id="" />
      <Head>Surroundings</Head>
      <div className="card space-y-1.5 p-3">
        <Button className="w-full" onClick={() => void env()}>
          <SunMedium />
          {rig.envMedia ? 'Change HDR photo' : 'Use an HDR photo'}
        </Button>
        {rig.envMedia && (
          <>
            <Row label="Show it">
              <Toggle
                label="Show the HDR photo behind the scene"
                on={rig.envVisible}
                set={v =>
                  edit(d => {
                    d.rig.envVisible = v
                  })
                }
              />
            </Row>
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                edit(d => {
                  delete d.rig.envMedia
                })
              }
            >
              Remove HDR photo
            </Button>
          </>
        )}
      </div>
    </>
  )
}

// ── text ─────────────────────────────────────────────────────────────────

const STYLES: [string, Partial<ReturnType<typeof newOverlay>>][] = [
  [
    'Headline',
    { font: 'Inter Tight', weight: 700, text: 'Say it simply', tracking: -0.035, intro: 'soft', introDur: 0.9 },
  ],
  [
    'Editorial',
    {
      font: 'Fraunces',
      weight: 500,
      text: 'A quieter way\nto travel',
      tracking: -0.03,
      leading: 1,
      intro: 'soft',
      introDur: 1,
    },
  ],
  ['Italic serif', { font: 'Instrument Serif', weight: 400, italic: true, text: 'Made by hand', intro: 'blur' }],
  ['Wide grotesque', { font: 'Bricolage Grotesque', weight: 800, text: 'Now on Mac', intro: 'lift' }],
  [
    'Label',
    {
      font: 'Inter Tight',
      weight: 600,
      text: 'New in version 4',
      size: 34,
      tracking: 0,
      bg: '#1a1a1a',
      color: '#ffffff',
      radius: 40,
      pad: 16,
      intro: 'fade',
    },
  ],
  [
    'Terminal',
    { font: 'JetBrains Mono', weight: 500, text: '$ npm run ship', tracking: 0, intro: 'type', introDur: 1.4 },
  ],
]
function Text() {
  const picture = () =>
    void pickFiles('image/*,video/*', false).then(async ([f]) => {
      if (!f) return
      const m = await addFile(f)
      addOverlay('image', { media: m.meta.id, width: 0.25, y: 0.12 })
    })
  return (
    <>
      <div className="space-y-1.5">
        {STYLES.map(([n, o]) => (
          <button
            key={n}
            className="opt block w-full overflow-hidden rounded-lg raise px-3.5 py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={'Add ' + n}
            title={n}
            onClick={() => addOverlay('text', o)}
          >
            <b
              className="block whitespace-nowrap"
              style={{
                font: `${o.italic ? 'italic ' : ''}${o.weight} ${o.text!.length > 18 ? 19 : 22}px/1.15 "${o.font} Variable","${o.font}"`,
                letterSpacing: `${o.tracking ?? -0.02}em`,
              }}
            >
              {o.text!.split('\n').join(' ')}
            </b>
          </button>
        ))}
      </div>
      <Head>Shader materials</Head>
      <div className="grid grid-cols-2 gap-1.5 pb-1">
        {TEXT_MATERIALS.map(m => (
          <button
            key={m.id}
            className="opt flex flex-col items-start rounded-lg raise px-2.5 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
            title={m.note}
            onClick={() =>
              addOverlay('text', {
                text: 'Plinth',
                font: 'Bricolage Grotesque',
                weight: 800,
                size: 160,
                tracking: -0.04,
                y: 0.5,
                material: m.id,
                color: m.defaultColor ?? '#ffffff',
                ...(m.hasColor2 && m.defaultColor2 ? { matColor2: m.defaultColor2 } : {}),
                matSpeed: 1,
                matDepth: 1,
              })
            }
          >
            <b className="truncate text-xs font-medium">{m.name}</b>
            <span className="truncate text-[10px] text-muted-foreground">{m.group}</span>
          </button>
        ))}
      </div>
      <Head>In the scene</Head>
      <Line
        icon={Type}
        title="Solid 3D text"
        note="Metal, clay, glass or neon"
        onClick={() => addOverlay('text3d', { font: 'Bricolage Grotesque', weight: 800, text: 'Hello' })}
      />
      <Line
        icon={MapPin}
        title="Callout"
        note="A label pinned to the device"
        onClick={() =>
          app().doc.devices.length
            ? addOverlay('callout', { font: 'Inter Tight', align: 'left' })
            : toast('Add a device first, then pin a label to it.', true)
        }
      />
      <Line icon={Captions} title="Logo, picture or video" note="Flat, on top of the picture" onClick={picture} />
    </>
  )
}

// ── sound ────────────────────────────────────────────────────────────────

const SOUND = [
  ['gain', 'Volume', 0, 1.5, 0.01, ''],
  ['start', 'Starts at', 0, 0, 0.05, 's'],
  ['trim', 'Skip first', 0, 0, 0.05, 's'],
  ['fadeIn', 'Fade in', 0, 5, 0.05, 's'],
  ['fadeOut', 'Fade out', 0, 5, 0.05, 's'],
] as const
function Audio() {
  const list = useApp(s => s.doc.audio),
    length = useNow(d => d.duration)
  useApp(s => s.media)
  return (
    <>
      <button
        className="drop mb-4 flex w-full flex-col items-center gap-2 rounded-lg well px-4 py-6 text-center outline-none hover:brightness-125 focus-visible:ring-2 focus-visible:ring-ring"
        onClick={() => void pickFiles('audio/*').then(takeFiles)}
      >
        <AudioLines className="size-5 text-muted-foreground" strokeWidth={1.75} />
        <b className="font-medium">Add music or sound</b>
      </button>
      {!list.length && <Hint>Exported with your video. Screen recordings keep their own sound.</Hint>}
      {list.map((q, i) => {
        const m = library.get(q.media)?.meta
        return (
          <div key={q.id} className="card mb-3 space-y-1.5 p-3">
            <div className="flex items-center gap-2">
              <b className="flex-1 truncate font-medium">{m?.name ?? 'Missing file'}</b>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Remove sound"
                onClick={() =>
                  edit(d => {
                    d.audio.splice(i, 1)
                  })
                }
              >
                <Trash2 />
              </Button>
            </div>
            {SOUND.map(([k, n, lo, hi, st, u]) => (
              <Row label={n} key={k}>
                <Num
                  label={n}
                  value={q[k]}
                  min={lo}
                  max={hi || (k === 'start' ? length : (m?.dur ?? 60))}
                  step={st}
                  unit={u}
                  onChange={x =>
                    edit(
                      d => {
                        d.audio[i][k] = x
                      },
                      'audio' + i + k
                    )
                  }
                />
              </Row>
            ))}
            <Button size="sm" onClick={() => void beats(q.media, q.start - q.trim)}>
              Mark the beats
            </Button>
          </div>
        )
      })}
    </>
  )
}
async function beats(id: string, shift: number) {
  const b = await library.get(id)?.audioBuffer()
  if (!b) return
  const { findBeats } = await import('../core/palette'),
    t = findBeats(b)
      .map(q => q + shift)
      .filter(q => q >= 0)
  useApp.setState({ beats: t })
  toast(
    t.length
      ? `Marked ${t.length} beats on the timeline. Keyframes snap to them.`
      : 'No clear beat found in that track.'
  )
}

// ── shapes ───────────────────────────────────────────────────────────────
const SIZE3: Record<string, [number, number, number]> = {
  panel: [1.6, 1, 0.06],
  capsule: [0.5, 1.2, 0.5],
  arrow: [1.6, 0.8, 0.25],
  star: [1, 1, 0.25],
  heart: [1, 0.95, 0.3],
  triangle: [1, 0.9, 0.25],
  torus: [1, 1, 0.26],
}
const TINT = ['#d8653f', '#3f6fd8', '#e0a93a', '#3f9e74', '#8a62d0', '#d3d0c8']
/** Shapes drawn by the same outline code the picture uses; the round solids get a little shading. */
function Glyph({ id, flat, tint }: { id: string; flat?: boolean; tint: string }) {
  const c = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const g = c.current!.getContext('2d')!,
      S = 120
    g.clearRect(0, 0, S, S)
    g.save()
    g.translate(S / 2, S / 2)
    g.lineCap = g.lineJoin = 'round'
    const shade = (x0: number, y0: number, x1: number, y1: number) => {
      const q = g.createLinearGradient(x0, y0, x1, y1)
      q.addColorStop(0, mixHex(tint, '#ffffff', 0.35))
      q.addColorStop(0.55, tint)
      q.addColorStop(1, mixHex(tint, '#000000', 0.45))
      return q
    }
    const poly = (p: number[][], f: string | CanvasGradient) => {
      g.fillStyle = f
      g.beginPath()
      p.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](q[0], q[1]))
      g.closePath()
      g.fill()
    }
    const lit = mixHex(tint, '#ffffff', 0.3),
      dim = mixHex(tint, '#000000', 0.4)
    if (flat) {
      g.fillStyle = g.strokeStyle = '#d6d6d6'
      g.lineWidth = 7
      if (id === 'line' || id === 'arrow' || id === 'curve') {
        g.beginPath()
        if (id === 'curve') {
          g.moveTo(-34, 24)
          g.quadraticCurveTo(-6, -24, 32, -20)
          g.moveTo(14, -34)
          g.lineTo(33, -20)
          g.lineTo(16, -5)
        } else {
          g.moveTo(-36, 0)
          g.lineTo(36, 0)
          if (id === 'arrow') {
            g.moveTo(18, -17)
            g.lineTo(36, 0)
            g.lineTo(18, 17)
          }
        }
        g.stroke()
      } else {
        g.beginPath()
        outline(g, id, id === 'rect' ? 78 : 66, id === 'rect' ? 54 : 62, 10)
        g.fill()
      }
    } else if (id === 'cube') {
      poly(
        [
          [0, -38],
          [35, -20],
          [0, -2],
          [-35, -20],
        ],
        lit
      )
      poly(
        [
          [-35, -20],
          [0, -2],
          [0, 38],
          [-35, 20],
        ],
        tint
      )
      poly(
        [
          [35, -20],
          [0, -2],
          [0, 38],
          [35, 20],
        ],
        dim
      )
    } else if (id === 'pyramid') {
      poly(
        [
          [0, -36],
          [6, 34],
          [-38, 18],
        ],
        lit
      )
      poly(
        [
          [0, -36],
          [38, 14],
          [6, 34],
        ],
        dim
      )
    } else if (id === 'sphere' || id === 'torus') {
      const q = g.createRadialGradient(-12, -14, 3, 0, 0, 38)
      q.addColorStop(0, mixHex(tint, '#ffffff', 0.6))
      q.addColorStop(0.45, tint)
      q.addColorStop(1, dim)
      g.beginPath()
      g.arc(0, 0, 36, 0, 7)
      if (id === 'torus') g.arc(0, 0, 17, 0, 7, true)
      g.fillStyle = id === 'torus' ? shade(-30, -30, 30, 30) : q
      g.fill('evenodd')
    } else if (id === 'cylinder' || id === 'cone') {
      const f = shade(-30, 0, 32, 0)
      if (id === 'cone')
        poly(
          [
            [0, -38],
            [30, 26],
            [-30, 26],
          ],
          f
        )
      else {
        g.fillStyle = f
        g.fillRect(-29, -26, 58, 52)
      }
      g.fillStyle = f
      g.beginPath()
      g.ellipse(0, 26, id === 'cone' ? 30 : 29, 9, 0, 0, 7)
      g.fill()
      if (id === 'cylinder') {
        g.fillStyle = lit
        g.beginPath()
        g.ellipse(0, -26, 29, 9, 0, 0, 7)
        g.fill()
      }
    } else if (id === 'capsule') {
      g.fillStyle = shade(-18, 0, 20, 0)
      g.beginPath()
      g.roundRect(-18, -39, 36, 78, 18)
      g.fill()
    } else {
      for (const [dx, f] of [
        [7, dim],
        [0, shade(-30, -30, 30, 34)],
      ] as const) {
        g.save()
        g.translate(dx - 3, dx * 0.7 - 2)
        g.fillStyle = f
        g.beginPath()
        outline(g, id, id === 'arrow' || id === 'panel' ? 76 : 66, id === 'arrow' || id === 'panel' ? 46 : 62, 8)
        g.fill()
        g.restore()
      }
    }
    g.restore()
  }, [])
  return <canvas ref={c} width={120} height={120} className="size-full" />
}
function ShapeShelf() {
  const doc = useApp(s => s.doc),
    also = useApp(s => s.also)
  const cell = 'raise aspect-square rounded-xl p-1 outline-none focus-visible:ring-2 focus-visible:ring-ring'
  const media = () =>
    void pickFiles('image/*,video/*', false).then(async ([f]) => {
      if (!f) return
      const m = await addFile(f)
      useApp.setState(s => ({ media: s.media + 1 }))
      addOverlay('image', { media: m.meta.id, name: m.meta.name, width: 0.3 })
    })
  return (
    <>
      <Head>Shader materials</Head>
      <div className="grid grid-cols-2 gap-1.5 pb-1">
        {TEXT_MATERIALS.map(m => (
          <button
            key={m.id}
            className="opt flex flex-col items-start rounded-lg raise px-2.5 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
            title={m.note}
            onClick={() =>
              addOverlay('text', {
                text: 'Plinth',
                font: 'Bricolage Grotesque',
                weight: 800,
                size: 160,
                tracking: -0.04,
                y: 0.5,
                material: m.id,
                color: m.defaultColor ?? '#ffffff',
                ...(m.hasColor2 && m.defaultColor2 ? { matColor2: m.defaultColor2 } : {}),
                matSpeed: 1,
                matDepth: 1,
              })
            }
          >
            <b className="truncate text-xs font-medium">{m.name}</b>
            <span className="truncate text-[10px] text-muted-foreground">{m.group}</span>
          </button>
        ))}
      </div>
      <Head>In the scene</Head>
      <div className="grid grid-cols-4 gap-1.5">
        {SOLIDS.map(([id, n], i) => {
          const [w, h, d] = SIZE3[id] ?? [1, 1, 1]
          return (
            <button
              key={id}
              className={cell}
              title={n}
              aria-label={'Add ' + n}
              onClick={() =>
                addOverlay('text3d', {
                  shape: id,
                  w,
                  h,
                  d,
                  size: 5,
                  round: 0.16,
                  finish: 'gloss',
                  text: '',
                  color: TINT[i % TINT.length],
                })
              }
            >
              <Glyph id={id} tint={TINT[i % TINT.length]} />
            </button>
          )
        })}
      </div>
      <Head>On top of the picture</Head>
      <div className="grid grid-cols-4 gap-1.5">
        {FLATS.map(([id, n]) => (
          <button
            key={id}
            className={cell}
            title={n}
            aria-label={'Add flat ' + n.toLowerCase()}
            onClick={() => {
              const open = ['line', 'arrow', 'curve'].includes(id)
              addOverlay('shape', {
                shape: id,
                text: '',
                width: open ? 0.16 : 0.12,
                tall: id === 'rect' ? 0.08 : id === 'curve' ? 0.08 : open ? 0.01 : 0.12,
                stroke: open ? 14 : 0,
                radius: 24,
                intro: open ? 'wipe' : 'pop',
                introDur: 0.6,
                y: 0.3,
              })
            }}
          >
            <Glyph id={id} flat tint="#ffffff" />
          </button>
        ))}
      </div>
      <Head>Layers</Head>
      <Line icon={Captions} title="Picture or video" note="Flat, on top of the scene. Videos loop" onClick={media} />
      <Head>Groups</Head>
      {(doc.groups ?? []).map(g => (
        <Line
          key={g.id}
          icon={Shapes}
          title={g.name}
          note={`${[...doc.devices, ...doc.overlays].filter(q => q.group === g.id).length} objects`}
          onClick={() => select('group:' + g.id)}
        />
      ))}
      <Hint className="mb-2 px-1">
        Shift-click objects in the picture, then press Ctrl G. A group moves, turns and animates as one.
      </Hint>
      {also.length > 0 && (
        <Button className="w-full" onClick={() => group([app().sel, ...also])}>
          Group {also.length + 1} objects
        </Button>
      )}
    </>
  )
}
