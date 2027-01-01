// Runs the app for the command line and the MCP server: a local web server, a browser page showing it, and a line to talk to that page.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import crypto from 'node:crypto'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { cancelJob, jobs, newJob, startJob } from './jobs.mjs'
import { filmFiles, loadFilm, readFile, typeOf } from './screens.mjs'
const root = path.resolve(
    process.env.PLINTH_DIST ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '../../dist')
  ),
  note = path.join(os.tmpdir(), `plinth-${os.userInfo().username.replace(/\W/g, '')}.json`)
export const findBrowser = given => {
  const f = [
    given,
    process.env.PLINTH_BROWSER,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/microsoft-edge',
  ].find(p => p && fs.existsSync(p))
  if (!f) throw new Error('No Chrome or Edge found. Pass --browser <path>.')
  return f
}
const body = q =>
  new Promise((ok, no) => {
    const b = []
    q.on('data', d => b.push(d))
    q.on('end', () => ok(Buffer.concat(b)))
    q.on('error', no)
  })
export class Host {
  key = crypto.randomBytes(18).toString('base64url')
  files = new Map()
  calls = new Map()
  page = null
  waiting = []
  n = 0
  constructor(o = {}) {
    this.o = o
  }
  async start(port = 0) {
    if (!fs.existsSync(path.join(root, 'index.html'))) throw new Error('Build the app first: npm run build')
    this.srv = http.createServer((q, r) =>
      this.serve(q, r).catch(e => {
        r.statusCode = 500
        r.end(String(e.message))
      })
    )
    await new Promise((ok, no) => {
      this.srv.once('error', no)
      this.srv.listen(port, '127.0.0.1', ok)
    })
    this.port = this.srv.address().port
    this.base = `http://127.0.0.1:${this.port}`
    return this
  }
  async serve(q, r) {
    if (!/^(127\.0\.0\.1|localhost):\d+$/.test(q.headers.host ?? '')) {
      r.statusCode = 403
      return r.end()
    } // another site pointing its name at this machine
    const url = new URL(q.url, this.base),
      u = decodeURIComponent(url.pathname)
    if (u.startsWith('/__')) {
      if (url.searchParams.get('k') !== this.key && !u.startsWith('/__in/')) {
        r.statusCode = 403
        return r.end()
      }
      if (u.startsWith('/__in/')) {
        const f = this.files.get(u.slice(6))
        if (!f) {
          r.statusCode = 404
          return r.end()
        }
        r.setHeader('content-type', f.type)
        return f.path ? void fs.createReadStream(f.path).pipe(r) : r.end(f.body)
      }
      if (u === '/__live') {
        r.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' })
        r.write(': hello\n\n')
        const who = url.searchParams.get('page') ?? crypto.randomUUID()
        if (this.page?.who !== who) this.page?.r.end()
        const me = (this.page = { r, who })
        // The same page after a dropped connection: its work goes on, and anything that got lost on the way is sent again.
        for (const c of this.calls.values()) if (c.who === who) r.write(c.line)
        const beat = setInterval(() => r.write(': still here\n\n'), 20000)
        q.on('close', () => {
          clearInterval(beat)
          if (this.page === me) this.page = null
          // Browsers drop long connections now and then and come back within seconds. A closed page does not.
          const gone = setTimeout(() => {
            if (this.page?.who === who) return
            for (const c of this.calls.values())
              if (c.who === who) {
                this.calls.delete(c.id)
                c.no(new Error('The page closed before it answered.'))
              }
          }, 15000)
          gone.unref()
        })
        for (const f of this.waiting.splice(0)) f()
        return
      }
      const c = this.calls.get(+url.searchParams.get('id'))
      if (u === '/__progress') {
        c?.tick?.(+url.searchParams.get('p'))
        return r.end()
      }
      if (u === '/__done') {
        if (!c) return r.end()
        if (url.searchParams.get('blob')) {
          const f = c.to
          if (f) {
            const tmp = f + '.part',
              w = fs.createWriteStream(tmp)
            await new Promise((ok, no) => {
              q.pipe(w)
              w.on('finish', ok)
              w.on('error', no)
            })
            fs.renameSync(tmp, f)
            c.ok(f)
          } else c.ok({ blob: await body(q), type: q.headers['content-type'] })
        } else {
          const v = JSON.parse((await body(q)).toString())
          url.searchParams.get('bad') ? c.no(new Error(v)) : c.ok(v)
        }
        this.calls.delete(c.id)
        return r.end()
      }
      if (u === '/__call' && this.onCall) {
        const { name, args } = JSON.parse((await body(q)).toString())
        r.setHeader('content-type', 'application/json')
        try {
          r.end(JSON.stringify({ ok: await this.onCall(name, args) }))
        } catch (e) {
          r.end(JSON.stringify({ error: e.message }))
        }
        return
      }
      r.statusCode = 404
      return r.end()
    }
    const f = path.join(root, u === '/' ? 'index.html' : u)
    if (!f.startsWith(root) || !fs.existsSync(f) || !fs.statSync(f).isFile()) {
      r.statusCode = 404
      return r.end()
    }
    r.setHeader('content-type', typeOf(f))
    fs.createReadStream(f).pipe(r)
  }
  give(f) {
    const id = f.id ?? crypto.randomBytes(8).toString('hex')
    this.files.set(id, f)
    return { name: f.name, type: f.type, id: f.id, url: '/__in/' + id }
  }
  async ready(ms = 60000) {
    if (this.page) return
    await new Promise((ok, no) => {
      const t = setTimeout(
        () =>
          no(new Error('The Plinth page did not start. It needs a recent Chrome or Edge with graphics acceleration.')),
        ms
      )
      this.waiting.push(() => {
        clearTimeout(t)
        ok()
      })
    })
  }
  /** Run a tool inside the page. `to` streams a file answer straight to disk. */
  async ask(name, args = {}, { to, tick } = {}) {
    await this.ready()
    const id = ++this.n
    return new Promise((ok, no) => {
      const line = `data: ${JSON.stringify({ id, name, args })}\n\n`
      this.calls.set(id, { id, ok, no, to, tick, who: this.page.who, line })
      this.page.r.write(line)
    })
  }
  async headless() {
    const { chromium } = await import('playwright-core')
    this.browser = await chromium.launch({
      executablePath: findBrowser(this.o.browser),
      headless: true,
      args: ['--enable-unsafe-webgpu', '--force-high-performance-gpu', '--ignore-gpu-blocklist'],
    })
    const p = await this.browser.newPage({ viewport: { width: 640, height: 480 } })
    p.on('crash', () => this.o.log?.('page: the browser tab crashed, usually out of memory'))
    p.on('pageerror', e => this.o.log?.('page: ' + e.message))
    p.on('console', m => {
      if (m.type() === 'error' && !/404/.test(m.text())) this.o.log?.('page: ' + m.text().slice(0, 400))
    })
    await p.goto(`${this.base}/?live=${this.key}&headless=1`)
    await this.ready()
  }
  /** Show the editor in the person's own browser. */
  async show() {
    const url = `${this.base}/?live=${this.key}`,
      [c, a] =
        process.platform === 'win32'
          ? ['rundll32', ['url.dll,FileProtocolHandler', url]]
          : process.platform === 'darwin'
            ? ['open', [url]]
            : ['xdg-open', [url]]
    spawn(c, a, { detached: true, stdio: 'ignore', windowsHide: true }).unref()
    return url
  }
  announce() {
    fs.writeFileSync(note, JSON.stringify({ port: this.port, key: this.key, pid: process.pid }), { mode: 0o600 })
    this.said = true
  }
  async stop() {
    if (this.said)
      try {
        fs.unlinkSync(note)
      } catch {}
    await this.browser?.close().catch(() => {})
    this.srv?.closeAllConnections?.()
    this.srv?.close()
  }

