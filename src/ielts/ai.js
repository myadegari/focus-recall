// Provider-neutral AI feedback client. The default free provider needs no
// account; a user can point at an OpenAI-compatible endpoint with their own key.
// The API key is kept in local storage, outside the exported app payload.
import { safeAiBaseUrl } from '../lib/security'

export const AI_DEFAULTS = { provider: 'free', baseUrl: '', model: 'openai-fast', consent: false }
export const AI_KEY = 'focus-recall:ai-key'
export const FREE_ENDPOINT = 'https://text.pollinations.ai/openai'

export function aiConfig(cfg) {
  return { ...AI_DEFAULTS, ...(cfg && typeof cfg == 'object' ? cfg : {}) }
}

export function getApiKey() {
  try { return typeof localStorage == 'undefined' ? '' : localStorage.getItem(AI_KEY) || '' } catch { return '' }
}

export function setApiKey(value) {
  try {
    if (typeof localStorage == 'undefined') return
    if (value) localStorage.setItem(AI_KEY, String(value))
    else localStorage.removeItem(AI_KEY)
  } catch { /* storage can be unavailable in a locked-down shell */ }
}

export function aiEndpoint(config) {
  const cfg = aiConfig(config)
  if (cfg.provider !== 'custom') return FREE_ENDPOINT
  const raw = String(cfg.baseUrl || '').trim().replace(/\/+$/, '')
  if (!raw) throw new Error('Set an HTTPS AI base URL first')
  if (!safeAiBaseUrl(raw)) throw new Error('the AI base URL must use HTTPS (or localhost)')
  const base = raw
  if (/\/chat\/completions$/.test(base)) return base
  return `${base}/chat/completions`
}

export async function requestAi(messages, { cfg, apiKey = '', fetchImpl = fetch, signal, maxTokens = 700 } = {}) {
  const config = aiConfig(cfg)
  if (!config.consent) throw new Error('AI consent is required')
  if (typeof fetchImpl != 'function') throw new Error('AI requests are not available in this environment')
  const endpoint = aiEndpoint(config)
  const headers = { 'Content-Type': 'application/json' }
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`
  const model = config.model || AI_DEFAULTS.model
  const response = await fetchImpl(endpoint, {
    method: 'POST',
    headers,
    signal,
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.2,
      max_tokens: maxTokens,
      stream: false,
    }),
  })
  if (!response.ok) {
    let detail = ''
    try { detail = await response.text() } catch { /* ignore body read failure */ }
    throw new Error(`AI request failed (${response.status})${detail ? `: ${detail.slice(0, 300)}` : ''}`)
  }
  const data = await response.json()
  const content = data?.choices?.[0]?.message?.content
  if (!content) throw new Error('AI returned an empty response')
  return String(content).trim()
}

export function writingFeedbackMessages({ prompt, text, selfScores, lang = 'en' }) {
  const language = lang === 'fa' ? 'Persian' : 'English'
  return [
    {
      role: 'system',
      content: `You are a concise IELTS Writing coach. Give useful coaching feedback in ${language}; do not claim an official IELTS band. Refer to the four criteria: Task Response, Coherence and Cohesion, Lexical Resource, Grammatical Range and Accuracy. Give 3 strengths, 3 concrete improvements and one next step. Do not rewrite the whole answer.`,
    },
    {
      role: 'user',
      content: `Task prompt:\n${prompt || '(not provided)'}\n\nCandidate answer:\n${text}\n\nSelf-assessment:\n${JSON.stringify(selfScores || {})}`,
    },
  ]
}

export function speakingFeedbackMessages({ prompt, transcript, notes, selfScores, lang = 'en' }) {
  const language = lang === 'fa' ? 'Persian' : 'English'
  return [
    {
      role: 'system',
      content: `You are a concise IELTS Speaking coach. Give useful coaching feedback in ${language}; do not claim an official IELTS band. Refer to the four criteria: Fluency and Coherence, Lexical Resource, Grammatical Range and Accuracy, Pronunciation. Give 3 strengths, 3 concrete improvements and one next step. This feedback is based on the written transcript, not the audio.`,
    },
    {
      role: 'user',
      content: `Speaking prompt:\n${prompt || '(not provided)'}\n\nTranscript:\n${transcript || '(empty)'}\n\nNotes:\n${notes || '(none)'}\n\nSelf-assessment:\n${JSON.stringify(selfScores || {})}`,
    },
  ]
}
