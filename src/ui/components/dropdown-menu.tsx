import * as React from 'react'
import { DropdownMenu as M } from 'radix-ui'
import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

export const DropdownMenu = M.Root
export const DropdownMenuTrigger = M.Trigger

export function DropdownMenuContent({ className, sideOffset = 6, ...props }: React.ComponentProps<typeof M.Content>) {
  return (
    <M.Portal>
      <M.Content
        sideOffset={sideOffset}
        collisionPadding={8}
        className={cn('surface z-50 min-w-52 p-1 outline-none', className)}
        {...props}
      />
    </M.Portal>
  )
}

const item =
  'relative flex h-7 cursor-pointer items-center gap-2 rounded-sm px-2 text-[13px] outline-none data-[disabled]:pointer-events-none data-[disabled]:opacity-40 data-[highlighted]:bg-accent [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground'

export function DropdownMenuItem({
  className,
  keys,
  children,
  ...props
}: React.ComponentProps<typeof M.Item> & { keys?: string }) {
  return (
    <M.Item className={cn(item, className)} {...props}>
      {children}
      {keys && <span className="ml-auto pl-6 text-xs text-muted-foreground">{keys}</span>}
    </M.Item>
  )
}

export function DropdownMenuCheckboxItem({
  className,
  children,
  ...props
}: React.ComponentProps<typeof M.CheckboxItem>) {
  return (
    <M.CheckboxItem className={cn(item, className)} {...props}>
      {children}
      <M.ItemIndicator className="ml-auto">
        <Check className="size-3.5!" />
      </M.ItemIndicator>
    </M.CheckboxItem>
  )
}

export function DropdownMenuSeparator() {
  return <M.Separator className="my-1 h-px bg-border" />
}
export function DropdownMenuLabel({ className, ...props }: React.ComponentProps<typeof M.Label>) {
  return <M.Label className={cn('px-2 pt-1.5 pb-1 text-xs text-muted-foreground', className)} {...props} />
}
