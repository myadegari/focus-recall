// Anki-compatible queue order, new-card positions and day-scoped bury.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { normalizeFc, newFlashcardFields } from './store/model.js'
import { createNote, deleteDeck } from './store/ops.js'
import { queueFor, cardPhase, setCardFlags, intersperse, ankiFnvHash } from './store/queue.js'
import { cardRow, buildApkg } from './anki-format/write.js'
import { readApkg } from './anki-format/read.js'
import { importApkg } from './anki-format/import.js'
import { todayISO } from '../lib/scheduler/index.js'
import { makeSampleApkg } from './test-fixture.js'

const NOW = new Date(2026, 11, 18, 10, 0, 0)
const DAY = 86400000
const TODAY = todayISO(NOW)
const TOMORROW = todayISO(new Date(NOW.getTime() + DAY))

const fresh = (id, extra = {}) => ({
  id, noteId: id, templateIndex: 0, deckId: 1, suspended: false, buried: false,
  ...newFlashcardFields(NOW, {}), ...extra,
})
const fcWith = (cards, decks = null) => {
  const fc = normalizeFc({ decks: decks || undefined })
  fc.cards = cards.map(c => ({ ...c }))
  return fc
}
const reviewCard = (id, due, mod = 0) => fresh(id, {
  due, lastReviewedAt: '2026-12-01T10:00:00.000Z', reps: 2,
  fsrsState: { ...newFlashcardFields(NOW, {}).fsrsState, state: 2 },
  ankiExtra: { mod },
})

describe('Anki queue order (v3 defaults)', () => {
  it('gathers new cards by deck preorder and position, then sorts by template', () => {
    const decks = [
      { id: 1, name: 'Default', cfg: {} },
      { id: 2, name: 'Zebra', cfg: {} },
      { id: 3, name: 'Alpha', cfg: {} },
      { id: 4, name: 'Alpha::Sub', cfg: {} },
    ]
    const fc = fcWith([
      fresh(1, { deckId: 1, position: 1 }),
      fresh(2, { deckId: 2, position: 1 }),
      fresh(3, { deckId: 3, position: 5 }),
      fresh(4, { deckId: 4, position: 2 }),
      fresh(6, { deckId: 3, position: 1, templateIndex: 0 }),
      fresh(5, { deckId: 3, position: 1, templateIndex: 1 }),
    ], decks)
    // Preorder: Alpha (pos 1 ord 0, pos 1 ord 1, pos 5), Alpha::Sub, Default, Zebra,
    // then the stable template sort moves the ord 1 card to the end.
    expect(queueFor(fc, null, { ...fc.cfg, newPerDay: 20 }, NOW).ids).toEqual([6, 3, 4, 1, 2, 5])
    // Cap is applied after gathering, then the cap is stably sorted by template.
    expect(queueFor(fc, null, { ...fc.cfg, newPerDay: 4 }, NOW).ids).toEqual([6, 3, 4, 5])
  })

  it('orders review cards by due day, then fnvhash(id, mod)', () => {
    const cards = [reviewCard(11, TODAY, 100), reviewCard(12, TODAY, 200), reviewCard(13, TODAY, 300), reviewCard(14, TODAY, 400)]
    const fc = fcWith([reviewCard(99, '2026-12-10', 1), ...cards])
    const expected = cards.slice()
      .sort((a, b) => {
        const ha = ankiFnvHash(a.id, a.ankiExtra.mod), hb = ankiFnvHash(b.id, b.ankiExtra.mod)
        return (ha < hb ? -1 : ha > hb ? 1 : 0) || a.id - b.id
      }).map(c => c.id)
    const q = queueFor(fc, null, { ...fc.cfg, newPerDay: 20, revPerDay: 200 }, NOW)
    expect(q.ids).toEqual([99, ...expected])
    // Same input, same order every time.
    expect(queueFor(fc, null, { ...fc.cfg, newPerDay: 20, revPerDay: 200 }, NOW).ids).toEqual(q.ids)
  })

  it('mixes new cards with reviews using Anki’s intersperser', () => {
    expect(intersperse(['r1', 'r2', 'r3'], ['n1', 'n2'])).toEqual(['r1', 'n1', 'r2', 'n2', 'r3'])
    expect(intersperse([], ['n1'])).toEqual(['n1'])
    const fc = fcWith([
      fresh(1, { position: 1 }), fresh(2, { position: 2 }), fresh(3, { position: 3 }),
      reviewCard(4, TODAY, 1), reviewCard(5, TODAY, 2), reviewCard(6, TODAY, 3),
    ])
    const q = queueFor(fc, null, { ...fc.cfg, newPerDay: 2, revPerDay: 3 }, NOW)
    expect(q.counts).toMatchObject({ new: 2, review: 3, newRaw: 3, reviewRaw: 3 })
    expect(q.ids).toEqual([q.review[0].id, 1, q.review[1].id, 2, q.review[2].id])
  })

  it('shows intraday learning cards due now first, previously seen before new ones', () => {
    const fc = fcWith([
      fresh(1, { fsrsState: { state: 1, learning_steps: 0 }, dueAt: new Date(NOW.getTime() - 10 * 60000).toISOString(), reps: 0 }),
      fresh(2, { fsrsState: { state: 1, learning_steps: 1 }, dueAt: new Date(NOW.getTime() - 60000).toISOString(), reps: 1 }),
      fresh(3, { position: 1 }),
    ])
    const q = queueFor(fc, null, { ...fc.cfg, newPerDay: 20 }, NOW)
    expect(q.ids).toEqual([2, 1, 3])
    expect(q.counts).toMatchObject({ learning: 2, new: 1 })
  })
})

