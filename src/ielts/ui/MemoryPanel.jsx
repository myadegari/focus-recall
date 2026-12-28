import { useEffect, useMemo, useState } from 'react'
import { useApp, today } from '../../store'
import { Card, Button, Badge, Bar, Chip } from '../../ui'
import { ieltsRepository } from '../repository'
import { memorySummary, errorRetryQueue } from '../memory'
import { cardFromError } from '../cards'
import { errorLabelKey } from '../errors'

export default function MemoryPanel() {
  const { S, upFc, tr, nf, notify } = useApp()
  const [errors, setErrors] = useState([])
  const [minutes, setMinutes] = useState(15)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const day = today()
  const summary = useMemo(() => memorySummary(S.fc, new Date(), minutes), [S.fc, minutes])
  const retry = useMemo(() => errorRetryQueue(errors, day), [errors, day])
  const maxForecast = Math.max(1, ...summary.forecast.map(row => row.count))

  useEffect(() => {
    ieltsRepository.list('errors').then(result => {
      if (result?.ok) setErrors((result.items || []).map(row => row.data).filter(Boolean))
    }).catch(() => {})
  }, [])

  const addCard = async item => {
    if (busy) return
    if (!item?.prompt && !item?.note) { setError(tr('errorMissingQuestion')); return }
    setBusy(true)
    setError('')
    let note = null
    try {
      upFc(fc => { note = cardFromError(fc, item) }, true)
      if (!note) { setError(tr('errorMissingQuestion')); return }
      const next = { ...item, resolved: true }
      const result = await ieltsRepository.put('errors', item.id, next)
      if (result?.ok) {
        setErrors(previous => previous.map(row => row.id === item.id ? next : row))
        notify(tr('addToReviewDone'), '')
      }
    } catch (e) {
      setError(e?.message || 'Could not add the card to review')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mb-6 space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[1.125rem] font-semibold tracking-[-.02em]">{tr('memoryDashboard')}</h2>
          <p className="mt-1 text-[0.8125rem] leading-relaxed text-muted-foreground">{tr('memoryDashboardSub')}</p>
        </div>
        <span className="text-[0.75rem] text-muted-foreground">{tr('reviewNowHint')}</span>
      </div>

      <div className="grid gap-4 md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Card className="p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="eyebrow">{tr('dueNow')}</p>
              <b className="mt-2 block text-[2rem] leading-none tabular-nums">{nf(summary.due)}</b>
            </div>
            <div role="group" aria-label={tr('dailyBudget')} className="flex flex-wrap gap-1.5">
              {[15, 30, 60].map(value => (
                <Chip key={value} active={minutes === value} onClick={() => setMinutes(value)}>{nf(value)} {tr('minutesBudget')}</Chip>
              ))}
            </div>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 text-[0.75rem]">
            <div className="rounded-[10px] bg-[color-mix(in_srgb,var(--foreground)_4%,transparent)] px-3 py-2">
              <span className="block text-muted-foreground">{tr('newCards')}</span><b className="tabular-nums">{nf(summary.counts.new)}</b>
            </div>
            <div className="rounded-[10px] bg-[color-mix(in_srgb,var(--foreground)_4%,transparent)] px-3 py-2">
              <span className="block text-muted-foreground">{tr('learningCards')}</span><b className="tabular-nums">{nf(summary.counts.learning)}</b>
            </div>
            <div className="rounded-[10px] bg-[color-mix(in_srgb,var(--foreground)_4%,transparent)] px-3 py-2">
              <span className="block text-muted-foreground">{tr('reviewCards')}</span><b className="tabular-nums">{nf(summary.counts.review)}</b>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2 text-[0.75rem] text-muted-foreground">
            <span>{tr('estimatedTime')}: <b className="text-foreground">{nf(summary.estimatedMinutes)} {tr('minutesBudget')}</b></span>
            <span>·</span>
            <span>{tr('recommendedCards')}: <b className="text-foreground">{nf(summary.recommended)}</b></span>
          </div>
          <div className="mt-3 grid gap-2 text-[0.75rem] text-muted-foreground">
            <span>{tr('leechCount')}: <b className="text-foreground">{nf(summary.leechCount)}</b></span>
            <span>{tr('retentionRate')}: <b className="text-foreground">{summary.retention == null ? tr('noRetention') : nf(Math.round(summary.retention * 100)) + '%'}</b></span>
            <span>{tr('totalCards')}: <b className="text-foreground">{nf(summary.totalCards)}</b></span>
          </div>
        </Card>

        <Card className="p-5">
          <p className="eyebrow">{tr('forecast')}</p>
          <div className="mt-4 flex h-28 items-end gap-2">
            {summary.forecast.map(row => (
              <div key={row.date} className="flex min-w-0 flex-1 flex-col items-center gap-1 text-[0.625rem] text-muted-foreground">
                <span className="tabular-nums">{row.count || ''}</span>
                <Bar value={row.count ? (row.count / maxForecast) * 100 : 0} className="h-20 w-full" />
                <span>{row.date.slice(5)}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <p className="eyebrow">{tr('errorRetryQueue')}</p>
          <Badge>{nf(retry.length)}</Badge>
        </div>
        {retry.length === 0 ? <p className="mt-3 text-[0.8125rem] text-muted-foreground">{tr('noRetryErrors')}</p> : (
          <div className="mt-3 divide-y divide-border/60">
            {retry.map(item => (
              <div key={item.id} className="flex flex-wrap items-start gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge>{tr(errorLabelKey(item.category))}</Badge>
                    {item.skill && <span className="text-[0.75rem] text-muted-foreground">{item.skill}</span>}
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-[0.8125rem] leading-relaxed">{item.prompt || item.note || item.sourceId}</p>
                </div>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => addCard(item)}>{tr('addToReview')}</Button>
              </div>
            ))}
          </div>
        )}
        {error && <p role="alert" className="mt-3 text-[0.75rem] text-destructive">{error}</p>}
      </Card>
    </div>
  )
}
