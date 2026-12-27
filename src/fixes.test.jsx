import { render, act, cleanup } from '@testing-library/react'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { AppProvider, useApp, today, addDays } from './store'
import { ToastProvider } from './components/ui/toast'
import { newItemFields } from './lib/scheduler'
import { parseQuickAdd } from './lib/quickadd'
import { periodOf, prevPeriod, parentOf, periodLabel, migrateGoalKeys } from './lib/periods'
import { windowOf } from './lib/tasks'
import { renderCard } from './flashcards/template-engine/index.js'
import { importApkg } from './flashcards/anki-format/import.js'
import { readApkg } from './flashcards/anki-format/read.js'
import { importText } from './flashcards/anki-format/text.js'
import { normalizeFc } from './flashcards/store/model.js'

let api
function Probe() { api = useApp(); return null }
const mount = () => render(<ToastProvider><AppProvider><Probe /></AppProvider></ToastProvider>)

beforeEach(() => { localStorage.clear(); api = null })
afterEach(cleanup)

describe('review task lifecycle', () => {
  const seed = ({ doneTask = false } = {}) => {
    const d = today()
    localStorage.setItem('focus-recall', JSON.stringify({
      tasks: [{ id: 'rev-i1', title: '', q: 'do', due: d, src: 'review', item: 'i1', done: doneTask }],
      items: [{ id: 'i1', title: 'Book', date: addDays(d, -2), ...newItemFields(d, {}), due: d }],
      reviewLog: [],
    }))
  }
  it('refuses direct completion of a review task', () => {
    seed()
    mount()
    act(() => api.setStatus('rev-i1', 'done'))
    expect(api.S.tasks.find(t => t.id == 'rev-i1')).toMatchObject({ done: false })
  })
  it('does not recreate review tasks after a legacy task is finished', () => {
    seed({ doneTask: true })
    mount()
    const open = api.S.tasks.filter(t => t.src == 'review' && t.item == 'i1' && !t.done)
    expect(open).toHaveLength(0)
  })
})

describe('repeating task lifecycle', () => {
  it('creates one next occurrence even if a task is unchecked and checked again', () => {
    localStorage.setItem('focus-recall', JSON.stringify({
      tasks: [{ id: 't1', title: 'Daily', repeat: 'daily', due: today(), q: 'drop', src: '', done: false, status: 'todo' }],
    }))
    mount()
    act(() => api.setStatus('t1', 'done'))
    act(() => api.setStatus('t1', 'todo'))
    act(() => api.setStatus('t1', 'done'))
    const open = api.S.tasks.filter(t => t.id != 't1' && !t.done && (t.repeatSeries || t.id) == 't1')
    expect(open).toHaveLength(1)
    expect(open[0].due > today()).toBe(true)
  })
})

describe('date and quick-add fixes', () => {
  it('uses Jalali month and year boundaries and migrates old goal buckets', () => {
    expect(periodOf('month', '2026-12-27')).toBe('jm:1405-10')
    expect(periodOf('year', '2026-12-27')).toBe('jy:1405')
    expect(prevPeriod('jm:1405-01')).toBe('jm:1404-12')
    expect(parentOf('jm:1405-10')).toBe('jy:1405')
    expect(periodLabel('jm:1405-10', true)).toContain('دی')
    expect(windowOf('month', '2026-12-27')).toEqual(['2026-12-22', '2027-01-20'])
    const migrated = migrateGoalKeys({ 'm:2026-12': { items: [{ id: 'g1', text: 'old' }] } })
    expect(migrated['jm:1405-09'].items[0].text).toBe('old')
  })

  it('lets @date and @time-of-day win over the location parser and parses long units', () => {
    const d = '2026-09-25'
    expect(parseQuickAdd('خرید @امروز @صبح', d)).toMatchObject({ title: 'خرید', due: d, tod: 'morning' })
    expect(parseQuickAdd('تست ~30min', d)).toMatchObject({ title: 'تست', est: 30 })
  })
})

describe('flashcard fixes', () => {
  it('reads the zstd-compressed collection of a latest Anki package', async () => {
    const wasmBinary = readFileSync(resolve('node_modules/sql.js/dist/sql-wasm.wasm'))
    const bytes = readFileSync(resolve('src/flashcards/fixtures/new-format.apkg'))
    const parsed = await readApkg(bytes, { wasmBinary })
    const { fc } = importApkg(normalizeFc({}), parsed, { now: new Date('2026-12-18T10:00:00') })
    expect(fc.notes).toHaveLength(3)
    expect(fc.cards).toHaveLength(4)
  })

  it('numbers answer TTS buttons after the question', () => {
    const template = { name: 'Card 1', qfmt: '{{tts en_US:Front}} {{Front}}', afmt: '{{FrontSide}} {{tts en_US:Back}} {{Back}}' }
    const out = renderCard({ template, noteType: { name: 'Basic', type: 'standard' }, fields: { Front: 'hello', Back: 'world' }, showAnswer: true })
    expect(out.tts.map(x => x.text)).toEqual(['hello', 'world'])
    expect(out.autoTts.map(x => x.text)).toEqual(['world'])
    expect([...out.html.matchAll(/data-tts-index="(\d+)"/g)].map(m => m[1])).toEqual(['0', '1'])
  })

  it('imports every card of a multi-cloze note', () => {
    const parsed = {
      col: {
        crt: 1700000000,
        models: { '10': { id: 10, name: 'Cloze', type: 1, flds: [{ name: 'Text', ord: 0 }, { name: 'Back Extra', ord: 1 }],
          tmpls: [{ name: 'Cloze', ord: 0, qfmt: '{{cloze:Text}}', afmt: '{{cloze:Text}}<br>{{Back Extra}}' }], css: '', sortf: 0 } },
        decks: { '1': { id: 1, name: 'Default', conf: 1 } }, dconf: { '1': {} }, conf: {}, tags: {},
      },
      notes: [{ id: 100, guid: 'g1', mid: 10, mod: 1700000000, usn: -1, tags: '', flds: '{{c1::one}} {{c2::two}}\x1fextra', sfld: '', csum: 0, flags: 0, data: '' }],
      cards: [
        { id: 201, nid: 100, did: 1, ord: 0, mod: 0, usn: -1, type: 0, queue: 0, due: 1, ivl: 0, factor: 0, reps: 0, lapses: 0, left: 0, odue: 0, odid: 0, flags: 0, data: '' },
        { id: 202, nid: 100, did: 1, ord: 1, mod: 0, usn: -1, type: 0, queue: 0, due: 2, ivl: 0, factor: 0, reps: 0, lapses: 0, left: 0, odue: 0, odid: 0, flags: 0, data: '' },
      ],
      revlog: [], mediaFiles: {},
    }
    const { fc, report } = importApkg(normalizeFc({}), parsed, { now: new Date('2026-12-18T10:00:00') })
    expect(fc.notes).toHaveLength(1)
    expect(fc.cards.map(c => c.templateIndex).sort()).toEqual([0, 1])
    expect(report.warnings.some(w => w.code == 'badOrdinal')).toBe(false)
  })

  it('imports comma-separated text and skips duplicate notes', () => {
    const fc = normalizeFc({})
    const res = importText(fc, 'Front,Back\nq1,a1\nq2,a2\n', { separator: 'comma', now: new Date('2026-12-18T10:00:00') })
    expect(res.report.added).toBe(2)
    const again = importText(res.fc, 'Front,Back\nq1,a1\n', { separator: 'comma', now: new Date('2026-12-18T10:00:00'), mode: 'ignore' })
    expect(again.report.added).toBe(0)
    expect(again.report.skipped).toBe(1)
  })
})
