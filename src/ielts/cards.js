// Create FSRS memory cards from IELTS errors/questions using the existing
// flashcard store. Cards deliberately go into an "IELTS" deck and carry tags
// that the review/dashboard can use for filtering and source context.
import { ensureDeck, createNote } from '../flashcards/store/ops.js'
import { fieldsObject, noteTypeOf } from '../flashcards/store/model.js'

const normalize = value => String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ')

function basicNoteType(fc) {
  return fc.noteTypes.find(type => type.name === 'Basic')
    || fc.noteTypes.find(type => type.type === 'standard')
    || fc.noteTypes[0]
}

export function addReviewCard(fc, { front, back, tags = [], deckName = 'IELTS' }, opts = {}) {
  const cleanFront = String(front ?? '').trim()
  const cleanBack = String(back ?? '').trim()
  if (!cleanFront || !cleanBack) return null
  const existing = fc.notes.find(note => {
    const type = noteTypeOf(fc, note)
    const values = type ? fieldsObject(type, note) : {}
    return normalize(values.Front ?? values[Object.keys(values)[0]]) === normalize(cleanFront)
      && (note.tags || []).includes('ielts')
  })
  if (existing) return existing
  const deck = ensureDeck(fc, deckName)
  const noteType = basicNoteType(fc)
  if (!noteType) return null
  return createNote(fc, {
    noteTypeId: noteType.id,
    deckId: deck.id,
    fields: [cleanFront, cleanBack],
    tags: [...new Set(['ielts', ...tags])],
  }, opts)
}

export function cardFromError(fc, error, opts = {}) {
  const front = error?.prompt || error?.note || `${error?.skill || 'IELTS'} error`
  const lines = []
  if (error?.answer) lines.push(`Correct answer: ${error.answer}`)
  if (error?.explanation) lines.push(String(error.explanation))
  if (error?.note) lines.push(`Note: ${error.note}`)
  lines.push(`Source: ${error?.sourceType || 'practice'}${error?.sourceId ? ` ${error.sourceId}` : ''}`)
  return addReviewCard(fc, {
    front,
    back: lines.join('\n\n'),
    tags: ['error', error?.skill, error?.category].filter(Boolean),
  }, opts)
}

export function cardFromQuestion(fc, question, opts = {}) {
  const front = question?.prompt || 'IELTS question'
  const back = [
    `Correct answer: ${question?.answer ?? ''}`,
    question?.explanation ? String(question.explanation) : '',
    `Source: question ${question?.id || ''}`,
  ].filter(Boolean).join('\n\n')
  return addReviewCard(fc, {
    front,
    back,
    tags: ['question', question?.skill, question?.type].filter(Boolean),
  }, opts)
}
