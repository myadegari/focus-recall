// Document import helpers. XHTML/EPUB is handled with fflate and DOMParser;
// PDF.js is loaded lazily only when a PDF is actually opened.
import { unzipSync, strFromU8 } from 'fflate'
import pdfWorkerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'

export const DOCUMENT_EXTENSIONS = ['pdf', 'epub', 'txt', 'md', 'markdown', 'html', 'htm']

const extOf = name => String(name || '').split('.').pop().toLowerCase()
const decode = bytes => new TextDecoder().decode(bytes)
const clean = text => String(text || '').replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim()

function parseXml(text) {
  if (typeof DOMParser === 'undefined') return null
  try {
    const doc = new DOMParser().parseFromString(text, 'application/xml')
    return doc.querySelector('parsererror') ? null : doc
  } catch { return null }
}

function resolvePath(baseFile, href) {
  const cleanHref = String(href || '').split('#')[0].split('?')[0]
  const baseParts = String(baseFile || '').split('/').slice(0, -1)
  const parts = [...baseParts, ...cleanHref.split('/')]
  const out = []
  for (const part of parts) {
    if (!part || part === '.') continue
    if (part === '..') out.pop()
    else out.push(part)
  }
  return out.join('/')
}

function htmlText(html) {
  if (typeof DOMParser === 'undefined') return clean(String(html || '').replace(/<[^>]+>/g, ' '))
  try {
    const doc = new DOMParser().parseFromString(html, 'text/html')
    doc.querySelectorAll('script,style,nav').forEach(node => node.remove())
    return clean(doc.body?.textContent || '')
  } catch { return clean(String(html || '').replace(/<[^>]+>/g, ' ')) }
}

export function parseEpub(bytes) {
  let files
  try { files = unzipSync(bytes) } catch { throw new Error('EPUB is not a readable zip archive') }
  const read = name => (files[name] ? strFromU8(files[name]) : '')
  const container = parseXml(read('META-INF/container.xml'))
  let opfPath = container?.querySelector('rootfile')?.getAttribute('full-path') || ''
  if (!opfPath) opfPath = Object.keys(files).find(name => name.toLowerCase().endsWith('.opf')) || ''
  if (!opfPath) throw new Error('EPUB package file was not found')
  const opf = parseXml(read(opfPath))
  if (!opf) throw new Error('EPUB package file is invalid')
  const manifest = new Map()
  for (const item of opf.querySelectorAll('manifest > item')) {
    manifest.set(item.getAttribute('id'), {
      href: item.getAttribute('href'),
      mediaType: item.getAttribute('media-type') || '',
    })
  }
  const chapters = []
  for (const ref of opf.querySelectorAll('spine > itemref')) {
    const item = manifest.get(ref.getAttribute('idref'))
    if (!item) continue
    const path = resolvePath(opfPath, item.href)
    const raw = read(path)
    if (!raw) continue
    const display = htmlText(raw)
    if (!display) continue
    const doc = (() => {
      if (typeof DOMParser === 'undefined') return null
      try { return new DOMParser().parseFromString(raw, 'text/html') } catch { return null }
    })()
    const title = clean(doc?.querySelector('h1,h2,title')?.textContent || '') || `Chapter ${chapters.length + 1}`
    chapters.push({ title, text: display })
  }
  if (!chapters.length) {
    for (const path of Object.keys(files).filter(name => /\.(xhtml|html?)$/i.test(name)).sort()) {
      const display = htmlText(read(path))
      if (display) chapters.push({ title: `Chapter ${chapters.length + 1}`, text: display })
    }
  }
  if (!chapters.length) throw new Error('EPUB contains no readable chapters')
  return { chapters, text: chapters.map(chapter => `${chapter.title}\n\n${chapter.text}`).join('\n\n') }
}

export async function parsePdf(bytes) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl
  const document = await pdfjs.getDocument({ data: bytes, isEvalSupported: false }).promise
  const chapters = []
  try {
    for (let number = 1; number <= document.numPages; number++) {
      const page = await document.getPage(number)
      const content = await page.getTextContent()
      const text = clean(content.items.map(item => item.str || '').join(' '))
      if (text) chapters.push({ title: `Page ${number}`, text })
    }
  } finally {
    await document.destroy?.()
  }
  return { chapters, text: chapters.map(chapter => `${chapter.title}\n\n${chapter.text}`).join('\n\n'), pages: document.numPages }
}

export async function parseDocument(name, bytes) {
  const ext = extOf(name)
  if (!DOCUMENT_EXTENSIONS.includes(ext)) throw new Error('Unsupported document type')
  if (ext === 'pdf') {
    const parsed = await parsePdf(bytes)
    return { type: 'pdf', ...parsed }
  }
  if (ext === 'epub') {
    const parsed = parseEpub(bytes)
    return { type: 'epub', ...parsed }
  }
  const raw = decode(bytes)
  if (ext === 'html' || ext === 'htm') {
    const text = htmlText(raw)
    return { type: 'text', chapters: [{ title: 'Document', text }], text }
  }
  const text = clean(raw)
  return { type: 'text', chapters: [{ title: 'Document', text }], text }
}

export function bytesFromBase64(text) {
  const binary = typeof atob === 'function' ? atob(text) : Buffer.from(text, 'base64').toString('binary')
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

export async function pickDocument() {
  if (typeof window != 'undefined' && window.api?.openBytes) {
    try {
      const picked = await window.api.openBytes()
      if (!picked?.data) return null
      return { name: picked.name || 'document', bytes: bytesFromBase64(picked.data) }
    } catch { return null }
  }
  if (typeof document == 'undefined') return null
  return new Promise(resolve => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = DOCUMENT_EXTENSIONS.map(ext => `.${ext}`).join(',')
    input.onchange = () => {
      const file = input.files?.[0]
      if (!file) return resolve(null)
      file.arrayBuffer().then(buffer => resolve({ name: file.name, bytes: new Uint8Array(buffer) })).catch(() => resolve(null))
    }
    input.click()
  })
}
