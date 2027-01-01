// node tools/dev/audit.mjs [ids] [spp]   every device from eight sides, for looking at with a critical eye → out/audit/<id>.png
import fs from 'node:fs'
import { withPage } from './chrome.mjs'
const [only, spp = '40'] = process.argv.slice(2)
fs.mkdirSync('out/audit', { recursive: true })
const V = [
  [25, 12],
  [90, 4],
  [150, 10],
  [180, 3],
  [205, 28],
  [-60, 20],
  [0, 62],
  [160, -14],
]
await withPage(
  async p => {
    await p.goto((process.env.BASE ?? 'http://127.0.0.1:5199') + '/?template=hero')
    await p.waitForFunction('window.plinth?.stage?.pt', null, { timeout: 30000 })
    const ids = await p.evaluate(() => plinth.DEVICES.map(q => q.id))
    for (const id of ids.filter(i => !only || only.split(',').includes(i))) {
      const b = await p.evaluate(
        async ([id, V, spp]) => {
          const P = plinth,
            D = P.DEVICES.find(q => q.id === id),
            c = new OffscreenCanvas(2560, 1280),
            g = c.getContext('2d')
          for (let i = 0; i < V.length; i++) {
            const d = P.newDoc({ w: 1280, h: 1280 }),
              R = Math.hypot(...D.size)
            Object.assign(d.cam, {
              focal: 100,
              fstop: 32,
              az: V[i][0],
              el: V[i][1],
              ty: 40,
              tz: id.startsWith('watch') ? -2.3 : 0,
              dist: ((R / 0.8) * 100) / 36,
            })
            P.applyRig(d, 'catalog')
            P.putSet(d, 'none')
            d.shadow.kind = 'none'
            d.bg.kind = 'solid'
            d.bg.c0 = '#b9bec2'
            const v = P.newDevice(id, {
              screens: { main: P.newScreen() },
              y: D.group === 'Computers' ? 40 - D.size[1] / 2 : 40,
              color: i % D.colors.length,
            })
            d.devices = [v]
            const b = await P.runJob(
              {
                kind: 'still',
                w: 640,
                h: 640,
                engine: 'studio',
                spp,
                transparent: false,
                still: 'png',
                video: 'mp4',
                fps: 30,
                from: 0,
                to: 1,
                bitrate: 1,
                blur: false,
                audio: false,
                time: 0,
              },
              d
            )
            g.drawImage(await createImageBitmap(b), (i % 4) * 640, (i >> 2) * 640)
          }
          const b = await c.convertToBlob({ type: 'image/png' })
          return new Promise(r => {
            const f = new FileReader()
            f.onload = () => r(f.result.split(',')[1])
            f.readAsDataURL(b)
          })
        },
        [id, V, +spp]
      )
      fs.writeFileSync(`out/audit/${id}.png`, Buffer.from(b, 'base64'))
      console.log(id)
    }
  },
  { seconds: +(process.env.S ?? 110) }
)
