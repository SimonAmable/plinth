// a clean picture of the editor, nothing clicked
export default async ({ p, settle }) => {
  await p.waitForTimeout(3000)
  await settle(48)
}
