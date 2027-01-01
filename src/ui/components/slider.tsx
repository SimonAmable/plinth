import * as React from 'react'
import { Slider as S } from 'radix-ui'
import { cn } from '@/lib/utils'

/** `origin` is where the filled part starts, so a value that can go both ways grows out of its middle. */
export function Slider({ className, origin, ...props }: React.ComponentProps<typeof S.Root> & { origin?: number }) {
  const { min = 0, max = 100, value } = props
  const at = (v: number) => (Math.min(max, Math.max(min, v)) - min) / (max - min)
  const a = at(origin ?? min),
    b = at(value?.[0] ?? min)
  return (
    <S.Root
      data-slot="slider"
      className={cn('group/slider relative flex h-7 w-full touch-none items-center select-none', className)}
      {...props}
    >
      <S.Track className="relative h-[4px] w-full grow rounded-full bg-input shadow-[inset_0_1px_1px_rgb(0_0_0/.35)]">
        <span
          className="absolute h-full rounded-full bg-foreground/75"
          style={{ left: `${Math.min(a, b) * 100}%`, width: `${Math.abs(b - a) * 100}%` }}
        />
      </S.Track>
      <S.Thumb
        aria-label={props['aria-label']}
        className="block size-3.5 rounded-full bg-thumb shadow-[0_0_0_1px_rgb(0_0_0/.14),0_1px_2px_rgb(0_0_0/.25)] outline-none transition-transform group-hover/slider:scale-110 focus-visible:ring-2 focus-visible:ring-ring"
      />
    </S.Root>
  )
}
