import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Button, cn } from '../ui'
import { Input } from './ui/input'
import { useApp, TAGS, tagKey } from '../store'
import { pickedTitle } from '../lib/books'
import Modal from './Modal'
import StudyPick from './StudyPick'
// Eisenhower: urgent × important → quadrant
export const quadOf = (urgent, important) => (urgent ? (important ? 'do' : 'delegate') : important ? 'plan' : 'drop')
const STEPS = [{ k: 'urgent', t: 'qUrgent', h: 'qUrgentHint' }, { k: 'important', t: 'qImportant', h: 'qImportantHint' }]
/** Two quick questions. `ask` adds a name field, so a task can be created without leaving the page. */
export default function TaskGuide({ open, onClose, name, ask = false, onDone }) {
  const { S, tr, nf } = useApp(), [ans, setAns] = useState({}), [step, setStep] = useState(0), [title, setTitle] = useState(''), [tag, setTag] = useState('')
  const [book, setBook] = useState(''), [unit, setUnit] = useState('')
  const close = () => { setAns({}); setStep(0); setTitle(''); setTag(''); setBook(''); setUnit(''); onClose?.() }
  const pickTag = t => { const next = tag == t ? '' : t; setTag(next); if (!TAGS.includes(next)) { setBook(''); setUnit('') } }
  const named = !ask || !!title.trim()
  const answer = (k, v) => { const next = { ...ans, [k]: v }; setAns(next)
    if (k == 'urgent') return setStep(1)
    onDone({ quad: quadOf(!!next.urgent, v), title: title.trim() || pickedTitle((S.books || []).find(b => b.id == book), unit, tr, nf), tag, book, unit }); close() }
  return (<Modal open={open} onOpenChange={o => { if (!o) close() }} title={tr('guideTitle')} description={ask ? tr('guideNewSub') : tr('guideSub')}>
    <div className="mt-4 flex min-w-0 items-center gap-2 rounded-2xl border border-border/70 bg-background/40 px-3 py-2">
      {ask
        ? <Input autoFocus value={title} onChange={e => setTitle(e.target.value)} placeholder={tr('addTask')} className="h-8 border-0 bg-transparent px-0 text-sm shadow-none focus-visible:ring-0" aria-label={tr('addTask')} />
        : <><span className="shrink-0 text-[0.75rem] text-muted-foreground">{tr('classifying')}</span>
          <b className="truncate text-sm font-medium" title={name}>{name}</b></>}
    </div>
    {ask && <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
      <span className="text-[0.75rem] text-muted-foreground">{tr('tag')}</span>
      {TAGS.map(t => <Button key={t} type="button" size="xs" variant={tag == t ? 'default' : 'secondary'} aria-pressed={tag == t} onClick={() => pickTag(t)} className="rounded-full px-2.5 text-[0.75rem]">{tr(tagKey(t))}</Button>)}
    </div>}
    {ask && TAGS.includes(tag) && <div className="mt-2.5"><StudyPick book={book} unit={unit} onChange={({ book: b, unit: u }) => { setBook(b); setUnit(u) }} /></div>}
    <div className="mt-4 flex gap-1.5">{STEPS.map((s, i) => <span key={s.k} className={cn('h-1 flex-1 rounded-full transition-colors', i <= step ? 'bg-primary' : 'bg-muted')} />)}</div>
    {step == 1 && (
      <div className="mt-3 flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>{tr('urgent')}: {ans.urgent ? tr('yes') : tr('no')}</span>
        <Button variant="link" size="sm" onClick={() => setStep(0)} className="h-auto px-1 text-xs">{tr('change')}</Button>
      </div>
    )}
    <AnimatePresence mode="wait">
      <motion.div key={step} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: .16 }}>
        <p className="mt-4 font-medium">{tr(STEPS[step].t)}</p>
        <p className="mt-1 text-xs text-muted-foreground">{tr(STEPS[step].h)}</p>
        <div className="mt-5 flex gap-2">
          <Button disabled={!named} className={cn('flex-1', ans[STEPS[step].k] === true && 'ring-2 ring-ring ring-offset-2 ring-offset-card')} onClick={() => answer(STEPS[step].k, true)}>{tr('yes')}</Button>
          <Button disabled={!named} variant="outline" className={cn('flex-1', ans[STEPS[step].k] === false && 'ring-2 ring-ring ring-offset-2 ring-offset-card')} onClick={() => answer(STEPS[step].k, false)}>{tr('no')}</Button>
        </div>
      </motion.div>
    </AnimatePresence>
  </Modal>)
}
