import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { useApp } from '../../store'
import { PageHeader, Card, Button, Badge, Tabs, TabsList, TabsTrigger } from '../../ui'
import { ieltsRepository } from '../repository'
import { normalizeEntity, newId } from '../model'
import { loadSampleContent } from '../samples'
import { importTestsFromJson, pickJsonText } from '../importExport'
const TestRunner = lazy(() => import('./TestRunner'))
const WritingLab = lazy(() => import('./WritingLab'))
const SpeakingLab = lazy(() => import('./SpeakingLab'))
const RecallLab = lazy(() => import('./RecallLab'))

export default function Practice() {
  const { tr, nf, notify } = useApp()
  const [tests, setTests] = useState([])
  const [attempts, setAttempts] = useState([])
  const [run, setRun] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [tab, setTab] = useState('tests')

  const load = async () => {
    setLoading(true)
    try {
      const [testResult, attemptResult] = await Promise.all([
        ieltsRepository.list('tests'),
        ieltsRepository.list('attempts'),
      ])
      if (!testResult?.ok) setError(testResult?.error || 'Could not load tests')
      else setTests(testResult.items || [])
      if (!attemptResult?.ok) setError(attemptResult?.error || 'Could not load attempts')
      else setAttempts(attemptResult.items || [])
    } catch (e) {
      setError(e?.message || 'Could not load practice data')
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { load() }, [])

  const inProgress = useMemo(() => attempts.filter(row => row?.data?.status === 'in_progress'), [attempts])
  const testById = useMemo(() => new Map(tests.map(row => [row.id, row.data])), [tests])

  const start = async (test, mode) => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const attempt = normalizeEntity('attempts', {
        id: newId('attempt'), testId: test.id, mode,
        status: 'in_progress', startedAt: new Date().toISOString(), answers: [],
      })
      const result = await ieltsRepository.put('attempts', attempt.id, attempt)
      if (!result?.ok) { setError(result?.error || 'Could not start the test'); return }
      setRun({ test, attempt })
    } catch (e) {
      setError(e?.message || 'Could not start the test')
    } finally {
      setBusy(false)
    }
  }

  const loadSamples = async () => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const result = await loadSampleContent()
      if (!result?.ok) { setError(result?.error || 'Could not import the sample tests'); return }
      await load()
    } catch (e) {
      setError(e?.message || 'Could not import the sample tests')
    } finally {
      setBusy(false)
    }
  }

  const importTests = async () => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const text = await pickJsonText()
      if (!text) return
      const result = await importTestsFromJson(text)
      if (!result?.ok) {
        setError(result?.errors?.join('; ') || tr('importTestsFail'))
        return
      }
      await load()
      notify(tr('importTestsDone'), String(result.imported))
    } catch (e) {
      setError(e?.message || tr('importTestsFail'))
    } finally {
      setBusy(false)
    }
  }

  if (run) {
    return (
      <Suspense fallback={<Card className="p-6"><p className="text-[0.875rem] text-muted-foreground">{tr('loading')}</p></Card>}>
        <TestRunner test={run.test} attempt={run.attempt}
          onExit={() => { setRun(null); load() }}
          onFinished={() => { load() }} />
      </Suspense>
    )
  }

  return (
    <div>
      <PageHeader title={tr('practice')} sub={tr('practiceSub')} />
      {error && <Card className="mb-4 p-4"><p role="alert" className="text-[0.8125rem] text-destructive">{error}</p></Card>}
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="mb-4" aria-label={tr('practice')}>
          <TabsTrigger value="tests">{tr('testsTab')}</TabsTrigger>
          <TabsTrigger value="writing">{tr('skillWriting')}</TabsTrigger>
          <TabsTrigger value="speaking">{tr('skillSpeaking')}</TabsTrigger>
          <TabsTrigger value="recall">{tr('activeRecall')}</TabsTrigger>
        </TabsList>
      </Tabs>

      <Suspense fallback={<Card className="p-6"><p className="text-[0.875rem] text-muted-foreground">{tr('loading')}</p></Card>}>
        {tab === 'writing' && <WritingLab />}
        {tab === 'speaking' && <SpeakingLab />}
        {tab === 'recall' && <RecallLab />}
      </Suspense>

      {tab === 'tests' && inProgress.length > 0 && (
        <Card className="mb-4 p-5">
          <p className="eyebrow">{tr('attemptInProgress')}</p>
          <div className="mt-3 space-y-2">
            {inProgress.map(row => {
              const test = testById.get(row.data?.testId)
              if (!test) return null
              return (
                <div key={row.id} className="flex flex-wrap items-center gap-2 border-b border-border/60 py-2 last:border-0">
                  <div className="min-w-0 flex-1">
                    <p className="text-[0.875rem] font-medium">{test.title}</p>
                    <p className="mt-0.5 text-[0.75rem] text-muted-foreground">{tr(row.data.mode === 'mock' ? 'modeMock' : 'modePractice')}</p>
                  </div>
                  <Button size="sm" onClick={() => setRun({ test, attempt: row.data })}>{tr('resume')}</Button>
                </div>
              )
            })}
          </div>
        </Card>
      )}

      {tab === 'tests' && loading && <Card className="p-6"><p className="text-[0.875rem] text-muted-foreground">{tr('loading')}</p></Card>}

      {tab === 'tests' && !loading && (
        <div className="space-y-4">
          {tests.length === 0 ? (
            <Card className="p-8">
              <p className="text-[0.875rem] leading-relaxed text-muted-foreground">{tr('noTests')}</p>
              <Button className="mt-4" onClick={loadSamples} disabled={busy}>{tr('loadSamples')}</Button>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {tests.map(row => {
                const test = row.data
                const questionCount = (test.sections || []).reduce((sum, section) => sum + (section.questions || []).length, 0)
                return (
                  <Card key={row.id} className="p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="eyebrow">{tr(test.skill === 'listening' ? 'skillListening' : 'skillReading')}</p>
                        <h2 className="mt-1 text-[1rem] font-semibold leading-snug">{test.title}</h2>
                      </div>
                      <Badge>{nf(questionCount)}</Badge>
                    </div>
                    <p className="mt-2 text-[0.75rem] text-muted-foreground">{test.source || test.license}</p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Button size="sm" disabled={busy} onClick={() => start(test, 'practice')}>{tr('startPractice')}</Button>
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => start(test, 'mock')}>{tr('startMock')}</Button>
                    </div>
                  </Card>
                )
              })}
            </div>
          )}
          {tests.length > 0 && (
            <div className="flex justify-end">
              <Button variant="ghost" size="sm" disabled={busy} onClick={loadSamples}>{tr('loadSamples')}</Button>
            </div>
          )}
          <div className="flex justify-end">
            <Button variant="outline" size="sm" disabled={busy} onClick={importTests}>{tr('importTests')}</Button>
          </div>
        </div>
      )}
    </div>
  )
}
