// Works the interface like a person would and says what broke. Runs without a graphics card: node tools/dev/uishot.mjs out/check tools/dev/steps/check.mjs
export default async ({ p, shot }) => {
  p.setDefaultTimeout(2500)
  let bad = 0
  const S = (f, a) => p.evaluate(f, a),
    D = () => S(() => plinth.app().doc),
    T = async () => JSON.stringify((await D()).tracks),
    w = t => p.waitForTimeout(t)
  // PART=1 or 2 runs half of it: the second half does not need the first
  const part = +(process.env.PART ?? 0)
  let half = 1
  const step = async (n, f) => {
    if (part && part !== half) return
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
  // a click on the open one folds the panel away, so only click when it is shut
  const rail = async n => {
      const b = p.getByRole('navigation', { name: 'Library' }).getByRole('button', { name: n, exact: true })
      if (
        (await S(() => plinth.app().lib)) === '@'
          ? n !== 'Camera' || (await b.getAttribute('aria-pressed')) !== 'true'
          : (await S(() => plinth.app().lib)) !== n
      )
        await b.click()
    },
    drag = async (x0, y0, x1, y1) => {
      await p.mouse.move(x0, y0)
      await p.mouse.down()
      for (let i = 1; i <= 6; i++) await p.mouse.move(x0 + ((x1 - x0) * i) / 6, y0 + ((y1 - y0) * i) / 6)
      await p.mouse.up()
    }
  const pickObject = async n => {
      // the picker sits on top of the settings, so open some settings first
      if (!(await p.getByRole('button', { name: 'Selected object' }).count()))
        await S(() => plinth.select(plinth.app().sel || 'camera'))
      await p.getByRole('button', { name: 'Selected object' }).click()
      await p.getByRole('menuitem', { name: n }).first().click()
    },
    dialogs = () => S(() => plinth.app().dialog)
  await step('add a second device', async () => {
    await rail('Devices')
    await p
      .getByText('Add', { exact: true })
      .click()
      .catch(() => 0)
    await p
      .getByRole('button', { name: /MacBook/ })
      .first()
      .click()
    await w(150)
    return (await D()).devices.length >= 2
  })
  await step('undo and redo', async () => {
    const n = (await D()).devices.length
    await p.getByRole('button', { name: 'Undo' }).click()
    const a = (await D()).devices.length
    await p.getByRole('button', { name: 'Redo' }).click()
    return a === n - 1 && (await D()).devices.length === n
  })
  await step('environment: pick one, show it, turn it, take it away', async () => {
    await rail('Environment')
    await p.getByRole('button', { name: 'Beach', exact: true }).click()
    await p.waitForFunction(() => plinth.app().doc.rig.envMedia === 'env:beach')
    const a = await D()
    await p.getByRole('switch', { name: /Show the environment/ }).click()
    const b = await D()
    await p
      .getByRole('textbox', { name: 'Turn' })
      .or(p.getByLabel('Turn', { exact: true }))
      .first()
      .focus()
    await p.getByRole('button', { name: 'None', exact: true }).click()
    const c = await D()
    return (
      a.set.kind !== 'none' &&
      b.bg.kind === 'env' &&
      b.set.kind === 'none' &&
      !c.rig.envMedia &&
      c.bg.kind !== 'env' &&
      c.rig.lights.length > 0 &&
      c.rig.lights.every(l => !l.env)
    )
  })
  await step('wallpaper, colour and photo backgrounds', async () => {
    await rail('Background')
    const tab = n => p.getByRole('radiogroup', { name: 'Kind of background' }).getByText(n, { exact: true }).click()
    await tab('Wallpaper')
    await p.getByRole('button', { name: 'Dunes', exact: true }).click()
    const a = (await D()).bg
    await tab('Colour')
    await p.getByRole('button', { name: 'Blend', exact: true }).click()
    const b = (await D()).bg
    await tab('Photo')
    const pick = p.waitForEvent('filechooser')
    await p.getByRole('button', { name: /Add a picture or video/ }).click()
    await (await pick).setFiles('public/thumbs/w-rose.webp')
    await p.waitForFunction(() => plinth.app().doc.bg.kind === 'image')
    await p.getByRole('radio', { name: 'Stretch' }).click()
    const c = (await D()).bg
    await tab('Set')
    await p.getByRole('button', { name: 'Marble' }).click()
    return (
      a.kind === 'paper' &&
      a.style === 'dunes' &&
      b.kind === 'mesh' &&
      c.fit === 'stretch' &&
      (await D()).set.kind === 'marble'
    )
  })
  await step('a template plays while the pointer is on it', async () => {
    await rail('Templates')
    const t = p.getByRole('button', { name: 'Floating trio' })
    await t.hover()
    const v = t.locator('video')
    await v.waitFor({ state: 'attached' })
    await p.waitForFunction(() => document.querySelector('.tile video')?.currentTime > 0.1)
    await p.mouse.move(700, 300)
    await w(100)
    return !(await p.locator('.tile video').count())
  })
  await step('switch set, light', async () => {
    await rail('Background')
    await p.getByRole('button', { name: 'Marble' }).click()
    await rail('Light')
    await p.getByRole('button', { name: /Noir/ }).first().click()
    const d = await D()
    return d.set.kind === 'marble' || d.set.kind.includes('marble')
  })
  await step('headline', async () => {
    await rail('Text')
    await p.getByText('Say it simply').first().click()
    await w(100)
    await p
      .getByRole('textbox', { name: /Text|Words/ })
      .first()
      .fill('Two lines\nof text')
    return (await D()).overlays.some(o => o.text.includes('of text'))
  })
  await step('slider by keyboard', async () => {
    await pickObject('Camera')
    const a = JSON.stringify(await D()),
      s = p.locator('.insp').getByRole('slider').first()
    await s.focus()
    for (let i = 0; i < 4; i++) await p.keyboard.press('ArrowRight')
    return JSON.stringify(await D()) !== a
  })
  await step('type a number', async () => {
    const a = JSON.stringify(await D()),
      f = p.locator('.insp').getByRole('spinbutton').first()
    await f.focus()
    await p.keyboard.press('Enter')
    await p.keyboard.type('12')
    await p.keyboard.press('Enter')
    return JSON.stringify(await D()) !== a
  })
  await step('a ready-made move', async () => {
    await rail('Camera')
    const a = await T()
    await p.locator('[data-move]').nth(1).click()
    await w(100)
    return (await T()) !== a
  })
  await step('cut into shots', async () => {
    await p.locator('[data-move=cut3]').click()
    await w(150)
    return (await D()).shots?.length === 3 && (await p.locator('.shot').count()) === 3
  })
  await step('C cuts at the playhead', async () => {
    await p
      .locator('.stage, .frame')
      .first()
      .click({ position: { x: 8, y: 8 } })
    await S(() => plinth.seek(0.9))
    await p.keyboard.press('c')
    await w(100)
    return (await D()).shots.length === 4
  })
  await step('drag a keyframe', async () => {
    const m = p.locator('.mark').nth(3),
      b = await m.boundingBox(),
      a = await T()
    await drag(b.x + b.width / 2, b.y + b.height / 2, b.x - 44, b.y + b.height / 2)
    return (await T()) !== a
  })
  await step('select many, copy, paste, delete', async () => {
    const l = await p.locator('.lanes').boundingBox()
    await drag(l.x + l.width - 20, l.y + l.height - 5, l.x + 214, l.y + 30)
    const n = await S(() => plinth.app().keys.length)
    await p.keyboard.press('Control+c')
    await S(() => plinth.seek(1.3))
    await S(() =>
      document.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, clipboardData: new DataTransfer() }))
    )
    const a = await S(() => plinth.app().keys.length)
    await p.keyboard.press('Delete')
    await w(80)
    const z = await S(() => plinth.app().keys.length)
    console.log('     selected', n, 'pasted', a, 'left', z)
    return n > 0 && a === n && z === 0
  })
  await step('undo all of that', async () => {
    for (let i = 0; i < 4; i++) await p.keyboard.press('Control+z')
    return Object.keys((await D()).tracks).length > 0
  })
  await step('ease editor', async () => {
    await p.locator('.mark').nth(0).click()
    await p.locator('.ease').click()
    await w(150)
    const c = p.locator('.curve rect, .curve circle').nth(1),
      b = await c.boundingBox(),
      a = await T()
    await drag(b.x + 5, b.y + 5, b.x + 40, b.y - 18)
    const z = await T()
    await p.keyboard.press('Escape')
    return z !== a
  })
  await step('fold the timeline', async () => {
    await p.keyboard.press('t')
    await w(60)
    const a = await p.locator('section[aria-label=Timeline]').count()
    await p.keyboard.press('t')
    await w(60)
    return a === 0 && (await p.locator('section[aria-label=Timeline]').count()) === 1
  })
  await step('command palette', async () => {
    await p.keyboard.press('Control+k')
    await w(200)
    await p.keyboard.type('walnut')
    await w(150)
    await shot('palette')
    await p.keyboard.press('Enter')
    await w(200)
    return (await D()).set.kind === 'walnut' && (await dialogs()) === ''
  })
  await step('every dialog opens and closes', async () => {
    let ok = true
    for (const d of ['export', 'projects', 'agent', 'keys']) {
      await S(q => plinth.useApp.setState({ dialog: q }), d)
      await w(180)
      const n = await p.getByRole('dialog').count()
      await shot('dialog-' + d)
      await p.keyboard.press('Escape')
      await w(180)
      if (n !== 1 || (await p.getByRole('dialog').count())) {
        ok = false
        console.log('     ', d, n)
      }
    }
    return ok
  })
  await step('write a screen in code', async () => {
    await pickObject(/iPhone/)
    await rail('Media')
    await p.getByText('Write a screen in code').click()
    await w(500)
    const c = p.locator('textarea.code, textarea[aria-label*="ode"]').first(),
      was = await c.inputValue()
    await c.fill(was.replace(/export default function/, '// edited\nexport default function'))
    await w(900)
    await shot('code')
    const d = await D()
    await p.getByRole('button', { name: 'Close the editor' }).click()
    return was.includes('export default') && d.devices.some(v => v.screens.main?.clips.length)
  })
  await step('light and dark', async () => {
    const was = await S(() => document.documentElement.classList.contains('dark'))
    await p.getByRole('button', { name: 'View' }).click()
    await p.getByRole('menuitemcheckbox', { name: was ? 'Light' : 'Dark', exact: true }).click()
    await w(100)
    const now = await S(() => document.documentElement.classList.contains('dark'))
    await S(() => localStorage.removeItem('plinth-theme'))
    return now !== was
  })
  half = 2
  // ── blocks, handles, shapes ──
  const fresh = async () => {
      await S(() => {
        plinth.edit(d => {
          d.tracks = {}
          d.blocks = []
          delete d.shots
          d.duration = 10
        })
        plinth.useApp.setState({ playing: false })
        plinth.seek(0)
      })
      await w(60)
    },
    block = () => S(() => plinth.app().doc.blocks?.at(-1)),
    first = () => S(() => Object.values(plinth.app().doc.tracks).map(k => k[0].v)),
    last = () => S(() => Object.values(plinth.app().doc.tracks).map(k => k.at(-1).v))
  await step('block: add, move, stretch', async () => {
    await fresh()
    await rail('Camera')
    await p.locator('[data-move=push]').click()
    await w(150)
    const b0 = await block(),
      e = p.locator('.mblock'),
      z = await e.locator('[data-end=z]').boundingBox()
    await drag(z.x + z.width / 2, z.y + z.height / 2, z.x - 120, z.y + z.height / 2)
    const b1 = await block(),
      m = await e.boundingBox()
    await drag(m.x + m.width / 2, m.y + m.height / 2, m.x + m.width / 2 + 90, m.y + m.height / 2)
    const b2 = await block(),
      ts = await S(() =>
        Object.values(plinth.app().doc.tracks)
          .flat()
          .map(k => k.t)
      )
    console.log('     ', b0.t, b0.dur, '|', b1.t, b1.dur, '|', b2.t, b2.dur)
    return (
      b1.dur < b0.dur - 0.3 &&
      b2.t > b1.t + 0.3 &&
      Math.abs(b2.dur - b1.dur) < 0.02 &&
      Math.abs(Math.min(...ts) - b2.t) < 0.02 &&
      Math.abs(Math.max(...ts) - b2.t - b2.dur) < 0.02
    )
  })
  await step('block: reverse and strengthen', async () => {
    const a = await first(),
      z = await last(),
      card = p.locator('.blockcard')
    await card.getByRole('switch').click()
    await w(80)
    const back =
      JSON.stringify(await first()) === JSON.stringify(z) && JSON.stringify(await last()) === JSON.stringify(a)
    const s = card.getByRole('slider').nth(2),
      t = await T()
    await s.focus()
    for (let i = 0; i < 5; i++) await p.keyboard.press('ArrowRight')
    await shot('block')
    return back && (await T()) !== t
  })
  await step('handles: drag an arrow and a ring', async () => {
    await fresh()
    await S(() => plinth.select('dev:' + plinth.app().doc.devices[0].id))
    await w(150)
    const dev = () => S(() => plinth.app().doc.devices[0]),
      a = await dev(),
      grab = async (q, dx, dy) => {
        // a point that is really on the line, not just inside its box
        const at = await p.locator(q).evaluate(e => {
          const l = e.getTotalLength(),
            m = e.getScreenCTM()
          for (const k of [0.8, 0.5, 0.3, 0.65, 0.15]) {
            const c = e.getPointAtLength(l * k).matrixTransform(m)
            if (document.elementFromPoint(c.x, c.y) === e) return [c.x, c.y]
          }
        })
        if (!at) throw Error('nothing to grab: ' + q)
        await drag(at[0], at[1], at[0] + dx, at[1] + dy)
      }
    await grab('[data-arrow=x]', 60, 0)
    const b = await dev()
    await grab('[data-ring=ry]', 50, 0)
    const c = await dev()
    console.log('     x', a.x, '->', b.x, ' turn', b.ry, '->', c.ry)
    await shot('handles')
    return Math.abs(b.x - a.x) > 0.3 && b.y === a.y && Math.abs(c.ry - b.ry) > 3 && c.rx === b.rx
  })
  await step('shapes, flat arrow, label', async () => {
    const n = (await D()).overlays.length
    for (const q of ['Add Cube', 'Add Sphere', 'Add flat arrow']) {
      await rail('Shapes')
      await p.getByRole('button', { name: q, exact: true }).click()
    }
    await S(() => plinth.select('dev:' + plinth.app().doc.devices[0].id))
    await p.getByRole('button', { name: 'Add label, right', exact: true }).click()
    await w(80)
    const d = await D()
    return d.overlays.length === n + 4 && d.overlays.some(o => o.spot)
  })
  await step('group, move together, ungroup', async () => {
    await S(() =>
      plinth.group(
        plinth
          .app()
          .doc.overlays.filter(o => o.kind === 'text3d' && o.shape)
          .slice(0, 2)
          .map(o => 'ov:' + o.id)
      )
    )
    await w(100)
    const g = (await D()).groups?.length
    await p.keyboard.press('Control+Shift+g').catch(() => 0)
    await p
      .getByRole('button', { name: 'Ungroup' })
      .click()
      .catch(() => 0)
    await w(80)
    const d = await D()
    return g === 1 && !d.groups?.length && d.overlays.every(o => !o.group)
  })
  await step('photo mode', async () => {
    await p.getByRole('radio', { name: 'Photo' }).click()
    await w(80)
    const a = await p.locator('section[aria-label=Timeline]').count()
    await shot('photo')
    await p.getByRole('radio', { name: 'Video' }).click()
    await w(80)
    return a === 0 && (await p.locator('section[aria-label=Timeline]').count()) === 1
  })
  await step('a film from an agent, with a mistake', async () => {
    const e = await S(() =>
      plinth.agent
        .call('make_film', {
          film: { cast: { a: { device: 'iphnoe' } }, shots: [{ seconds: 1, camera: { on: 'a', widht: 1 } }] },
        })
        .then(
          () => '',
          x => x.message
        )
    )
    console.log('     ' + e.replace(/\n/g, '\n     '))
    return /Did you mean "iphone"/.test(e) && /Did you mean "width"/.test(e)
  })
  await step('a film from an agent', async () => {
    const r = await S(() =>
      plinth.agent.call('make_film', {
        film: {
          name: 'Test',
          cast: { laptop: { device: 'macbook', screen: 'a.jsx' } },
          shots: [
            { name: 'One', seconds: 2, camera: { on: 'laptop', width: 0.3, angle: [20, 5] } },
            {
              name: 'Two',
              seconds: 2,
              camera: [{ on: 'laptop', width: 1.5 }, { width: 1.2 }],
              titles: [{ text: 'Hi' }],
            },
          ],
        },
        files: { 'a.jsx': 'export default ({ t }) => <h1>{t.toFixed(1)}</h1>' },
      })
    )
    await w(500)
    await shot('film')
    return r.shots.length === 2 && (await p.locator('.shot').count()) === 2
  })
  await step('phone-sized window still fits', async () => {
    await p.setViewportSize({ width: 1100, height: 680 })
    await w(250)
    await shot('small')
    return S(() => document.documentElement.scrollWidth <= innerWidth)
  })
  console.log(bad ? bad + ' FAILED' : 'all good')
  if (bad) process.exitCode = 1
}
