// node tools/dev/pieces.mjs [out/dir]   shapes, labels, a group with a motion block, a video backdrop and a video layer, through a real MP4 and through both renderers. Uses the built app
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { preview } from 'vite'
import { withPage } from './chrome.mjs'
const dir = process.argv[2] ?? 'out/pieces'
fs.mkdirSync(dir, { recursive: true })
const clip = dir + '/clip.mp4'
if (!fs.existsSync(clip))
  execFileSync('ffmpeg', [
    '-v',
    'error',
    '-y',
    '-f',
    'lavfi',
    '-i',
    'testsrc2=s=1280x720:r=30:d=1.5',
    '-pix_fmt',
    'yuv420p',
    clip,
  ])
await preview({ preview: { port: 5198, host: '127.0.0.1' }, logLevel: 'error' })
await withPage(
  async p => {
    await p.goto('http://127.0.0.1:5198/?template=hero')
    await p.waitForFunction('window.plinth?.stage?.ready && window.plinth.ready', null, { timeout: 30000 })
    const save = async (name, job) => {
      const r = await p.evaluate(async job => {
        const t = performance.now(),
          b = await plinth.runJob({
            kind: 'still',
            w: 1280,
            h: 720,
            engine: 'realtime',
            spp: 48,
            transparent: false,
            still: 'png',
            video: 'mp4',
            fps: 30,
            from: 0,
            to: 3,
            bitrate: 12,
            blur: true,
            audio: false,
            time: 1,
            ...job,
          }),
          s = performance.now() - t,
          u = new Uint8Array(await b.arrayBuffer())
        let q = ''
        for (let i = 0; i < u.length; i += 32768) q += String.fromCharCode(...u.subarray(i, i + 32768))
        return [s, btoa(q)]
      }, job)
      fs.writeFileSync(`${dir}/${name}`, Buffer.from(r[1], 'base64'))
      console.log(name, (r[0] / 1000).toFixed(2) + ' s')
    }
    await p.evaluate(async b64 => {
      const f = new File([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], 'clip.mp4', { type: 'video/mp4' }),
        m = await plinth.addFile(f),
        id = m.id ?? m.meta?.id ?? m,
        A = plinth.addOverlay
      plinth.useApp.setState({ playing: false, mode: 'realtime' })
      A('text3d', { shape: 'cube' })
      A('text3d', { shape: 'sphere' })
      A('text3d', { shape: 'star' })
      A('shape', { shape: 'curve' })
      A('image', { media: id })
      plinth.edit(d => {
        const s = d.overlays.filter(o => o.shape && o.kind === 'text3d')
        s.forEach((o, i) => Object.assign(o, { size: 4, x: [-13, -8, 12][i], z: [3, 7, 5][i], y: 2 }))
        const v = d.overlays.find(o => o.kind === 'image')
        Object.assign(v, { x: 0.84, y: 0.2, size: 340 })
      })
      plinth.group(
        plinth
          .app()
          .doc.overlays.filter(o => o.kind === 'text3d')
          .slice(0, 2)
          .map(o => 'ov:' + o.id)
      )
      plinth.select('group:' + plinth.app().doc.groups[0].id)
      window.clip = id
    }, fs.readFileSync(clip).toString('base64'))
    await p.waitForTimeout(400)
    await p
      .locator('[data-move=turn]')
      .click()
      .catch(() => console.log('no spin tile'))
    await p.evaluate(() => plinth.useApp.setState({ playing: false }))
    await save('cove-fast.png', {})
    await save('cove-traced.png', { engine: 'studio' })
    await p.evaluate(() =>
      plinth.edit(d => {
        plinth.putSet(d, 'none')
        d.bg.kind = 'image'
        d.bg.media = window.clip
      })
    )
    await save('video-fast.png', {})
    await save('video-traced.png', { engine: 'studio' })
    await save('film.mp4', { kind: 'video', w: 1920, h: 1080 })
  },
  { seconds: 100, profile: 'app', size: { width: 1440, height: 900 } }
)
