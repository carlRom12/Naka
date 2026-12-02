import type { Language } from '../../localization/language'
import { dateLocale, translate } from '../../localization/translate'
import { isCalendarDate, manilaToday, shiftDate, displayDate } from '../../lib/date/calendar'
import { formatPeso } from '../../lib/format'
import { dueDate, type Activity, type Tracker } from './model'
import { countThrough } from './forecast'

export type SnoozeDuration = 'hour' | 'tomorrow' | 'three-days'

export function snoozeUntil(instant: Date, duration: SnoozeDuration) {
  if (duration === 'hour') return new Date(instant.getTime() + 3_600_000).toISOString()
  const date = shiftDate(manilaToday(instant), duration === 'tomorrow' ? 1 : 3)
  return new Date(`${date}T08:00:00+08:00`).toISOString()
}

export function displayReminder(timestamp: string, locale = 'en-PH') {
  return new Intl.DateTimeFormat(locale, { timeZone: 'Asia/Manila', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(timestamp))
}

export function completionShareText(activity: Pick<Activity, 'name' | 'amount' | 'date'>, today: string, bill: boolean, language: Language = 'taglish') {
  const name = activity.name.replace(/\s+/g, ' ').trim()
  const amount = activity.amount === undefined ? '' : ` (${formatPeso(activity.amount)})`
  const when = activity.date === today ? translate(language, 'today') : translate(language, 'on {date}', {
    date: displayDate(activity.date, { month: 'short', day: 'numeric', year: 'numeric' }, dateLocale(language)),
  })
  if (language !== 'taglish') return translate(language, bill
    ? '✅ PAID: {name}{amount} • Logged as paid {when}'
    : '✅ DONE: {name}{amount} • Logged as done {when}', { name, amount, when })
  return `✅ ${bill ? 'NAKA-BAYAD NA' : 'NAKA NA'}: ${name}${amount} • Logged ${bill ? 'as paid' : 'as done'} ${when}`
}

export async function copyText(value: string, browser: Pick<Navigator, 'clipboard'> = navigator) {
  await browser.clipboard.writeText(value)
}

export async function shareText(value: string, browser: Pick<Navigator, 'share' | 'canShare' | 'clipboard'> = navigator, title?: string) {
  const data = title ? { text: value, title } : { text: value }
  try {
    if (typeof browser.share === 'function' && (!browser.canShare || browser.canShare(data))) {
      await browser.share(data)
      return 'shared'
    }
  } catch (error) {
    if ((error as { name?: string })?.name === 'AbortError') return 'cancelled'
  }
  try {
    await copyText(value, browser)
    return 'copied'
  } catch {
    return 'manual'
  }
}

export function paydayForecast(trackers: Tracker[], today: string, payday: string) {
  if (!isCalendarDate(payday) || payday < today) return undefined
  let cents = 0
  let items = 0
  let withoutAmount = 0
  for (const tracker of trackers) {
    if (tracker.archived || dueDate(tracker) > payday) continue
    const occurrences = countThrough(tracker, payday)
    items += occurrences
    if (tracker.amount === undefined) withoutAmount += occurrences
    else cents += Math.round(tracker.amount * 100) * occurrences
  }
  return { amount: cents / 100, items, withoutAmount }
}

