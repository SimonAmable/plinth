import { useState, type ReactNode } from 'react'
import { ImageUp, MapPin, Trash2 } from 'lucide-react'
import { app, edit, toast, useApp } from '../core/store'
import { useSet as putSet } from '../core/templates'
import { SETS } from '../engine/sets'
import { ENV, ENVS, envDef } from '../engine/environments'
import { PAPERS, STYLES } from '../core/papers'
import { leavePlace, putPaper, putPlace, showPlace } from '../core/place'
import { addFile, library } from '../core/media'
import { palette } from '../core/palette'
import type { Doc } from '../core/doc'
import { cn } from '../lib/utils'
import { Button } from './components/button'
import { Head, Line, pickFiles, Tile, Tiles } from './Library'
import { Hint, Pick, Prop, PropColor, Row, Seg, Toggle } from './kit'

const Box = ({ children }: { children: ReactNode }) => <div className="card space-y-1.5 p-3">{children}</div>

// ── environment ──────────────────────────────────────────────────────────

/** Loads a place and stands the scene in it. */
export async function enterPlace(media: string, show = app().doc.bg.kind === 'env') {
  try {
    await (await import('../core/hdr')).restoreEnv(media)
  } catch {
    return toast('That environment could not be loaded.', true)
  }
  // a wallpaper or set someone chose stays when only the reflections are wanted
  edit(d => putPlace(d, media, show ? { show } : {}))
}
export function Environment() {
  const em = useApp(s => s.doc.rig.envMedia),
    on = useApp(s => s.doc.bg.kind === 'env'),
    preset = useApp(s => s.doc.rig.preset),
    [want, setWant] = useState(on),
    show = em ? on : want,
    own = em && !em.startsWith(ENV)
  const file = async () => {
    const [f] = await pickFiles('image/*,.hdr', false)
    if (!f) return
    try {
      const id = await (await import('../core/hdr')).loadHdr(f)
      await enterPlace(id, show)
    } catch {
      toast('That picture could not be read. JPG, PNG, WebP and .hdr work.', true)
    }
  }
  return (
    <>
      <Hint className="mb-3 px-1">What the metal and glass reflect, and the light that comes with it.</Hint>
      <Box>
        <Row label="Show it">
          <Toggle
            label="Show the environment behind the device"
            on={show}
            set={v => {
              setWant(v)
              if (em) edit(d => showPlace(d, v))
            }}
          />
        </Row>
        {em && (
          <>
            <Prop path="rig/envLevel" label="Brightness" min={0} max={3} step={0.01} />
            <Prop path="rig/envTurn" label="Turn" min={-180} max={180} unit="°" />
          </>
        )}
        {on && (
          <>
            <Prop path="bg/blur" label="Blur" min={0} max={7} step={0.1} />
            <Prop path="bg/zoom" label="Zoom" min={0.3} max={2} step={0.01} />
            <Prop path="bg/oy" label="Tilt" min={-1} max={1} step={0.01} />
            <Prop path="bg/dim" label="Exposure" min={0} max={2} step={0.01} />
            <Prop path="bg/sat" label="Saturation" min={0} max={2} step={0.01} />
          </>
        )}
      </Box>
      <div className="h-4" />
      <Tiles>
        <Tile
          src={'l-' + preset}
          name="None"
          note="Only the lamps of the Light tab"
          on={!em}
          onClick={() => em && edit(leavePlace)}
        />
        {ENVS.map(e => (
          <Tile
            key={e.id}
            src={'e-' + e.id}
            name={e.name}
            note={e.note}
            on={em === ENV + e.id}
            onClick={() => void enterPlace(ENV + e.id, show)}
          />
        ))}
      </Tiles>
      <div className="h-4" />
      <Line
        icon={ImageUp}
        title={own ? 'Change my photo' : 'Use my own photo'}
        note="JPG, PNG or HDR. 360° photos wrap all round"
        onClick={() => void file()}
      />
      {own && <Line icon={Trash2} title="Remove my photo" note="Back to the lamps" onClick={() => edit(leavePlace)} />}
    </>
  )
}
/** In the Light tab: says where the reflections come from, and leads there. */
export function PlaceLine() {
  const em = useApp(s => s.doc.rig.envMedia)
  return (
    <Line
      icon={MapPin}
      title={em ? 'Environment: ' + (envDef(em)?.name ?? 'my photo') : 'Environment'}
      note={em ? 'Reflections and sky come from it' : 'Reflect a real place instead'}
      onClick={() => useApp.setState({ lib: 'Environment' })}
    />
  )
}

