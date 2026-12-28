// React-facing helpers for the IELTS repository. Pages use these instead of
// touching localStorage / invoke directly, so an empty profile, a loading goal
// and a failed write all look the same to the UI.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ieltsRepository } from './repository'
import { validateEntity, normalizeEntity } from './model'
import { buildStudyPlan, buildDailyPlan, isoDate } from './plan'

export const CURRENT_GOAL_ID = 'current'

export function useStudyGoal() {
  const [goal, setGoal] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const load = useCallback(async () => {
    setLoading(true)
    try {
      const result = await ieltsRepository.list('studyGoals')
      if (!result?.ok) {
        setError(result?.error || 'Could not load the study goal')
        return
      }
      const row = (result.items || []).find(item => item.id === CURRENT_GOAL_ID) || result.items?.[0]
      setGoal(row?.data || null)
      setError('')
    } catch (e) {
      setError(e?.message || 'Could not load the study goal')
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => { load() }, [load])

  const saveGoal = useCallback(async (value) => {
    let normalized
    try {
      normalized = normalizeEntity('studyGoals', { ...value, id: CURRENT_GOAL_ID })
    } catch (e) {
      return { ok: false, error: e.message }
    }
    const check = validateEntity('studyGoals', normalized)
    if (!check.ok) return { ok: false, error: check.errors.join('; '), errors: check.errors }
    const result = await ieltsRepository.put('studyGoals', normalized.id, normalized)
    if (!result?.ok) return result || { ok: false, error: 'Could not save the study goal' }
    setGoal(normalized)
    setError('')
    return result
  }, [])

  return { goal, loading, error, saveGoal, reload: load }
}

export function useDailyPlan(goal, date = isoDate(), minutes) {
  const [saved, setSaved] = useState({})
  const [loadingItems, setLoadingItems] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    if (!goal) { setSaved({}); return }
    setLoadingItems(true)
    ieltsRepository.list('planItems')
      .then(result => {
        if (!active) return
        if (!result?.ok) { setError(result?.error || 'Could not load plan items'); return }
        const next = {}
        for (const row of result.items || []) {
          if (row?.data?.date === date) next[row.id] = row.data
        }
        setSaved(next)
        setError('')
      })
      .catch(e => { if (active) setError(e?.message || 'Could not load plan items') })
      .finally(() => { if (active) setLoadingItems(false) })
    return () => { active = false }
  }, [goal, date])

  const plan = useMemo(() => (goal ? buildStudyPlan(goal, { today: date }) : null), [goal, date])
  const items = useMemo(() => {
    if (!goal || !plan) return []
    return buildDailyPlan(goal, plan, date, { minutes }).map(item => ({
      ...item,
      status: saved[item.id]?.status || 'pending',
    }))
  }, [goal, plan, date, minutes, saved])

  const setItemDone = useCallback(async (item, done) => {
    if (!item?.id) return { ok: false }
    const next = { ...item, status: done ? 'done' : 'pending' }
    const result = await ieltsRepository.put('planItems', next.id, next)
    if (!result?.ok) { setError(result?.error || 'Could not save the plan item'); return result }
    setSaved(previous => ({ ...previous, [next.id]: next }))
    setError('')
    return result
  }, [])

  return { plan, items, saved, loadingItems, error, setItemDone }
}
