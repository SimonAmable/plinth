import { useState, type ReactNode } from 'react'
import {
  ChevronDown,
  ChevronLeft,
  Code,
  Copy,
  Eye,
  EyeOff,
  Layers,
  MoreHorizontal,
  Plus,
  Trash2,
  Type,
  X,
} from 'lucide-react'
import {
  applyProp,
  addOverlay,
  duplicate,
  edit,
  putOnScreen,
  remove,
  seek,
  select,
  setProp,
  swapDevice,
  takeFiles,
  toast,
  ungroup,
  useApp,
} from '../core/store'
import { defaultParams, deviceById, DEVICES, screensOf } from '../engine/devices/library'
import { addFile, library } from '../core/media'
import { NOTICE } from '../core/demo'
import { DEMOS } from '../core/demoapps'
import { paperDef, PAPERS } from '../core/papers'
import { INTROS } from '../core/overlays'
import { MATERIAL_DEFAULT_COLORS, TEXT_MATERIALS, textMaterialInfo } from '../core/textmat'
import { FONTS } from '../fonts'
import { restY } from '../core/compose'
import { newScreen, type DeviceItem, type Doc, type Overlay } from '../core/doc'
import { EASES } from '../core/ease'
import { cn } from '../lib/utils'
import { Button } from './components/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './components/dropdown-menu'
import { Input, Textarea } from './components/input'
import { Effect, ScreenEffects } from './Effects'
import {
  ColorField,
  Hint,
  iconOf,
  Card,
  KeyBtn,
  nameOf,
  Num,
  NumField,
  Pick,
  Prop,
  PropColor,
  Row,
  Sec,
  Seg,
  setHidden,
  Toggle,
  useNow,
  Vec,
} from './kit'
import { dur, homeOf, pickFiles } from './Library'
import { CamPad } from './CamPad'
import { Moves } from './Motion'
import { FLATS, SOLIDS } from '../engine/shapes'

export function Inspector() {
  const sel = useApp(s => s.sel),
    animate = useApp(s => s.animate),
    [k, id] = sel.split(':')
  return (
    <aside
      className={cn(
        'insp flex w-[300px] shrink-0 flex-col border-r bg-background max-md:fixed max-md:inset-x-0 max-md:bottom-14 max-md:z-40 max-md:h-[46dvh] max-md:w-full max-md:rounded-t-2xl max-md:border-t max-md:border-r-0 max-md:shadow-2xl',
        animate && 'animating'
      )}
      aria-label="Properties"
    >
      <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-border md:hidden" />
      <Subject />
      {k === 'dev' ? (
        <Device key={id} id={id} />
      ) : k === 'ov' ? (
        <Layer key={id} id={id} />
      ) : k === 'light' ? (
        <Lamp key={id} id={id} />
      ) : k === 'group' ? (
        <GroupPanel key={id} id={id} />
      ) : k === 'scene' ? (
        <Look />
      ) : (
        <Camera />
      )}
    </aside>
  )
}

/** One card per group of settings, stacked. */
function Panel({ kind, tabs }: { kind: string; tabs: [string, ReactNode, boolean?][] }) {
  return (
    <div className="flex-1 space-y-2 overflow-y-auto px-3 pb-8">
      {tabs.map(([n, c, open]) => (
        <Card key={n} title={n} id={kind + n} open={open}>
          {c}
        </Card>
      ))}
    </div>
  )
}
const Pad = ({ children }: { children: ReactNode }) => <div className="space-y-1.5 px-3 pb-3.5">{children}</div>

// ── what is selected ─────────────────────────────────────────────────────

