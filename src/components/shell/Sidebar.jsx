// The sidebar: the app's map. Brand, search, one group per intent, and the
// working state at the foot (streak, start day, settings).
import { BrainIcon } from '../icons/brain'
import { SettingsIcon } from '../icons/settings'
import Streak from '../Streak'
import { Button, cn } from '../../ui'
import { Kbd } from '../ui/kbd'

const SearchMark = () => (
  <svg viewBox="0 0 20 20" aria-hidden="true" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
    <circle cx="9" cy="9" r="5.25" /><path d="M13 13l3.5 3.5" />
  </svg>)

export default function Sidebar({ compact, groups, label, view, goto, onSearch, onStartDay, tr, nf, pending, focus }) {
  return (
    <aside className={cn('relative z-20 flex h-full shrink-0 flex-col border-e border-border/60 bg-[var(--surface)]',
      compact ? 'w-[68px]' : 'w-[240px]')}>
      <div className={cn('flex items-center gap-2.5 pb-4 pt-5', compact ? 'justify-center px-0' : 'px-4')}>
        <div className="grid size-9 shrink-0 place-items-center rounded-[11px] bg-primary text-primary-foreground shadow-field"><BrainIcon className="size-[18px]" /></div>
        {!compact && (
          <div className="min-w-0">
            <p className="truncate text-[0.9375rem] font-semibold leading-tight tracking-[-.015em]">Focus Recall</p>
            <p className="truncate text-[0.6875rem] leading-tight text-muted-foreground">{tr('appTag')}</p>
          </div>)}
      </div>

      <div className={compact ? 'flex justify-center' : 'px-3'}>
        <button type="button" onClick={onSearch} aria-label={tr('searchPh')} title={tr('searchPh')}
          className={cn('flex items-center gap-2 rounded-[10px] bg-card text-[0.8125rem] text-muted-foreground shadow-field ring-1 ring-border/70 transition-colors hover:bg-accent hover:text-foreground',
            compact ? 'size-9 justify-center' : 'h-9 w-full px-2.5')}>
          <SearchMark />
          {!compact && <><span className="flex-1 truncate text-start">{tr('searchPh')}</span><Kbd className="bg-transparent text-[0.6875rem] ring-1 ring-border/70">Ctrl K</Kbd></>}
        </button>
      </div>

      <nav className="mt-5 min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        {groups.map(([title, keys]) => (
          <div key={title} className="mb-4 last:mb-0">
            {!compact && <p className="mb-1.5 px-2.5 text-[0.6875rem] font-semibold tracking-[.06em] text-muted-foreground/80">{tr(title)}</p>}
            <div className="space-y-0.5">
              {keys.map(k => {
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
            </div>
          </div>))}
      </nav>

      <div className={cn('mt-auto border-t border-border/60 pt-3', compact ? 'px-2' : 'px-3')}>
        {!compact && <div className="mb-2.5"><Streak /></div>}
        {!compact && (
          <Button variant="outline" onClick={onStartDay} className="mb-2.5 h-9 w-full justify-center bg-card text-[0.8125rem] shadow-field">
            {tr('startDay')}
          </Button>)}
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
