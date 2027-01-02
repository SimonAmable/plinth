import { Metal } from '../metal'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowUp, Check, Copy, FileCode, Play, Sparkles, Trash2, X } from 'lucide-react'
import { toast as show, Toaster } from 'sonner'
import {
  addLight,
  addOverlay,
  app,
  applyTemplate,
  duplicate,
  openDoc,
  setClip,
  placeDevice,
  redo,
  remove,
  setTheme,
  toast,
  undo,
  useApp,
  db,
  edit,
} from '../core/store'
import {
  FORMATS,
  isAlpha,
  QUALITY,
  runJob,
  safeName,
  saveBlob,
  suggestBitrate,
  usable,
  type Job,
  type StillFormat,
  type VideoFormat,
} from '../core/exporter'
import { stage } from '../core/stage'
import { lensPasses } from '../core/frame'
import { addFile, library } from '../core/media'
import { TEMPLATES, useSet as putSet } from '../core/templates'
import { DEVICES } from '../engine/devices/library'
import { applyRig, RIGS } from '../engine/rigs'
import { SETS } from '../engine/sets'
import { ENV, ENVS } from '../engine/environments'
import { PAPERS } from '../core/papers'
import { putPaper } from '../core/place'
import { enterPlace } from './Backdrops'
import { MOVES, runMove } from '../core/moves'
import { newDoc, uid, type Doc } from '../core/doc'
import { openFile, saveFile, scrollPack, setMayRun } from '../core/project'
import { CODE_PRESETS, LLM_PROMPT, runBrowserCode, type BrowserExecResult } from '../agent/browserExec'
import { cn } from '../lib/utils'
import { Button } from './components/button'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from './components/command'
import { Modal } from './components/dialog'
import { Input, Textarea } from './components/input'
import { Hint, nowDoc, Num, NumField, Pick, Row, Seg, Toggle } from './kit'
import { addCut, play } from './Timeline'
import { present } from './Viewport'
import { pickFiles, TABS } from './Library'

const close = () => useApp.setState({ dialog: '', fontPick: null })

const ago = (s: number) =>
  s < 60 ? `${Math.max(1, Math.round(s))} s` : s < 3600 ? `${Math.round(s / 60)} min` : `${(s / 3600).toFixed(1)} h`
let memo: any = null,
  memoRows: { media: string; text: string }[] = []
