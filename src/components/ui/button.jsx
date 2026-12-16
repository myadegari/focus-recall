import * as React from "react";
import { cva } from "class-variance-authority";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils"
import { Slot } from "radix-ui"

const buttonVariants = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-[12px] text-[0.9375rem] font-semibold leading-none tracking-[-.01em] whitespace-nowrap outline-none transition-all focus-visible:ring-[3px] focus-visible:ring-ring/35 disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:block [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:opacity-90 active:opacity-80",
        destructive:
          "bg-destructive text-white hover:opacity-90 active:opacity-80 focus-visible:ring-destructive/30",
        outline: "bg-secondary text-secondary-foreground hover:brightness-95 active:brightness-90 dark:hover:bg-accent",
        secondary: "bg-muted text-foreground ring-1 ring-border/70 hover:bg-accent",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 px-4",
        xs: "h-6 gap-1 px-2 text-[0.75rem]",
        sm: "h-8 gap-1.5 px-3 text-[0.8125rem]",
        lg: "h-11 px-5",
        icon: "size-10 gap-0 rounded-full p-0",
        "icon-xs": "size-6 gap-0 rounded-full p-0",
        "icon-sm": "size-8 gap-0 rounded-full p-0",
        "icon-lg": "size-11 gap-0 rounded-full p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

// forwardRef matters: Radix triggers (DropdownMenu, Tooltip, Dialog) clone this
// button with a ref to anchor their panel. Without it the panel lands at 0,0.
const Button = React.forwardRef(function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}, ref) {
  const Comp = asChild ? Slot.Root : motion.button

  return (
    <Comp
      ref={ref}
      data-slot="button"
      data-variant={variant}
      data-size={size}
      {...(asChild ? null : { whileTap: { scale: .97 }, transition: { type: "spring", stiffness: 520, damping: 30 } })}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
})

Button.displayName = "Button"

export { Button, buttonVariants }
