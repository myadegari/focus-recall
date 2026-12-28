import { Input } from '../../ui'

export default function QuestionRenderer({ question, value, onChange, disabled = false }) {
  const options = Array.isArray(question.options) ? question.options : []
  const selected = Array.isArray(value) ? value[0] ?? '' : String(value ?? '')
  return (
    <div>
      <p className="whitespace-pre-wrap text-[0.9375rem] leading-relaxed">{question.prompt}</p>
      {question.wordLimit ? (
        <p className="mt-1 text-[0.75rem] text-muted-foreground">NO MORE THAN {question.wordLimit} WORD{question.wordLimit > 1 ? 'S' : ''}</p>
      ) : null}
      {options.length > 0 ? (
        <fieldset className="mt-4 space-y-2" disabled={disabled}>
          <legend className="sr-only">{question.prompt}</legend>
          {options.map(option => (
            <label key={option.id}
              className="flex cursor-pointer items-start gap-2.5 rounded-[10px] border border-border/70 px-3 py-2.5 text-[0.875rem] transition-colors hover:bg-accent/40">
              <input type="radio" name={`question-${question.id}`} value={option.id} checked={selected === option.id}
                onChange={() => onChange(option.id)} className="mt-0.5 accent-[var(--primary)]" />
              <span><b className="me-1.5 font-semibold">{option.id}.</b>{option.text || option.label || ''}</span>
            </label>
          ))}
        </fieldset>
      ) : (
        <Input value={selected} disabled={disabled} onChange={event => onChange(event.target.value)}
          aria-label={question.prompt} placeholder="Your answer" className="mt-4 h-10" />
      )}
    </div>
  )
}
