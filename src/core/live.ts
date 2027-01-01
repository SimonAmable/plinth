import { installClock } from './clock.js'
import { helpers } from './motion'
/** Code as screen content. An HTML page or a React component runs in a frame with a controlled clock and is drawn onto the display at any moment asked for. */
export const LIVE_NATIVE =
  typeof CanvasRenderingContext2D !== 'undefined' && 'drawElementImage' in CanvasRenderingContext2D.prototype
export type Lang = 'html' | 'jsx'
export const langOf = (name: string, src: string): Lang =>
  /\.(jsx|tsx|js|ts)$/i.test(name) ? 'jsx' : /\.html?$/i.test(name) ? 'html' : /^\s*</.test(src) ? 'html' : 'jsx'
/** What the page asks for: `<meta name="viewport" content="width=1280">` and `<meta name="duration" content="8">`, or `export const width = 1280` in a component. */
export function codeHints(src: string): { width?: number; duration?: number } {
  const w =
      /name=["']viewport["'][^>]*content=["'][^"']*width=(\d+)/i.exec(src) ??
      /export\s+const\s+width\s*=\s*(\d+)/.exec(src),
    d =
      /name=["']duration["'][^>]*content=["']([\d.]+)/i.exec(src) ??
      /export\s+const\s+duration\s*=\s*([\d.]+)/.exec(src)
  return { width: w ? +w[1] : undefined, duration: d ? +d[1] : undefined }
}
const clock = `(${installClock.toString()})`
export class LivePage {
  error = ''
  last: (HTMLCanvasElement & { ver?: number }) | null = null
  private frame!: HTMLIFrameElement
  private c: HTMLCanvasElement & { ver?: number }
  private g: CanvasRenderingContext2D
  private ready: Promise<void>
  private render?: (t: number) => void
  private at = NaN
  private scale = 0
  private queue: Promise<unknown> = Promise.resolve()
  private wins = new WeakSet<object>()
  constructor(
    private src: string,
    private lang: Lang,
    public w: number,
    public h: number,
    private props: Record<string, unknown> = {}
  ) {
    this.c = document.createElement('canvas')
    this.c.setAttribute('content', 'drawable')
    this.c.style.cssText = `position:fixed;left:0;top:0;width:${w}px;height:${h}px;z-index:-1;pointer-events:none`
    this.c.inert = true
    this.c.setAttribute('aria-hidden', 'true')
    document.body.append(this.c)
    this.g = this.c.getContext('2d')!
    this.ready = this.load()
  }
  private async load() {
    this.at = NaN
    this.error = ''
    const f = document.createElement('iframe')
    f.setAttribute('drawable', '')
    f.style.cssText = `width:${this.w}px;height:${this.h}px;border:0;display:block;color-scheme:normal`
    f.tabIndex = -1
    f.title = 'Screen content'
    const boot =
        `<script>${clock}(${JSON.stringify({ props: this.props }).replace(/</g, '\\u003c')});addEventListener('error',e=>{window.__err=String(e.message||e)});addEventListener('unhandledrejection',e=>{window.__err=String(e.reason&&e.reason.message||e.reason)})</scr` +
        'ipt>',
      tail = this.lang === 'jsx' || /tailwindcss/i.test(this.src) ? `<script>${await tailwind()}</scr` + 'ipt>' : ''
    const html =
      this.lang === 'html'
        ? inject(this.src.replace(/<script[^>]+(tailwindcss)[^>]*><\/script>/gi, ''), boot + tail)
        : `<!doctype html><html><head><meta charset="utf-8">${boot}<style>html,body,#root{margin:0;height:100%;overflow:hidden}</style><style type="text/tailwindcss">@import "tailwindcss";</style>${tail}</head><body><div id="root"></div></body></html>`
    const loaded = new Promise<void>(r => {
      f.onload = () => r()
      setTimeout(r, 15000)
    })
    f.srcdoc = html
    this.c.replaceChildren(f)
    this.frame = f
    await Promise.resolve()
    await loaded
    const win = f.contentWindow as any
    Object.assign(win.plinth ?? {}, helpers)
    this.render = undefined
    if (this.lang === 'jsx')
      try {
        this.render = await mount(this.src, win, this.w, this.h, this.props)
      } catch (e) {
        this.error = (e as Error).message
        win.document.body.innerHTML = `<pre style="font:16px/1.5 monospace;color:#fff;background:#7a1420;margin:0;height:100%;padding:32px;white-space:pre-wrap;box-sizing:border-box">${this.error.replace(/</g, '&lt;')}</pre>`
      }
    this.render?.(0)
    await Promise.all([...win.document.fonts].map((q: FontFace) => q.load().catch(() => 0)))
    await win.__plinth?.settle()
    await new Promise(r => setTimeout(r, tail ? 60 : 0))
    if (win.__err) this.error = win.__err
    this.wins.add(win)
  }
  /** Page at time t. `exact` waits for it; otherwise the last drawn picture comes back while the new one is prepared. */
  at_(
    t: number,
    px: number,
    exact: boolean,
    onDone?: () => void
  ): Promise<HTMLCanvasElement | null> | HTMLCanvasElement | null {
    const k = Math.min(4096 / Math.max(this.w, this.h), px / this.w)
    if (this.last && Math.abs(t - this.at) < 1e-5 && Math.abs(k - this.scale) < 1e-3) return this.last
    if (!exact) {
      if (!this.busy) {
        this.busy = true
        void this.paint(t, k, false).finally(() => {
          this.busy = false
          onDone?.()
        })
      }
      return this.last
    }
    return this.paint(t, k, true)
  }
  private busy = false
  private jobs = 0
  /** Nothing is being loaded or drawn, so it can be thrown away. */
  get idle() {
    return !this.jobs
  }
  private paint(t: number, k: number, exact: boolean): Promise<HTMLCanvasElement | null> {
    const go = async () => {
      await this.ready
      if (Math.abs(t - this.at) < 1e-5 && Math.abs(k - this.scale) < 1e-3) return this.last
      let win = this.frame.contentWindow as any
      if (!(await win.__plinth.seek(t, exact))) {
        this.ready = this.load()
        await this.ready
        win = this.frame.contentWindow as any
        await win.__plinth.seek(t, exact)
      }
      try {
        this.render?.(t)
      } catch (e) {
        this.error = (e as Error).message
      }
      if (win.__err) this.error = win.__err
      if (this.lang === 'jsx') await new Promise(r => setTimeout(r, 0))
      await win.__plinth.settle()
      const W = Math.round(this.w * k),
        H = Math.round(this.h * k)
      if (this.c.width !== W || this.c.height !== H) {
        this.c.width = W
        this.c.height = H
      }
      if (LIVE_NATIVE) {
        const c = this.c as any
        await new Promise<void>(r => {
          const done = () => {
            c.onpaint = null
            r()
          }
          c.onpaint = done
          c.requestPaint()
          setTimeout(done, 250)
        })
        this.g.setTransform(1, 0, 0, 1, 0, 0)
        this.g.clearRect(0, 0, W, H)
        try {
          ;(this.g as any).drawElementImage(this.frame, 0, 0, W, H)
        } catch {
          // the browser has not painted the frame yet, as in a hidden window
          await foreign(this.frame, this.g, W, H, this.w, this.h)
        }
      } else await foreign(this.frame, this.g, W, H, this.w, this.h)
      this.at = t
      this.scale = k
      this.c.ver = (this.c.ver ?? 0) + 1
      return (this.last = this.c)
    }
    this.jobs++
    const p = this.queue.then(go, go).finally(() => void this.jobs--)
    this.queue = p.catch(() => {})
    return p
  }
  dispose() {
    this.c.remove()
  }
}
const inject = (html: string, head: string) =>
  /<head[^>]*>/i.test(html)
    ? html.replace(/<head[^>]*>/i, m => m + head)
    : /<html[^>]*>/i.test(html)
      ? html.replace(/<html[^>]*>/i, m => m + '<head>' + head + '</head>')
      : `<!doctype html><head>${head}</head>${html}`
let tw: Promise<string> | undefined
const tailwind = () =>
  (tw ??= import('@tailwindcss/browser?raw').then(m => (m.default as string).replace(/<\/script/gi, '<\\/script')))
const compiled = new Map<string, string>()
/** Compiles a component and returns a function that renders it for a moment in time. */
async function mount(src: string, win: any, w: number, h: number, props: Record<string, unknown>) {
  const [{ transform }, React, jsxr, { createRoot }, { flushSync }] = await Promise.all([
    import('sucrase'),
    import('react'),
    import('react/jsx-runtime'),
    import('react-dom/client'),
    import('react-dom'),
  ])
  let code = compiled.get(src)
  if (!code) {
    code = transform(src, {
      transforms: ['typescript', 'jsx', 'imports'],
      jsxRuntime: 'classic',
      production: true,
    }).code
    if (compiled.size > 7) compiled.delete(compiled.keys().next().value!)
    compiled.set(src, code)
  }
  const mods: Record<string, unknown> = {
    react: { ...React, default: (React as any).default ?? React, __esModule: true },
    'react/jsx-runtime': jsxr,
    plinth: { ...helpers, __esModule: true },
  }
  const need = (n: string) => {
      if (n in mods) return mods[n]
      throw new Error(
        `Cannot import "${n}". A component can import "react" and "plinth". For other packages, build the page yourself and use the HTML file.`
      )
    },
    module = { exports: {} as any }
  win.Function('React', 'require', 'module', 'exports', code)(mods.react, need, module, module.exports)
  const sheet = module.exports.__css as string | undefined // styles the packer found next to the component
  if (sheet) {
    const st = win.document.createElement('style')
    if (/@import\s+["']tailwindcss|@apply|@theme/.test(sheet)) st.type = 'text/tailwindcss'
    st.textContent = sheet
    win.document.head.append(st)
  }
  const C = module.exports.default ?? Object.values(module.exports).find(v => typeof v === 'function')
  if (typeof C !== 'function')
    throw new Error('The file has to export a component: export default function Screen({ t }) { … }')
  const root = createRoot(win.document.getElementById('root'), {
    onUncaughtError: e => {
      win.__err = String((e as Error)?.message ?? e)
    },
  })
  return (t: number) => flushSync(() => root.render((React as any).createElement(C, { t, w, h, props, ...props })))
}
/** For browsers without HTML-in-canvas: freeze the page into an SVG and draw that. Fonts and pictures have to be reachable. */
async function foreign(f: HTMLIFrameElement, g: CanvasRenderingContext2D, W: number, H: number, w: number, h: number) {
  const d = f.contentDocument!,
    root = d.documentElement.cloneNode(true) as HTMLElement,
    live = [...d.documentElement.querySelectorAll<HTMLElement>('*')],
    copy = [...root.querySelectorAll<HTMLElement>('*')],
    data = async (u: string) => {
      try {
        const b = await (await fetch(u)).blob()
        return await new Promise<string>(r => {
          const q = new FileReader()
          q.onload = () => r(String(q.result))
          q.readAsDataURL(b)
        })
      } catch {
        return ''
      }
    }
  for (const a of (d as any).getAnimations({ subtree: true }) as Animation[]) {
    const e = a.effect as KeyframeEffect | null,
      i = e?.target ? live.indexOf(e.target as HTMLElement) : -1
    if (i < 0 || !e) continue
    const cs = d.defaultView!.getComputedStyle(e.target!)
    for (const k of e.getKeyframes())
      for (const p in k)
        if (!/^(offset|computedOffset|easing|composite)$/.test(p)) (copy[i].style as any)[p] = (cs as any)[p]
    copy[i].style.animation = 'none'
    copy[i].style.transition = 'none'
  }
  for (let i = 0; i < live.length; i++) {
    const e = live[i],
      c = copy[i]
    if (e.tagName === 'IMG') {
      c.setAttribute('src', await data((e as HTMLImageElement).currentSrc))
      c.removeAttribute('srcset')
    } else if (e.tagName === 'CANVAS' || e.tagName === 'VIDEO') {
      const q = document.createElement('canvas'),
        v = e as any
      q.width = v.videoWidth || v.width
      q.height = v.videoHeight || v.height
      q.getContext('2d')!.drawImage(v, 0, 0)
      const m = d.createElement('img')
      m.src = q.toDataURL()
      m.className = e.className
      m.style.cssText = e.style.cssText
      c.replaceWith(m)
    } else if (e.tagName === 'INPUT') c.setAttribute('value', (e as HTMLInputElement).value)
  }
  root.querySelectorAll('script,link').forEach(e => e.remove())
  const css = [...d.styleSheets]
      .map(s => {
        try {
          return [...s.cssRules].map(r => r.cssText).join('\n')
        } catch {
          return ''
        }
      })
      .join('\n'),
    st = d.createElement('style')
  st.textContent = css
  root.querySelector('head')!.replaceChildren(st)
  root.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${w} ${h}"><foreignObject width="${w}" height="${h}">${new XMLSerializer().serializeToString(root)}</foreignObject></svg>`,
    im = new Image()
  im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
  await im.decode()
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.clearRect(0, 0, W, H)
  g.drawImage(im, 0, 0, W, H)
}
