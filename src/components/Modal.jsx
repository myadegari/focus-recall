import { XIcon } from './icons/x'
import { useApp } from '../store'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './ui/dialog'
// Small glass modal card: title + subtitle + close button, children rendered under the header.
export default function Modal({ open, onOpenChange, title, description, children }) {
  const { tr } = useApp()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className="max-w-sm border-0 bg-transparent p-0 shadow-none">
        <div className="rounded-[18px] bg-card p-6 shadow-[0_28px_70px_-24px_rgba(0,0,0,.5)] ring-1 ring-border/70">
          <div className="flex items-start justify-between gap-3">
            <div><DialogTitle className="text-[19px] font-bold tracking-[-.02em]">{title}</DialogTitle>
              <DialogDescription className="mt-1.5 text-xs text-muted-foreground">{description}</DialogDescription></div>
            <button onClick={() => onOpenChange?.(false)} aria-label={tr('close')} className="cursor-pointer rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"><XIcon className="size-4" /></button>
          </div>
          {children}
        </div>
      </DialogContent>
    </Dialog>)
}
