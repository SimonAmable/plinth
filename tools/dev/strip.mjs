// node tools/dev/strip.mjs <template> 0,1.5,3 [WxH] [spp] [rt|pt] [js]   several moments of one template in one contact sheet → out/strip-<template>-<engine>.png
// `js` may change the document first, e.g. "d.grade.grain=0". One renderer is kept for every frame, so this is quick.
import fs from 'node:fs'
import { withPage } from './chrome.mjs'
const [id, ts, size = '800x450', spp = '8', eng = 'rt', js = ''] = process.argv.slice(2),
  [w, h] = size.split('x').map(Number)
await withPage(
  async p => {
    await p.goto((process.env.BASE ?? 'http://127.0.0.1:5199') + '/lab.html')
    await p.waitForFunction('window.ready', null, { timeout: 30000 })
    const ok = await Promise.race([
      p.evaluate(
        ([n]) => window.lab(n, { w: 64, h: 64, spp: 1, dn: false }).then(() => 1),
        [(eng === 'rt' ? 'rt~' : 'doc~') + id + '~1']
      ),
      new Promise(r => setTimeout(() => r(0), 30000)),
    ])
    if (!ok) throw new Error('canary stalled: stop and investigate, do not relaunch')
    const r = await p.evaluate(
      async ({ id, ts, w, h, spp, eng, js }) => {
        const [T, D, C, S, R] = await Promise.all(
          ['core/templates', 'core/doc', 'core/compose', 'core/screens', 'engine/rt/raster'].map(
            u => import('/src/' + u + '.ts')
          )
        )
        const d = T.TEMPLATES.find(t => t.id === id).make()
        new Function('d', js)(d)
        const n = ts.length,
          cols = n < 3 ? n : n < 5 ? 2 : 3,
          sheet = new OffscreenCanvas(cols * w, Math.ceil(n / cols) * h),
          g = sheet.getContext('2d'),
          c = document.createElement('canvas')
        c.width = w
        c.height = h
        const rt = eng === 'rt' ? new R.Raster(c) : null,
          pt = window.pt,
          s = new S.Screens([rt ?? pt]),
          ms = []
        for (const [i, t] of ts.entries()) {
          const e = D.evalDoc(d, t)
          await s.update(e, t, true)
          const f = C.compose(d, e, s.slots)
          let src = c
          const t0 = performance.now()
          if (rt) {
            rt.render(f, w, h, spp, undefined, i * 7)
            rt.gl.getContext().readPixels(0, 0, 1, 1, 6408, 5121, new Uint8Array(4))
          } else {
            pt.maxBounces = 6
            pt.resize({ w, h })
            pt.setScene(f.scene)
            pt.setCamera(f.cam)
            for (let k = 0; k < spp; k++) {
              pt.sample(400000)
              if (k % 4 === 3) await pt.done()
            }
            await pt.done()
            await pt.denoise({ throughput: true })
            pt.composite(f.bg, f.exposure ?? 0, f.grade.tone)
            src = new OffscreenCanvas(w, h)
            src.getContext('2d').putImageData(new ImageData(await pt.readPixels(f.grade, false, 1), w, h), 0, 0)
          }
          ms.push(Math.round(performance.now() - t0))
          g.drawImage(src, (i % cols) * w, Math.floor(i / cols) * h)
          if (n > 1) {
            g.fillStyle = '#8f8'
            g.font = '14px monospace'
            g.fillText(t.toFixed(2), (i % cols) * w + 8, Math.floor(i / cols) * h + 18)
          }
        }
        const b = new Uint8Array(await (await sheet.convertToBlob()).arrayBuffer())
        let o = ''
        for (let i = 0; i < b.length; i += 32768) o += String.fromCharCode(...b.subarray(i, i + 32768))
        return { png: btoa(o), ms }
      },
      { id, ts: ts.split(',').map(Number), w, h, spp: +spp, eng, js }
    )
    fs.mkdirSync('out', { recursive: true })
    fs.writeFileSync(`out/strip-${id}-${eng}.png`, Buffer.from(r.png, 'base64'))
    console.log('ms per frame', r.ms.join(' '))
  },
  { seconds: +(process.env.S ?? 58) }
)