describe('deck delete', () => {
  it('deletes the default deck without bringing it back', () => {
    const decks = [{ id: 1, name: 'Default', cfg: {} }, { id: 2, name: 'Other', cfg: {} }]
    const fc = fcWith([
      fresh(1, { deckId: 1, noteId: 1 }),
      fresh(2, { deckId: 2, noteId: 2 }),
    ], decks)
    fc.notes = [{ id: 1, deckId: 1 }, { id: 2, deckId: 2 }]
    fc.dayLog = { day: TODAY, byDeck: { 1: { new: 5, rev: 0 }, 2: { new: 1, rev: 0 } } }
    deleteDeck(fc, 1)
    expect(fc.decks.map(d => d.id)).toEqual([2])
    expect(fc.cards.map(c => c.id)).toEqual([2])
    expect(fc.notes.map(n => n.id)).toEqual([2])
    expect(fc.dayLog.byDeck[1]).toBeUndefined()
    expect(fc.dayLog.byDeck[2]).toEqual({ new: 1, rev: 0 })
    expect(normalizeFc(fc).decks.map(d => d.id)).toEqual([2])
  })

  it('keeps one empty default deck after deleting the last deck', () => {
    const fc = fcWith([fresh(1, { noteId: 1 })])
    fc.notes = [{ id: 1, deckId: 1 }]
    deleteDeck(fc, 1)
    expect(fc.decks).toEqual([{ id: 1, name: 'Default', cfg: { newPerDay: null, revPerDay: null }, ankiExtra: null, groupId: null }])
    expect(fc.cards).toEqual([])
    expect(fc.notes).toEqual([])
  })
})

describe('bury and position', () => {
  it('hides a buried card only for the day it was buried', () => {
    const fc = fcWith([fresh(1, { position: 1 })])
    const buried = setCardFlags(fc, 1, { buried: true }, NOW)
    const card = buried.cards[0]
    expect(card.buriedOn).toBe(TODAY)
    expect(cardPhase(card, TODAY)).toBe('buried')
    expect(queueFor(buried, null, buried.cfg, NOW).counts.new).toBe(0)
    // The next day the card is back in the queue.
    const nextDay = new Date(NOW.getTime() + DAY)
    expect(cardPhase(card, TOMORROW)).toBe('new')
    expect(queueFor(buried, null, buried.cfg, nextDay).counts.new).toBe(1)
    // Unburying clears the day stamp.
    const undone = setCardFlags(buried, 1, { buried: false }, NOW)
    expect(undone.cards[0].buriedOn).toBeUndefined()
    expect(queueFor(undone, null, undone.cfg, NOW).counts.new).toBe(1)
  })

  it('keeps existing positions, backfills missing ones and assigns new cards after the max', () => {
    const fc = normalizeFc({ cards: [fresh(1, { position: 5 }), fresh(2)] })
    expect(fc.cards.find(c => c.id === 1).position).toBe(5)
    expect(fc.cards.find(c => c.id === 2).position).toBe(6)

    const next = normalizeFc({})
    const nt = next.noteTypes.find(t => t.name === 'Basic')
    let id = 100
    createNote(next, { noteTypeId: nt.id, deckId: 1, fields: ['Q1', 'A1'] }, { now: NOW, newId: () => ++id })
    createNote(next, { noteTypeId: nt.id, deckId: 1, fields: ['Q2', 'A2'] }, { now: NOW, newId: () => ++id })
    expect(next.cards.map(c => c.position)).toEqual([1, 2])
  })

  it('exports a new card position as due and round-trips positions through apkg', async () => {
    const card = fresh(7, { position: 42 })
    expect(cardRow(card, { includeScheduling: true, now: NOW, crtDay: 0 })).toMatchObject({ type: 0, queue: 0, due: 42 })

    const wasmBinary = readFileSync(resolve('node_modules/sql.js/dist/sql-wasm.wasm'))
    const { bytes: sample } = await makeSampleApkg(wasmBinary, NOW)
    const parsed = await readApkg(sample, { wasmBinary })
    const first = importApkg(normalizeFc({}), parsed, { now: NOW, appCfg: { reviewMethod: 'fsrs' } })
    const newPositions = f => f.cards.filter(c => cardPhase(c, TODAY) === 'new').map(c => c.position).sort((a, b) => a - b)
    const before = newPositions(first.fc)
    expect(before.length).toBeGreaterThan(0)
    expect(before.every(Number.isFinite)).toBe(true)
    const { bytes } = await buildApkg(first.fc, { wasmBinary, now: NOW })
    const again = importApkg(normalizeFc({}), await readApkg(bytes, { wasmBinary }), { now: NOW, appCfg: { reviewMethod: 'fsrs' } })
    expect(newPositions(again.fc)).toEqual(before)
  })
})
