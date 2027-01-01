import * as React from 'react'
import { Select as S } from 'radix-ui'
import { Check, ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

export const Select = S.Root
export const SelectValue = S.Value
export const SelectGroup = S.Group

export function SelectTrigger({ className, children, ...props }: React.ComponentProps<typeof S.Trigger>) {
  return (
    <S.Trigger
      data-slot="select"
      className={cn(
        'flex h-7 w-full min-w-0 cursor-pointer items-center justify-between gap-1 rounded-md bg-secondary pr-1.5 pl-2 text-left text-[13px] outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring [&>span]:truncate',
        className
      )}
      {...props}
    >
      {children}
      <S.Icon asChild>
        <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
      </S.Icon>
    </S.Trigger>
  )
}

export function SelectContent({ className, children, ...props }: React.ComponentProps<typeof S.Content>) {
  return (
    <S.Portal>
      <S.Content
        position="popper"
        sideOffset={4}
        className={cn(
          'surface z-50 max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width) overflow-hidden',
          className
        )}
        {...props}
      >
        <S.Viewport className="p-1">{children}</S.Viewport>
      </S.Content>
    </S.Portal>
  )
}

export function SelectItem({ className, children, ...props }: React.ComponentProps<typeof S.Item>) {
  return (
    <S.Item
      className={cn(
        'relative flex h-7 cursor-pointer items-center rounded-sm pr-7 pl-2 text-[13px] outline-none data-[highlighted]:bg-accent',
        className
      )}
      {...props}
    >
      <S.ItemText>{children}</S.ItemText>
      <S.ItemIndicator className="absolute right-2">
        <Check className="size-3.5" />
      </S.ItemIndicator>
    </S.Item>
  )
}

export function SelectLabel({ className, ...props }: React.ComponentProps<typeof S.Label>) {
  return <S.Label className={cn('px-2 pt-2 pb-1 text-xs text-muted-foreground', className)} {...props} />
}
