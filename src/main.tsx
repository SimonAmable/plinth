import { addFile } from './core/media'
import { createRoot } from 'react-dom/client'
import { useEffect } from 'react'
import './fonts'
import './ui/style.css'
import { Metal } from './metal'
import {
  app,
  addOverlay,
  applyTemplate,
  duplicate,
  edit,
  group,
  openDoc,
  select,
  ungroup,
  redo,
  remove,
  seek,
  takeFiles,
  setTheme,
  undo,
  useApp,
  db,
} from './core/store'
import { Library, pickFiles, Rail } from './ui/Library'
import { Inspector } from './ui/Inspector'
import { present, Viewport } from './ui/Viewport'
import { copyKeys, deleteKeys, addCut, pasteKeys, play, Timeline, Transport } from './ui/Timeline'
import { startBlock } from './ui/Motion'
import { Dialogs } from './ui/Dialogs'
import {
  Bot,
  Check,
  ChevronDown,
  Film,
  Image,
  Download,
  FilePlus,
  FolderOpen,
  Keyboard,
  LayoutGrid,
  Maximize,
  Search,
  SlidersHorizontal,
} from 'lucide-react'
import { cn } from './lib/utils'
import { Button } from './ui/components/button'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './ui/components/dropdown-menu'
import { Tip, TooltipProvider } from './ui/components/tooltip'
import { openFile, saveFile } from './core/project'
import { runJob } from './core/exporter'
import { stage } from './core/stage'
import { TEMPLATES } from './core/templates'
import { evalDoc, newDoc } from './core/doc'
const Mark = () => (
  <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden>
    <rect x="6.5" y="1" width="7" height="11" rx="1.6" fill="var(--time)" />
    <path d="M4 13h12v2.500H4zM2 16.500h16V19H2z" fill="currentColor" />
  </svg>
)
const open = (dialog: ReturnType<typeof app>['dialog']) => () => useApp.setState({ dialog, playing: false })
function Menu() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="brand h-9 gap-1 px-2 text-foreground" aria-label="Plinth menu">
          <Mark />
          <ChevronDown className="size-3.5 text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60">
        <DropdownMenuItem onSelect={() => void openDoc(newDoc(), true)}>
          <FilePlus />
          New project
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={open('projects')}>
          <LayoutGrid />
          All projects
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void pickFiles('.plinth', false).then(f => f[0] && openFile(f[0]))}>
          <FolderOpen />
          Open a file
        </DropdownMenuItem>
        <DropdownMenuItem keys="Ctrl S" onSelect={() => void saveFile()}>
          <Download />
          Save as a file
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem keys="Ctrl K" onSelect={open('command')}>
          <Search />
          Search everything
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={open('agent')}>
          <Bot />
          Let an agent drive
        </DropdownMenuItem>
        <DropdownMenuItem keys="?" onSelect={open('keys')}>
          <Keyboard />
          Shortcuts
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
function Top() {
  const name = useApp(s => s.doc.name),
    saved = useApp(s => s.saved),
    mode = useApp(s => s.mode),
    guides = useApp(s => s.guides),
    gizmo = useApp(s => s.gizmo),
    photo = useApp(s => s.photo),
    theme = useApp(s => s.theme)
  return (
    <header className="top flex h-12 shrink-0 items-center gap-1.5 px-2 md:h-14 md:px-3">
      <input
        className="name h-8 w-24 min-w-0 rounded-full bg-transparent px-2 font-medium outline-none hover:bg-secondary focus:bg-secondary sm:w-36 md:w-48 md:px-3"
        aria-label="Project name"
        value={name}
        spellCheck={false}
        onChange={e =>
          edit(d => {
            d.name = e.target.value
          }, 'name')
        }
        onKeyDown={e => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
      />
      <span className="flex-1" />
      <span
        className="saved well hidden h-7 items-center gap-1.5 rounded-full px-3 text-xs whitespace-nowrap text-muted-foreground md:flex"
        role="status"
      >
        {saved === 'saved' && <Check className="size-3.5 text-foreground" />}
        {saved === 'unsaved' ? 'Not saved' : saved === 'saving' ? 'Saving' : 'Saved'}
      </span>
      <DropdownMenu>
        <Tip text="View">
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="View">
              <SlidersHorizontal />
            </Button>
          </DropdownMenuTrigger>
        </Tip>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel>Picture on the stage</DropdownMenuLabel>
          {(
            [
              ['auto', 'Ray traced when you stop'],
              ['realtime', 'Always the fast preview'],
              ['studio', 'Keep refining'],
            ] as const
          ).map(([v, n]) => (
            <DropdownMenuCheckboxItem key={v} checked={mode === v} onSelect={() => useApp.setState({ mode: v })}>
              {n}
            </DropdownMenuCheckboxItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuCheckboxItem checked={gizmo} onSelect={() => useApp.setState({ gizmo: !gizmo })}>
            Move and turn handles
          </DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem checked={guides} onSelect={() => useApp.setState({ guides: !guides })}>
            Thirds and safe area
          </DropdownMenuCheckboxItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>Interface</DropdownMenuLabel>
          {(
            [
              ['system', 'Match this computer'],
              ['light', 'Light'],
              ['dark', 'Dark'],
            ] as const
          ).map(([v, n]) => (
            <DropdownMenuCheckboxItem key={v} checked={theme === v} onSelect={() => setTheme(v)}>
              {n}
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <Tip text="Present full screen" keys="F">
        <Button
          variant="ghost"
          size="icon"
          className="hidden sm:inline-flex"
          aria-label="Present full screen"
          onClick={present}
        >
          <Maximize />
        </Button>
      </Tip>
      <div
        className="well flex h-8 items-center rounded-full p-[3px] md:h-9"
        role="radiogroup"
        aria-label="What you are making"
      >
        {(
          [
            [true, 'Photo', Image],
            [false, 'Video', Film],
          ] as const
        ).map(([v, n, I]) => (
          <button
            key={n}
            role="radio"
            aria-checked={photo === v}
            className={cn(
              'flex h-full items-center gap-1.5 rounded-full px-2.5 text-[12px] font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring md:px-3.5 md:text-[13px]',
              photo === v &&
                'bg-primary text-primary-foreground shadow-[inset_0_1px_0_rgb(255_255_255/.2),0_1px_3px_rgb(0_0_0/.35)] hover:text-primary-foreground'
            )}
            onClick={() => useApp.setState({ photo: v, playing: false })}
          >
            <I className="size-3.5 md:size-4" />
            <span className="hidden sm:inline">{n}</span>
          </button>
        ))}
      </div>
      <Button
        variant="default"
        className="go metal-button h-8 rounded-full px-3 shadow-[inset_0_-1px_0_rgb(0_0_0/.12),0_1px_3px_rgb(0_0_0/.4)] md:h-9 md:px-4"
        onClick={open('export')}
      >
        <Metal />
        <Download />
        <span>
          Export<span className="hidden sm:inline"> {photo ? 'photo' : 'video'}</span>
        </span>
      </Button>
    </header>
  )
}
function keys(e: KeyboardEvent) {
  const s = app(),
    typing =
      /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName) &&
      (e.target as HTMLInputElement).type !== 'range',
    m = e.ctrlKey || e.metaKey,
    k = e.key.toLowerCase()
  if (s.exporting || e.defaultPrevented) return
  const go = (f: () => void) => {
    e.preventDefault()
    f()
  }
  if (m && k === 'k') return go(() => useApp.setState({ dialog: s.dialog === 'command' ? '' : 'command' }))
  if (m && k === 's') return go(() => void saveFile())
  if (m && k === 'e') return go(() => useApp.setState({ dialog: 'export', playing: false }))
  if (typing || s.dialog) return
  if (s.present) {
    if (k === 'escape' || k === 'f') return go(present)
    if (k === ' ') return go(play)
    return
  }
  if (m && k === 'z') return go(e.shiftKey ? redo : undo)
  if (m && k === 'y') return go(redo)
  if (m && k === 'g')
    return go(() => (s.sel.startsWith('group:') ? ungroup(s.sel.slice(6)) : group([s.sel, ...s.also])))
  if (m && k === 'd') return go(() => duplicate(s.sel))
  if (m && k === 'c') {
    if (copyKeys()) e.preventDefault()
    return
  }
  if (m) return
  if (k === ' ' && (e.target as HTMLElement).matches?.('button:focus-visible')) return
  if (k === ' ') return go(play)
  if (k === 't') useApp.setState({ dock: !s.dock })
  if (k === 'c') addCut()
  if (k === 'b') (select('cam'), startBlock('cam'))
  if (k === 'h') useApp.setState({ gizmo: !s.gizmo })
  if (k === 'arrowleft' || k === 'arrowright')
    return go(() => seek(s.time + ((k === 'arrowleft' ? -1 : 1) * (e.shiftKey ? 10 : 1)) / s.doc.fps))
  if (k === 'home') return go(() => seek(0))
  if (k === 'end') return go(() => seek(s.doc.duration))
  if (k === 'a') useApp.setState({ animate: !s.animate })
  if (k === 'r') useApp.setState({ tool: 'turn' })
  if (k === 'v') useApp.setState({ tool: 'move' })
  if (k === 'g') useApp.setState({ guides: !s.guides })
  if (k === 'f') present()
  if (k === 'escape') useApp.setState({ sel: 'cam', keys: [], block: '', also: [] })
  if (k === '?') useApp.setState({ dialog: 'keys' })
  if ((k === 'delete' || k === 'backspace') && !deleteKeys()) remove(s.sel)
}
function App() {
  const theme = useApp(s => s.theme),
    show = useApp(s => s.present),
    dock = useApp(s => s.dock),
    lib = useApp(s => s.lib),
    photo = useApp(s => s.photo)
  useEffect(() => {
    const q = matchMedia('(prefers-color-scheme: dark)'),
      f = () => document.documentElement.classList.toggle('dark', theme === 'dark' || (theme === 'system' && q.matches))
    f()
    q.addEventListener('change', f)
    return () => q.removeEventListener('change', f)
  }, [theme])
  useEffect(() => {
    void (async () => {
      const q = new URLSearchParams(location.search).get('template')
      if (q && TEMPLATES.some(t => t.id === q)) return applyTemplate(q)
      const last = await db.get('kv', 'last').catch(() => null),
        r = last && (await db.get('docs', last.v).catch(() => null))
      if (r) await openDoc(r.doc)
      else await applyTemplate('hero')
    })().finally(() => {
      api.ready = true
      goLive()
    })
    const paste = (e: ClipboardEvent) => {
        if (/^(INPUT|TEXTAREA)$/.test((e.target as HTMLElement).tagName)) return
        const f = [...(e.clipboardData?.files ?? [])]
        if (f.length) {
          e.preventDefault()
          void takeFiles(f)
        } else pasteKeys()
      },
      fs = () => {
        if (!document.fullscreenElement && app().present) present()
      },
      stop = (e: Event) => e.preventDefault()
    addEventListener('keydown', keys)
    addEventListener('paste', paste)
    document.addEventListener('fullscreenchange', fs)
    addEventListener('dragover', stop)
    addEventListener('drop', stop)
    return () => {
      removeEventListener('keydown', keys)
      removeEventListener('paste', paste)
      document.removeEventListener('fullscreenchange', fs)
      removeEventListener('dragover', stop)
      removeEventListener('drop', stop)
    }
  }, [])
  return (
    <TooltipProvider delayDuration={450} skipDelayDuration={200}>
      <div className={cn('app flex h-dvh w-full max-w-full flex-col overflow-hidden bg-app', show && 'present')}>
        <div className="relative flex min-h-0 flex-1 max-md:flex-col-reverse">
          {!show && (
            <>
              <Rail menu={<Menu />} />
              {lib === '@' ? <Inspector /> : lib && <Library />}
            </>
          )}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            {!show && <Top />}
            <Viewport />
            {!show && !photo && (
              <>
                <Transport />
                {dock && <Timeline />}
              </>
            )}
          </div>
        </div>
        <Dialogs />
      </div>
    </TooltipProvider>
  )
}
/** Scripting surface used by the command line tool and tests. */
import { applyRig, RIGS } from './engine/rigs'
import { SETS } from './engine/sets'
import { ENVS } from './engine/environments'
import { PAPERS } from './core/papers'
import { leavePlace, putPaper, putPlace, showPlace } from './core/place'
import { DEVICES } from './engine/devices/library'
import { useSet as putSet } from './core/templates'
import { restY } from './core/compose'
import { newDevice, newScreen } from './core/doc'
import { agent, goLive, offerTools } from './agent/tools'
const api = {
  ready: false,
  agent,
  openFile,
  TEMPLATES,
  applyRig,
  RIGS,
  SETS,
  ENVS,
  PAPERS,
  putPlace,
  putPaper,
  showPlace,
  leavePlace,
  DEVICES,
  putSet,
  restY,
  newDevice,
  newScreen,
  app,
  useApp,
  edit,
  group,
  select,
  ungroup,
  openDoc,
  applyTemplate,
  takeFiles,
  addOverlay,
  addFile,
  runJob,
  evalDoc,
  newDoc,
  seek,
  get stage() {
    return stage
  },
  templates: TEMPLATES.map(t => t.id),
}
;(window as any).plinth = api
if ('serviceWorker' in navigator && import.meta.env.PROD && !/[?&]headless=/.test(location.search))
  void navigator.serviceWorker.register('sw.js').catch(() => 0)
offerTools()
createRoot(document.getElementById('root')!).render(<App />)
