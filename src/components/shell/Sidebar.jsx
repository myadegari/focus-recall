// The sidebar: the app's map. One flat list of pages, and the working
// state at the foot (streak and settings).
import { SettingsIcon } from '../icons/settings'
import Streak from '../Streak'
import { cn } from '../../ui'

export default function Sidebar({ compact, pages, label, view, goto, tr, nf, pending, focus }) {
  return (
    <aside className={cn('relative z-20 flex h-full shrink-0 flex-col border-e border-border/60 bg-[var(--surface)]',
      compact ? 'w-[68px]' : 'w-[240px]')}>
      <nav className="mt-4 min-h-0 flex-1 space-y-0.5 overflow-y-auto px-3 pb-4">
        {pages.map(k => {
          const Icon = label[k].icon, active = view == k
          return (
            <button key={k} type="button" onClick={() => goto(k)} title={label[k].text} aria-current={active ? 'page' : undefined}
              className={cn('flex w-full cursor-pointer items-center gap-2.5 rounded-[10px] py-2 text-[0.875rem] transition-colors',
                compact ? 'justify-center px-0' : 'px-2.5',
                active ? 'bg-card font-medium text-foreground shadow-field ring-1 ring-border/70' : 'text-muted-foreground hover:bg-accent/80 hover:text-foreground')}>
              <Icon className={cn('size-[17px] shrink-0', active ? 'text-primary' : 'text-muted-foreground/80')} />
              {!compact && <span className="min-w-0 flex-1 truncate text-start">{label[k].text}</span>}
              {!compact && k == 'focus' && focus.run && <span className="shrink-0 text-[0.75rem] font-medium tabular-nums text-primary">{focus.left}</span>}
              {!compact && k == 'read' && pending > 0 && <span className="grid size-5 shrink-0 place-items-center rounded-full bg-[color-mix(in_srgb,var(--destructive)_14%,transparent)] text-[0.6875rem] font-semibold tabular-nums text-destructive">{nf(pending)}</span>}
            </button>) })}
      </nav>

      <div className={cn('mt-auto border-t border-border/60 pt-3', compact ? 'px-2' : 'px-3')}>
        {!compact && <div className="mb-2.5"><Streak /></div>}
        <button type="button" onClick={() => goto('settings')} title={label.settings.text} aria-current={view == 'settings' ? 'page' : undefined}
          className={cn('mb-3 flex w-full cursor-pointer items-center gap-2.5 rounded-[10px] py-2 text-[0.875rem] transition-colors',
            compact ? 'justify-center px-0' : 'px-2.5',
            view == 'settings' ? 'bg-card font-medium text-foreground shadow-field ring-1 ring-border/70' : 'text-muted-foreground hover:bg-accent/80 hover:text-foreground')}>
          <SettingsIcon className={cn('size-[17px] shrink-0', view == 'settings' ? 'text-primary' : 'text-muted-foreground/80')} />
          {!compact && <span className="min-w-0 flex-1 truncate text-start">{label.settings.text}</span>}
        </button>
      </div>
    </aside>)
}
