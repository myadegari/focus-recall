import * as React from "react"
import { cn } from "@/lib/utils"

const Input = React.forwardRef(function Input({
  className,
  type,
  ...props
}, ref) {
  return (
    <input
      ref={ref}
      type={type}
      data-slot="input"
      className={cn(
        "h-11 w-full min-w-0 rounded-[10px] border border-transparent bg-input px-3.5 py-1 text-[0.9375rem] outline-none transition placeholder:text-muted-foreground selection:bg-primary/20 selection:text-foreground",
        "focus-visible:ring-[3px] focus-visible:ring-ring/40",
        "file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
        "aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40",
        className
      )}
      {...props}
    />
  )
})

export { Input }
