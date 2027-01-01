// times each GPU pipeline; optional kernel cuts help find what the driver compiler chokes on
import { withPage } from './chrome.mjs'
await withPage(
  async p => {
    p.on('console', m => console.log(m.text().slice(0, 600)))
    await p.goto((process.env.BASE ?? 'http://127.0.0.1:5199') + '/lab.html')
    await p.waitForFunction('window.ready')
    await p.evaluate(async () => {
      const K = await import('/src/engine/pt/kernel.wgsl.ts'),
        P = await import('/src/engine/pt/post.wgsl.ts'),
        ad = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }),
        d = await ad.requestDevice()
      const T = async (n, f) => {
        const t = performance.now()
        let e = ''
        try {
          await f()
        } catch (x) {
          e = x.message.slice(0, 400)
        }
        console.log(n, (performance.now() - t).toFixed(0) + 'ms', e)
      }
      const cs = (code, n) =>
        T(n, () =>
          d.createComputePipelineAsync({
            layout: 'auto',
            compute: { module: d.createShaderModule({ code }), entryPoint: 'main' },
          })
        )
      const fs = (code, ep) =>
        T(ep, () => {
          const m = d.createShaderModule({ code })
          return d.createRenderPipelineAsync({
            layout: 'auto',
            vertex: { module: m, entryPoint: 'vs' },
            fragment: { module: m, entryPoint: ep, targets: [{ format: 'rgba16float' }] },
          })
        })
      await cs(P.resolveWGSL, 'resolve')
      await fs(P.compositeWGSL, 'fs')
      await fs(P.bloomWGSL, 'down')
      await fs(P.finalWGSL, 'fs')
      const k = K.kernelWGSL
      const v = {
        noGobo: k.replace('if (L.gobo.x > 0.0) {', 'if (false) {'),
        noFinish: k.replace('} else if (m.finish > 0u) {', '} else if (false) {'),
        noTrace: k.replace(/if \(blas\([^\n]*return h; \}/, ''),
        noOwen: k.replace(/fn owen\([^\n]*/, 'fn owen(x: u32, s: u32) -> u32 { return x ^ s; }'),
        full: k,
      }
      for (const n of Object.keys(v)) await cs(v[n], n)
    })
  },
  { profile: 'compile' + Date.now() }
)
