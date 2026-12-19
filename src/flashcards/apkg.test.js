// Round trip against the real sample package: import it, check the counts, then
// export it and import the result again to prove the writer keeps the data.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { readApkg } from './anki-format/read.js'
import { importApkg } from './anki-format/import.js'
import { buildApkg, computeReq, DEFAULT_DCONF } from './anki-format/write.js'
import { importText, exportText } from './anki-format/text.js'
import { normalizeFc, fieldsOf, cardsForNote } from './store/model.js'
import { createNote } from './store/ops.js'
import { renderForCard } from './store/queue.js'
import { renderCard, clozeNumbers } from '../flashcards/template-engine/index.js'
import { makeSampleApkg } from './test-fixture.js'

const wasmBinary = readFileSync(resolve('node_modules/sql.js/dist/sql-wasm.wasm'))
const NOW = new Date('2026-12-18T10:00:00')

const loadSample = async () => {
  const { bytes } = await makeSampleApkg(wasmBinary, NOW)
  const parsed = await readApkg(bytes, { wasmBinary })
  return importApkg(normalizeFc({}), parsed, { now: NOW, appCfg: { reviewMethod: 'fsrs' } })
}

describe('apkg import', () => {
  it('reads the sample into 3 notes, 4 cards and two decks', async () => {
    const { fc, report } = await loadSample()
    expect(fc.notes).toHaveLength(3)
    expect(fc.cards).toHaveLength(4)
    expect(report.notesAdded).toBe(3)
    expect(report.cardsAdded).toBe(4)
    expect(fc.decks.map(d => d.name).sort()).toEqual(['Default', 'Sample Verbs'])
  })

  it('keeps the note type: 3 fields, 2 templates, CSS', async () => {
    const { fc } = await loadSample()
    const nt = fc.noteTypes.find(t => t.name === 'Sample Type')
    expect(nt).toBeTruthy()
    expect(fieldsOf(nt)).toEqual(['Front', 'Back', 'Extra'])
    expect(nt.templates).toHaveLength(2)
    expect(nt.css).toContain('.card')
    expect(nt.type).toBe('standard')
  })

  it('given two identical runs, a second import in ignore mode adds nothing', async () => {
    const first = await loadSample()
    const { bytes } = await makeSampleApkg(wasmBinary, NOW)
    const parsed = await readApkg(bytes, { wasmBinary })
    const again = importApkg(first.fc, parsed, { now: NOW, mode: 'ignore' })
    expect(again.fc.notes).toHaveLength(3)
    expect(again.fc.cards).toHaveLength(4)
    expect(again.report.notesAdded).toBe(0)
    expect(again.report.cardsAdded).toBe(0)
  })

  it('only gives the second card to notes with an Extra field', async () => {
    const { fc } = await loadSample()
    const withExtra = fc.notes.filter(n => String(n.fields[2] || '').trim())
    const total = fc.notes.reduce((n, note) => n + cardsForNote(fc, note).length, 0)
    expect(total).toBe(4)
    expect(withExtra.length).toBe(1)
    const first = fc.notes.find(n => String(n.fields[2] || '').trim())
    expect(cardsForNote(fc, first)).toEqual([0, 1])
  })

  it('renders the front without the answer and the back with it', async () => {
    const { fc } = await loadSample()
    const note = fc.notes.find(n => n.fields[0] === 'go')
    const card = fc.cards.find(c => c.noteId === note.id && c.templateIndex === 0)
    const front = renderForCard(fc, card)
    const back = renderForCard(fc, card, { showAnswer: true })
    expect(front.html).not.toContain('went')
    expect(back.html).toContain('went')
  })
})

