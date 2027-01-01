import fs from 'node:fs'
// Picture set, floating layers, clip sequence with a transition, brand colours, beats, clipboard, very large stills
export default async ({ p, c, shot }) => {
  p.on('pageerror', e => console.log('PAGEERROR', e.message))
  const S = (f, a) => p.evaluate(f, a),
    step = async (n, f) => {
      const t = Date.now()
      try {
        console.log((await f()) ? 'ok  ' : 'FAIL', n, Date.now() - t, 'ms')
      } catch (e) {
        console.log('FAIL', n, e.message.split('\n')[0])
      }
    },
    only = (process.env.ONLY ?? 'a,b,c,d').split(','),
    b64 = f => fs.readFileSync(f).toString('base64')
  p.setDefaultTimeout(5000)
  await S(() => plinth.useApp.setState({ mode: 'realtime' }))
  const choose = async (click, files) => {
    const w = p.waitForEvent('filechooser')
    await click()
    await (await w).setFiles(files)
  }
  if (only.includes('a'))
    await step('picture set', async () => {
      await S(() => plinth.applyTemplate('store'))
      await p.waitForTimeout(600)
      await p.keyboard.press('Control+e')
      await p.getByText('Picture set', { exact: true }).click()
      await choose(
        () => p.getByRole('button', { name: 'Add screenshots' }).click(),
        ['out/t/a.png', 'out/t/tall.png', 'out/t/col.png']
      )
      await p.locator('.setrow').nth(2).waitFor()
      await p.getByLabel('Headline 1').fill('Tides at a glance')
      await p.getByLabel('Headline 2').fill('Every harbour,\nall week')
      await p.getByLabel('Move picture 3 up').click()
      await p.getByText('0.5×', { exact: true }).click()
      await p.getByText('Draft', { exact: true }).click()
      await shot('out/t/y-set.png')
      const dl = p.waitForEvent('download', { timeout: 50000 })
      await p.getByRole('button', { name: 'Export 3 pictures' }).click()
      await (await dl).saveAs('out/t/set.zip')
      return fs.statSync('out/t/set.zip').size > 1e5
    })
  if (only.includes('b')) {
    await S(() => plinth.applyTemplate('hero'))
    await p.waitForTimeout(500)
    await S(() =>
      plinth.edit(d => {
        d.devices[0].screens.main.clips = []
      })
    )
    await S(() => plinth.useApp.setState({ sel: 'dev:' + plinth.app().doc.devices[0].id }))
    await step('replace, then add after', async () => {
      await choose(() => p.getByRole('button', { name: 'Choose image or video' }).click(), ['out/t/a.png'])
      await p.waitForTimeout(500)
      await choose(() => p.getByRole('button', { name: /Add after|Add next/ }).click(), ['out/t/col.png'])
      await p.waitForTimeout(500)
      return S(() => plinth.app().doc.devices[0].screens.main.clips.length === 2)
    })
    await step('transition push', async () => {
      await S(() =>
        plinth.edit(d => {
          const c = d.devices[0].screens.main.clips
          c[1].start = 2
          c[1].transition = 'push'
        })
      )
      await S(() => plinth.seek(2.2))
      await p.waitForTimeout(700)
      await shot('out/t/y-push.png')
      return true
    })
    await step('floating layer', async () => {
      await choose(() => p.getByRole('button', { name: /layer/i }).first().click(), ['out/t/k.png'])
      await p.waitForTimeout(700)
      await shot('out/t/y-layer.png')
      return S(() => plinth.app().doc.devices[0].screens.main.layers.length === 1)
    })
    await step('brand colours', async () => {
      await p
        .locator('nav')
        .getByRole('button', { name: 'Set', exact: true })
        .click()
        .catch(() => p.getByText('Set', { exact: true }).first().click())
      const a = await S(() => plinth.app().doc.set.color)
      await p
        .getByRole('button', { name: /colours from|from your|brand/i })
        .first()
        .click()
      await p.waitForTimeout(500)
      await shot('out/t/y-brand.png')
      return a !== (await S(() => plinth.app().doc.set.color))
    })
  }
  if (only.includes('c')) {
    await step('music and beats', async () => {
      await S(
        async b =>
          plinth.takeFiles([
            new File([Uint8Array.from(atob(b), c => c.charCodeAt(0))], 'm.mp3', { type: 'audio/mpeg' }),
          ]),
        b64('out/t/m.mp3')
      )
      await p.getByText('Audio', { exact: true }).first().click()
      await p.getByRole('button', { name: /beats/i }).first().click()
      await p.waitForTimeout(900)
      await shot('out/t/y-beats.png')
      return S(() => plinth.app().toasts.length > 0)
    })
    await step('copy picture', async () => {
      await c.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {})
      await p.keyboard.press('Control+e')
      await p.getByText('Picture', { exact: true }).click()
      await p.getByText('0.5×', { exact: true }).click()
      await p.getByRole('button', { name: 'Copy', exact: true }).click()
      await p.waitForFunction(() => /copied|allow/.test(document.querySelector('.toasts').textContent), null, {
        timeout: 25000,
      })
      return S(() => /copied/.test(document.querySelector('.toasts').textContent))
    })
  }
  if (only.includes('d'))
    for (const [w, h, e, spp] of [
      [7680, 4320, 'studio', 8],
      [7680, 4320, 'realtime', 16],
    ])
      await step(`still ${w} ${e}`, async () => {
        const b = await S(
          async ([w, h, engine, spp]) => {
            await plinth.applyTemplate('gels')
            const b = await plinth.runJob({
              kind: 'still',
              w,
              h,
              engine,
              spp,
              transparent: false,
              still: 'jpeg',
              video: 'mp4',
              fps: 30,
              from: 0,
              to: 1,
              bitrate: 1,
              blur: false,
              audio: false,
              time: 5,
            })
            return (
              [...new Uint8Array(await b.arrayBuffer())].length &&
              new Promise(r => {
                const f = new FileReader()
                f.onload = () => r(f.result.split(',')[1])
                f.readAsDataURL(b)
              })
            )
          },
          [w, h, e, spp]
        )
        fs.writeFileSync(`out/t/big-${w}-${e}.jpg`, Buffer.from(b, 'base64'))
        return b.length > 1e5
      })
}