/** How this computer compares with the machine the estimates were measured on. Learned from finished exports. */
const speed = (e: string) => Number(localStorage.getItem('plinth-speed-' + e)) || 1
export function Export() {
  const d = useApp(s => s.doc),
    t = useApp(s => s.time),
    anim =
      Object.keys(d.tracks).length > 0 ||
      d.devices.some(v => Object.values(v.screens).some(s => s.clips.some(c => c.dur > 0)))
  interface Opt {
    kind: 'still' | 'video' | 'scroll' | 'set'
    scale: number
    still: StillFormat
    video: VideoFormat
    q: string
    vq: string
    engine: 'studio' | 'realtime'
    vengine: 'auto' | 'studio' | 'realtime'
    transparent: boolean
    from: number
    to: number
    fps: number
    rate: number
    blur: boolean
    audio: boolean
  }
  const [o, setO] = useState<Opt>(() => ({
      kind: (anim ? 'video' : 'still') as Opt['kind'],
      scale: 1,
      still: 'png' as StillFormat,
      video: 'mp4' as VideoFormat,
      q: 'high',
      vq: 'good',
      engine: 'studio' as const,
      vengine: 'auto' as const,
      transparent: d.bg.kind === 'none' && d.set.kind === 'none',
      from: 0,
      to: d.duration,
      fps: d.fps,
      rate: 0,
      blur: true,
      audio: true,
      ...memo,
      ...(app().photo ? { kind: 'still' } : memo && memo.kind === 'still' && anim ? { kind: 'video' } : {}),
      ...(memo && !anim && memo.kind === 'video' ? { kind: 'still' } : {}),
    })),
    set = (p: Partial<typeof o>) => setO(q => (memo = { ...q, ...p }))
  useEffect(() => {
    setO(q => ({ ...q, from: 0, to: d.duration, fps: d.fps }))
  }, [])
  const [run, setRun] = useState<{ p: number; eta: string } | null>(null),
    [ok, setOk] = useState<Set<VideoFormat> | null>(null),
    cv = useRef<HTMLCanvasElement>(null),
    ac = useRef<AbortController>(null),
    [w, h] = [Math.round(d.w * o.scale), Math.round(d.h * o.scale)],
    many = o.kind === 'set',
    still = o.kind === 'still' || many,
    gpu = !!stage?.pt,
    huge = Math.max(w, h) > 4400,
    ql = still ? o.q : o.vq,
    engine = !gpu ? 'realtime' : still ? (huge ? 'studio' : o.engine) : o.vengine
  useEffect(() => {
    let on = true
    void usable(w, h).then(s => {
      if (on) {
        setOk(s)
        if (!s.has(o.video)) set({ video: 'mp4' })
      }
    })
    return () => {
      on = false
    }
  }, [w, h])
  const [rows, setRows] = useState<{ media: string; text: string }[]>(() => memoRows),
    keep = (r: typeof rows) => setRows((memoRows = r)),
    head = d.overlays.find(v => v.kind === 'text' || v.kind === 'text3d')
  const spp = QUALITY.find(q => q.id === ql)!.spp,
    frames = many
      ? Math.max(1, rows.length)
      : still
        ? 1
        : Math.max(1, Math.round((o.to - o.from) * (o.kind === 'scroll' ? 24 : o.fps))),
    passes = stage?.frame ? lensPasses(stage.frame, h, Math.min(64, Math.max(12, spp)), still ? 128 : 64) : spp,
    cost = (e: string) =>
      frames *
      speed(e) *
      (e === 'studio'
        ? (w * h * Math.max(8, spp * 0.55)) / 18e6 + (w * h) / 14e6 + 0.08
        : 0.04 + ((w * h) / 2.07e6) * 0.03),
    est = cost(engine),
    alpha = still ? o.still !== 'jpeg' : o.kind === 'scroll' || isAlpha(o.video)
  useEffect(() => {
    const c = cv.current,
      s = stage
    if (!c || !s) return
    const k = Math.min(1, 900 / Math.max(s.W, s.H))
    c.width = s.W * k
    c.height = s.H * k
    const g = c.getContext('2d')!
    g.drawImage(s.rtc, 0, 0, c.width, c.height)
    g.drawImage(s.ovc, 0, 0, c.width, c.height)
  }, [])
  const addRows = async () => {
    const n = [...rows]
    for (const f of await pickFiles('image/*', true))
      try {
        const m = await addFile(f)
        n.push({ media: m.meta.id, text: head?.text ?? '' })
      } catch (e) {
        toast((e as Error).message, true)
      }
    keep(n)
  }
  const goSet = async () => {
    const a = (ac.current = new AbortController()),
      files: Record<string, Uint8Array> = {},
      t0 = performance.now(),
      dev = d.devices[0],
      ext = o.still === 'jpeg' ? 'jpg' : o.still
    setRun({ p: 0, eta: '' })
    try {
      for (let i = 0; i < rows.length; i++) {
        const q = structuredClone(d)
        if (dev) setClip(q, dev.id, Object.keys(dev.screens)[0] ?? 'main', rows[i].media)
        const h1 = q.overlays.find(v => v.id === head?.id)
        if (h1) h1.text = rows[i].text
        const b = await runJob(
          {
            kind: 'still',
            w,
            h,
            engine,
            spp: engine === 'studio' ? spp : Math.min(64, Math.max(12, spp)),
            transparent: o.transparent && alpha,
            still: o.still,
            video: 'mp4',
            fps: 30,
            from: 0,
            to: 1,
            bitrate: 1,
            blur: false,
            audio: false,
            time: t,
            signal: a.signal,
            onProgress: (p, c) => {
              const u = (i + p) / rows.length,
                el = (performance.now() - t0) / 1000
              setRun({ p: u, eta: u > 0.05 && u < 1 ? ago(el / u - el) + ' left' : '' })
              if (c && cv.current) {
                const k = Math.min(1, 900 / Math.max(c.width, c.height))
                cv.current.width = c.width * k
                cv.current.height = c.height * k
                cv.current.getContext('2d')!.drawImage(c, 0, 0, cv.current.width, cv.current.height)
              }
            },
          },
          q
        )
        files[
          `${String(i + 1).padStart(2, '0')} ${safeName(rows[i].text.split('\n')[0] || library.get(rows[i].media)!.meta.name.replace(/\.\w+$/, '')).slice(0, 60)}.${ext}`
        ] = new Uint8Array(await b!.arrayBuffer())
      }
      const { zipSync } = await import('fflate')
      await saveBlob(
        new Blob([zipSync(files, { level: 0 }) as any], { type: 'application/zip' }),
        `${safeName(d.name)}.zip`
      )
      toast(`Exported ${rows.length} pictures`)
      close()
    } catch (e) {
      if ((e as Error).name === 'AbortError') toast('Export cancelled')
      else toast((e as Error).message, true)
    }
    setRun(null)
  }
  const go = async () => {
    const job: Job = {
        kind: still ? 'still' : 'video',
        w,
        h,
        engine,
        spp: engine === 'studio' ? spp : Math.min(64, Math.max(12, spp)),
        transparent: o.transparent && alpha,
        still: o.still,
        video: o.kind === 'scroll' ? 'png-seq' : o.video,
        fps: o.kind === 'scroll' ? 24 : o.fps,
        from: o.from,
        to: o.to,
        bitrate: o.rate || suggestBitrate(w, h, o.fps, o.video),
        blur: o.blur,
        audio: o.audio,
        time: t,
      },
      ext = still
        ? o.still === 'jpeg'
          ? 'jpg'
          : o.still
        : o.kind === 'scroll'
          ? 'zip'
          : FORMATS.find(f => f.id === o.video)!.ext,
      name = `${safeName(d.name)}.${ext}`
    if (
      !still &&
      o.kind === 'video' &&
      !['png-seq', 'gif'].includes(o.video) &&
      est > 240 &&
      'showSaveFilePicker' in window
    )
      try {
        const hd = await (window as any).showSaveFilePicker({ suggestedName: name })
        job.sink = await hd.createWritable()
      } catch (e) {
        if ((e as Error).name === 'AbortError') return
      }
    const a = (ac.current = new AbortController())
    job.signal = a.signal
    const t0 = performance.now(),
      was = est
    let lastP = 0
    const scroll: Blob[] = []
    const tasks: Promise<void>[] = []
    job.onProgress = (p, c) => {
      const now = performance.now()
      if (now - lastP > 120 || p === 1) {
        lastP = now
        const el = (now - t0) / 1000
        setRun({ p, eta: p > 0.02 && p < 1 ? ago(el / p - el) + ' left' : '' })
      }
      if (c && cv.current) {
        const k = Math.min(1, 900 / Math.max(c.width, c.height))
        cv.current.width = c.width * k
        cv.current.height = c.height * k
        cv.current.getContext('2d')!.drawImage(c, 0, 0, cv.current.width, cv.current.height)
      }
      void tasks
      void scroll
    }
    setRun({ p: 0, eta: '' })
    try {
      let b = await runJob(job)
      if (o.kind === 'scroll' && b) {
        const { unzipSync } = await import('fflate'),
          z = unzipSync(new Uint8Array(await b.arrayBuffer())),
          out: Blob[] = []
        for (const k of Object.keys(z).sort()) {
          const im = await createImageBitmap(new Blob([z[k] as any], { type: 'image/png' })),
            c = new OffscreenCanvas(im.width, im.height)
          c.getContext('2d')!.drawImage(im, 0, 0)
          out.push(await c.convertToBlob({ type: 'image/webp', quality: 0.86 }))
        }
        b = await scrollPack(out, w, h, d.name)
      }
      {
        const s = speed(engine) * Math.min(4, Math.max(0.25, (performance.now() - t0) / 1000 / was))
        localStorage.setItem('plinth-speed-' + engine, String(+(speed(engine) * 0.4 + s * 0.6).toFixed(3)))
      }
      if (b) await saveBlob(b, name)
      toast(
        `Exported ${name}${b ? `, ${b.size > 1e6 ? (b.size / 1e6).toFixed(1) + ' MB' : Math.round(b.size / 1e3) + ' KB'}` : ''} in ${ago((performance.now() - t0) / 1000)}`
      )
      ;(window as any).__lastExport = b
      close()
    } catch (e) {
      if ((e as Error).name !== 'AbortError') {
        console.error(e)
        toast(`The export stopped: ${(e as Error).message}. Try a smaller size or another format.`, true)
      }
    }
    setRun(null)
  }
  const copy = async () => {
    setRun({ p: 0, eta: '' })
    try {
      const b = await runJob({
        kind: 'still',
        w,
        h,
        engine,
        spp,
        transparent: o.transparent,
        still: 'png',
        video: 'mp4',
        fps: 30,
        from: 0,
        to: 1,
        bitrate: 1,
        blur: false,
        audio: false,
        time: t,
        onProgress: p => setRun({ p, eta: '' }),
      })
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': b! })])
      toast('Picture copied')
      close()
    } catch (e) {
      toast('The browser did not allow copying. Export a file instead.', true)
    }
    setRun(null)
  }
  const quality = QUALITY.find(q => q.id === ql)!,
    sizes = (['0.5', '1', '2', '4'] as string[]).filter(k => Math.max(d.w, d.h) * +k <= (still && gpu ? 8192 : 4320))
  const move = (i: number) => {
    const n = [...rows]
    ;[n[i - 1], n[i]] = [n[i], n[i - 1]]
    keep(n)
  }
  return (
    <Modal
      title="Export"
      onClose={() => {
        if (!run) close()
      }}
    >
      <div className="xp flex min-h-0 flex-1 border-t">
        <div className="grid min-h-[420px] flex-1 place-items-center bg-stage p-8">
          <canvas ref={cv} className="max-h-[60vh] max-w-full rounded-[3px] shadow-[0_12px_40px_rgb(0_0_0/.14)]" />
        </div>
        <div className="flex w-[340px] shrink-0 flex-col border-l">
          <div className="flex-1 space-y-1.5 overflow-y-auto p-4">
            <Seg
              label="What to export"
              className="mb-3 h-8"
              value={o.kind}
              set={v => set({ kind: v })}
              items={[
                ['video', 'Video'],
                ['still', 'Picture'],
                ['set', 'Set'],
                ['scroll', 'Scroll page'],
              ]}
            />
            {o.kind === 'scroll' && (
              <Hint className="pb-2">A small web page that plays your animation as people scroll.</Hint>
            )}
            {o.kind === 'video' && (
              <>
                <Row label="Format">
                  <Pick
                    label="Format"
                    value={o.video}
                    set={v => set({ video: v as VideoFormat })}
                    items={FORMATS.filter(f => !ok || ok.has(f.id)).map(f => [f.id, f.name])}
                  />
                </Row>
                <Hint className="pb-1 pl-[86px]">{FORMATS.find(f => f.id === o.video)?.note}</Hint>
              </>
            )}
            {still && (
              <Row label="Format">
                <Seg
                  label="File type"
                  value={o.still}
                  set={v => set({ still: v })}
                  items={[
                    ['png', 'PNG'],
                    ['jpeg', 'JPEG'],
                    ['webp', 'WebP'],
                  ]}
                />
              </Row>
            )}
            <Row label="Size">
              <Seg
                label="Size"
                value={String(o.scale)}
                set={v => set({ scale: +v })}
                items={sizes.map(k => [k, k + '×', `${d.w * +k} × ${d.h * +k}`] as [string, string, string])}
              />
            </Row>
            {gpu && !(still && huge) && (
              <Row label="Renderer">
                <Seg
                  label="Renderer"
                  value={engine as 'auto' | 'studio' | 'realtime'}
                  set={v =>
                    set(
                      still ? { engine: v as 'studio' | 'realtime' } : { vengine: v as 'auto' | 'studio' | 'realtime' }
                    )
                  }
                  items={
                    still
                      ? [
                          ['studio', 'Studio', 'Ray traced'],
                          ['realtime', 'Fast', 'Realtime'],
                        ]
                      : [
                          ['auto', 'Auto', 'Fast + Studio shots'],
                          ['realtime', 'Fast', 'Realtime'],
                          ['studio', 'Studio', 'All ray traced'],
                        ]
                  }
                />
              </Row>
            )}
            <Row label="Quality">
              <Seg
                label="Quality"
                value={ql}
                set={v => set(still ? { q: v } : { vq: v })}
                items={QUALITY.map(q => [q.id, q.name, q.note] as [string, string, string])}
              />
            </Row>
            {!still && (
              <>
                <Row label="From, to">
                  <NumField
                    className="w-auto! flex-1!"
                    label="From"
                    value={o.from}
                    min={0}
                    max={d.duration}
                    step={0.05}
                    unit="s"
                    onChange={v => set({ from: Math.min(v, o.to - 0.05) })}
                  />
                  <NumField
                    className="-ml-1! w-auto! flex-1!"
                    label="To"
                    value={o.to}
                    min={0}
                    max={d.duration}
                    step={0.05}
                    unit="s"
                    onChange={v => set({ to: Math.max(v, o.from + 0.05) })}
                  />
                </Row>
                {o.kind === 'video' && (
                  <>
                    <Row label="Frame rate">
                      <Pick
                        label="Frame rate"
                        value={String(o.fps)}
                        set={v => set({ fps: +v })}
                        items={['12', '24', '25', '30', '50', '60', '120'].map(f => [f, f + ' fps'])}
                      />
                    </Row>
                    {!['prores', 'gif', 'png-seq'].includes(o.video) && (
                      <Row label="Bitrate">
                        <Num
                          bare
                          label="Bitrate"
                          value={o.rate || suggestBitrate(w, h, o.fps, o.video)}
                          min={1}
                          max={150}
                          unit=" Mb/s"
                          onChange={v => set({ rate: v })}
                        />
                      </Row>
                    )}
                  </>
                )}
                <Row label="Motion blur">
                  <Toggle label="Motion blur" on={o.blur} set={v => set({ blur: v })} />
                </Row>
              </>
            )}
            {alpha && (
              <Row label="Transparent">
                <Toggle label="Transparent background" on={o.transparent} set={v => set({ transparent: v })} />
              </Row>
            )}
            {o.transparent && alpha && d.set.kind !== 'none' && (
              <Hint>Your set stays in the picture. Choose “Backdrop only” under Set to cut the device out.</Hint>
            )}
            {many && (
              <div className="pt-3">
                {rows.map((r, i) => (
                  <div className="setrow mb-2 flex items-center gap-2" key={i}>
                    <img src={library.get(r.media)?.meta.thumb} alt="" className="size-10 rounded-md object-cover" />
                    {head ? (
                      <Textarea
                        rows={2}
                        aria-label={`Headline ${i + 1}`}
                        value={r.text}
                        onChange={e => keep(rows.map((q, k) => (k === i ? { ...q, text: e.target.value } : q)))}
                      />
                    ) : (
                      <span className="flex-1 truncate">{library.get(r.media)?.meta.name}</span>
                    )}
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Move picture ${i + 1} up`}
                      disabled={!i}
                      onClick={() => move(i)}
                    >
                      <ArrowUp />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Remove picture ${i + 1}`}
                      onClick={() => keep(rows.filter((_, k) => k !== i))}
                    >
                      <X />
                    </Button>
                  </div>
                ))}
                <Button className="w-full" onClick={() => void addRows()}>
                  Add screenshots
                </Button>
                <Hint className="pt-2">
                  Each one goes on the first device{head ? ' with its own headline' : ''}. Light, angle and set stay the
                  same, so the set matches.
                </Hint>
              </div>
            )}
          </div>
          <footer className="shrink-0 border-t p-4">
            {run ? (
              <>
                <div
                  className="bar2 h-1 overflow-hidden rounded-full bg-input"
                  role="progressbar"
                  aria-valuenow={Math.round(run.p * 100)}
                >
                  <i className="block h-full bg-foreground" style={{ width: `${run.p * 100}%` }} />
                </div>
                <div className="mt-3 flex items-center text-xs tabular-nums">
                  <span className="flex-1 text-muted-foreground">
                    {Math.round(run.p * 100)}%{run.eta && `, ${run.eta}`}
                  </span>
                  <Button size="sm" onClick={() => ac.current?.abort()}>
                    Cancel
                  </Button>
                </div>
              </>
            ) : (
              <>
                <p className="mb-3 text-xs text-muted-foreground tabular-nums">
                  {w} × {h} pixels{frames > 1 ? `, ${frames} ${many ? 'pictures' : 'frames'}` : ''}. About{' '}
                  {ago(est + (frames > 1 ? 0 : 0.5))}
                  {gpu && !still && engine === 'realtime' ? `, or ${ago(cost('studio'))} in Studio` : ''}.
                </p>
                <div className="flex gap-1.5">
                  <Button
                    variant="default"
                    className="go metal-button h-9 flex-1"
                    disabled={many && !rows.length}
                    onClick={() => void (many ? goSet() : go())}
                  >
                    <Metal />
                    Export{' '}
                    {many
                      ? rows.length > 1
                        ? `${rows.length} pictures`
                        : 'pictures'
                      : still
                        ? 'picture'
                        : o.kind === 'scroll'
                          ? 'page'
                          : 'video'}
                  </Button>
                  {still && !many && (
                    <Button className="h-9" onClick={() => void copy()}>
                      <Copy />
                      Copy
                    </Button>
                  )}
                </div>
              </>
            )}
          </footer>
        </div>
      </div>
    </Modal>
  )
}

