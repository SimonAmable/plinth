export default async ({ p, settle, shot }) => {
  p.on('pageerror', e => console.log('PAGEERROR', e.message))
  p.on('console', m => m.type() === 'error' && console.log('CONSOLE', m.text().slice(0, 200)))
  await p.evaluate(() => plinth.useApp.setState({ mode: 'realtime' }))
  await p.waitForTimeout(900)
  for (const t of ['Devices', 'Content', 'Set', 'Light', 'Text', 'Audio']) {
    await p
      .getByRole('button', { name: t, exact: true })
      .first()
      .click()
      .catch(async () => p.getByRole('tab', { name: t, exact: true }).click())
    await p.waitForTimeout(500)
    await shot(`out/t/u-${t}.png`)
  }
  await p.evaluate(() => plinth.useApp.setState({ sel: 'cam' }))
  await p.waitForTimeout(150)
  await shot('out/t/u-cam.png')
  await p.getByText('Look and format').click()
  await p.waitForTimeout(200)
  await shot('out/t/u-look.png')
  for (const d of ['export', 'projects', 'command', 'keys']) {
    await p.evaluate(d => plinth.useApp.setState({ dialog: d }), d)
    await p.waitForTimeout(700)
    await shot(`out/t/u-d-${d}.png`)
    await p.evaluate(() => plinth.useApp.setState({ dialog: '' }))
  }
}
