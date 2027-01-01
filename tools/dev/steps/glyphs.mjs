// Every letter of every bundled font: triangulated face area must match the polygon area of its own inset outline.
export default async ({ p }) => {
  const r = await p.evaluate(async () => {
    const t = await import('/src/engine/text3d.ts'),
      f = await import('/src/fonts.ts'),
      bad = []
    let n = 0
    for (const F of f.FONTS) {
      await f.ensureFont(F, 700, false)
      for (const ch of 'ABDEGKMNQRSVWXYZabdefgkmnpqrstvwxyz0123456789&@?!') {
        const m = t.text3d(ch, F, 700, false, 0.3)
        let a = 0,
          w = 0
        for (let i = 0; i < m.idx.length; i += 3) {
          const [A, B, C] = [m.idx[i] * 3, m.idx[i + 1] * 3, m.idx[i + 2] * 3]
          const x =
            ((m.pos[B] - m.pos[A]) * (m.pos[C + 1] - m.pos[A + 1]) -
              (m.pos[C] - m.pos[A]) * (m.pos[B + 1] - m.pos[A + 1])) /
            2
          if (m.nrm[A + 2] > 0.99) a += Math.abs(x)
          else if (m.nrm[A + 2] > 0.5 && m.nrm[A + 2] < 0.99) w += Math.abs(x)
        }
        const g = new OffscreenCanvas(500, 400).getContext('2d')
        g.font = `700 220px ${f.family(F)}`
        g.fillText(ch, 60, 270)
        const d = g.getImageData(0, 0, 500, 400).data
        let s = 0
        for (let i = 3; i < d.length; i += 4) s += d[i]
        const want = s / 255 / 220 / 220,
          e = (a + w) / want - 1
        n++
        if (Math.abs(e) > 0.035) bad.push(F + ' ' + ch + ' ' + (e * 100).toFixed(0) + '%')
      }
    }
    return { n, bad }
  })
  console.log(r.n, 'glyphs,', r.bad.length, 'off', r.bad.join('; '))
}
