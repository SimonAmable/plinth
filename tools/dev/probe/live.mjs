// what does this Chrome's HTML-in-canvas support? iframe content, shadow roots, speed
import { chromium } from 'playwright-core'
const b = await chromium.launch({ channel: 'chrome', headless: true, args: process.argv.slice(2) }),
  p = await b.newPage({ viewport: { width: 1280, height: 800 } })
p.on('console', m => console.log('log', m.text()))
p.on('pageerror', e => console.log('ERR', e.message))
await p.route('**/probe', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }))
await p.goto('http://localhost:5199/probe')
const r = await p.evaluate(async () => {
  const out = {
    api: ['drawElementImage', 'drawElement'].filter(k => k in CanvasRenderingContext2D.prototype),
    p2: Object.getOwnPropertyNames(HTMLCanvasElement.prototype).filter(k => /layout|paint|element/i.test(k)),
    gpu: Object.getOwnPropertyNames(GPUQueue.prototype),
  }
  const c = document.createElement('canvas')
  c.width = 800
  c.height = 500
  c.setAttribute('content', 'drawable')
  c.style.cssText = 'width:800px;height:500px'
  document.body.append(c)
  const px = (g, x, y) => [...g.getImageData(x, y, 1, 1).data].join()
  const raf = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
  const g = c.getContext('2d')
  const tryIt = async (name, el, x = 20, y = 20) => {
    el.setAttribute('drawable', '')
    c.replaceChildren(el)
    if (el.tagName === 'IFRAME') await new Promise(r => (el.onload = r))
    await raf()
    g.clearRect(0, 0, 800, 500)
    try {
      const t = performance.now()
      const m = g.drawElementImage(el, 0, 0)
      out[name] = [px(g, x, y), (performance.now() - t).toFixed(1) + 'ms', String(m)]
    } catch (e) {
      out[name] = e.message
    }
  }
  const d = document.createElement('div')
  d.style.cssText = 'width:400px;height:300px;background:rgb(200,10,10)'
  d.textContent = 'x'
  await tryIt('div', d)
  const s = document.createElement('div')
  s.style.cssText = 'width:400px;height:300px'
  s.attachShadow({ mode: 'open' }).innerHTML = '<style>div{background:rgb(10,200,10);height:300px}</style><div>hi</div>'
  await tryIt('shadow', s)
  const f = document.createElement('iframe')
  f.srcdoc = '<body style="margin:0;background:rgb(10,10,200)">hello</body>'
  f.style.cssText = 'width:400px;height:300px;border:0'
  await tryIt('iframe srcdoc', f)
  const f2 = document.createElement('iframe')
  f2.setAttribute('sandbox', 'allow-scripts')
  f2.srcdoc = '<body style="margin:0;background:rgb(200,10,200)">hello</body>'
  f2.style.cssText = 'width:400px;height:300px;border:0'
  await tryIt('iframe sandbox', f2)
  // frame-stepping an iframe: seek its animations, redraw, read a pixel back; and drawing at 3x
  const f3 = document.createElement('iframe')
  f3.srcdoc =
    '<style>body{margin:0}@keyframes a{to{transform:translateX(300px)}}div{width:100px;height:300px;background:#0f0;animation:a 1s linear both;filter:blur(1px)}p{backdrop-filter:blur(4px)}</style><div></div><p>text</p>'
  f3.style.cssText = 'width:400px;height:300px;border:0'
  c.width = 1200
  c.height = 900
  c.style.cssText = 'width:400px;height:300px;position:fixed;left:0;top:0'
  f3.setAttribute('drawable', '')
  c.replaceChildren(f3)
  await new Promise(r => (f3.onload = r))
  await raf()
  const step = async (ms, how) => {
    for (const a of f3.contentDocument.getAnimations({ subtree: true })) {
      a.pause()
      a.currentTime = ms
    }
    if (how === 'paint')
      await new Promise(r => {
        c.onpaint = r
        c.requestPaint()
      })
    else if (how === 'raf') await new Promise(r => requestAnimationFrame(r))
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, 1200, 900)
    g.drawElementImage(f3, 0, 0, 1200, 900)
    let l = 0
    const d = g.getImageData(0, 150, 1200, 1).data
    for (let i = 0; i < 1200; i++)
      if (d[i * 4 + 1] > 200 && d[i * 4 + 3] > 200) {
        l = i
        break
      }
    return l
  }
  for (const how of ['none', 'paint', 'raf']) {
    const t = performance.now(),
      o = []
    for (const m of [0, 250, 500, 750, 100]) o.push(await step(m, how))
    out['step ' + how] = o.join() + '  ' + ((performance.now() - t) / 5).toFixed(1) + 'ms'
  }
  return out
})
console.log(JSON.stringify(r, null, 1))
await b.close()
