/* Runs inside a page before any of its own code. Replaces every clock the page can read, so that seek(t) always lands on
   the same picture. Plain JavaScript with no imports: it is injected into live screens and into pages filmed by `plinth capture`. */
export function installClock(opts) {
  if (window.__plinth) return
  const N = {
    setTimeout: window.setTimeout.bind(window),
    raf: window.requestAnimationFrame.bind(window),
    Date: window.Date,
  }
  const base = N.Date.UTC(2026, 5, 9, 9, 41, 0) + new N.Date().getTimezoneOffset() * 60000
  let now = 0,
    id = 1,
    seed = 7,
    pure = true,
    held = false
  const timers = new Map(),
    frames = new Map(),
    hooks = [],
    born = new WeakMap(),
    done = new WeakSet()
  const guard = (f, a) => {
    try {
      f(...(a ?? []))
    } catch (e) {
      console.error(e)
    }
  }
  try {
    Object.defineProperty(performance, 'now', { value: () => now, configurable: true })
  } catch {}
  window.Date = class extends N.Date {
    constructor(...a) {
      if (a.length) super(...a)
      else super(base + now)
    }
    static now() {
      return base + now
    }
  }
  Math.random = () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  window.setTimeout = (f, ms = 0, ...a) => {
    pure = false
    timers.set(id, { at: now + Math.max(0, +ms || 0), f: typeof f === 'function' ? f : () => (0, eval)(f), a })
    return id++
  }
  window.setInterval = (f, ms = 0, ...a) => {
    pure = false
    const e = Math.max(4, +ms || 0)
    timers.set(id, { at: now + e, every: e, f, a })
    return id++
  }
  window.clearTimeout = window.clearInterval = i => {
    timers.delete(i)
  }
  window.requestAnimationFrame = f => {
    pure = false
    frames.set(id, f)
    return id++
  }
  window.cancelAnimationFrame = i => {
    frames.delete(i)
  }
  const animations = () => {
    for (const a of document.getAnimations({ subtree: true })) {
      if (done.has(a)) continue
      if (!born.has(a)) {
        born.set(a, now)
        if (now > 0) pure = false
        try {
          a.pause()
        } catch {}
      }
      const end = Number(a.effect?.getComputedTiming().endTime ?? 0),
        t = (now - born.get(a)) * (a.playbackRate || 1)
      if (t >= end && Number.isFinite(end)) {
        done.add(a)
        try {
          a.finish()
        } catch {
          a.currentTime = end
        }
        if (pure || opts?.keep) {
          /* kept so a seek backwards can rewind it */ kept.add(a)
        }
      } else a.currentTime = t
    }
  }
  const kept = new Set()
  const step = to => {
    while (now < to - 1e-6) {
      now = Math.min(to, now + 1000 / 60)
      for (let n = 0; n < 200; n++) {
        let k = -1,
          b = null
        for (const [i, t] of timers)
          if (t.at <= now + 1e-6 && (!b || t.at < b.at)) {
            k = i
            b = t
          }
        if (!b) break
        if (b.every) b.at += b.every
        else timers.delete(k)
        guard(b.f, b.a)
      }
      const q = [...frames.values()]
      frames.clear()
      for (const f of q) guard(f, [now])
      animations()
    }
  }
  const seenPics = new WeakMap()
  const api = (window.plinth = {
    t: 0,
    w: innerWidth,
    h: innerHeight,
    props: opts?.props ?? {},
    /** f(seconds) is called for every frame: draw from the time alone and scrubbing is free */ onFrame(f) {
      hooks.push(f)
      if (!held) f(now / 1000)
    },
    wait() {
      waits++
      return () => {
        waits--
      }
    },
  })
  let waits = 0,
    careful = true
  window.__plinth = {
    get pure() {
      return pure
    },
    get waits() {
      return waits
    },
    get now() {
      return now
    },
    native: N,
    /** true when the page could go straight there; false means reload it and play forward */
    async seek(t, exact) {
      const to = t * 1000
      if (to < now - 1e-6) {
        if (!pure) return false
        now = to
        for (const a of kept) {
          done.delete(a)
          try {
            a.pause()
          } catch {}
        }
        kept.clear()
      }
      step(to)
      animations()
      api.t = t
      for (const f of hooks) guard(f, [t])
      window.dispatchEvent(new CustomEvent('plinth:frame', { detail: t }))
      careful = exact
      return true
    },
    async settle() {
      const t = api.t
      // a picture that has just been added would be missing from this frame
      await Promise.all(
        [...document.images].map(async e => {
          if (seenPics.get(e) === e.currentSrc && e.currentSrc) return
          e.decoding = 'sync'
          e.loading = 'eager'
          const ok = e.decode().catch(() => {})
          if (careful) await Promise.race([ok, new Promise(r => N.setTimeout(r, 8000))])
          if (e.complete) seenPics.set(e, e.currentSrc)
        })
      )
      await Promise.all(
        [...document.querySelectorAll('video')].map(async e => {
          e.pause()
          e.muted = true
          if (e.readyState < 1) {
            if (!careful) return
            await new Promise(r => {
              e.addEventListener('loadedmetadata', r, { once: true })
              e.addEventListener('error', r, { once: true })
              N.setTimeout(r, 8000)
            })
          }
          // `data-start` is the moment the clip begins, in page time
          const d = e.duration || 0,
            s = Math.max(0, t - (+e.dataset.start || 0)),
            q = (e.loop && d ? s % d : Math.min(s, Math.max(0, d - 0.02))) + 0.002
          if (Math.abs(e.currentTime - q) < 0.008 && e.readyState > 1) return
          if (!careful) {
            e.currentTime = q
            return
          }
          await new Promise(r => {
            e.addEventListener('seeked', r, { once: true })
            e.currentTime = q
            N.setTimeout(r, 2000)
          })
        })
      )
      await document.fonts.ready
      await Promise.all(
        [...document.images].map(i =>
          i.complete
            ? 0
            : new Promise(r => {
                i.onload = i.onerror = r
                N.setTimeout(r, 8000)
              })
        )
      )
      for (let n = 0; n < 200 && waits > 0; n++) await new Promise(r => N.setTimeout(r, 25))
    },
  }
}
