import { describe, it, expect, beforeEach } from 'vitest'
import {
  AI_DEFAULTS, FREE_ENDPOINT, aiEndpoint, aiConfig, getApiKey, setApiKey,
  requestAi, writingFeedbackMessages, speakingFeedbackMessages,
} from './ai.js'

beforeEach(() => localStorage.clear())

describe('Phase 11 AI feedback client', () => {
  it('uses the free default endpoint unless a custom provider is configured', () => {
    expect(aiEndpoint(AI_DEFAULTS)).toBe(FREE_ENDPOINT)
    expect(aiEndpoint({ provider: 'custom', baseUrl: 'https://api.example.com/v1' })).toBe('https://api.example.com/v1/chat/completions')
    expect(aiEndpoint({ provider: 'custom', baseUrl: 'https://api.example.com/v1/chat/completions' })).toBe('https://api.example.com/v1/chat/completions')
    expect(() => aiEndpoint({ provider: 'custom', baseUrl: '' })).toThrow('base URL')
    expect(aiConfig({ consent: true })).toMatchObject({ ...AI_DEFAULTS, consent: true })
  })

  it('keeps the API key outside the app payload', () => {
    setApiKey('secret-key')
    expect(getApiKey()).toBe('secret-key')
    setApiKey('')
    expect(getApiKey()).toBe('')
  })

  it('refuses insecure custom endpoints so a key is not sent in clear text', () => {
    expect(() => aiEndpoint({ provider: 'custom', baseUrl: 'http://example.com/v1' }))
      .toThrow('must use HTTPS')
    expect(aiEndpoint({ provider: 'custom', baseUrl: 'http://localhost:11434/v1' }))
      .toBe('http://localhost:11434/v1/chat/completions')
  })

  it('requires consent and sends an OpenAI-compatible request', async () => {
    const cfg = { provider: 'free', consent: false }
    await expect(requestAi([{ role: 'user', content: 'Hi' }], { cfg, fetchImpl: async () => ({ ok: true }) }))
      .rejects.toThrow('consent')
    let call = null
    const fetchImpl = async (url, options) => {
      call = { url, options }
      return { ok: true, json: async () => ({ choices: [{ message: { content: 'Feedback text' } }] }) }
    }
    const content = await requestAi([{ role: 'user', content: 'Hi' }], {
      cfg: { ...cfg, consent: true }, fetchImpl,
    })
    expect(content).toBe('Feedback text')
    expect(call.url).toBe(FREE_ENDPOINT)
    expect(call.options.method).toBe('POST')
    expect(JSON.parse(call.options.body).model).toBe('openai-fast')
    expect(call.options.headers.Authorization).toBeUndefined()
  })

  it('uses a custom key and surfaces provider errors', async () => {
    const fetchImpl = async (url, options) => {
      expect(url).toBe('https://api.example.com/v1/chat/completions')
      expect(options.headers.Authorization).toBe('Bearer my-key')
      return { ok: false, status: 401, text: async () => 'bad key' }
    }
    await expect(requestAi([{ role: 'user', content: 'Hi' }], {
      cfg: { provider: 'custom', baseUrl: 'https://api.example.com/v1', consent: true, model: 'my-model' },
      apiKey: 'my-key', fetchImpl,
    })).rejects.toThrow('401')
  })

  it('builds writing and speaking coaching prompts without claiming an official band', () => {
    const writing = writingFeedbackMessages({ prompt: 'Task', text: 'Essay', selfScores: { task: 6 } })
    expect(writing[0].content).toContain('do not claim an official IELTS band')
    expect(writing[1].content).toContain('Essay')
    const speaking = speakingFeedbackMessages({ prompt: 'Part 2', transcript: 'I like music', lang: 'fa' })
    expect(speaking[0].content).toContain('Persian')
    expect(speaking[1].content).toContain('I like music')
  })
})
