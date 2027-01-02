import { useEffect, useRef } from 'react'
import { liquidMetalFragmentShader, toProcessedLiquidMetal } from '@paper-design/shaders'
import './metal.css'

type Shape = 'surface' | 'brand' | 'text' | 'play' | 'card'

// One WebGL context for the whole page, including all visible controls.
function createRenderer() {
  const source = document.createElement('canvas')
  const gl = source.getContext('webgl2', { antialias: false, alpha: true })
  if (!gl) return
  const program = gl.createProgram()!
  const compile = (type: number, code: string) => {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, code)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  compile(
    gl.VERTEX_SHADER,
    `#version 300 es
    precision mediump float;
    uniform vec2 u_resolution;
    out vec2 v_objectUV, v_responsiveUV, v_responsiveBoxGivenSize, v_imageUV;
    void main(){
      vec2 uv=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);
      gl_Position=vec4(uv*2.-1.,0.,1.);
      v_responsiveUV=uv-.5;
      v_objectUV=v_responsiveUV;
      v_responsiveBoxGivenSize=u_resolution;
      v_imageUV=vec2(uv.x,1.-uv.y);
    }`
  )
  compile(gl.FRAGMENT_SHADER, liquidMetalFragmentShader)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn('WebGL liquid metal:', gl.getProgramInfoLog(program))
    return
  }
  gl.useProgram(program)
  const u = (key: string) => gl.getUniformLocation(program, 'u_' + key)
  gl.uniform4f(u('colorTint'), 1, 1, 1, 0)
  for (const [key, value] of Object.entries({
    softness: 0.14,
    shiftRed: 0,
    shiftBlue: 0,
    distortion: 0.095,
    contour: 0.52,
    angle: 70,
  }))
    gl.uniform1f(u(key), value)
  const size = u('resolution'),
    clock = u('time'),
    image = u('isImage'),
    repeat = u('repetition')
  return (canvas: HTMLCanvasElement, shape: Shape, mask?: ImageData) => {
    const tex = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    if (mask) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, mask)
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    gl.generateMipmap(gl.TEXTURE_2D)
    const ctx = canvas.getContext('2d')!
    return {
      draw(t: number) {
        const { width: w, height: h } = canvas
        if (!w || !h || gl.isContextLost()) return
        if (source.width < w) source.width = w
        if (source.height < h) source.height = h
        gl.viewport(0, 0, w, h)
        gl.bindTexture(gl.TEXTURE_2D, tex)
        gl.uniform2f(size, w, h)
        gl.uniform1i(image, mask ? 1 : 0)
        gl.uniform1f(repeat, shape === 'card' ? 1.45 : mask ? 3.15 : 2.35)
        gl.uniform1f(clock, t)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
        ctx.globalCompositeOperation = 'copy'
        ctx.drawImage(source, 0, source.height - h, w, h, 0, 0, w, h)
        if (!canvas.dataset.ready) canvas.dataset.ready = 'true'
      },
      dispose() {
        gl.deleteTexture(tex)
      },
    }
  }
}
let renderer: ReturnType<typeof createRenderer> | null
const masks = new Map<string, Promise<ImageData>>()
async function makeMask(shape: Shape, text: string, style: CSSStyleDeclaration) {
  const c = document.createElement('canvas')
  const g = c.getContext('2d')!
  const unit = shape === 'brand' ? 360 : 180
  const spacing = parseFloat(style.letterSpacing) / parseFloat(style.fontSize) || 0
  const font = style.fontWeight + ' ' + unit + 'px ' + style.fontFamily
  await document.fonts.load(font, text)
  const configure = () => {
    g.font = font
    g.letterSpacing = spacing * unit + 'px'
  }
  configure()
  const inset = shape === 'brand' ? 1.08 : 0
  c.width = Math.ceil(g.measureText(text).width + (inset + 0.1) * unit)
  c.height = unit * 1.2
  configure()
  if (shape === 'brand') {
    g.save()
    g.translate(unit * 0.05, unit * 0.1)
    g.scale(unit / 20, unit / 20)
    g.beginPath()
    g.roundRect(6.5, 1, 7, 10.6, 1.6)
    g.roundRect(4, 12.6, 12, 2.6, 0.5)
    g.roundRect(2, 16.2, 16, 2.8, 0.6)
    g.fill()
    g.restore()
  }
  g.fillText(text, (inset + 0.05) * unit, unit * 0.965)
  return (await toProcessedLiquidMetal(c.toDataURL())).imageData
}

const visible = new Set<(t: number) => void>()
let raf = 0,
  last = -100
function animate(now: number) {
  if (now - last >= 1000 / 30 - 1) {
    visible.forEach(draw => draw(2.3 + now * 0.00062))
    last = now
  }
  raf = visible.size ? requestAnimationFrame(animate) : 0
}

export function Metal({ shape = 'surface', text = '' }: { shape?: Shape; text?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const el = ref.current!
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    let active = false,
      draw: ((t: number) => void) | undefined,
      dispose: (() => void) | undefined
    const refresh = () => {
      if (!draw) return
      visible.delete(draw)
      if (!active) return
      draw(2.3)
      if (!motion.matches) {
        visible.add(draw)
        if (!raf) raf = requestAnimationFrame(animate)
      }
    }
    const size = new ResizeObserver(() => {
      const scale = Math.min(devicePixelRatio * 1.4, (shape === 'card' ? 850 : 1800) / Math.max(1, el.clientWidth))
      el.width = Math.round(el.clientWidth * scale)
      el.height = Math.round(el.clientHeight * scale)
      if (active) draw?.(2.3)
    })
    const observer = new IntersectionObserver(async ([entry]) => {
      if (!el.isConnected) return
      active = entry.isIntersecting
      if (!active || draw) {
        refresh()
        return
      }
      try {
        const style = getComputedStyle(el.parentElement!)
        const key = [
          text,
          shape,
          style.fontWeight,
          style.fontFamily,
          Math.round((1000 * parseFloat(style.letterSpacing)) / parseFloat(style.fontSize)),
        ].join('/')
        if (text && !masks.has(key)) masks.set(key, makeMask(shape, text, style))
        const mask = await masks.get(key)
        if (!active || dispose) return
        if (renderer === undefined) renderer = createRenderer() ?? null
        const layer = renderer?.(el, shape, mask)
        if (!layer) return
        ;({ draw, dispose } = layer)
        refresh()
      } catch {
        /* Keep the CSS finish when WebGL or canvas is unavailable. */
      }
    })
    size.observe(el)
    observer.observe(el)
    motion.addEventListener('change', refresh)
    return () => {
      active = false
      if (draw) visible.delete(draw)
      dispose?.()
      size.disconnect()
      observer.disconnect()
      motion.removeEventListener('change', refresh)
    }
  }, [shape, text])
  return <canvas aria-hidden ref={ref} className={'metal-layer metal-' + shape} />
}
export function MetalText({ children, brand = false }: { children: string; brand?: boolean }) {
  return (
    <span className={brand ? 'metal-word brand-word' : 'metal-word'}>
      {children}
      <Metal shape={brand ? 'brand' : 'text'} text={children} />
    </span>
  )
}
