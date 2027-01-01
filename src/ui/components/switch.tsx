import * as React from 'react'
import { Switch as S } from 'radix-ui'
import { cn } from '@/lib/utils'

export function Switch({ className, ...props }: React.ComponentProps<typeof S.Root>) {
  return (
    <S.Root
      data-slot="switch"
      className={cn(
        'inline-flex h-[22px] w-[40px] shrink-0 cursor-pointer items-center rounded-full bg-input p-0.5 shadow-[inset_0_1px_2px_rgb(0_0_0/.25)] outline-none transition-colors data-[state=checked]:bg-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
        className
      )}
      {...props}
    >
      <S.Thumb className="pointer-events-none block size-[18px] rounded-full bg-knob shadow-[0_1px_2px_rgb(0_0_0/.4)] transition-transform data-[state=checked]:translate-x-[18px]" />
    </S.Root>
  )
}
