// Deck groups: data normalization, deck membership and collapse state.
import { describe, it, expect } from 'vitest'
import { normalizeFc } from './store/model.js'
import { createGroup, updateGroup, deleteGroup } from './store/ops.js'

const withDecks = () => normalizeFc({
  decks: [
    { id: 1, name: 'Default', cfg: {} },
    { id: 2, name: 'English', cfg: {} },
    { id: 3, name: 'Math', cfg: {} },
  ],
})

describe('deck groups', () => {
  it('normalizes groups and deck membership', () => {
    const fc = normalizeFc({
      deckGroups: [
        { id: 'g1', name: '  Languages  ', collapsed: true },
        { id: 'g1', name: 'Duplicate' },
        { name: 'No id' },
        { id: 'g2', name: '' },
      ],
      decks: [
        { id: 1, name: 'Default', cfg: {}, groupId: 'g1' },
        { id: 2, name: 'Orphan', cfg: {}, groupId: 'missing' },
      ],
    })
    expect(fc.deckGroups).toEqual([
      { id: 'g1', name: 'Languages', collapsed: true },
      { id: 'g2', name: 'Group', collapsed: false },
    ])
    expect(fc.decks.find(d => d.id === 1).groupId).toBe('g1')
    expect(fc.decks.find(d => d.id === 2).groupId).toBeNull()
  })

  it('creates a group and moves decks into it, including from another group', () => {
    const fc = withDecks()
    const a = createGroup(fc, 'Languages', { idGen: () => 10 })
    const b = createGroup(fc, 'Science', { idGen: () => 20 })
    expect(a).toEqual({ id: 10, name: 'Languages', collapsed: false })
    updateGroup(fc, a.id, { deckIds: ['2', '3'] })
    expect(fc.decks.filter(d => d.groupId === 10).map(d => d.id)).toEqual([2, 3])

    updateGroup(fc, b.id, { deckIds: [3] })
    expect(fc.decks.filter(d => d.groupId === 20).map(d => d.id)).toEqual([3])
    expect(fc.decks.filter(d => d.groupId === 10).map(d => d.id)).toEqual([2])

    updateGroup(fc, b.id, { deckIds: [] })
    expect(fc.decks.filter(d => d.groupId === 20)).toEqual([])
  })

  it('renames and collapses a group', () => {
    const fc = withDecks()
    const g = createGroup(fc, 'Old', { idGen: () => 5 })
    updateGroup(fc, g.id, { name: 'New', collapsed: true })
    expect(fc.deckGroups[0]).toEqual({ id: 5, name: 'New', collapsed: true })
    updateGroup(fc, g.id, { name: '   ' })
    expect(fc.deckGroups[0].name).toBe('New')
  })

  it('deletes a group and keeps its decks ungrouped', () => {
    const fc = withDecks()
    const g = createGroup(fc, 'Languages', { idGen: () => 10 })
    updateGroup(fc, g.id, { deckIds: [2, 3] })
    deleteGroup(fc, g.id)
    expect(fc.deckGroups).toEqual([])
    expect(fc.decks.map(d => d.id)).toEqual([1, 2, 3])
    expect(fc.decks.every(d => d.groupId === null)).toBe(true)
  })
})
