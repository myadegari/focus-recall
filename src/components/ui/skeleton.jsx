import { cn } from "@/lib/utils"

function Skeleton({ className, ...props }) {
  return (
    <div
      data-slot="skeleton"
      className={cn("animate-pulse rounded-lg bg-foreground/10", className)}
      {...props}
    />
  )
}

export { Skeleton }
