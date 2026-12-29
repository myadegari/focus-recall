// Small, shared URL policy for hardening. These helpers are pure so the UI and
// the AI client enforce the same rules.

export function safeHttpUrl(value) {
  const text = String(value || '').trim()
  if (!text) return null
  let url
  try { url = new URL(text) } catch { return null }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
  // Credentials in a URL are a phishing/leak vector and are never needed here.
  if (url.username || url.password) return null
  return url
}

export function isLocalHostname(hostname) {
  const host = String(hostname || '').toLowerCase()
  return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]'
}

// AI providers get to see the user's study text and possibly an API key, so a
// custom endpoint must use HTTPS. Plain HTTP is only allowed on localhost
// (Ollama-style local providers).
export function safeAiBaseUrl(value) {
  const url = safeHttpUrl(value)
  if (!url) return null
  if (url.protocol === 'https:') return url
  return isLocalHostname(url.hostname) ? url : null
}
