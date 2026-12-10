import { useState } from 'react'
import { useApp, today, QC } from '../../store'
import { focusByDay } from '../../lib/report'
import { Badge, Card, cn } from '../../ui'
import { TimerIcon } from '../../components/icons/timer'
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from '../../components/ui/empty'
export default function HistFocus() {
  const { S, tr, nf, fa } = useApp(), [n, setN] = useState(7)
  const d = today(), { rows, keys, max } = focusByDay(S.log || [], S.tasks, n, d)
  const total = rows.reduce((a, r) => a + r.total, 0), best = rows.reduce((a, r) => (r.total > a.total ? r : a), rows[0] || { total: 0 })
  const W = 720, H = 250, pl = 30, pb = 26, pt = 22, bw = (W - pl - 6) / rows.length, y = v => H - pb - (v / max) * (H - pb - pt)
  const loc = fa ? 'fa-IR-u-ca-persian' : 'en-US'
  return (<div className="space-y-4">
    <Card className="p-5 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0"><h2 className="text-[15px] font-semibold tracking-[-.01em]">{tr('histFocus')}</h2>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{tr('focusChartSub')}</p></div>
        <div className="flex shrink-0 gap-1">{[7, 14, 30].map(v => (<button key={v} onClick={() => setN(v)} aria-pressed={n == v}
          className={cn('cursor-pointer rounded-lg px-2.5 py-1 text-[12px] font-semibold tabular-nums transition-colors', n == v ? 'bg-primary/15 text-foreground ring-1 ring-primary/30' : 'text-muted-foreground hover:bg-accent/60')}>{tr('days' + v)}</button>))}</div>
      </div>
      {!total ? <Empty className="gap-2 p-4 md:p-8"><EmptyHeader><EmptyMedia variant="icon"><TimerIcon className="size-4" /></EmptyMedia><EmptyTitle className="text-sm font-normal text-muted-foreground">{tr('noFocus')}</EmptyTitle></EmptyHeader></Empty>
        : <div className="mt-4"><svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ direction: 'ltr' }}>
          {[0, .5, 1].map(v => <g key={v}><line x1={pl} x2={W - 4} y1={y(max * v)} y2={y(max * v)} stroke="var(--border)" strokeDasharray="2 6" />
            <text x="2" y={y(max * v) + 4} fontSize="10" fill="var(--muted-foreground)">{nf(Math.round(max * v))}</text></g>)}
          {rows.map((r, i) => { const x = pl + i * bw, w = Math.max(3, bw * .58), left = x + (bw - w) / 2
            let acc = 0
            return (<g key={r.d}>
              {r.parts.map(p => { const h = (p.min / max) * (H - pb - pt), yy = y(acc + p.min); acc += p.min
                return <rect key={p.id || 'other'} x={left} y={yy} width={w} height={Math.max(1, h)} fill={p.color} rx="2" /> })}
              {!!r.total && <text x={x + bw / 2} y={y(r.total) - 5} textAnchor="middle" fontSize="10" fontWeight="600" fill="var(--foreground)">{nf(r.total)}</text>}
              <text x={x + bw / 2} y={H - 8} textAnchor="middle" fontSize="10" fill="var(--muted-foreground)">{n <= 7
                ? new Date(r.d + 'T00:00').toLocaleDateString(loc, { weekday: 'narrow' }) : nf(+r.d.slice(8))}</text>
            </g>) })}
        </svg>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-muted-foreground">
            {keys.map(k => <span key={k.id} className="inline-flex min-w-0 items-center gap-1.5"><span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: k.color }} /><span className="max-w-[10rem] truncate">{k.label || tr('other')}</span></span>)}
            <span className="ms-auto inline-flex items-center gap-1"><b className="tabular-nums text-foreground">{nf(total)}</b>{tr('totalMin')}</span>
          </div></div>}
    </Card>
    {!!total && <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {[[nf(total), tr('totalMin')], [nf(Math.round(total / Math.max(1, rows.filter(r => r.total).length))), tr('mins')], [nf(best.total) + ' · ' + (best.d ? new Date(best.d + 'T00:00').toLocaleDateString(loc, { month: 'short', day: 'numeric' }) : ''), tr('focusToday')]].map(([v, l]) => (
        <Card key={l} className="p-4"><b className="block text-lg font-bold tabular-nums">{v}</b><span className="mt-1 block text-[12px] leading-tight text-muted-foreground">{l}</span></Card>))}
    </div>}
    <Card className="p-4 md:p-5">
      <div className="flex items-center justify-between gap-2"><h3 className="text-[13px] font-semibold">{tr('tasks')}</h3><Badge className="tabular-nums">{nf(keys.length)}</Badge></div>
      <div className="mt-2 space-y-1">{keys.map(k => <div key={k.id} className="flex items-center gap-2 py-0.5">
        <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: QC[k.q] || 'var(--muted-foreground)' }} />
        <span className="min-w-0 flex-1 truncate text-[12px]">{k.label}</span>
        <span className="shrink-0 text-[12px] tabular-nums text-muted-foreground">{nf(rows.reduce((a, r) => a + (r.parts.find(p => p.id == k.id)?.min || 0), 0))} {tr('mins')}</span>
      </div>)}</div>
    </Card>
  </div>)
}
