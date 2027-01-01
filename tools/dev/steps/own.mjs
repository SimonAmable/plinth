// Save keyframes as a move, use it in another project on another device, delete it
export default async ({ p, shot }) => {
  const S = (f, a) => p.evaluate(f, a),
    ok = (n, v) => console.log(v ? 'ok  ' : 'FAIL', n)
  p.on('pageerror', e => console.log('PAGEERROR', e.message))
  p.setDefaultTimeout(5000)
  await S(() => {
    plinth.applyTemplate('macro')
  })
  await p.waitForTimeout(900)
  await S(() => plinth.useApp.setState({ sel: 'cam', mode: 'realtime', lib: '@' }))
  await p.getByRole('button', { name: 'Save these keyframes as a move' }).click()
  await p.getByLabel('Name of the move').fill('Four shots')
  await shot('out/t/w-own1.png')
  await p.keyboard.press('Enter')
  await p.waitForTimeout(400)
  await S(() => {
    plinth.applyTemplate('hero')
  })
  await p.waitForTimeout(900)
  await S(() => {
    plinth.useApp.setState(s => ({ sel: 'cam', lib: '@', doc: { ...s.doc, tracks: {} } }))
    plinth.seek(0)
  })
  const before = await S(() => ({ ...plinth.app().doc.cam }))
  await p.getByRole('button', { name: /Four shots.*s$/ }).click()
  await p.waitForTimeout(500)
  await shot('out/t/w-own2.png')
  const r = await S(() => {
    const d = plinth.app().doc,
      k = d.tracks['cam/az'],
      q = d.tracks['cam/dist']
    return { n: k.length, az: k[k.length - 1].v, dist: q[q.length - 1].v, dur: d.duration }
  })
  console.log('    ', JSON.stringify(r), before.az, before.dist)
  ok(
    'move applied and ends on the pose',
    r.n === 4 && Math.abs(r.az - before.az) < 0.01 && Math.abs(r.dist - before.dist) < 0.01 && r.dur >= 8
  )
  await p.getByLabel('Delete Four shots').click()
  await p.waitForTimeout(300)
  ok('deleted', (await p.getByRole('button', { name: /Four shots/ }).count()) === 0)
}
