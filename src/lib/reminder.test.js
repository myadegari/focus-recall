import { describe, it, expect } from 'vitest'
import { localDay, reminderConfig, reminderDue, validReminderTime } from './reminder.js'

const at = (hours, minutes) => new Date(2026, 11, 29, hours, minutes)

describe('daily reminder helpers', () => {
  it('only accepts 24-hour times', () => {
    expect(validReminderTime('00:00')).toBe(true)
    expect(validReminderTime('19:05')).toBe(true)
    expect(validReminderTime('23:59')).toBe(true)
    expect(validReminderTime('24:00')).toBe(false)
    expect(validReminderTime('9:00')).toBe(false)
    expect(validReminderTime('')).toBe(false)
    expect(validReminderTime(undefined)).toBe(false)
  })

  it('fills missing defaults', () => {
    expect(reminderConfig({})).toEqual({ enabled: false, time: '19:00', lastNotified: '' })
    expect(reminderConfig({ enabled: true, time: '08:30' })).toMatchObject({ enabled: true, time: '08:30' })
  })

  it('is due at or after the chosen time, once per day', () => {
    const config = { enabled: true, time: '19:00', lastNotified: '' }
    expect(reminderDue(config, at(18, 59))).toBe(false)
    expect(reminderDue(config, at(19, 0))).toBe(true)
    expect(reminderDue(config, at(22, 30))).toBe(true)
    expect(reminderDue({ ...config, lastNotified: localDay(at(19, 0)) }, at(21, 0))).toBe(false)
    expect(reminderDue({ ...config, lastNotified: '2026-12-28' }, at(21, 0))).toBe(true)
    expect(reminderDue({ ...config, enabled: false }, at(21, 0))).toBe(false)
    expect(reminderDue({ ...config, time: '99:00' }, at(21, 0))).toBe(false)
  })

  it('uses the local calendar day', () => {
    expect(localDay(new Date(2026, 0, 2, 23, 59))).toBe('2026-01-02')
  })
})
