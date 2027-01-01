import * as React from 'react'
import { Dialog as D } from 'radix-ui'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from './button'

/** A modal with a title bar. Pass `bare` to draw your own. */
export function Modal({
  title,
  note,
  bare,
  className,
  onClose,
  children,
}: {
  title: string
  note?: string
  bare?: boolean
  className?: string
  onClose: () => void
  children: React.ReactNode
}) {
  return (
    <D.Root
      open
      onOpenChange={o => {
        if (!o) onClose()
      }}
    >
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-40 bg-black/35 data-[state=open]:animate-in" />
        <D.Content
          aria-describedby={undefined}
          className={cn(
            'surface fixed top-1/2 left-1/2 z-40 flex max-h-[calc(100dvh-32px)] w-[min(960px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-xl outline-none',
            className
          )}
        >
          <header className={cn('flex h-12 shrink-0 items-center gap-3 pr-2.5 pl-5', bare && 'sr-only')}>
            <D.Title className="text-sm font-semibold">{title}</D.Title>
            {note && <span className="text-xs text-muted-foreground">{note}</span>}
            <D.Close asChild>
              <Button variant="ghost" size="icon-sm" className="ml-auto" aria-label="Close">
                <X />
              </Button>
            </D.Close>
          </header>
          {children}
        </D.Content>
      </D.Portal>
    </D.Root>
  )
}
