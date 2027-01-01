import '@fontsource-variable/inter'
import '@fontsource-variable/schibsted-grotesk'
import '@fontsource-variable/schibsted-grotesk/wght-italic.css'
import '@fontsource-variable/inter-tight'
import '@fontsource-variable/inter-tight/wght-italic.css'
import '@fontsource-variable/bricolage-grotesque'
import '@fontsource-variable/fraunces'
import '@fontsource-variable/fraunces/wght-italic.css'
import '@fontsource-variable/space-grotesk'
import '@fontsource-variable/jetbrains-mono'
import '@fontsource/anton/400.css'
import '@fontsource/instrument-serif/400.css'
import '@fontsource/instrument-serif/400-italic.css'
/** Bundled families (all SIL OFL), plus any font installed on this computer. */
export const FONTS = [
  'Inter',
  'Schibsted Grotesk',
  'Inter Tight',
  'Bricolage Grotesque',
  'Space Grotesk',
  'Fraunces',
  'Instrument Serif',
  'Anton',
  'JetBrains Mono',
]
export const family = (n: string) => `"${n} Variable","${n}",system-ui,sans-serif`
const asked = new Map<string, Promise<unknown>>()
/** Canvas text needs the face loaded first. */
export const ensureFont = (n: string, weight = 600, italic = false) => {
  const k = n + weight + italic
  let p = asked.get(k)
  if (!p)
    asked.set(k, (p = document.fonts.load(`${italic ? 'italic ' : ''}${weight} 40px ${family(n)}`).catch(() => 0)))
  return p
}
