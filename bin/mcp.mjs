#!/usr/bin/env node
// Plinth for assistants, over stdio. Works on the editor the person has open, or on a hidden one of its own.
import readline from 'node:readline'
import { Host, findOpen, pretty } from './lib/host.mjs'
import { executeCode } from './lib/codemode.mjs'
import { TOOLS } from '../src/agent/schema.js'

const send = o => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...o }) + '\n')
let own = null,
  idle,
  queue = Promise.resolve()
/** The open editor wins. Otherwise a hidden page, closed again after a quarter of an hour without work. */
async function line() {
  clearTimeout(idle)
  idle = setTimeout(() => {
    const h = own
    own = null
    void h?.stop()
  }, 15 * 60000)
  idle.unref()
  if (own?.page) return own
  if (own) {
    await own.stop()
    own = null
  }
  const live = await findOpen()
  if (live) return live
  own = new Host({ log: m => process.stderr.write(m + '\n') })
  await own.start()
  await own.headless()
  return own
}
async function call(name, args = {}, note) {
  if (!TOOLS.some(t => t.name === name)) throw new Error(`Unknown tool ${name}`)
  // following a render needs no page, and must not wait for one
  if (name === 'jobs') return [{ type: 'text', text: pretty(await new Host().tool('jobs', args)) }]
  const h = await line()
  if (name === 'execute') {
    const out = await executeCode(args.code, h, { base: args.base, timeoutMs: args.timeoutMs, note })
    const content = []
    if (out.image) {
      content.push({ type: 'image', data: out.image.data, mimeType: out.image.mimeType })
    }
    const textParts = []
    if (out.result !== null) textParts.push(pretty(out.result))
    if (out.logs?.length) textParts.push('Logs:\n' + out.logs.join('\n'))
    if (out.image?.notes?.length) textParts.push('Review notes:\n' + out.image.notes.map(n => '- ' + n).join('\n'))
    content.push({ type: 'text', text: textParts.join('\n\n') || 'Done.' })
    return content
  }
  const r = await h.tool(name, args, (p, s) => note?.(p, s)),
    data = r?.blob ? r.blob.toString('base64') : r?.blob64
  return data
    ? [
        { type: 'image', data, mimeType: r.type ?? 'image/jpeg' },
        {
          type: 'text',
          text: [
            ...(r.out ? [`Saved to ${r.out}`] : []),
            ...(r.notes?.length ? ['Noticed by the machine:', ...r.notes.map(n => '- ' + n)] : []),
            'Look for: soft or cropped text, empty screens, light that hides the screen.',
          ].join('\n'),
        },
      ]
    : [{ type: 'text', text: pretty(r) }]
}
const PROMPT = {
  name: 'product_film',
  description: 'Make a film of an app or website',
  arguments: [{ name: 'what', description: 'The product, and an address or files to film', required: true }],
}

readline
  .createInterface({ input: process.stdin })
  .on('line', l => {
    let m
    try {
      m = JSON.parse(l)
    } catch {
      return send({ id: null, error: { code: -32700, message: 'Parse error' } })
    }
    if (m.id === undefined) return
    const ok = result => send({ id: m.id, result }),
      bad = (code, message) => send({ id: m.id, error: { code, message } })
    switch (m.method) {
      case 'initialize':
        return ok({
          protocolVersion: m.params?.protocolVersion ?? '2025-06-18',
          capabilities: { tools: {}, prompts: {} },
          serverInfo: { name: 'plinth', title: 'Plinth', version: '2.0.0' },
          instructions:
            'Plinth films apps and websites on real 3D devices with a real lens. Prefer Code Mode: call guide({ topic: "codemode" }) once, then use `execute` with the typed `plinth` SDK (composable shot primitives + autoFix + look) to build, inspect, and render films in minimal turns.',
        })
      case 'ping':
        return ok({})
      case 'tools/list':
        return ok({
          tools: TOOLS.map(t => ({
            name: t.name,
            title: t.title,
            description: t.description,
            inputSchema: t.input,
            annotations: {
              title: t.title,
              readOnlyHint: !!t.read,
              destructiveHint: false,
              openWorldHint: t.name === 'capture_page',
            },
          })),
        })
      case 'prompts/list':
        return ok({ prompts: [PROMPT] })
      case 'prompts/get':
        return m.params?.name === PROMPT.name
          ? ok({
              messages: [
                {
                  role: 'user',
                  content: {
                    type: 'text',
                    text: `Make a product film with Plinth about: ${m.params.arguments?.what ?? 'my product'}.\nRead the guide first. Decide on one idea before writing shots. Look at contact sheets and fix what is weak until you would show it to the maker, send a draft, then render the final film in the background.`,
                  },
                },
              ],
            })
          : bad(-32602, 'Unknown prompt')
      case 'tools/call': {
        const tok = m.params?._meta?.progressToken,
          note =
            tok === undefined
              ? null
              : (progress, message) =>
                  process.stdout.write(
                    JSON.stringify({
                      jsonrpc: '2.0',
                      method: 'notifications/progress',
                      params: { progressToken: tok, progress, total: 1, ...(message ? { message } : {}) },
                    }) + '\n'
                  )
        const run = () =>
          call(m.params?.name, m.params?.arguments, note).then(
            content => ok({ content }),
            e => ok({ content: [{ type: 'text', text: e.message }], isError: true })
          )
        if (m.params?.name === 'jobs') void run()
        else queue = queue.then(run)
        return
      }
      default:
        return bad(-32601, 'Unknown method ' + m.method)
    }
  })
  .on('close', () => {
    void queue.then(() => own?.stop()).then(() => process.exit())
  })
