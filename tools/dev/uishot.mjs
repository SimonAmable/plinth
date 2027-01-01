// node tools/dev/uishot.mjs out/dir [steps.mjs] [WxH]   the built interface in a software-rendered browser, for looking at layout while the graphics card is busy
import path from 'node:path'
import fs from 'node:fs'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { findBrowser } from '../../bin/lib/host.mjs'
const [dir = 'out/ui', steps, size = '1440x900'] = process.argv.slice(2),
  [width, height] = size.split('x').map(Number)
fs.mkdirSync(dir, { recursive: true })
const s = await preview({ preview: { port: +(process.env.PORT ?? 5197), host: '127.0.0.1' }, logLevel: 'error' })
const c = await chromium.launchPersistentContext(path.resolve('.cache/ui-only' + (process.env.PART ?? '')), {
  executablePath: findBrowser(),
  headless: true,
  viewport: { width, height },
  colorScheme: process.env.DARK ? 'dark' : 'light',
  args: ['--use-angle=swiftshader', '--disable-features=WebGPU', '--enable-unsafe-swiftshader'],
})
const p = c.pages()[0]
p.on('pageerror', e => console.log('PAGEERR', e.message.slice(0, 800)))
p.on('console', m => {
  if (m.type() === 'error') console.log('error', m.text().slice(0, 300))
})
await p.addInitScript(() => {
  const P = WebGL2RenderingContext.prototype
  for (const k of Object.getOwnPropertyNames(P))
    if (/^(draw|clear$|blit|generateMip|texImage|texSubImage|bufferData$|readPixels)/.test(k)) {
      const d = Object.getOwnPropertyDescriptor(P, k)
      if (typeof d.value === 'function') P[k] = () => {}
    }
  addEventListener('DOMContentLoaded', () => {
    const st = document.createElement('style')
    st.textContent = '.frame{background:url(/thumbs/t-hero.webp) center/cover}.frame canvas{opacity:0!important}'
    document.head.append(st)
  })
})
const end = setTimeout(() => {
  console.log('deadline')
  process.exit(1)
}, 70000)
try {
  await p.goto(`http://127.0.0.1:${process.env.PORT ?? 5197}/` + (process.env.Q ?? '?template=hero'))
  await p.waitForFunction('window.plinth?.ready', null, { timeout: 30000 })
  await p.waitForTimeout(700)
  const shot = n => p.screenshot({ path: path.join(dir, n + '.png') })
  if (steps) await (await import(pathToFileURL(path.resolve(steps)).href)).default({ p, shot })
  else await shot('app')
} catch (e) {
  process.exitCode = 1
  console.log('FAIL', e.message.slice(0, 1200))
  await p.screenshot({ path: path.join(dir, 'fail.png') }).catch(() => 0)
} finally {
  clearTimeout(end)
  await c.close()
  await s.close?.()
  process.exit()
}
