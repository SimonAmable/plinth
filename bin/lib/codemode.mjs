// Cloudflare-Code-Mode-inspired sandboxed JavaScript executor for Plinth MCP & CLI.
// Lets an AI agent compose films, loop, compute framing, auto-fix review warnings,
// capture recursive stills, and inspect contact sheets inside ONE tool call.
import vm from 'node:vm'
import path from 'node:path'
import { film, beats, autoFixFilm, LOOK_SYSTEMS, FilmBuilder } from '../../src/agent/sdk.mjs'

const looksSummary = Object.fromEntries(Object.entries(LOOK_SYSTEMS).map(([k, v]) => [k, { note: v.note }]))

export async function executeCode(code, host, { base = process.cwd(), timeoutMs = 120000, note } = {}) {
  if (!code || typeof code !== 'string') throw new Error('execute requires a `code` string')
  const logs = []
  let lastImage = null
  const fmt = (...xs) =>
    xs
      .map(v => {
        if (typeof v === 'string') return v
        try {
          return JSON.stringify(v)
        } catch {
          return String(v)
        }
      })
      .join(' ')

  const safeConsole = {
    log: (...xs) => logs.push(fmt(...xs)),
    info: (...xs) => logs.push(fmt(...xs)),
    warn: (...xs) => logs.push('WARN: ' + fmt(...xs)),
    error: (...xs) => logs.push('ERR: ' + fmt(...xs)),
  }

  const resolveOut = p => (p ? (path.isAbsolute(p) ? p : path.resolve(base, p)) : undefined)

  const plinth = {
    looks: looksSummary,
    film: (name, opts) => film(name, opts),
    beats: (bpm, perBar) => beats(bpm, perBar),
    async guide(topic) {
      return host.tool('guide', topic ? { topic } : {})
    },
    async catalog() {
      return host.tool('catalog', {})
    },
    async load(filmOrBuilder, opts = {}) {
      const autoFix = opts.autoFix ?? true
      const maxFix = opts.maxFixPasses ?? 2
      let obj = filmOrBuilder instanceof FilmBuilder ? filmOrBuilder.build() : filmOrBuilder
      const reqBase = opts.base ? resolveOut(opts.base) : base
      const files = opts.files
      let res = await host.tool('make_film', { film: obj, base: reqBase, ...(files ? { files } : {}) }, note)
      const allFixes = []
      if (autoFix && typeof obj === 'object' && obj?.shots) {
        for (let pass = 0; pass < maxFix; pass++) {
          const checks = res?.check ?? []
          if (!checks.length) break
          const { film: next, fixes } = autoFixFilm(obj, checks)
          if (!fixes.length) break
          allFixes.push(...fixes)
          obj = next
          res = await host.tool('make_film', { film: obj, base: reqBase, ...(files ? { files } : {}) }, note)
        }
      }
      return { ...res, fixes: allFixes }
    },
    async look(opts = {}) {
      const r = await host.tool('look', { ...opts, ...(opts.out ? { out: resolveOut(opts.out) } : {}) }, note)
      const data = r?.blob ? r.blob.toString('base64') : r?.blob64
      if (data) lastImage = { data, mimeType: r.type ?? 'image/jpeg', out: r.out, notes: r.notes ?? [] }
      return { out: r?.out, notes: r?.notes ?? [] }
    },
    async still(out, opts = {}) {
      if (!out) throw new Error('still(out, opts) requires an output path')
      const outPath = resolveOut(out)
      const t = opts.time ?? 0
      await host.tool(
        'look',
        {
          times: [t],
          engine: opts.engine ?? 'realtime',
          width: opts.width ?? 1600,
          ...(opts.quality ? { quality: opts.quality } : {}),
          out: outPath,
        },
        note
      )
      return { out: outPath }
    },
    async review() {
      return host.tool('review', {}, note)
    },
    async get(p, time) {
      return host.tool('get', { ...(p ? { path: p } : {}), ...(time !== undefined ? { time } : {}) })
    },
    async set(args) {
      return host.tool('set', args)
    },
    async useTemplate(id) {
      return host.tool('use_template', { id })
    },
    async putOnScreen(file, device) {
      return host.tool('put_on_screen', { file: resolveOut(file), ...(device ? { device } : {}) })
    },
    async capturePage(opts) {
      return host.tool('capture_page', { ...opts, out: resolveOut(opts.out) }, note)
    },
    async render(opts) {
      return host.tool('render', { ...opts, out: resolveOut(opts.out) }, note)
    },
    async jobs(opts = {}) {
      return host.tool('jobs', opts)
    },
    async saveProject(out) {
      return host.tool('save_project', { out: resolveOut(out) })
    },
    async openEditor() {
      return host.tool('open_editor', {})
    },
  }

  // Isolated V8 context: no Node globals (process, require, fs, fetch) — only pure JS + typed plinth RPC
  const sandbox = vm.createContext(
    {
      plinth,
      console: safeConsole,
      Math,
      JSON,
      Date,
      Number,
      String,
      Boolean,
      Array,
      Object,
      Map,
      Set,
      Promise,
    },
    { codeGeneration: { strings: false, wasm: false } }
  )

  const wrapped = `(async () => {\n${code}\n})()`
  const script = new vm.Script(wrapped, { filename: 'plinth-codemode.js' })
  const runPromise = script.runInContext(sandbox, { timeout: Math.min(timeoutMs, 30000) })

  let timer
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Code Mode execution timed out after ${timeoutMs} ms`)), timeoutMs)
  })
  let result
  try {
    result = await Promise.race([runPromise, timeoutPromise])
  } finally {
    clearTimeout(timer)
  }

  return {
    result: result === undefined ? null : result,
    logs,
    image: lastImage,
  }
}
