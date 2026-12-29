import { useEffect, useMemo, useState } from 'react'
import { useApp } from '../../store'
import { PageHeader, Card, Button, Badge, Input, Textarea, Label } from '../../ui'
import Modal from '../../components/Modal'
import { ieltsRepository } from '../repository'
import { normalizeEntity, newId } from '../model'
import { addReviewCard } from '../cards'
import { pickDocument, parseDocument } from '../reader'
import { readingTest } from '../fixtures/phase0.js'
import DataPanel from './DataPanel'
import { safeHttpUrl } from '../../lib/security'

const titleOfFile = name => String(name || 'document').replace(/\.[^.]+$/, '')
const mimeOf = type => type === 'pdf' ? 'application/pdf' : type === 'epub' ? 'application/epub+zip' : 'text/plain'

export default function Library({ goto }) {
  const { tr, nf, fd, notify, ask, upFc } = useApp()
  const [resources, setResources] = useState([])
  const [annotations, setAnnotations] = useState([])
  const [selectedId, setSelectedId] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [selection, setSelection] = useState('')
  const [highlightNote, setHighlightNote] = useState('')
  const [cardDraft, setCardDraft] = useState(null)
  const [textOpen, setTextOpen] = useState(false)
  const [linkOpen, setLinkOpen] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [newContent, setNewContent] = useState('')
  const [newUrl, setNewUrl] = useState('')

  const load = async () => {
    setLoading(true)
    try {
      const [resourceResult, annotationResult] = await Promise.all([
        ieltsRepository.list('resources'), ieltsRepository.list('annotations'),
      ])
      setResources((resourceResult?.items || []).map(row => row.data).filter(Boolean))
      setAnnotations((annotationResult?.items || []).map(row => row.data).filter(Boolean))
    } catch (e) { setError(e?.message || 'Could not load the library') }
    finally { setLoading(false) }
  }
  useEffect(() => { load() }, [])

  const selected = useMemo(() => resources.find(resource => resource.id === selectedId) || null, [resources, selectedId])
  const selectedAnnotations = useMemo(() => annotations.filter(annotation => annotation.resourceId === selectedId), [annotations, selectedId])
  const chapters = selected?.chapters?.length ? selected.chapters : selected?.content ? [{ title: selected.title, text: selected.content }] : []

  const importDocument = async () => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const picked = await pickDocument()
      if (!picked) return
      const parsed = await parseDocument(picked.name, picked.bytes)
      let assetId = ''
      if (parsed.type === 'pdf' || parsed.type === 'epub') {
        const asset = await ieltsRepository.assetImport({
          id: newId('doc'), name: picked.name, mime: mimeOf(parsed.type), bytes: picked.bytes,
        })
        if (asset?.ok) assetId = asset.asset.id
      }
      const resource = normalizeEntity('resources', {
        id: newId('res'), type: parsed.type, title: titleOfFile(picked.name), source: picked.name,
        content: parsed.text || '', chapters: parsed.chapters || [], assetId, mime: mimeOf(parsed.type),
        tags: ['imported'],
      })
      const result = await ieltsRepository.put('resources', resource.id, resource)
      if (!result?.ok) { setError(result?.error || tr('documentError')); return }
      await load()
      setSelectedId(resource.id)
    } catch (e) {
      setError(e?.message || tr('documentError'))
    } finally { setBusy(false) }
  }

  const addText = async () => {
    if (busy || !newTitle.trim() || !newContent.trim()) return
    setBusy(true)
    setError('')
    try {
      const text = newContent.trim()
      const resource = normalizeEntity('resources', {
        id: newId('res'), type: 'text', title: newTitle.trim(), content: text,
        chapters: [{ title: newTitle.trim(), text }], tags: ['text'],
      })
      const result = await ieltsRepository.put('resources', resource.id, resource)
      if (!result?.ok) { setError(result?.error || tr('documentError')); return }
      setTextOpen(false); setNewTitle(''); setNewContent('')
      await load(); setSelectedId(resource.id)
    } finally { setBusy(false) }
  }

  const addLink = async () => {
    if (busy || !newUrl.trim()) return
    const safe = safeHttpUrl(newUrl)
    if (!safe) { setError(tr('invalidUrl')); return }
    setBusy(true)
    setError('')
    try {
      const resource = normalizeEntity('resources', {
        id: newId('res'), type: 'link', title: newTitle.trim() || safe.toString(), url: safe.toString(),
      })
      const result = await ieltsRepository.put('resources', resource.id, resource)
      if (!result?.ok) { setError(result?.error || tr('documentError')); return }
      setLinkOpen(false); setNewTitle(''); setNewUrl('')
      await load(); setSelectedId(resource.id)
    } finally { setBusy(false) }
  }

  const loadSample = async () => {
    if (busy) return
    setBusy(true)
    try {
      const text = readingTest.sections[0].passage
      const resource = normalizeEntity('resources', {
        id: 'sample-reading-passage', type: 'text', title: readingTest.title,
        source: 'Synthetic Phase 0 fixture', license: 'CC0-1.0', content: text,
        chapters: [{ title: readingTest.title, text }], tags: ['sample', 'reading'],
      })
      const result = await ieltsRepository.put('resources', resource.id, resource)
      if (!result?.ok) { setError(result?.error || tr('documentError')); return }
      await load(); setSelectedId(resource.id)
    } finally { setBusy(false) }
  }

  const captureSelection = () => {
    const value = (typeof window != 'undefined' ? window.getSelection?.()?.toString?.() : '') || ''
    if (value.trim()) setSelection(value.trim())
  }

  const saveHighlight = async () => {
    if (!selected || !selection.trim()) return
    const annotation = normalizeEntity('annotations', {
      id: newId('ann'), resourceId: selected.id, text: selection.trim(), note: highlightNote.trim(),
    })
    const result = await ieltsRepository.put('annotations', annotation.id, annotation)
    if (!result?.ok) { setError(result?.error || tr('documentError')); return }
    setAnnotations(previous => [...previous, annotation])
    setSelection(''); setHighlightNote('')
    notify(tr('highlightSaved'), '')
  }

  const removeHighlight = async annotation => {
    const result = await ieltsRepository.remove('annotations', annotation.id)
    if (result?.ok) setAnnotations(previous => previous.filter(item => item.id !== annotation.id))
  }

  const openCard = annotation => setCardDraft({ annotationId: annotation.id, front: annotation.text, back: annotation.note || '' })

  const saveCard = async () => {
    if (!cardDraft || !selected || !cardDraft.front.trim() || !cardDraft.back.trim()) return
    let note = null
    const sourceLine = `Source: ${selected.title}`
    const back = cardDraft.back.includes(sourceLine) ? cardDraft.back.trim() : `${cardDraft.back.trim()}\n\n${sourceLine}`
    upFc(fc => { note = addReviewCard(fc, { front: cardDraft.front.trim(), back, tags: ['highlight', selected.type] }) }, true)
    if (!note) { setError(tr('documentError')); return }
    const annotation = annotations.find(item => item.id === cardDraft.annotationId)
    if (annotation) {
      const next = { ...annotation, cardId: String(note.id) }
      await ieltsRepository.put('annotations', next.id, next)
      setAnnotations(previous => previous.map(item => item.id === next.id ? next : item))
    }
    setCardDraft(null)
    notify(tr('cardSaved'), '')
  }

  const openLink = url => {
    const safe = safeHttpUrl(url)
    if (!safe) return
    if (window.api?.openExternal) window.api.openExternal(safe.toString())
    else if (typeof window != 'undefined') window.open(safe.toString(), '_blank', 'noopener,noreferrer')
  }

  const removeResource = async resource => {
    const okay = await ask({ title: tr('deleteResource'), body: tr('deleteResourceBody'), ok: tr('deleteResource') })
    if (!okay) return
    const related = annotations.filter(annotation => annotation.resourceId === resource.id)
    for (const annotation of related) await ieltsRepository.remove('annotations', annotation.id)
    const result = await ieltsRepository.remove('resources', resource.id)
    if (result?.ok) {
      setAnnotations(previous => previous.filter(annotation => annotation.resourceId !== resource.id))
      setResources(previous => previous.filter(item => item.id !== resource.id))
      setSelectedId('')
    }
  }

  return (
    <div>
      <PageHeader title={tr('library')} sub={tr('librarySub')} action={
        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={busy} onClick={importDocument}>{tr('importDocument')}</Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => { setNewTitle(''); setNewContent(''); setTextOpen(true) }}>{tr('addText')}</Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => { setNewTitle(''); setNewUrl(''); setLinkOpen(true) }}>{tr('addLink')}</Button>
        </div>
      } />
      {error && <Card className="mb-4 p-4"><p role="alert" className="text-[0.8125rem] text-destructive">{error}</p></Card>}

      {selected ? (
        <div>
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <Button variant="ghost" size="sm" onClick={() => { setSelectedId(''); setSelection(''); setCardDraft(null) }}>{tr('backToLibrary')}</Button>
              <h2 className="mt-1 text-[1.125rem] font-semibold tracking-[-.02em]">{selected.title}</h2>
              <p className="mt-1 text-[0.75rem] text-muted-foreground">{selected.author || selected.source} {selected.createdAt ? `· ${fd(selected.createdAt.slice(0, 10))}` : ''}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {selected.type === 'link' && selected.url && <Button size="sm" variant="outline" onClick={() => openLink(selected.url)}>{tr('openLink')}</Button>}
              <Button size="sm" variant="ghost" className="text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => removeResource(selected)}>{tr('deleteResource')}</Button>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div>
              <Card className="p-5">
                {selected.type === 'link' ? (
                  <div>
                    <p className="text-[0.875rem] leading-relaxed">{selected.url}</p>
                    <p className="mt-2 text-[0.75rem] text-muted-foreground">{tr('reader')}</p>
                  </div>
                ) : (
                  <div onMouseUp={captureSelection}>
                    {chapters.map((chapter, index) => (
                      <section key={`${chapter.title}-${index}`} className="mb-5 last:mb-0">
                        {chapters.length > 1 && <h3 className="mb-2 text-[0.9375rem] font-semibold">{chapter.title}</h3>}
                        <p className="whitespace-pre-wrap text-[0.9rem] leading-7">{chapter.text}</p>
                      </section>
                    ))}
                    <p className="mt-3 text-[0.75rem] text-muted-foreground">{tr('highlightSelectionHint')}</p>
                  </div>
                )}
              </Card>

              {selection && (
                <Card className="mt-4 p-5">
                  <p className="eyebrow">{tr('highlight')}</p>
                  <blockquote className="mt-2 border-s-2 border-primary ps-3 text-[0.875rem] leading-relaxed">{selection}</blockquote>
                  <label className="mt-3 block text-[0.75rem] text-muted-foreground" htmlFor="highlight-note">{tr('notes')}</label>
                  <Input id="highlight-note" value={highlightNote} onChange={event => setHighlightNote(event.target.value)} className="mt-1.5 h-9" />
                  <Button size="sm" className="mt-3" onClick={saveHighlight}>{tr('saveHighlight')}</Button>
                </Card>
              )}
            </div>

            <div className="space-y-4">
              <Card className="p-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="eyebrow">{tr('annotations')}</p>
                  <Badge>{nf(selectedAnnotations.length)}</Badge>
                </div>
                {selectedAnnotations.length === 0 ? <p className="mt-3 text-[0.8125rem] text-muted-foreground">{tr('noAnnotations')}</p> : (
                  <div className="mt-3 space-y-3">
                    {selectedAnnotations.map(annotation => (
                      <div key={annotation.id} className="border-b border-border/60 pb-3 last:border-0 last:pb-0">
                        <p className="text-[0.8125rem] leading-relaxed">{annotation.text}</p>
                        {annotation.note && <p className="mt-1 text-[0.75rem] text-muted-foreground">{annotation.note}</p>}
                        <div className="mt-2 flex flex-wrap gap-2">
                          <Button size="xs" variant="outline" onClick={() => openCard(annotation)}>{tr('makeCard')}</Button>
                          <Button size="xs" variant="ghost" onClick={() => removeHighlight(annotation)}>{tr('deleteHighlight')}</Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              {cardDraft && (
                <Card className="p-5">
                  <p className="eyebrow">{tr('makeCard')}</p>
                  <label className="mt-3 block text-[0.75rem] text-muted-foreground" htmlFor="library-card-front">{tr('cardFront')}</label>
                  <Textarea id="library-card-front" value={cardDraft.front} onChange={event => setCardDraft({ ...cardDraft, front: event.target.value })} className="mt-1.5 min-h-20 text-[0.8125rem]" />
                  {cardDraft.front.length > 200 && <p className="mt-1 text-[0.75rem] text-warning">{tr('cardLongWarning')}</p>}
                  <label className="mt-3 block text-[0.75rem] text-muted-foreground" htmlFor="library-card-back">{tr('cardBack')}</label>
                  <Textarea id="library-card-back" value={cardDraft.back} onChange={event => setCardDraft({ ...cardDraft, back: event.target.value })} className="mt-1.5 min-h-20 text-[0.8125rem]" />
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button size="sm" onClick={saveCard} disabled={!cardDraft.front.trim() || !cardDraft.back.trim()}>{tr('save')}</Button>
                    <Button size="sm" variant="ghost" onClick={() => setCardDraft(null)}>{tr('cancel')}</Button>
                  </div>
                </Card>
              )}
            </div>
          </div>
        </div>
      ) : loading ? (
        <Card className="p-6"><p className="text-[0.875rem] text-muted-foreground">{tr('loading')}</p></Card>
      ) : resources.length === 0 ? (
        <Card className="p-8">
          <p className="text-[0.875rem] leading-relaxed text-muted-foreground">{tr('noResources')}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={importDocument} disabled={busy}>{tr('importDocument')}</Button>
            <Button variant="outline" onClick={loadSample} disabled={busy}>{tr('loadSampleDocument')}</Button>
          </div>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {resources.map(resource => (
            <Card key={resource.id} className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <Badge>{resource.type}</Badge>
                  <h2 className="mt-2 text-[1rem] font-semibold leading-snug">{resource.title}</h2>
                  <p className="mt-1 text-[0.75rem] text-muted-foreground">{resource.author || resource.source}</p>
                </div>
              </div>
              <Button size="sm" className="mt-4" onClick={() => setSelectedId(resource.id)}>{tr('reader')}</Button>
            </Card>
          ))}
          <div className="md:col-span-2 flex justify-end">
            <Button variant="ghost" size="sm" disabled={busy} onClick={loadSample}>{tr('loadSampleDocument')}</Button>
          </div>
        </div>
      )}

      {!selected && <DataPanel goto={goto} onChanged={load} />}

      <Modal open={textOpen} onOpenChange={setTextOpen} title={tr('addText')} className="sm:max-w-2xl" innerClassName="max-h-[85vh] overflow-y-auto">
        <div className="mt-4 space-y-3">
          <Label htmlFor="library-text-title">{tr('documentTitle')}</Label>
          <Input id="library-text-title" value={newTitle} onChange={event => setNewTitle(event.target.value)} className="h-10" />
          <Label htmlFor="library-text-content">{tr('documentContent')}</Label>
          <Textarea id="library-text-content" value={newContent} onChange={event => setNewContent(event.target.value)} className="min-h-48" />
          <div className="flex justify-end gap-2"><Button variant="ghost" size="sm" onClick={() => setTextOpen(false)}>{tr('cancel')}</Button><Button size="sm" disabled={busy || !newTitle.trim() || !newContent.trim()} onClick={addText}>{tr('save')}</Button></div>
        </div>
      </Modal>

      <Modal open={linkOpen} onOpenChange={setLinkOpen} title={tr('addLink')}>
        <div className="mt-4 space-y-3">
          <Label htmlFor="library-link-title">{tr('linkTitle')}</Label>
          <Input id="library-link-title" value={newTitle} onChange={event => setNewTitle(event.target.value)} className="h-10" />
          <Label htmlFor="library-link-url">{tr('linkUrl')}</Label>
          <Input id="library-link-url" value={newUrl} onChange={event => setNewUrl(event.target.value)} className="h-10" placeholder="https://" />
          <div className="flex justify-end gap-2"><Button variant="ghost" size="sm" onClick={() => setLinkOpen(false)}>{tr('cancel')}</Button><Button size="sm" disabled={busy || !newUrl.trim()} onClick={addLink}>{tr('save')}</Button></div>
        </div>
      </Modal>
    </div>
  )
}
