import { chromium } from 'playwright-core'
import { findBrowser } from '../../bin/lib/host.mjs'
const b = await chromium.launch({
  executablePath: findBrowser(),
  headless: true,
  args: ['--enable-unsafe-webgpu', '--force-high-performance-gpu', '--enable-gpu', '--use-angle=d3d11'],
})
const p = await b.newPage()
await p.route('**/*', r => r.fulfill({ contentType: 'text/html', body: '<p>x' }))
await p.goto('http://localhost:1/')
console.log(
  await p.evaluate(async () => {
    const o = {}
    for (const pw of ['high-performance', 'low-power']) {
      const a = await navigator.gpu?.requestAdapter({ powerPreference: pw })
      o[pw] = a
        ? {
            i: a.info.vendor + ' ' + a.info.architecture + ' ' + a.info.description,
            f: [...a.features].join(','),
            sb: a.limits.maxStorageBufferBindingSize,
            wg: a.limits.maxComputeInvocationsPerWorkgroup,
            nsb: a.limits.maxStorageBuffersPerShaderStage,
          }
        : null
    }
    const c = async (codec, extra = {}) => {
      try {
        return (await VideoEncoder.isConfigSupported({ codec, width: 1920, height: 1080, bitrate: 2e7, ...extra }))
          .supported
      } catch (e) {
        return String(e)
      }
    }
    o.enc = {
      avc: await c('avc1.640034'),
      hevc: await c('hvc1.1.6.L153.B0'),
      vp9: await c('vp09.00.51.08'),
      av1: await c('av01.0.12M.08'),
      vp9a: await c('vp09.00.51.08', { alpha: 'keep' }),
      avc4k: await c('avc1.640034', { width: 3840, height: 2160 }),
    }
    return JSON.stringify(o, null, 1)
  })
)
await b.close()
