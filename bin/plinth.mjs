#!/usr/bin/env node
// Plinth from the command line. Every command takes a film (.json), a project (.plinth) or a template name; without one it works on the editor opened by `plinth open`.
import fs from 'node:fs'
import path from 'node:path'
import { Host, findOpen, pretty } from './lib/host.mjs'
import { executeCode } from './lib/codemode.mjs'
const HELP = `plinth <command> [film.json | project.plinth | template] [options]

  exec <script.js | code>    run Plinth Code Mode script with typed plinth SDK (autoFix, macros, beats)
  guide [topic]              how to write a film (codemode, film, screens, camera, light, review)
  catalog                    devices, sets, lights, looks, eases, fonts, templates
  check <film>               find mistakes without rendering
  look <film> -o sheet.jpg   contact sheet: start, middle and end of every shot
      --shots 1,3  --times 0.5,2  --engine studio|realtime  --width 640
  render <film> -o film.mp4  .mp4 .webm .mov .gif .zip .png .jpg .webp
      --draft (small and quick)  --background (then: plinth jobs)  --shot Name
      --engine auto|studio|realtime  --size 1920x1080  --quality 16  --fps 24
      --from 0 --to 4  --time 2 (pictures)  --codec h264|hevc|av1  --transparent
  quick <recipe> -o out.mp4  one-step film (launch, showcase, macro, lineup, sting)
      --screen <file> (repeatable)  --title "Headline" (repeatable)  --device iphone
      --logo <svg|png>  --color "#171324"  --light  --sound <audio>  --size 1920x1080
  capture <url> -o clip.mp4  film a web page frame by frame
      --size 1512x982  --seconds 6  --steps steps.json  --dark  --no-cursor
  jobs [id]                  background renders: progress, --wait 60, --cancel
  open [film]                show the editor; later commands and assistants drive it live
  set "path=value" ...       change the open editor
  mcp                        run as an MCP server for an assistant

  --screen <file>            put a file on the first device; repeat for more devices
  --text "old=new"           replace a text layer
  --browser <path>           Chrome or Edge to use`
const a = process.argv.slice(2),
  o = { screen: [], text: [], title: [] },
  pos = [],
  flags = new Set(['draft', 'background', 'cancel', 'transparent', 'dark', 'light', 'no-cursor', 'json'])
