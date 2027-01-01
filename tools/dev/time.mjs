// node tools/dev/time.mjs [template,template] [seconds]   `code` is two devices running live React. How long a 1080p30 MP4 takes on this computer, and where the time goes. Uses the built app
import { preview } from 'vite'
import { withPage } from './chrome.mjs'
const [list = 'hero,launch', secs = '5'] = process.argv.slice(2)
const s = await preview({ preview: { port: 5198, host: '127.0.0.1' }, logLevel: 'error' })
await withPage(
  async p => {
    for (const id of list.split(',')) {
      await p.goto('http://127.0.0.1:5198/?template=' + (id === 'code' ? 'hero' : id))
      await p.waitForFunction('window.plinth?.stage?.ready && window.plinth.ready', null, { timeout: 30000 })
      if (id === 'code')
        await p.evaluate(async () => {
          const page = `export default ({ t }) => <main style={{ padding: 60, font: '28px sans-serif', background: '#101418', color: '#fff', height: '100vh' }}><h1>Revenue {(t * 1000) | 0}</h1><div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 20 }}>{Array.from({ length: 12 }, (_, i) => <div key={i} style={{ background: 'linear-gradient(#26313c,#1a2129)', borderRadius: 24, padding: 30, boxShadow: '0 10px 30px #0008', transform: 'translateY(' + Math.sin(t * 2 + i) * 12 + 'px)' }}>Card {i}<b style={{ display: 'block' }}>{(t * i * 9).toFixed(1)}</b></div>)}</div></main>`
          await plinth.agent.call('make_film', {
            film: {
              name: 'Code',
              size: '1920x1080',
              cast: {
                a: { device: 'macbook', screen: 'a.jsx' },
                b: { device: 'iphone', screen: 'b.jsx', at: [22, 0, 10] },
              },
              shots: [{ seconds: 5, camera: [{ look: 'a', angle: [20, 5] }, { angle: [0, 5] }] }],
            },
            files: { 'a.jsx': page, 'b.jsx': page },
          })
        })
      await p.waitForTimeout(800)
      const r = await p.evaluate(async secs => {
        const S = plinth.stage,
          job = {
            kind: 'video',
            w: 1920,
            h: 1080,
            engine: 'realtime',
            spp: 32,
            transparent: false,
            still: 'png',
            video: 'mp4',
            fps: 30,
            from: 0,
            to: secs,
            bitrate: 12,
            blur: true,
            audio: false,
            time: 0,
          },
          run = async to => {
            const a = performance.now(),
              b = await plinth.runJob({ ...job, to })
            return [performance.now() - a, b.size]
          }
        await run(0.2) // shaders warm
        const [ms, size] = await run(secs)
        // the same again with a wait after each step, so graphics time lands on the step that caused it
        const T = {},
          gl = S.rt.gl.getContext(),
          px = new Uint8Array(4),
          wrap = (o, k, name, sync) => {
            const f = o[k]
            o[k] = function (...a) {
              const t = performance.now(),
                r = f.apply(this, a),
                end = () => {
                  if (sync) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
                  T[name] = (T[name] ?? 0) + performance.now() - t
                }
              if (r?.then) return r.then(v => (end(), v))
              end()
              return r
            }
            return () => (o[k] = f)
          },
          undo = [wrap(S.screens, 'update', 'screens'), wrap(S.rt, 'render', 'picture', true)]
        const n = 45,
          [slow] = await run(n / 30)
        undo.forEach(f => f())
        const dbg = gl.getExtension('WEBGL_debug_renderer_info')
        return {
          gpu: gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL),
          secs: +(ms / 1000).toFixed(2),
          perFrame: +(ms / secs / 30).toFixed(1),
          kb: size >> 10,
          split: Object.fromEntries(
            [...Object.entries(T), ['rest', slow - Object.values(T).reduce((a, b) => a + b, 0)]].map(([k, v]) => [
              k,
              +(v / n).toFixed(1),
            ])
          ),
        }
      }, +secs)
      console.log(id, JSON.stringify(r))
    }
  },
  { seconds: 110, profile: 'app', args: process.env.NATIVE ? ['--enable-blink-features=CanvasDrawElement'] : [] }
)
