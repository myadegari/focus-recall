"use client";

import * as React from "react";
import { ChevronLeftIcon } from "@/components/icons/chevron-left";
import { ChevronRightIcon } from "@/components/icons/chevron-right";
import { cn, fa } from "@/lib/utils";
import { JALALI_MONTHS, JALALI_WEEKDAYS_SHORT, jalaliMonthLength, jalaliWeekday, toGregorian, toJalali } from "@/lib/jalali";

export interface CalendarProps {
  value?: Date | null;
  defaultValue?: Date | null;
  onChange?: (date: Date) => void;
  /** Disable dates before/after these. */
  min?: Date;
  max?: Date;
  /** Grey out the weekend (Friday in fa, Saturday/Sunday in en). Default true. */
  markWeekend?: boolean;
  /** Holiday name for a day, or null. Named days turn red and show the name on hover. */
  occasion?: (date: Date) => string | null;
  compact?: boolean;
  /** "fa" renders the Jalali month, "en" the Gregorian one. Dates are always plain JS Dates. */
  locale?: "fa" | "en";
  className?: string;
}

const EN_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const EN_WEEKDAYS_SHORT = ["S", "M", "T", "W", "T", "F", "S"];

const sameDay = (a: Date | null | undefined, b: Date) =>
  !!a && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/**
 * A month grid in the app's language: شمسی with Persian digits for `fa`,
 * Gregorian with Latin digits for `en`. Values are plain JS Dates so the rest
 * of the app stays calendar-agnostic.
 */
export function Calendar({ value, defaultValue = null, onChange, min, max, markWeekend = true, occasion, compact, locale = "fa", className }: CalendarProps) {
  const en = locale === "en";
  const [internal, setInternal] = React.useState<Date | null>(defaultValue);
  const selected = value === undefined ? internal : value;
  const today = React.useMemo(() => new Date(), []);
  const initial = selected ?? today;
  const start = en
    ? { y: initial.getFullYear(), m: initial.getMonth() + 1 }
    : { y: toJalali(initial).jy, m: toJalali(initial).jm };
  const [view, setView] = React.useState(start);

  const first = en ? new Date(view.y, view.m - 1, 1) : toGregorian(view.y, view.m, 1);
  const offset = en ? first.getDay() : jalaliWeekday(first);
  const days = en ? new Date(view.y, view.m, 0).getDate() : jalaliMonthLength(view.y, view.m);
  const cells = Array.from({ length: offset + days }, (_, i) => (i < offset ? null : i - offset + 1));
  const monthName = en ? EN_MONTHS[view.m - 1] : JALALI_MONTHS[view.m - 1];
  const weekdays = en ? EN_WEEKDAYS_SHORT : JALALI_WEEKDAYS_SHORT;
  const num = (n: number) => (en ? String(n) : fa(n));
  const dateOf = (d: number) => (en ? new Date(view.y, view.m - 1, d) : toGregorian(view.y, view.m, d));

  function move(delta: number) {
    setView((v) => {
      let m = v.m + delta;
      let y = v.y;
      if (m < 1) { m = 12; y -= 1; }
      if (m > 12) { m = 1; y += 1; }
      return { y, m };
    });
  }

  function pick(d: number) {
    const date = dateOf(d);
    if (value === undefined) setInternal(date);
    onChange?.(date);
  }

  const nav = "flex size-8 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60";

  return (
    <div className={cn("rounded-[14px] border border-border bg-card p-3 shadow-overlay", compact ? "w-[min(220px,calc(100vw-2rem))]" : "w-[min(260px,calc(100vw-2rem))]", className)}>
      <div className="flex items-center justify-between gap-2 ps-1.5">
        <span className={cn("font-semibold tracking-[-.01em]", compact ? "text-[0.8125rem]" : "text-[0.9375rem]")}>
          {monthName} {num(view.y)}
        </span>
        <div className="flex gap-0.5">
          <button type="button" aria-label={en ? "Previous month" : "ماه قبل"} onClick={() => move(-1)} className={nav}>{en ? <ChevronLeftIcon className="size-4" /> : <ChevronRightIcon className="size-4" />}</button>
          <button type="button" aria-label={en ? "Next month" : "ماه بعد"} onClick={() => move(1)} className={nav}>{en ? <ChevronRightIcon className="size-4" /> : <ChevronLeftIcon className="size-4" />}</button>
        </div>
      </div>
      <div className={cn("mt-2 grid grid-cols-7 overflow-hidden text-center", compact ? "gap-px" : "gap-0.5")} role="grid">
        {weekdays.map((d, i) => (
          <span key={`${d}${i}`} className={cn("py-1.5 text-[0.75rem] font-medium text-muted-foreground/80", compact && "text-[0.75rem]")} aria-hidden>{d}</span>
        ))}
        {cells.map((d, i) => {
          if (d === null) return <span key={`e${i}`} className={compact ? "h-7" : "h-9"} />;
          const date = dateOf(d);
          const isSel = sameDay(selected, date);
          const isToday = sameDay(today, date);
          const weekend = en ? i % 7 === 0 || i % 7 === 6 : i % 7 === 6;
          const disabled = (min && date < min) || (max && date > max);
          const holiday = en ? null : occasion?.(date) ?? null;
          return (
            <button
              key={d}
              type="button"
              role="gridcell"
              aria-selected={isSel}
              aria-label={`${num(d)} ${monthName}${holiday ? `، تعطیل: ${holiday}` : ""}`}
              title={holiday ?? undefined}
              disabled={!!disabled}
              onClick={() => pick(d)}
              className={cn(
                "flex w-full min-w-0 cursor-pointer items-center justify-center rounded-lg leading-none whitespace-nowrap tabular-nums transition-colors",
                compact ? "h-7 text-[0.75rem]" : "h-9 text-[0.8125rem]",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-offset-1 focus-visible:ring-offset-card",
                isSel && "bg-primary font-semibold text-primary-foreground",
                !isSel && isToday && "ring-1 ring-inset ring-foreground/40",
                !isSel && markWeekend && weekend && "text-muted-foreground/60",
                !isSel && holiday && "font-semibold text-destructive underline decoration-dotted underline-offset-4",
                !isSel && !disabled && "hover:bg-accent",
                disabled && "cursor-not-allowed opacity-30",
              )}
            >
              {num(d)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
