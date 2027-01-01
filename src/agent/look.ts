import type { Doc } from '../core/doc'
import { Shooter } from '../core/exporter'
import { stage } from '../core/stage'
import { ensureFont } from '../fonts'
/** Start, middle and end of every shot, or of the chosen ones. */
export function shotTimes(d: Doc, only?: (string | number)[]) {
  const f = 1 / d.fps,
    S = d.shots?.length ? d.shots : [{ id: '', name: 'All', start: 0, end: d.duration }],
    pick = S.filter(
      (s, i) =>
        !only?.length || only.some(o => String(o) === String(i + 1) || String(o).toLowerCase() === s.name.toLowerCase())
    )
  if (!pick.length) throw new Error(`No such shot. There are: ${S.map((s, i) => `${i + 1} ${s.name}`).join(', ')}`)
  return pick
    .flatMap(s => [s.start + f * 2, (s.start + s.end) / 2, s.end - f * 2])
    .map(t => Math.round(t * d.fps) / d.fps)
}
/** Frames side by side with their times, as one picture. */
export async function contactSheet(
  d: Doc,
  times: number[],
  o: { engine: 'studio' | 'realtime'; width: number; spp?: number; columns?: number }
) {
  const S = stage!,
    w = Math.round(o.width / 2) * 2,
    h = Math.round((w * d.h) / d.w / 2) * 2,
    n = times.length,
    cols = Math.min(n, o.columns ?? (n === 1 ? 1 : n % 3 === 0 ? 3 : 4)),
    rows = Math.ceil(n / cols),
    bar = n > 1 ? 26 : 0,
    gap = n > 1 ? 6 : 0
  if (o.engine === 'studio') {
    await S.studioUp
    if (!S.pt) throw new Error('Studio needs WebGPU. Use engine "realtime".')
  }
  const c = new OffscreenCanvas(cols * w + (cols - 1) * gap, rows * (h + bar) + (rows - 1) * gap),
    g = c.getContext('2d')!
  g.fillStyle = '#1b1b1b'
  g.fillRect(0, 0, c.width, c.height)
  g.font = '500 14px "Inter Tight", sans-serif'
  g.textBaseline = 'middle'
  await S.lock()
  S.screens.max = Math.max(2048, Math.min(4096, w * 2))
  S.screens.dirty()
  try {
    await Promise.all(d.overlays.map(q => ensureFont(q.font, q.weight, q.italic)))
    const s = new Shooter(d, {
      kind: 'still',
      w,
      h,
      engine: o.engine,
      spp: o.spp ?? (o.engine === 'studio' ? 48 : 24),
      transparent: false,
      video: 'mp4',
      blur: false,
      fps: d.fps,
    } as any)
    for (let i = 0; i < n; i++) {
      const x = (i % cols) * (w + gap),
        y = ((i / cols) | 0) * (h + bar + gap),
        t = Math.min(d.duration, Math.max(0, times[i]))
      g.drawImage(await s.shot(t), x, y)
      if (bar) {
        const q = d.shots?.find(k => t >= k.start - 1e-6 && t < k.end)
        g.fillStyle = '#e8e8e8'
        g.fillText(`${t.toFixed(2)} s${q ? '   ' + q.name : ''}`, x + 8, y + h + bar / 2 + 1)
      }
    }
  } finally {
    S.unlock()
  }
  return c.convertToBlob(n === 1 ? { type: 'image/png' } : { type: 'image/jpeg', quality: 0.9 })
}
