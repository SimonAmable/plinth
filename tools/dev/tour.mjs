// node tools/dev/tour.mjs [out/dir]   real pictures of the interface and the new building blocks, on the built app
import fs from 'node:fs'
import { preview } from 'vite'
import { withPage } from './chrome.mjs'
const dir = process.argv[2] ?? 'out/tour'
fs.mkdirSync(dir, { recursive: true })
await preview({ preview: { port: 5198, host: '127.0.0.1' }, logLevel: 'error' })
await withPage(
  async p => {
    p.setDefaultTimeout(4000)
    await p.goto('http://127.0.0.1:5198/?template=hero')
    await p.waitForFunction('window.plinth?.stage?.ready && window.plinth.ready', null, { timeout: 30000 })
    await p.evaluate(() => plinth.useApp.setState({ mode: 'realtime' }))
    const rail = n =>
        p.getByRole('navigation', { name: 'Library' }).getByRole('button', { name: n, exact: true }).click(),
      shot = async n => (await p.waitForTimeout(700), p.screenshot({ path: `${dir}/${n}.png` }))
    await shot('1-templates')
    await rail('Camera')
    await p.locator('[data-move=spiral]').click()
    await p.waitForTimeout(400)
    await p.evaluate(() => (plinth.useApp.setState({ playing: false }), plinth.seek(5.9)))
    await shot('2-camera')
    await rail('Devices')
    await p.evaluate(() => {
      const d = plinth.app().doc
      plinth.select('dev:' + d.devices[0].id)
    })
    await shot('3-device')
    await p.getByRole('button', { name: 'Add label, right', exact: true }).click()
    await p.waitForTimeout(200)
    await rail('Shapes')
    for (const n of ['Cube', 'Sphere', 'Star', 'Cylinder', 'Heart', 'Ring']) {
      await p.getByRole('button', { name: 'Add ' + n, exact: true }).click()
      await p.evaluate(n => {
        const s = plinth.app().sel,
          i = ['Cube', 'Sphere', 'Star', 'Cylinder', 'Heart', 'Ring'].indexOf(n)
        plinth.edit(d => {
          const o = d.overlays.find(q => 'ov:' + q.id === s)
          o.x = [-13, -8, 12, 17, -16, 9][i]
          o.z = [3, 8, 6, 0, -4, 9][i]
          o.size = [5, 4, 5, 5, 5, 4][i]
          o.y = (o.size * o.h) / 2
        })
      }, n)
      await rail('Shapes')
    }
    await p.getByRole('button', { name: 'Add flat curved arrow' }).click()
    await rail('Shapes')
    await shot('4-shapes')
    await p.evaluate(() => {
      const o = plinth.app().doc.overlays.filter(q => q.shape && q.kind === 'text3d')
      plinth.group(o.slice(0, 2).map(q => 'ov:' + q.id))
    })
    await shot('5-group')
    await rail('Background')
    await shot('6-background')
    await p.getByRole('radio', { name: 'Photo' }).click()
    await shot('7-photo')
  },
  { seconds: 60, profile: 'app', size: { width: 1600, height: 900 } }
)
