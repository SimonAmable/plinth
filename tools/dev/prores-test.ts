// node --experimental-strip-types tools/dev/prores-test.ts   encodes a test card and writes a .mov for ffmpeg to check
import { BufferTarget, MovOutputFormat, Output, EncodedPacket, EncodedVideoPacketSource } from 'mediabunny'
import fs from 'node:fs'
import { encodeProres } from '../../src/core/prores.ts'
const w = 1000,
  h = 562,
  px = new Uint8ClampedArray(w * h * 4)
for (let y = 0; y < h; y++)
  for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4,
      d = Math.hypot(x - 500, y - 281)
    px[i] = (x / w) * 255
    px[i + 1] = (y / h) * 255
    px[i + 2] = ((x >> 4) + (y >> 4)) & 1 ? 220 : 40
    px[i + 3] = Math.max(0, Math.min(255, (250 - d) * 6))
  }
fs.writeFileSync('out/pr.rgba', px)
const t0 = performance.now(),
  f = encodeProres(px, w, h)
console.log('encode', (performance.now() - t0).toFixed(0), 'ms', f.length, 'bytes')
const out = new Output({ format: new MovOutputFormat({ fastStart: false }), target: new BufferTarget() }),
  s = new EncodedVideoPacketSource('prores')
out.addVideoTrack(s, { frameRate: 30 })
await out.start()
for (let i = 0; i < 3; i++)
  await s.add(
    new EncodedPacket(f, 'key', i / 30, 1 / 30),
    i
      ? undefined
      : ({
          decoderConfig: {
            codec: 'ap4h',
            codedWidth: w,
            codedHeight: h,
            colorSpace: { primaries: 'bt709', transfer: 'bt709', matrix: 'bt709', fullRange: false },
          },
        } as any)
  )
await out.finalize()
fs.writeFileSync('out/pr.mov', new Uint8Array((out.target as BufferTarget).buffer!))
