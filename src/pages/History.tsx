import { useLanguage } from '../localization/LanguageProvider'
import { CalendarDays, CircleCheck, Download, History as HistoryIcon, Printer, Search, Wallet, Zap } from 'lucide-react'
import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { useSearchParams } from 'react-router'
import { ActivityRow, EmptyState } from '../components/PrototypeUI'
import { ShareStatus } from '../components/TrackerExtras'
import { isBillCategory, type Activity, type Tracker } from '../features/trackers/model'
import { daysBetween, isCalendarDate, shiftDate } from '../lib/date/calendar'
import { formatPeso } from '../lib/format'
import { exportLedger } from '../features/trackers/ledger'

export function History({ activity, today, currentTrackers, target, haptics }: { activity: Activity[]; today: string; currentTrackers: Tracker[]; target?: number; haptics?: boolean }) {
  const { t, formatDate } = useLanguage()
  const [search, setSearch] = useSearchParams()
  const tracker = search.get('tracker') ?? ''
  function setTracker(value: string) {
    const next = new URLSearchParams(search)
    if (value) next.set('tracker', value)
    else next.delete('tracker')
    setSearch(next, { replace: true })
  }
  const [range, setRange] = useState('')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const [month, setMonth] = useState('')
  const [printing, setPrinting] = useState(false)
  useEffect(() => {
    if (!printing) return
    const reset = () => setPrinting(false)
    window.addEventListener('afterprint', reset, { once: true })
    return () => window.removeEventListener('afterprint', reset)
  }, [printing])
  const summaryMonth = month || today.slice(0, 7)
  const monthLabel = (value: string) => formatDate(`${value}-01`, { month: 'long', year: 'numeric' }, 'fil-PH')
  const months = [...new Set([today.slice(0, 7), ...activity.map(item => item.date.slice(0, 7))])]
    .filter(value => isCalendarDate(`${value}-01`)).sort().reverse()
  const trackers = new Map([...activity].reverse().map(item => [item.trackerId, item.name]))
  for (const item of currentTrackers) if (trackers.has(item.id)) trackers.set(item.id, item.name)
  const categories = new Map(currentTrackers.map(item => [item.id, item.category]))
  const start = range ? shiftDate(today, 1 - Number(range)) : ''
  const categoryFor = (item: Activity) => item.category ?? categories.get(item.trackerId)
  const isBill = (item: Activity) => isBillCategory(categoryFor(item))
  const results = activity.filter(item => (!month || item.date.startsWith(month)) && (!tracker || item.trackerId === tracker) && item.date >= start &&
    (!filter || (filter === 'bills' ? isBill(item) : ['Household', 'Maintenance'].some(category => category === categoryFor(item)))) &&
    (!query.trim() || [item.name, item.method, item.method && t(item.method), item.handler, item.notes].some(value => value?.toLowerCase().includes(query.trim().toLowerCase()))))
    .sort((a, b) => b.date.localeCompare(a.date) || b.recordedAt.localeCompare(a.recordedAt))
  const monthly = activity.filter(item => item.date.slice(0, 7) === summaryMonth)
  const settled = monthly.reduce((sum, item) => sum + Math.round((item.amount ?? 0) * 100), 0) / 100
  const onTime = monthly.length ? Math.round(monthly.filter(item => item.date <= item.scheduledDate).length / monthly.length * 100) : undefined
  const progress = target && target > 0 ? Math.min(100, Math.round(settled / target * 100)) : undefined
  const weeks = new Map<string, Activity[]>()
  for (const item of results) {
    const week = shiftDate(item.date, -((new Date(item.date).getUTCDay() + 6) % 7))
    const group = weeks.get(week) ?? []
    group.push(item)
    weeks.set(week, group)
  }

  return (
    <div className="narrow-page ledger-page">
      <div className="ledger-heading"><div><p className="screen-eyebrow">{t("Kasaysayan & log")}</p><h1>{t("Kasaysayan")}</h1></div>
        <label className="month-picker"><CalendarDays size={17} aria-hidden="true" /><span className="sr-only">{t("History month")}</span>
          <select value={month} onChange={event => setMonth(event.target.value)}>
            <option value="">{t("Lahat ng buwan")}</option>{months.map(value => <option key={value} value={value}>{monthLabel(value)}</option>)}
          </select>
        </label>
      </div>
      <section className="panel settings-panel ledger-summary" aria-labelledby="ledger-month">
        <div className="ledger-total"><div><h2 id="ledger-month">{t("Kabuuang Nabayaran")}</h2><strong>{formatPeso(settled)}</strong><p className="fine-print">{monthLabel(summaryMonth)}</p></div>
          <span className="tracker-icon sage"><Wallet size={21} aria-hidden="true" /></span></div>
        <dl><div><dt><span className="tracker-icon sage" aria-hidden="true"><CircleCheck size={18} /></span><span>{t("Natapos na Gawain")}</span></dt><dd>{monthly.length}</dd></div>
          <div><dt><span className="tracker-icon peach" aria-hidden="true"><Zap size={18} /></span><span>{t("On-time Rate")}</span></dt><dd>{onTime === undefined ? '—' : `${onTime}%`}</dd></div></dl>
        {progress !== undefined && <div className="ledger-target"><span>{t("Monthly Target (")}{formatPeso(target!)})</span><strong>{progress}%</strong>
          <progress className="utility-progress" aria-label={t("Monthly payment total against target")} max={100} value={progress} /></div>}
      </section>
      <div className="panel filter-panel">
        <label className="field ledger-search search-field"><span className="sr-only">{t("Search history")}</span><Search size={19} aria-hidden="true" /><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={t("Maghanap sa history…")} /></label>
        <div className="pill-row ledger-search history-categories" role="group" aria-label={t("History categories")}>
          {[['', t("Lahat (All)")], ['bills', t("Bills")], ['refills', t("Refills & Upkeep")]].map(([value, label]) => <button className="pill-button" type="button" key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>)}
        </div>
        <label className="field">{t("Tracker")}
          <select value={tracker} onChange={event => setTracker(event.target.value)}>
            <option value="">{t("All trackers")}</option>
            {[...trackers].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <label className="field">{t("Date range")}
          <select value={range} onChange={event => setRange(event.target.value)}>
            <option value="">{t("Any date")}</option><option value="1">{t("Today")}</option><option value="7">{t("Last 7 days")}</option><option value="30">{t("Last 30 days")}</option>
          </select>
        </label>
      </div>
      {results.length ? <ul key={filter} className="activity-list history-list" aria-label={t("Completed trackers")}>
        {[...weeks].flatMap(([week, group]) => group.map((item, index) => <ActivityRow key={item.id} activity={item} showNotes ledger
          weekLabel={index === 0 ? `${formatDate(week, undefined, 'fil-PH')} – ${formatDate(shiftDate(week, Math.min(6, daysBetween(week, '9999-12-31'))), undefined, 'fil-PH')} · ${t(group.length === 1 ? '{count} entry' : '{count} entries', { count: group.length })}` : undefined}
          action={<ShareStatus activity={item} today={today} bill={isBill(item)} haptics={haptics} />} />))}
      </ul> : <EmptyState icon={HistoryIcon} title={activity.length ? t("No matching activity") : t("Nothing completed yet")}
        description={activity.length ? t("Try a different tracker or date range.") : t("Once you check off a tracker, it’ll appear here.")}
        action={activity.length > 0 && <button className="button secondary" type="button" onClick={() => { setTracker(''); setRange(''); setQuery(''); setFilter(''); setMonth('') }}>{t("Clear filters")}</button>} />}
      {monthly.length > 0 && <section className="panel settings-panel ledger-export" aria-labelledby="ledger-export">
        <div className="settings-heading"><span className="tracker-icon sage"><Download size={20} aria-hidden="true" /></span><div><h2 id="ledger-export">{t("I-export ang Records")}</h2><p>{monthLabel(summaryMonth)} {t("· Monthly records")}</p></div></div>
        <div className="tracker-actions">
          <button className="button secondary" type="button" onClick={() => exportLedger(monthly, summaryMonth)}>{t("Monthly CSV")}</button>
          <button className="button secondary" type="button" onClick={() => {
            flushSync(() => setPrinting(true))
            try { window.print() } catch { setPrinting(false) }
          }}><Printer size={17} aria-hidden="true" />{t("Print / Save PDF")}</button>
        </div>
      </section>}
      {printing && <section className="monthly-print">
        <h1>{t("Kasaysayan ·")}{" "} {monthLabel(summaryMonth)}</h1>
        <ul>{[...monthly].sort((a, b) => b.date.localeCompare(a.date) || b.recordedAt.localeCompare(a.recordedAt))
          .map(item => <ActivityRow key={item.id} activity={item} showNotes ledger />)}</ul>
      </section>}
    </div>
  )
}

