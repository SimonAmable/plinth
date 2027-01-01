// Turns a film's file names into content the page can load: screens written in HTML or React are packed into one file each.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
export const MIME = {
  html: 'text/html',
  htm: 'text/html',
  jsx: 'text/jsx',
  tsx: 'text/tsx',
  js: 'text/javascript',
  mjs: 'text/javascript',
  css: 'text/css',
  wasm: 'application/wasm',
  svg: 'image/svg+xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  avif: 'image/avif',
  gif: 'image/gif',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  m4a: 'audio/mp4',
  ogg: 'audio/ogg',
  flac: 'audio/flac',
  woff2: 'font/woff2',
  woff: 'font/woff',
  ttf: 'font/ttf',
  otf: 'font/otf',
  json: 'application/json',
  webmanifest: 'application/manifest+json',
  glb: 'model/gltf-binary',
}
export const typeOf = f => MIME[path.extname(f).slice(1).toLowerCase()] ?? 'application/octet-stream'
const data = f => `data:${typeOf(f)};base64,${fs.readFileSync(f).toString('base64')}`
const remote = u => /^(https?:|data:|blob:|#|\/\/|mailto:|javascript:)/i.test(u)
/** One self-contained file: relative images, fonts, styles and scripts become part of it. */
export async function pack(file) {
  const ext = path.extname(file).slice(1).toLowerCase(),
    dir = path.dirname(file)
  if (!/^(html?|jsx|tsx)$/.test(ext)) return fs.readFileSync(file)
  if (ext === 'jsx' || ext === 'tsx') {
    const { build } = await import('esbuild'),
      kinds = Object.fromEntries(
        ['png', 'jpg', 'jpeg', 'webp', 'avif', 'gif', 'svg', 'mp4', 'webm', 'woff2', 'woff', 'ttf', 'otf'].map(e => [
          '.' + e,
          'dataurl',
        ])
      )
    try {
      const r = await build({
          entryPoints: [file],
          bundle: true,
          write: false,
          format: 'esm',
          jsx: 'automatic',
          charset: 'utf8',
          external: ['react', 'react-dom', 'plinth', 'tailwindcss'],
          loader: { ...kinds, '.js': 'jsx' },
          outdir: 'out',
          logLevel: 'silent',
        }),
        js = r.outputFiles.find(f => f.path.endsWith('.js')).text,
        css = r.outputFiles.find(f => f.path.endsWith('.css'))?.text
      return Buffer.from((css ? `export const __css = ${JSON.stringify(css)};\n` : '') + js)
    } catch (e) {
      const m = e.errors?.[0]
      throw new Error(m ? `${path.basename(m.location?.file ?? file)}:${m.location?.line ?? 0}: ${m.text}` : e.message)
    }
  }
  const at = u => {
      const p = path.resolve(dir, decodeURI(u.split(/[?#]/)[0]))
      return !remote(u) && u && fs.existsSync(p) && fs.statSync(p).isFile() ? p : null
    },
    css = (s, from) =>
      s.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (m, _, u) => {
        const p = remote(u) ? null : path.resolve(from, u)
        return p && fs.existsSync(p) ? `url("${data(p)}")` : m
      })
  let s = fs.readFileSync(file, 'utf8')
  s = s
    .replace(/<link\b[^>]*rel=["']?stylesheet["']?[^>]*>/gi, m => {
      const u = /href=["']([^"']+)/.exec(m)?.[1],
        p = u && at(u)
      return p ? `<style>${css(fs.readFileSync(p, 'utf8'), path.dirname(p))}</style>` : m
    })
    .replace(/<script\b([^>]*)\bsrc=["']([^"']+)["']([^>]*)><\/script>/gi, (m, a, u, b) => {
      const p = at(u)
      return p ? `<script${a}${b}>${fs.readFileSync(p, 'utf8').replace(/<\/script/gi, '<\\/script')}</script>` : m
    })
    .replace(/\b(src|poster|href)=(["'])([^"']+)\2/gi, (m, k, q, u) => {
      const p = at(u)
      return p && !/\.(html?|css|js)$/i.test(p) ? `${k}=${q}${data(p)}${q}` : m
    })
  return Buffer.from(css(s, dir))
}
/** Every file a film names. */
export function filmFiles(film) {
  const out = new Set()
  const take = s => typeof s === 'string' && s && out.add(s)
  for (const a of Object.values(film.cast ?? {})) {
    take(typeof a.screen === 'string' ? a.screen : a.screen?.src)
    take(a.logo)
  }
  for (const s of film.shots ?? []) for (const p of Object.values(s.play ?? {})) take(p.src)
  for (const s of film.sound ?? []) take(s.src)
  return [...out]
}
export async function loadFilm(film, base) {
  let f = film
  if (typeof film === 'string') {
    const p = path.resolve(base ?? '.', film)
    if (!fs.existsSync(p)) throw new Error('Cannot find ' + p)
    base = path.dirname(p)
    try {
      f = JSON.parse(fs.readFileSync(p, 'utf8'))
    } catch (e) {
      throw new Error(`${path.basename(p)} is not valid JSON: ${e.message}`)
    }
  }
  return { film: f, base: path.resolve(base ?? '.') }
}
export async function readFile(name, base, inline = {}) {
  if (inline[name] !== undefined) return { name, body: Buffer.from(inline[name]), type: typeOf(name) }
  const p = path.resolve(base, name)
  if (!fs.existsSync(p)) throw new Error(`Cannot find ${name} in ${base}`)
  let body
  try {
    body = await pack(p)
  } catch (e) {
    throw new Error(`${name}: ${e.message}`)
  }
  return {
    name,
    body,
    type: typeOf(name),
    id: 'f' + crypto.createHash('sha1').update(name).update(body).digest('hex').slice(0, 14),
  }
}
