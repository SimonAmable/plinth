import * as React from 'react'
import { Command as C } from 'cmdk'
import { Search } from 'lucide-react'
import { cn } from '@/lib/utils'

export function Command({ className, ...props }: React.ComponentProps<typeof C>) {
  return <C className={cn('flex min-h-0 flex-col', className)} {...props} />
}

export function CommandInput(props: React.ComponentProps<typeof C.Input>) {
  return (
    <div className="flex h-12 shrink-0 items-center gap-2.5 border-b px-4">
      <Search className="size-4 text-muted-foreground" />
      <C.Input
        className="h-full w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        {...props}
      />
    </div>
  )
}

export function CommandList({ className, ...props }: React.ComponentProps<typeof C.List>) {
  return <C.List className={cn('max-h-[380px] scroll-py-1 overflow-y-auto p-1', className)} {...props} />
}
export function CommandEmpty(props: React.ComponentProps<typeof C.Empty>) {
  return <C.Empty className="px-3 py-8 text-center text-[13px] text-muted-foreground" {...props} />
}
export function CommandGroup(props: React.ComponentProps<typeof C.Group>) {
  return (
    <C.Group
      className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-muted-foreground"
      {...props}
    />
  )
}
export function CommandItem({ className, ...props }: React.ComponentProps<typeof C.Item>) {
  return (
    <C.Item
      className={cn(
        'flex h-8 cursor-pointer items-center rounded-md px-3 text-[13px] data-[selected=true]:bg-accent',
        className
      )}
      {...props}
    />
  )
}
