import fs from 'node:fs'
import http from 'node:http'
import { unzipSync } from 'fflate'
// Window recording, installed fonts, the scroll-driven page in a browser, wall-shadow templates, projects
export default async ({ p, c, shot }) => {
  p.on('pageerror', e => console.log('PAGEERROR', e.message))
  const S = (f, a) => p.evaluate(f, a),
    step = async (n, f) => {
      if (process.env.ONLY && !process.env.ONLY.split(',').some(q => n.startsWith(q))) return
      const t = Date.now()
      try {
        console.log((await f()) ? 'ok  ' : 'FAIL', n, Date.now() - t, 'ms')
      } catch (e) {
        console.log('FAIL', n, e.message.split('\n')[0])
      }
    }
  p.setDefaultTimeout(6000)
  await S(() => plinth.useApp.setState({ mode: 'realtime' }))
  await step('record a window', async () => {
    await p.getByRole('button', { name: 'Media', exact: true }).click()
    await S(() => {
      navigator.mediaDevices.getDisplayMedia = async () => {
        const c = document.createElement('canvas')
        c.width = 600
        c.height = 1200
        const g = c.getContext('2d')
        let n = 0
        const t = setInterval(() => {
            g.fillStyle = `hsl(${n * 6},60%,50%)`
            g.fillRect(0, 0, 600, 1200)
            g.fillStyle = '#fff'
            g.font = '200px sans-serif'
            g.fillText(String(n++), 100, 600)
          }, 33),
          s = c.captureStream(30)
        window.__end = () => {
          clearInterval(t)
          s.getVideoTracks()[0].dispatchEvent(new Event('ended'))
        }
        return s
      }
    })
    await p.getByRole('button', { name: 'Record a window' }).click()
    await p.waitForTimeout(2000)
    await S(() => window.__end())
    await p.waitForTimeout(2500)
    await S(() => plinth.seek(1))
    await p.waitForTimeout(700)
    await shot('out/t/z-rec.png')
    return S(() => {
      const c = plinth.app().doc.devices[0].screens.main.clips
      return c.length === 1
    })
  })
  await step('installed font', async () => {
    await S(() => plinth.applyTemplate('firstlight'))
    await p.waitForTimeout(800)
    await S(() => {
      plinth.useApp.setState({ sel: 'ov:' + plinth.app().doc.overlays[0].id, lib: '@' })
      plinth.seek(8)
      window.queryLocalFonts = async () => ['Georgia', 'Impact', 'Verdana'].map(family => ({ family }))
    })
    await p
      .getByLabel('Font', { exact: true })
      .selectOption('+')
      .catch(async () => {
        await p.getByLabel('Font', { exact: true }).click()
        await p.getByText('From this computer…').click()
      })
    await p.waitForTimeout(400)
    await shot('out/t/z-font.png')
    await p.getByText('Georgia', { exact: true }).last().click()
    await p.waitForTimeout(900)
    await shot('out/t/z-font2.png')
    return S(() => plinth.app().doc.overlays[0].font === 'Georgia')
  })
  for (const t of ['store', 'storetilt', 'cutout'])
    await step(t, async () => {
      await S(id => plinth.applyTemplate(id), t)
      await p.waitForTimeout(2200)
      await shot(`out/t/z-${t}.png`)
      return true
    })
  await step('projects', async () => {
    await S(() => plinth.useApp.setState({ dialog: 'projects' }))
    await p.waitForTimeout(900)
    await shot('out/t/z-projects.png')
    await p.keyboard.press('Escape')
    return true
  })
  await step('scroll page', async () => {
    const z = unzipSync(fs.readFileSync('out/t/scroll.zip')),
      m = { html: 'text/html', js: 'text/javascript' },
      s = http.createServer((q, r) => {
        const n = decodeURIComponent(q.url.slice(1)) || Object.keys(z).find(k => k.endsWith('.html'))
        if (!z[n]) {
          r.statusCode = 404
          return r.end()
        }
        r.setHeader('content-type', m[n.split('.').pop()] ?? 'application/octet-stream')
        r.end(Buffer.from(z[n]))
      })
    await new Promise(r => s.listen(5301, r))
    const q = await c.newPage()
    q.on('pageerror', e => console.log('PAGEERROR scroll', e.message))
    await q.goto('http://127.0.0.1:5301/')
    await q.waitForTimeout(800)
    await q.screenshot({ path: 'out/t/z-sc0.png' })
    await q.evaluate(() => scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * 0.5))
    await q.waitForTimeout(900)
    await q.screenshot({ path: 'out/t/z-sc1.png' })
    await q.close()
    s.close()
    console.log('    ', Object.keys(z).slice(0, 4).join(' '), Object.keys(z).length)
    return true
  })
}
