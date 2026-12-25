// A saved review session: it is stored with the deck, survives normalizeFc and
// restores the remaining queue, but only on the day it was saved.
import { describe, it, expect } from 'vitest'
import { normalizeFc, newFlashcardFields, liveSession } from './store/model.js'
import { queueFor, gradeCard } from './store/queue.js'

const NOW = new Date(2026, 11, 18, 10, 0, 0)
const fresh = (id, extra = {}) => ({
  id, noteId: id, templateIndex: 0, deckId: 1, suspended: false, buried: false,
  ...newFlashcardFields(NOW, {}), ...extra,
})

describe('review session', () => {
  it('is saved, survives normalizeFc and restores the remaining queue', () => {
    const fc = normalizeFc({})
    fc.cards = [fresh(1, { position: 1 }), fresh(2, { position: 2 }), fresh(3, { position: 3 })]
    const cfg = { ...fc.cfg, newPerDay: 20 }
    const ids = queueFor(fc, null, cfg, NOW).ids
    expect(ids.length).toBe(3)

    // Grade the first card, as Review does, then save the rest of the queue.
    const res = gradeCard(fc, ids[0], 3, cfg, NOW)
    const remaining = ids.slice(1)
    const saved = normalizeFc({ ...res.fc, session: { deckId: null, ids: remaining, done: 1, at: NOW.getTime() } })

    // normalizeFc keeps the session unchanged.
    expect(saved.session).toEqual({ deckId: null, ids: remaining, done: 1, at: NOW.getTime() })
    // Live in the same session: valid and still holds the remaining cards in order.
    const live = liveSession(saved, null, new Date(NOW.getTime() + 60 * 1000))
    expect(live).toEqual(saved.session)
    expect(live.ids).toEqual(remaining)
    expect(live.ids.every(id => saved.cards.some(c => c.id == id))).toBe(true)
    expect(live.ids[0]).toBe(ids[1])
  })

  it('is ignored on another day or for another deck', () => {
    const at = NOW.getTime()
    const session = { deckId: null, ids: [2, 3], done: 1, at }
    const fc = normalizeFc({ session })
    expect(liveSession(fc, null, NOW)).toEqual(session)
    // Later the same day: still valid.
    expect(liveSession(fc, null, new Date(2026, 11, 18, 22, 0, 0))).toEqual(session)
    // After midnight: expired.
    expect(liveSession(fc, null, new Date(2026, 11, 19, 0, 30, 0))).toBeNull()
    // Another deck does not see this session.
    expect(liveSession(fc, 2, NOW)).toBeNull()
    // An empty list or a missing time is not a session.
    expect(normalizeFc({ session: { deckId: null, ids: [], done: 1, at } }).session).toBeUndefined()
    expect(normalizeFc({ session: { deckId: null, ids: [2], done: 1 } }).session).toBeUndefined()
    expect(liveSession(normalizeFc({}), null, NOW)).toBeNull()
  })
})
