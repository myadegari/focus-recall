import { useEffect, useState } from 'react'
import Modal from '../../components/Modal'
import { Button, Input, Label } from '../../ui'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../components/ui/select'
import { useApp } from '../../store'
import { addDaysISO, daysBetween, isoDate } from '../plan'

const initialForm = goal => ({
  title: goal?.title || 'IELTS preparation',
  kind: goal?.kind || 'exam',
  examType: goal?.examType === 'general' ? 'general' : 'academic',
  deadline: goal?.deadline || addDaysISO(isoDate(), 90),
  target: goal?.target ?? 7,
  current: goal?.current ?? 6,
  skillBands: {
    reading: goal?.skillBands?.reading ?? goal?.current ?? 6,
    listening: goal?.skillBands?.listening ?? goal?.current ?? 6,
    writing: goal?.skillBands?.writing ?? goal?.current ?? 6,
    speaking: goal?.skillBands?.speaking ?? goal?.current ?? 6,
  },
  dailyMinutes: goal?.dailyMinutes ?? 45,
  testMode: goal?.testMode === 'paper' ? 'paper' : 'computer',
})

export default function StudySetup({ open, onOpenChange, goal, onSaved }) {
  const { tr, notify } = useApp()
  const [form, setForm] = useState(() => initialForm(goal))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (open) {
      setForm(initialForm(goal))
      setError('')
    }
  }, [open, goal])

  const set = (key, value) => setForm(previous => ({ ...previous, [key]: value }))
  const isExam = form.kind === 'exam'

  const save = async () => {
    if (!form.deadline) return setError(tr('goalDateRequired'))
    if (daysBetween(isoDate(), form.deadline) < 0) return setError(tr('goalDatePast'))
    setSaving(true)
    setError('')
    try {
      const result = await onSaved({
        ...form,
        title: String(form.title || '').trim() || (isExam ? 'IELTS preparation' : 'Study plan'),
        target: isExam ? Number(form.target) : 0,
        current: isExam ? Number(form.current) : 0,
        skillBands: isExam
          ? Object.fromEntries(['reading', 'listening', 'writing', 'speaking'].map(skill => [skill, Number(form.skillBands[skill])]))
          : null,
        dailyMinutes: Number(form.dailyMinutes),
      })
      if (!result?.ok) {
        setError(result?.error || tr('goalSaveFailed'))
        return
      }
      notify(tr('goalSaved'), '')
      onOpenChange(false)
    } catch (e) {
      setError(e?.message || tr('goalSaveFailed'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open={open} onOpenChange={onOpenChange}
      title={goal?.id ? tr('editGoal') : tr('studySetup')} description={tr('studySetupSub')}
      className="max-w-lg" innerClassName="max-h-[85vh] overflow-y-auto">
      <div className="mt-5 space-y-4">
        <div>
          <Label htmlFor="setup-goal-title">{tr('goalTitle')}</Label>
          <Input id="setup-goal-title" value={form.title} onChange={e => set('title', e.target.value)}
            className="mt-1.5 h-10" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="setup-goal-kind">{tr('goalKind')}</Label>
            <Select value={form.kind} onValueChange={value => set('kind', value)}>
              <SelectTrigger id="setup-goal-kind" className="mt-1.5 h-10 w-full" aria-label={tr('goalKind')}><SelectValue /></SelectTrigger>
              <SelectContent position="popper">
                <SelectItem value="exam">{tr('goalKindExam')}</SelectItem>
                <SelectItem value="course">{tr('goalKindCourse')}</SelectItem>
                <SelectItem value="skill">{tr('goalKindSkill')}</SelectItem>
                <SelectItem value="custom">{tr('goalKindCustom')}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {isExam && (
            <div>
              <Label htmlFor="setup-exam-type">{tr('examType')}</Label>
              <Select value={form.examType} onValueChange={value => set('examType', value)}>
                <SelectTrigger id="setup-exam-type" className="mt-1.5 h-10 w-full" aria-label={tr('examType')}><SelectValue /></SelectTrigger>
                <SelectContent position="popper">
                  <SelectItem value="academic">{tr('examAcademic')}</SelectItem>
                  <SelectItem value="general">{tr('examGeneral')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="setup-deadline">{tr(isExam ? 'examDate' : 'targetDate')}</Label>
            <Input id="setup-deadline" type="date" value={form.deadline} onChange={e => set('deadline', e.target.value)}
              className="mt-1.5 h-10" min={isoDate()} />
          </div>
          <div>
            <Label htmlFor="setup-minutes">{tr('dailyStudyMinutes')}</Label>
            <Input id="setup-minutes" type="number" min="5" max="300" value={form.dailyMinutes}
              onChange={e => set('dailyMinutes', e.target.value)} className="mt-1.5 h-10" />
          </div>
        </div>
        {isExam && (
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <Label htmlFor="setup-target">{tr('targetBand')}</Label>
              <Input id="setup-target" type="number" min="0" max="9" step="0.5" value={form.target}
                onChange={e => set('target', e.target.value)} className="mt-1.5 h-10" />
            </div>
            <div>
              <Label htmlFor="setup-current">{tr('currentBand')}</Label>
              <Input id="setup-current" type="number" min="0" max="9" step="0.5" value={form.current}
                onChange={e => set('current', e.target.value)} className="mt-1.5 h-10" />
            </div>
            <div>
              <Label htmlFor="setup-mode">{tr('testMode')}</Label>
              <Select value={form.testMode} onValueChange={value => set('testMode', value)}>
                <SelectTrigger id="setup-mode" className="mt-1.5 h-10 w-full" aria-label={tr('testMode')}><SelectValue /></SelectTrigger>
                <SelectContent position="popper">
                  <SelectItem value="computer">{tr('modeComputer')}</SelectItem>
                  <SelectItem value="paper">{tr('modePaper')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        )}
        {isExam && (
          <div>
            <Label>{tr('skillBands')}</Label>
            <p className="mt-1 text-[0.75rem] leading-relaxed text-muted-foreground">{tr('skillBandsHint')}</p>
            <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {['reading', 'listening', 'writing', 'speaking'].map(skill => (
                <Input key={skill} type="number" min="0" max="9" step="0.5"
                  aria-label={tr(`skill${skill[0].toUpperCase()}${skill.slice(1)}`)}
                  value={form.skillBands[skill]}
                  onChange={e => set('skillBands', { ...form.skillBands, [skill]: e.target.value })}
                  className="h-10" />
              ))}
            </div>
          </div>
        )}
        {error && <p role="alert" className="rounded-[10px] bg-destructive/10 px-3 py-2 text-[0.75rem] leading-relaxed text-destructive">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" size="sm" onClick={() => onOpenChange(false)} disabled={saving}>{tr('cancel')}</Button>
          <Button type="button" size="sm" onClick={save} disabled={saving}>{tr('saveGoal')}</Button>
        </div>
      </div>
    </Modal>
  )
}
