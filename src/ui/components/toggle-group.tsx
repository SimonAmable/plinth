import * as React from 'react'
import { ToggleGroup as T } from 'radix-ui'
import { cn } from '@/lib/utils'

export function ToggleGroup({ className, ...props }: React.ComponentProps<typeof T.Root>) {
  return (
    <T.Root
      data-slot="toggle-group"
      className={cn('well flex h-8 w-full items-center gap-px rounded-full p-[3px]', className)}
      {...props}
    />
  )
}

export function ToggleGroupItem({ className, ...props }: React.ComponentProps<typeof T.Item>) {
  return (
    <T.Item
      className={cn(
        'flex h-full flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full px-2.5 text-xs font-medium whitespace-nowrap text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-[state=on]:bg-raised data-[state=on]:text-foreground data-[state=on]:shadow-[inset_0_1px_0_rgb(255_255_255/.09),0_1px_2px_rgb(0_0_0/.3)] [&_svg]:size-3.5',
        className
      )}
      {...props}
    />
  )
}
