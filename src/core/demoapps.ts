/** Invented apps for empty displays, so a template looks like a finished advert before anybody's own screen is on it. Every name and number is made up. */
import { paperCanvas } from './backdrop'
type G = OffscreenCanvasRenderingContext2D
export const DEMOS = [
  ['app:money', 'Money app'],
  ['app:music', 'Music app'],
  ['app:travel', 'Travel app'],
  ['app:chat', 'Chat app'],
  ['app:fit', 'Fitness app'],
  ['app:board', 'Dashboard'],
] as const
/** Apps whose status bar is white. */
export const darkDemo = (id: string) => ['app:music', 'app:travel', 'app:fit'].includes(id)
const F = (s: number, w = 500) => `${w} ${s}px "Inter Variable","Segoe UI",sans-serif`
const pics = new Map<string, OffscreenCanvas>()
const pic = (id: string, w: number, h: number) => {
  const k = `${id}${Math.round(w)}x${Math.round(h)}`
  let c = pics.get(k)
  if (!c) {
    if (pics.size > 23) pics.delete(pics.keys().next().value!)
    pics.set(k, (c = paperCanvas(id, Math.max(2, Math.round(w)), Math.max(2, Math.round(h)))))
  }
  return c
}
/** Draws in units of `u` pixels, so a screen is laid out once for every size. */
const pen = (g: G, u: number) => {
  const box = (x: number, y: number, w: number, h: number, r: number, c: string | CanvasGradient) => {
      g.fillStyle = c
      g.beginPath()
      g.roundRect(x * u, y * u, w * u, h * u, r * u)
      g.fill()
    },
    text = (
      s: string,
      x: number,
      y: number,
      size: number,
      w: number,
      c: string,
      a: CanvasTextAlign = 'left',
      ls = 0
    ) => {
      g.font = F(size * u, w)
      g.letterSpacing = ls * size * u + 'px'
      g.fillStyle = c
      g.textAlign = a
      g.fillText(s, x * u, y * u)
      g.letterSpacing = '0px'
      return g.measureText(s).width / u
    },
    photo = (id: string, x: number, y: number, w: number, h: number, r: number) => {
      g.save()
      g.beginPath()
      g.roundRect(x * u, y * u, w * u, h * u, r * u)
      g.clip()
      g.drawImage(pic(id, w * u, h * u), x * u, y * u, w * u, h * u)
      g.restore()
    },
    /** a smooth line through points, for charts */ line = (
      p: [number, number][],
      c: string,
      w: number,
      fill?: [string, number]
    ) => {
      const go = () => {
        g.beginPath()
        g.moveTo(p[0][0] * u, p[0][1] * u)
        for (let i = 1; i < p.length; i++) {
          const a = p[i - 1],
            b = p[i],
            m = ((a[0] + b[0]) / 2) * u
          g.bezierCurveTo(m, a[1] * u, m, b[1] * u, b[0] * u, b[1] * u)
        }
      }
      if (fill) {
        go()
        g.lineTo(p[p.length - 1][0] * u, fill[1] * u)
        g.lineTo(p[0][0] * u, fill[1] * u)
        const f = g.createLinearGradient(0, Math.min(...p.map(q => q[1])) * u, 0, fill[1] * u)
        f.addColorStop(0, fill[0] + '55')
        f.addColorStop(1, fill[0] + '00')
        g.fillStyle = f
        g.fill()
      }
      go()
      g.strokeStyle = c
      g.lineWidth = w * u
      g.lineCap = g.lineJoin = 'round'
      g.stroke()
    },
    icon = (d: string, x: number, y: number, s: number, c: string, w = 2, fill = false) => {
      g.save()
      g.translate((x - s / 2) * u, (y - s / 2) * u)
      g.scale((s * u) / 24, (s * u) / 24)
      g.lineWidth = w
      g.lineCap = g.lineJoin = 'round'
      g.strokeStyle = g.fillStyle = c
      const q = new Path2D(d)
      fill ? g.fill(q) : g.stroke(q)
      g.restore()
    },
    disc = (x: number, y: number, r: number, c: string | CanvasGradient) => box(x - r, y - r, r * 2, r * 2, r, c),
    fade = (x0: number, y0: number, x1: number, y1: number, ...c: string[]) => {
      const f = g.createLinearGradient(x0 * u, y0 * u, x1 * u, y1 * u)
      c.forEach((q, i) => f.addColorStop(i / (c.length - 1), q))
      return f
    }
  return { box, text, photo, line, icon, disc, fade }
}
// Lucide (ISC)
const I = {
  send: 'M5 12h14M12 5l7 7-7 7',
  get: 'M12 5v14M19 12l-7 7-7-7',
  plus: 'M5 12h14M12 5v14',
  swap: 'M8 3 4 7l4 4M4 7h16M16 21l4-4-4-4M20 17H4',
  home: 'M3 10a2 2 0 0 1 .7-1.5l7-6a2 2 0 0 1 2.6 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM9 21v-8h6v8',
  chart: 'M6 20v-6M12 20V4M18 20v-9',
  card: 'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM2 10h20',
  user: 'M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2M16 7a4 4 0 1 1-8 0a4 4 0 1 1 8 0',
  cup: 'M10 2v2M14 2v2M6 2v2M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1',
  bag: 'M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4zM3 6h18M16 10a4 4 0 0 1-8 0',
  train:
    'M6 3h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM4 11h16M12 3v8M8 19l-2 3M18 22l-2-3M8 15h.01M16 15h.01',
  play: 'M6 3l14 9-14 9z',
  pause: 'M7 4h3v16H7zM14 4h3v16h-3z',
  next: 'M5 4l10 8-10 8zM18 5h2v14h-2z',
  prev: 'M19 20L9 12l10-8zM4 5h2v14H4z',
  heart:
    'M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5',
  back: 'm15 18-6-6 6-6',
  pin: 'M20 10c0 5-5.5 10.2-7.4 11.8a1 1 0 0 1-1.2 0C9.5 20.2 4 15 4 10a8 8 0 0 1 16 0M15 10a3 3 0 1 1-6 0a3 3 0 1 1 6 0',
  bolt: 'M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z',
  video: 'm16 13 5.2 3.5V7.5L16 11M4 6h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z',
  search: 'm21 21-4.3-4.3M19 11a8 8 0 1 1-16 0a8 8 0 1 1 16 0',
}
function tabs(p: ReturnType<typeof pen>, H: number, ic: string[], on: string, off: string, bg: string, page: string) {
  p.box(0, H - 110, 402, 110, 0, p.fade(0, H - 110, 0, H - 40, page + '00', page))
  p.box(20, H - 84, 362, 62, 31, bg)
  ic.forEach((d, i) => p.icon(d, 65 + i * 90.6, H - 53, 23, i ? off : on, 2))
}
function money(g: G, u: number, H: number, s: number) {
  const p = pen(g, u),
    ink = '#0d1512',
    dim = '#7b8783',
    y = -s * 330
  p.box(0, 0, 402, H, 0, '#f3f5f2')
  p.text('Good morning', 24, 92 + y, 15, 480, dim)
  p.text('Ada', 24, 120 + y, 26, 680, ink, 'left', -0.02)
  p.disc(356, 104 + y, 21, p.fade(335, 83 + y, 377, 125 + y, '#ffb48a', '#e8553d'))
  p.box(20, 148 + y, 362, 318, 30, p.fade(0, 148 + y, 300, 466 + y, '#0f3b2e', '#0a241d'))
  p.text('Total balance', 44, 188 + y, 15, 480, '#9dc4b4')
  const big = p.text('$12,480', 42, 242 + y, 50, 640, '#fff', 'left', -0.035)
  p.text('.50', 42 + big - 9, 242 + y, 26, 560, '#9dc4b4')
  p.box(44, 262 + y, 74, 27, 13.5, '#c7f36b')
  p.text('+ 2.4%', 81, 280.5 + y, 13.5, 640, '#12321f', 'center')
  p.text('this month', 128, 280.5 + y, 13.5, 480, '#9dc4b4')
  const c = [62, 54, 66, 40, 48, 30, 42, 22, 31, 10].map((v, i) => [20 + i * 40.2, 330 + v + y] as [number, number])
  g.save()
  g.beginPath()
  g.roundRect(20 * u, (148 + y) * u, 362 * u, 318 * u, 30 * u)
  g.clip()
  p.line(c, '#c7f36b', 3, ['#c7f36b', 466 + y])
  g.restore()
  p.disc(302, 361 + y, 11, '#c7f36b44')
  p.disc(302, 361 + y, 5.5, '#fff')
  ;[
    ['Send', I.send],
    ['Get', I.get],
    ['Add', I.plus],
    ['Swap', I.swap],
  ].forEach(([n, d], i) => {
    const x = 62 + i * 92.6
    p.disc(x, 514 + y, 28, i ? '#fff' : '#c7f36b')
    p.icon(d, x, 514 + y, 22, ink)
    p.text(n, x, 562 + y, 13, 540, ink, 'center')
  })
  p.text('Latest', 24, 606 + y, 20, 660, ink, 'left', -0.02)
  p.text('See all', 378, 606 + y, 14, 540, dim, 'right')
  ;(
    [
      ['Corner Coffee', 'Today, 8:12', '− $4.80', '#ffe3cf', '#c65a1e', I.cup],
      ['Salary', 'Yesterday', '+ $3,250.00', '#daf5c0', '#2f7a22', I.get],
      ['Night train', '10 May', '− $64.00', '#dbe6ff', '#2c56cf', I.train],
      ['Paper & Ink', '9 May', '− $23.40', '#f7dcf0', '#a8328a', I.bag],
      ['Ben', '8 May', '+ $18.00', '#e7e2ff', '#5a3fd0', I.user],
      ['Corner Coffee', '7 May', '− $5.20', '#ffe3cf', '#c65a1e', I.cup],
    ] as const
  ).forEach(([n, w, v, b, f, d], i) => {
    const q = 628 + i * 66 + y
    p.box(24, q, 46, 46, 15, b)
    p.icon(d, 47, q + 23, 22, f)
    p.text(n, 84, q + 20, 16, 580, ink)
    p.text(w, 84, q + 39, 13.5, 450, dim)
    p.text(v, 378, q + 29, 16, 600, v[0] === '+' ? '#2f7a22' : ink, 'right')
  })
  tabs(p, H, [I.home, I.chart, I.card, I.user], '#c7f36b', '#7f9a90', '#0d1f19', '#f3f5f2')
}
function music(g: G, u: number, H: number, s: number) {
  const p = pen(g, u)
  g.save()
  g.filter = `blur(${50 * u}px) brightness(.62) saturate(1.2)`
  g.drawImage(pic('rose', 360 * u, 360 * u), -90 * u, -90 * u, 582 * u, (H + 180) * u)
  g.restore()
  p.text('Now playing', 201, 90, 14, 560, '#ffffffb5', 'center')
  p.icon(I.back, 36, 85, 24, '#fff')
  g.save()
  g.shadowColor = 'rgba(20,0,16,.5)'
  g.shadowBlur = 50 * u
  g.shadowOffsetY = 24 * u
  p.box(30, 122, 342, 342, 24, '#5a1838')
  g.restore()
  p.photo('rose', 30, 122, 342, 342, 24)
  p.text('Slow Light', 30, 524, 30, 680, '#fff', 'left', -0.025)
  p.text('Nora Vale', 30, 552, 18, 480, '#ffffffb5')
  p.icon(I.heart, 356, 528, 27, '#ffb59b', 2, true)
  const k = 0.38 + s * 0.5
  for (let i = 0; i < 57; i++) {
    const h = 7 + 34 * Math.abs(Math.sin(i * 0.47) * 0.6 + Math.sin(i * 1.31 + 1) * 0.4)
    p.box(30 + i * 6.05, 606 - h / 2, 3.2, h, 1.6, i / 57 < k ? '#fff' : '#ffffff45')
  }
  const at = Math.round(k * 214)
  p.text(`${(at / 60) | 0}:${String(at % 60).padStart(2, '0')}`, 30, 650, 13, 520, '#ffffffb5')
  p.text('3:34', 372, 650, 13, 520, '#ffffffb5', 'right')
  p.disc(201, 716, 38, '#fff')
  p.icon(I.pause, 201, 716, 32, '#4a1230', 1, true)
  p.icon(I.prev, 110, 716, 30, '#fff', 1, true)
  p.icon(I.next, 292, 716, 30, '#fff', 1, true)
  p.box(30, H - 76, 342, 44, 22, '#ffffff1f')
  p.text('Lyrics', 201, H - 48.5, 15, 580, '#fff', 'center')
}
function travel(g: G, u: number, H: number, s: number) {
  const p = pen(g, u),
    ink = '#1c1714',
    dim = '#8b817a',
    y = -s * 420
  p.box(0, 0, 402, H, 0, '#faf7f3')
  p.photo('dunes', 0, y, 402, 500, 0)
  p.box(0, y, 402, 180, 0, p.fade(0, y, 0, 180 + y, '#2a0f1466', '#2a0f1400'))
  p.disc(44, 98 + y, 21, '#ffffff38')
  p.icon(I.back, 43, 98 + y, 22, '#fff')
  p.disc(358, 98 + y, 21, '#ffffff38')
  p.icon(I.heart, 358, 98.5 + y, 20, '#fff')
  p.text('Desert', 26, 352 + y, 58, 640, '#fff', 'left', -0.045)
  p.text('nights', 26, 406 + y, 58, 640, '#fff', 'left', -0.045)
  p.box(0, 444 + y, 402, H + 500, 34, '#faf7f3')
  p.icon(I.pin, 36, 484 + y, 19, '#cf6a45')
  p.text('Erg Amari, 4 days', 52, 490 + y, 16, 560, ink)
  p.text('4.9', 376, 490 + y, 16, 640, ink, 'right')
  ;['Camp', 'Camels', 'Stars', 'Food'].forEach((t, i) => {
    p.box(24 + i * 90.6, 512 + y, 82, 36, 18, i ? '#efe8e0' : ink)
    p.text(t, 65 + i * 90.6, 535 + y, 14, 560, i ? ink : '#fff', 'center')
  })
  p.text('Sleep under a sky with no lights', 24, 588 + y, 16, 450, '#5f554e')
  p.text('for forty miles in any direction.', 24, 611 + y, 16, 450, '#5f554e')
  p.text('Day by day', 24, 660 + y, 21, 660, ink, 'left', -0.02)
  ;[
    ['night', 'First camp', 'Arrive before the light goes'],
    ['aurora', 'Stars', 'A guide and a telescope'],
    ['rose', 'The high dune', 'Up at five, worth it'],
    ['horizon', 'Home', 'Late breakfast, slow drive'],
  ].forEach(([w, a, b], i) => {
    const q = 680 + i * 98 + y
    p.photo(w, 24, q, 84, 84, 20)
    p.text('Day ' + (i + 1), 124, q + 25, 13, 560, '#cf6a45')
    p.text(a, 124, q + 47, 17, 620, ink)
    p.text(b, 124, q + 68, 14, 450, dim)
  })
  p.box(0, H - 108, 402, 108, 0, p.fade(0, H - 108, 0, H - 60, '#faf7f300', '#faf7f3'))
  p.box(24, H - 82, 354, 56, 28, '#cf5f38')
  p.text('Book from $420', 201, H - 48, 17, 620, '#fff', 'center')
}
function chat(g: G, u: number, H: number, s: number) {
  const p = pen(g, u),
    y = -s * 150
  p.box(0, 0, 402, H, 0, '#ffffff')
  const say = (t: string[], q: number, me: boolean) => {
    const w = Math.max(...t.map(x => ((g.font = F(16.5 * u, 450)), g.measureText(x).width / u))) + 34,
      h = t.length * 22 + 20
    p.box(me ? 382 - w : 20, q + y, w, h, 21, me ? p.fade(0, q + y, 0, q + h + y, '#6a5cff', '#5343f0') : '#f0f0f4')
    t.forEach((x, i) => p.text(x, (me ? 382 - w : 20) + 17, q + 26.5 + i * 22 + y, 16.5, 450, me ? '#fff' : '#16151c'))
    return q + h + 8
  }
  p.text('Today 9:38', 201, 166 + y, 12.5, 500, '#9a99a6', 'center')
  let q = say(['Did you see the new poster?'], 184, false)
  q = say(['Not yet!'], q, true)
  p.photo('petals', 20, q + y, 236, 236, 24)
  q += 244
  q = say(['First print is for you'], q, false)
  q = say(['It is beautiful. The colours', 'feel like a whole summer'], q, true)
  q = say(['I can bring it tonight'], q, false)
  q = say(['Seven at mine? I am cooking'], q, true)
  q = say(['Already hungry'], q, false)
  p.box(0, 0, 402, 142, 0, '#fffffff2')
  p.box(0, 141, 402, 1, 0, '#ececf1')
  p.icon(I.back, 30, 102, 24, '#5343f0', 2.3)
  p.disc(74, 102, 22, p.fade(52, 80, 96, 124, '#ff9ac0', '#8a5cff'))
  p.text('M', 74, 109, 19, 620, '#fff', 'center')
  p.text('Maya', 108, 99, 18, 640, '#16151c')
  p.text('Active now', 108, 118, 13, 450, '#31a566')
  p.icon(I.video, 364, 102, 25, '#5343f0')
  p.box(0, H - 92, 402, 92, 0, '#ffffff')
  p.box(20, H - 80, 306, 46, 23, '#f0f0f4')
  p.text('Message', 42, H - 51.5, 16, 450, '#9a99a6')
  p.disc(359, H - 57, 23, '#5343f0')
  p.icon(I.send, 359, H - 57, 22, '#fff', 2.3)
}
function fit(g: G, u: number, H: number, s: number) {
  const p = pen(g, u),
    y = -s * 250
  p.box(0, 0, 402, H, 0, '#0a0b0e')
  p.text('Tuesday', 24, 92 + y, 15, 500, '#868c99')
  p.text('You are on a roll', 24, 124 + y, 28, 680, '#fff', 'left', -0.03)
  const ring = (r: number, k: number, a: string, b: string) => {
    g.lineWidth = 25 * u
    g.lineCap = 'round'
    g.strokeStyle = a + '2e'
    g.beginPath()
    g.arc(201 * u, (304 + y) * u, r * u, 0, 7)
    g.stroke()
    g.strokeStyle = p.fade(201 - r, 304 + y, 201 + r, 304 + y, a, b)
    g.beginPath()
    g.arc(201 * u, (304 + y) * u, r * u, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2)
    g.stroke()
  }
  ring(132, 0.82, '#ff4f7b', '#ff8b5e')
  ring(103, 0.64, '#b6f34a', '#5fe08a')
  ring(74, 0.9, '#4fd8ff', '#5b7bff')
  p.text('78%', 201, 314 + y, 32, 680, '#fff', 'center', -0.03)
  ;[
    ['Move', '612', 'cal', '#ff6f6d'],
    ['Train', '38', 'min', '#9dee63'],
    ['Stand', '11', 'hrs', '#56b6ff'],
  ].forEach(([a, b, c, k], i) => {
    const x = 20 + i * 123
    p.box(x, 468 + y, 116, 92, 22, '#16181d')
    p.text(a, x + 16, 496 + y, 13.5, 540, k)
    const w = p.text(b, x + 16, 536 + y, 29, 660, '#fff', 'left', -0.03)
    p.text(c, x + 20 + w, 536 + y, 13, 500, '#868c99')
  })
  p.box(20, 574 + y, 362, 190, 26, '#16181d')
  p.text('This week', 40, 608 + y, 16, 620, '#fff')
  p.text('5 of 5 goals', 362, 608 + y, 14, 540, '#9dee63', 'right')
  ;[62, 84, 48, 92, 70, 30, 18].forEach((v, i) => {
    const x = 46 + i * 46.5
    p.box(x, 732 - 96 + y, 24, 96, 12, '#22252c')
    p.box(x, 732 - v + y, 24, v, 12, i === 1 ? p.fade(0, 640 + y, 0, 732 + y, '#ff8b5e', '#ff4f7b') : '#4a4f5c')
    p.text('MTWTFSS'[i], x + 12, 752 + y, 12, 560, i === 1 ? '#fff' : '#868c99', 'center')
  })
  p.box(20, 778 + y, 362, 74, 26, '#16181d')
  p.disc(58, 815 + y, 21, '#ff4f7b')
  p.icon(I.bolt, 58, 815 + y, 21, '#fff', 2, true)
  p.text('Evening run', 94, 811 + y, 16.5, 600, '#fff')
  p.text('5.2 km, 27 min', 94, 831 + y, 13.5, 460, '#868c99')
  p.box(20, 866 + y, 362, 74, 26, '#16181d')
  p.disc(58, 903 + y, 21, '#4fd8ff')
  p.icon(I.heart, 58, 903 + y, 20, '#0a0b0e', 2, true)
  p.text('Heart rate', 94, 899 + y, 16.5, 600, '#fff')
  p.text('58 at rest', 94, 919 + y, 13.5, 460, '#868c99')
  tabs(p, H, [I.home, I.chart, I.heart, I.user], '#fff', '#6d7380', '#1d2026', '#0a0b0e')
}
/** A dashboard for laptops and desktops, 1512 units wide. */
function board(g: G, W: number, H: number, s: number) {
  const u = W / 1512,
    h = H / u,
    p = pen(g, u),
    ink = '#14151a',
    dim = '#80828f',
    y = -s * 300
  p.box(0, 0, 1512, h, 0, '#f4f4f7')
  const X = 292
  p.text('Good morning, Ada', X, 84 + y, 34, 680, ink, 'left', -0.03)
  p.text('Here is what happened while you slept.', X, 116 + y, 17, 440, dim)
  p.box(1332, 58 + y, 140, 44, 22, '#4b3bf0')
  p.text('New report', 1402, 86 + y, 15.5, 580, '#fff', 'center')
  ;(
    [
      ['Revenue', '$84,210', '+ 12.4%', [30, 26, 29, 18, 20, 9, 4], '#4b3bf0'],
      ['New customers', '1,284', '+ 8.1%', [24, 28, 19, 22, 12, 14, 5], '#0f9d76'],
      ['Time to reply', '3m 12s', '− 21%', [4, 9, 7, 16, 14, 24, 27], '#e8663c'],
      ['Happy', '97%', '+ 2 pts', [20, 16, 18, 11, 12, 8, 6], '#d23f8f'],
    ] as const
  ).forEach(([a, b, c, l, k], i) => {
    const x = X + i * 297
    p.box(x, 148 + y, 281, 154, 24, '#fff')
    p.text(a, x + 24, 184 + y, 15, 500, dim)
    p.text(b, x + 24, 230 + y, 36, 660, ink, 'left', -0.035)
    p.text(c, x + 24, 272 + y, 15, 600, '#0f9d76')
    p.line(
      l.map((v, j) => [x + 150 + j * 17.5, 238 + v + y]),
      k,
      3
    )
  })
  p.box(X, 320 + y, 776, 400, 24, '#fff')
  p.text('Revenue', X + 28, 364 + y, 20, 640, ink, 'left', -0.02)
  ;['Week', 'Month', 'Year'].forEach((t, i) => {
    if (i === 1) p.box(X + 578, 340 + y, 78, 34, 17, '#eeecfe')
    p.text(t, X + 537 + i * 80, 362.5 + y, 14.5, 560, i === 1 ? '#4b3bf0' : dim, 'center')
  })
  for (let i = 0; i < 5; i++) {
    p.box(X + 76, 410 + i * 62 + y, 672, 1, 0, '#ededf2')
    p.text(['$100k', '75k', '50k', '25k', '0'][i], X + 62, 415 + i * 62 + y, 13, 460, dim, 'right')
  }
  const at = (v: readonly number[]) =>
    v.map((q, i) => [X + 76 + (i * 672) / (v.length - 1), 658 - q + y] as [number, number])
  p.line(at([40, 62, 54, 84, 78, 104, 98, 122, 116, 138]), '#c9c6e4', 3)
  p.line(at([62, 88, 76, 128, 112, 158, 146, 196, 184, 232]), '#4b3bf0', 4, ['#4b3bf0', 658 + y])
  p.disc(X + 76 + 672 * (7 / 9), 658 - 196 + y, 14, '#4b3bf033')
  p.disc(X + 76 + 672 * (7 / 9), 658 - 196 + y, 7, '#4b3bf0')
  p.box(X + 76 + 522 - 58, 658 - 262 + y, 116, 42, 13, ink)
  p.text('$79,100', X + 76 + 522, 658 - 235 + y, 16, 620, '#fff', 'center')
  ;['Jan', 'Feb', 'Mar', 'Apr', 'May'].forEach((t, i) => p.text(t, X + 110 + i * 150, 692 + y, 13, 460, dim))
  p.box(X + 792, 320 + y, 396, 400, 24, '#fff')
  p.text('Where they come from', X + 820, 364 + y, 20, 640, ink, 'left', -0.02)
  ;(
    [
      ['Friends', 0.86, '#4b3bf0', '41%'],
      ['Search', 0.62, '#8f84ff', '29%'],
      ['Newsletter', 0.4, '#0f9d76', '18%'],
      ['Posters', 0.2, '#e8663c', '8%'],
      ['Other', 0.1, '#c9c6e4', '4%'],
    ] as const
  ).forEach(([t, k, c, v], i) => {
    const q = 406 + i * 61 + y
    p.text(t, X + 820, q, 15.5, 540, ink)
    p.text(v, X + 1160, q, 15.5, 600, ink, 'right')
    p.box(X + 820, q + 12, 340, 10, 5, '#eeeef3')
    p.box(X + 820, q + 12, 340 * k, 10, 5, c)
  })
  p.box(X, 738 + y, 1188, 420, 24, '#fff')
  p.text('Latest orders', X + 28, 782 + y, 20, 640, ink, 'left', -0.02)
  ;[
    ['Maya Lind', 'Poster set, large', 'Paid', '$148.00', 'petals'],
    ['Ben Okoro', 'Studio plan, one year', 'Paid', '$96.00', 'ribs'],
    ['Iris Vale', 'Two tickets', 'Waiting', '$62.00', 'dunes'],
    ['Tom Reyes', 'Notebook, three pack', 'Paid', '$24.00', 'mint'],
    ['Lena Park', 'Poster, small', 'Paid', '$38.00', 'aurora'],
  ].forEach(([a, b, c, d, w], i) => {
    const q = 806 + i * 66 + y
    p.photo(w, X + 28, q, 42, 42, 13)
    p.text(a, X + 88, q + 27, 16, 580, ink)
    p.text(b, X + 360, q + 27, 16, 440, dim)
    p.box(X + 760, q + 7, 86, 28, 14, c === 'Paid' ? '#dff5ec' : '#fdeadf')
    p.text(c, X + 803, q + 26, 14, 580, c === 'Paid' ? '#0f7d5e' : '#c2501f', 'center')
    p.text(d, X + 1160, q + 27, 16, 600, ink, 'right')
  })
  p.box(0, 0, 256, h, 0, '#fff')
  p.box(255, 0, 1, h, 0, '#e8e8ee')
  p.box(28, 40, 36, 36, 11, p.fade(28, 40, 64, 76, '#7d6bff', '#3b2be0'))
  p.icon(I.bolt, 46, 58, 20, '#fff', 2, true)
  p.text('Tally', 78, 65.5, 21, 680, ink, 'left', -0.02)
  ;[
    ['Overview', I.home],
    ['Reports', I.chart],
    ['Orders', I.bag],
    ['Payments', I.card],
    ['Customers', I.user],
    ['Search', I.search],
  ].forEach(([t, d], i) => {
    const q = 108 + i * 52
    if (!i) p.box(18, q, 220, 44, 14, '#eeecfe')
    p.icon(d, 44, q + 22, 20, i ? dim : '#4b3bf0')
    p.text(t, 66, q + 27.5, 16, i ? 500 : 620, i ? '#4b4d59' : '#4b3bf0')
  })
}
export function drawApp(g: G, W: number, H: number, id: string, scroll = 0) {
  g.textBaseline = 'alphabetic'
  if (id === 'app:board') return board(g, W, H, scroll)
  const u = W / 402
  ;(({ 'app:music': music, 'app:travel': travel, 'app:chat': chat, 'app:fit': fit })[id] ?? money)(g, u, H / u, scroll)
  g.fillStyle = darkDemo(id) && id !== 'app:travel' ? '#fff' : '#111'
  g.beginPath()
  g.roundRect(W * 0.325, H - 11 * u, W * 0.35, 5 * u, 3 * u)
  g.fill()
}
