import { LivePage, codeHints, langOf, type Lang } from './live'
import { ALL_FORMATS, AudioBufferSink, BlobSource, CanvasSink, Input } from 'mediabunny'
/** Media library: files stay in IndexedDB on this machine, decoded on demand. */
export interface MediaMeta {
  id: string
  name: string
  kind: 'image' | 'video' | 'audio' | 'model' | 'code'
  w: number
  h: number
  dur: number
  size: number
  hasAudio?: boolean
  thumb?: string
  lang?: Lang
  /** page width the code asks for, 0 to follow the display */ css?: number
}
export type Drawable = (ImageBitmap | HTMLCanvasElement | OffscreenCanvas) & { ver?: number }
export class Media {
  bitmap?: ImageBitmap
  /** a private copy: new frames do not wake the stage */ quiet = false
  private sink?: CanvasSink
  private it?: AsyncGenerator<any>
  private last?: { t: number; d: number; c: Drawable }
  private ahead?: any
  private busy?: Promise<Drawable | null>
  private audio?: Promise<AudioBuffer | null>
  constructor(
    public meta: MediaMeta,
    public blob: Blob
  ) {}
  static async from(blob: Blob, name: string, id = Math.random().toString(36).slice(2, 10)): Promise<Media> {
    const type = blob.type || '',
      ext = name.split('.').pop()!.toLowerCase(),
      kind: MediaMeta['kind'] = /^(glb|gltf)$/.test(ext)
        ? 'model'
        : /^(html?|jsx|tsx)$/.test(ext) || type === 'text/html'
          ? 'code'
          : type.startsWith('image') || /^(png|jpe?g|webp|avif|gif|svg)$/.test(ext)
            ? 'image'
            : type.startsWith('audio') || /^(mp3|wav|m4a|aac|ogg|flac)$/.test(ext)
              ? 'audio'
              : 'video'
    const m = new Media({ id, name, kind, w: 0, h: 0, dur: 0, size: blob.size }, blob)
    await m.open()
    if (kind === 'image' || kind === 'video') m.meta.thumb = await m.makeThumb()
    return m
  }
  async open() {
    const k = this.meta
    if (k.kind === 'code') {
      this.src = await this.blob.text()
      const h = codeHints(this.src)
      k.lang = langOf(k.name, this.src)
      k.css = h.width ?? 0
      k.dur = h.duration ?? 0
      k.w = 16
      k.h = 10
      return
    }
    if (k.kind === 'image') {
      this.bitmap = await decodeImage(this.blob)
      k.w = this.bitmap.width
      k.h = this.bitmap.height
    } else if (k.kind === 'video') {
      const inp = new Input({ source: new BlobSource(this.blob), formats: ALL_FORMATS }),
        v = await inp.getPrimaryVideoTrack()
      if (!v) throw new Error(`${k.name} has no video track this browser can read.`)
      if (!(await v.canDecode()))
        throw new Error(`This browser cannot decode the video codec in ${k.name}. Try an H.264 or VP9 file.`)
      k.w = await v.getDisplayWidth()
      k.h = await v.getDisplayHeight()
      k.dur = await inp.computeDuration()
      k.hasAudio = !!(await inp.getPrimaryAudioTrack())
      this.sink = new CanvasSink(v, { poolSize: 0, alpha: true })
    } else if (k.kind === 'audio') {
      const b = await this.audioBuffer()
      if (!b) throw new Error(`${k.name} could not be decoded.`)
      k.dur = b.duration
    }
  }
  src = ''
  private pages = new Map<string, LivePage>()
  /** Code laid out for a display `w` by `h` CSS pixels and drawn `px` pixels wide. */
  live(
    t: number,
    w: number,
    h: number,
    px: number,
    exact: boolean,
    props: Record<string, unknown> = {}
  ): Drawable | null | Promise<Drawable | null> {
    const s = this.meta.css ? this.meta.css / w : 1,
      W = Math.round(w * s),
      H = Math.round(h * s),
      k = W + 'x' + H + JSON.stringify(props)
    let p = this.pages.get(k)
    if (!p) {
      // a wall of phones can run the same file many times over; the one unused for longest makes room
      if (this.pages.size > 23) {
        const old = [...this.pages].find(([, q]) => q.idle)
        if (old) {
          old[1].dispose()
          this.pages.delete(old[0])
        }
      }
      p = new LivePage(this.src, this.meta.lang ?? 'html', W, H, props)
    } else this.pages.delete(k)
    this.pages.set(k, p)
    return p.at_(t, px, exact, () => this.quiet || onFrame?.())
  }
  get problems() {
    return [...this.pages.values()].map(p => p.error).filter(Boolean)
  }
  dispose() {
    for (const p of this.pages.values()) p.dispose()
    this.pages.clear()
  }
  audioBuffer() {
    return (this.audio ??= (async () => {
      try {
        return await new OfflineAudioContext(2, 48000, 48000).decodeAudioData(await this.blob.arrayBuffer())
      } catch {
        try {
          const inp = new Input({ source: new BlobSource(this.blob), formats: ALL_FORMATS }),
            a = await inp.getPrimaryAudioTrack()
          if (!a) return null
          const dur = await inp.computeDuration(),
            sr = await a.getSampleRate(),
            out = new AudioBuffer({ length: Math.ceil(dur * sr) + 1, sampleRate: sr, numberOfChannels: 2 })
          for await (const { buffer, timestamp } of new AudioBufferSink(a).buffers())
            for (let c = 0; c < 2; c++) {
              const s = buffer.getChannelData(Math.min(c, buffer.numberOfChannels - 1)),
                o = Math.max(0, Math.round(timestamp * sr))
              out.getChannelData(c).set(s.subarray(0, Math.max(0, out.length - o)), o)
            }
          return out
        } catch {
          return null
        }
      }
    })())
  }
  /** Frame showing at time t. `exact` waits for the decoder; otherwise the newest decoded frame comes back at once. */
  frame(t: number, exact: boolean): Drawable | null | Promise<Drawable | null> {
    if (this.meta.kind === 'image') return this.bitmap ?? null
    if (this.meta.kind !== 'video') return null
    t = Math.min(Math.max(0, t), Math.max(0, this.meta.dur - 1e-3))
    const l = this.last
    if (l && t >= l.t - 1e-4 && t < l.t + l.d - 1e-4) return l.c
    if (!exact) {
      if (!this.busy)
        this.busy = this.seek(t).finally(() => {
          this.busy = undefined
          if (!this.quiet) onFrame?.()
        })
      return l?.c ?? null
    }
    return (this.busy ?? Promise.resolve(null)).then(() => {
      const q = this.last
      return q && t >= q.t - 1e-4 && t < q.t + q.d - 1e-4 ? q.c : this.seek(t)
    })
  }
  private async seek(t: number): Promise<Drawable | null> {
    const l = this.last
    if (!this.it || !l || t < l.t - 1e-4 || t > l.t + 1.5) {
      await this.it?.return(undefined)
      this.it = this.sink!.canvases(t)
      this.ahead = undefined
      this.last = undefined
    }
    for (;;) {
      const n = this.ahead ?? (await this.it!.next()).value
      this.ahead = undefined
      if (!n) {
        this.it = undefined
        if (this.last) this.last.d = 1e9
        return this.last?.c ?? null
      }
      if (this.last && n.timestamp > t + 1e-4) {
        this.ahead = n
        this.last.d = Math.max(this.last.d, n.timestamp - this.last.t)
        return this.last.c
      }
      this.last = { t: n.timestamp, d: n.duration || 1 / 30, c: n.canvas }
      if (t < n.timestamp + (n.duration || 1 / 30) - 1e-4) return n.canvas
    }
  }
  private async makeThumb() {
    const f = await this.frame(Math.min(0.5, this.meta.dur * 0.2), true)
    if (!f) return
    const s = 200 / Math.max(f.width, f.height),
      c = new OffscreenCanvas(Math.max(1, (f.width * s) | 0), Math.max(1, (f.height * s) | 0))
    c.getContext('2d')!.drawImage(f, 0, 0, c.width, c.height)
    return URL.createObjectURL(await c.convertToBlob({ type: 'image/webp', quality: 0.8 }))
  }
}
/** Moving pictures that are not on a display: the backdrop and flat layers. Holds the frame each one shows right now. */
const showing = new Map<string, Drawable>()
export const picture = (id = ''): Drawable | null => {
  const m = library.get(id)
  return !m ? null : m.meta.kind === 'video' ? (showing.get(id) ?? null) : (m.bitmap ?? null)
}
/** Get the frames for time t ready. They loop. */
export function readyPictures(ids: string[], t: number, exact: boolean): Promise<unknown>[] {
  const wait: Promise<unknown>[] = []
  for (const id of new Set(ids)) {
    const m = library.get(id)
    if (m?.meta.kind !== 'video') continue
    const f = m.frame(m.meta.dur > 0 ? t % m.meta.dur : 0, exact),
      put = (c: Drawable | null) => {
        if (c) showing.set(id, c)
      }
    if (f instanceof Promise) wait.push(f.then(put))
    else put(f)
  }
  return wait
}
export let onFrame: (() => void) | undefined
export const setOnFrame = (f: () => void) => {
  onFrame = f
}
async function decodeImage(b: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(b, { colorSpaceConversion: 'default' })
  } catch {
    const u = URL.createObjectURL(b),
      i = new Image()
    i.src = u
    await i.decode()
    const w = i.naturalWidth || 1200,
      h = i.naturalHeight || 1200,
      k = b.type.includes('svg') ? Math.max(1, 2000 / Math.max(w, h)) : 1,
      c = new OffscreenCanvas(w * k, h * k)
    c.getContext('2d')!.drawImage(i, 0, 0, w * k, h * k)
    URL.revokeObjectURL(u)
    return c.transferToImageBitmap()
  }
}

