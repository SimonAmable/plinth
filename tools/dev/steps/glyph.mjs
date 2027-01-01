export default async ({ p }) => {
  await p.evaluate(async () => {
    const t = await import('/src/engine/text3d.ts'),
      f = await import('/src/fonts.ts')
    await f.ensureFont('Bricolage Grotesque', 800, false)
    document.body.innerHTML =
      '<canvas width=1200 height=700 style="position:fixed;inset:0;z-index:9;background:#fff"></canvas>'
    const g = document.querySelector('canvas').getContext('2d')
    g.font = `800 330px ${f.family('Bricolage Grotesque')}`
    g.fillText('Slow', 40, 300)
    const m = t.text3d('Slow', 'Bricolage Grotesque', 800, false, 0.3)
    g.translate(500, 480)
    g.scale(330, -330)
    g.lineWidth = 0.002
    for (let i = 0; i < m.idx.length; i += 3) {
      const a = m.idx[i],
        b = m.idx[i + 1],
        c = m.idx[i + 2]
      if (m.nrm[a * 3 + 2] < 0.99) continue
      g.beginPath()
      for (const v of [a, b, c]) g.lineTo(m.pos[v * 3], m.pos[v * 3 + 1])
      g.closePath()
      g.fillStyle = '#9cf'
      g.fill()
      g.stroke()
    }
  })
}
