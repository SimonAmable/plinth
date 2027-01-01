export default async ({ p, settle, shot }) => {
  const st = f => p.evaluate(f),
    log = (n, v) => console.log(n, JSON.stringify(v))
  p.on('pageerror', e => console.log('PAGEERROR', e.message))
  p.on('console', m => m.type() === 'error' && console.log('CONSOLE', m.text().slice(0, 200)))
  await p
    .locator('input[type=file]')
    .count()
    .then(n => log('inputs', n))
  const send = async (file, type) => {
    const b = (await import('node:fs')).readFileSync(file).toString('base64')
    await p.evaluate(
      async ([b, n, t]) => {
        const f = new File([Uint8Array.from(atob(b), c => c.charCodeAt(0))], n, { type: t })
        const d = new DataTransfer()
        d.items.add(f)
        const e = document.querySelector('.stagewrap'),
          r = document.querySelector('.frame').getBoundingClientRect()
        e.dispatchEvent(
          new DragEvent('drop', {
            bubbles: true,
            cancelable: true,
            dataTransfer: d,
            clientX: r.x + r.width / 2,
            clientY: r.y + r.height / 2,
          })
        )
      },
      [b, file.split('/').pop(), type]
    )
  }
  await send('out/t/a.png', 'image/png')
  await p.waitForTimeout(700)
  log('clips', await st(() => plinth.app().doc.devices[0].screens.main.clips.length))
  await settle(24)
  await shot('out/t/1.png')
  const r = await p.locator('.frame').boundingBox(),
    cx = r.x + r.width / 2,
    cy = r.y + r.height / 2,
    drag = async (x0, y0, x1, y1, n = 12) => {
      await p.mouse.move(x0, y0)
      await p.mouse.down()
      for (let i = 1; i <= n; i++) {
        await p.mouse.move(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n)
        await p.waitForTimeout(16)
      }
      await p.mouse.up()
    }
  const pose = () =>
    st(() => {
      const d = plinth.app().doc,
        c = d.cam,
        v = d.devices[0]
      return {
        az: c.az,
        el: c.el,
        dist: c.dist,
        tx: c.tx,
        ty: c.ty,
        ry: v.ry,
        rx: v.rx,
        x: v.x,
        y: v.y,
        sel: plinth.app().sel,
        tracks: Object.keys(d.tracks),
        past: plinth.app().past.length,
      }
    })
  log('start', await pose())
  await drag(r.x + 60, r.y + 60, r.x + 160, r.y + 90)
  log('orbit', await pose())
  await p.mouse.click(cx, cy)
  log('click dev', await pose())
  await drag(cx, cy, cx + 80, cy)
  log('turn', await pose())
  await p.keyboard.press('v')
  await drag(cx, cy, cx + 60, cy - 30)
  log('move', await pose())
  await p.mouse.move(cx, cy)
  await p.mouse.wheel(0, 200)
  await p.waitForTimeout(50)
  log('dolly', await pose())
  for (let i = 0; i < 4; i++) await p.keyboard.press('Control+z')
  log('undone', await pose())
  await p.keyboard.press('Control+Shift+z')
  log('redone', await pose())
  await settle(24)
  await shot('out/t/2.png')
  await p.keyboard.press('a')
  await p.evaluate(() => plinth.seek(3))
  await p.keyboard.press('r')
  await drag(cx, cy, cx - 90, cy)
  log('animate', await pose())
  await p.keyboard.press('a')
  await p.keyboard.press('Space')
  await p.waitForTimeout(1200)
  log('playing', await st(() => [plinth.app().playing, plinth.app().time]))
  await shot('out/t/3.png')
  await p.keyboard.press('Space')
  await send('out/t/v.mp4', 'video/mp4')
  await p.waitForTimeout(1200)
  await p.evaluate(() => plinth.seek(1.5))
  await settle(24)
  await shot('out/t/4.png')
}
