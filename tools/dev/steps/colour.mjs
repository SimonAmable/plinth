// Colour fidelity: a swatch card on a face-on screen must come back unchanged from both renderers.
export default async ({ p, c }) => {
  p.on('console', m => m.type() === 'error' && console.log('CONSOLE', m.text().slice(0, 300)))
  const r = await p.evaluate(async () => {
    const cols = [
        '#ff7a59',
        '#5f8bff',
        '#ffffff',
        '#ff0000',
        '#00ff00',
        '#0000ff',
        '#ffc145',
        '#1fb58f',
        '#808080',
        '#000000',
        '#ff2d92',
        '#f6f7fb',
      ],
      cv = new OffscreenCanvas(1200, 2600),
      g = cv.getContext('2d')
    cols.forEach((q, i) => {
      g.fillStyle = q
      g.fillRect((i % 3) * 400, ((i / 3) | 0) * 650, 400, 650)
    })
    const f = new File([await cv.convertToBlob()], 'sw.png', { type: 'image/png' })
    await plinth.takeFiles([f])
    await new Promise(r => setTimeout(r, 400))
    const out = {}
    for (const eng of ['studio', 'realtime'])
      for (const tone of ['neutral', 'film', 'soft']) {
        plinth.edit(d => {
          d.grade = {
            ...d.grade,
            tone,
            bloom: 0,
            halation: 0,
            vignette: 0,
            grain: 0,
            contrast: 0,
            saturation: 1,
            temperature: 0,
            tint: 0,
            lift: 0,
            aberration: 0,
          }
        })
        const b = await plinth.runJob({
          kind: 'still',
          still: 'png',
          w: 330,
          h: 717,
          engine: eng,
          spp: 12,
          time: 0,
          transparent: false,
        })
        const im = await createImageBitmap(b),
          q = new OffscreenCanvas(im.width, im.height),
          x = q.getContext('2d')
        x.drawImage(im, 0, 0)
        let worst = 0,
          line = []
        cols.forEach((h, i) => {
          const u = 0.13 + (0.75 * ((i % 3) + 0.5)) / 3,
            v = 0.19 + (0.73 * (((i / 3) | 0) + 0.5)) / 4,
            got = [...x.getImageData((u * im.width) | 0, (v * im.height) | 0, 1, 1).data].slice(0, 3),
            want = [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16)),
            e = Math.max(...got.map((g, k) => Math.abs(g - want[k])))
          worst = Math.max(worst, e)
          if (e > 8) line.push(h + ' -> ' + got)
        })
        out[eng + ' ' + tone] = { worst, off: line }
      }
    return out
  })
  console.log(JSON.stringify(r, null, 1))
}