for (let i = 0; i < a.length; i++) {
  const k = a[i]
  if (k === '-h' || k === '--help') {
    console.log(HELP)
    process.exit(0)
  }
  if (k === '-o') o.out = a[++i]
  else if (k.startsWith('--')) {
    const n = k.slice(2)
    if (flags.has(n)) o[n] = true
    else if (Array.isArray(o[n])) o[n].push(a[++i])
    else o[n] = a[++i]
  } else pos.push(k)
}
const [cmd, src] = pos
if (
  !cmd ||
  ![
    'exec',
    'guide',
    'catalog',
    'templates',
    'check',
    'look',
    'render',
    'quick',
    'capture',
    'open',
    'set',
    'jobs',
    'work',
    'mcp',
  ].includes(cmd)
) {
  console.log(HELP)
  process.exit(cmd ? 1 : 0)
}
if (cmd === 'mcp') await import('./mcp.mjs')
else if (cmd === 'work') {
  // the process behind a background render
  const { workJob } = await import('./lib/jobs.mjs')
  await workJob(src, new Host({ log: m => console.error(m) }))
  process.exit(0)
} else if (cmd === 'jobs') {
  try {
    console.log(pretty(await new Host().tool('jobs', { id: src, cancel: o.cancel, wait: o.wait && +o.wait })))
  } catch (e) {
    console.error(e.message)
    process.exitCode = 1
  }
} else {
  let last = -1
  const tty = process.stdout.isTTY,
    tick = (p, s) => {
      if (tty) process.stdout.write(`\r${Math.round(p * 100)}%  ${s ?? ''}      `)
      else if (p - last >= 0.05 || p >= 1) {
        last = p
        console.log(`${Math.round(p * 100)}%${s ? '  ' + s : ''}`)
      }
    }
  const host = new Host({ browser: o.browser, log: m => console.error(m) })
  let h = host,
    code = 0
  const bye = async c => {
    await h.stop()
    process.exit(c)
  }
  process.on('SIGINT', () => void bye(130))
  process.on('SIGTERM', () => void bye(143))
  const load = async () => {
    if (!src) return
    if (/\.json$/i.test(src)) {
      const r = await h.tool('make_film', { film: path.resolve(src) })
      for (const w of r.check ?? []) console.log('check: ' + w)
      return r
    }
    if (/\.plinth$/i.test(src)) return h.tool('open_project', { file: path.resolve(src) })
    return h.tool('use_template', { id: src })
  }
  try {
    if (cmd === 'open') {
      await host.start(+(o.port ?? 0))
      const url = await host.show()
      await host.ready(120000)
      await load()
      host.onCall = (n, q) =>
        n === 'hello'
          ? 'hi'
          : host
              .tool(n, q)
              .then(r =>
                r?.blob ? { blob64: r.blob.toString('base64'), type: r.type, out: r.out, notes: r.notes } : r
              )
      host.announce()
      console.log(
        `Editor open at ${url.split('?')[0]}\nKeep this running. Other plinth commands and the MCP server now work on that window. Ctrl C to stop.`
      )
      await new Promise(() => {})
    }
    const live = !src || cmd === 'set' ? await findOpen() : null
    if (live) h = live
    else {
      if (cmd === 'set' || (['look', 'render', 'check'].includes(cmd) && !src))
        throw new Error('Name a film, project or template, or run "plinth open" first.')
      await host.start()
      if (cmd !== 'capture' || /\.mp4$/i.test(o.out ?? '')) await host.headless()
    }
    if (cmd === 'exec') {
      if (!src) throw new Error('Use: plinth exec <script.js | "inline async code">')
      const isFile = fs.existsSync(src) && fs.statSync(src).isFile()
      const scriptSrc = isFile ? fs.readFileSync(src, 'utf8') : src
      const base = o.base ? path.resolve(o.base) : isFile ? path.dirname(path.resolve(src)) : process.cwd()
      const out = await executeCode(scriptSrc, h, { base, note: tick })
      if (out.logs?.length) console.log(out.logs.join('\n'))
      if (out.result !== null) console.log(pretty(out.result))
      if (out.image?.out) console.log('Sheet:', out.image.out)
    } else if (cmd === 'guide') console.log(await h.tool('guide', { topic: src }))
    else if (cmd === 'catalog' || cmd === 'templates') {
      const t = await h.tool('catalog', {})
      console.log(cmd === 'catalog' ? t : t.split('# Templates\n')[1])
    } else if (cmd === 'quick') {
      if (!src) throw new Error('Use: plinth quick <launch|showcase|macro|lineup|sting> --screen app.png -o film.mp4')
      const r = await h.tool(
        'quick_film',
        {
          recipe: src,
          screens: o.screen,
          titles: o.title,
          device: o.device,
          finish: o.finish,
          logo: o.logo,
          brandColor: o.color,
          dark: o.light ? false : true,
          size: o.size,
          fps: o.fps && +o.fps,
          sound: o.sound,
          engine: o.engine,
          out: o.out ? path.resolve(o.out) : undefined,
        },
        tick
      )
      console.log(r.out ? `${tty ? '\n' : ''}${r.out}, ${r.megabytes} MB in ${r.seconds} s (${r.engines})` : pretty(r))
    } else if (cmd === 'capture') {
      if (!src || !o.out) throw new Error('Use: plinth capture <url> -o clip.mp4')
      console.log(
        pretty(
          await h.tool(
            'capture_page',
            {
              url: src,
              out: o.out,
              size: o.size,
              scale: o.scale && +o.scale,
              seconds: o.seconds && +o.seconds,
              fps: o.fps && +o.fps,
              wait: o.wait,
              dark: o.dark,
              cursor: o['no-cursor'] ? false : undefined,
              steps: o.steps
                ? JSON.parse(fs.existsSync(o.steps) ? fs.readFileSync(o.steps, 'utf8') : o.steps)
                : undefined,
            },
            tick
          )
        )
      )
    } else if (cmd === 'set') {
      const v = {}
      for (const p of pos.slice(1)) {
        const k = p.indexOf('='),
          x = p.slice(k + 1)
        v[p.slice(0, k)] = x !== '' && !isNaN(+x) ? +x : x
      }
      console.log(await h.tool('set', { values: v }))
    } else {
      const r = await load()
      const d = o.screen.length || o.text.length ? await h.tool('get', {}) : null
      for (const [i, f] of o.screen.entries()) {
        const v = d.devices[i]
        if (!v) throw new Error('This scene has fewer devices than --screen files')
        await h.tool('put_on_screen', { file: path.resolve(f), device: v.path.slice(4) })
      }
      for (const t of o.text) {
        const k = t.indexOf('='),
          l = d.layers.find(q => q.text === t.slice(0, k).replaceAll('\\n', '\n'))
        if (!l) throw new Error(`No text layer says "${t.slice(0, k)}"`)
        await h.tool('set', { values: { [l.path + '/text']: t.slice(k + 1).replaceAll('\\n', '\n') } })
      }
      if (cmd === 'check') {
        const found = await h.tool('review', {})
        console.log(pretty({ ...(r ?? (await h.tool('get', {}))), check: undefined, review: found }))
      }
      if (cmd === 'look') {
        const out = path.resolve(o.out ?? 'sheet.jpg'),
          t0 = Date.now()
        await h.tool('look', {
          out,
          engine: o.engine,
          width: o.width && +o.width,
          quality: o.quality && +o.quality,
          columns: o.columns && +o.columns,
          times: o.times?.split(',').map(Number),
          shots: o.shots?.split(','),
        })
        console.log(`${out}, ${((Date.now() - t0) / 1000).toFixed(1)} s`)
      }
      if (cmd === 'render') {
        const q = await h.tool(
          'render',
          { ...o, out: path.resolve(o.out ?? path.basename(src ?? 'film').replace(/\.\w+$/, '') + '.mp4') },
          tick
        )
        if (q.id) console.log(`Rendering in the background as ${q.id}. Follow it with: plinth jobs ${q.id} --wait 60`)
        else
          console.log(
            `${tty ? '\n' : ''}${q.out}, ${q.megabytes} MB in ${q.seconds} s${q.frames ? `, ${q.rendered} of ${q.frames} frames rendered` : ''}`
          )
      }
    }
  } catch (e) {
    console.error(String(e.message))
    code = 1
  }
  await bye(code)
}
