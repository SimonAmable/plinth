// node tools/dev/app.mjs out/name.png [steps.mjs] [WxH]   opens the app, runs an optional step module, takes a screenshot
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { withPage } from './chrome.mjs'
const [out = 'out/app.png', steps, size = '1600x960'] = process.argv.slice(2),
  [width, height] = size.split('x').map(Number)
await withPage(
  async (p, c) => {
    const t0 = Date.now()
    await p.goto((process.env.BASE ?? 'http://127.0.0.1:5199') + '/' + (process.env.Q ?? ''))
    await p.waitForFunction('window.plinth?.stage?.ready && window.plinth.ready', null, { timeout: 30000 })
    console.log('ready', Date.now() - t0, 'ms')
    const settle = (spp = 24, ms = 12000) =>
      p
        .waitForFunction(n => plinth.app().stage.spp >= n, spp, { timeout: ms })
        .catch(() => console.log('not settled', p.url()))
    const x = { p, c, settle, shot: n => p.screenshot({ path: n }), out }
    if (steps && steps !== '-') await (await import(pathToFileURL(path.resolve(steps)).href)).default(x)
    else {
      await settle()
      await p.waitForTimeout(500)
    }
    await p.screenshot({ path: out })
  },
  { seconds: +(process.env.S ?? 55), size: { width, height }, profile: 'app' }
)
