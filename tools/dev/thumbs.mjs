// node tools/dev/thumbs.mjs t|f|d|s|l|w [from] [count] [ids]   renders library thumbnails into public/thumbs with the app's own exporter. f is the small film a template plays under the pointer, w the wallpapers
import fs from 'node:fs'
import { withPage } from './chrome.mjs'
const [kind = 't', from = '0', count = '99', only] = process.argv.slice(2)
fs.mkdirSync('public/thumbs', { recursive: true })
await withPage(
  async p => {
    await p.goto((process.env.BASE ?? 'http://127.0.0.1:5199') + '/?template=hero')
    await p.waitForFunction('window.plinth?.stage?.pt', null, { timeout: 30000 })
    const ids = await p.evaluate(
      k =>
        ({
          t: plinth.TEMPLATES,
          f: plinth.TEMPLATES,
          w: plinth.PAPERS,
          d: plinth.DEVICES,
          s: plinth.SETS,
          l: plinth.RIGS,
        })[k].map(q => q.id),
      kind
    )
    for (const id of ids.slice(+from, +from + +count).filter(i => !only || only.split(',').includes(i))) {
      const t0 = Date.now(),
        b = await p.evaluate(
          async ([kind, id]) => {
            const P = plinth
            let d,
              t = 0,
              w = 480,
              h = 360
            const dev = (def, o = {}) => {
              const v = P.newDevice(def, { screens: { main: P.newScreen() }, ...o })
              if (!v.ground) v.y = P.restY(v)
              return v
            }
            const base = (o = {}) => {
                const d = P.newDoc({ w: 1600, h: 1200 })
                Object.assign(d.cam, { focal: 85, fstop: 8, el: 7 }, o)
                return d
              },
              fit = (d, hh, f) => {
                d.cam.dist = ((hh / f) * d.cam.focal) / 27
              }
            if (kind === 't' || kind === 'f') {
              const T = P.TEMPLATES.find(q => q.id === id)
              d = T.make()
              t = T.at ?? 3
              if (d.bg.kind === 'none' && d.set.kind === 'none') Object.assign(d.bg, { kind: 'color', c0: '#e6e6e8' })
              if (d.w > d.h) {
                w = Math.round((480 * (d.w / d.h)) / (4 / 3))
                h = 360
              } else {
                h = Math.round((480 * d.h) / d.w)
                if (T.kind !== 'Store') h = Math.min(h, 860)
              }
            }
            if (kind === 'd') {
              d = base({ az: 0 })
              const D = P.DEVICES.find(q => q.id === id),
                big = Math.max(...D.size)
              P.applyRig(d, 'daylight')
              P.putSet(d, 'cyc', { color: '#d3d8d6' })
              const s = D.size,
                tb = ['macbook-pro-14', 'studio-display'].includes(id)
              d.devices =
                D.group === 'Phones'
                  ? [
                      dev(id, { ry: 152, x: -s[0] * 0.56, color: 0 }),
                      dev(id, { ry: -18, x: s[0] * 0.56, z: 3, color: 0 }),
                    ]
                  : [
                      dev(id, {
                        ry: id.startsWith('watch') ? 22 : -22,
                        ...(id === 'iphone-duo' ? { params: { open: 128 }, ry: -8 } : {}),
                        ...(id.startsWith('watch') ? { ground: true } : {}),
                      }),
                    ]
              const H = id.startsWith('watch')
                ? s[1] * (id === 'watch-46' ? 0.93 : 1.02)
                : id === 'macbook-pro-14'
                  ? 23
                  : id === 'studio-display'
                    ? 48
                    : id === 'card'
                      ? 10
                      : s[1]
              d.cam.ty = H * 0.47
              if (id === 'macbook-pro-14') {
                d.cam.el = 14
                d.cam.ty = 8
              }
              fit(
                d,
                Math.max(
                  H,
                  D.group === 'Phones'
                    ? s[0] * 2.4 * 0.75
                    : (id === 'macbook-pro-14' ? 34 : id === 'studio-display' ? 64 : s[0] * 1.05) * 0.75
                ),
                0.78
              )
            }
            if (kind === 's') {
              d = base({ az: 20, el: 13, focal: 60 })
              d.cam.ty = 5.6
              P.applyRig(
                d,
                id === 'water'
                  ? 'water'
                  : ['concrete', 'marble', 'terrazzo', 'linen'].includes(id)
                    ? 'window'
                    : 'daylight'
              )
              P.putSet(d, id)
              if (id === 'none') {
                d.bg.kind = 'mesh'
                Object.assign(d.bg, { c0: '#f3d9c4', c1: '#e7a58a', c2: '#b7cdd6', c3: '#7fa3b8' })
              }
              d.devices = [dev('iphone-18-pro', { ry: -20 })]
              fit(d, 15, 0.62)
            }
            if (kind === 'l') {
              d = base({ az: 12, el: 9, focal: 80 })
              d.cam.ty = 6.4
              P.applyRig(d, id)
              P.putSet(d, 'plinth', { color: '#d6d3ce', color2: '#c4c0ba' })
              d.devices = [dev('iphone-18-pro', { ry: 156, color: 0 })]
              fit(d, 15, 0.6)
            }
            if (kind === 'w') {
              d = base()
              P.putPaper(d, id)
              d.cam.ty = 1e4
            }
            const film = kind === 'f',
              k = film ? 336 / w : 1
            const b = await P.runJob(
              {
                kind: film ? 'video' : 'still',
                w: Math.round((w * k) / 2) * 2,
                h: Math.round((h * k) / 2) * 2,
                engine: film || kind === 'w' ? 'realtime' : 'studio',
                spp: film ? 8 : 96,
                transparent: false,
                still: 'webp',
                video: 'mp4',
                fps: 24,
                from: 0,
                to: film ? Math.min(8, d.duration) : 1,
                bitrate: 0.5,
                blur: film,
                audio: false,
                time: t,
              },
              d
            )
            return new Promise(r => {
              const f = new FileReader()
              f.onload = () => r(f.result.split(',')[1])
              f.readAsDataURL(b)
            })
          },
          [kind, id]
        )
      fs.writeFileSync(
        kind === 'f' ? `public/thumbs/t-${id}.mp4` : `public/thumbs/${kind}-${id}.webp`,
        Buffer.from(b, 'base64')
      )
      console.log(id, Date.now() - t0)
    }
  },
  { profile: 'app' }
)
