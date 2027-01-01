import { TOOLS } from './schema.js'
import guide from './guide.md?raw'
import codemodeDts from './codemode.d.ts?raw'
import { compileFilm, DEVICE_NAMES, FilmError, findMedia, LOOKS, type Film } from './film'
import { buildRecipe, RECIPES, type RecipeOpts } from './recipes'
import { LOOK_SYSTEMS } from './sdk.mjs'
import {
  effectRef,
  effectsText,
  pathOf,
  readEffect,
  readFollow,
  type FollowSpec,
  type FxSpec,
  type Key3,
} from './effects'
import { FX, fxPath, paramAt } from '../core/fx'
import { listen } from '../core/follow'
import { MOVES } from '../core/moves'
import { contactSheet, shotTimes } from './look'
import { encodeFrames, engineAt, frameBlob, frameKey } from './frames'
import { review } from './review'
import { Media, library, addFile } from '../core/media'
import { app, applyTemplate, edit, openDoc, putOnScreen, toast, useApp } from '../core/store'
import { evalDoc, getProp, resolvePath, type Doc } from '../core/doc'
import { runJob } from '../core/exporter'
import { openFile, packFile } from '../core/project'
import { DEVICES } from '../engine/devices/library'
import { RIGS } from '../engine/rigs'
import { SETS } from '../engine/sets'
import { ENVS } from '../engine/environments'
import { PAPERS, STYLES } from '../core/papers'
import { FONTS } from '../fonts'
import { EASES } from '../core/ease'
import { INTROS } from '../core/overlays'
import { TEXT_MATERIALS } from '../core/textmat'
import { TEMPLATES } from '../core/templates'
import { stage } from '../core/stage'
export interface FileRef {
  name: string
  url?: string
  text?: string
  type?: string
  id?: string
}
type Args = Record<string, any>
const list = <T>(a: T[], f: (q: T) => string) => a.map(f).join('\n')
async function bring(f: FileRef) {
  if (f.id && library.has(f.id)) return f.id
  const b = f.text !== undefined ? new Blob([f.text], { type: f.type }) : await (await fetch(f.url!)).blob(),
    m = await addFile(new File([b], f.name.split(/[\\/]/).pop()!, { type: f.type ?? b.type }), undefined, f.id)
  useApp.setState(s => ({ media: s.media + 1 }))
  return m.meta.id
}
const outline = (d: Doc) => ({
  name: d.name,
  size: `${d.w}x${d.h}`,
  fps: d.fps,
  duration: d.duration,
  set: d.set.kind,
  shots: d.shots?.map(s => `${s.name}: ${s.start.toFixed(2)} to ${s.end.toFixed(2)}`),
  devices: d.devices.map(v => ({
    path: 'dev:' + v.id,
    name: v.name,
    model: v.def,
    at: [v.x, v.y, v.z],
    turn: v.ry,
    screens: Object.fromEntries(
      Object.entries(v.screens).map(([k, s]) => [
        k,
        s.clips.map(c => `${library.get(c.media)?.meta.name ?? 'missing'} from ${c.start}s`),
      ])
    ),
  })),
  layers: d.overlays.map(o => ({ path: 'ov:' + o.id, kind: o.kind, text: o.text, from: o.start, to: o.end })),
  lights: d.rig.lights
    .filter(l => l.on)
    .map(l => ({ path: 'light:' + l.id, name: l.name, az: l.az, el: l.el, power: l.power })),
  camera: d.cam,
  look: d.grade,
  effects: effectsOn(d),
  follow: d.follow,
  animated: Object.fromEntries(Object.entries(d.tracks).map(([k, v]) => [k, v.length])),
  sound: d.audio.map(a => library.get(a.media)?.meta.name),
})
/** Things that compile but will not look right. */
function doubts(f: Film, d: Doc) {
  const w: string[] = []
  f.shots.forEach((s, i) => {
    if (s.seconds < 0.5) w.push(`shots[${i}] lasts ${s.seconds} s, too short to read.`)
    for (const t of s.titles ?? []) {
      const words = t.text.split(/\s+/).length,
        on = (t.to ?? s.seconds) - (t.from ?? 0)
      if (on < 0.6 + words * 0.22)
        w.push(
          `shots[${i}]: "${t.text.slice(0, 30)}" is up for ${on.toFixed(1)} s; ${words} words want about ${(0.8 + words * 0.25).toFixed(1)} s.`
        )
      if ((t.size ?? 0.09) < 0.028)
        w.push(`shots[${i}]: "${t.text.slice(0, 30)}" is under 3% of the frame height and will not read on a phone.`)
    }
  })
  for (const v of d.devices)
    if (!Object.values(v.screens).some(s => s.clips.length)) w.push(`cast.${v.id} has nothing on its screen.`)
  if (
    new Set(f.shots.map(s => JSON.stringify(Array.isArray(s.camera) ? s.camera[0] : s.camera))).size === 1 &&
    f.shots.length > 2
  )
    w.push('Every shot starts from the same camera position.')
  return w
}
/** What is switched on, in the words that change it. */
const effectsOn = (d: Doc) => {
  const o: Record<string, Record<string, number | string>> = {}
  const add = (name: string, f: (typeof FX)[number], screen: string) => {
    const at = (k: string) =>
        fxPath(
          f,
          f.params.find(p => p.key === k)!,
          screen
        ),
      live = f.params.some(
        p => d.tracks[fxPath(f, p, screen)]?.length || d.follow?.some(q => q.path === fxPath(f, p, screen))
      )
    if (
      !live &&
      !(f.main === 'amount'
        ? Number(getProp(d, at('amount'))) > 0
        : f.params.some(p => getProp(d, at(p.key)) !== p.def))
    )
      return
    o[name] = Object.fromEntries(
      f.params.map(p => {
        const q = fxPath(f, p, screen)
        return [p.key, d.tracks[q]?.length ? `${d.tracks[q].length} keys` : getProp(d, q)]
      })
    )
  }
  for (const f of FX)
    if (f.on === 'picture') add(f.id, f, '')
    else
      for (const v of d.devices)
        for (const s of Object.keys(v.screens).slice(0, 1)) add(`${v.id}.${f.id}`, f, `dev:${v.id}/screens/${s}`)
  return o
}
const RUN: Record<string, (a: Args) => Promise<unknown>> = {
  async guide({ topic }) {
    if (topic === 'codemode') return '# Plinth Code Mode SDK (`execute` tool)\n\n```ts\n' + codemodeDts.trim() + '\n```'
    const parts = guide.split(/^## /m),
      head = parts.shift()!
    if (!topic)
      return (
        guide +
        '\n\n## Code Mode (`execute`)\nCall `guide({ topic: "codemode" })` for the typed `plinth` SDK reference.'
      )
    const p = parts.find(q => q.toLowerCase().startsWith(topic))
    return p ? '## ' + p : head
  },
  async catalog() {
    const al = (id: string) =>
      Object.entries(DEVICE_NAMES)
        .filter(e => e[1] === id)
        .map(e => e[0])
    return [
      '# Devices',
      list(
        DEVICES,
        d =>
          `${d.id}${al(d.id).length ? ` (also ${al(d.id).join(', ')})` : ''}: ${d.name}. Finishes: ${d.colors.map(c => c.name).join(', ')}`
      ),
      '\n# Sets',
      list(SETS, s => `${s.id}: ${s.name}`),
      '\n# Lights',
      list(RIGS, r => `${r.id}: ${r.name}. ${r.note}`),
      '\n# Environments (`stage.environment`): what metal and glass reflect, shown behind the cast with `show`',
      list(ENVS, e => `${e.id}: ${e.name}. ${e.note}`),
      `\n# Wallpapers (\`stage.wallpaper\`). Patterns: ${STYLES.join(', ')}`,
      list(PAPERS, p => `${p.id}: ${p.name}. ${p.note}`),
      '\n# Looks',
      list(Object.entries(LOOKS), ([k, v]) => `${k}: ${v.note}`),
      '\n# Effects (`effects` in a film, `effects` in `set`). Every number can be keyframed',
      effectsText(),
      '\n# Eases',
      list(Object.entries(EASES), ([k, v]) => `${k}: ${v.name}`),
      '\n# Title animations',
      list(INTROS as unknown as string[][], q => `${q[0]}: ${q[1]}`),
      '\n# Text materials (`titles[i].material`)',
      list(TEXT_MATERIALS, m => `${m.id} (${m.group}): ${m.name} — ${m.note}`),
      '\n# Fonts',
      FONTS.join(', ') + '. Any installed font works too.',
      '\n# Templates',
      list(TEMPLATES, t => `${t.id}: ${t.name}, ${t.note}`),
      '\n# Quick-film recipes (one-call via quick_film)',
      list(RECIPES, r => `${r.id}: ${r.name}, ${r.note}`),
      '\n# Curated Look Systems (Code Mode `plinth.film().look(id)`)',
      list(Object.entries(LOOK_SYSTEMS), ([k, v]) => `${k}: ${(v as { note: string }).note}`),
      '\n# Built-in motion blocks (`shots[i].moves`: { id, target?, from?, to? })',
      list(MOVES, m => `${m.id} (${m.for}, ${m.dur}s): ${m.name} — ${m.note}`),
    ].join('\n')
  },
  async make_film({ film, files = [] as FileRef[] }) {
    const ids = new Map<string, string>()
    for (const f of Array.isArray(files)
      ? files
      : Object.entries(files).map(([name, text]) => ({ name, text: String(text) })))
      try {
        ids.set(f.name, await bring(f))
      } catch (e) {
        throw new Error(`${f.name}: ${(e as Error).message}`)
      }
    let d: Doc
    try {
      d = compileFilm(film as Film, s => ids.get(s) ?? findMedia(s))
    } catch (e) {
      if (e instanceof FilmError) throw new Error('The film has mistakes:\n' + e.problems.map(p => '- ' + p).join('\n'))
      throw e
    }
    const unsure = await listen(d)
    const was = app().doc
    if (was.shots && was.name === d.name) d.id = was.id
    await openDoc(d, true)
    toast(`Opened ${d.name}`)
    return {
      name: d.name,
      size: `${d.w}x${d.h}`,
      seconds: d.duration,
      shots: d.shots!.map((s, i) => `${i + 1}. ${s.name}, ${s.start.toFixed(2)} to ${s.end.toFixed(2)}`),
      check: [...(unsure ? [unsure] : []), ...doubts(film, d), ...(await review(d))],
    }
  },
  async look(a) {
    const d = app().doc,
      times = a.times?.length ? a.times : shotTimes(d, a.shots)
    return contactSheet(d, times, {
      engine: a.engine ?? 'realtime',
      width: a.width ?? (times.length === 1 ? 1280 : 640),
      spp: a.quality,
      columns: a.columns,
    })
  },
  async review() {
    const list = await review(app().doc, true)
    return list.length ? list : 'Nothing stands out. Look at the frames yourself before calling it good.'
  },
  async notes() {
    return review(app().doc)
  },
  async get({ path: name, time }) {
    const d = app().doc
    if (!name) return outline(d)
    const path = pathOf(d, name)
    const t = time ?? app().time,
      v = getProp(evalDoc(d, t), path)
    if (v === undefined)
      throw new Error(`Nothing is stored at "${path}". Call get without a path to see what there is.`)
    return { path, time: t, value: v, keys: d.tracks[path]?.map(k => [k.t, k.v, k.e]) }
  },
  async set({ values: V = {}, keys: K = {}, effects = {}, follow, note }) {
    const d = app().doc,
      wrong: string[] = [],
      err = (at: string, s: string) => {
        wrong.push(`${at}: ${s}`)
      },
      values: Args = {},
      keys: Args = {}
    for (const p in V) values[pathOf(d, p)] = V[p]
    for (const p in K) keys[pathOf(d, p)] = K[p]
    for (const n in effects) {
      const r = effectRef(d, n)
      if (typeof r === 'string') {
        err(n, r)
        continue
      }
      for (const [p, v] of readEffect(r.fx, effects[n] as FxSpec, n, err)) {
        const at = fxPath(r.fx, p, r.screen)
        if (!Array.isArray(v)) values[at] = v
        else if (Array.isArray(v[0])) keys[at] = (v as Key3[]).map(([t, x, e]) => [t, x, e ?? 'smooth'])
        else err(`${n}.${p.key}`, 'Outside a film, write keys as [[seconds, value, ease], …].')
      }
    }
    // effects were checked above, in their own words
    for (const [p, v] of [
      ...Object.entries(V).map(([p, v]) => [pathOf(d, p), v]),
      ...Object.entries(K).flatMap(([p, k]) => (k as any[]).map((q: any) => [pathOf(d, p), q[1]])),
    ]) {
      const q = paramAt(p as string)
      if (q?.min !== undefined && typeof v === 'number' && (v < q.min || v > q.max!))
        err(p as string, `${v} is outside ${q.min} to ${q.max} (${q.note}).`)
    }
    const fl = follow && (follow as FollowSpec[]).map((f, i) => readFollow(d, f, `follow[${i}]`, err)).filter(f => !!f)
    if (wrong.length) throw new Error('Nothing was changed:\n' + [...new Set(wrong)].map(w => '- ' + w).join('\n'))
    const bad = [...Object.keys(values), ...Object.keys(keys)].filter(p => !resolvePath(d, p))
    if (bad.length) throw new Error(`No such property: ${bad.join(', ')}`)
    let heard: Doc['heard'], unsure: string | undefined
    if (fl) {
      const q = { ...d, follow: fl }
      unsure = await listen(q)
      heard = q.heard
    }
    edit(q => {
      if (fl) {
        q.follow = fl
        if (heard) q.heard = heard
      }
      for (const p in values) {
        delete q.tracks[p]
        const r = resolvePath(q, p)!
        r[0][r[1]] = values[p]
      }
      for (const p in keys)
        q.tracks[p] = keys[p]
          .map(([t, v, e]: any[]) => ({ t, v, ...(e ? { e } : {}) }))
          .sort((x: any, y: any) => x.t - y.t)
    })
    if (note) toast(note)
    return (
      'Changed ' +
      [...Object.keys(values), ...Object.keys(keys), ...(fl ? ['follow'] : [])].join(', ') +
      (unsure ? '. ' + unsure : '')
    )
  },
  async use_template({ id }) {
    if (!TEMPLATES.some(t => t.id === id))
      throw new Error(`Unknown template. Use one of: ${TEMPLATES.map(t => t.id).join(', ')}`)
    await applyTemplate(id)
    return outline(app().doc)
  },
  // the rest is called by the command line, which owns the files
  async put_on_screen({ files, device }) {
    const d = app().doc,
      v = device ? d.devices.find(q => q.id === device || q.name === device) : d.devices[0]
    if (!v) throw new Error('No such device')
    putOnScreen(v.id, Object.keys(v.screens)[0] ?? 'main', await bring(files[0]))
    return `Now on ${v.name || v.def}`
  },
  async open_project({ files }) {
    const b = await (await fetch(files[0].url)).blob()
    if (!(await openFile(new File([b], files[0].name), true))) throw new Error('That is not a Plinth project.')
    return outline(app().doc)
  },
  async pack() {
    return packFile()
  },
  async info() {
    const d = app().doc
    await stage!.studioUp
    return {
      name: d.name,
      w: d.w,
      h: d.h,
      fps: d.fps,
      duration: d.duration,
      studio: !!stage!.pt,
      shots: (d.shots ?? []).map(s => ({ name: s.name, start: s.start, end: s.end })),
      at: TEMPLATES.find(t => t.name === d.name)?.at ?? 0,
    }
  },
  async job(j) {
    return runJob(j as any)
  },
  async build_recipe(a) {
    return buildRecipe(a as RecipeOpts)
  },
  /** Which renderer each frame gets, and the name its picture is kept under. */
  async frame_plan({ w, h, fps, from, count, engine, quality }) {
    const d = app().doc,
      can = !!stage!.pt
    return Array.from({ length: count }, (_, i) => {
      const t = from + i / fps,
        e = engine === 'auto' ? (can ? engineAt(d, t) : 'realtime') : engine,
        spp = e === 'realtime' ? 4 : (quality ?? 16)
      return { t, engine: e, spp, key: frameKey(d, t, { w, h, spp, fps, engine: e }) }
    })
  },
  async frame(j) {
    return frameBlob(j as any)
  },
  async encode(j) {
    return encodeFrames(j as any)
  },
}
/** Run a tool. Blobs come back as they are; the caller decides how to carry them. */
export async function call(name: string, args: Args = {}): Promise<unknown> {
  const f = RUN[name]
  if (!f) throw new Error(`Unknown tool "${name}". Tools: ${TOOLS.map(t => t.name).join(', ')}`)
  return f(args)
}
export const agent = { tools: TOOLS, call }
/** Browsers with built-in agents (WebMCP) see the same tools. */
export function offerTools() {
  const m = (navigator as any).modelContext
  if (!m?.registerTool) return
  for (const t of TOOLS)
    if (!(t as any).where)
      try {
        m.registerTool({
          name: 'plinth_' + t.name,
          title: t.title,
          description: t.description,
          inputSchema: t.input,
          annotations: { readOnlyHint: !!(t as any).read },
          execute: async (a: Args) => {
            try {
              const r = await call(t.name, a)
              return {
                content: [
                  r instanceof Blob
                    ? { type: 'image', mimeType: r.type, data: await b64(r) }
                    : { type: 'text', text: typeof r === 'string' ? r : JSON.stringify(r, null, 1) },
                ],
              }
            } catch (e) {
              return { content: [{ type: 'text', text: (e as Error).message }], isError: true }
            }
          },
        })
      } catch (e) {
        console.warn(e)
      }
}
export const b64 = (b: Blob) =>
  new Promise<string>(r => {
    const f = new FileReader()
    f.onload = () => r((f.result as string).split(',')[1])
    f.readAsDataURL(b)
  })
/** The command line and MCP server reach an open editor through here: calls arrive as events, answers go back as posts. */
/** An answer can be an hour of rendering, so a dropped connection gets a few more tries. */
async function answer(url: string, o: RequestInit) {
  for (let i = 0; ; i++)
    try {
      return await fetch(url, o)
    } catch (e) {
      if (i > 4) throw e
      await new Promise(r => setTimeout(r, 1000 * (i + 1)))
    }
}
export function goLive() {
  const key = new URLSearchParams(location.search).get('live')
  if (!key) return false
  const u = (p: string, q = '') => `/__${p}?k=${encodeURIComponent(key)}${q}`,
    es = new EventSource(u('live', '&page=' + crypto.randomUUID())),
    seen = new Set<number>()
  let line = Promise.resolve()
  es.onmessage = e => {
    const { id, name, args } = JSON.parse(e.data)
    if (seen.has(id)) return // sent again after a dropped connection
    seen.add(id)
    line = line.then(async () => {
      try {
        let last = 0
        const r = await call(name, {
          ...args,
          ...(['job', 'encode', 'frame'].includes(name)
            ? {
                onProgress: (p: number) => {
                  const n = performance.now()
                  if (n - last > 400) {
                    last = n
                    fetch(u('progress', `&id=${id}&p=${p.toFixed(4)}`), { method: 'POST' }).catch(() => {})
                  }
                },
              }
            : {}),
        })
        await (r instanceof Blob
          ? answer(u('done', `&id=${id}&blob=1`), { method: 'POST', headers: { 'content-type': r.type }, body: r })
          : answer(u('done', `&id=${id}`), { method: 'POST', body: JSON.stringify(r ?? null) }))
      } catch (x) {
        console.warn(x)
        await answer(u('done', `&id=${id}&bad=1`), {
          method: 'POST',
          body: JSON.stringify(String((x as Error)?.message ?? x)),
        })
      }
    })
  }
  useApp.setState({ live: true })
  es.onerror = () => {
    if (es.readyState === 2) useApp.setState({ live: false })
  }
  return true
}
