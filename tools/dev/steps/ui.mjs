import fs from 'node:fs'
// Real clicks: export dialog, overlays, callouts, timeline, moves, colour, projects, save/open
export default async ({ p, c, settle, shot }) => {
  p.on('pageerror', e => console.log('PAGEERROR', e.message))
  p.on('console', m => m.type() === 'error' && console.log('CONSOLE', m.text().slice(0, 200)))
  const S = f => p.evaluate(f),
    ok = (n, v) => console.log(v ? 'ok  ' : 'FAIL', n),
    D = () => S(() => plinth.app().doc),
    step = async (n, f) => {
      try {
        ok(n, await f())
      } catch (e) {
        console.log('FAIL', n, e.message.split('\n')[0])
      }
    }
  p.setDefaultTimeout(4000)
  const only = process.env.ONLY?.split(',') ?? ['a', 'b', 'c'],
    r = await p.locator('.frame').boundingBox(),
    cx = r.x + r.width / 2,
    cy = r.y + r.height / 2,
    px = 0,
    drag = async (x0, y0, x1, y1, o = {}) => {
      await p.mouse.move(x0, y0)
      await p.mouse.down(o)
      for (let i = 1; i <= 8; i++) {
        await p.mouse.move(x0 + ((x1 - x0) * i) / 8, y0 + ((y1 - y0) * i) / 8)
        await p.waitForTimeout(12)
      }
      await p.mouse.up(o)
    }
  await S(() => plinth.useApp.setState({ mode: 'realtime' }))
  if (only.includes('a')) {
    await step('export dialog video', async () => {
      await p.getByRole('button', { name: 'Export', exact: true }).click()
      await p.getByText('0.5×', { exact: true }).click()
      await p.getByText('Draft', { exact: true }).click()
      const hint = await p.locator('.xp .hint').last().textContent()
      console.log('    ', hint)
      await shot('out/t/v-export.png')
      const dl = p.waitForEvent('download', { timeout: 50000 }),
        t0 = Date.now()
      await p.getByRole('button', { name: 'Export video' }).click()
      await p.waitForTimeout(1500)
      await shot('out/t/v-exporting.png')
      const f = await dl
      await f.saveAs('out/t/ui.mp4')
      console.log('    ', f.suggestedFilename(), Date.now() - t0, 'ms')
      return fs.statSync('out/t/ui.mp4').size > 50000
    })
    await step('dialog closed and toast', async () => {
      await p.waitForTimeout(300)
      return !(await p.locator('.xp').count()) && /Exported/.test(await p.locator('.toasts').textContent())
    })
    await step('export picture 1x', async () => {
      await p.keyboard.press('Control+e')
      await p.getByText('Picture', { exact: true }).click()
      const dl = p.waitForEvent('download', { timeout: 30000 })
      await p.getByRole('button', { name: 'Export picture' }).click()
      await (await dl).saveAs('out/t/ui.png')
      return true
    })
    await step('cancel mid export', async () => {
      await p.waitForTimeout(400)
      await p.keyboard.press('Control+e')
      await p.getByText('Video', { exact: true }).click()
      await p.getByRole('button', { name: 'Export video' }).click()
      await p.waitForTimeout(900)
      await p.getByRole('button', { name: 'Cancel' }).click()
      await p.waitForTimeout(500)
      const e = await S(() => plinth.app().exporting)
      await p.keyboard.press('Escape')
      await p.waitForTimeout(200)
      return !e && !(await p.locator('.xp').count())
    })
  }
  if (only.includes('b')) {
    await step('add headline', async () => {
      await p.getByRole('button', { name: 'Text', exact: true }).click()
      await p.getByText('Say it simply').click()
      return (await D()).overlays.length === 1
    })
    await p.waitForTimeout(250)
    await step('drag headline', async () => {
      const a = (await D()).overlays[0],
        b = await S(() => {
          const s = plinth.stage,
            b = s.boxes[0]
          return [b.x / s.W, b.y / s.H]
        })
      await drag(r.x + b[0] * r.width, r.y + b[1] * r.height, r.x + b[0] * r.width - 90, r.y + b[1] * r.height + 60)
      const z = (await D()).overlays[0]
      return Math.abs(z.x - a.x + 90 / r.width) < 0.02 && z.y > a.y
    })
    await shot('out/t/v-text.png')
    await step('edit text in panel', async () => {
      await p.locator('.insp textarea').first().fill('Tide tables,\nfinally clear')
      return (await D()).overlays[0].text.includes('finally')
    })
    await step('callout', async () => {
      await S(() => plinth.useApp.setState({ sel: 'dev:' + plinth.app().doc.devices[0].id }))
      await p.getByText('Callout', { exact: true }).click()
      return (await D()).overlays.length === 2
    })
    await p.waitForTimeout(300)
    await shot('out/t/v-callout.png')
    await step('solid text', async () => {
      await p.getByText('Solid 3D text').click()
      return (await D()).overlays.some(o => o.kind === 'text3d')
    })
    await p.waitForTimeout(500)
    await shot('out/t/v-text3d.png')
    await step('delete key', async () => {
      await p.mouse.click(r.x + 4, r.y + r.height + 8)
      await S(() => plinth.useApp.setState({ sel: 'ov:' + plinth.app().doc.overlays.at(-1).id }))
      await p.keyboard.press('Delete')
      return (await D()).overlays.length === 2
    })
    await step('duplicate device', async () => {
      await S(() => plinth.useApp.setState({ sel: 'dev:' + plinth.app().doc.devices[0].id }))
      await p.keyboard.press('Control+d')
      return (await D()).devices.length === 2
    })
    await p.waitForTimeout(200)
    await shot('out/t/v-dup.png')
    await step('present', async () => {
      await p.keyboard.press('f')
      await p.waitForTimeout(1200)
      const o = await S(() => plinth.app().present && plinth.app().playing)
      await shot('out/t/v-present.png')
      await p.keyboard.press('Escape')
      await p.waitForTimeout(300)
      return o && !(await S(() => plinth.app().present))
    })
    await step('dim', async () => {
      await S(() => plinth.useApp.setState({ dim: true }))
      await p.waitForTimeout(200)
      await shot('out/t/v-dim.png')
      await S(() => plinth.useApp.setState({ dim: false }))
      return true
    })
  }
  const send = (file, type) =>
      p.evaluate(
        async ([b, n, t]) =>
          plinth.takeFiles([new File([Uint8Array.from(atob(b), c => c.charCodeAt(0))], n, { type: t })]),
        [fs.readFileSync(file).toString('base64'), file.split('/').pop(), type]
      ),
    T = async () => (await D()).tracks
  if (only.includes('c')) {
    await step('camera move from panel', async () => {
      await p.locator('.insp').getByText('Camera', { exact: true }).click()
      const n = JSON.stringify(await T())
      await p.locator('.moves button').nth(2).click()
      await p.waitForTimeout(100)
      return JSON.stringify(await T()) !== n
    })
    await shot('out/t/w-moves.png')
    await step('device move from panel', async () => {
      await p.locator('.insp').getByText('iPhone 18 Pro', { exact: true }).first().click()
      const n = Object.keys(await T()).length
      await p.getByText('Float', { exact: true }).click()
      return Object.keys(await T()).length > n
    })
    await step('expand lane and drag a key', async () => {
      await S(() => plinth.useApp.setState({ playing: false }))
      await p.locator('.lane .tw').nth(1).click()
      const m = p.locator('.mark').last(),
        b = await m.boundingBox(),
        t = JSON.stringify(await T())
      await drag(b.x + b.width / 2, b.y + b.height / 2, b.x - 80, b.y + b.height / 2)
      return JSON.stringify(await T()) !== t
    })
    await shot('out/t/w-keys.png')
    await step('marquee, copy, paste, delete', async () => {
      const l = await p.locator('.lanes').boundingBox()
      await drag(l.x + l.width - 60, l.y + l.height - 6, l.x + 300, l.y + 34)
      const n = await S(() => plinth.app().keys.length)
      await p.mouse.move(l.x + 3, l.y - 40)
      await p.keyboard.press('Control+c')
      await S(() => plinth.seek(1))
      await S(() =>
        document.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, clipboardData: new DataTransfer() }))
      )
      const a = await S(() => plinth.app().keys.length)
      await p.keyboard.press('Delete')
      console.log('     selected', n, 'pasted', a)
      return n > 0 && a === n && (await S(() => plinth.app().keys.length)) === 0
    })
    await step('ease curve', async () => {
      await p.locator('.mark').first().click()
      await p.getByRole('button', { name: 'Curve' }).click()
      await p.waitForTimeout(150)
      await shot('out/t/w-curve.png')
      const c = p.locator('.curve rect').nth(1),
        b = await c.boundingBox()
      await drag(b.x + 6, b.y + 6, b.x + 50, b.y - 20)
      return Object.values(await T())
        .flat()
        .some(k => Array.isArray(k.e))
    })
  }
  if (only.includes('d')) {
    await step('tall page scrolls', async () => {
      await send('out/t/tall.png', 'image/png')
      const c = (await D()).devices[0].screens.main.clips[0]
      await S(() => plinth.seek(4))
      return c.to === 1
    })
    await p.waitForTimeout(400)
    await shot('out/t/w-tall.png')
    await step('template keeps artwork', async () => {
      await p.getByRole('button', { name: 'Templates', exact: true }).click()
      await p.getByText('Two-tone', { exact: true }).click()
      await p.waitForTimeout(600)
      const d = await D()
      return d.name === 'Two-tone' && d.devices[1].screens.main.clips.length === 1
    })
    await S(() => plinth.seek(5))
    await p.waitForTimeout(300)
    await shot('out/t/w-carry.png')
    await step('save file', async () => {
      const dl = p.waitForEvent('download', { timeout: 8000 })
      await p.keyboard.press('Control+s')
      const f = await dl
      await f.saveAs('out/t/proj.plinth')
      console.log('    ', f.suggestedFilename(), fs.statSync('out/t/proj.plinth').size)
      return true
    })
    await step('open file', async () => {
      await S(() => plinth.applyTemplate('hero'))
      await p.waitForTimeout(300)
      await p.locator('.brand').click()
      const ch = p.waitForEvent('filechooser')
      await p.getByText('Open a file').click()
      await (await ch).setFiles('out/t/proj.plinth')
      await p.waitForTimeout(700)
      return (await D()).name === 'Two-tone'
    })
    await step('GLB model', async () => {
      await S(() => plinth.applyTemplate('hero'))
      await p.waitForTimeout(300)
      await send('out/t/box.glb', 'model/gltf-binary')
      const d = await D()
      return d.devices.length === 2 && !!d.devices[1].model
    })
    await p.waitForTimeout(700)
    await shot('out/t/w-glb.png')
    await step('HDR light', async () => {
      await p.getByRole('button', { name: 'Light', exact: true }).first().click()
      const ch = p.waitForEvent('filechooser').catch(() => null)
      await p.getByRole('button', { name: /HDR/i }).first().click()
      await (await ch).setFiles('out/t/sky.hdr')
      await p.waitForTimeout(700)
      return !!(await D()).rig.envMedia
    })
    await shot('out/t/w-hdr.png')
    await step('reload restores project', async () => {
      const n = (await D()).id
      await p.waitForTimeout(1200)
      await p.goto((process.env.BASE ?? 'http://127.0.0.1:5199') + '/')
      await p.waitForFunction('window.plinth?.stage?.ready && plinth.app().doc.devices.length', null, {
        timeout: 15000,
      })
      await p.waitForTimeout(700)
      return (await D()).id === n && (await D()).devices.length === 2
    })
    await shot('out/t/w-reload.png')
  }
  if (only.includes('e')) {
    await step('scroll page', async () => {
      await S(() => {
        plinth.edit(d => {
          d.duration = 2
        })
      })
      await p.keyboard.press('Control+e')
      await p.getByText('Scroll page', { exact: true }).click()
      await p.getByText('0.5×', { exact: true }).click()
      await p.getByText('Draft', { exact: true }).click()
      const dl = p.waitForEvent('download', { timeout: 40000 })
      await p.getByRole('button', { name: 'Export page' }).click()
      await (await dl).saveAs('out/t/scroll.zip')
      return fs.statSync('out/t/scroll.zip').size > 1e5
    })
    await step('small window', async () => {
      await p.setViewportSize({ width: 1100, height: 680 })
      await p.waitForTimeout(500)
      await shot('out/t/w-small.png')
      return true
    })
  }
}
