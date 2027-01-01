export default async ({ p, shot }) => {
  await p.evaluate(() => {
    plinth.useApp.setState({ mode: 'realtime' })
  })
  await p.waitForTimeout(400)
  const T = () =>
    p.evaluate(() =>
      Object.fromEntries(
        Object.entries(plinth.app().doc.tracks).map(([k, v]) => [k.replace(/:.*?\//, '/'), v.map(q => q.t)])
      )
    )
  console.log(JSON.stringify(await T()))
  const m = p.locator('.mark'),
    n = await m.count(),
    drag = async (i, dx) => {
      const b = await m.nth(i).boundingBox()
      await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
      await p.mouse.down()
      for (let k = 1; k <= 10; k++) {
        await p.mouse.move(b.x + (dx * k) / 10, b.y + 8)
        await p.waitForTimeout(16)
      }
      await p.mouse.up()
    }
  await drag(1, -200)
  console.log(JSON.stringify(await T()))
  await drag(n - 1, -150)
  console.log(JSON.stringify(await T()), await p.evaluate(() => plinth.app().past.length))
  await p.getByRole('button', { name: 'Light', exact: true }).first().click()
  await p.locator('.lib .stack').last().scrollIntoViewIfNeeded()
  await p.waitForTimeout(200)
  await shot('out/t/k.png')
}
