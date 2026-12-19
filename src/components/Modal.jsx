import { XIcon } from './icons/x'
import { useApp } from '../store'
import { cn } from '../lib/utils'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './ui/dialog'
import { Button } from '../ui'
// Small glass modal card: title + subtitle + close button, children rendered under the header.
// `className` changes the dialog width; `innerClassName` adds to the card surface (scroll, padding).
export default function Modal({ open, onOpenChange, title, description, children, className, innerClassName }) {
  const { tr } = useApp()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className={cn('max-w-sm border-0 bg-transparent p-0 shadow-none', className)}>
        <div className={cn('rounded-[18px] bg-card p-6 shadow-[0_28px_70px_-24px_rgba(0,0,0,.5)] ring-1 ring-border/70', innerClassName)}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0"><DialogTitle className="text-[1.1875rem] font-bold tracking-[-.02em]">{title}</DialogTitle>
              {description && <DialogDescription className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{description}</DialogDescription>}</div>
            <Button variant="ghost" size="icon-sm" onClick={() => onOpenChange?.(false)} aria-label={tr('close')} title={tr('close')} className="shrink-0 text-muted-foreground"><XIcon className="size-4" /></Button>
          </div>
          {children}
        </div>
      </DialogContent>
    </Dialog>)
}
