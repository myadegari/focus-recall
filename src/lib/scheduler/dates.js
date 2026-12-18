// Local calendar day helpers, shared by the scheduler and the app.
// The app schedules reviews by day, so a Date is always read in local time.
export const isoDate = d => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10)
export const localDateOf = d => isoDate(d instanceof Date ? d : new Date(d))
export const addDaysISO = (s, n) => { const d = new Date(s + 'T00:00'); d.setDate(d.getDate() + n); return isoDate(d) }
export const diffISO = (a, b) => Math.round((new Date(a + 'T00:00') - new Date(b + 'T00:00')) / 864e5)
export const todayISO = (now) => localDateOf(now || new Date())
export const startOfLocalDay = s => new Date((s || todayISO()) + 'T00:00')
export const toNow = now => (now instanceof Date && !isNaN(now) ? now : now ? new Date(now) : new Date())
