import { strFromU8, strToU8, unzip, zip } from 'fflate'
import type { Doc } from './doc'
import { newDoc, uid } from './doc'
import { app, mediaIds, openDoc, toast } from './store'
import { library, store } from './media'
import { safeName, saveBlob } from './exporter'
/** A .plinth file is a zip with project.json and the original media, so it opens anywhere without an account. */
export async function packFile(d: Doc = app().doc) {
  const files: Record<string, Uint8Array> = {},
    names: Record<string, string> = {}
  for (const id of mediaIds(d)) {
    const m = library.get(id),
      r = m ? { blob: m.blob, name: m.meta.name } : await store.get('media', id)
    if (r) {
      files[`media/${id}`] = new Uint8Array(await r.blob.arrayBuffer())
      names[id] = JSON.stringify([r.name, r.blob.type])
    }
  }
  files['project.json'] = strToU8(JSON.stringify({ app: 'plinth', v: 1, doc: d, names }, null, 1))
  const b = await new Promise<Uint8Array>((ok, no) => zip(files, { level: 0 }, (e, x) => (e ? no(e) : ok(x))))
  return new Blob([b as any], { type: 'application/zip' })
}
export const saveFile = async (d: Doc = app().doc) => saveBlob(await packFile(d), safeName(d.name) + '.plinth')
/** Screens can be programs, so a project from somebody else asks before it runs. */
export let mayRun = async (_names: string[]) => true
export const setMayRun = (f: typeof mayRun) => {
  mayRun = f
}
export async function openFile(f: File, trusted = false) {
  try {
    const b = new Uint8Array(await f.arrayBuffer()),
      z = await new Promise<Record<string, Uint8Array>>((ok, no) => unzip(b, (e, x) => (e ? no(e) : ok(x)))),
      p = JSON.parse(strFromU8(z['project.json']))
    if (p.app !== 'plinth') throw 0
    const code = Object.values(p.names as Record<string, string>)
      .map(q => JSON.parse(q)[0] as string)
      .filter(n => /\.(html?|jsx|tsx)$/i.test(n))
    if (code.length && !trusted && !(await mayRun(code))) return false
    for (const id in p.names) {
      const [name, type] = JSON.parse(p.names[id])
      if (z['media/' + id])
        await store.put('media', { id, name, blob: new Blob([z['media/' + id] as any], { type }), t: Date.now() })
    }
    const base = newDoc()
    const d: Doc = {
      ...base,
      ...p.doc,
      cam: { ...base.cam, ...p.doc.cam },
      grade: { ...base.grade, ...p.doc.grade },
      id: uid(),
    }
    await openDoc(d, true)
    toast(`Opened ${d.name}`)
    return true
  } catch {
    toast(`${f.name} is not a Plinth project.`, true)
    return false
  }
}
/** Frame-accurate scroll driver for a landing page: a folder of WebP frames and a tiny script. */
export async function scrollPack(frames: Blob[], w: number, h: number, name: string) {
  const files: Record<string, Uint8Array> = {}
  for (let i = 0; i < frames.length; i++)
    files[`frames/${String(i + 1).padStart(4, '0')}.webp`] = new Uint8Array(await frames[i].arrayBuffer())
  files['index.html'] = strToU8(
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${safeName(name)}</title><style>body{margin:0}.scroll{height:400vh}.scroll canvas{position:sticky;top:0;width:100%;height:100vh;object-fit:contain;display:block}</style>\n<div class="scroll"><canvas width="${w}" height="${h}"></canvas></div>\n<script>\nconst n=${frames.length},box=document.querySelector('.scroll'),c=box.firstElementChild,g=c.getContext('2d'),im=Array.from({length:n},(_,i)=>{const m=new Image;m.src='frames/'+String(i+1).padStart(4,'0')+'.webp';m.onload=()=>{if(i===cur)draw()};return m});let cur=0;\nfunction draw(){if(im[cur].complete){g.clearRect(0,0,c.width,c.height);g.drawImage(im[cur],0,0)}}\nfunction at(){const r=box.getBoundingClientRect(),p=Math.min(1,Math.max(0,-r.top/(r.height-innerHeight))),k=Math.round(p*(n-1));if(k!==cur){cur=k;draw()}}\naddEventListener('scroll',()=>requestAnimationFrame(at),{passive:true});at();\n</script></html>\n`
  )
  const b = await new Promise<Uint8Array>((ok, no) => zip(files, { level: 0 }, (e, x) => (e ? no(e) : ok(x))))
  return new Blob([b as any], { type: 'application/zip' })
}
