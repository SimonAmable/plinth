import { createRoot } from 'react-dom/client'
import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, ArrowDown, ArrowRight, Play, Pause, Volume2, VolumeX, Maximize, X, Menu } from 'lucide-react'
import '@fontsource-variable/inter-tight'
import './landing.css'
import { Metal, MetalText } from './metal'

const light = new URLSearchParams(location.search).get('view') === 'gallery'
const repo = 'https://github.com/SimonAmable/plinth'
const film = 'reel/plinth.mp4'
const samples = [
  ['nightdesk', 'Night desk', 'Laptop'],
  ['halo', 'Halo', 'Lighting'],
  ['pair', 'In sync', 'Multi-device'],
  ['pearl', 'Pearl', 'Phone'],
  ['city', 'City lights', 'Environment'],
  ['macro', 'Close up', 'Macro'],
]
const time = (n: number) =>
  '00:' + String(Math.floor(n)).padStart(2, '0') + ':' + String(Math.floor(n * 30) % 30).padStart(2, '0')
function Brand() {
  return (
    <a href={light ? '?view=gallery' : './'} className="logo">
      <MetalText brand>Plinth</MetalText>
    </a>
  )
}
function Studio() {
  return (
    <a className="cta metal-button" href="?studio">
      <Metal />
      Open Studio <ArrowUpRight size={18} />
    </a>
  )
}
function Header() {
  const [open, set] = useState(false)
  return (
    <header>
      <Brand />
      <nav className={open ? 'open' : ''} onClick={() => set(false)}>
        <a href="#templates">Templates</a>
        <a href="#agents">Agents</a>
        <a href={repo + '#readme'}>Docs</a>
        <a href={repo}>
          <ArrowUpRight size={16} />
          GitHub
        </a>
      </nav>
      <Studio />
      <button className="menu" onClick={() => set(!open)} aria-label="Menu" aria-expanded={open}>
        {open ? <X /> : <Menu />}
      </button>
    </header>
  )
}
function FilmDialog({ close }: { close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      onClose={close}
      onClick={e => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <button autoFocus onClick={close} aria-label="Close film">
        <X />
      </button>
      <video src={film} controls autoPlay playsInline aria-label="Plinth launch film" />
    </dialog>
  )
}
function Sequence({ watch }: { watch: () => void }) {
  const section = useRef<HTMLElement>(null),
    video = useRef<HTMLVideoElement>(null)
  const backdrop = useRef<HTMLCanvasElement>(null)
  const jump = useRef<(value: number) => void>(null)
  const [progress, set] = useState(0)
  useEffect(() => {
    const area = section.current!,
      v = video.current!
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const portrait = matchMedia('(orientation: portrait)')
    const position = () => {
      const span = Math.max(1, area.offsetHeight - innerHeight)
      return Math.min(1, Math.max(0, -area.getBoundingClientRect().top / span))
    }
    let target = position()
    let current = target
    let frame = 0
    let previous = 0
    const seek = () => {
      const seconds = Math.round(current * 470) / 30
      if (v.readyState >= 1 && !v.seeking && Math.abs(v.currentTime - seconds) > 0.015) v.currentTime = seconds
    }
    const paint = () => {
      if (portrait.matches && v.readyState >= 2) backdrop.current?.getContext('2d')?.drawImage(v, 0, 0, 160, 90)
    }
    const display = (value: number) => {
      current = value
      set(value)
      seek()
    }
    // Ease only the film and playhead. Native scrolling stays responsive.
    const tick = (now: number) => {
      const remaining = (current - target) * Math.exp(-Math.max(0, now - previous) / 90)
      previous = now
      display(Math.abs(remaining) < 0.0005 ? target : target + remaining)
      frame = current === target ? 0 : requestAnimationFrame(tick)
    }
    const update = () => {
      target = position()
      if (!frame && current !== target) {
        previous = performance.now()
        frame = requestAnimationFrame(tick)
      }
    }
    jump.current = value => {
      cancelAnimationFrame(frame)
      frame = 0
      target = value
      display(value)
    }
    display(target)
    paint()
    v.addEventListener('loadeddata', paint)
    v.addEventListener('seeked', paint)
    window.addEventListener('resize', paint)
    window.addEventListener('scroll', update)
    window.addEventListener('resize', update)
    v.addEventListener('loadedmetadata', seek)
    v.addEventListener('seeked', seek)
    return () => {
      cancelAnimationFrame(frame)
      jump.current = null
      v.removeEventListener('loadeddata', paint)
      v.removeEventListener('seeked', paint)
      window.removeEventListener('resize', paint)
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
      v.removeEventListener('seeked', seek)
      v.removeEventListener('loadedmetadata', seek)
    }
  }, [])
  const scrub = (p: number) => {
    jump.current?.(p)
    const el = section.current!
    window.scrollTo({ top: el.offsetTop + p * (el.offsetHeight - innerHeight), behavior: 'instant' })
  }
  const fade = Math.min(progress * 20, 1)
  // Keep the on-screen copy in view when a desktop is narrower than the film.
  const shotFrame = Math.round(progress * 470)
  const focus =
    shotFrame >= 257 && shotFrame < 300
      ? '78%'
      : (shotFrame >= 171 && shotFrame < 257) || (shotFrame >= 343 && shotFrame < 386)
        ? '18%'
        : '50%'
  return (
    <section ref={section} className="sequence">
      <div className="pin">
        <Header />
        <div className="canvas">
          <canvas ref={backdrop} className="backdrop" width={160} height={90} aria-hidden />
          <video
            ref={video}
            style={{ objectPosition: focus + (shotFrame >= 407 ? ' 73%' : ' 50%') }}
            className={'scrub' + (fade === 1 ? ' scrubbing' : '')}
            muted
            playsInline
            preload="auto"
            src={film}
            poster="reel/opening.jpg"
            aria-label="Scroll to scrub the Plinth launch film"
          />
          <div className="scene" style={{ opacity: 1 - fade, display: fade === 1 ? 'none' : undefined }}>
            <div className="pitch">
              <h1>
                <MetalText>Product films,</MetalText>
                <br />
                <MetalText>in your browser.</MetalText>
              </h1>
              <p>Turn screenshots, websites and videos into cinematic 3D mockups. Free and open source.</p>
              <div className="actions">
                <Studio />
                <button className="watch" onClick={watch}>
                  <span className="play-icon">
                    <Metal shape="play" />
                  </span>{' '}
                  Watch film
                </button>
              </div>
            </div>
          </div>
        </div>
        <div className="deck">
          <div className="decktop">
            <button onClick={watch} aria-label="Play film with sound">
              <span className="play-icon">
                <Metal shape="play" />
              </span>
              {time(progress * 15.66)} <span>/ 00:15:21</span>
            </button>
            <span className="hint">
              <ArrowDown size={14} />
              {progress > 0.99 ? 'Explore templates' : 'Scroll to scrub'}
            </span>
            <button onClick={watch} aria-label="Open film player">
              <Maximize size={16} />
            </button>
          </div>
          <div className="track">
            <div className="ruler" />
            <div className="frames" />
            <i style={{ left: progress * 100 + '%' }} />
            <input
              aria-label="Film position"
              type="range"
              min={0}
              max={470}
              value={Math.round(progress * 470)}
              onChange={e => scrub(+e.target.value / 470)}
            />
          </div>
        </div>
      </div>
    </section>
  )
}
function Gallery() {
  const ref = useRef<HTMLVideoElement>(null)
  const [playing, set] = useState(false),
    [muted, mute] = useState(false),
    [pos, seek] = useState(0)
  const toggle = () => {
    const v = ref.current!
    if (v.paused) void v.play()
    else v.pause()
  }
  return (
    <>
      <Header />
      <section className="gallery">
        <div className="intro">
          <h1>
            Your app,
            <br />
            <MetalText>in motion.</MetalText>
          </h1>
          <div>
            <p>
              A free, open-source studio for 3D product films. Pick a device, direct the camera and export right in your
              browser.
            </p>
            <Studio />
          </div>
        </div>
        <div className="player">
          <video
            ref={ref}
            className={playing || pos > 0 ? 'playing' : undefined}
            poster="reel/poster.jpg"
            src={film}
            playsInline
            muted={muted}
            onClick={toggle}
            onPlay={() => set(true)}
            onPause={() => set(false)}
            onTimeUpdate={e => seek(e.currentTarget.currentTime)}
            aria-label="Plinth launch film"
          />
          {!playing && (
            <button className="bigplay metal-button" onClick={toggle} aria-label="Play launch film">
              <Metal />
              <Play fill="currentColor" />
            </button>
          )}
          <div className="transport">
            <button aria-label={playing ? 'Pause' : 'Play'} onClick={toggle}>
              {playing ? <Pause /> : <Play />}
            </button>
            <span>{time(pos)}</span>
            <input
              type="range"
              aria-label="Film position"
              min="0"
              max="15.7"
              step=".01"
              value={pos}
              onChange={e => (ref.current!.currentTime = +e.target.value)}
            />
            <button aria-label={muted ? 'Unmute' : 'Mute'} onClick={() => mute(!muted)}>
              {muted ? <VolumeX /> : <Volume2 />}
            </button>
            <button aria-label="Full screen" onClick={() => ref.current!.requestFullscreen()}>
              <Maximize />
            </button>
          </div>
        </div>
        <div className="caption">
          <span>01 / Plinth launch film</span>
          <span>Made in Plinth · 15.7 s</span>
        </div>
      </section>
    </>
  )
}
function Below() {
  return (
    <>
      <section id="templates" className="below">
        <div className="sectionhead">
          <h2>
            Start with <MetalText>a shot.</MetalText>
          </h2>
          <p>Open a scene in Studio and replace the screen with your own.</p>
        </div>
        <div className="grid">
          {samples.map(([id, name, type]) => (
            <a
              key={id}
              href={'?template=' + id}
              onMouseEnter={e => {
                if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
                  void e.currentTarget
                    .querySelector('video')!
                    .play()
                    .catch(() => {})
              }}
              onMouseLeave={e => e.currentTarget.querySelector('video')!.pause()}
            >
              <video
                muted
                loop
                playsInline
                preload="none"
                poster={'thumbs/t-' + id + '.webp'}
                src={'thumbs/t-' + id + '.mp4'}
              />
              <div>
                <b>{name}</b>
                <span>{type}</span>
                <ArrowUpRight size={18} />
              </div>
            </a>
          ))}
        </div>
      </section>
      <section className="below agents" id="agents">
        <div>
          <h2>
            Direct it yourself.
            <br />
            <MetalText>Or ask your agent.</MetalText>
          </h2>
          <p>Set camera moves by hand or connect an AI agent through MCP. Both work in the same editable project.</p>
          <a href={repo + '#built-for-humans-and-agents'}>
            Read the agent guide <ArrowRight size={18} />
          </a>
        </div>
        <img src="reel/studio.jpg" alt="Plinth camera controls and timeline" loading="lazy" />
      </section>
      <section className="outro">
        <div className="metal-panel">
          <Metal shape="card" />
          <h2>
            Make your <MetalText>first film.</MetalText>
          </h2>
          <p>No signup. No watermark. Your files stay on your device.</p>
          <Studio />
        </div>
      </section>
      <footer>
        <Brand />
        <a href={repo}>
          GitHub <ArrowUpRight size={15} />
        </a>
        <a href={repo + '#readme'}>Docs</a>
        <a href={light ? './' : '?view=gallery'}>
          {light ? 'Scroll edition' : 'Gallery edition'} <ArrowRight size={15} />
        </a>
      </footer>
      <a className="signature" href="#top" aria-label="Plinth, back to top">
        <MetalText brand>Plinth</MetalText>
      </a>
    </>
  )
}
function Landing() {
  const [dialog, show] = useState(false)
  return (
    <main id="top" className={light ? 'light' : 'dark'}>
      {light ? <Gallery /> : <Sequence watch={() => show(true)} />}
      <Below />
      {dialog && <FilmDialog close={() => show(false)} />}
    </main>
  )
}
createRoot(document.getElementById('root')!).render(<Landing />)