// ── background ───────────────────────────────────────────────────────────

type Kind = 'paper' | 'colour' | 'photo' | 'set'
const kindOf = (d: Doc): Kind =>
  d.set.kind !== 'none' ? 'set' : d.bg.kind === 'paper' ? 'paper' : d.bg.kind === 'image' ? 'photo' : 'colour'
const flatten = (d: Doc) => {
  if (d.set.kind !== 'none') putSet(d, 'none')
}
function brand() {
  const dd = app().doc.devices,
    sd = dd.find(v => 'dev:' + v.id === app().sel) ?? dd[0],
    on = [sd, ...dd]
      .filter(Boolean)
      .flatMap(v => Object.values(v.screens).flatMap(q => q.clips.map(c => library.get(c.media)))),
    m = [...on, ...[...library.values()].reverse()].find(q => q?.bitmap)
  if (!m) {
    toast('Add a screenshot first. Colours are picked from it.', true)
    return
  }
  const p = palette(m.bitmap!)
  edit(d => {
    if (d.set.kind === 'none') {
      if (d.bg.kind !== 'paper') d.bg.kind = 'mesh'
      ;[d.bg.c0, d.bg.c1, d.bg.c2, d.bg.c3] = [p[0], p[1], p[2], p[3]]
    } else {
      d.set.color = p[0]
      d.set.color2 = p[1]
    }
  })
}
const Match = () => (
  <Button className="mt-3 w-full" onClick={brand}>
    Match colours to my screenshot
  </Button>
)
export function Background() {
  const [tab, setTab] = useState<Kind>(() => kindOf(app().doc)),
    flat = useApp(s => s.doc.set.kind === 'none'),
    env = useApp(s => s.doc.bg.kind === 'env')
  return (
    <>
      <Seg
        label="Kind of background"
        className="mb-4 w-full"
        value={tab}
        set={setTab}
        items={[
          ['paper', 'Wallpaper'],
          ['colour', 'Colour'],
          ['photo', 'Photo'],
          ['set', 'Set'],
        ]}
      />
      {env && flat && (
        <div className="mb-3">
          <Line
            icon={MapPin}
            title="The environment is showing"
            note="Pick something here to replace it"
            onClick={() => useApp.setState({ lib: 'Environment' })}
          />
        </div>
      )}
      {tab === 'paper' ? <Papers /> : tab === 'colour' ? <Colour /> : tab === 'photo' ? <Photo /> : <Sets />}
      {tab !== 'set' && flat && <Shadow />}
    </>
  )
}
function Papers() {
  const bg = useApp(s => s.doc.bg),
    on = useApp(s => s.doc.set.kind === 'none' && s.doc.bg.kind === 'paper')
  return (
    <>
      <Tiles>
        {PAPERS.map(p => (
          <Tile
            key={p.id}
            src={'w-' + p.id}
            name={p.name}
            note={p.note}
            on={on && bg.paper === p.id}
            onClick={() =>
              edit(d => {
                flatten(d)
                putPaper(d, p.id)
              })
            }
          />
        ))}
      </Tiles>
      {on && (
        <>
          <Head>Wallpaper</Head>
          <Box>
            <PropColor path="bg/c0" label="Colour" />
            <PropColor path="bg/c1" label="Second" />
            <PropColor path="bg/c2" label="Third" />
            <PropColor path="bg/c3" label="Fourth" />
            <Row label="Pattern">
              <Pick
                label="Pattern"
                value={bg.style ?? 'silk'}
                set={v =>
                  edit(d => {
                    d.bg.style = v
                  })
                }
                items={STYLES.map(s => [s, NAMES[s]])}
              />
            </Row>
            <Prop path="bg/detail" label="Detail" min={0} max={1} step={0.01} />
            <Prop path="bg/zoom" label="Size" min={0.3} max={4} step={0.01} />
            <Prop path="bg/angle" label="Angle" min={-180} max={180} unit="°" />
            <Prop path="bg/ox" label="Across" min={-1} max={1} step={0.01} />
            <Prop path="bg/oy" label="Down" min={-1} max={1} step={0.01} />
            <Prop path="bg/blur" label="Blur" min={0} max={7} step={0.1} />
            <Prop path="bg/grain" label="Grain" min={0} max={1} step={0.01} />
            <Prop path="bg/speed" label="Movement" min={0} max={4} step={0.05} />
          </Box>
          <Match />
        </>
      )}
    </>
  )
}
const NAMES: Record<(typeof STYLES)[number], string> = {
  silk: 'Silk',
  ribs: 'Ribbed glass',
  aurora: 'Aurora',
  dunes: 'Dunes',
  horizon: 'Horizon',
  petals: 'Petals',
  haze: 'Haze',
  relief: 'Paper relief',
}
function Colour() {
  const bg = useApp(s => s.doc.bg),
    on = useApp(
      s => s.doc.set.kind === 'none' && ['color', 'linear', 'radial', 'mesh', 'none'].includes(s.doc.bg.kind)
    ),
    kind = on ? bg.kind : ''
  return (
    <>
      <div className="grid grid-cols-5 gap-1.5">
        {(
          [
            ['color', 'Plain', bg.c0],
            ['linear', 'Gradient', `linear-gradient(${bg.angle + 90}deg,${bg.c0},${bg.c1})`],
            ['radial', 'Glow', `radial-gradient(${bg.c0},${bg.c1})`],
            [
              'mesh',
              'Blend',
              `radial-gradient(at 0 0,${bg.c0},transparent 70%),radial-gradient(at 100% 0,${bg.c1},transparent 70%),radial-gradient(at 0 100%,${bg.c2},transparent 70%),${bg.c3}`,
            ],
            ['none', 'None', 'repeating-conic-gradient(#8885 0 25%,transparent 0 50%) 0 0/12px 12px'],
          ] as const
        ).map(([k, name, paint]) => (
          <button
            key={k}
            className="group/c rounded-md text-center outline-none"
            aria-pressed={kind === k}
            title={k === 'none' ? 'Transparent, for a cut-out' : undefined}
            onClick={() =>
              edit(d => {
                flatten(d)
                d.bg.kind = k
                d.bg.blur = 0
              })
            }
          >
            <i
              className={cn(
                'block aspect-square rounded-md ring-offset-2 ring-offset-background group-focus-visible/c:ring-2 group-focus-visible/c:ring-ring',
                kind === k && 'ring-[1.5px] ring-foreground'
              )}
              style={{ background: paint }}
            />
            <span className={cn('mt-1.5 block text-[11px]', kind !== k && 'text-muted-foreground')}>{name}</span>
          </button>
        ))}
      </div>
      {on && kind !== 'none' && (
        <>
          <div className="h-4" />
          <Box>
            <PropColor path="bg/c0" label="Colour" />
            {kind !== 'color' && <PropColor path="bg/c1" label="Second" />}
            {kind === 'mesh' && (
              <>
                <PropColor path="bg/c2" label="Third" />
                <PropColor path="bg/c3" label="Fourth" />
              </>
            )}
            {kind === 'linear' && <Prop path="bg/angle" label="Angle" min={0} max={360} unit="°" />}
            {kind === 'radial' && <Prop path="bg/spread" label="Spread" min={0.1} max={2} step={0.01} />}
          </Box>
          <Match />
        </>
      )}
    </>
  )
}
function Photo() {
  useApp(s => s.media)
  const bg = useApp(s => s.doc.bg),
    on = useApp(s => s.doc.set.kind === 'none' && s.doc.bg.kind === 'image'),
    mine = [...library.values()].filter(m => m.meta.kind === 'image' || m.meta.kind === 'video').reverse()
  const put = (id: string) =>
    edit(d => {
      flatten(d)
      if (d.bg.kind !== 'image')
        Object.assign(d.bg, { kind: 'image', fit: 'cover', zoom: 1, ox: 0, oy: 0, blur: 0, sat: 1, dim: 1 })
      d.bg.media = id
    })
  return (
    <>
      <button
        className="drop flex w-full flex-col items-center gap-2 rounded-lg well px-4 py-6 text-center outline-none hover:brightness-125 focus-visible:ring-2 focus-visible:ring-ring"
        onClick={async () => {
          const [f] = await pickFiles('image/*,video/*', false)
          if (!f) return
          const m = await addFile(f)
          useApp.setState(s => ({ media: s.media + 1 }))
          put(m.meta.id)
        }}
      >
        <ImageUp className="size-5 text-muted-foreground" strokeWidth={1.75} />
        <span>
          <b className="block font-medium">Add a picture or video</b>
          <span className="text-xs text-muted-foreground">Fills the frame. Videos loop</span>
        </span>
      </button>
      {mine.length > 0 && (
        <div className="mt-2 grid grid-cols-4 gap-1.5">
          {mine.slice(0, 12).map(m => (
            <button
              key={m.meta.id}
              className={cn(
                'aspect-square rounded-md bg-secondary bg-cover bg-center outline-none ring-offset-2 ring-offset-background hover:opacity-85 focus-visible:ring-2 focus-visible:ring-ring',
                on && bg.media === m.meta.id && 'ring-[1.5px] ring-foreground'
              )}
              aria-label={'Put ' + m.meta.name + ' behind the device'}
              title={m.meta.name}
              style={{ backgroundImage: m.meta.thumb ? `url(${m.meta.thumb})` : undefined }}
              onClick={() => put(m.meta.id)}
            />
          ))}
        </div>
      )}
      {on && (
        <>
          <div className="h-4" />
          <Box>
            <Seg
              label="Fit"
              value={bg.fit ?? 'cover'}
              set={v =>
                edit(d => {
                  d.bg.fit = v
                })
              }
              items={[
                ['cover', 'Fill'],
                ['contain', 'Fit'],
                ['stretch', 'Stretch'],
              ]}
            />
            <Prop path="bg/zoom" label="Size" min={0.1} max={4} step={0.01} />
            <Prop path="bg/ox" label="Across" min={-1} max={1} step={0.005} />
            <Prop path="bg/oy" label="Down" min={-1} max={1} step={0.005} />
            <Prop path="bg/blur" label="Blur" min={0} max={7} step={0.1} />
            <Prop path="bg/dim" label="Brightness" min={0} max={2} step={0.01} />
            <Prop path="bg/sat" label="Saturation" min={0} max={2} step={0.01} />
            {((bg.fit ?? 'cover') !== 'cover' || (bg.zoom ?? 1) < 1 || bg.ox || bg.oy) && (
              <PropColor path="bg/c0" label="Around it" />
            )}
          </Box>
        </>
      )}
    </>
  )
}
function Sets() {
  const kind = useApp(q => q.doc.set.kind)
  return (
    <>
      <Tiles>
        {SETS.filter(q => q.id !== 'none').map(q => (
          <Tile
            key={q.id}
            src={'s-' + q.id}
            name={q.name}
            note={q.note}
            on={q.id === kind}
            onClick={() => edit(d => putSet(d, q.id))}
          />
        ))}
      </Tiles>
      {kind !== 'none' && (
        <>
          <Head>Surface</Head>
          <Box>
            <PropColor path="set/color" label="Colour" />
            <PropColor path="set/color2" label="Second" />
            <Prop path="set/rough" label="Roughness" min={0.05} max={1} step={0.01} />
            <Prop path="set/gloss" label="Lacquer" min={0} max={1} step={0.01} />
            <Prop path="set/scale" label="Scale" min={0.3} max={3} step={0.01} />
          </Box>
          <Match />
        </>
      )}
    </>
  )
}
function Shadow() {
  const sh = useApp(q => q.doc.shadow)
  return (
    <>
      <Head>Shadow</Head>
      <Box>
        <Seg
          label="Shadow falls on"
          value={sh.kind}
          set={v =>
            edit(d => {
              d.shadow.kind = v
            })
          }
          items={[
            ['floor', 'Floor'],
            ['wall', 'Wall'],
            ['none', 'None'],
          ]}
        />
        {sh.kind !== 'none' && (
          <>
            <Prop path="shadow/strength" label="Strength" min={0} max={1} step={0.01} />
            <PropColor path="shadow/tint" label="Tint" />
          </>
        )}
        {sh.kind === 'wall' && <Prop path="shadow/distance" label="Distance" min={0.5} max={40} step={0.1} />}
        {sh.kind !== 'wall' && <Prop path="set/gloss" label="Reflection" min={0} max={1} step={0.01} />}
      </Box>
    </>
  )
}
