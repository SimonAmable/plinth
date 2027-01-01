/** What a display shows before anything is put on it: a glass lock screen that opens onto a home screen, a desktop, a watch face and a page. All drawn here, so nothing belongs to anyone else. */
type G = OffscreenCanvasRenderingContext2D
const F = (s: number, w = 500) => `${w} ${s}px "Inter Variable","Segoe UI",sans-serif`
/** Outlines from Lucide (ISC), on a 24 unit grid. */
const GLYPH = {
  torch:
    'M12 13v1M17 2a1 1 0 0 1 1 1v4a3 3 0 0 1-.6 1.8l-.6.8A4 4 0 0 0 16 12v8a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2v-8a4 4 0 0 0-.8-2.4l-.6-.8A3 3 0 0 1 6 7V3a1 1 0 0 1 1-1zM6 6h12',
  camera:
    'M13.997 4a2 2 0 0 1 1.76 1.05l.486.9A2 2 0 0 0 18.003 7H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1.997a2 2 0 0 0 1.759-1.048l.489-.904A2 2 0 0 1 10.004 4zM15 13a3 3 0 1 1-6 0a3 3 0 1 1 6 0',
  phone:
    'M13.832 16.568a1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 6.392 6.384',
  chat: 'M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719',
  map: 'M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0zM15 5.764v15M9 3.236v15',
  mail: 'm22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
  photo:
    'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM11 9a2 2 0 1 1-4 0a2 2 0 1 1 4 0M21 15l-3.086-3.086a2 2 0 0 0-2.828 0L6 21',
  gear: 'M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915M15 12a3 3 0 1 1-6 0a3 3 0 1 1 6 0',
  clock: 'M22 12a10 10 0 1 1-20 0a10 10 0 1 1 20 0M12 6v6l4 2',
  heart:
    'M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5',
  folder:
    'M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z',
  compass:
    'M22 12a10 10 0 1 1-20 0a10 10 0 1 1 20 0M16.24 7.76l-1.804 5.411a2 2 0 0 1-1.265 1.265L7.76 16.24l1.804-5.411a2 2 0 0 1 1.265-1.265z',
  cloud:
    'M12 2v2M4.93 4.93l1.41 1.41M20 12h2M19.07 4.93l-1.41 1.41M15.947 12.65a4 4 0 0 0-5.925-4.128M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6',
}
type Glyph = keyof typeof GLYPH
function glyph(g: G, n: Glyph, cx: number, cy: number, s: number, col = '#fff', w = 1.9) {
  g.save()
  g.translate(cx - s / 2, cy - s / 2)
  g.scale(s / 24, s / 24)
  g.strokeStyle = col
  g.lineWidth = w
  g.lineCap = g.lineJoin = 'round'
  g.stroke(new Path2D(GLYPH[n]))
  g.restore()
}
/** Folds of blue glass, and the same picture blurred for panels to look through. Kept, because every panel asks for it. */
const walls = new Map<string, [OffscreenCanvas, OffscreenCanvas]>()
export interface Skin {
  key: string
  draw(w: number, h: number): CanvasImageSource & { width: number; height: number }
}
let skin: Skin | null = null
/** Draws with another picture behind everything: desktop, lock screen and the glass on top of them. */
export function wearing(s: Skin | null, f: () => void) {
  skin = s
  try {
    f()
  } finally {
    skin = null
  }
}
function wall(W: number, H: number) {
  const k = W + 'x' + H + (skin?.key ?? '')
  let r = walls.get(k)
  if (r) return r
  const c = new OffscreenCanvas(W, H),
    g = c.getContext('2d')!,
    m = Math.hypot(W, H),
    a = g.createLinearGradient(0, 0, W * 0.5, H),
    own = skin?.draw(W, H)
  a.addColorStop(0, '#0a2463')
  a.addColorStop(0.45, '#1f63d6')
  a.addColorStop(0.8, '#6fb9f5')
  a.addColorStop(1, '#d5ecfb')
  g.fillStyle = a
  g.fillRect(0, 0, W, H)
  // each fold is a wide disc: bright along its rim, clear towards its middle
  if (own) {
    const s = Math.max(W / own.width, H / own.height)
    g.imageSmoothingQuality = 'high'
    g.drawImage(own, (W - own.width * s) / 2, (H - own.height * s) / 2, own.width * s, own.height * s)
  }
  for (const [x, y, rad, lit, dark] of own
    ? []
    : [
        [1.15, 0.3, 0.5, 0.34, 0.3],
        [-0.15, 0.62, 0.46, 0.4, 0.26],
        [1.05, 0.86, 0.44, 0.5, 0.2],
        [0.12, 1.12, 0.4, 0.62, 0.16],
      ]) {
    const cx = x * W,
      cy = y * H,
      R = rad * m,
      f = g.createRadialGradient(cx, cy, R * 0.45, cx, cy, R)
    f.addColorStop(0, 'rgba(150,215,255,0)')
    f.addColorStop(0.75, `rgba(150,210,255,${lit * 0.35})`)
    f.addColorStop(0.985, `rgba(214,240,255,${lit})`)
    f.addColorStop(1, `rgba(255,255,255,${Math.min(1, lit * 1.5)})`)
    g.save()
    g.shadowColor = `rgba(4,20,80,${dark})`
    g.shadowBlur = m * 0.05
    g.fillStyle = f
    g.beginPath()
    g.arc(cx, cy, R, 0, 7)
    g.fill()
    g.restore()
  }
  const b = new OffscreenCanvas(W, H),
    q = b.getContext('2d')!,
    e = m * 0.02
  q.filter = `blur(${e}px) saturate(1.25)`
  q.drawImage(c, -e, -e, W + e * 2, H + e * 2)
  if (walls.size > 7) walls.delete(walls.keys().next().value!)
  walls.set(k, (r = [c, b]))
  return r
}
function glass(g: G, W: number, H: number, x: number, y: number, w: number, h: number, r: number, tint = 0.16) {
  const u = Math.min(W, H) / 400
  g.save()
  g.beginPath()
  g.roundRect(x, y, w, h, r)
  g.save()
  g.shadowColor = 'rgba(3,16,60,.22)'
  g.shadowBlur = 16 * u
  g.shadowOffsetY = 5 * u
  g.fillStyle = 'rgba(255,255,255,.1)'
  g.fill()
  g.restore()
  g.clip()
  g.drawImage(wall(W, H)[1], 0, 0)
  g.fillStyle = `rgba(255,255,255,${tint})`
  g.fillRect(x, y, w, h)
  const a = g.createLinearGradient(x, y, x + w * 0.5, y + h)
  a.addColorStop(0, 'rgba(255,255,255,.85)')
  a.addColorStop(0.4, 'rgba(255,255,255,.18)')
  a.addColorStop(0.65, 'rgba(255,255,255,.14)')
  a.addColorStop(1, 'rgba(255,255,255,.65)')
  g.strokeStyle = a
  g.lineWidth = 2 * u
  g.beginPath()
  g.roundRect(x, y, w, h, r)
  g.stroke()
  g.restore()
}
/** Clock digits cast in the same glass. */
function digits(g: G, s: string, x: number, y: number, size: number, tall = 1) {
  g.save()
  g.translate(x, y)
  g.scale(1, tall)
  g.textAlign = 'center'
  g.font = F(size, 560)
  g.letterSpacing = -size * 0.035 + 'px'
  const a = g.createLinearGradient(0, -size * 0.74, 0, 0)
  a.addColorStop(0, 'rgba(255,255,255,.95)')
  a.addColorStop(0.55, 'rgba(235,246,255,.66)')
  a.addColorStop(1, 'rgba(255,255,255,.86)')
  g.shadowColor = 'rgba(5,25,90,.22)'
  g.shadowBlur = size * 0.09
  g.fillStyle = a
  g.fillText(s, 0, 0)
  g.letterSpacing = '0px'
  g.restore()
}
/** Reception, Wi-Fi and battery, starting at x. */
function signal(g: G, x: number, y: number, u: number) {
  g.fillStyle = g.strokeStyle = '#fff'
  for (let i = 0; i < 4; i++) {
    g.beginPath()
    g.roundRect(x + i * 5 * u, y - (4 + i * 2.7) * u, 3.3 * u, (4 + i * 2.7) * u, 1 * u)
    g.fill()
  }
  g.lineWidth = 2.1 * u
  g.lineCap = 'butt'
  for (const r of [4.6, 8.4, 12]) {
    g.beginPath()
    g.arc(x + 33 * u, y, r * u, -Math.PI * 0.75, -Math.PI * 0.25)
    g.stroke()
  }
  g.beginPath()
  g.arc(x + 33 * u, y - 1.2 * u, 1.6 * u, 0, 7)
  g.fill()
  g.lineWidth = 1.1 * u
  g.beginPath()
  g.roundRect(x + 50 * u, y - 12 * u, 24 * u, 12 * u, 3.8 * u)
  g.stroke()
  g.beginPath()
  g.roundRect(x + 52 * u, y - 10 * u, 17 * u, 8 * u, 2.2 * u)
  g.fill()
  g.beginPath()
  g.roundRect(x + 75.4 * u, y - 8 * u, 1.6 * u, 4 * u, 0.8 * u)
  g.fill()
}
const APPS: [Glyph, string, string, string][] = [
  ['camera', 'Camera', '#8b93a1', '#4d5563'],
  ['photo', 'Photos', '#ff9f6b', '#f0526e'],
  ['map', 'Maps', '#58d08b', '#1f9d6b'],
  ['clock', 'Clock', '#3a3f4b', '#14161c'],
  ['heart', 'Health', '#ff7d9c', '#ec3f6a'],
  ['folder', 'Files', '#63b7ff', '#2278ee'],
  ['cloud', 'Weather', '#6cc3ff', '#2c86e8'],
  ['gear', 'Settings', '#a4abb8', '#666e7c'],
  ['phone', 'Phone', '#62dd83', '#24b455'],
  ['compass', 'Browser', '#5fb4ff', '#1e6ff0'],
  ['chat', 'Messages', '#62dd83', '#24b455'],
  ['mail', 'Mail', '#5fb4ff', '#1e6ff0'],
]
function app(g: G, i: number, x: number, y: number, s: number) {
  const [n, , a, b] = APPS[i],
    f = g.createLinearGradient(0, y, 0, y + s)
  f.addColorStop(0, a)
  f.addColorStop(1, b)
  g.fillStyle = f
  g.beginPath()
  g.roundRect(x, y, s, s, s * 0.27)
  g.fill()
  g.strokeStyle = 'rgba(255,255,255,.35)'
  g.lineWidth = s * 0.018
  g.stroke()
  glyph(g, n, x + s / 2, y + s / 2, s * 0.54)
}
function calendar(g: G, W: number, H: number, x: number, y: number, s: number) {
  glass(g, W, H, x, y, s, s, s * 0.17)
  g.textAlign = 'left'
  g.fillStyle = '#fff'
  g.font = F(s * 0.1, 600)
  g.fillText('TUESDAY', x + s * 0.11, y + s * 0.19)
  g.font = F(s * 0.34, 420)
  g.fillText('12', x + s * 0.09, y + s * 0.51)
  g.fillStyle = 'rgba(255,255,255,.82)'
  g.font = F(s * 0.095, 500)
  g.fillText('No events today', x + s * 0.11, y + s * 0.87)
}
function weather(g: G, W: number, H: number, x: number, y: number, s: number) {
  glass(g, W, H, x, y, s, s, s * 0.17)
  g.textAlign = 'left'
  g.fillStyle = '#fff'
  g.font = F(s * 0.1, 600)
  g.fillText('Today', x + s * 0.11, y + s * 0.19)
  g.font = F(s * 0.34, 420)
  g.fillText('21°', x + s * 0.09, y + s * 0.51)
  glyph(g, 'cloud', x + s * 0.79, y + s * 0.19, s * 0.2)
  g.fillStyle = 'rgba(255,255,255,.82)'
  g.font = F(s * 0.095, 500)
  g.fillText('Mostly sunny', x + s * 0.11, y + s * 0.87)
}
function home(g: G, W: number, H: number, u: number, k: number) {
  g.save()
  g.globalAlpha = k
  g.translate(W / 2, H / 2)
  g.scale(1.14 - 0.14 * k, 1.14 - 0.14 * k)
  g.translate(-W / 2, -H / 2)
  const s = 62 * u,
    side = (W - 346 * u) / 2,
    gap = (346 * u - 4 * s) / 3,
    top = 78 * u,
    big = (346 * u - gap * 0.72) / 2
  calendar(g, W, H, side, top, big)
  weather(g, W, H, side + 346 * u - big, top, big)
  for (let i = 0; i < 8; i++) {
    const x = side + (i % 4) * (s + gap),
      y = top + big + (34 + Math.floor(i / 4) * 96) * u
    app(g, i, x, y, s)
    g.fillStyle = '#fff'
    g.textAlign = 'center'
    g.font = F(11.5 * u, 520)
    g.fillText(APPS[i][1], x + s / 2, y + s + 16 * u)
  }
  glass(g, W, H, side - 14 * u, H - 104 * u, 374 * u, 88 * u, 34 * u)
  for (let i = 0; i < 4; i++) app(g, 8 + i, side + i * (s + gap), H - 91 * u, s)
  g.restore()
}
/** `scroll` is the swipe up: 0 is locked, 1 is the home screen. */
function phone(g: G, W: number, H: number, scroll: number, tablet: boolean) {
  const u = tablet ? Math.min(W, H) / 760 : W / 402,
    k = Math.min(1, Math.max(0, scroll))
  g.drawImage(wall(W, H)[0], 0, 0)
  if (k > 0.45) home(g, W, H, tablet ? u * 1.35 : u, Math.min(1, (k - 0.45) * 2.2))
  if (k < 0.5) {
    g.save()
    g.globalAlpha = 1 - 4 * k * k
    g.translate(0, -k * H * 0.8)
    g.fillStyle = '#fff'
    g.textAlign = 'center'
    g.font = F(21 * u, 600)
    const y = tablet ? H * 0.12 : 116 * u
    g.fillText('Tuesday 12 May', W / 2, y)
    digits(g, '9:41', W / 2, y + 168 * u, 148 * u, 1.36)
    if (!tablet)
      for (const [n, x] of [
        ['torch', 76 * u],
        ['camera', W - 76 * u],
      ] as [Glyph, number][]) {
        glass(g, W, H, x - 30 * u, H - 104 * u, 60 * u, 60 * u, 30 * u)
        glyph(g, n, x, H - 74 * u, 26 * u)
      }
    g.restore()
  }
  signal(g, W - (tablet ? 100 : 104) * u, (tablet ? 30 : 38) * u, u)
  g.fillStyle = 'rgba(255,255,255,.95)'
  if (k > 0.5 && !tablet) {
    g.textAlign = 'center'
    g.font = F(17 * u, 620)
    g.fillText('9:41', 67 * u, 38 * u)
  }
  const bar = tablet ? 250 * u : W * 0.35
  g.beginPath()
  g.roundRect((W - bar) / 2, H - 12 * u, bar, 5 * u, 3 * u)
  g.fill()
}
function watch(g: G, W: number, H: number) {
  g.fillStyle = '#000'
  g.fillRect(0, 0, W, H)
  const u = W / 208,
    a = g.createLinearGradient(0, H * 0.2, W * 0.4, H)
  a.addColorStop(0, '#e2f3ff')
  a.addColorStop(0.5, '#6db8ff')
  a.addColorStop(1, '#1f63d6')
  g.textAlign = 'center'
  g.fillStyle = a
  g.font = F(112 * u, 600)
  g.letterSpacing = -5 * u + 'px'
  g.fillText('09', W / 2 - 2 * u, H * 0.53)
  g.fillText('41', W / 2 - 2 * u, H * 0.53 + 96 * u)
  g.letterSpacing = '0px'
  g.fillStyle = '#fff'
  g.font = F(16 * u, 600)
  g.fillText('TUE 12', W / 2, 32 * u)
}
/** Menu bar, two widgets and a dock. A browser window can sit on top. */
export function desktop(g: G, W: number, H: number, bare = false) {
  g.textBaseline = 'alphabetic'
  const u = W / 1512
  g.drawImage(wall(Math.round(W), Math.round(H))[0], 0, 0)
  g.fillStyle = '#fff'
  g.beginPath()
  g.arc(34 * u, 18 * u, 6.5 * u, 0, 7)
  g.fill()
  g.textAlign = 'left'
  let x = 58 * u
  ;['Desktop', 'File', 'Edit', 'View', 'Window', 'Help'].forEach((s, i) => {
    g.font = F(14 * u, i ? 480 : 680)
    g.fillText(s, x, 23 * u)
    x += g.measureText(s).width + 22 * u
  })
  g.textAlign = 'right'
  g.font = F(14 * u, 520)
  g.fillText('Tue 12 May  9:41', W - 24 * u, 23 * u)
  signal(g, W - 240 * u, 23 * u, u)
  if (!bare) {
    calendar(g, Math.round(W), Math.round(H), 34 * u, 62 * u, 168 * u)
    weather(g, Math.round(W), Math.round(H), 218 * u, 62 * u, 168 * u)
  }
  const n = APPS.length,
    s = 54 * u,
    gap = 13 * u,
    w = n * s + (n - 1) * gap + 28 * u,
    dx = (W - w) / 2,
    dy = H - 90 * u
  glass(g, Math.round(W), Math.round(H), dx, dy, w, 80 * u, 27 * u)
  ;[9, 11, 10, 1, 2, 0, 3, 4, 6, 5, 8, 7].forEach((a, i) => app(g, a, dx + 14 * u + i * (s + gap), dy + 13 * u, s))
}
/** A plain page for browser windows. */
function site(g: G, W: number, H: number, scroll: number) {
  const u = W / 1512
  g.fillStyle = '#fbfbfd'
  g.fillRect(0, 0, W, H)
  g.save()
  g.translate(0, -scroll * 700 * u)
  g.fillStyle = '#1d1d1f'
  g.beginPath()
  g.arc(76 * u, 52 * u, 13 * u, 0, 7)
  g.fill()
  g.font = F(17 * u, 480)
  ;['Product', 'Pricing', 'Support'].forEach((s, i) => g.fillText(s, (W / u - 420 + i * 120) * u, 58 * u))
  g.textAlign = 'center'
  g.font = F(104 * u, 660)
  g.letterSpacing = -4 * u + 'px'
  g.fillText('Hello.', W / 2, 250 * u)
  g.letterSpacing = '0px'
  g.fillStyle = '#6e6e73'
  g.font = F(27 * u, 440)
  g.fillText('Your website goes here.', W / 2, 306 * u)
  const w = Math.round(1290 * u),
    h = Math.round(900 * u),
    x = (W - w) / 2,
    y = 380 * u
  g.beginPath()
  g.roundRect(x, y, w, h, 34 * u)
  g.clip()
  g.drawImage(wall(w, h)[0], x, y)
  g.restore()
}
/** Where the card of `drawNotice` sits, 0 to 1 from the top left: middle and size. */
export const NOTICE = { touchX: 0.5, touchY: 0.1155, touchW: 0.915, touchH: 0.088 }
/** A glowing colour field with one message on it. `pale` is the same in light mode. */
export function drawNotice(g: G, W: number, H: number, title: string, note: string, pale = false) {
  const u = W / 402,
    a = g.createLinearGradient(W * 0.15, 0, W * 0.05, H)
  ;(pale
    ? [
        [0, '#fff1ea'],
        [0.3, '#fdeaf3'],
        [0.6, '#eee9fd'],
        [1, '#e2eefd'],
      ]
    : [
        [0, '#ff3a5e'],
        [0.14, '#ff2f78'],
        [0.3, '#fb45a8'],
        [0.52, '#d866ee'],
        [0.75, '#8f74ff'],
        [1, '#5f7dff'],
      ]
  ).forEach(([k, c]) => a.addColorStop(k as number, c as string))
  g.fillStyle = a
  g.fillRect(0, 0, W, H)
  for (const [x, y, r, c] of (pale
    ? [
        [1, 0.1, 0.9, '255,205,178'],
        [0, 0.42, 0.9, '214,196,255'],
        [0.9, 0.86, 0.95, '176,222,255'],
      ]
    : [
        [1, 0.03, 0.85, '255,112,52'],
        [0, 0.2, 0.6, '214,72,255'],
        [0.3, 0.12, 0.42, '255,40,104'],
      ]) as [number, number, number, string][]) {
    const q = g.createRadialGradient(W * x, H * y, 0, W * x, H * y, W * r)
    q.addColorStop(0, `rgba(${c},.85)`)
    q.addColorStop(1, `rgba(${c},0)`)
    g.fillStyle = q
    g.fillRect(0, 0, W, H)
  }
  const w = NOTICE.touchW * W,
    h = NOTICE.touchH * H,
    x = NOTICE.touchX * W - w / 2,
    y = NOTICE.touchY * H - h / 2
  g.beginPath()
  g.roundRect(x, y, w, h, h * 0.36)
  g.fillStyle = pale ? 'rgba(255,255,255,.72)' : 'rgba(255,255,255,.09)'
  if (pale) {
    g.shadowColor = 'rgba(70,50,110,.16)'
    g.shadowBlur = 22 * u
    g.shadowOffsetY = 7 * u
  }
  g.fill()
  g.shadowColor = 'transparent'
  g.shadowBlur = g.shadowOffsetY = 0
  const e = g.createLinearGradient(x, y, x + w * 0.3, y + h)
  e.addColorStop(0, 'rgba(255,255,255,.55)')
  e.addColorStop(0.5, 'rgba(255,255,255,.14)')
  e.addColorStop(1, 'rgba(255,255,255,.4)')
  g.strokeStyle = e
  g.lineWidth = 1.1 * u
  g.stroke()
  const s = h * 0.56,
    p = (h - s) / 2
  g.fillStyle = pale ? '#1d1b22' : '#ffdfe9'
  g.beginPath()
  g.roundRect(x + p * 1.15, y + p, s, s, s * 0.26)
  g.fill()
  g.textAlign = 'left'
  g.textBaseline = 'alphabetic'
  g.font = F(16.5 * u, 600)
  g.fillText(title, x + p * 2.2 + s, y + h * 0.45)
  g.font = F(16 * u, 400)
  g.fillText(note, x + p * 2.2 + s, y + h * 0.71)
  g.font = F(12.5 * u, 400)
  g.textAlign = 'right'
  g.fillStyle = pale ? 'rgba(29,27,34,.5)' : 'rgba(255,223,233,.8)'
  g.fillText('now', x + w - p, y + h * 0.4)
  g.textAlign = 'left'
}
export function drawDemo(g: G, W: number, H: number, def: string, scroll = 0) {
  g.textBaseline = 'alphabetic'
  g.textAlign = 'left'
  const a = W / H
  if (def === 'site') site(g, W, H, scroll)
  else if (def.startsWith('watch')) watch(g, W, H)
  else if (/macbook|display/.test(def) || a > 1.45) desktop(g, W, H)
  else phone(g, W, H, scroll, a > 0.6)
}
