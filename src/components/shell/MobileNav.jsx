import { SettingsIcon } from '../icons/settings'
import { cn } from '../../ui'

// Bottom navigation for phones and narrow PWA windows. The desktop keeps the
// left sidebar; this appears only when the sidebar is hidden.
export default function MobileNav({ narrow, pages, label, view, goto, navLabel }) {
  if (!narrow) return null
  const items = [...pages, 'settings']
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 flex border-t border-border/60 bg-[var(--sidebar)] pb-[env(safe-area-inset-bottom)] backdrop-blur-xl"
      aria-label={navLabel || 'Main'}>
      {items.map(key => {
        const Icon = key === 'settings' ? SettingsIcon : label[key]?.icon
        const active = view === key
        return (
          <button key={key} type="button" onClick={() => goto(key)}
            title={label[key]?.text} aria-current={active ? 'page' : undefined}
            className={cn('flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-[10px] px-1 pb-1.5 pt-2 text-[0.625rem] leading-tight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
              active ? 'text-primary' : 'text-muted-foreground')}>
            {Icon && <Icon className="size-[19px] shrink-0" />}
            <span className="max-w-full truncate">{label[key]?.text}</span>
          </button>
        )
      })}
    </nav>
  )
}
