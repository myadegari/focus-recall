import { describe, it, expect } from 'vitest'
import { isLocalHostname, safeAiBaseUrl, safeHttpUrl } from './security.js'

describe('URL policy', () => {
  it('accepts plain http(s) links and drops credentials', () => {
    expect(safeHttpUrl('https://example.com/reading?a=1')?.hostname).toBe('example.com')
    expect(safeHttpUrl('http://example.com')?.protocol).toBe('http:')
    expect(safeHttpUrl('http://user:pass@example.com')).toBeNull()
    expect(safeHttpUrl('javascript:alert(1)')).toBeNull()
    expect(safeHttpUrl('data:text/html,<script>x</script>')).toBeNull()
    expect(safeHttpUrl('file:///C:/secret.txt')).toBeNull()
    expect(safeHttpUrl('/relative/path')).toBeNull()
    expect(safeHttpUrl('')).toBeNull()
  })

  it('recognises loopback hosts', () => {
    expect(isLocalHostname('localhost')).toBe(true)
    expect(isLocalHostname('127.0.0.1')).toBe(true)
    expect(isLocalHostname('[::1]')).toBe(true)
    expect(isLocalHostname('example.com')).toBe(false)
  })

  it('requires HTTPS for remote AI endpoints but allows local HTTP', () => {
    expect(safeAiBaseUrl('https://api.example.com/v1')?.hostname).toBe('api.example.com')
    expect(safeAiBaseUrl('http://localhost:11434/v1')?.port).toBe('11434')
    expect(safeAiBaseUrl('http://127.0.0.1:8080/v1')?.hostname).toBe('127.0.0.1')
    expect(safeAiBaseUrl('http://example.com/v1')).toBeNull()
    expect(safeAiBaseUrl('https://user:pass@example.com/v1')).toBeNull()
    expect(safeAiBaseUrl('')).toBeNull()
  })
})
