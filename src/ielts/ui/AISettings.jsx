import { useState } from 'react'
import { useApp } from '../../store'
import { Card, Input, Label, Switch } from '../../ui'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../components/ui/select'
import { aiConfig, getApiKey, setApiKey } from '../ai'

export default function AISettings() {
  const { S, up, tr } = useApp()
  const cfg = aiConfig(S.cfg.ai)
  const [apiKey, setKey] = useState(() => getApiKey())
  const setCfg = patch => up(s => { s.cfg.ai = { ...aiConfig(s.cfg.ai), ...patch } })
  const setKeyAndSave = value => { setKey(value); setApiKey(value) }

  return (
    <section>
      <p className="mb-2 px-1 text-[0.6875rem] font-semibold tracking-[.07em] text-muted-foreground/80">{tr('grpAi')}</p>
      <Card className="divide-y divide-border/60">
        <div className="flex min-h-14 items-center gap-3 px-4 py-3">
          <span className="min-w-0 flex-1">
            <span className="block text-[0.9375rem] font-medium leading-snug">{tr('aiConsent')}</span>
            <span className="mt-0.5 block text-[0.75rem] leading-relaxed text-muted-foreground">{tr('aiConsentHint')}</span>
          </span>
          <Switch checked={!!cfg.consent} onCheckedChange={value => setCfg({ consent: !!value })} aria-label={tr('aiConsent')} />
        </div>
        <div className="grid gap-4 px-4 py-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="ai-provider">{tr('aiProvider')}</Label>
            <Select value={cfg.provider} onValueChange={value => setCfg({ provider: value })}>
              <SelectTrigger id="ai-provider" aria-label={tr('aiProvider')} className="mt-1.5 h-10 w-full"><SelectValue /></SelectTrigger>
              <SelectContent position="popper">
                <SelectItem value="free">{tr('aiProviderFree')}</SelectItem>
                <SelectItem value="custom">{tr('aiProviderCustom')}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="ai-model">{tr('aiModel')}</Label>
            <Input id="ai-model" value={cfg.model} onChange={event => setCfg({ model: event.target.value })}
              className="mt-1.5 h-10" placeholder="openai-fast" />
          </div>
          {cfg.provider === 'free' ? (
            <p className="text-[0.75rem] leading-relaxed text-muted-foreground sm:col-span-2">{tr('aiProviderFreeHint')}</p>
          ) : (
            <>
              <div className="sm:col-span-2">
                <Label htmlFor="ai-base-url">{tr('aiBaseUrl')}</Label>
                <Input id="ai-base-url" value={cfg.baseUrl} onChange={event => setCfg({ baseUrl: event.target.value })}
                  className="mt-1.5 h-10" placeholder="https://api.example.com/v1" />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="ai-api-key">{tr('aiApiKey')}</Label>
                <Input id="ai-api-key" type="password" value={apiKey} onChange={event => setKeyAndSave(event.target.value)}
                  className="mt-1.5 h-10" autoComplete="off" />
                <p className="mt-1.5 text-[0.75rem] leading-relaxed text-muted-foreground">{tr('aiKeyNote')}</p>
              </div>
              <p className="text-[0.75rem] leading-relaxed text-muted-foreground sm:col-span-2">{tr('aiProviderCustomHint')}</p>
            </>
          )}
        </div>
      </Card>
    </section>
  )
}
