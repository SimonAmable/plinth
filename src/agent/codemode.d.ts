/**
 * Plinth Code Mode SDK — injected as `plinth` inside the `execute` tool.
 * Write async JavaScript using `plinth.*` to build, auto-fix, inspect, and render films in one turn.
 */
declare namespace plinth {
  type LookSystem = 'obsidian' | 'alabaster' | 'noir-walnut' | 'slate-minimal'

  interface Beats {
    bpm: number
    spb: number
    beat(n?: number): number
    bar(n?: number): number
    sixteenth(n?: number): number
    at(barIndex: number, beatOffset?: number): number
  }

  type EffectValue = number | string | (number | string)[] | [seconds: number, value: number | string, ease?: string][]
  type EffectSpec = string | ({ style?: string } & Record<string, EffectValue>)
  interface Follow {
    what: string
    by: 'beat' | 'music' | 'pulse' | 'drift'
    amount: number
    rate?: number
    every?: number
    fall?: number
    from?: number
    to?: number
  }

  interface FilmBuilder {
    look(system: LookSystem): this
    shutter(amount?: number): this
    stage(stagePatch: Record<string, unknown>): this
    cast(id: string, actor: Record<string, unknown>): this
    /** Place a sculptural 3D prop (torus, sphere, cylinder, cube, capsule, panel, cone, pyramid, etc.) in glass/chrome/satin/clay/glow. */
    prop(
      id: string,
      opts?: {
        shape?:
          | 'cube'
          | 'sphere'
          | 'cylinder'
          | 'cone'
          | 'pyramid'
          | 'torus'
          | 'capsule'
          | 'panel'
          | 'arrow'
          | 'star'
          | 'heart'
          | 'triangle'
        material?: 'chrome' | 'satin' | 'clay' | 'glass' | 'glow' | 'gloss'
        color?: string
        size?: number
        width?: number
        height?: number
        depth?: number
        round?: number
        at?: [number, number, number]
        turn?: number
        tilt?: number
        roll?: number
        scale?: number
      }
    ): this
    sound(src: string, opts?: { at?: number; trim?: number; gain?: number }): this
    shot(name: string, spec: Record<string, unknown>): this
    /**
     * Switch an effect on: effect('phone.halo', 'neon'), effect('blueprint', { style: 'ink', amount: [1, 0] }, { shot: 'Reveal' }).
     * A number holds, a list spreads over the shot, [[seconds, value, ease], …] are exact keys. Names and ranges: catalog().
     */
    effect(what: string, spec: EffectSpec, opts?: { shot?: string | number }): this
    /** Camera glass for the whole film or one shot. Small faults make it look filmed. */
    lens(spec?: 'none' | 'prime' | 'wide' | 'vintage' | 'action' | EffectSpec, opts?: { shot?: string | number }): this
    /** Let a setting move by itself, on top of its keys: follow('phone.halo.amount', 'beat', 0.6, { every: 2 }). */
    follow(
      what: string,
      by: 'beat' | 'music' | 'pulse' | 'drift',
      amount: number,
      opts?: { rate?: number; every?: number; fall?: number; from?: number; to?: number }
    ): this
    /** Depth-layered behind-device manifesto headlines + closing punchline. */
    manifesto(opts?: {
      name?: string
      show?: string[]
      seconds?: number
      strikes?: { word: string; sub?: string; serif?: boolean }[]
      punchline?: string
      distance?: number
    }): this
    /** 110mm triple-lens camera plateau macro (optional rack-focus blur transitions). */
    macroOptics(deviceId: string, opts?: { seconds?: number; title?: string; rackFocus?: boolean }): this
    /** 105mm grazing backlit MacBook Pro keyboard macro. */
    macroKeyboard(deviceId: string, opts?: { seconds?: number; title?: string; rackFocus?: boolean }): this
    /** 100mm Apple Watch Digital Crown & rings macro. */
    macroCrown(deviceId: string, opts?: { seconds?: number; title?: string; rackFocus?: boolean }): this
    /** 95mm refracting crystal-glass bevel macro. */
    macroGlass(deviceId: string, opts?: { seconds?: number; title?: string; rackFocus?: boolean }): this
    /** Automatic spatial dolly track with 0.55 s motion-blurred whip-ramps & tilted-screen focus math. */
    speedRampOneTake(
      stations: {
        actors: (string | ({ id?: string } & Record<string, unknown>))[]
        seconds?: number
        distance?: number
        distanceEnd?: number
        angleStart?: [number, number]
        angleEnd?: [number, number]
        rollStart?: number
        rollEnd?: number
        title?: string
        serif?: boolean
        behindWord?: string
        behindSerif?: boolean
        move?: Record<string, unknown>
      }[],
      opts?: { name?: string; whipSeconds?: number; spacing?: number; blurOut?: boolean; shutter?: number }
    ): this
    /** Sculptural 3D satin-chrome wordmark finale with optional rack-focus entry & personal crest. */
    endCard(opts?: {
      word?: string
      lead?: string
      subtitle?: string
      seconds?: number
      rackIn?: boolean
      personalLogo?: string
    }): this
    build(): Record<string, unknown>
  }

