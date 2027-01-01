import * as React from 'react'
import { cn } from '@/lib/utils'

const base =
  'w-full min-w-0 rounded-md bg-secondary px-2 text-[13px] outline-none placeholder:text-muted-foreground hover:bg-accent focus-visible:bg-raised focus-visible:ring-2 focus-visible:ring-ring'
/** Typing never triggers the editor's shortcuts. */
const quiet = (f?: React.KeyboardEventHandler<any>) => (e: React.KeyboardEvent) => {
  if (!(e.ctrlKey || e.metaKey)) e.stopPropagation()
  f?.(e)
}

export function Input({ className, onKeyDown, ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      data-slot="input"
      type="text"
      className={cn(base, 'h-7', className)}
      onKeyDown={quiet(onKeyDown)}
      {...props}
    />
  )
}

export function Textarea({ className, onKeyDown, ...props }: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(base, 'block resize-none py-1.5', className)}
      onKeyDown={quiet(onKeyDown)}
      {...props}
    />
  )
}
