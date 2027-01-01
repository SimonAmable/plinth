// frost on a glass device, seen from behind, and proof that Studio restarts after each change
export default async ({ p, shot }) => {
  p.on('pageerror', e => console.log('PAGEERROR', e.message))
  const bar = () =>
    p.evaluate(
      () =>
        (document.body.innerText.match(/(Ray tracing, pass \d+|Realtime view|Finished[^\n]*|[^\n]*passes?[^\n]*)/) ?? [
          '?',
        ])[0]
    )
  await p.evaluate(() =>
    plinth.edit(d => {
      d.cam.az = 160
      for (const k of Object.keys(d.tracks)) if (k.includes('az')) delete d.tracks[k]
    })
  )
  await p.waitForTimeout(500)
  for (const v of [0, 0.41, 1]) {
    await p.evaluate(
      v =>
        plinth.edit(d => {
          d.devices[0].frost = v
        }),
      v
    )
    const seen = []
    for (let i = 0; i < 9; i++) {
      await p.waitForTimeout(1000)
      seen.push(await bar())
    }
    console.log('frost', v, seen.join(' | '))
    await shot(`out/f/frost-${v}.png`)
  }
}
