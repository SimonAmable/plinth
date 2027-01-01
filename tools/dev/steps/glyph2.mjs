export default async ({ p }) => {
  console.log(
    await p.evaluate(async () => {
      const src = await (await fetch('/src/engine/text3d.ts')).text()
      const mod = src
        .replace(
          'const tri = earcut(flat, hi);',
          'const tri = earcut(flat, hi); (window.__e ??= []).push({ n: flat.length / 2, flat: [...flat], hi });'
        )
        .replace(/from "\//g, `from "${location.origin}/`)
      const t = await import(URL.createObjectURL(new Blob([mod], { type: 'text/javascript' }))),
        f = await import('/src/fonts.ts')
      await f.ensureFont('Bricolage Grotesque', 800, false)
      t.text3d('Slow', 'Bricolage Grotesque', 800, false, 0.3)
      const w = window.__e.find(q => q.n && q.flat[0] > 0.6) ?? window.__e.at(-1),
        P = []
      for (let i = 0; i < w.flat.length; i += 2) P.push([w.flat[i], w.flat[i + 1]])
      const X = []
      const cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
      for (let i = 0; i < P.length; i++)
        for (let j = i + 2; j < P.length; j++) {
          const a = P[i],
            b = P[(i + 1) % P.length],
            c = P[j],
            d = P[(j + 1) % P.length]
          if ((j + 1) % P.length === i) continue
          if (cr(a, b, c) * cr(a, b, d) < 0 && cr(c, d, a) * cr(c, d, b) < 0) X.push([i, j])
        }
      return JSON.stringify({
        n: P.length,
        hi: w.hi,
        cross: X,
        pts: P.map(q => q.map(v => +v.toFixed(3)).join(',')).join(' '),
      })
    })
  )
}
