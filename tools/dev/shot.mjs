// node tools/dev/shot.mjs scene:WxH:spp[:denoise] …  renders lab scenes to out/<scene>.png
import fs from 'node:fs'
import { withPage } from './chrome.mjs'
const jobs = process.argv.slice(2).map(a => {
  const [n, s = '960x640', spp = '64', dn = '1', tag = ''] = a.split(':')
  const [w, h] = s.split('x').map(Number)
  return { n, w, h, spp: +spp, dn: dn !== '0', tag }
})
await withPage(
  async p => {
    await p.goto((process.env.BASE ?? 'http://127.0.0.1:5199') + '/lab.html')
    await p.waitForFunction('window.ready', null, { timeout: 30000 })
    fs.mkdirSync('out', { recursive: true })
    // canary: 64 px, one sample. If this stalls, the GPU or the shader is bad and nothing bigger may run.
    const c = await Promise.race([
      p.evaluate(n => window.lab(n, { w: 64, h: 64, spp: 1, dn: false }).then(r => r.log), jobs[0].n),
      new Promise(r => setTimeout(() => r(null), 25000)),
    ])
    if (!c) throw new Error('canary stalled: stop and investigate, do not relaunch')
    for (const j of jobs) {
      const r = await p.evaluate(j => window.lab(j.n, j), j)
      fs.writeFileSync(`out/${j.n.replace(/~/g, '-')}${j.tag}.png`, Buffer.from(r.png.split(',')[1], 'base64'))
      console.log(j.n, r.log)
    }
  },
  { seconds: +(process.env.S ?? 55) }
)
