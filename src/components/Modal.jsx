import { XIcon } from './icons/x'
import { useApp } from '../store'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './ui/dialog'
import { Button } from '../ui'
// Small glass modal card: title + subtitle + close button, children rendered under the header.
export default function Modal({ open, onOpenChange, title, description, children }) {
  const { tr } = useApp()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className="max-w-sm border-0 bg-transparent p-0 shadow-none">
        <div className="rounded-[18px] bg-card p-6 shadow-[0_28px_70px_-24px_rgba(0,0,0,.5)] ring-1 ring-border/70">
          <div className="flex items-start justify-between gap-3">
            <div><DialogTitle className="text-[1.1875rem] font-bold tracking-[-.02em]">{title}</DialogTitle>
              <DialogDescription className="mt-1.5 text-xs text-muted-foreground">{description}</DialogDescription></div>
            <Button variant="ghost" size="icon-sm" onClick={() => onOpenChange?.(false)} aria-label={tr('close')} className="shrink-0 text-muted-foreground"><XIcon className="size-4" /></Button>
          </div>
          {children}
        </div>
      </DialogContent>
    </Dialog>)
}
