// Daily study reminder helpers. They are pure so the Settings screen and the
// timer in App share the same rules.
export const REMINDER_DEFAULTS = { enabled: false, time: '19:00', lastNotified: '' }

export function reminderConfig(value) {
  return { ...REMINDER_DEFAULTS, ...(value && typeof value == 'object' ? value : {}) }
}

export function validReminderTime(text) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(text || ''))
}

export function localDay(date = new Date()) {
  const pad = value => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

// Due once a day, at or after the chosen time. If the app was closed at that
// time, the reminder is delivered the next time it opens.
export function reminderDue(config, now = new Date()) {
  const reminder = reminderConfig(config)
  if (!reminder.enabled || !validReminderTime(reminder.time)) return false
  if (reminder.lastNotified === localDay(now)) return false
  const [hours, minutes] = reminder.time.split(':').map(Number)
  return now.getHours() * 60 + now.getMinutes() >= hours * 60 + minutes
}
