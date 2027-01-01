// Browsing templates leaves nothing behind; an edited project stays, with its own thumbnail
export default async ({ p }) => {
  const S = (f, a) => p.evaluate(f, a),
    n = () =>
      S(async () => {
        const d = await new Promise(r => {
          const q = indexedDB.open('plinth')
          q.onsuccess = () => r(q.result)
        })
        return new Promise(r => {
          const q = d.transaction('docs').objectStore('docs').getAll()
          q.onsuccess = () => r(q.result.map(x => [x.doc.name, x.thumb?.size ?? 0, x.t]).sort((a, b) => b[2] - a[2]))
        })
      })
  await S(() => plinth.applyTemplate('noir'))
  await p.waitForTimeout(700)
  const a = (await n()).length
  for (const t of ['desk', 'clay', 'palm']) {
    await S(t => plinth.applyTemplate(t), t)
    await p.waitForTimeout(500)
  }
  const b = (await n()).length
  await S(() =>
    plinth.edit(d => {
      d.exposure = 0.3
    })
  )
  await p.waitForTimeout(2500)
  await S(() => plinth.applyTemplate('word'))
  await p.waitForTimeout(2500)
  const c = await n()
  console.log(a, b, c.length, a === b && c.length === a + 1 ? 'ok   tidy' : 'FAIL tidy', JSON.stringify(c.slice(0, 2)))
}