// ── projects ─────────────────────────────────────────────────────────────

export function Projects() {
  const [l, setL] = useState<{ id: string; doc: Doc; t: number; url?: string }[]>([]),
    cur = useApp(s => s.doc.id),
    [ask, setAsk] = useState('')
  const load = () =>
    void db
      .all('docs')
      .then(a => setL(a.sort((x, y) => y.t - x.t).map(q => ({ ...q, url: q.thumb && URL.createObjectURL(q.thumb) }))))
  useEffect(load, [])
  return (
    <Modal title="Projects" note="Saved in this browser" onClose={close}>
      <div className="overflow-y-auto px-5 pt-1 pb-6">
        <div className="mb-5 flex gap-1.5">
          <Button variant="default" onClick={() => void openDoc(newDoc(), true)}>
            New project
          </Button>
          <Button onClick={() => void pickFiles('.plinth', false).then(f => f[0] && openFile(f[0]))}>
            Open a file
          </Button>
        </div>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(190px,1fr))] gap-x-3 gap-y-5">
          {l.map(p => (
            <div key={p.id} className={'tile group/p' + (p.id === cur ? ' on' : '')}>
              <button
                className="block w-full rounded-lg outline-none ring-offset-2 ring-offset-popover focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => void openDoc(p.doc)}
              >
                <span
                  className={cn(
                    'block aspect-[4/3] overflow-hidden rounded-lg bg-secondary',
                    p.id === cur && 'ring-[1.5px] ring-foreground ring-offset-2 ring-offset-popover'
                  )}
                >
                  {p.url && <img src={p.url} alt="" className="size-full object-cover" />}
                </span>
                <b className="mt-2 block truncate font-medium">{p.doc.name}</b>
              </button>
              <div className="flex h-7 items-center text-xs text-muted-foreground">
                <span className="flex-1">
                  {new Date(p.t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
                </span>
                {ask === p.id ? (
                  <>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() =>
                        void db.del('docs', p.id).then(() => {
                          setAsk('')
                          load()
                        })
                      }
                    >
                      Delete for good
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setAsk('')}>
                      Keep
                    </Button>
                  </>
                ) : (
                  <span className="opacity-0 group-focus-within/p:opacity-100 group-hover/p:opacity-100">
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={'Copy ' + p.doc.name}
                      title="Make a copy"
                      onClick={() =>
                        void openDoc({ ...structuredClone(p.doc), id: uid(), name: p.doc.name + ' copy' }, true)
                      }
                    >
                      <Copy />
                    </Button>
                    {p.id !== cur && (
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={'Delete ' + p.doc.name}
                        title="Delete"
                        onClick={() => setAsk(p.id)}
                      >
                        <Trash2 />
                      </Button>
                    )}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </Modal>
  )
}

// ── agent ────────────────────────────────────────────────────────────────

const Copyable = ({ text }: { text: string }) => {
  const [done, setDone] = useState(false)
  return (
    <div className="flex items-start gap-2 rounded-lg bg-secondary py-2 pr-2 pl-3.5">
      <code className="flex-1 py-1 font-mono text-xs leading-relaxed whitespace-pre-wrap select-text">{text}</code>
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label="Copy"
        onClick={() => {
          void navigator.clipboard.writeText(text)
          setDone(true)
          setTimeout(() => setDone(false), 1400)
        }}
      >
        {done ? <Check /> : <Copy />}
      </Button>
    </div>
  )
}
function Agent() {
  const live = useApp(s => s.live),
    [mode, setMode] = useState<'code' | 'connect'>('code'),
    [preset, setPreset] = useState(CODE_PRESETS[0].id),
    [code, setCode] = useState(CODE_PRESETS[0].code),
    [busy, setBusy] = useState(false),
    [err, setErr] = useState(''),
    [res, setRes] = useState<BrowserExecResult | null>(null),
    [copiedPrompt, setCopiedPrompt] = useState(false),
    [via, setVia] = useState<'claude' | 'mcp' | 'cli'>('claude')

  const pickPreset = (id: string) => {
    const p = CODE_PRESETS.find(q => q.id === id)
    if (!p) return
    setPreset(id)
    setCode(p.code)
    setErr('')
    setRes(null)
  }

  const run = async () => {
    setBusy(true)
    setErr('')
    try {
      const r = await runBrowserCode(code, { autoplay: true })
      setRes(r)
      close()
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title="Code Mode & Agents"
      className={mode === 'code' ? 'w-[min(780px,calc(100vw-32px))]' : 'w-[min(560px,calc(100vw-32px))]'}
      onClose={close}
    >
      <div className="flex max-h-[78dvh] flex-col gap-3.5 overflow-y-auto px-5 pt-1 pb-6">
        <Seg
          label="Mode"
          value={mode}
          set={setMode}
          className="h-8"
          items={[
            ['code', 'Browser Code Mode'],
            ['connect', 'MCP & CLI Agents'],
          ]}
        />

        {mode === 'code' ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {CODE_PRESETS.map(p => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => pickPreset(p.id)}
                    className={cn(
                      'rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                      preset === p.id
                        ? 'border-foreground/40 bg-foreground text-background'
                        : 'border-border bg-secondary/60 text-muted-foreground hover:text-foreground'
                    )}
                    title={p.note}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  void navigator.clipboard.writeText(LLM_PROMPT)
                  setCopiedPrompt(true)
                  toast('Copied Plinth Code Mode prompt for Claude / ChatGPT / Gemini')
                  setTimeout(() => setCopiedPrompt(false), 1600)
                }}
              >
                {copiedPrompt ? <Check className="size-3.5" /> : <Sparkles className="size-3.5" />}
                {copiedPrompt ? 'Prompt copied' : 'Copy AI prompt'}
              </Button>
            </div>

            <textarea
              spellCheck={false}
              aria-label="Plinth Code Mode script"
              value={code}
              onChange={e => setCode(e.target.value)}
              onKeyDown={e => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault()
                  void run()
                }
              }}
              className="h-[300px] w-full resize-y rounded-lg border bg-secondary/70 p-3.5 font-mono text-[12px] leading-relaxed text-foreground outline-none focus:border-foreground/40"
            />

            {err && (
              <pre className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 font-mono text-xs whitespace-pre-wrap text-destructive">
                {err}
              </pre>
            )}

            {res && (
              <div className="rounded-lg border bg-secondary/50 p-3 text-xs text-muted-foreground">
                Built <span className="font-medium text-foreground">{res.name}</span> ({res.seconds.toFixed(1)} s ·{' '}
                {res.shots.length} shots){res.fixes.length ? ` · auto-fixed ${res.fixes.length}` : ''}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <Hint>
                Runs 100% locally in this tab with auto-fixing geometry. Paste scripts from Claude, ChatGPT or Gemini,
                or tweak the code and press <kbd className="font-mono">Ctrl+Enter</kbd>.
              </Hint>
              <Button variant="default" className="h-9 px-4" disabled={busy} onClick={() => void run()}>
                <Play className="size-3.5" />
                {busy ? 'Compiling...' : 'Run in Studio'}
              </Button>
            </div>
          </>
        ) : (
          <>
            <p className="text-pretty text-muted-foreground">
              Connect Claude Code, Codex, Cursor or Gemini over MCP. They use Plinth Code Mode (<code>execute</code>) to
              compose films, inspect contact sheets, auto-fix framing and export locally — everything stays editable
              here.
            </p>
            <Seg
              label="Connect with"
              value={via}
              set={setVia}
              className="h-8"
              items={[
                ['claude', 'Claude Code'],
                ['mcp', 'Any MCP client'],
                ['cli', 'Terminal'],
              ]}
            />
            {via === 'claude' ? (
              <Copyable text="claude mcp add plinth -- npx plinth-studio mcp" />
            ) : via === 'mcp' ? (
              <Copyable
                text={'{ "mcpServers": { "plinth": { "command": "npx", "args": ["plinth-studio", "mcp"] } } }'}
              />
            ) : (
              <Copyable
                text={'plinth exec film.js\nplinth look film.json -o sheet.jpg\nplinth render film.json -o film.mp4'}
              />
            )}
            <div>
              <p className="mb-1.5 font-medium">Watch it work in this window</p>
              <Copyable text="plinth open" />
              <Hint className="pt-1.5">
                {live
                  ? 'This window is connected. Changes show up as the agent makes them.'
                  : 'Opens the editor connected to your agent, so changes show up as they are made.'}
              </Hint>
            </div>
            <div>
              <p className="mb-1.5 font-medium">Film a running site</p>
              <Copyable text="plinth capture http://localhost:3000 -o app.mp4" />
              <Hint className="pt-1.5">Frame-exact recording with a real cursor. Put the result on any screen.</Hint>
            </div>
          </>
        )}
      </div>
    </Modal>
  )
}

/** A project from somebody else can contain programs. They wait for a yes. */
let answer: ((v: boolean) => void) | null = null
function Trust() {
  const [names, setNames] = useState<string[] | null>(null)
  useEffect(() => {
    setMayRun(
      n =>
        new Promise(r => {
          answer = r
          setNames(n)
        })
    )
  }, [])
  const say = (v: boolean) => {
    answer?.(v)
    answer = null
    setNames(null)
  }
  return (
    names && (
      <Modal title="This project contains code" className="w-[min(440px,calc(100vw-32px))]" onClose={() => say(false)}>
        <div className="space-y-4 px-5 pt-1 pb-5">
          <p className="text-pretty text-muted-foreground">
            Its screens are small programs that run on this page. Open it only if you trust where it came from.
          </p>
          <ul className="space-y-1">
            {names.slice(0, 6).map(n => (
              <li key={n} className="flex items-center gap-2">
                <FileCode className="size-4 text-muted-foreground" />
                {n}
              </li>
            ))}
          </ul>
          <div className="flex justify-end gap-1.5">
            <Button onClick={() => say(false)}>Cancel</Button>
            <Button variant="default" onClick={() => say(true)}>
              Open and run
            </Button>
          </div>
        </div>
      </Modal>
    )
  )
}

// ── help ─────────────────────────────────────────────────────────────────

export const SHORTCUTS: [string, string][] = [
  ['Play or pause', 'Space'],
  ['Back or forward one frame', '← →'],
  ['Start, end', 'Home End'],
  ['Animate on or off', 'A'],
  ['Turn tool', 'R'],
  ['Move tool', 'V'],
  ['Undo', 'Ctrl Z'],
  ['Redo', 'Ctrl Shift Z'],
  ['Copy, paste keyframes', 'Ctrl C, Ctrl V'],
  ['Paste a screenshot', 'Ctrl V'],
  ['Duplicate', 'Ctrl D'],
  ['Delete', 'Del'],
  ['Cut to a new shot', 'C'],
  ['Timeline', 'T'],
  ['Search commands', 'Ctrl K'],
  ['Export', 'Ctrl E'],
  ['Save project file', 'Ctrl S'],
  ['Guides', 'G'],
  ['Present', 'F'],
  ['Orbit the camera', 'Drag'],
  ['Slide the camera', 'Shift drag or right drag'],
  ['Move closer', 'Scroll'],
  ['Zoom the view', 'Alt scroll'],
  ['Fine, coarse steps', 'Shift, Ctrl while dragging'],
]
const Keys = () => (
  <Modal title="Shortcuts" className="w-[min(680px,calc(100vw-32px))]" onClose={close}>
    <div className="keys grid grid-cols-2 gap-x-8 overflow-y-auto px-5 pb-6">
      {SHORTCUTS.map(([a, b]) => (
        <div key={a} className="flex h-8 items-center justify-between border-b">
          <span>{a}</span>
          <kbd className="font-sans text-xs text-muted-foreground">
            {navigator.platform.startsWith('Mac') ? b.replaceAll('Ctrl', '⌘').replace('Alt', '⌥') : b}
          </kbd>
        </div>
      ))}
    </div>
  </Modal>
)

function Palette() {
  const all = useMemo(() => {
      const sel = app().sel,
        id = sel.split(':')[1] ?? '',
        dev = sel.startsWith('dev:') ? id : (app().doc.devices[0]?.id ?? ''),
        L: [string, string, () => void][] = [
          ['Export', 'Project', () => useApp.setState({ dialog: 'export' })],
          ['Projects', 'Project', () => useApp.setState({ dialog: 'projects' })],
          ['Save project file', 'Project', () => void saveFile()],
          ['Undo', 'Edit', undo],
          ['Redo', 'Edit', redo],
          ['Play or pause', 'Playback', play],
          ['Present full screen', 'View', present],
          [
            'Light or dark interface',
            'View',
            () => setTheme(document.documentElement.classList.contains('dark') ? 'light' : 'dark'),
          ],
          ['Code Mode & Agents', 'Project', () => useApp.setState({ dialog: 'agent' })],
          ['Cut to a new shot here', 'Edit', addCut],
          ['Show or hide the timeline', 'View', () => useApp.setState(s => ({ dock: !s.dock }))],
          ['Guides', 'View', () => useApp.setState(s => ({ guides: !s.guides }))],
          ['Add headline', 'Text', () => addOverlay('text')],
          [
            'Add 3D text',
            'Text',
            () => addOverlay('text3d', { font: 'Bricolage Grotesque', weight: 800, text: 'Hello' }),
          ],
          ['Add callout', 'Text', () => addOverlay('callout')],
          ['Add a lamp', 'Light', addLight],
          ['Duplicate selection', 'Edit', () => duplicate(sel)],
          ['Delete selection', 'Edit', () => remove(sel)],
          ['Shortcuts', 'Help', () => useApp.setState({ dialog: 'keys' })],
          ...TABS.map(t => [`Open ${t}`, 'Library', () => useApp.setState({ lib: t })] as [string, string, () => void]),
          ...TEMPLATES.map(t => [t.name, 'Template', () => void applyTemplate(t.id)] as [string, string, () => void]),
          ...DEVICES.map(t => [`Add ${t.name}`, 'Device', () => placeDevice(t.id)] as [string, string, () => void]),
          ...SETS.map(t => [t.name, 'Set', () => edit(d => putSet(d, t.id))] as [string, string, () => void]),
          ...PAPERS.map(t => [t.name, 'Wallpaper', () => edit(d => putPaper(d, t.id))] as [string, string, () => void]),
          ...ENVS.map(t => [t.name, 'Environment', () => void enterPlace(ENV + t.id)] as [string, string, () => void]),
          ...RIGS.map(t => [t.name, 'Light', () => edit(d => applyRig(d, t.id))] as [string, string, () => void]),
          ...MOVES.filter(m => m.for !== 'dev' || (dev && (!m.needs || m.needs(app().doc, dev)))).map(
            m =>
              [
                m.name,
                m.for === 'cam' ? 'Camera move' : m.for === 'dev' ? 'Device move' : 'Light move',
                () => edit(d => runMove(d, m, dev, 0, Math.min(m.dur, d.duration), nowDoc())),
              ] as [string, string, () => void]
          ),
        ]
      return L
    }, []),
    groups = [...new Set(all.map(a => a[1]))]
  return (
    <Modal
      bare
      title="Search everything"
      className="top-[18%] w-[min(560px,calc(100vw-32px))] translate-y-0"
      onClose={close}
    >
      <Command className="cmd" loop>
        <CommandInput autoFocus aria-label="Search actions" placeholder="Devices, moves, sets, anything" />
        <CommandList>
          <CommandEmpty>Nothing matches. Try a device, a light or a move.</CommandEmpty>
          {groups.map(g => (
            <CommandGroup key={g} heading={g}>
              {all
                .filter(a => a[1] === g)
                .map(a => (
                  <CommandItem
                    key={a[0]}
                    value={a[0] + ' ' + g}
                    onSelect={() => {
                      close()
                      a[2]()
                    }}
                  >
                    {a[0]}
                  </CommandItem>
                ))}
            </CommandGroup>
          ))}
        </CommandList>
      </Command>
    </Modal>
  )
}
function Fonts() {
  const p = useApp(s => s.fontPick)!,
    [q, setQ] = useState('')
  return (
    <Modal title="Fonts on this computer" className="w-[min(520px,calc(100vw-32px))]" onClose={close}>
      <div className="flex min-h-0 flex-col px-5 pb-5">
        <Input
          autoFocus
          aria-label="Search fonts"
          placeholder="Search"
          className="mb-2 h-8 shrink-0"
          value={q}
          onChange={e => setQ(e.target.value)}
        />
        <div className="-mx-2 max-h-[420px] overflow-y-auto">
          {p.names
            .filter(n => n.toLowerCase().includes(q.toLowerCase()))
            .slice(0, 200)
            .map(n => (
              <button
                key={n}
                className="opt block w-full truncate rounded-md px-2 py-1.5 text-lg outline-none hover:bg-accent focus-visible:bg-accent"
                style={{ fontFamily: `"${n}"` }}
                onClick={() => {
                  p.f(n)
                  close()
                }}
              >
                {n}
              </button>
            ))}
        </div>
      </div>
    </Modal>
  )
}
/** The store speaks, sonner shows. */
function Toasts() {
  const list = useApp(s => s.toasts),
    seen = useRef(new Set<string>()),
    dark = document.documentElement.classList.contains('dark')
  useEffect(() => {
    for (const t of list)
      if (!seen.current.has(t.id)) {
        seen.current.add(t.id)
        show(t.text, { duration: t.bad ? 8000 : 3500, className: t.bad ? 'bad' : '' })
      }
  }, [list])
  return (
    <Toaster
      position="bottom-center"
      theme={dark ? 'dark' : 'light'}
      offset={64}
      toastOptions={{
        classNames: { toast: 'toast surface! gap-2! px-4! py-3! text-[13px]! font-sans!', title: 'font-normal!' },
      }}
    />
  )
}
const WHICH: Record<string, () => ReactNode> = {
  export: Export,
  projects: Projects,
  keys: Keys,
  command: Palette,
  agent: Agent,
}
export function Dialogs() {
  const d = useApp(s => s.dialog),
    f = useApp(s => s.fontPick),
    D = WHICH[d]
  return (
    <>
      {f ? <Fonts /> : D ? <D /> : null}
      <Trust />
      <Toasts />
    </>
  )
}