  /** Curated monochrome & editorial look systems. */
  const looks: Record<LookSystem, { note: string }>
  /** Create a fluent film builder. */
  function film(
    name?: string,
    opts?: { lookSystem?: LookSystem; size?: string; fps?: number; shutter?: number }
  ): FilmBuilder
  /** Musical beat-grid timing helper. */
  function beats(bpm?: number, beatsPerBar?: number): Beats
  /** Compile & load a film (or FilmBuilder). With autoFix: true (default), auto-resolves framing/title issues! */
  function load(
    filmOrBuilder: FilmBuilder | Record<string, unknown> | string,
    opts?: { base?: string; files?: Record<string, string>; autoFix?: boolean; maxFixPasses?: number }
  ): Promise<{ name: string; seconds: number; shots: string[]; check: string[]; fixes: string[] }>
  /** Render a contact sheet (automatically attached as an image in the tool response). */
  function look(opts?: {
    times?: number[]
    shots?: string[]
    engine?: 'realtime' | 'studio'
    width?: number
    quality?: number
    columns?: number
    out?: string
  }): Promise<{ out?: string; notes: string[] }>
  /** Render a single frame to a file path (ideal for recursive Inception frames inside devices). */
  function still(
    out: string,
    opts?: { time?: number; engine?: 'realtime' | 'studio'; width?: number; quality?: number }
  ): Promise<{ out: string }>
  function review(): Promise<string[]>
  function catalog(): Promise<string>
  function guide(topic?: 'film' | 'screens' | 'camera' | 'light' | 'effects' | 'review' | 'codemode'): Promise<string>
  function get(path?: string, time?: number): Promise<unknown>
  function set(args: {
    values?: Record<string, unknown>
    keys?: Record<string, unknown>
    /** { 'phone.halo': 'neon', lens: { style: 'wide', distort: [[0, 0.02], [2, 0.1]] } } */
    effects?: Record<string, EffectSpec>
    /** replaces everything that follows; [] stops it */
    follow?: Follow[]
    note?: string
  }): Promise<unknown>
  function useTemplate(id: string): Promise<unknown>
  function putOnScreen(file: string, device?: string): Promise<unknown>
  function capturePage(opts: {
    url: string
    out: string
    size?: string
    seconds?: number
    dark?: boolean
    steps?: unknown[]
  }): Promise<unknown>
  function render(opts: {
    out: string
    draft?: boolean
    background?: boolean
    engine?: 'auto' | 'realtime' | 'studio'
    shot?: string
    time?: number
  }): Promise<unknown>
  function jobs(opts?: { id?: string; wait?: number; cancel?: boolean }): Promise<unknown>
  function saveProject(out: string): Promise<unknown>
  function openEditor(): Promise<unknown>
}
