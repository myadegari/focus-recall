// Habits: the day's standing tick lists — morning/evening routines and daily
// activities & challenges. They live apart from Today's plan so that page stays
// about starting and doing the day; here is where the repeating things are ticked.
// Skip-it list stays on Today, since it guards today's three tasks.
import { useState } from 'react'
import { SunIcon } from '../components/icons/sun'
import { MoonIcon } from '../components/icons/moon'
import { XIcon } from '../components/icons/x'
import { PlusIcon } from '../components/icons/plus'
import { CheckIcon } from '../components/icons/check'
import { useApp, today, uid, DOW, jsDay, runsOn } from '../store'
import { Button, Input, Badge, PageHeader, Section, cn } from '../ui'

export default function Habits() {
  const { S, up, tr, nf, ask } = useApp()
  const [drafts, setDrafts] = useState({ am: '', pm: '', acts: '' })
  const d = today(), p = S.plan[d] || {}
  const [edit, setEdit] = useState({ am: false, pm: false }), [newDays, setNewDays] = useState([])
  const WD = tr('wdS').split(','), WDF = tr('wd').split(',')
  const setPlan = patch => up(s => { s.plan[d] = { ...(s.plan[d] || {}), ...patch } })
  const ticks = p.ticks || {}, on = k => ticks[k] || []
  const tick = (k, id) => setPlan({ ticks: { ...ticks, [k]: on(k).includes(id) ? on(k).filter(x => x != id) : [...on(k), id] } })
  const draft = k => drafts[k], setDraft = (k, v) => setDrafts(x => ({ ...x, [k]: v }))
  const addRoutine = k => { const text = (drafts[k] || '').trim(); if (!text) return
    const days = DOW.filter(x => newDays.includes(x))
    up(s => { s.routines[k] = [...(s.routines[k] || []), { id: uid(), text, days }] }); setNewDays([]); setDraft(k, '') }
  const todayDow = jsDay(d), todays = k => (S.routines[k] || []).filter(r => runsOn(r, todayDow))
  const cycleRoutine = (k, id, dayIndex) => up(s => { const r = (s.routines[k] || []).find(x => x.id == id); if (!r) return
    const day = DOW[dayIndex]
    const active = Array.isArray(r.days) && r.days.length ? r.days.slice() : DOW.slice()
    if (active.includes(day)) {
      // An empty days list means "every day" in the stored model, so never let the
      // last selected day fall into that state by accident.
      if (active.length <= 1) return
      r.days = DOW.filter(x => active.includes(x) && x != day)
    } else {
      r.days = DOW.filter(x => x == day || active.includes(x))
    } })
  const delRoutine = async (k, id) => { const r = (S.routines[k] || []).find(x => x.id == id)
    if (!await ask({ title: tr('delete'), body: tr('delNamed').replace('{name}', r?.text || ''), ok: tr('delete') })) return
    up(s => { s.routines[k] = (s.routines[k] || []).filter(x => x.id != id) }) }
  const list = k => p[k] || []
  const addItem = k => { const text = (drafts[k] || '').trim(); if (!text) return; setPlan({ [k]: [...list(k), { id: uid(), text, done: false }] }); setDraft(k, '') }
  const toggleItem = (k, id) => setPlan({ [k]: list(k).map(i => i.id == id ? { ...i, done: !i.done } : i) })
  const delItem = async (k, id) => { const item = list(k).find(i => i.id == id)
    if (!await ask({ title: tr('delete'), body: tr('delNamed').replace('{name}', item?.text || ''), ok: tr('delete') })) return
    setPlan({ [k]: list(k).filter(i => i.id != id) }) }
  const Circle = ({ on: filled, color, label, onClick }) => (
    <Button type="button" variant="ghost" size="icon-xs" onClick={onClick} aria-label={label} aria-pressed={!!filled}
      className="size-[18px] shrink-0 cursor-pointer rounded-full border-2 bg-transparent p-0 hover:bg-transparent"
      style={{ borderColor: color || 'var(--border)', background: filled ? (color || 'var(--success)') : 'transparent' }}>
      {filled && <CheckIcon className="size-2.5 text-white" strokeWidth={3.5} />}
    </Button>)
  return (<div>
    <PageHeader eyebrow={tr('habitsEyebrow')} title={tr('habitsTitle')} sub={tr('habitsSub')} />
    <div className="space-y-4">
      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
        <Section title={tr('routines')} hint={`${tr('routineAm')} · ${tr('routinePm')}`}>
          {['am', 'pm'].map(k => { const all = S.routines[k] || []
            return (<div key={k} className="mb-4 last:mb-0">
              <div className="mb-1.5 flex items-center gap-2 text-[0.75rem] font-semibold text-muted-foreground">
                {k == 'am' ? <SunIcon className="size-3.5" /> : <MoonIcon className="size-3.5" />}{tr('routine' + (k == 'am' ? 'Am' : 'Pm'))}
                {all.length > todays(k).length && <span className="font-normal">· {tr('todayOnly')}</span>}
                <Button type="button" variant="ghost" size="sm" onClick={() => { setNewDays([]); setEdit(o => ({ am: k == 'am' ? !o.am : false, pm: k == 'pm' ? !o.pm : false })) }} className="ms-auto h-7 px-2 text-[0.75rem] font-medium text-muted-foreground hover:text-foreground">{tr(edit[k] ? 'close' : 'routineEdit')}</Button>
              </div>
              {todays(k).map(r => (<div key={r.id} className="group/row flex items-center gap-2 rounded-[8px] px-1 py-1.5 transition-colors hover:bg-accent/50">
                <Circle on={on(k).includes(r.id)} label={r.text} onClick={() => tick(k, r.id)} color="var(--success)" />
                <span className={cn('min-w-0 flex-1 truncate text-[0.8125rem]', on(k).includes(r.id) && 'text-muted-foreground line-through')}>{r.text}</span>
                {r.days && r.days.length > 0 && <span className="shrink-0 text-[0.75rem] tabular-nums text-muted-foreground">{nf(r.days.length)}/{nf(DOW.length)}</span>}
                <Button variant="ghost" size="icon-xs" onClick={() => delRoutine(k, r.id)} aria-label={tr('delNamed').replace('{name}', r.text || '')} className="text-muted-foreground opacity-0 hover:bg-destructive/10 hover:text-destructive focus-visible:opacity-100 group-hover/row:opacity-100"><XIcon className="size-3.5" /></Button>
              </div>))}
              {!todays(k).length && <p className="px-1 text-[0.75rem] text-muted-foreground">{tr('noneToday')}</p>}
              {edit[k] && all.map(r => (<div key={r.id} className="group/row flex flex-wrap items-center gap-2 rounded-[8px] px-1 py-1.5 hover:bg-accent/50">
                <span className="min-w-0 flex-1 truncate text-[0.8125rem]">{r.text}</span>
                <div className="flex gap-1">{DOW.map((dd, i) => <Button key={dd} type="button" variant="ghost" size="icon-xs" onClick={() => cycleRoutine(k, r.id, i)} aria-label={r.text + ' ' + WDF[i]} title={WDF[i]} aria-pressed={runsOn(r, i)}
                  className={cn('size-6 rounded-full text-[0.6875rem]', runsOn(r, i) ? 'bg-[color-mix(in_srgb,var(--primary)_14%,transparent)] text-primary' : 'bg-[color-mix(in_srgb,var(--foreground)_6%,transparent)] text-muted-foreground hover:text-foreground')}>{WD[i]}</Button>)}</div>
                <Button variant="ghost" size="icon-xs" onClick={() => delRoutine(k, r.id)} aria-label={tr('delNamed').replace('{name}', r.text || '')} className="text-muted-foreground opacity-0 hover:bg-destructive/10 hover:text-destructive focus-visible:opacity-100 group-hover/row:opacity-100"><XIcon className="size-3.5" /></Button>
              </div>))}
              {edit[k] && <div className="mt-2 rounded-[10px] bg-[color-mix(in_srgb,var(--foreground)_4%,transparent)] px-2.5 py-2">
                <span className="text-[0.75rem] text-muted-foreground">{tr('routineNew')}</span>
                <div className="mt-1.5 flex gap-1">{DOW.map((dd, i) => <Button key={dd} type="button" variant="ghost" size="icon-xs" aria-pressed={newDays.includes(dd)} title={WDF[i]} onClick={() => setNewDays(v => v.includes(dd) ? v.filter(x => x != dd) : [...v, dd])}
                  className={cn('size-6 rounded-full text-[0.6875rem]', newDays.includes(dd) ? 'bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground' : 'bg-[color-mix(in_srgb,var(--foreground)_6%,transparent)] text-muted-foreground hover:text-foreground')}>{WD[i]}</Button>)}</div>
              </div>}
              <div className="mt-2 flex gap-2"><Input value={draft(k)} onChange={e => setDraft(k, e.target.value)} onKeyDown={e => e.key == 'Enter' && addRoutine(k)} placeholder={tr('addRoutine')} aria-label={tr('addRoutine')} className="h-9 text-[0.8125rem]" />
                <Button variant="outline" size="icon-sm" onClick={addRoutine.bind(null, k)} aria-label={tr('add')} className="shrink-0"><PlusIcon className="size-4" /></Button></div>
            </div>) })}
        </Section>
        <Section title={tr('actsTitle')} hint={tr('actsSub')} action={!!list('acts').length && <Badge>{nf(list('acts').filter(i => i.done).length)} / {nf(list('acts').length)}</Badge>}>
          <div className="space-y-0.5">
            {list('acts').map(i => (<div key={i.id} className="group/row flex items-center gap-2.5 rounded-[8px] px-1 py-1.5 transition-colors hover:bg-accent/50">
              <Circle on={i.done} label={i.text} onClick={() => toggleItem('acts', i.id)} color="var(--success)" />
              <span className={cn('min-w-0 flex-1 text-[0.8125rem]', i.done && 'text-muted-foreground line-through')}>{i.text}</span>
              <Button variant="ghost" size="icon-xs" onClick={() => delItem('acts', i.id)} aria-label={tr('delNamed').replace('{name}', i.text || '')} className="text-muted-foreground opacity-0 hover:bg-destructive/10 hover:text-destructive focus-visible:opacity-100 group-hover/row:opacity-100"><XIcon className="size-3.5" /></Button>
            </div>))}
            {!list('acts').length && <p className="px-1 py-0.5 text-[0.75rem] text-muted-foreground">{tr('none')}</p>}
            <div className="mt-2 flex gap-2"><Input value={draft('acts')} onChange={e => setDraft('acts', e.target.value)} onKeyDown={e => e.key == 'Enter' && addItem('acts')} placeholder={tr('actsPh')} aria-label={tr('actsPh')} className="h-9 text-[0.8125rem]" />
              <Button variant="outline" size="icon-sm" onClick={addItem.bind(null, 'acts')} aria-label={tr('add')} className="shrink-0"><PlusIcon className="size-4" /></Button></div>
          </div>
        </Section>
      </div>
    </div>
  </div>)
}
