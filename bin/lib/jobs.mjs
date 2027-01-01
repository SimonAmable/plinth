// Renders that run on their own. Each one is a separate process working on a copy of the project, so the person or the assistant can go on editing.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
const dir = path.join(os.tmpdir(), `plinth-jobs-${os.userInfo().username.replace(/\W/g, '')}`),
  file = id => path.join(dir, id + '.json'),
  read = id => JSON.parse(fs.readFileSync(file(id), 'utf8')),
  write = (id, v) => {
    const tmp = `${file(id)}.${process.pid}`
    fs.writeFileSync(tmp, JSON.stringify(v))
    fs.renameSync(tmp, file(id))
  },
  alive = pid => {
    try {
      process.kill(pid, 0)
      return true
    } catch (e) {
      return e.code === 'EPERM'
    }
  },
  clock = s => (s < 90 ? `${Math.round(s)} s` : `${Math.round(s / 60)} min`)
export const newJob = () => {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
  const id = crypto.randomBytes(3).toString('hex')
  return { id, project: path.join(dir, id + '.plinth') }
}
export function startJob({ id, project }, o) {
  const log = fs.openSync(path.join(dir, id + '.log'), 'a'),
    p = spawn(process.execPath, [fileURLToPath(new URL('../plinth.mjs', import.meta.url)), 'work', id], {
      detached: true,
      windowsHide: true,
      stdio: ['ignore', log, log],
    })
  fs.closeSync(log)
  write(id, { id, project, options: o, out: o.out, pid: p.pid, state: 'running', done: 0, started: Date.now() })
  p.unref()
  return id
}
/** Run inside the worker process. */
export async function workJob(id, host) {
  let j = read(id),
    said = 0,
    stopping = false
  const save = v => write(id, (j = { ...j, ...v, pid: process.pid })),
    stop = path.join(dir, id + '.stop'),
    finish = async v => {
      clearInterval(watch)
      save({ ...v, ended: Date.now() })
      await host.stop()
      for (const f of [j.project, stop]) fs.rmSync(f, { force: true })
    },
    watch = setInterval(() => {
      if (stopping || !fs.existsSync(stop)) return
      stopping = true
      void finish({ state: 'cancelled' }).then(() => process.exit(0))
    }, 500)
  try {
    save({})
    await host.start()
    await host.headless()
    await host.tool('open_project', { file: j.project })
    const r = await host.tool('render', j.options, (p, note) => {
      if (Date.now() - said < 700 || stopping) return
      said = Date.now()
      save({ done: p, note })
    })
    if (!stopping) await finish({ state: 'finished', done: 1, result: r })
  } catch (e) {
    if (!stopping) await finish({ state: 'failed', error: e.message })
  }
}
export function cancelJob(id) {
  if (!fs.existsSync(file(id))) throw new Error(`No render called ${id}.`)
  if (read(id).state === 'running') fs.writeFileSync(path.join(dir, id + '.stop'), '')
}
const told = j => {
  if (j.state === 'running' && !alive(j.pid)) j = { ...j, state: 'failed', error: 'It ended without saying why.' }
  const spent = ((j.ended ?? Date.now()) - j.started) / 1000
  return {
    id: j.id,
    state: j.state,
    out: j.out,
    ...(j.state === 'running'
      ? {
          done: Math.round(j.done * 100) + '%',
          ...(j.note ? { note: j.note } : {}),
          running: clock(spent),
        }
      : { took: clock(spent) }),
    ...(j.result ? { megabytes: j.result.megabytes, engines: j.result.engines } : {}),
    ...(j.error ? { error: j.error } : {}),
  }
}
/** Every render of the last two days, newest first, or one of them. `wait` holds the answer until it ends. */
export async function jobs({ id, wait = 0 } = {}) {
  const until = Date.now() + Math.min(600, wait) * 1000
  for (;;) {
    const names = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => /^[0-9a-f]{6}\.json$/.test(f)) : [],
      all = names
        .map(f => read(f.slice(0, 6)))
        .filter(j => (id ? j.id === id : Date.now() - j.started < 2 * 864e5))
        .sort((a, b) => b.started - a.started)
        .map(told)
    if (id && !all.length) throw new Error(`No render called ${id}.`)
    if (!all.some(j => j.state === 'running') || Date.now() >= until) return id ? all[0] : all
    await new Promise(r => setTimeout(r, 1000))
  }
}
