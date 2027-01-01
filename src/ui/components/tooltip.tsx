import * as React from 'react'
import { Tooltip as T } from 'radix-ui'
import { cn } from '@/lib/utils'

export const TooltipProvider = T.Provider

/** Wraps one control. `keys` shows its shortcut. */
export function Tip({
  text,
  keys,
  side = 'bottom',
  children,
}: {
  text: React.ReactNode
  keys?: string
  side?: T.TooltipContentProps['side']
  children: React.ReactNode
}) {
  return (
    <T.Root>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content
          side={side}
          sideOffset={6}
          collisionPadding={8}
          className={cn(
            'z-[60] flex max-w-64 items-center gap-2 rounded-md bg-foreground px-2 py-1 text-xs text-background'
          )}
        >
          {text}
          {keys && <kbd className="font-sans opacity-60">{keys}</kbd>}
        </T.Content>
      </T.Portal>
    </T.Root>
  )
}
