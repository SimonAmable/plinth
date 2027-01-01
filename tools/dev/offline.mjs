// Production build: loads, survives going offline, renders and exports.
import { spawn } from 'node:child_process'
import { withPage } from './chrome.mjs'
const v = spawn(
  process.execPath,
  ['node_modules/vite/bin/vite.js', 'preview', '--port', '5198', '--strictPort', '--host', '127.0.0.1'],
  { stdio: 'ignore' }
)
await new Promise(r => setTimeout(r, 1500))
process.on('exit', () => v.kill())
try {
  await withPage(
    async (p, c) => {
      const bad = []
      p.on('response', r => r.status() >= 400 && bad.push(r.status() + ' ' + r.url()))
      p.on('pageerror', e => bad.push('ERR ' + e.message))
      const up = () =>
        p.waitForFunction('window.plinth?.stage?.ready && plinth.app().doc.devices.length', null, { timeout: 20000 })
      await p.goto('http://127.0.0.1:5198/')
      await up()
      await p.waitForFunction('plinth.stage.pt', null, { timeout: 15000 })
      await p.waitForFunction('navigator.serviceWorker.controller', null, { timeout: 8000 })
      await p.reload()
      await up()
      await p.waitForTimeout(2500)
      await c.setOffline(true)
      const t0 = Date.now()
      await p.reload()
      await up()
      console.log('offline start', Date.now() - t0, 'ms')
      await p.waitForFunction('plinth.app().stage.spp >= 24', null, { timeout: 15000 })
      console.log('offline studio ok')
      const b = await p.evaluate(
        async () =>
          (
            await plinth.runJob({
              kind: 'video',
              w: 640,
              h: 360,
              engine: 'realtime',
              spp: 12,
              transparent: false,
              still: 'png',
              video: 'mp4',
              fps: 30,
              from: 0,
              to: 0.5,
              bitrate: 5,
              blur: true,
              audio: true,
              time: 0,
            })
          ).size
      )
      console.log('offline mp4', b)
      await p.screenshot({ path: 'out/t/offline.png' })
      console.log('problems', JSON.stringify(bad))
    },
    { seconds: 60, size: { width: 1600, height: 960 }, profile: 'offline' }
  )
} finally {
  v.kill()
}
