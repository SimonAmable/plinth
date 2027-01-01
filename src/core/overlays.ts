import type { Doc, Overlay } from './doc'
import type { Frame } from './compose'
import { apply, project, sizeOf } from './compose'
import type { V3 } from '../engine/types'
import { ease } from './ease'
import { ensureFont, family } from '../fonts'
import { picture } from './media'
import { outline } from '../engine/shapes'
import { drawMaterialText, isTextMaterial } from './textmat'
/** Flat text, images and callouts, drawn over (or behind) the finished render so they stay pin sharp. */
type G = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
export interface Box {
  id: string
  x: number
  y: number
  w: number
  h: number
  rot: number
}
export const INTROS: [string, string][] = [
  ['none', 'None'],
  ['fade', 'Fade'],
  ['rise', 'Rise'],
  ['words', 'Word by word'],
  ['type', 'Typewriter'],
  ['blur', 'Focus in'],
  ['pop', 'Pop'],
  ['wipe', 'Wipe'],
  ['soft', 'Focus word by word'],
  ['lift', 'Lines rise from behind an edge'],
]
const font = (o: Overlay, k: number) => `${o.italic ? 'italic ' : ''}${o.weight} ${o.size * k}px ${family(o.font)}`
function wrap(g: G, text: string, max: number) {
  const out: string[] = []
  for (const para of text.split('\n')) {
    let l = ''
    for (const w of para.split(' ')) {
      const t = l ? l + ' ' + w : w
      if (l && g.measureText(t).width > max) {
        out.push(l)
        l = w
      } else l = t
    }
    out.push(l)
  }
  return out
}
/** 0 before the layer appears, 1 while it is up. */
function phase(o: Overlay, t: number) {
  const i =
      o.intro === 'none'
        ? t >= o.start
          ? 1
          : 0
        : Math.min(1, Math.max(0, (t - o.start) / Math.max(0.05, o.introDur))),
    e = o.outro === 'none' ? (t <= o.end ? 1 : 0) : Math.min(1, Math.max(0, (o.end - t) / Math.max(0.05, o.introDur)))
  return { i, e }
}
export function drawOverlays(
  g: G,
  d: Doc,
  f: Frame,
  t: number,
  W: number,
  H: number,
  behind: boolean,
  bgSrc?: CanvasImageSource
): Box[] {
  const k = W / d.w,
    boxes: Box[] = []
  g.save()
  g.setTransform(1, 0, 0, 1, 0, 0)
  for (const o of d.overlays) {
    if (o.kind === 'text3d' || o.hidden || (o.behind && o.kind !== 'callout') !== behind) continue
    const { i, e } = phase(o, t),
      kind = e < 1 ? o.outro : o.intro,
      raw = Math.min(i, e),
      p = ease('glide', raw)
    if (raw <= 0 && o.kind !== 'callout') continue
    g.save()
    g.globalAlpha = o.opacity
    if (o.kind === 'callout') {
      boxes.push(callout(g, o, d, f, W, H, k, raw))
      g.restore()
      continue
    }
    let cx = o.x * W,
      cy = o.y * H
    if (kind === 'fade' || kind === 'rise' || kind === 'blur' || kind === 'pop') g.globalAlpha *= Math.min(1, p)
    if (kind === 'rise') cy += (1 - p) * o.size * k * 0.7
    if (kind === 'blur') g.filter = `blur(${(1 - p) * 30 * k}px)`
    g.translate(cx, cy)
    g.rotate((o.rot * Math.PI) / 180)
    const s = o.scale * (kind === 'pop' ? 0.7 + 0.3 * ease('over', raw) : 1)
    g.scale(s, s)
    if (o.kind === 'image') {
      const b = picture(o.media)
      if (b) {
        const w = o.width * W,
          h = (w * b.height) / b.width
        if (kind === 'wipe') {
          g.beginPath()
          g.rect(-w / 2, -h / 2, w * p, h)
          g.clip()
        }
        if (o.shadow) {
          g.shadowColor = `rgba(0,0,0,${o.shadow * 0.5})`
          g.shadowBlur = 40 * k
          g.shadowOffsetY = 14 * k
        }
        if (o.radius) {
          g.beginPath()
          g.roundRect(-w / 2, -h / 2, w, h, o.radius * k)
          if (o.shadow) {
            g.fill()
            g.shadowColor = 'transparent'
          }
          g.clip()
        }
        g.imageSmoothingQuality = 'high'
        g.drawImage(b, -w / 2, -h / 2, w, h)
        boxes.push({ id: o.id, x: cx, y: cy, w: w * o.scale, h: h * o.scale, rot: o.rot })
      }
      g.restore()
      continue
    }
    if (o.kind === 'shape') {
      const w = o.width * W,
        h = (o.tall ?? o.width) * W
      if (o.shadow) {
        g.shadowColor = `rgba(0,0,0,${o.shadow * 0.5})`
        g.shadowBlur = 40 * k
        g.shadowOffsetY = 14 * k
      }
      flat(g, o, w, h, k, kind === 'wipe' ? p : 1)
      boxes.push({ id: o.id, x: cx, y: cy, w: w * o.scale, h: Math.max(h, (o.stroke ?? 0) * k) * o.scale, rot: o.rot })
      g.restore()
      continue
    }
    void ensureFont(o.font, o.weight, o.italic)
    g.font = font(o, k)
    ;(g as any).letterSpacing = `${o.tracking * o.size * k}px`
    g.textBaseline = 'alphabetic'
    const lines = wrap(g, o.text, o.width * W),
      lh = o.size * k * o.leading,
      ws = lines.map(l => g.measureText(l).width),
      w = Math.max(8, ...ws),
      h = lh * lines.length,
      pd = o.bg ? o.pad * k : 0
    if (o.edgeX && o.align !== 'center') {
      const q = o.align === 'left' ? w / 2 : -w / 2,
        rad = (o.rot * Math.PI) / 180
      g.translate(q, 0)
      cx += q * s * Math.cos(rad)
      cy += q * s * Math.sin(rad)
    }
    if (kind === 'wipe') {
      g.beginPath()
      g.rect(-w / 2 - pd, -h / 2 - pd, (w + pd * 2) * p, h + pd * 2)
      g.clip()
    }
    if (o.bg) {
      g.fillStyle = o.bg
      g.beginPath()
      g.roundRect(-w / 2 - pd * 1.3, -h / 2 - pd * 0.8, w + pd * 2.6, h + pd * 1.6, Math.min(o.radius * k, h / 2 + pd))
      g.fill()
    }
    if (o.shadow) {
      g.shadowColor = `rgba(0,0,0,${o.shadow * 0.6})`
      g.shadowBlur = o.size * 0.3 * k
      g.shadowOffsetY = o.size * 0.05 * k
    }
    const uIn = o.intro === 'none' && o.outro === 'none' ? 1 : p
    if (isTextMaterial(o.material) && drawMaterialText(g, o, t, uIn, W, H, k, cx, cy, s, bgSrc)) {
      boxes.push({ id: o.id, x: cx, y: cy, w: (w + pd * 2) * o.scale, h: (h + pd * 2) * o.scale, rot: o.rot })
      g.restore()
      continue
    }
    g.fillStyle = o.color
    const base = g.globalAlpha
    let n = 0
    const total = kind === 'type' ? o.text.replace(/\n/g, '').length : o.text.split(/\s+/).length
    lines.forEach((l, j) => {
      let x = o.align === 'left' ? -w / 2 : o.align === 'right' ? w / 2 - ws[j] : -ws[j] / 2
      const y = -h / 2 + lh * j + lh * 0.5 + o.size * k * 0.35
      if (kind === 'type') {
        g.fillText(l.slice(0, Math.max(0, Math.floor(raw * total) - n)), x, y)
        n += l.length
      } else if (kind === 'words') {
        for (const w of l.split(' ')) {
          const q = ease('glide', Math.min(1, Math.max(0, raw * (total * 0.35 + 1) - n * 0.35)))
          g.globalAlpha = base * q
          g.fillText(w, x, y + (1 - q) * o.size * k * 0.35)
          x += g.measureText(w + ' ').width
          n++
        }
      } else if (kind === 'soft') {
        for (const w of l.split(' ')) {
          const u = Math.min(1, Math.max(0, raw * (1 + (total - 1) * 0.16) - n * 0.16)),
            q = e < 1 ? ease('smooth', raw) : ease([0.2, 0.6, 0.2, 1], u)
          g.globalAlpha = base * Math.min(1, q * 1.15)
          g.filter = q < 0.995 ? `blur(${((1 - q) * o.size * 0.16 * k).toFixed(2)}px)` : 'none'
          g.fillText(w, x, y + (e < 1 ? 0 : (1 - q) * o.size * k * 0.12))
          x += g.measureText(w + ' ').width
          n++
        }
        g.filter = 'none'
      } else if (kind === 'lift') {
        const u = Math.min(1, Math.max(0, raw * (1 + (lines.length - 1) * 0.22) - j * 0.22)),
          q = ease([0.16, 0.9, 0.2, 1], u)
        g.save()
        g.beginPath()
        g.rect(-w / 2 - lh * 0.2, -h / 2 + lh * j - lh * 0.04, w + lh * 0.4, lh * 1.12)
        g.clip()
        g.fillText(l, x, y + (e < 1 ? -1 : 1) * (1 - q) * lh * 1.12)
        g.restore()
      } else g.fillText(l, x, y)
    })
    boxes.push({ id: o.id, x: cx, y: cy, w: (w + pd * 2) * o.scale, h: (h + pd * 2) * o.scale, rot: o.rot })
    g.restore()
  }
  g.restore()
  return boxes
}
/** A flat shape. `u` below 1 draws it on: lines grow from their start, outlines run round, filled shapes wipe in. */
function flat(g: G, o: Overlay, w: number, h: number, k: number, u: number) {
  const open = o.shape === 'line' || o.shape === 'arrow' || o.shape === 'curve',
    lw = (open ? Math.max(2, o.stroke || 14) : (o.stroke ?? 0)) * k
  g.strokeStyle = g.fillStyle = o.color
  g.lineWidth = lw
  g.lineCap = g.lineJoin = 'round'
  if (!open) {
    if (u < 1 && !lw) {
      g.beginPath()
      g.rect(-w / 2, -h / 2, w * u, h)
      g.clip()
    }
    if (u < 1 && lw) {
      const l = (w + h) * 2.2
      g.setLineDash([l * u, l])
    }
    g.beginPath()
    outline(g, o.shape!, w, h, o.radius * k)
    lw ? g.stroke() : g.fill()
    return
  }
  // a quadratic from bottom left to top right for the curve, a straight run otherwise
  const bend = o.shape === 'curve' ? h : 0,
    P = (q: number) => [-w / 2 + w * q, bend ? bend / 2 - bend * (1 - (1 - q) * (1 - q)) : 0] as const,
    e = Math.max(0.02, u),
    [x, y] = P(e),
    [x0, y0] = P(e - 0.02),
    a = Math.atan2(y - y0, x - x0),
    head = o.shape === 'line' ? 0 : Math.min(lw * 3.4, w * 0.5)
  g.beginPath()
  g.moveTo(...P(0))
  for (let i = 1; i <= 48; i++) g.lineTo(...P((e * i) / 48))
  if (head) {
    g.moveTo(x - Math.cos(a - 0.62) * head, y - Math.sin(a - 0.62) * head)
    g.lineTo(x, y)
    g.lineTo(x - Math.cos(a + 0.62) * head, y - Math.sin(a + 0.62) * head)
  }
  g.stroke()
}
export function anchorPoint(
  o: Overlay,
  d: Doc,
  f: Frame,
  aspect: number
): { x: number; y: number; face: number } | null {
  const v = d.devices.find(q => q.id === o.anchor?.dev),
    M = v && f.world.get(v.id)
  if (!v || !M) return null
  const s = sizeOf({ ...v, landscape: false }),
    st = !v.model && ['macbook-pro-14', 'studio-display'].includes(v.def),
    lp: V3 = [(o.anchor!.x - 0.5) * s[0], (st ? 1 - o.anchor!.y : 0.5 - o.anchor!.y) * s[1], st ? 0 : s[2] / 2],
    P = apply(M, lp),
    [x, y] = project(f.cam, aspect, P),
    l = Math.hypot(M[8], M[9], M[10]) || 1,
    c = f.cam.pos,
    dv = [c[0] - P[0], c[1] - P[1], c[2] - P[2]],
    dl = Math.hypot(...dv)
  return { x, y, face: (M[8] * dv[0] + M[9] * dv[1] + M[10] * dv[2]) / l / dl }
}
function callout(g: G, o: Overlay, d: Doc, f: Frame, W: number, H: number, k: number, p: number): Box {
  void ensureFont(o.font, o.weight, o.italic)
  g.font = font(o, k)
  ;(g as any).letterSpacing = `${o.tracking * o.size * k}px`
  const lines = wrap(g, o.text, W * 0.3),
    lh = o.size * k * 1.15,
    w = Math.max(...lines.map(l => g.measureText(l).width)),
    h = lh * lines.length,
    cx = o.x * W,
    cy = o.y * H,
    a = anchorPoint(o, d, f, W / H),
    box = { id: o.id, x: cx, y: cy, w, h, rot: 0 }
  if (p <= 0) return box
  const vis = a ? Math.min(1, Math.max(0, (a.face - 0.12) * 5)) : 1
  g.globalAlpha *= vis
  if (vis <= 0) return box
  const q = ease('glide', Math.min(1, p * 1.6)),
    tq = ease('glide', Math.max(0, p * 1.6 - 0.6))
  g.strokeStyle = g.fillStyle = o.color
  g.lineWidth = Math.max(1, 2.2 * k)
  g.lineCap = 'round'
  if (a) {
    const ax = a.x * W,
      ay = a.y * H,
      right = cx > ax,
      ex = right ? cx - w / 2 - 14 * k : cx + w / 2 + 14 * k,
      bx = ex + (right ? -1 : 1) * Math.min(46 * k, Math.abs(ex - ax) * 0.4),
      pts = [
        [ax, ay],
        [bx, cy],
        [ex, cy],
      ],
      l1 = Math.hypot(bx - ax, cy - ay),
      l2 = Math.abs(ex - bx),
      L = (l1 + l2) * q
    g.beginPath()
    const s = Math.min(1, (9 * k) / Math.max(1, l1))
    g.moveTo(ax + (bx - ax) * s, ay + (cy - ay) * s)
    const u = Math.min(1, L / Math.max(1, l1))
    g.lineTo(ax + (bx - ax) * Math.max(s, u), ay + (cy - ay) * Math.max(s, u))
    if (L > l1) g.lineTo(bx + (ex - bx) * Math.min(1, (L - l1) / Math.max(1, l2)), cy)
    g.stroke()
    void pts
    g.beginPath()
    g.arc(ax, ay, 9 * k * Math.min(1, q * 2), 0, 7)
    g.stroke()
    g.beginPath()
    g.arc(ax, ay, 3.6 * k * Math.min(1, q * 2), 0, 7)
    g.fill()
  }
  g.globalAlpha *= tq
  if (o.bg) {
    const c = g.fillStyle
    g.fillStyle = o.bg
    g.beginPath()
    g.roundRect(
      cx - w / 2 - o.pad * k * 0.8,
      cy - h / 2 - o.pad * k * 0.4,
      w + o.pad * k * 1.6,
      h + o.pad * k * 0.8,
      o.radius * k
    )
    g.fill()
    g.fillStyle = c
  }
  g.textBaseline = 'middle'
  lines.forEach((l, i) => {
    const lw = g.measureText(l).width,
      x = o.align === 'left' ? cx - w / 2 : o.align === 'right' ? cx + w / 2 - lw : cx - lw / 2
    g.fillText(l, x, cy - h / 2 + lh * (i + 0.5) + o.size * k * 0.03)
  })
  return box
}
