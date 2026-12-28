import { describe, it, expect } from 'vitest'
import { zipSync, strToU8 } from 'fflate'
import { parseEpub, parseDocument } from './reader.js'

function epubBytes() {
  const container = `<?xml version="1.0"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>`
  const opf = `<?xml version="1.0"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0">
  <manifest>
    <item id="c1" href="chapter1.xhtml" media-type="application/xhtml+xml"/>
    <item id="c2" href="chapter2.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine><itemref idref="c1"/><itemref idref="c2"/></spine>
</package>`
  const c1 = '<html><body><h1>First chapter</h1><p>Space and retrieval.</p></body></html>'
  const c2 = '<html><body><h2>Second chapter</h2><p>Review at intervals.</p></body></html>'
  return zipSync({
    mimetype: strToU8('application/epub+zip'),
    'META-INF/container.xml': strToU8(container),
    'OEBPS/content.opf': strToU8(opf),
    'OEBPS/chapter1.xhtml': strToU8(c1),
    'OEBPS/chapter2.xhtml': strToU8(c2),
  })
}

describe('Phase 8 document reader', () => {
  it('extracts EPUB chapters in spine order', () => {
    const parsed = parseEpub(epubBytes())
    expect(parsed.chapters).toHaveLength(2)
    expect(parsed.chapters[0]).toMatchObject({ title: 'First chapter' })
    expect(parsed.chapters[0].text).toContain('Space and retrieval')
    expect(parsed.chapters[1].text).toContain('Review at intervals')
    expect(parsed.text).toContain('Second chapter')
  })

  it('reads plain text and HTML documents through parseDocument', async () => {
    const text = await parseDocument('notes.md', new Uint8Array(Buffer.from('# Notes\n\nA paragraph.')))
    expect(text).toMatchObject({ type: 'text' })
    expect(text.text).toContain('A paragraph.')
    const html = await parseDocument('page.html', new Uint8Array(Buffer.from('<html><body><h1>Title</h1><p>Body text</p><script>bad()</script></body></html>')))
    expect(html.text).toContain('Body text')
    expect(html.text).not.toContain('bad()')
  })

  it('rejects unsupported document types', async () => {
    await expect(parseDocument('archive.zip', new Uint8Array())).rejects.toThrow('Unsupported document type')
    await expect(async () => parseEpub(new Uint8Array([1, 2, 3]))).rejects.toThrow('EPUB')
  })
})
