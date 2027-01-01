// Shared launcher: real Chrome, discrete GPU, persistent profile (keeps the shader cache), and a hard deadline that always closes the browser.
import { chromium } from 'playwright-core'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { findBrowser } from '../../bin/lib/host.mjs'
// A hung shader can outlive its browser and starve the GPU, so clear our own leftovers (matched by this project's profile path) first.
export function reap() {
  if (process.platform !== 'win32') return
  try {
    execFileSync(
      'powershell',
      [
        '-NoProfile',
        '-Command',
        `Get-CimInstance Win32_Process -Filter "name='chrome.exe'" | Where-Object { $_.CommandLine -match 'chrome-(dev|compile|app)' -and $_.CommandLine -match '${path.basename(process.cwd())}' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`,
      ],
      { stdio: 'ignore', timeout: 15000 }
    )
  } catch {}
}
export async function withPage(fn, { seconds = 55, args = [], size, profile = 'dev' } = {}) {
  reap()
  const c = await chromium.launchPersistentContext(path.resolve('.cache/chrome-' + profile), {
    executablePath: findBrowser(),
    headless: true,
    viewport: size ?? { width: 1440, height: 900 },
    args: ['--enable-unsafe-webgpu', '--force-high-performance-gpu', ...args],
  })
  let t
  const stop = async () => {
    clearTimeout(t)
    await Promise.race([c.close(), new Promise(r => setTimeout(r, 4000))])
  }
  const p = c.pages()[0] ?? (await c.newPage())
  p.on('pageerror', e => console.log('PAGEERR', e.message.slice(0, 1500)))
  p.on('console', m => {
    const s = m.text()
    if (!/404|\[vite\]|React DevTools/.test(s) && (['error', 'warning'].includes(m.type()) || s.startsWith('lap')))
      console.log(m.type() === 'log' ? '' : m.type(), s.slice(0, 1500))
  })
  try {
    await Promise.race([
      fn(p, c),
      new Promise((_, x) => {
        t = setTimeout(() => x(new Error(`deadline ${seconds}s`)), seconds * 1000)
      }),
    ])
  } catch (e) {
    console.log('FAIL', String(e.message).slice(0, 3000))
    process.exitCode = 1
  } finally {
    await stop()
  }
  reap()
  process.exit()
}
