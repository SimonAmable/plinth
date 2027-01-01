// Films a web page frame by frame. The page's clock is ours: it only moves when a frame has been taken, so nothing ever stutters.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { installClock } from '../../src/core/clock.js'
import { findBrowser } from './host.mjs'

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
/** Quick to leave, slow to arrive: a hand reaching for a button. */
const reach = u => 1 - (1 - u) ** 3 * (1 + 2.2 * u)
const glide = u => u * u * u * (u * (u * 6 - 15) + 10)
const sizeOf = s => {
  const [w, h] = String(s ?? '1512x982')
    .split(/[x×]/)
    .map(Number)
  if (!(w > 0 && h > 0)) throw new Error('Write the size as 1512x982.')
  return [w, h]
}

/** Runs in the page: draws the pointer above everything, out of reach of the site's own styles. */
function installPointer() {
  const put = () => {
    if (window.__pointer || !document.documentElement) return
    const box = document.createElement('div')
    box.style.cssText =
      'all:initial;position:fixed;left:0;top:0;width:0;height:0;z-index:2147483647;pointer-events:none'
    box.attachShadow({ mode: 'open' }).innerHTML =
      '<svg width="26" height="30" viewBox="0 0 26 30" style="position:absolute;overflow:visible;filter:drop-shadow(0 1.5px 2px rgb(0 0 0/.35));transform-origin:4px 3px"><path d="M4 2.500 4 22.300 8.900 17.700 12.200 25.300 15.600 23.800 12.300 16.400 19 16.200Z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>'
    document.documentElement.append(box)
    const s = box.shadowRoot.firstElementChild
    window.__pointer = (x, y, press, show) => {
      if (!box.isConnected) document.documentElement.append(box)
      s.style.transform = `translate(${x - 4}px,${y - 2.5}px) scale(${1 - press * 0.14})`
      s.style.opacity = show ? 1 : 0
    }
  }
  put()
  document.addEventListener('DOMContentLoaded', put)
}

