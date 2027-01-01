import fs from 'node:fs'
export default async ({ p }) => {
  for (const [t, eng] of [
    ['hero', 'realtime'],
    ['desk', 'realtime'],
    ['set:concrete', 'realtime'],
    ['set:terrazzo', 'realtime'],
    ['hero', 'studio'],
  ])
    for (const az of [25, 80, 150, -120]) {
      const b = await p.evaluate(
        async ([t, az, eng]) => {
          await plinth.applyTemplate(t.startsWith('set:') ? 'hero' : t)
          plinth.edit(d => {
            if (t.startsWith('set:')) plinth.putSet(d, t.slice(4))
            d.tracks = {}
            d.cam.az = az
          })
          const b = await plinth.runJob({ kind: 'still', still: 'png', w: 480, h: 270, engine: eng, spp: 12, time: 0 })
          let s = ''
          for (const c of new Uint8Array(await b.arrayBuffer())) s += String.fromCharCode(c)
          return btoa(s)
        },
        [t, az, eng]
      )
      fs.writeFileSync(`out/t/o-${t.replace('set:', '')}-${eng}-${az}.png`, Buffer.from(b, 'base64'))
    }
}
