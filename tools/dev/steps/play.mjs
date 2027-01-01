export default async ({ p, shot }) => {
  const r = await p.evaluate(async () => {
    plinth.useApp.setState({ playing: true })
    const g = []
    let l = performance.now()
    const t0 = l
    await new Promise(ok => {
      const f = t => {
        g.push(t - l)
        l = t
        t - t0 < 4500 ? requestAnimationFrame(f) : ok()
      }
      requestAnimationFrame(f)
    })
    g.splice(0, 30)
    g.sort((a, b) => a - b)
    return {
      fps: 1000 / (g.reduce((a, b) => a + b) / g.length),
      p95: g[(g.length * 0.95) | 0],
      q: plinth.stage.q,
      size: [plinth.stage.W, plinth.stage.H],
    }
  })
  console.log(process.env.Q, JSON.stringify(r))
  await shot('out/t/play.png')
}