function Subject() {
  const d = useApp(s => s.doc),
    sel = useApp(s => s.sel),
    I = iconOf(d, sel),
    own = sel.includes(':')
  const Item = ({ t }: { t: string }) => {
    const J = iconOf(d, t),
      [k, id] = t.split(':'),
      hid =
        k === 'light'
          ? !d.rig.lights.find(l => l.id === id)!.on
          : !!(k === 'dev' ? d.devices : k === 'ov' ? d.overlays : k === 'group' ? (d.groups ?? []) : []).find(
              (v: any) => v.id === id
            )?.hidden
    return (
      <DropdownMenuItem
        onSelect={() => select(t)}
        className={cn('group/it', t === sel && 'font-medium', hid && 'opacity-50')}
      >
        <J />
        <span className="flex-1 truncate">{nameOf(d, t)}</span>
        {t.includes(':') && (
          <button
            className={cn('rounded p-1 hover:bg-input', !hid && 'opacity-0 group-data-[highlighted]/it:opacity-100')}
            aria-label={(hid ? 'Show ' : 'Hide ') + nameOf(d, t)}
            onPointerUp={e => e.stopPropagation()}
            onClick={e => {
              e.preventDefault()
              e.stopPropagation()
              setHidden(t, !hid)
            }}
          >
            {hid ? <EyeOff className="size-3.5!" /> : <Eye className="size-3.5!" />}
          </button>
        )}
      </DropdownMenuItem>
    )
  }
  return (
    <div className="cast flex h-14 shrink-0 items-center gap-1.5 px-3">
      {own && (
        <button
          className="raise grid size-8 shrink-0 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={'Back to ' + homeOf(sel)}
          onClick={() => useApp.setState({ lib: homeOf(sel) })}
        >
          <ChevronLeft className="size-4" />
        </button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger
          className="flex h-8 min-w-0 flex-1 items-center gap-2.5 rounded-md px-2 text-sm font-semibold outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="Selected object"
        >
          <I className="size-4 shrink-0" strokeWidth={1.75} />
          <span className="truncate">{nameOf(d, sel)}</span>
          <ChevronDown className="ml-auto size-3.5 shrink-0 text-muted-foreground" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-[264px]">
          <Item t="cam" />
          <Item t="scene" />
          {d.devices.length > 0 && (
            <>
              <DropdownMenuSeparator />
              {d.devices.map(v => (
                <Item key={v.id} t={'dev:' + v.id} />
              ))}
            </>
          )}
          {(d.groups ?? []).map(g => (
            <Item key={g.id} t={'group:' + g.id} />
          ))}
          {d.overlays.length > 0 && (
            <>
              <DropdownMenuSeparator />
              {d.overlays.map(o => (
                <Item key={o.id} t={'ov:' + o.id} />
              ))}
            </>
          )}
          {d.rig.lights.length > 0 && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>Lamps</DropdownMenuLabel>
              {d.rig.lights.map(l => (
                <Item key={l.id} t={'light:' + l.id} />
              ))}
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {own && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="More actions">
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-40">
            <DropdownMenuItem keys="Ctrl D" onSelect={() => duplicate(sel)}>
              <Copy />
              Duplicate
            </DropdownMenuItem>
            <DropdownMenuItem
              keys="Del"
              className="text-destructive [&_svg]:text-destructive"
              onSelect={() => remove(sel)}
            >
              <Trash2 />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      <Button
        variant="ghost"
        size="icon-sm"
        className="md:hidden"
        aria-label="Close panel"
        onClick={() => useApp.setState({ lib: '' })}
      >
        <X />
      </Button>
    </div>
  )
}

// ── camera ───────────────────────────────────────────────────────────────

function Camera() {
  const c = useApp(s => s.doc.cam),
    d = useApp(s => s.doc),
    on = useNow(q => q.cam.on ?? ''),
    devs = d.devices.map(v => [v.id, nameOf(d, 'dev:' + v.id)] as [string, string])
  return (
    <Panel
      kind="cam"
      tabs={[
        ['Camera', <CamPad key="o" />],
        [
          'Motion',
          <div key="m" className="px-3 pb-3.5">
            <Moves kind="cam" id="" />
          </div>,
        ],
        [
          'Framing',
          <Pad key="f">
            <Row label="Aim at">
              <Pick
                label="Aim at"
                value={on}
                set={v => {
                  if (d.tracks['cam/on']) {
                    setProp('cam/on', v)
                    return
                  }
                  edit(q => {
                    q.cam.on = v
                  })
                }}
                items={[['', 'A point in the room'], ...devs.map(([i, n]) => [i, n + ' screen'] as [string, string])]}
              />
            </Row>
            <Prop path="cam/az" label="Orbit" min={-180} max={180} unit="°" soft />
            <Prop path="cam/el" label="Height" min={-10} max={90} unit="°" />
            <Prop path="cam/dist" label="Distance" min={3} max={400} soft />
            <Prop path="cam/roll" label="Roll" min={-45} max={45} step={0.5} unit="°" />
            {on ? (
              <>
                <Prop path="cam/tu" label="Across" min={0} max={1} step={0.005} />
                <Prop path="cam/tv" label="Down" min={0} max={1} step={0.005} />
              </>
            ) : (
              <Vec
                label="Aim point, cm"
                paths={['cam/tx', 'cam/ty', 'cam/tz']}
                names={['Aim across', 'Aim up', 'Aim depth']}
              />
            )}
            <Prop path="cam/hand" label="Handheld" min={0} max={1} step={0.01} />
          </Pad>,
        ],
        [
          'Lens',
          <Pad key="l">
            <Prop path="cam/focal" label="Focal length" min={14} max={300} unit="mm" />
            <Effect id="lens" />
            <Row label="Focus blur">
              <Toggle
                label="Depth of field"
                on={c.dof}
                set={v =>
                  edit(q => {
                    q.cam.dof = v
                  })
                }
              />
            </Row>
            {c.dof && (
              <>
                <Prop path="cam/fstop" label="Aperture" min={0.7} max={22} step={0.1} pre="f/" />
                <Row label="Focus on">
                  <Pick
                    label="Focus on"
                    value={c.focusOn}
                    set={v =>
                      edit(q => {
                        q.cam.focusOn = v
                      })
                    }
                    items={[['auto', 'Aim point'], ...devs]}
                  />
                </Row>
                <Prop path="cam/focus" label="Nudge" min={-30} max={30} step={0.1} soft />
                <Row label="Blades">
                  <Num
                    label="Aperture blades"
                    value={c.blades}
                    min={0}
                    max={11}
                    onChange={v =>
                      edit(q => {
                        q.cam.blades = v
                      }, 'blades')
                    }
                  />
                </Row>
                <Row label="Squeeze">
                  <Num
                    label="Anamorphic squeeze"
                    value={c.anamorph}
                    min={0.4}
                    max={1}
                    step={0.01}
                    onChange={v =>
                      edit(q => {
                        q.cam.anamorph = v
                      }, 'ana')
                    }
                  />
                </Row>
              </>
            )}
            <Prop path="cam/sx" label="Shift across" min={-1} max={1} step={0.01} />
            <Prop path="cam/sy" label="Shift up" min={-1} max={1} step={0.01} />
          </Pad>,
          false,
        ],
      ]}
    />
  )
}

// ── look ─────────────────────────────────────────────────────────────────

export const SIZES: [string, number, number][] = [
  ['Landscape 1080p', 1920, 1080],
  ['Landscape 4K', 3840, 2160],
  ['Portrait 9:16', 1080, 1920],
  ['Square', 1080, 1080],
  ['Portrait 4:5', 1080, 1350],
  ['Dribbble 4:3', 1600, 1200],
  ['Wide 21:9', 2560, 1080],
  ['App Store, iPhone 6.9″', 1320, 2868],
  ['App Store, iPhone 6.5″', 1284, 2778],
  ['App Store, iPad 13″', 2064, 2752],
  ['App Store, Mac', 2880, 1800],
  ['App preview, iPhone', 886, 1920],
  ['Google Play phone', 1080, 2400],
  ['Google Play banner', 1024, 500],
  ['Product Hunt', 1270, 760],
  ['Open Graph', 1200, 630],
  ['Presentation 16:10', 1920, 1200],
]
/** Change the canvas and keep the subject the same size in the frame. */
export function resizeDoc(w: number, h: number) {
  edit(d => {
    const s = (a: number, b: number) => 36 / Math.max(1, a / b),
      lim = (a: number, b: number) => Math.min(s(a, b), ((s(a, b) * a) / b) * 1.25),
      k = lim(d.w, d.h) / lim(w, h),
      f = Math.min(w, h) / Math.min(d.w, d.h)
    for (const q of d.tracks['cam/dist'] ?? []) q.v = Number(q.v) * k
    d.cam.dist *= k
    for (const o of d.overlays)
      if (o.kind !== 'text3d') {
        o.size *= f
        o.pad *= f
        o.radius *= f
      }
    d.w = w
    d.h = h
  })
}
function Look() {
  const d = useApp(s => s.doc),
    g = d.grade,
    cur = SIZES.find(s => s[1] === d.w && s[2] === d.h)?.[0] ?? 'custom'
  const G = (k: string, n: string, lo: number, hi: number, st = 0.01) => (
    <Prop path={'grade/' + k} label={n} min={lo} max={hi} step={st} />
  )
  return (
    <Panel
      kind="scene"
      tabs={[
        [
          'Format',
          <Pad key="f">
            <Row label="Canvas">
              <Pick
                label="Canvas size"
                value={cur}
                set={v => {
                  const s = SIZES.find(q => q[0] === v)
                  if (s) resizeDoc(s[1], s[2])
                }}
                items={[...SIZES.map(s => [s[0], s[0]] as [string, string]), ['custom', 'Custom']]}
              />
            </Row>
            <Row label="Size">
              <NumField
                className="w-auto! flex-1!"
                axis="W"
                label="Width"
                value={d.w}
                min={16}
                max={7680}
                onChange={v => resizeDoc(v, d.h)}
              />
              <NumField
                className="-ml-1! w-auto! flex-1!"
                axis="H"
                label="Height"
                value={d.h}
                min={16}
                max={7680}
                onChange={v => resizeDoc(d.w, v)}
              />
            </Row>
            <Row label="Length">
              <Num
                bare
                label="Length"
                value={d.duration}
                min={0.5}
                max={120}
                step={0.1}
                unit="s"
                onChange={v =>
                  edit(q => {
                    q.duration = v
                  }, 'len')
                }
              />
            </Row>
            <Row label="Frame rate">
              <Pick
                label="Frame rate"
                value={String(d.fps)}
                set={v =>
                  edit(q => {
                    q.fps = +v
                  })
                }
                items={['24', '25', '30', '50', '60', '120'].map(f => [f, f + ' fps'])}
              />
            </Row>
            <Row label="Motion blur">
              <Num
                label="Motion blur"
                value={d.motionBlur}
                min={0}
                max={1}
                step={0.01}
                onChange={v =>
                  edit(q => {
                    q.motionBlur = v
                  }, 'mb')
                }
              />
            </Row>
          </Pad>,
        ],
        [
          'Colour',
          <Pad key="c">
            <Row label="Tone">
              <Pick
                label="Tone curve"
                value={g.tone}
                set={v =>
                  edit(q => {
                    q.grade.tone = v as any
                  })
                }
                items={[
                  ['neutral', 'True to colour'],
                  ['film', 'Film contrast'],
                  ['soft', 'Soft'],
                  ['linear', 'None'],
                ]}
              />
            </Row>
            <Prop path="doc/exposure" label="Exposure" min={-4} max={4} step={0.05} />
            {G('contrast', 'Contrast', 0, 1)}
            {G('saturation', 'Saturation', 0, 2)}
            {G('temperature', 'Warmth', -1, 1)}
            {G('tint', 'Tint', -1, 1)}
            {G('lift', 'Fade blacks', 0, 0.3)}
          </Pad>,
        ],
        [
          'Glass',
          <Pad key="g">
            {G('bloom', 'Bloom', 0, 1.5)}
            {G('glare', 'Screen glow', 0, 1)}
            {G('streak', 'Blue streak', 0, 1)}
            {G('halation', 'Halation', 0, 1)}
            {G('vignette', 'Vignette', 0, 1)}
            {G('grain', 'Grain', 0, 1)}
            {G('aberration', 'Fringing', 0, 1)}
            <Prop path="bg/fade" label="Fade edges" min={0} max={1} step={0.01} />
            <Effect id="blueprint" />
          </Pad>,
        ],
      ]}
    />
  )
}

// ── device ───────────────────────────────────────────────────────────────

const POSES = [
  ['Front', 0, 0, 0],
  ['Angled', 0, -28, 0],
  ['Back', 0, 180, 0],
  ['Hero tilt', -12, 32, -8],
  ['Isometric', -52, 0, 38],
  ['Lying flat', -90, 0, 0],
] as const
function Device({ id }: { id: string }) {
  const v = useApp(s => s.doc.devices.find(q => q.id === id))
  useApp(s => s.media)
  if (!v) return null
  const def = deviceById(v.def),
    p = { ...defaultParams(def), ...v.params },
    P = 'dev:' + id,
    up = (f: (v: DeviceItem, d: Doc) => void, l?: string) =>
      edit(
        d =>
          f(
            d.devices.find(q => q.id === id)!,
            d
          ),
        l
      ),
    scr = v.model ? [{ id: 'main', name: 'Screen' }] : screensOf(def, p)
  const swatch = (on: boolean) =>
    cn(
      'sw size-6 rounded-full outline-none ring-offset-2 ring-offset-background focus-visible:ring-2 focus-visible:ring-ring shadow-[inset_0_0_0_1px_rgb(0_0_0/.14)]',
      on && 'on ring-[1.5px] ring-foreground'
    )
  const pose = ([, rx, ry, rz]: (typeof POSES)[number]) =>
    edit(d => {
      applyProp(d, P + '/rx', rx)
      applyProp(d, P + '/ry', ry)
      applyProp(d, P + '/rz', rz)
      d.devices.find(q => q.id === id)!.ground = rx !== 0
    })
  return (
    <Panel
      kind="dev"
      tabs={[
        [
          'Screen',
          scr.length > 1 ? (
            scr.map(s => (
              <Sec key={s.id} title={s.name}>
                <Screen v={v} id={s.id} up={up} />
              </Sec>
            ))
          ) : (
            <Pad key="s">
              <Screen v={v} id={scr[0]?.id ?? 'main'} up={up} />
            </Pad>
          ),
        ],
        [
          'Effects',
          scr.length > 1 ? (
            scr.map(s => (
              <Sec key={s.id} title={s.name}>
                <ScreenEffects screen={`${P}/screens/${s.id}`} />
              </Sec>
            ))
          ) : (
            <Pad key="fx">
              <ScreenEffects screen={`${P}/screens/${scr[0]?.id ?? 'main'}`} />
            </Pad>
          ),
        ],
        ...(v.model
          ? []
          : [
              [
                'Style',
                <Pad key="st">
                  <Row label="Model">
                    <Pick
                      label="Device model"
                      value={v.def}
                      set={q => swapDevice(id, q)}
                      items={DEVICES.map(d => [d.id, d.name])}
                    />
                  </Row>
                  <Seg
                    label="Material"
                    value={v.style}
                    set={s =>
                      up(q => {
                        q.style = s
                      })
                    }
                    items={[
                      ['real', 'Real'],
                      ['clay', 'Clay'],
                      ['glass', 'Glass'],
                    ]}
                  />
                  {v.style === 'real' ? (
                    <>
                      <div className="flex flex-wrap gap-2.5 px-0.5 py-2.5">
                        {def.colors.map((c, i) => (
                          <button
                            key={c.name}
                            className={swatch(!v.custom && v.color % def.colors.length === i)}
                            title={c.name}
                            aria-label={c.name}
                            style={{ background: `linear-gradient(135deg, ${c.back} 50%, ${c.frame} 50%)` }}
                            onClick={() =>
                              up(q => {
                                q.color = i
                                q.custom = null
                              })
                            }
                          />
                        ))}
                        <button
                          className={swatch(!!v.custom)}
                          title="Your own colours"
                          aria-label="Your own colours"
                          style={{ background: 'conic-gradient(#d8573c,#e6b13d,#4e9b6b,#3d6fc4,#9a55b0,#d8573c)' }}
                          onClick={() =>
                            up(q => {
                              const c = def.colors[q.color % def.colors.length]
                              q.custom ??= { frame: c.frame, back: c.back }
                            })
                          }
                        />
                      </div>
                      {v.custom && (
                        <>
                          <Row label="Frame">
                            <ColorField
                              label="Frame colour"
                              value={v.custom.frame}
                              onChange={c =>
                                up(q => {
                                  q.custom!.frame = c
                                }, 'cf')
                              }
                            />
                          </Row>
                          <Row label="Back">
                            <ColorField
                              label="Back colour"
                              value={v.custom.back}
                              onChange={c =>
                                up(q => {
                                  q.custom!.back = c
                                }, 'cb')
                              }
                            />
                          </Row>
                        </>
                      )}
                    </>
                  ) : (
                    <Row label="Colour">
                      <ColorField
                        label="Material colour"
                        value={v.tint}
                        onChange={c =>
                          up(q => {
                            q.tint = c
                          }, 'tint')
                        }
                      />
                    </Row>
                  )}
                  {v.style === 'glass' && (
                    <Row label="Frost">
                      <Num
                        label="Frost"
                        value={v.frost ?? 0.4}
                        min={0}
                        max={1}
                        step={0.01}
                        onChange={x =>
                          up(q => {
                            q.frost = x
                          }, 'frost')
                        }
                      />
                    </Row>
                  )}
                  {def.params.map(q => (
                    <div className="field" key={q.id}>
                      <span className="name">{q.name}</span>
                      <div className="body">
                        <ParamNum path={`${P}/params/${q.id}`} q={q} />
                      </div>
                      {!q.geo && <KeyBtn path={`${P}/params/${q.id}`} />}
                    </div>
                  ))}
                  <Prop path={P + '/smudge'} label="Fingerprints" min={0} max={1} step={0.01} />
                </Pad>,
              ] as [string, ReactNode],
            ]),
        [
          'Pose',
          <Pad key="p">
            <div className="grid grid-cols-3 gap-1.5 pb-2">
              {POSES.map(q => (
                <Button key={q[0]} size="sm" onClick={() => pose(q)}>
                  {q[0]}
                </Button>
              ))}
            </div>
            {def.rotatable && !v.model && (
              <Seg
                label="Orientation"
                value={v.landscape ? 'l' : 'p'}
                set={q =>
                  up(z => {
                    const rest = Math.abs(z.y - restY(z)) < 0.05
                    z.landscape = q === 'l'
                    if (rest) z.y = restY(z)
                  })
                }
                items={[
                  ['p', 'Upright'],
                  ['l', 'Sideways'],
                ]}
              />
            )}
            <Vec
              label="Rotation"
              paths={[P + '/rx', P + '/ry', P + '/rz']}
              names={['Tilt', 'Turn', 'Roll']}
              step={1}
              unit="°"
            />
            <Vec label="Position, cm" paths={[P + '/x', P + '/y', P + '/z']} names={['Across', 'Up', 'Depth']} />
            <div className="pt-1">
              <Prop path={P + '/scale'} label="Scale" min={0.1} max={4} step={0.01} />
              <Row label="Rest on set">
                <Toggle
                  label="Rest on the set"
                  on={v.ground}
                  set={q =>
                    up(z => {
                      z.ground = q
                      if (!q) z.y = restY(z)
                    })
                  }
                />
              </Row>
            </div>
          </Pad>,
        ],
        [
          'Motion',
          <div key="m" className="px-3 pb-3.5">
            <Moves kind="dev" id={id} />
          </div>,
        ],
        ['3D labels', <Labels key="l" id={id} />],
      ]}
    />
  )
}
/** Eight places round the device. An empty one adds a label there, a taken one opens it. */
function Labels({ id }: { id: string }) {
  const all = useApp(s => s.doc.overlays).filter(o => o.attach === id && o.kind === 'text3d' && !o.shape),
    at = (p: string) => all.find(o => o.spot === p),
    [face, setFace] = useState<'follow' | 'billboard' | 'fixed'>('follow')
  const Spot = ({ p, name }: { p: string; name: string }) => {
    const o = at(p)
    return (
      <button
        className={cn(
          'grid size-7 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring',
          o ? 'bg-primary text-primary-foreground' : 'raise text-muted-foreground hover:text-foreground'
        )}
        aria-label={(o ? 'Edit label, ' : 'Add label, ') + name}
        title={o ? o.text : 'Add a label here'}
        onClick={() =>
          o
            ? select('ov:' + o.id)
            : addOverlay('text3d', {
                attach: id,
                spot: p,
                face,
                text: 'Label',
                font: 'Inter Tight',
                weight: 700,
                size: 1.5,
                depth: 0.12,
                finish: 'clay',
                color: '#ffffff',
                x: 0,
                y: 0,
                z: 0,
              })
        }
      >
        {o ? <Type className="size-3.5" /> : <Plus className="size-3.5" />}
      </button>
    )
  }
  return (
    <div className="space-y-3 px-3 pb-3.5">
      <div className="well mx-auto flex items-center justify-center gap-3 rounded-xl py-3">
        <div className="flex flex-col gap-2.5">
          <Spot p="lt" name="top left" />
          <Spot p="lm" name="left" />
          <Spot p="lb" name="bottom left" />
        </div>
        <div className="flex flex-col items-center gap-2">
          <Spot p="t" name="above" />
          <i className="block h-[68px] w-11 rounded-xl border-2 border-muted-foreground/60" />
          <Spot p="b" name="below" />
        </div>
        <div className="flex flex-col gap-2.5">
          <Spot p="rt" name="top right" />
          <Spot p="rm" name="right" />
          <Spot p="rb" name="bottom right" />
        </div>
      </div>
      <Seg
        label="How labels turn"
        value={face}
        set={v => {
          setFace(v)
          if (all.length)
            edit(d => {
              for (const o of d.overlays) if (o.attach === id && o.spot) o.face = v
            })
        }}
        items={FACES}
      />
    </div>
  )
}
const FACES: ['follow' | 'billboard' | 'fixed', string, string][] = [
  ['follow', 'Follow', 'Turns with the device'],
  ['billboard', 'Billboard', 'Always faces the camera'],
  ['fixed', 'Fixed', 'Stays where the device started'],
]
function GroupPanel({ id }: { id: string }) {
  const g = useApp(s => s.doc.groups?.find(q => q.id === id)),
    d = useApp(s => s.doc),
    P = 'group:' + id
  if (!g) return null
  const inside = [
    ...d.devices.filter(v => v.group === id).map(v => 'dev:' + v.id),
    ...d.overlays.filter(v => v.group === id).map(v => 'ov:' + v.id),
  ]
  return (
    <Panel
      kind="group"
      tabs={[
        [
          'Group',
          <Pad key="g">
            <Input
              aria-label="Group name"
              value={g.name}
              onChange={e =>
                edit(q => {
                  q.groups!.find(z => z.id === id)!.name = e.target.value
                }, 'gname')
              }
            />
            {inside.map(t => {
              const I = iconOf(d, t)
              return (
                <button
                  key={t}
                  className="flex h-8 w-full items-center gap-2.5 rounded-md px-2 text-left outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() => select(t)}
                >
                  <I className="size-4 text-muted-foreground" />
                  <span className="truncate">{nameOf(d, t)}</span>
                </button>
              )
            })}
            <Button size="sm" className="w-full" onClick={() => ungroup(id)}>
              Ungroup
            </Button>
          </Pad>,
        ],
        [
          'Pose',
          <Pad key="p">
            <Vec
              label="Rotation"
              paths={[P + '/rx', P + '/ry', P + '/rz']}
              names={['Tilt', 'Turn', 'Roll']}
              step={1}
              unit="°"
            />
            <Vec label="Position, cm" paths={[P + '/x', P + '/y', P + '/z']} names={['Across', 'Up', 'Depth']} />
            <Prop path={P + '/scale'} label="Scale" min={0.1} max={4} step={0.01} />
          </Pad>,
        ],
        [
          'Motion',
          <div key="m" className="px-3 pb-3.5">
            <Moves kind="dev" id={id} on={P} />
          </div>,
        ],
      ]}
    />
  )
}
const ParamNum = ({
  path,
  q,
}: {
  path: string
  q: { id: string; name: string; min: number; max: number; def: number; step?: number; unit?: string }
}) => {
  const v = useNow(d => {
    const [t, , k] = path.split('/')
    return d.devices.find(z => 'dev:' + z.id === t)?.params[k] ?? q.def
  })
  return (
    <Num
      label={q.name}
      value={v}
      min={q.min}
      max={q.max}
      step={q.step ?? 1}
      unit={q.unit}
      onChange={x => setProp(path, x)}
    />
  )
}

const ANY = 'image/*,video/*,.html,.htm,.jsx,.tsx'
const Thumb = ({
  media,
  note,
  onRemove,
  onEdit,
  onOpen,
  open,
}: {
  media: string
  note?: string
  onRemove: () => void
  onEdit?: () => void
  /** Several clips share this display: clicking one goes to it. */ onOpen?: () => void
  open?: boolean
}) => {
  const m = library.get(media)?.meta
  return (
    <div className="clip flex items-center gap-2.5 py-1">
      <i
        className="grid size-10 shrink-0 place-items-center rounded-md bg-secondary bg-cover bg-center"
        style={{ backgroundImage: m?.thumb ? `url(${m.thumb})` : undefined }}
      >
        {m?.kind === 'code' && <Code className="size-4 text-muted-foreground" />}
      </i>
      <button
        className="min-w-0 flex-1 rounded-sm text-left outline-none enabled:cursor-pointer focus-visible:ring-2 focus-visible:ring-ring"
        disabled={!onOpen}
        aria-expanded={onOpen ? !!open : undefined}
        onClick={onOpen}
      >
        <b className={cn('block truncate font-medium', onOpen && !open && 'text-muted-foreground')}>
          {m?.name ?? 'Missing file'}
        </b>
        <span className="text-xs text-muted-foreground">
          {note ?? (m?.kind === 'video' ? dur(m.dur) : m?.kind === 'code' ? 'Live code' : m ? `${m.w} × ${m.h}` : '')}
        </span>
      </button>
      {onEdit && (
        <Button size="sm" variant="ghost" onClick={onEdit}>
          Edit
        </Button>
      )}
      <Button size="icon-sm" variant="ghost" aria-label="Remove from screen" onClick={onRemove}>
        <X />
      </Button>
    </div>
  )
}
function Screen({
  v,
  id,
  up,
}: {
  v: DeviceItem
  id: string
  up: (f: (v: DeviceItem, d: Doc) => void, l?: string) => void
}) {
  const it = v.screens[id] ?? newScreen(),
    S = (f: (q: typeof it) => void, l?: string) => up(z => f((z.screens[id] ??= newScreen())), l),
    P = `dev:${v.id}/screens/${id}`
  /** The clip under the playhead. Only that one shows its settings; clicking another goes to where it plays. */
  const now = useApp(q => {
    const c = q.doc.devices.find(z => z.id === v.id)?.screens[id]?.clips ?? []
    let n = 0
    c.forEach((k, i) => k.start <= q.time + 1e-4 && (n = i))
    return n
  })
  const many = it.clips.length > 1
  const replace = () =>
    void pickFiles(ANY, !many).then(async f => {
      if (!many) return takeFiles(f, { dev: v.id, screen: id })
      if (!f[0]) return
      try {
        const m = await addFile(f[0])
        S(q => {
          q.clips[now].media = m.meta.id
        })
      } catch (e) {
        toast((e as Error).message, true)
      }
    })
  const after = () =>
    void pickFiles(ANY).then(async fs => {
      for (const f of fs)
        try {
          const m = await addFile(f)
          putOnScreen(v.id, id, m.meta.id, true)
        } catch (e) {
          toast((e as Error).message, true)
        }
    })
  const float = () =>
    void pickFiles('image/*').then(async fs => {
      for (const f of fs) {
        const m = await addFile(f)
        up(z => {
          const q = (z.screens[id] ??= newScreen())
          q.layers.push({
            id: Math.random().toString(36).slice(2, 8),
            media: m.meta.id,
            x: 0.5,
            y: 0.35 + q.layers.length * 0.2,
            w: 0.8,
            z: 1.2 + q.layers.length * 1.1,
          })
          if (!z.explode) z.explode = 1
        })
      }
    })
  return (
    <>
      {it.clips.map((c, i) => {
        const m = library.get(c.media)?.meta,
          on = i === now
        return (
          <div key={c.id} className={cn('space-y-1.5', on && 'pb-1.5')}>
            <Thumb
              media={c.media}
              onOpen={many ? () => seek(c.start) : undefined}
              open={many && on}
              onRemove={() =>
                S(q => {
                  q.clips.splice(i, 1)
                })
              }
              onEdit={m?.kind === 'code' ? () => useApp.setState({ lib: 'Media', code: c.media }) : undefined}
            />
            {on && (m?.kind === 'video' || m?.kind === 'code') && (
              <>
                <Row label="Skip first">
                  <Num
                    label="Skip first"
                    value={c.trim}
                    min={0}
                    max={m.dur || 20}
                    step={0.05}
                    unit="s"
                    onChange={x =>
                      S(q => {
                        q.clips[i].trim = x
                      }, 'trim')
                    }
                  />
                </Row>
                <Row label="Speed">
                  <Num
                    label="Speed"
                    value={c.speed}
                    min={0.1}
                    max={8}
                    step={0.05}
                    unit="×"
                    onChange={x =>
                      S(q => {
                        q.clips[i].speed = x
                      }, 'speed')
                    }
                  />
                </Row>
              </>
            )}
            {on && m?.kind === 'video' && (
              <>
                {m.hasAudio && (
                  <Row label="Volume">
                    <Num
                      label="Volume"
                      value={c.volume}
                      min={0}
                      max={1}
                      step={0.01}
                      onChange={x =>
                        S(q => {
                          q.clips[i].volume = x
                        }, 'vol')
                      }
                    />
                  </Row>
                )}
                <Row label="Loop">
                  <Toggle
                    label="Loop the clip"
                    on={!!c.loop}
                    set={x =>
                      S(q => {
                        q.clips[i].loop = x
                      })
                    }
                  />
                </Row>
              </>
            )}
            {on && m?.kind === 'image' && m.h > m.w * 2.4 && (
              <>
                <Row label="Scroll from">
                  <Num
                    label="Scroll from"
                    value={c.from * 100}
                    min={0}
                    max={100}
                    unit="%"
                    onChange={x =>
                      S(q => {
                        q.clips[i].from = x / 100
                      }, 'from')
                    }
                  />
                </Row>
                <Row label="Scroll to">
                  <Num
                    label="Scroll to"
                    value={c.to * 100}
                    min={0}
                    max={100}
                    unit="%"
                    onChange={x =>
                      S(q => {
                        q.clips[i].to = x / 100
                      }, 'to')
                    }
                  />
                </Row>
                <Row label="Takes">
                  <Num
                    label="Scroll time"
                    value={c.dur || 4}
                    min={0.2}
                    max={60}
                    step={0.1}
                    unit="s"
                    onChange={x =>
                      S(q => {
                        q.clips[i].dur = x
                      }, 'cd')
                    }
                  />
                </Row>
                <Row label="Feel">
                  <Pick
                    label="Scroll easing"
                    value={String(c.ease)}
                    set={x =>
                      S(q => {
                        q.clips[i].ease = x
                      })
                    }
                    items={Object.entries(EASES).map(([k, e]) => [k, e.name])}
                  />
                </Row>
              </>
            )}
            {on && i > 0 && (
              <Row label="Arrives by">
                <Pick
                  label="Transition"
                  value={c.transition}
                  set={x =>
                    S(q => {
                      q.clips[i].transition = x as any
                    })
                  }
                  items={[
                    ['cut', 'Cut'],
                    ['fade', 'Fade'],
                    ['push', 'Push'],
                    ['slide', 'Sheet'],
                  ]}
                />
              </Row>
            )}
          </div>
        )
      })}
      <div className="flex gap-1.5 pb-3">
        <Button size="sm" className="flex-1" onClick={replace}>
          {it.clips.length ? 'Replace' : 'Choose image, video or code'}
        </Button>
        {it.clips.length > 0 && (
          <Button size="sm" className="flex-1" onClick={after}>
            Add after
          </Button>
        )}
      </div>
      {!it.clips.length && (
        <Row label="When empty">
          <Pick
            label="What an empty phone shows"
            value={it.demo ?? 'lock'}
            set={x =>
              S(q => {
                q.demo = x as any
                if (x.startsWith('notice')) Object.assign(q, NOTICE)
              })
            }
            items={[
              ['lock', 'Lock screen'],
              ['notice', 'Notification'],
              ['notice-light', 'Notification, light'],
              ...DEMOS.map(([a, b]) => [a, b] as [string, string]),
            ]}
          />
        </Row>
      )}
      {!it.clips.length && it.demo?.startsWith('notice') && (
        <>
          <Row label="Title">
            <Input
              aria-label="Notification title"
              value={it.title ?? 'Notification'}
              onChange={e =>
                S(q => {
                  q.title = e.target.value
                }, 'nt')
              }
            />
          </Row>
          <Row label="Message">
            <Input
              aria-label="Notification message"
              value={it.note ?? 'Your film is ready'}
              onChange={e =>
                S(q => {
                  q.note = e.target.value
                }, 'nn')
              }
            />
          </Row>
        </>
      )}
      <Row label="Fit">
        <Pick
          label="Fit"
          value={it.fit}
          set={x =>
            S(q => {
              q.fit = x as any
            })
          }
          items={[
            ['cover', 'Fill the screen'],
            ['contain', 'Show all of it'],
            ['width', 'Match the width'],
          ]}
        />
      </Row>
      <Row label="Window">
        <Pick
          label="Window"
          value={it.chrome}
          set={x =>
            S(q => {
              q.chrome = x as any
            })
          }
          items={[
            ['none', 'None'],
            ['browser', 'Browser, full screen'],
            ['desktop', 'Browser on a desktop'],
          ]}
        />
      </Row>
      {(it.chrome === 'desktop' || !it.clips.length) && !it.demo?.startsWith('app:') && (
        <Row label="Wallpaper">
          <Pick
            label="Wallpaper of the display"
            value={it.wall ?? 'plain'}
            set={x => {
              if (x !== 'own')
                return S(q => {
                  if (x === 'plain') delete q.wall
                  else q.wall = x
                })
              void pickFiles('image/*', false).then(async ([f]) => {
                if (!f) return
                const m = await addFile(f)
                useApp.setState(s => ({ media: s.media + 1 }))
                S(q => {
                  q.wall = m.meta.id
                })
              })
            }}
            items={[
              ['plain', 'Blue'],
              ...PAPERS.map(p => [p.id, p.name] as [string, string]),
              ...(it.wall && !paperDef(it.wall)
                ? [[it.wall, library.get(it.wall)?.meta.name ?? 'My picture'] as [string, string]]
                : []),
              ['own', 'Choose a picture…'],
            ]}
          />
        </Row>
      )}
      {it.chrome !== 'none' && (
        <Row label="Address">
          <Input
            aria-label="Address"
            value={it.url}
            onChange={e =>
              S(q => {
                q.url = e.target.value
              }, 'url')
            }
          />
        </Row>
      )}
      {(it.chrome !== 'none' || it.status) && (
        <Row label="Dark">
          <Toggle
            label="Dark window"
            on={it.dark}
            set={x =>
              S(q => {
                q.dark = x
              })
            }
          />
        </Row>
      )}
      <Row label="Status bar">
        <Toggle
          label="Clean status bar"
          on={it.status}
          set={x =>
            S(q => {
              q.status = x
            })
          }
        />
      </Row>
      <Prop path={P + '/scroll'} label="Scroll" min={0} max={1} step={0.005} />
      <Prop path={P + '/brightness'} label="Brightness" min={0} max={1.6} step={0.01} />
      <Row label="Light spill">
        <Num
          label="Light spill"
          value={it.glow}
          min={0}
          max={3}
          step={0.01}
          onChange={x =>
            S(q => {
              q.glow = x
            }, 'glow')
          }
        />
      </Row>
      <Row label="Reflections">
        <Num
          label="Glass gloss"
          value={it.gloss}
          min={0}
          max={1}
          step={0.01}
          onChange={x =>
            S(q => {
              q.gloss = x
            }, 'gloss')
          }
        />
      </Row>
      <Row label="Pixels">
        <Num
          label="Pixels up close"
          value={it.pixels ?? 0}
          min={0}
          max={1}
          step={0.01}
          onChange={x =>
            S(q => {
              q.pixels = x
            }, 'pixels')
          }
        />
      </Row>
      {it.layers.map((l, i) => (
        <div key={l.id} className="space-y-1.5 pt-2">
          <Thumb
            media={l.media}
            note="Floating layer"
            onRemove={() =>
              S(q => {
                q.layers.splice(i, 1)
              })
            }
          />
          {(['x', 'y', 'w', 'z'] as const).map(k => (
            <Row key={k} label={{ x: 'Across', y: 'Down', w: 'Width', z: 'Lift' }[k]}>
              <Num
                label={k}
                value={l[k]}
                min={0}
                max={k === 'z' ? 8 : 1}
                step={0.01}
                onChange={x =>
                  S(q => {
                    q.layers[i][k] = x
                  }, 'ly' + k)
                }
              />
            </Row>
          ))}
        </div>
      ))}
      <div className="pt-2">
        <Button size="sm" className="w-full" onClick={float}>
          <Layers />
          Add a floating layer
        </Button>
      </div>
      {it.layers.length > 0 && <Prop path={`dev:${v.id}/explode`} label="Lift all" min={0} max={2} step={0.01} />}
    </>
  )
}

// ── text and pictures ────────────────────────────────────────────────────

function Layer({ id }: { id: string }) {
  const o = useApp(s => s.doc.overlays.find(q => q.id === id)),
    d = useApp(s => s.doc)
  if (!o) return null
  const P = 'ov:' + id,
    up = (f: (o: Overlay) => void, l?: string) => edit(q => f(q.overlays.find(z => z.id === id)!), l),
    solid = o.kind === 'text3d',
    txt = o.kind !== 'image' && !o.shape,
    flat = o.kind === 'shape',
    open = flat && ['line', 'arrow', 'curve'].includes(o.shape!),
    devs = d.devices.map(v => [v.id, nameOf(d, 'dev:' + v.id)] as [string, string])
  const N = (k: keyof Overlay, n: string, lo: number, hi: number, st = 0.01, u?: string) => (
    <Row label={n}>
      <Num
        label={n}
        value={o[k] as number}
        min={lo}
        max={hi}
        step={st}
        unit={u}
        onChange={x =>
          up(q => {
            ;(q as any)[k] = x
          }, k)
        }
      />
    </Row>
  )
  const change = () =>
    void pickFiles('image/*,video/*', false).then(async ([f]) => {
      if (f) {
        const m = await addFile(f)
        up(q => {
          q.media = m.meta.id
        })
      }
    })
  return (
    <Panel
      kind={'ov' + o.kind}
      tabs={[
        [
          'Style',
          <Pad key="s">
            {txt && (
              <>
                <Textarea
                  aria-label="Text"
                  rows={2}
                  className="mb-2 text-sm"
                  value={o.text}
                  onChange={e =>
                    up(q => {
                      q.text = e.target.value
                    }, 'text')
                  }
                />
                <Row label="Font">
                  <Pick
                    label="Font"
                    value={o.font}
                    set={x =>
                      x === '+'
                        ? void localFont(f =>
                            up(q => {
                              q.font = f
                            })
                          )
                        : up(q => {
                            q.font = x
                          })
                    }
                    items={[...new Set([...FONTS, o.font])]
                      .map(f => [f, f] as [string, string])
                      .concat([['+', 'From this computer…']])}
                  />
                </Row>
                <Row label="Weight">
                  <Num
                    label="Weight"
                    value={o.weight}
                    min={200}
                    max={900}
                    step={50}
                    onChange={x =>
                      up(q => {
                        q.weight = x
                      }, 'w')
                    }
                  />
                </Row>
                <Prop
                  path={P + '/size'}
                  label="Size"
                  min={solid ? 0.5 : 8}
                  max={solid ? 40 : 600}
                  step={solid ? 0.1 : 1}
                />
                {o.kind === 'text' && (
                  <>
                    <Row label="Material">
                      <Pick
                        label="Material"
                        value={o.material ?? 'none'}
                        set={x =>
                          up(q => {
                            if (x === 'none') {
                              delete q.material
                              delete q.matColor2
                              return
                            }
                            q.material = x
                            q.matSpeed ??= 1
                            q.matDepth ??= 1
                            const info = textMaterialInfo(x)
                            if (info) {
                              if (
                                info.defaultColor &&
                                MATERIAL_DEFAULT_COLORS.has((q.color || '#ffffff').toLowerCase())
                              ) {
                                q.color = info.defaultColor
                              }
                              if (info.hasColor2 && info.defaultColor2) {
                                q.matColor2 = info.defaultColor2
                              } else {
                                delete q.matColor2
                              }
                            }
                          })
                        }
                        items={[['none', 'Flat'], ...TEXT_MATERIALS.map(m => [m.id, m.name] as [string, string])]}
                      />
                    </Row>
                    {textMaterialInfo(o.material) && (
                      <>
                        {textMaterialInfo(o.material)!.hasColor2 && (
                          <PropColor path={P + '/matColor2'} label="Accent" />
                        )}
                        <Prop path={P + '/matDepth'} label="Depth" min={0.2} max={2} step={0.05} />
                        <Prop path={P + '/matSpeed'} label="Speed" min={0} max={3} step={0.05} />
                      </>
                    )}
                  </>
                )}
                <PropColor path={P + '/color'} label="Colour" />
                {N('tracking', 'Spacing', -0.1, 0.4, 0.005)}
                {!solid && (
                  <>
                    {N('leading', 'Line height', 0.7, 2)}
                    <Row label="Align">
                      <Seg
                        label="Align"
                        value={o.align}
                        set={x =>
                          up(q => {
                            q.align = x
                          })
                        }
                        items={[
                          ['left', 'Left'],
                          ['center', 'Centre'],
                          ['right', 'Right'],
                        ]}
                      />
                    </Row>
                  </>
                )}
                <Row label="Italic">
                  <Toggle
                    label="Italic"
                    on={o.italic}
                    set={x =>
                      up(q => {
                        q.italic = x
                      })
                    }
                  />
                </Row>
              </>
            )}
            {o.shape && (
              <>
                <Row label="Shape">
                  <Pick
                    label="Shape"
                    value={o.shape}
                    set={x =>
                      up(q => {
                        q.shape = x
                      })
                    }
                    items={flat ? FLATS : SOLIDS}
                  />
                </Row>
                <PropColor path={P + '/color'} label="Colour" />
                {solid ? (
                  <>
                    <Prop path={P + '/size'} label="Size" min={0.5} max={60} step={0.1} />
                    <Prop path={P + '/w'} label="Width" min={0.05} max={6} step={0.01} />
                    <Prop path={P + '/h'} label="Height" min={0.05} max={6} step={0.01} />
                    <Prop path={P + '/d'} label="Depth" min={0.02} max={6} step={0.01} />
                    {['cube', 'panel', 'cylinder'].includes(o.shape) && N('round', 'Roundness', 0, 1)}
                  </>
                ) : (
                  <>
                    <Prop path={P + '/width'} label="Width" k={100} min={1} max={150} step={0.5} unit="%" />
                    {o.shape !== 'line' && o.shape !== 'arrow' && (
                      <Prop path={P + '/tall'} label="Height" k={100} min={1} max={150} step={0.5} unit="%" />
                    )}
                    {N('stroke', open ? 'Thickness' : 'Outline', 0, 80, 1)}
                    {o.shape === 'rect' && N('radius', 'Corners', 0, 300, 1)}
                  </>
                )}
              </>
            )}
            {solid ? (
              <>
                <Row label="Material">
                  <Pick
                    label="Material"
                    value={o.finish}
                    set={x =>
                      up(q => {
                        q.finish = x as any
                      })
                    }
                    items={[
                      ['gloss', 'Glossy plastic'],
                      ['satin', 'Satin metal'],
                      ['chrome', 'Chrome'],
                      ['clay', 'Clay'],
                      ['glass', 'Glass'],
                      ['glow', 'Neon'],
                    ]}
                  />
                </Row>
                {!o.shape && N('depth', 'Thickness', 0.05, 10, 0.05)}
                <Row label="Stick to">
                  <Pick
                    label="Attach to"
                    value={o.attach ?? ''}
                    set={x =>
                      up(q => {
                        if (x) q.attach = x
                        else delete q.attach
                      })
                    }
                    items={[['', 'The set'], ...devs]}
                  />
                </Row>
                {o.attach && (
                  <>
                    <Row label="Sits">
                      <Pick
                        label="Place round the device"
                        value={o.spot ?? ''}
                        set={x =>
                          up(q => {
                            if (x) {
                              q.spot = x
                              q.x = q.y = q.z = 0
                            } else delete q.spot
                          })
                        }
                        items={[
                          ['', 'Anywhere'],
                          ['t', 'Above'],
                          ['b', 'Below'],
                          ['lt', 'Top left'],
                          ['lm', 'Left'],
                          ['lb', 'Bottom left'],
                          ['rt', 'Top right'],
                          ['rm', 'Right'],
                          ['rb', 'Bottom right'],
                        ]}
                      />
                    </Row>
                    <Seg
                      label="How it turns"
                      value={o.face ?? 'follow'}
                      set={x =>
                        up(q => {
                          q.face = x
                        })
                      }
                      items={FACES}
                    />
                  </>
                )}
              </>
            ) : (
              <>
                {o.kind === 'image' && (
                  <>
                    <Button size="sm" className="mb-2 w-full" onClick={change}>
                      Change picture or video
                    </Button>
                    {N('width', 'Width', 0.02, 1.5)}
                  </>
                )}
                {txt && (
                  <Row label="Plate">
                    {o.bg && (
                      <ColorField
                        label="Plate colour"
                        value={o.bg}
                        onChange={x =>
                          up(q => {
                            q.bg = x
                          }, 'plate')
                        }
                      />
                    )}
                    <Toggle
                      label="Background plate"
                      on={!!o.bg}
                      set={x =>
                        up(q => {
                          q.bg = x ? '#1a1a1a' : ''
                        })
                      }
                    />
                  </Row>
                )}
                {((o.bg && !flat) || o.kind === 'image') && (
                  <>
                    {N('radius', 'Corners', 0, 200, 1)}
                    {o.bg && N('pad', 'Padding', 0, 120, 1)}
                  </>
                )}
                {o.kind !== 'callout' && (
                  <>
                    {N('shadow', 'Shadow', 0, 1)}
                    <Row label="Behind">
                      <Toggle
                        label="Place behind the device"
                        on={o.behind}
                        set={x => {
                          up(q => {
                            q.behind = x
                          })
                          if (x && d.set.kind !== 'none')
                            toast(
                              'Flat layers go behind the device only with the “Backdrop only” set. For other sets, use solid 3D text.'
                            )
                        }}
                      />
                    </Row>
                  </>
                )}
                <Prop path={P + '/opacity'} label="Opacity" min={0} max={1} step={0.01} />
              </>
            )}
          </Pad>,
        ],
        [
          'Place',
          <Pad key="p">
            {o.kind === 'callout' && (
              <>
                <Row label="Pinned to">
                  <Pick
                    label="Pinned to"
                    value={o.anchor?.dev ?? ''}
                    set={x =>
                      up(q => {
                        q.anchor = { dev: x, x: q.anchor?.x ?? 0.5, y: q.anchor?.y ?? 0.4 }
                      })
                    }
                    items={devs}
                  />
                </Row>
                <Hint className="pb-2">
                  Drag the ring in the picture to move the pin, and the label to move the text.
                </Hint>
              </>
            )}
            {solid ? (
              <>
                <Vec label="Position, cm" paths={[P + '/x', P + '/y', P + '/z']} names={['Across', 'Up', 'Depth']} />
                <Vec
                  label="Rotation"
                  paths={[P + '/rx', P + '/ry', P + '/rot']}
                  names={['Tilt', 'Turn', 'Roll']}
                  step={1}
                  unit="°"
                />
              </>
            ) : (
              <>
                <Prop path={P + '/x'} label="Across" k={100} min={0} max={100} step={0.5} unit="%" soft />
                <Prop path={P + '/y'} label="Down" k={100} min={0} max={100} step={0.5} unit="%" soft />
                {o.kind !== 'callout' && <Prop path={P + '/rot'} label="Roll" min={-180} max={180} unit="°" />}
              </>
            )}
            {o.kind === 'text' && N('width', 'Wrap at', 0.1, 1)}
            {o.kind !== 'callout' && <Prop path={P + '/scale'} label="Scale" min={0.05} max={5} step={0.01} />}
          </Pad>,
        ],
        [
          'Motion',
          <div key="m" className="px-3 pb-3.5">
            <Moves kind="dev" id={id} on={P} />
          </div>,
          solid,
        ] as [string, ReactNode, boolean],
        ...(solid
          ? []
          : [
              [
                'Timing',
                <Pad key="t">
                  <Row label="Enters">
                    <Pick
                      label="Enters with"
                      value={o.intro}
                      set={x =>
                        up(q => {
                          q.intro = x
                        })
                      }
                      items={INTROS}
                    />
                  </Row>
                  <Row label="At">
                    <Num
                      label="Enter time"
                      value={o.start}
                      min={0}
                      max={d.duration}
                      step={0.05}
                      unit="s"
                      onChange={x =>
                        up(q => {
                          q.start = x
                        }, 'st')
                      }
                    />
                  </Row>
                  <Row label="Takes">
                    <Num
                      label="Intro length"
                      value={o.introDur}
                      min={0.1}
                      max={4}
                      step={0.05}
                      unit="s"
                      onChange={x =>
                        up(q => {
                          q.introDur = x
                        }, 'idur')
                      }
                    />
                  </Row>
                  <Row label="Leaves">
                    <Pick
                      label="Leaves with"
                      value={o.outro}
                      set={x =>
                        up(q => {
                          q.outro = x
                          if (x !== 'none' && q.end > d.duration) q.end = d.duration
                        })
                      }
                      items={INTROS.filter(q => !['words', 'type'].includes(q[0]))}
                    />
                  </Row>
                  {(o.outro !== 'none' || o.end < d.duration) && (
                    <Row label="By">
                      <Num
                        label="Leave time"
                        value={Math.min(o.end, d.duration)}
                        min={0}
                        max={d.duration}
                        step={0.05}
                        unit="s"
                        onChange={x =>
                          up(q => {
                            q.end = x
                          }, 'en')
                        }
                      />
                    </Row>
                  )}
                </Pad>,
              ] as [string, ReactNode],
            ]),
      ]}
    />
  )
}
async function localFont(f: (n: string) => void) {
  const q = (window as any).queryLocalFonts
  if (!q) {
    toast('This browser cannot list installed fonts. Chrome and Edge can.', true)
    return
  }
  try {
    const l: { family: string }[] = await q(),
      names = [...new Set(l.map(x => x.family))].sort()
    useApp.setState({ fontPick: { names, f } })
  } catch {
    toast('Allow font access in the browser to pick an installed font.', true)
  }
}

// ── lamp ─────────────────────────────────────────────────────────────────

function Lamp({ id }: { id: string }) {
  const l = useApp(s => s.doc.rig.lights.find(q => q.id === id))
  if (!l) return null
  type L = NonNullable<typeof l>
  const P = 'light:' + id,
    up = (f: (q: L) => void, k?: string) => edit(d => f(d.rig.lights.find(q => q.id === id)!), k)
  const cut = (x: string) =>
    up(q => {
      q.gobo = +x
      if (+x && q.w > 0.6) {
        const a = q.w * q.h
        q.w = q.h = 0.22
        q.power *= a / 0.0484
        q.goboDist = q.dist * 0.8
      }
    })
  return (
    <Panel
      kind="light"
      tabs={[
        [
          'Lamp',
          <Pad key="l">
            <Row label="Name">
              <Input
                aria-label="Light name"
                value={l.name}
                onChange={e =>
                  up(q => {
                    q.name = e.target.value
                  }, 'ln')
                }
              />
            </Row>
            <Prop
              path={P + '/power'}
              label="Power"
              min={0}
              max={l.power > 200 ? 60000 : 80}
              step={l.power > 200 ? 50 : 0.1}
              soft
            />
            <PropColor path={P + '/color'} label="Colour" />
            <Prop path={P + '/az'} label="Around" min={-180} max={180} unit="°" soft />
            <Prop path={P + '/el'} label="Height" min={-20} max={90} unit="°" />
            <Prop path={P + '/dist'} label="Distance" min={1} max={14} step={0.05} />
            <Prop path={P + '/roll'} label="Roll" min={-90} max={90} unit="°" />
          </Pad>,
        ],
        [
          'Shape',
          <Pad key="s">
            <Seg
              label="Shape"
              value={l.disc ? 'd' : 'r'}
              set={x =>
                up(q => {
                  q.disc = x === 'd'
                })
              }
              items={[
                ['r', 'Softbox'],
                ['d', 'Round'],
              ]}
            />
            <Prop path={P + '/w'} label="Width" min={0.05} max={10} step={0.01} />
            <Prop path={P + '/h'} label="Length" min={0.05} max={10} step={0.01} />
            <Prop path={P + '/edge'} label="Soft edge" min={0} max={1} step={0.01} />
            <Prop path={P + '/gradient'} label="Falloff" min={-1} max={1} step={0.01} />
            <Prop path={P + '/spread'} label="Focus" min={0} max={1} step={0.01} />
            <Row label="In picture">
              <Toggle
                label="Visible to the camera"
                on={l.visible}
                set={x =>
                  up(q => {
                    q.visible = x
                  })
                }
              />
            </Row>
          </Pad>,
        ],
        [
          'Pattern',
          <Pad key="p">
            <Row label="Cut-out">
              <Pick
                label="Light pattern"
                value={String(l.gobo)}
                set={cut}
                items={[
                  ['0', 'None'],
                  ['1', 'Window panes'],
                  ['2', 'Blinds'],
                  ['3', 'Palm'],
                  ['4', 'Leaves'],
                  ['5', 'Slit'],
                  ['6', 'Circle'],
                  ['7', 'Water'],
                ]}
              />
            </Row>
            {l.gobo > 0 && (
              <>
                <Prop path={P + '/goboScale'} label="Size" min={0.2} max={5} step={0.01} />
                <Prop path={P + '/goboDist'} label="From lamp" min={0.5} max={12} step={0.05} />
                <Prop path={P + '/goboRot'} label="Turn" min={-180} max={180} unit="°" />
                <Prop path={P + '/seed'} label="Drift" min={0} max={20} step={0.02} soft />
                <Hint>Keyframe Drift to make leaves sway or water move.</Hint>
              </>
            )}
          </Pad>,
        ],
      ]}
    />
  )
}
