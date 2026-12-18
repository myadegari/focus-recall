import { useApp } from '../../store'
import { bookStats } from '../../lib/report'
import { normLadder, stepOf } from '../../lib/scheduler'
import { Section, Row, Badge, Stat, Bar, Divider } from '../../ui'
import { BookOpenIcon } from '../../components/icons/book-open'
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from '../../components/ui/empty'
const Lag = ({ title, items }) => (!items.length ? null : (<div>
  <p className="eyebrow mb-1">{title}</p>
  <p className="text-[0.8125rem] leading-relaxed text-muted-foreground">{items.map(i => i.title).join(' · ')}</p></div>))
export default function HistRead() {
  const { S, tr, nf, fd } = useApp()
  const books = S.books || [], loose = S.items.filter(i => !i.book)
  const looseMin = loose.reduce((a, i) => a + (+i.min || 0), 0)
  if (!books.length && !loose.length) return (<Section title={tr('histRead')} hint={tr('histReadSub')}><Empty className="p-2 md:p-4"><EmptyHeader><EmptyMedia variant="icon"><BookOpenIcon className="size-5" /></EmptyMedia><EmptyTitle className="text-sm font-normal text-muted-foreground">{tr('histEmpty')}</EmptyTitle></EmptyHeader></Empty></Section>)
  return (<div className="space-y-4">
    {books.map(b => { const st = bookStats(b, S.items)
      return (<Section key={b.id} title={b.title} hint={b.author} action={<Badge>{nf(st.read)} / {nf(st.total)}</Badge>} bodyClassName="p-4 md:p-5">
        <div className="grid grid-cols-3 gap-2">
          <Stat value={nf(Math.round(st.pct * 100)) + tr('pct')} label={tr('readPct')} />
          <Stat value={nf(Math.round(st.revPct * 100)) + tr('pct')} label={tr('revPct')} />
          <Stat value={nf(st.min)} label={tr('timeSpent')} />
        </div>
        <Bar value={st.pct * 100} className="mt-3 h-1.5" />
        {!st.list.length && <p className="mt-3 text-[0.8125rem] text-muted-foreground">{tr('noSections')}</p>}
        {(!!st.unread.length || !!st.low.length) && <>
          <Divider className="my-3.5" />
          <div className="space-y-3">
            <Lag title={tr('lagging')} items={st.unread} />
            <Lag title={tr('noRev')} items={st.low} />
          </div>
        </>}
      </Section>) })}
    {!!loose.length && <Section title={tr('allReadings')} hint={tr('histReadSub')} action={<Badge>{nf(loose.length)} · {nf(looseMin)} {tr('minutes')}</Badge>} bodyClassName="p-3">
      <div>{loose.map(i => { const ladder = normLadder(S.cfg?.ladder), done = stepOf(i, ladder)
        const fsrs = S.cfg?.reviewMethod === 'fsrs'
        return (<Row key={i.id} className="gap-2">
          <span className="min-w-0 flex-1 truncate text-[0.8125rem]">{i.title}</span>
          <span className="shrink-0 text-[0.75rem] tabular-nums text-muted-foreground">{fd(i.date)}</span>
          <span className="shrink-0 text-[0.75rem] tabular-nums text-muted-foreground">{fsrs ? `${nf(i.reps || 0)} ${tr('reviews')}` : `${nf(done)}/${nf(ladder.length)} ${tr('revDone')}`}</span>
          <span className="shrink-0 text-[0.75rem] tabular-nums text-muted-foreground">{nf(i.min || 0)} {tr('minutes')}</span>
        </Row>) })}</div>
    </Section>}
  </div>)
}
