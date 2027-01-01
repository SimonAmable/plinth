import fs from 'node:fs'
// JOBS="mp4:realtime:0.8,png:studio" — every export format through the real exporter
export default async ({ p }) => {
  p.on('pageerror', e => console.log('PAGEERROR', e.message))
  const send = async (file, type) =>
    p.evaluate(
      async ([b, n, t]) =>
        plinth.takeFiles([new File([Uint8Array.from(atob(b), c => c.charCodeAt(0))], n, { type: t })]),
      [fs.readFileSync(file).toString('base64'), file.split('/').pop(), type]
    )
  await send('out/t/v.mp4', 'video/mp4')
  await send('out/t/m.mp3', 'audio/mpeg')
  await p.waitForTimeout(500)
  console.log(
    await p.evaluate(() => JSON.stringify([plinth.app().doc.audio.length, plinth.app().toasts.map(t => t.text)]))
  )
  for (const q of process.env.JOBS.split(',')) {
    const [f, engine, dur = '0.8', w = '960', h = '540', spp = '12', tr = ''] = q.split(':'),
      still = ['png', 'jpeg', 'webp'].includes(f),
      r = await p.evaluate(
        async a => {
          const t0 = performance.now()
          try {
            const b = await plinth.runJob({
              kind: a.still ? 'still' : 'video',
              w: a.w,
              h: a.h,
              engine: a.engine,
              spp: a.spp,
              transparent: a.tr,
              still: a.still ? a.f : 'png',
              video: a.still ? 'mp4' : a.f,
              fps: 30,
              from: 0.4,
              to: 0.4 + a.dur,
              bitrate: 12,
              blur: true,
              audio: true,
              time: 0.5,
            })
            const u = new Uint8Array(await b.arrayBuffer())
            let s = ''
            for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768))
            return { ms: Math.round(performance.now() - t0), b: btoa(s) }
          } catch (e) {
            return { err: String(e.stack ?? e) }
          }
        },
        { f, engine, still, dur: +dur, w: +w, h: +h, spp: +spp, tr: !!tr }
      )
    const ext = { hevc: 'mp4', av1: 'mp4', 'webm-alpha': 'webm', prores: 'mov', 'png-seq': 'zip' }[f] ?? f,
      name = `out/t/x-${f}-${engine}${tr}.${ext}`
    if (r.err) console.log(q, 'ERR', r.err.slice(0, 400))
    else {
      fs.writeFileSync(name, Buffer.from(r.b, 'base64'))
      console.log(name, r.ms + ' ms', (fs.statSync(name).size / 1024).toFixed(0) + ' KB')
    }
  }
}