export async function capture(host, a, tick) {
  const url = /^https?:\/\//i.test(a.url) ? a.url : 'http://' + a.url,
    out = path.resolve(a.out),
    still = /\.(png|jpe?g)$/i.test(out),
    [w, h] = sizeOf(a.size),
    phone = w < 600,
    scale = +(a.scale ?? (phone ? 3 : 2)),
    fps = +(a.fps ?? 60),
    cursor = a.cursor ?? !phone,
    steps = a.steps ?? []
  if (!still && !/\.mp4$/i.test(out)) throw new Error('The capture has to be an .mp4 or a .png file.')
  fs.mkdirSync(path.dirname(out), { recursive: true })
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'plinth-capture-')),
    t0 = Date.now()
  const { chromium } = await import('playwright-core'),
    browser = await chromium.launch({ executablePath: findBrowser(host.o?.browser), headless: true })
  try {
    const c = await browser.newContext({
        viewport: { width: w, height: h },
        deviceScaleFactor: scale,
        isMobile: phone,
        hasTouch: phone,
        colorScheme: a.dark ? 'dark' : 'light',
      }),
      p = await c.newPage(),
      cdp = await c.newCDPSession(p)
    await p.addInitScript(`(${installClock})({})`)
    if (cursor) await p.addInitScript(installPointer)
    let open = 0,
      moved = Date.now()
    const less = () => {
      open = Math.max(0, open - 1)
      moved = Date.now()
    }
    p.on('request', r => {
      if (!['websocket', 'eventsource', 'media'].includes(r.resourceType())) {
        open++
        moved = Date.now()
      }
    })
    p.on('requestfinished', less)
    p.on('requestfailed', less)
    /** Wait for what the page asked for, but never for a connection that stays open. */
    const quiet = async (ms = 6000) => {
      const end = Date.now() + ms
      while (Date.now() < end && open > 0 && Date.now() - moved < 1500) await new Promise(r => setTimeout(r, 25))
    }
    const res = await p.goto(url, { waitUntil: 'load', timeout: 45000 }).catch(e => {
      throw new Error(
        /ERR_CONNECTION_REFUSED/.test(e.message)
          ? `Nothing answers at ${url}. Is the dev server running?`
          : e.message.split('\n')[0]
      )
    })
    if (res && res.status() >= 400) throw new Error(`${url} answered ${res.status()}.`)
    await quiet()
    let t = 0,
      n = 0,
      x = w * 0.62,
      y = h * 0.74,
      press = 0
    const files = []
    const seek = async s => {
      await p.evaluate(async q => {
        await window.__plinth.seek(q, true)
        await window.__plinth.settle()
      }, s)
    }
    // let entrances that need a few frames of page time get going before `wait` is checked
    if (a.wait)
      for (let i = 0; ; i++) {
        if (
          await p
            .locator(a.wait)
            .first()
            .isVisible()
            .catch(() => false)
        )
          break
        if (i > 200) throw new Error(`"${a.wait}" never appeared.`)
        await seek((t += 0.05))
        await quiet(500)
      }
    const start = t,
      snap = async () => {
        if (cursor) await p.evaluate(([x, y, k, s]) => window.__pointer?.(x, y, k, s), [x, y, press, true])
        const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true })
        return Buffer.from(data, 'base64')
      }
    const frame = async () => {
      if (!still) {
        const f = path.join(tmp, `${n}.png`)
        fs.writeFileSync(f, await snap())
        files.push(f)
      }
      n++
      if (n > 60 * fps) throw new Error('The capture is longer than a minute. Split it up.')
      await seek((t = start + n / fps))
      tick?.(Math.min(0.9, (n / fps / (+a.seconds || Math.max(3, steps.length * 1.2))) * 0.9), `${n} frames`)
    }
    const run = async (sec, f) => {
      const N = Math.max(1, Math.round(sec * fps))
      for (let i = 1; i <= N; i++) {
        await f?.(i / N)
        await frame()
      }
    }
    const find = async s => {
      const l = p.locator(s).first(),
        byText = () => p.getByText(s, { exact: false }).first()
      for (const q of [() => l, byText])
        try {
          const e = q()
          await e.waitFor({ state: 'visible', timeout: 1200 })
          return e
        } catch {}
      throw new Error(`Cannot find "${s}" on the page.`)
    }
    const to = async (e, over) => {
      let b = await e.boundingBox()
      if (!b) throw new Error('That element has no size on screen.')
      if (b.y < 0 || b.y + b.height > h) {
        await scroll(b.y + b.height / 2 - h / 2, 0.9)
        b = await e.boundingBox()
      }
      const tx = b.x + Math.min(b.width / 2, b.width > 240 ? 90 : 1e9),
        ty = b.y + b.height / 2,
        x0 = x,
        y0 = y,
        dx = tx - x,
        dy = ty - y,
        far = Math.hypot(dx, dy)
      if (far < 2) return
      await run(over ?? 0.32 + far / 1500, async u => {
        const k = reach(u),
          bow = Math.sin(k * Math.PI) * 0.05
        x = x0 + dx * k - dy * bow
        y = y0 + dy * k + dx * bow
        await p.mouse.move(x, y)
      })
    }
    const scroll = async (by, over, inside) => {
      const from = await p.evaluate(s => {
        const e = s ? document.querySelector(s) : document.scrollingElement
        return e ? e.scrollTop : 0
      }, inside)
      await run(over ?? clamp(Math.abs(by) / 700, 0.6, 2.4), u =>
        p.evaluate(
          ([s, v]) => {
            const e = s ? document.querySelector(s) : document.scrollingElement
            if (e) {
              e.style.scrollBehavior = 'auto'
              e.scrollTop = v
            }
          },
          [inside, from + by * glide(u)]
        )
      )
    }
    for (const [i, s] of steps.entries())
      try {
        if (s.click !== undefined) {
          await to(await find(s.click), s.over)
          await run(0.08, u => {
            press = u
          })
          await p.mouse.down()
          await run(0.05)
          await p.mouse.up()
          await quiet()
          await run(0.12, u => {
            press = 1 - u
          })
          press = 0
        } else if (s.type !== undefined) {
          if (s.into) {
            const e = await find(s.into)
            await to(e)
            await p.mouse.down()
            await run(0.06, u => {
              press = u
            })
            await p.mouse.up()
            press = 0
            await run(0.15)
          }
          const cps = s.speed ?? 15
          let k = 7
          for (const ch of String(s.type)) {
            await p.keyboard.type(ch)
            k = (k * 16807) % 2147483647
            await run((0.55 + (k / 2147483647) * 0.9 + (/[ .,?!]/.test(ch) ? 0.5 : 0)) / cps)
          }
        } else if (s.scroll !== undefined) await scroll(+s.scroll, s.over, s.in)
        else if (s.move !== undefined) await to(await find(s.move), s.over)
        else if (s.wait !== undefined) await run(+s.wait)
        else if (s.press !== undefined) {
          await p.keyboard.press(s.press)
          await quiet()
          await run(0.1)
        } else throw new Error('Unknown step ' + JSON.stringify(s))
      } catch (e) {
        throw new Error(`Step ${i + 1}: ${e.message.split('\n')[0]}`)
      }
    const rest = +(a.seconds ?? (still ? 0 : steps.length ? n / fps + 0.6 : 4)) - n / fps
    if (rest > 0) await run(rest)
    if (still) {
      fs.writeFileSync(out, /\.png$/i.test(out) ? await snap() : await p.screenshot({ type: 'jpeg', quality: 94 }))
      return { out, size: `${w * scale}x${h * scale}` }
    }
    await host.ask(
      'encode',
      {
        urls: files.map(f => host.give({ name: path.basename(f), path: f, type: 'image/png' }).url),
        w: Math.round((w * scale) / 2) * 2,
        h: Math.round((h * scale) / 2) * 2,
        fps,
        from: 0,
        video: 'mp4',
        bitrate: Math.round((w * scale * h * scale * fps * 0.12) / 1e6),
        silent: true,
      },
      { to: out, tick: q => tick?.(0.9 + q * 0.1) }
    )
    return {
      out,
      seconds: +(files.length / fps).toFixed(2),
      size: `${w * scale}x${h * scale}`,
      took: +((Date.now() - t0) / 1000).toFixed(1),
    }
  } finally {
    await browser.close()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
}
