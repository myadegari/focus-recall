import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./select"
import { cn } from "@/lib/utils"

/** Daily reminder time, as a library part: the same "HH:MM" value the scheduled task uses.
    Built on the shadcn Select (Radix), so no native control exists anywhere in the app. */
export function TimePicker({ value, onChange, offLabel, ariaLabel, times, className }) {
  const list = times?.length ? times : ['', '07:00', '09:00', '12:00', '18:00', '21:00']
  return (
    <Select value={value || ''} onValueChange={v => onChange(v)}>
      <SelectTrigger aria-label={ariaLabel} className={cn("h-9 rounded-xl border-border/70 bg-input px-2 text-[0.8125rem]", className)}>
        <SelectValue placeholder={offLabel} />
      </SelectTrigger>
      <SelectContent position="popper" className="min-w-32">
        {list.map(t => <SelectItem key={t || 'off'} value={t}>{t || offLabel}</SelectItem>)}
      </SelectContent>
    </Select>
  )
}
