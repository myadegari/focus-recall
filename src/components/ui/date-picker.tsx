"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { CalendarIcon } from "@/components/icons/calendar";
import { XIcon } from "@/components/icons/x";
import { cn } from "@/lib/utils";
import { eventInside, FloatPortal, useFloat } from "@/lib/float";
import { formatJalali } from "@/lib/jalali";
import { Calendar, type CalendarProps } from "./calendar";

export interface DatePickerProps extends Omit<CalendarProps, "value" | "onChange" | "className"> {
  value?: Date | null;
  onChange?: (date: Date | null) => void;
  placeholder?: string;
  clearable?: boolean;
  /** Include the weekday, e.g. «شنبه، ۳۱ شهریور ۱۴۰۵». */
  weekday?: boolean;
  className?: string;
  id?: string;
}

/** انتخاب تاریخ: a field that opens the Jalali calendar in a popover. */
export function DatePicker({ value, onChange, placeholder, clearable = true, weekday = true, locale = "fa", className, id, ...cal }: DatePickerProps) {
  const [internal, setInternal] = React.useState<Date | null>(null);
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);
  const date = value === undefined ? internal : value;
  const { mounted, style, theme, panel } = useFloat(open, ref)
  const hint = placeholder ?? (locale === "en" ? "Pick a date" : "انتخاب تاریخ")
  const label = date
    ? locale === "en"
      ? date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
      : formatJalali(date, { weekday })
    : hint;

  React.useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => { if (!eventInside(e, ref.current, panel.current)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDoc); document.removeEventListener("keydown", onKey); };
  }, [open, panel]);

  function set(d: Date | null) {
    if (value === undefined) setInternal(d);
    onChange?.(d);
  }

  return (
    <div ref={ref} className={cn("relative min-w-0", className)}>
      <button
        id={id}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${hint}: ${label}`}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "flex h-10 w-full min-w-0 cursor-pointer items-center justify-between gap-2 overflow-hidden rounded-field border-line-field border-input bg-field shadow-field px-3 text-sm transition-colors",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
        )}
      >
        <span className={cn("flex min-w-0 items-center gap-2", !date && "text-muted-foreground/70")}>
          <CalendarIcon className="size-4 shrink-0 text-muted-foreground" />
          <span className={cn("truncate whitespace-nowrap", clearable && date && "pe-5")}>{label}</span>
        </span>
      </button>
      {clearable && date && (
        <button type="button" aria-label={locale === "en" ? "Clear date" : "پاک کردن"} onClick={() => set(null)}
          className="absolute end-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground">
          <XIcon className="size-3.5" />
        </button>
      )}
      <FloatPortal open={open} mounted={mounted} style={style} theme={theme} panelRef={panel} role="dialog" aria-label={hint} className="fixed z-50">
        <motion.div
          initial={{ opacity: 0, y: -6, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: "spring", stiffness: 460, damping: 32 }}
        >
          <Calendar key={locale} {...cal} locale={locale} value={date} onChange={(d) => { set(d); setOpen(false); }} />
        </motion.div>
      </FloatPortal>
    </div>
  );
}