  // ── tools that touch files ────────────────────────────────────────────
  async tool(name, a = {}, tick) {
    const f = this[name + '_']
    return f ? f.call(this, a, tick) : this.ask(name, a)
  }
  async make_film_({ film, base, files = {} }) {
    const q = await loadFilm(film, base),
      refs = []
    for (const n of filmFiles(q.film)) refs.push(this.give(await readFile(n, q.base, files)))
    return this.ask('make_film', { film: q.film, files: refs })
  }
  async quick_film_(a, tick) {
    const { out, engine, ...opts } = a,
      base = process.cwd(),
      screens = (opts.screens ?? []).map(p => path.resolve(base, p)),
      film = await this.ask('build_recipe', {
        ...opts,
        screens,
        ...(opts.logo ? { logo: path.resolve(base, opts.logo) } : {}),
        ...(opts.sound ? { sound: path.resolve(base, opts.sound) } : {}),
      }),
      made = await this.make_film_({ film, base })
    if (!out) return { ...made, film }
    const rendered = await this.render_({ out, engine: engine ?? 'auto' }, tick)
    return { ...made, ...rendered }
  }
  async put_on_screen_({ file, device }) {
    const p = path.resolve(file)
    return this.ask('put_on_screen', { device, files: [this.give(await readFile(path.basename(p), path.dirname(p)))] })
  }
  async look_({ out, ...a }) {
    const r = await this.ask('look', a)
    if (out) {
      fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true })
      fs.writeFileSync(out, r.blob)
    }
    // what the machine noticed travels with the picture
    return { blob: r.blob, type: r.type, out, notes: a.times?.length === 1 ? [] : await this.ask('notes') }
  }
  async jobs_({ id, cancel, wait }) {
    if (cancel) {
      if (!id) throw new Error('Say which render to cancel.')
      cancelJob(id)
      return jobs({ id, wait: 20 })
    }
    return jobs({ id, wait })
  }
  async save_project_({ out }) {
    fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true })
    return this.ask('pack', {}, { to: path.resolve(out) })
  }
  async open_project_({ file }) {
    const p = path.resolve(file)
    if (!fs.existsSync(p)) throw new Error('Cannot find ' + p)
    return this.ask('open_project', {
      files: [this.give({ name: path.basename(p), path: p, type: 'application/zip' })],
    })
  }
  async open_editor_() {
    if (this.browser) {
      const f = path.join(os.tmpdir(), `plinth-${this.key.slice(0, 6)}.plinth`)
      await this.ask('pack', {}, { to: f })
      await this.browser.close()
      this.browser = null
      this.page = null
      await this.show()
      await this.open_project_({ file: f })
    } else if (!this.page) {
      await this.show()
      await this.ready()
    }
    return 'The editor is open in the browser. Changes you make now show up there.'
  }
  async capture_page_(a, tick) {
    const { capture } = await import('./capture.mjs')
    return capture(this, a, tick)
  }
  /** Drafts, pictures and the formats that need raw frames go in one piece. Films go frame by frame, keeping what is finished. */
  async render_({ background, ...o }, tick) {
    const out = path.resolve(o.out),
      ext = path.extname(out).slice(1).toLowerCase(),
      still = ['png', 'jpg', 'jpeg', 'webp'].includes(ext),
      d = await this.ask('info'),
      engine = o.engine ?? (o.draft ? 'realtime' : still ? 'studio' : 'auto'),
      video = {
        mp4: { h264: 'mp4', hevc: 'hevc', av1: 'av1' }[o.codec ?? 'h264'],
        webm: o.transparent ? 'webm-alpha' : 'webm',
        mov: 'prores',
        gif: 'gif',
        zip: 'png-seq',
      }[ext],
      t0 = Date.now()
    if (!still && !video) throw new Error(`Unknown file type .${ext}. Use .mp4 .webm .mov .gif .zip .png .jpg or .webp`)
    if (!['auto', 'studio', 'realtime'].includes(engine)) throw new Error('The engine is auto, studio or realtime.')
    if (engine === 'studio' && !d.studio)
      throw new Error('Studio needs WebGPU, which this browser does not offer. Use the realtime engine.')
    let from = +(o.from ?? 0),
      to = Math.min(d.duration, +(o.to ?? d.duration))
    if (o.shot !== undefined) {
      const q = d.shots.find(
        (s, i) => String(i + 1) === String(o.shot) || s.name.toLowerCase() === String(o.shot).toLowerCase()
      )
      if (!q)
        throw new Error(`No shot "${o.shot}". There are: ${d.shots.map((s, i) => `${i + 1} ${s.name}`).join(', ')}`)
      from = q.start
      to = q.end
    }
    const k = o.draft ? Math.min(1, 640 / Math.max(d.w, d.h)) : 1,
      [w0, h0] = o.size ? String(o.size).split(/[x×]/).map(Number) : [d.w * k, d.h * k],
      w = Math.round(w0 / 2) * 2,
      h = Math.round(h0 / 2) * 2,
      fps = +(o.fps ?? d.fps)
    if (!(w > 1 && h > 1)) throw new Error('Write the size as 1920x1080.')
    fs.mkdirSync(path.dirname(out), { recursive: true })
    if (background) {
      const j = newJob()
      await this.ask('pack', {}, { to: j.project })
      const id = startJob(j, { ...o, out })
      return {
        id,
        state: 'running',
        out,
        next: `Call jobs with id "${id}" to see how far it is, wait for it or cancel it.`,
      }
    }
    const quality = o.quality === undefined ? undefined : +o.quality,
      bitrate = +(o.bitrate ?? Math.max(4, Math.round((w * h * fps * 0.32) / 1e6)))
    const done = extra => ({
      out,
      megabytes: +(fs.statSync(out).size / 1e6).toFixed(2),
      seconds: +((Date.now() - t0) / 1000).toFixed(1),
      ...extra,
    })
    if (still || o.draft || engine === 'realtime' || !['mp4', 'hevc', 'av1', 'webm'].includes(video)) {
      const e = engine === 'auto' ? 'realtime' : engine
      await this.ask(
        'job',
        {
          kind: still ? 'still' : 'video',
          w: still ? Math.round(w0) : w,
          h: still ? Math.round(h0) : h,
          engine: e,
          spp: quality ?? (still ? (o.draft ? 24 : 192) : o.draft ? 1 : 4),
          transparent: !!o.transparent,
          still: ext === 'jpg' ? 'jpeg' : still ? ext : 'png',
          video: video ?? 'mp4',
          fps,
          from,
          to,
          bitrate,
          blur: true,
          audio: true,
          time: +(o.time ?? d.at),
        },
        { to: out, tick }
      )
      return done({ engines: e })
    }
    const count = Math.max(1, Math.round((to - from) * fps)),
      plan = await this.ask('frame_plan', { w, h, fps, from, count, engine, quality }),
      studioFrames = plan.filter(p => p.engine === 'studio')
    // Fast streaming path: if no frames need Studio, stream straight through WebCodecs with zero PNG disk churn!
    if (!studioFrames.length) {
      await this.ask(
        'job',
        {
          kind: 'video',
          w,
          h,
          engine: 'realtime',
          spp: quality ?? 4,
          transparent: !!o.transparent,
          still: 'png',
          video,
          fps,
          from,
          to,
          bitrate,
          blur: true,
          audio: true,
          time: from,
        },
        { to: out, tick }
      )
      return done({ frames: count, rendered: count, engines: `realtime ${count} frames` })
    }
    // Mixed / Studio path: cache only Studio frames on disk; Realtime frames stream live during encode!
    const dir = path.join(path.dirname(out), '.plinth-frames'),
      at = p => path.join(dir, p.key + '.png'),
      todo = [...new Map(studioFrames.map(p => [p.key, p])).values()].filter(p => !fs.existsSync(at(p))),
      left = { studio: todo.length },
      cost = { studio: 2.5 },
      seen = { studio: 0 }
    fs.mkdirSync(dir, { recursive: true })
    // Render Studio frames in chronological order so temporal reprojection reuses history across consecutive frames
    todo.sort((a, b) => a.t - b.t)
    let n = 0
    for (const p of todo) {
      const f0 = Date.now()
      await this.ask('frame', { t: p.t, w, h, spp: p.spp, fps, engine: 'studio' }, { to: at(p) })
      const s = (Date.now() - f0) / 1000
      cost.studio = seen.studio ? cost.studio * 0.85 + s * 0.15 : s
      seen.studio++
      left.studio--
      n++
      const rest = left.studio * cost.studio
      tick?.(
        (n / Math.max(1, todo.length)) * 0.82,
        `${n} of ${todo.length} studio frames, ${cost.studio.toFixed(1)} s each, about ${rest < 90 ? Math.round(rest) + ' s' : Math.round(rest / 60) + ' min'} left`
      )
    }
    const items = plan.map(p =>
      p.engine === 'studio'
        ? { url: this.give({ name: p.key, id: 'fr-' + p.key, path: at(p), type: 'image/png' }).url }
        : { t: p.t, spp: p.spp }
    )
    await this.ask(
      'encode',
      { items, w, h, fps, from, video, bitrate },
      { to: out, tick: p => tick?.(0.82 + p * 0.18, `encoding ${Math.round(p * 100)}%`) }
    )
    const by = plan.reduce((m, p) => ((m[p.engine] = (m[p.engine] ?? 0) + 1), m), {})
    return done({
      frames: count,
      rendered: n + plan.length - studioFrames.length,
      engines: Object.entries(by)
        .map(([e, c]) => `${e} ${c} frames`)
        .join(', '),
    })
  }
}
/** An editor somebody already has open. */
export async function findOpen() {
  try {
    const { port, key } = JSON.parse(fs.readFileSync(note, 'utf8'))
    const send = async (name, args) => {
      const r = await fetch(`http://127.0.0.1:${port}/__call?k=${encodeURIComponent(key)}`, {
          method: 'POST',
          body: JSON.stringify({ name, args }),
        }),
        v = await r.json()
      if (v.error) throw new Error(v.error)
      return v.ok
    }
    await send('hello', {})
    return { tool: (n, a) => send(n, a), stop: async () => {}, open: true }
  } catch {
    return null
  }
}
export const pretty = r => (typeof r === 'string' ? r : JSON.stringify(r, null, 1))
