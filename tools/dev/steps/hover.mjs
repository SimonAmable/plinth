import fs from 'node:fs'
// Templates play on hover with the artwork of the open project; the stage stays as it is. MEDIA=file to use another picture or clip
export default async ({ p, shot }) => {
  p.on('pageerror', e => console.log('PAGEERROR', e.message))
  const file = process.env.MEDIA ?? 'out/h/mine.png',
    ids = (process.env.IDS ?? 'hero,trio,city,store').split(',')
  await p.evaluate(
    async ([b, n]) => {
      plinth.applyTemplate('palm')
      await new Promise(r => setTimeout(r, 800))
      const type = n.endsWith('mp4') ? 'video/mp4' : 'image/png'
      await plinth.takeFiles([new File([Uint8Array.from(atob(b), c => c.charCodeAt(0))], n, { type })])
      plinth.useApp.setState({ lib: 'Templates' })
    },
    [fs.readFileSync(file).toString('base64'), file.split('/').pop()]
  )
  await p.waitForFunction('plinth.app().stage.engine === "studio" && plinth.app().stage.spp >= 32', null, {
    timeout: 20000,
  })
  const names = await p.evaluate(() => Object.fromEntries(plinth.TEMPLATES.map(t => [t.id, t.name])))
  let bad = 0
  for (const id of ids) {
    const tile = p.getByRole('button', { name: names[id], exact: true }).first()
    await tile.scrollIntoViewIfNeeded()
    await p.mouse.move(900, 400)
    await p.waitForTimeout(150)
    await p.evaluate(() => {
      window.__worst = 0
      let l = performance.now()
      const f = n => (
        (window.__worst = Math.max(window.__worst, n - l)),
        (l = n),
        (window.__raf = requestAnimationFrame(f))
      )
      window.__raf = requestAnimationFrame(f)
    })
    const t0 = Date.now()
    await tile.hover()
    const up = await p
      .waitForFunction(() => document.querySelector('canvas.rehearsal:not(.opacity-0)'), null, { timeout: 15000 })
      .catch(() => null)
    const first = Date.now() - t0,
      froze = await p.evaluate(() => (cancelAnimationFrame(window.__raf), Math.round(window.__worst))),
      r = await p.evaluate(async () => {
        const c = document.querySelector('canvas.rehearsal'),
          gaps = []
        if (!c) return null
        let last = performance.now()
        const t1 = last,
          seen = new Set()
        while (performance.now() - t1 < 1500) {
          await new Promise(q => requestAnimationFrame(q))
          const n = performance.now()
          gaps.push(n - last)
          last = n
          seen.add(
            c
              .getContext('2d')
              .getImageData(c.width / 2, c.height / 2, 24, 24)
              .data.join()
          )
        }
        return {
          fps: Math.round(1000 / (gaps.reduce((a, b) => a + b) / gaps.length)),
          worst: Math.round(Math.max(...gaps)),
          pictures: seen.size,
          stage: plinth.app().stage.engine,
        }
      })
    if (!up || r?.stage !== 'studio') bad++
    console.log(up ? 'ok  ' : 'FAIL', id, first, 'ms, froze', froze, 'ms', JSON.stringify(r))
    const b = await tile.boundingBox()
    await p.screenshot({ path: `out/h/${id}.png`, clip: { x: b.x, y: b.y, width: b.width, height: b.height } })
  }
  await shot('out/h/page.png')
  await p.mouse.move(900, 400)
  await p.waitForTimeout(300)
  const left = await p.locator('canvas.rehearsal').count()
  console.log(!left && !bad ? 'all good' : 'FAILED')
}
