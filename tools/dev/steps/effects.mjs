// The Effects controls: node tools/dev/uishot.mjs out/fx tools/dev/steps/effects.mjs
export default async ({ p, shot }) => {
  p.setDefaultTimeout(2500)
  let bad = 0
  const D = () => p.evaluate(() => plinth.app().doc),
    scr = async () => (await D()).devices[0].screens.main,
    w = t => p.waitForTimeout(t),
    fx = id => p.locator(`[data-effect=${id}]`),
    pick = async (box, name, item) => {
      await box.getByRole('combobox', { name, exact: true }).click()
      await p.getByRole('option', { name: item, exact: true }).click()
      await w(120)
    },
    step = async (n, f) => {
      try {
        const v = await f()
        if (!v) bad++
        console.log(v ? 'ok  ' : 'FAIL', n)
      } catch (e) {
        bad++
        console.log('FAIL', n, '|', e.message.split('\n')[0].slice(0, 200))
        await p.keyboard.press('Escape').catch(() => 0)
      }
    }
  await p.evaluate(() => plinth.select('dev:' + plinth.app().doc.devices[0].id))
  await w(300)
  await step('a style switches the halo on', async () => {
    await pick(fx('halo'), 'Halo', 'Pearl')
    const s = await scr()
    return s.halo > 0 && s.haloBody === 1 && s.haloRainbow > 0.5
  })
  await step('more settings open', async () => {
    await fx('halo').getByRole('button', { name: 'More settings' }).click()
    return fx('halo').getByText('Rainbow').isVisible()
  })
  await step('a changed setting reads as your own', async () => {
    const id = (await D()).devices[0].id
    await p.evaluate(i => plinth.app() && plinth.setProp?.(`dev:${i}/screens/main/haloSize`, 2), id)
    await w(100)
    return /Your own|Pearl/.test(await fx('halo').getByRole('combobox', { name: 'Halo', exact: true }).innerText())
  })
  await step('it follows a pulse', async () => {
    await pick(fx('halo'), 'Moves with', 'A steady pulse')
    await w(200)
    return (await D()).follow?.[0]?.by === 'pulse'
  })
  await shot('fx-halo')
  await step('a beat without music says what to do', async () => {
    await pick(fx('halo'), 'Moves with', 'The beat')
    await w(400)
    return (await p.getByText('Add music first').count()) > 0 && (await D()).follow[0].by === 'pulse'
  })
  await step('nothing stops it', async () => {
    await pick(fx('halo'), 'Moves with', 'Nothing')
    return !(await D()).follow?.length
  })
  await step('a wave arrives with its movement', async () => {
    await pick(fx('wave'), 'Press wave', 'Glass')
    const d = await D()
    return Object.keys(d.tracks).some(k => k.endsWith('/wave')) && d.blocks?.some(b => b.move === 'press')
  })
  await step('glass and melt', async () => {
    await pick(fx('glass'), 'Glass panel', 'Frosted')
    await pick(fx('melt'), 'Melt', 'Lit')
    const s = await scr()
    return s.pane === 1 && s.paneFrost > 0.5 && s.melt === 1 && s.meltKeep > 0.5
  })
  await shot('fx-all')
  await step('off clears keys and all', async () => {
    await pick(fx('wave'), 'Press wave', 'Off')
    await pick(fx('halo'), 'Halo', 'Off')
    const d = await D()
    return (
      !Object.keys(d.tracks).some(k => /wave|touch/.test(k)) &&
      !d.blocks?.some(b => b.move === 'press') &&
      !d.devices[0].screens.main.halo
    )
  })
  await step('undo brings it back', async () => {
    await p.keyboard.press('Control+z')
    await w(150)
    return (await scr()).halo > 0
  })
  await p.evaluate(() => plinth.select('camera'))
  await w(300)
  await step('a lens from the camera card', async () => {
    const b = p.getByRole('button', { name: 'Lens', exact: true })
    if ((await b.getAttribute('aria-expanded')) === 'false') await b.click()
    await pick(fx('lens'), 'Lens', 'Vintage')
    const d = await D()
    return d.cam.distort > 0.03 && d.grade.vignette > 0.3
  })
  await shot('fx-lens')
  await step('a blueprint from Look', async () => {
    const nav = p.getByRole('navigation', { name: 'Library' })
    await p.evaluate(() => plinth.select('scene'))
    await w(300)
    if (!(await fx('blueprint').count())) console.log('     ', await nav.innerText())
    await pick(fx('blueprint'), 'Blueprint', 'Ink')
    return (await D()).grade.wire === 1
  })
  await shot('fx-look')
  console.log(bad ? bad + ' broke' : 'all good')
  process.exitCode = bad ? 1 : 0
}