describe('apkg export', () => {
  it('writes a package that imports back with the same notes, cards and fields', async () => {
    const { fc } = await loadSample()
    const { bytes, stats } = await buildApkg(fc, { wasmBinary, now: NOW })
    expect(stats.notes).toBe(3)
    expect(stats.cards).toBe(4)

    const parsed = await readApkg(bytes, { wasmBinary })
    expect(parsed.col.ver).toBe(11)
    expect(parsed.notes).toHaveLength(3)
    expect(parsed.cards).toHaveLength(4)
    expect(parsed.notes.every(n => n.sfld != null)).toBe(true)

    const back = importApkg(normalizeFc({}), parsed, { now: NOW })
    expect(back.fc.notes).toHaveLength(3)
    expect(back.fc.cards).toHaveLength(4)
    const byGuid = new Map(back.fc.notes.map(n => [n.guid, n]))
    for (const note of fc.notes) {
      const same = byGuid.get(note.guid)
      expect(same, note.guid).toBeTruthy()
      expect(same.fields).toEqual(note.fields)
    }
    expect(back.fc.decks.map(d => d.name).sort()).toEqual(['Default', 'Sample Verbs'])
  })

  it('keeps {{tts}} tokens verbatim and the model req table', async () => {
    const fc = normalizeFc({})
    fc.noteTypes.push({
      id: 77, name: 'TTS', type: 'standard',
      fields: [{ name: 'Front', ord: 0 }, { name: 'Back', ord: 1 }, { name: 'Extra', ord: 2 }],
      templates: [
        { name: 'Card 1', ord: 0, qfmt: '{{tts en_US:Front}}', afmt: '{{Front}}' },
        { name: 'Card 2', ord: 1, qfmt: '{{#Extra}}{{Back}}{{/Extra}}', afmt: '{{Front}}' },
      ],
      css: '', sortField: 0,
    })
    createNote(fc, { noteTypeId: 77, deckId: 1, fields: ['hello', 'world', 'x'] }, { now: NOW })
    const { bytes } = await buildApkg(fc, { wasmBinary, now: NOW })
    const parsed = await readApkg(bytes, { wasmBinary })
    const model = Object.values(parsed.col.models)[0]
    expect(model.req).toEqual([[0, 'any', [0]], [1, 'all', [1, 2]]])
    const qfmt = model.tmpls.map(t => t.qfmt).join('\n')
    expect(qfmt).toMatch(/\{\{tts en_US/)
  })
})

// Everything below was checked against the installed Anki 26.11 backend:
// the same template text, cloze markup, special fields, filters, req table,
// default deck config, stock note types and text format.
describe('Anki 26.11 template rendering', () => {
  const std = { name: 'MyType', type: 'standard' }

  it('cloze markup matches Anki: active, inactive, hints, multi-ordinal and nested', () => {
    const clozeNt = { name: 'Cloze', type: 'cloze' }
    const clozeT = { name: 'Cloze', qfmt: '{{cloze:Text}}', afmt: '{{cloze:Text}}<br>\n{{Back Extra}}' }
    const fields = { Text: '{{c1::one}} {{c2::two::hint}} {{c1,2::both}} {{c1::outer {{c2::inner}}}}', 'Back Extra': 'extra' }
    const box = html => { const d = document.createElement('div'); d.innerHTML = html; return d }
    const q0 = renderCard({ template: clozeT, noteType: clozeNt, fields, cardOrd: 0 })
    const b0 = box(q0.html)
    expect([...b0.querySelectorAll('span.cloze')].map(s => [s.dataset.ordinal, s.dataset.cloze, s.textContent]))
      .toEqual([['1', 'one', '[...]'], ['1,2', 'both', '[...]'], ['1', 'outer <span class="cloze-inactive" data-ordinal="2">inner</span>', '[...]']])
    expect([...b0.querySelectorAll('span.cloze-inactive')].map(s => [s.dataset.ordinal, s.textContent])).toEqual([['2', 'two']])
    const q1 = renderCard({ template: clozeT, noteType: clozeNt, fields, cardOrd: 1 })
    const b1 = box(q1.html)
    expect([...b1.querySelectorAll('span.cloze')].map(s => [s.dataset.ordinal, s.dataset.cloze, s.textContent]))
      .toEqual([['2', 'two', '[hint]'], ['1,2', 'both', '[...]'], ['2', 'inner', '[...]']])
    expect([...b1.querySelectorAll('span.cloze-inactive')].map(s => s.textContent)).toEqual(['one', 'outer [...]'])
    const a1 = renderCard({ template: clozeT, noteType: clozeNt, fields, cardOrd: 1, showAnswer: true, front: q1 })
    const ba = box(a1.html)
    expect([...ba.querySelectorAll('span.cloze')].map(s => [s.dataset.ordinal, s.textContent, s.dataset.cloze]))
      .toEqual([['2', 'two', undefined], ['1,2', 'both', undefined], ['2', 'inner', undefined]])
    expect([...ba.querySelectorAll('span.cloze-inactive')].map(s => s.textContent)).toEqual(['one', 'outer inner'])
    expect(ba.textContent).toBe('one two both outer inner\nextra')
        expect(clozeNumbers(fields)).toEqual([1, 2])
    const coT = { name: 'Card 1', qfmt: '{{cloze-only:Text}}', afmt: '{{cloze-only:Text}}' }
    const f2 = { Text: 'x {{c1::one}} y {{c2::two::hint}} {{c1,2::both}} {{c1::outer {{c2::inner}}}}' }
    expect(renderCard({ template: coT, noteType: { name: 'Std' }, fields: f2, cardOrd: 0 }).html).toBe('..., ..., ...')
    expect(renderCard({ template: coT, noteType: { name: 'Std' }, fields: f2, cardOrd: 0, showAnswer: true }).html).toBe('one, both, outer inner')
  })

  it('renders special fields and uses them in conditionals', () => {
    const t = { name: 'Card 1', qfmt: '{{Deck}}|{{Subdeck}}|{{Card}}|{{Type}}|{{Tags}}|{{CardFlag}}|{{#Deck}}D{{/Deck}}{{^Tags}}no-tags{{/Tags}}{{#CardFlag}}flagged{{/CardFlag}}', afmt: '{{Front}}' }
    expect(renderCard({ template: t, noteType: std, fields: { Front: 'x' }, tags: ['a', 'b'], deck: 'Parent::Child', cardFlag: 'flag3' }).html)
      .toBe('Parent::Child|Child|Card 1|MyType|a b|flag3|Dflagged')
    expect(renderCard({ template: t, noteType: std, fields: { Front: 'x' }, tags: [], deck: 'Parent::Child', cardFlag: 'flag0' }).html)
      .toBe('Parent::Child|Child|Card 1|MyType||flag0|Dno-tagsflagged')
  })

  it('takes CardFlag from the card flags (flagN, flag0 when none)', async () => {
    const fc = normalizeFc({})
    fc.notes.push({ id: 1, noteTypeId: 1000000001, deckId: 1, fields: ['x', 'y'], tags: [] })
    const card = { id: 1, noteId: 1, templateIndex: 0, deckId: 1 }
    fc.cards.push(card)
    const nt = fc.noteTypes.find(t => t.name === 'Basic')
    nt.templates[0].qfmt = '{{CardFlag}}'
    expect(renderForCard(fc, card).html).toBe('flag0')
    card.ankiExtra = { ...(card.ankiExtra || {}), flags: 5 }
    expect(renderForCard(fc, card).html).toBe('flag5')
  })

  it('renders {{hint:Field}} like Anki: link plus hidden div; empty text stays empty', () => {
    const t = { name: 'Card 1', qfmt: '{{hint:Front}}', afmt: '{{Front}}' }
    const html = renderCard({ template: t, noteType: std, fields: { Front: 'foo' } }).html
    expect(html).toMatch(/^<a class="hint" href="#" data-hint="hint[0-9a-f]{16}" draggable="false">Front<\/a><div id="hint[0-9a-f]{16}" class="hint" style="display: none">foo<\/div>$/)
    expect(renderCard({ template: t, noteType: std, fields: { Front: '' } }).html).toBe('')
  })

  it('supports furigana, kana and kanji filters and skips template comments', () => {
    const t = { name: 'Card 1', qfmt: '{{furigana:Front}}|{{kana:Front}}|{{kanji:Front}}', afmt: '{{Front}}' }
    expect(renderCard({ template: t, noteType: std, fields: { Front: '漢字[かんじ]' } }).html)
      .toBe('<ruby><rb>漢字</rb><rt>かんじ</rt></ruby>|かんじ|漢字')
    const c = { name: 'Card 1', qfmt: '<!-- {{Front}} -->{{Front}}', afmt: '{{Front}}' }
    expect(renderCard({ template: c, noteType: std, fields: { Front: 'hi' } }).html).toBe('<!-- {{Front}} -->hi')
  })
})

describe('Anki 26.11 model data', () => {
  it('computes the same req table as Anki', async () => {
    const nt = { fields: [{ name: 'a' }, { name: 'b' }, { name: 'c' }] }
    const req = q => computeReq(nt, [{ qfmt: q }])[0]
    expect(req('{{a}}{{b}}')).toEqual([0, 'any', [0, 1]])
    expect(req('{{#a}}{{b}}{{/a}}')).toEqual([0, 'all', [0, 1]])
    expect(req('{{^a}}{{b}}{{/a}}')).toEqual([0, 'any', [1]])
    expect(req('{{^a}}{{#b}}{{c}}{{/b}}{{/a}}')).toEqual([0, 'all', [1, 2]])
    expect(req('{{#a}}Hello{{/a}}')).toEqual([0, 'none', []])
    expect(req('{{tts en_US:a}}')).toEqual([0, 'any', [0]])
    expect(computeReq({ fields: [{ name: 'Text' }, { name: 'Back Extra' }], type: 'cloze', templates: [{ qfmt: '{{cloze:Text}}' }] }))
      .toEqual([[0, 'any', [0]]])
  })

  it('ships the stock note types and Anki default deck config', () => {
    const names = normalizeFc({}).noteTypes.map(t => t.name)
    expect(names).toEqual(['Basic', 'Basic (and reversed card)', 'Basic (optional reversed card)', 'Basic (type in the answer)', 'Cloze'])
    const cfg = normalizeFc({}).cfg
    expect(cfg.revPerDay).toBe(200)
    const d = DEFAULT_DCONF()[1]
    expect(d.new).toMatchObject({ bury: false, delays: [1, 10], ints: [1, 4, 0], perDay: 20 })
    expect(d.rev).toMatchObject({ bury: false, perDay: 200, hardFactor: 1.2 })
    expect(d.lapse).toMatchObject({ delays: [10], leechAction: 1, leechFails: 8 })
  })
})

describe('text import/export (Anki format)', () => {
  it('exports Anki metadata lines and imports Anki text back', async () => {
    const { fc } = await loadSample()
    const out = exportText(fc)
    const lines = out.text.split('\n')
    expect(lines.slice(0, 5)).toEqual(['#separator:tab', '#html:true', '#notetype column:1', '#deck column:2', '#tags column:6'])
    expect(lines[5].startsWith('Sample Type\tSample Verbs\tgo\twent\tgone')).toBe(true)
    expect(lines).toHaveLength(5 + 3)
    const res = importText(normalizeFc({}), lines.slice(0, 8).join('\n'), { now: NOW })
    expect(res.report).toMatchObject({ rows: 3, added: 3, skipped: 0, noteTypesCreated: 1, decksCreated: 1 })
    const n = res.fc.notes[0]
    expect(n.fields).toEqual(['go', 'went', 'gone'])
    expect(res.fc.decks.find(d => d.id === n.deckId).name).toBe('Sample Verbs')
    expect(res.fc.noteTypes.find(t => t.id === n.noteTypeId).name).toBe('Sample Type')
  })

  it('maps mixed note types by #columns and keeps tags and deck', () => {
    const txt = [
      '#separator:tab', '#html:true', '#notetype column:1', '#deck column:2', '#columns:Front\tBack', '#tags column:5',
      'Basic\tDefault\thello\tworld\ttag1 tag2',
      'Basic (and reversed card)\tLang::Vocab\tq\ta\ttag3',
    ].join('\n')
    const res = importText(normalizeFc({}), txt, { now: NOW })
    expect(res.report.added).toBe(2)
    expect(res.fc.notes[0].fields).toEqual(['hello', 'world'])
    expect(res.fc.notes[0].tags).toEqual(['tag1', 'tag2'])
    expect(res.fc.notes[1].fields).toEqual(['q', 'a'])
    expect(res.fc.notes[1].tags).toEqual(['tag3'])
    expect(res.fc.notes[1].deckId).toBe(res.fc.decks.find(d => d.name === 'Lang::Vocab').id)
    expect(res.fc.decks.map(d => d.name)).toEqual(expect.arrayContaining(['Default', 'Lang', 'Lang::Vocab']))
  })

  it('still imports the old header-row format and exports mixed types with #columns', () => {
    const res = importText(normalizeFc({}), 'Front\tBack\tTags\tDeck\nq1\ta1\tt1\tOld::Deck\n', { now: NOW })
    expect(res.report.added).toBe(1)
    expect(res.fc.notes[0].fields).toEqual(['q1', 'a1'])
    expect(res.fc.notes[0].tags).toEqual(['t1'])
    expect(res.fc.decks.some(d => d.name === 'Old::Deck')).toBe(true)
    const mixed = importText(res.fc, '#separator:tab\n#html:true\n#notetype column:1\n#deck column:2\nBasic (and reversed card)\tDefault\tq\ta\n', { now: NOW })
    const out = exportText(mixed.fc)
    expect(out.text).toContain('#columns:Front\tBack')
  })
})

describe('card generation (Anki renders_with_fields)', () => {
  it('skips templates whose fields are empty and keeps card 0 for a note with no cards', () => {
    const fc = normalizeFc({})
    fc.noteTypes.push({
      id: 42, name: 'Cond', type: 'standard',
      fields: [{ name: 'A', ord: 0 }, { name: 'B', ord: 1 }],
      templates: [
        { name: 'Card 1', ord: 0, qfmt: '{{A}}', afmt: '{{B}}' },
        { name: 'Card 2', ord: 1, qfmt: '{{#A}}Text {{B}}{{/A}}', afmt: '{{A}}' },
      ],
    })
    const note = { id: 1, noteTypeId: 42, deckId: 1, fields: ['x', ''], tags: [] }
    expect(cardsForNote(fc, note)).toEqual([0])
    note.fields = ['x', 'y']
    expect(cardsForNote(fc, note)).toEqual([0, 1])
    note.fields = ['', 'y']
    expect(cardsForNote(fc, note)).toEqual([0])
  })

  it('gives a cloze note without cloze markup card 0 and shows the blank-front message', () => {
    const fc = normalizeFc({})
    fc.noteTypes.push({
      id: 43, name: 'Cz', type: 'cloze', fields: [{ name: 'Text', ord: 0 }],
      templates: [{ name: 'Cloze', ord: 0, qfmt: '{{cloze:Text}}', afmt: '{{cloze:Text}}' }],
    })
    const cz = { id: 2, noteTypeId: 43, deckId: 1, fields: ['just text'], tags: [] }
    expect(cardsForNote(fc, cz)).toEqual([0])
    cz.fields = ['{{c1::a}} {{c2::b}}']
    expect(cardsForNote(fc, cz)).toEqual([0, 1])
    fc.noteTypes.push({
      id: 44, name: 'Blank', type: 'standard',
      fields: [{ name: 'Front', ord: 0 }, { name: 'Back', ord: 1 }],
      templates: [{ name: 'Card 1', ord: 0, qfmt: '{{Front}}', afmt: '{{Back}}' }],
    })
    const blank = { id: 3, noteTypeId: 44, deckId: 1, fields: ['', 'b'], tags: [] }
    fc.notes.push(blank)
    expect(cardsForNote(fc, blank)).toEqual([0])
    const card = { id: 9, noteId: 3, templateIndex: 0, deckId: 1 }
    expect(renderForCard(fc, card).html).toBe('<div>The front of this card is blank.</div>')
  })
})
