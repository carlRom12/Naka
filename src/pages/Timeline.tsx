import { useLanguage } from '../localization/LanguageProvider'
import { CalendarDays, ChevronLeft, ChevronRight, CirclePlus, Wallet } from 'lucide-react'
import { useState, type CSSProperties } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { EmptyState, PageHeading, TrackerCard } from '../components/PrototypeUI'
import { completionBlockReason, dueDate, isBillCategory, type Activity, type Tracker } from '../features/trackers/model'
import type { Household } from '../features/trackers/household'
import { daysBetween, shiftDate, startOfCalendarWeek } from '../lib/date/calendar'
import { formatPeso } from '../lib/format'
import { forecastDates } from '../features/trackers/forecast'

const dayInitials = ['L', 'L', 'M', 'M', 'H', 'B', 'S']

export function Timeline({ trackers, today, household, payday, saving, activity, createdId, onComplete }: {
  trackers: Tracker[]; today: string; household: Household; payday?: string; saving: boolean; activity: Activity[]; onComplete: (tracker: Tracker) => void
  createdId?: string
}) {
  const { t, formatDate, language } = useLanguage()
  const [weekDirection, setWeekDirection] = useState<'forward' | 'backward'>()
  const [search, setSearch] = useSearchParams()
  const { pathname, search: query } = useLocation()
  const week = Number(search.get('week'))
  const first = startOfCalendarWeek(today, household.startOfWeek)
  const maxPeriod = Math.floor(daysBetween(first, '9999-12-31') / 7)
  const period = Number.isInteger(week) && week >= 0 && week <= maxPeriod ? week : 0
  const start = shiftDate(first, period * 7)
  const endOffset = Math.min(6, daysBetween(start, '9999-12-31'))
  const end = shiftDate(start, endOffset)
  const days = Array.from({ length: endOffset + 1 }, (_, index) => shiftDate(start, index))
  const filter = search.get('member') ?? ''
  const selected = days.find(date => date === search.get('day')) ?? ''
  const filtered = trackers.filter(tracker => !tracker.archived && (!filter || (filter === 'mine' ? tracker.assignee === household.me : Boolean(tracker.assignee && tracker.assignee !== household.me))))
  const groups = new Map<string, Tracker[]>()
  for (const tracker of filtered) {
    for (const date of forecastDates(tracker, start, end)) {
      const group = groups.get(date) ?? []
      if (tracker.id === createdId) group.unshift(tracker)
      else group.push(tracker)
      groups.set(date, group)
    }
  }
  const within = [...groups.values()].flat()
  const bills = within.filter(item => isBillCategory(item.category))
  const others = within.filter(item => !isBillCategory(item.category))
  const total = (items: Tracker[]) => items.reduce((sum, item) => sum + Math.round((item.amount ?? 0) * 100), 0) / 100
  const billSum = total(bills)
  const otherSum = total(others)
  const sum = total(within)
  const highlight = days.indexOf(selected || today)
  const lookaheadDays = Math.min(7, daysBetween(end, '9999-12-31'))
  const nextWeek = lookaheadDays ? filtered.flatMap(tracker =>
    forecastDates(tracker, shiftDate(end, 1), shiftDate(end, lookaheadDays)).map(date => ({ tracker, date })))
    .sort((a, b) => a.date.localeCompare(b.date)).slice(0, 2) : []
  const dates = [...new Set([...groups.keys(), ...(payday && payday >= start && payday <= end ? [payday] : [])])]
    .sort().filter(date => !selected || date === selected)

  function change(key: string, value: string) {
    const next = new URLSearchParams(search)
    if (value) next.set(key, value)
    else next.delete(key)
    if (key === 'week') next.delete('day')
    setSearch(next)
  }

  function moveWeek(offset: 1 | -1) {
    setWeekDirection(offset === 1 ? 'forward' : 'backward')
    const nextPeriod = period + offset
    change('week', nextPeriod ? String(nextPeriod) : '')
  }

  return <div className="narrow-page agenda-page">
    <div className="page-title-row"><div><p className="screen-eyebrow">{t("Iskedyul & Gawain")}</p><PageHeading title={t("Timeline")} description={t("Ang iskedyul ng gastusin at gawaing bahay.")} /></div>
      <span className="household-tag"><i aria-hidden="true" />{formatDate(selected || (period === 0 ? today : start), { month: 'long', year: 'numeric' }, 'fil-PH')}</span></div>
    <section className="panel week-panel" aria-label={t("Week navigator")}>
      <div className="period-control">
        <button type="button" className="icon-button" aria-label={t("Previous week")} disabled={period === 0} onClick={() => moveWeek(-1)}><ChevronLeft size={21} aria-hidden="true" /></button>
        <div aria-live="polite"><strong>{formatDate(start, undefined, 'fil-PH')} – {formatDate(end, undefined, 'fil-PH')}</strong>
          <span>{period === 0 ? t("Ngayong linggo") : period === 1 ? t("Following week") : t('In {count} weeks', { count: period })}</span></div>
        <button type="button" className="icon-button" aria-label={t("Next week")} disabled={period === maxPeriod} onClick={() => moveWeek(1)}><ChevronRight size={21} aria-hidden="true" /></button>
      </div>
      <div className="week-strip"><div key={start} className={`week-days${weekDirection ? ` week-${weekDirection}` : ''}`}>
        <span aria-hidden="true" className="week-highlight" data-visible={highlight >= 0}
          style={{ '--day-index': Math.max(0, highlight) } as CSSProperties} />
        {days.map(date => <button key={date} type="button"
        aria-pressed={selected === date} aria-current={today === date ? 'date' : undefined} onClick={() => change('day', selected === date ? '' : date)}>
        <span>{language === 'en' ? formatDate(date, { weekday: 'narrow' }) : dayInitials[new Date(date).getUTCDay()]}</span><strong>{Number(date.slice(-2))}</strong>
        <span className="sr-only">{formatDate(date, { weekday:'long', month:'long', day:'numeric' })}</span>
        <i className={groups.has(date) || payday === date || date === today ? 'has-event' : ''} aria-hidden="true" />
      </button>)}</div></div>
    </section>
    <section className="panel settings-panel agenda-budget" aria-labelledby="week-budget">
      <div className="settings-heading"><span className="tracker-icon amber"><Wallet size={20} aria-hidden="true" /></span><div><h2 id="week-budget">{t("Linggong Budget Outlook")}</h2><p>{t("Mga pagtataya para sa linggong ito")}</p></div></div>
      <p><strong className="budget-amount">{formatPeso(sum)}</strong> {t("kabuuang toka")}</p>
      <div className="budget-track" aria-hidden="true">
        {sum > 0 && <div key={start} className="split-progress"><span style={{ width: `${billSum / sum * 100}%` }} /></div>}
      </div>
      <div className="pill-row budget-legend"><span className="status-pill green">{formatPeso(billSum)} {t("Bills (")}{bills.length})</span><span className="status-pill orange">{formatPeso(otherSum)} {t("Iba pang toka (")}{others.length})</span></div>
    </section>
    {household.members.length > 0 && <div className="pill-row agenda-filter" aria-label={t("Filter by household member")}>
      <button type="button" className="pill-button" aria-pressed={!filter} onClick={() => change('member','')}>{t("Lahat")}</button>
      {household.me && <button type="button" className="pill-button" aria-pressed={filter === 'mine'} onClick={() => change('member','mine')}>{t("Akin Lang")}</button>}
      <button type="button" className="pill-button" aria-pressed={filter === 'others'} onClick={() => change('member','others')}>{t("Iba pang Kasama")}</button>
    </div>}
    <div className="page-stack">
      {dates.length ? dates.map(date => <section key={date} aria-label={formatDate(date)}>
        <div className="agenda-day-heading"><h2 className="date-group">
          {date === today ? <span className="status-pill orange">{t("Ngayon")}</span> : daysBetween(today,date) === 1 ? <span className="status-pill orange">{t("Bukas")}</span> :
            [0, 6].includes(new Date(date).getUTCDay()) ? <span className="status-pill green">{t("Weekend")}</span> : <CalendarDays size={17} aria-hidden="true" />}
          <time dateTime={date}>{formatDate(date, {weekday:'long', month:'short',day:'numeric'}, 'fil-PH')}</time>
        </h2>{groups.has(date) && <span>{groups.get(date)!.length} {t("toka")}</span>}</div>
        {date === payday && <div className="payday-banner"><span>{t("Araw ng Sahod")}{household.paydayCycle === '15-30' && ` · ${t('Quincena')}`}</span><span className="status-pill">{t("Payday")}</span></div>}
        <div className="tracker-list">{groups.get(date)?.map(tracker => {
          const projected = date !== dueDate(tracker)
          return <TrackerCard key={tracker.id} tracker={tracker} today={today} from={pathname + query} compact urgent={date <= today}
            projectedDate={projected ? date : undefined}
            action={projected ? undefined : { quiet: true, disabled: saving || Boolean(completionBlockReason(tracker, today, activity)), onComplete: () => onComplete(tracker) }} />
        })}</div>
      </section>) : <EmptyState icon={CalendarDays} title={t("Nothing on the calendar")} description={selected ? t("Walang toka sa araw na ito.") : t("There are no upcoming dates in this week.")} />}
      {nextWeek.length > 0 && <section aria-labelledby="lookahead"><h2 id="lookahead" className="screen-eyebrow lookahead-heading">{t("Paparating sa susunod na linggo")}</h2><div className="lookahead-grid">
        {nextWeek.map(({ tracker, date }) => <Link key={`${tracker.id}:${date}`} className="panel lookahead-card" to={`/trackers/${tracker.id}`} state={{ from: pathname + query }}>
          <time dateTime={date}>{formatDate(date, { weekday: 'short', month: 'short', day: 'numeric' }, 'fil-PH')}</time>
          <strong>{tracker.name}</strong><span>{tracker.amount === undefined ? t("Walang halaga") : formatPeso(tracker.amount, true)}</span>
          <small>{tracker.assignee ? t('Toka ni {name}', { name: tracker.assignee }) : t(tracker.category)}</small>
        </Link>)}
      </div></section>}
      <Link className="button secondary agenda-add" to={`/add?date=${selected || (period === 0 ? today : start)}`} state={{ from: pathname + query }}>
        <CirclePlus size={17} aria-hidden="true" />{t("Magdagdag sa Timeline")}
      </Link>
    </div>
  </div>
}

