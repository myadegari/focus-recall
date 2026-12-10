import { useApp } from '../../store'
import { bookStats } from '../../lib/report'
import { Card, Badge } from '../../ui'
import { BookOpenIcon } from '../../components/icons/book-open'
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from '../../components/ui/empty'
export default function HistRead() {
  const { S, tr, nf, fd } = useApp()
  const books = S.books || [], loose = S.items.filter(i => !i.book)
  const looseMin = loose.reduce((a, i) => a + (+i.min || 0), 0)
  if (!books.length && !loose.length) return (<Card className="p-4"><Empty className="p-2 md:p-4"><EmptyHeader><EmptyMedia variant="icon"><BookOpenIcon className="size-5" /></EmptyMedia><EmptyTitle className="text-sm font-normal text-muted-foreground">{tr('histEmpty')}</EmptyTitle></EmptyHeader></Empty></Card>)
  return (<div className="space-y-4">
    {books.map(b => { const st = bookStats(b, S.items)
      return (<Card key={b.id} className="p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0"><h2 className="text-[0.9375rem] font-semibold tracking-[-.01em]">{b.title}</h2>{!!b.author && <p className="mt-0.5 text-[0.75rem] text-muted-foreground">{b.author}</p>}</div>
          <Badge className="mt-0.5 shrink-0 tabular-nums">{nf(st.read)} / {nf(st.total)}</Badge>
        </div>
        <div className="my-4 grid grid-cols-3 gap-2 sm:gap-3">
          {[[nf(Math.round(st.pct * 100)) + tr('pct'), tr('readPct')], [nf(Math.round(st.revPct * 100)) + tr('pct'), tr('revPct')], [nf(st.min) + ' ' + tr('minutes'), tr('timeSpent')]].map(([v, l]) => (
            <div key={l} className="min-w-0 rounded-2xl border border-border/70 bg-background/30 p-3"><b className="block text-base font-bold tabular-nums">{v}</b><span className="mt-0.5 block text-[0.75rem] leading-tight text-muted-foreground">{l}</span></div>))}
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-foreground/10"><span className="block h-full rounded-full bg-primary" style={{ width: `${st.pct * 100}%` }} /></div>
        {!st.list.length && <p className="mt-3 text-[0.75rem] text-muted-foreground">{tr('noSections')}</p>}
        {!!st.unread.length && <div className="mt-4"><p className="mb-1 text-[0.75rem] text-muted-foreground">{tr('lagging')}</p>
          <p className="text-[0.75rem] leading-relaxed">{st.unread.map(i => i.title).join(' · ')}</p></div>}
        {!!st.low.length && <div className="mt-3"><p className="mb-1 text-[0.75rem] text-muted-foreground">{tr('noRev')}</p>
          <p className="text-[0.75rem] leading-relaxed">{st.low.map(i => i.title).join(' · ')}</p></div>}
      </Card>) })}
    {!!loose.length && <Card className="p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-[0.9375rem] font-semibold tracking-[-.01em]">{tr('allReadings')}</h2>
        <Badge className="shrink-0 tabular-nums">{nf(loose.length)} · {nf(looseMin)} {tr('minutes')}</Badge></div>
      <div className="mt-3 space-y-1">{loose.map(i => { const done = (i.done || []).filter(Boolean).length
        return (<div key={i.id} className="flex flex-wrap items-center gap-2 rounded-xl px-1.5 py-1.5 hover:bg-accent/50">
          <span className="min-w-0 flex-1 truncate text-[0.8125rem]">{i.title}</span>
          <span className="shrink-0 text-[0.75rem] tabular-nums text-muted-foreground">{fd(i.date)}</span>
          <span className="shrink-0 text-[0.75rem] tabular-nums text-muted-foreground">{nf(done)}/{nf((i.done || []).length)} {tr('revDone')}</span>
          <span className="shrink-0 text-[0.75rem] tabular-nums text-muted-foreground">{nf(i.min || 0)} {tr('minutes')}</span>
        </div>) })}</div>
    </Card>}
  </div>)
}
