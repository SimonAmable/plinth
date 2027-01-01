// node tools/dev/smoke.mjs [name]   every export format through the agent's render tool, small and short, on the built site. About 40 s
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { Host } from '../../bin/lib/host.mjs'
const only = process.argv[2],
  dir = path.resolve('out/smoke')
fs.mkdirSync(dir, { recursive: true })
const probe = f => {
  const r = JSON.parse(
    execFileSync('ffprobe', ['-v', 'error', '-of', 'json', '-show_streams', '-show_format', f], { encoding: 'utf8' })
  )
  const v = r.streams.find(s => s.codec_type === 'video')
  return `${v.codec_name} ${v.width}x${v.height} ${v.pix_fmt} ${(+r.format.duration || 0).toFixed(2)}s${r.streams.some(s => s.codec_type === 'audio') ? ' +sound' : ''}`
}
const rt = { engine: 'realtime' },
  short = { ...rt, size: '320x180', from: 0, to: 0.5, quality: 4 },
  still = { size: '320x180', time: 1, quality: 8 },
  JOBS = {
    'h264.mp4': short,
    'hevc.mp4': { ...short, codec: 'hevc' },
    'av1.mp4': { ...short, codec: 'av1' },
    'plain.webm': short,
    'alpha.webm': { ...short, transparent: true },
    'prores.mov': { ...short, transparent: true },
    'loop.gif': short,
    'frames.zip': short,
    'studio.mp4': { ...short, engine: 'studio', to: 0.25 },
    'frames.mp4': { ...short, engine: 'auto' },
    'frames.webm': { ...short, engine: 'auto' },
    'still.png': { ...still, transparent: true },
    'still.jpg': still,
    'still.webp': { ...still, ...rt },
  }
const h = new Host({ log: m => console.log('page:', m) })
await h.start()
await h.headless()
// a film with sound, so the soundtrack is part of the test
const wav = Buffer.alloc(44 + 96000 * 2)
wav.write('RIFF', 0)
wav.writeUInt32LE(wav.length - 8, 4)
wav.write('WAVEfmt ', 8)
wav.writeUInt32LE(16, 16)
wav.writeUInt16LE(1, 20)
wav.writeUInt16LE(1, 22)
wav.writeUInt32LE(48000, 24)
wav.writeUInt32LE(96000, 28)
wav.writeUInt16LE(2, 32)
wav.writeUInt16LE(16, 34)
wav.write('data', 36)
wav.writeUInt32LE(wav.length - 44, 40)
for (let i = 0; i < 96000; i++) wav.writeInt16LE(Math.sin(i / 17) * 8000, 44 + i * 2)
fs.writeFileSync(path.join(dir, 'tone.wav'), wav)
await h.tool('make_film', {
  base: dir,
  film: {
    name: 'Smoke',
    size: '1280x720',
    cast: { phone: { device: 'iphone', screen: 'page.html' } },
    shots: [{ seconds: 2, camera: [{ look: 'phone', angle: [20, 5] }, { angle: [0, 5] }] }],
    sound: [{ src: 'tone.wav' }],
  },
  files: { 'page.html': '<body style="background:#e33;font:80px sans-serif">Hello' },
})
let bad = 0
for (const [name, args] of Object.entries(JOBS)) {
  if (only && !name.includes(only)) continue
  const f = path.join(dir, name),
    t0 = Date.now()
  let say
  try {
    fs.rmSync(f, { force: true })
    await h.tool('render', { ...args, out: f })
    say = name.endsWith('.zip') ? `${fs.statSync(f).size} bytes` : probe(f)
    if (/\.(mp4|webm|mov)$/.test(name) && !say.includes('+sound')) throw new Error('no sound: ' + say)
  } catch (e) {
    bad++
    say = 'FAIL ' + e.message
  }
  console.log(name.padEnd(12), `${((Date.now() - t0) / 1000).toFixed(1)}s`.padStart(6), say)
}
await h.stop()
console.log(bad ? `${bad} failed` : 'all good')
process.exit(bad ? 1 : 0)