// ── storage ───────────────────────────────────────────────────────────────
export const library = new Map<string, Media>()
let dbp: Promise<IDBDatabase> | undefined
const db = () =>
  (dbp ??= new Promise((ok, no) => {
    const r = indexedDB.open('plinth', 1)
    r.onupgradeneeded = () => {
      for (const s of ['media', 'docs', 'kv']) r.result.createObjectStore(s, { keyPath: 'id' })
    }
    r.onsuccess = () => ok(r.result)
    r.onerror = () => no(r.error)
  }))
const run = async <T>(store: string, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const d = await db()
  return new Promise((ok, no) => {
    const r = f(d.transaction(store, mode).objectStore(store))
    r.onsuccess = () => ok(r.result)
    r.onerror = () => no(r.error)
  })
}
export const store = {
  put: (s: string, v: any) => run(s, 'readwrite', o => o.put(v)),
  get: (s: string, id: string) => run<any>(s, 'readonly', o => o.get(id)),
  all: (s: string) => run<any[]>(s, 'readonly', o => o.getAll()),
  del: (s: string, id: string) => run(s, 'readwrite', o => o.delete(id)),
}
export async function addFile(f: Blob, name = (f as File).name ?? 'Pasted image', id?: string) {
  const m = await Media.from(f, name, id)
  library.set(m.meta.id, m)
  try {
    await store.put('media', { id: m.meta.id, name, blob: f, t: Date.now() })
  } catch {
    /* private mode: keep it in memory */
  }
  return m
}
export async function loadMedia(ids: Iterable<string>) {
  for (const id of ids) {
    if (library.has(id)) continue
    const r = await store.get('media', id)
    if (r)
      try {
        library.set(id, await Media.from(r.blob, r.name, id))
      } catch (e) {
        console.warn(e)
      }
  }
}
