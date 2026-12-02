import { useLanguage } from '../localization/LanguageProvider'
import { ArrowRight, Bell, Check, CircleCheck, Lightbulb, PiggyBank, Plus, Wallet } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ActivityRow, EmptyState, TrackerCard } from '../components/PrototypeUI'
import { completionBlockReason, dashboardSummary, isBillCategory, type Activity, type Tracker } from '../features/trackers/model'
import { paydayForecast } from '../features/trackers/convenience'
import { trackerReminderReady, type Household } from '../features/trackers/household'
import { daysBetween, startOfCalendarWeek } from '../lib/date/calendar'
import { formatPeso } from '../lib/format'

function useSavingsCount(value: number) {
  const [display, setDisplay] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? value : 0)
  const current = useRef(display)
  useEffect(() => {
    const from = current.current
    if (from === value) return
    const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    let frame: number
    const render = (timestamp: number, start = timestamp) => {
      const progress = motion?.matches ? 1 : Math.min(1, (timestamp - start) / 600)
      current.current = from + (value - from) * (1 - (1 - progress) ** 3)
      setDisplay(current.current)
      if (progress < 1) frame = requestAnimationFrame(next => render(next, start))
    }
    frame = requestAnimationFrame(render)
    return () => cancelAnimationFrame(frame)
  }, [value])
  return display
}

export function Dashboard({ trackers, activity, today, now, payday, household, saving, restored, createdId, onComplete }: {
  trackers: Tracker[]; activity: Activity[]; today: string; now: number; payday?: string; household: Household
  restored?: { trackerId: string; completionId: string }
  createdId?: string
  saving: boolean; onComplete: (tracker: Tracker, amount?: number) => Promise<boolean>
}) {
  const { t, formatDate } = useLanguage()
  const amountDialog = useRef<HTMLDialogElement>(null)
  const amountInput = useRef<HTMLInputElement>(null)
  const [editing, setEditing] = useState<Tracker>()
  const [amountError, setAmountError] = useState(false)
  const [settlement, setSettlement] = useState<{ tracker: Tracker; urgent: boolean; index: number; saved: boolean }>()
  const completing = useRef(false)
  const [tipMotion, setTipMotion] = useState(0)
  const [search] = useSearchParams()
  const { attention, upcoming, budget, budgetCount } = dashboardSummary(trackers, today)
  const hasTrackers = attention.length + upcoming.length > 0
  const todayCount = attention.filter(item => item.date === today).length
  const hasOverdue = attention.length > todayCount
  const reminders = trackers.filter(tracker => trackerReminderReady(tracker, today, now, household.reminderDays))
  const forecast = payday ? paydayForecast(trackers, today, payday) : undefined
  const target = household.target ?? budget
  const displayedReserved = useSavingsCount(household.reserved)
  const displayedTarget = useSavingsCount(target)
  const percent = target > 0 ? Math.min(100, Math.round(household.reserved / target * 100)) : 0
  const next = upcoming[0]
  const nextDays = next ? daysBetween(today, next.date) : 0
  const nextWeek = next ? Math.floor(daysBetween(startOfCalendarWeek(today, household.startOfWeek), next.date) / 7) : 0
  const actionCard = (tracker: Tracker, urgent = false) => (
    <TrackerCard key={tracker.id} tracker={tracker} today={today} from="/" compact urgent={urgent}
      action={{ disabled: saving || settlement?.tracker.id === tracker.id || Boolean(completionBlockReason(tracker, today, activity)), onComplete: () => void settle(tracker, urgent) }}
      onEditActual={urgent && isBillCategory(tracker.category) ? () => {
        setEditing(tracker)
        setAmountError(false)
        if (amountInput.current) amountInput.current.value = tracker.amount === undefined ? '' : String(tracker.amount)
        amountDialog.current?.showModal()
      } : undefined} />
  )
  async function settle(tracker: Tracker, urgent: boolean, amount?: number) {
    if (completing.current) return false
    completing.current = true
    const index = (urgent ? attention : upcoming).findIndex(item => item.tracker.id === tracker.id)
    const snapshot = { tracker, urgent, index, saved: false }
    setSettlement(snapshot)
    try {
      const saved = await onComplete(tracker, amount)
      setSettlement(saved ? { ...snapshot, saved } : undefined)
      return saved
    } finally {
      completing.current = false
    }
  }
  useEffect(() => {
    if (!settlement?.saved) return
    const duration = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 100 : 300
    const timer = window.setTimeout(() => setSettlement(undefined), duration)
    return () => window.clearTimeout(timer)
  }, [settlement])
  useEffect(() => {
    if (restored) setSettlement(current => current?.tracker.id === restored.trackerId ? undefined : current)
  }, [restored])

  function renderCards(items: typeof attention, urgent: boolean) {
    const cards = items.map(item => item.tracker).filter(tracker => tracker.id !== settlement?.tracker.id)
    const createdIndex = cards.findIndex(tracker => tracker.id === createdId)
    if (createdIndex > 0) cards.unshift(...cards.splice(createdIndex, 1))
    if (settlement?.urgent === urgent) cards.splice(Math.max(0, settlement.index), 0, settlement.tracker)
    return cards.map(tracker => {
      const settling = settlement?.tracker.id === tracker.id
      const restoration = restored?.trackerId === tracker.id ? restored.completionId : ''
      const leaving = settling && settlement.saved
      return <div key={tracker.id + restoration} className={`dashboard-card-slot${settling ? ' settling' : ''}${leaving ? ' leaving' : ''}${restoration ? ' restored' : ''}`}
        inert={leaving || undefined}>
        <div className="dashboard-card-content">{actionCard(tracker, urgent)}</div>
      </div>
    })
  }
  const attentionCards = renderCards(attention, true)
  const upcomingCards = renderCards(upcoming, false)
  return (
    <>
      <div className="dashboard-heading">
        <div>
          <div className="dashboard-kicker">
            <p className="date-line"><time dateTime={today}>{formatDate(today, { weekday: 'long', month: 'long', day: 'numeric' }, 'fil-PH')}</time></p>
            {household.members.length > 0 && <Link className="occupants" to="/settings#household-title">{household.members.length} {t("Nakatira")}</Link>}
          </div>
          <h1>{t("Ngayon")}</h1>
          <p className="greeting">{t("Kumusta! Narito ang maaliwalas na takbo ng bahay ngayon.")}</p>
        </div>
        <Link to="/add" className="button primary desktop-add"><Plus size={19} aria-hidden="true" />{t("Add tracker")}</Link>
      </div>
      <section className="overview" aria-label={t("Household overview")}>
        <div className={`household-status${attention.length ? ' needs-attention' : ' caught-up'}`}>
          <div className="hero-copy">
            <p className="hero-label"><span /> {attention.length ? t("May aasikasuhin") : t("All set sa bahay")}</p>
            <h2 key={attention.length ? 'attention' : 'clear'}>{attention.length ? t('May {count} pang aasikasuhin sa bahay.', { count: attention.length }) :
              hasTrackers ? t("All good sa bahay!") : t("Walang kailangang habulin today. Add a tracker whenever you’re ready.")}</h2>
            {next && <Link className="hero-link" to={`/timeline?week=${nextWeek}&day=${next.date}`}>{t('Susunod na gawain sa {count} na araw', {
              count: nextDays, duration: t(nextDays === 1 ? '{count} day' : '{count} days', { count: nextDays }),
            })} <ArrowRight size={17} aria-hidden="true" /></Link>}
          </div>
          <div className="hero-seal" aria-hidden="true"><CircleCheck size={23} strokeWidth={2.5} /></div>
        </div>
        <div className="budget-card panel">
          <div className="budget-top">
            <span className="tracker-icon sage"><Wallet size={19} aria-hidden="true" /></span>
            <div><h2>{t("Set aside for bills")}</h2><p className="budget-note">{household.target !== undefined ? percent === 50 ? t("Kalahati ng buwanang ipon") : t("Buwanang ipon para sa bills") : budgetCount ? t("Overdue + next 7 days") : t("No estimates for this period yet")}</p></div>
            <Link className="budget-action button secondary" to="/settings#savings-title"><PiggyBank size={17} aria-hidden="true" />{t("Auto-tabi")}</Link>
          </div>
          <div className="budget-line"><div><span className="budget-amount" aria-hidden="true">{formatPeso(displayedReserved)}</span><span className="sr-only">{formatPeso(household.reserved)}</span>{target > 0 && <><span className="budget-note" aria-hidden="true"> / {formatPeso(displayedTarget)} {t("target")}</span><span className="sr-only"> / {formatPeso(target)} {t("target")}</span></>}</div>
            {target > 0 && <span className="status-pill green">{percent}{t("% secured")}</span>}</div>
          {target > 0 && <div className="dashboard-progress" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}
            aria-label={t("Amount set aside toward target")}><span style={{ width: `${percent}%` }} /></div>}
        </div>
      </section>
      {(reminders.length > 0 || search.has('reminders')) && <section className="dashboard-extra" aria-labelledby="reminders-title">
        <div className="section-heading"><span className="section-icon sage"><Bell size={18} aria-hidden="true" /></span>
          <div><h2 id="reminders-title">{t("Reminders ready")}</h2><p>{t("Mga tracker na kailangan mong balikan.")}</p></div></div>
        {reminders.length ? <div className="tracker-list">{reminders.map(tracker => <TrackerCard key={tracker.id} tracker={tracker} today={today} from="/" />)}</div> :
          <EmptyState heading="h3" title={t("Walang reminder ngayon")} description={t("Due-date reminders and expired snoozes appear here.")} />}
      </section>}
      {payday && <section className="panel settings-panel dashboard-extra" aria-labelledby="forecast-title">
        <div className="settings-heading"><div><h2 id="forecast-title">{t("Payday forecast")}</h2>
          {forecast ? <p>{t("Overdue and due through")}{" "} <time dateTime={payday}>{formatDate(payday, { month: 'long', day: 'numeric', year: 'numeric' })}</time></p> :
            <p>{t("Your saved payday has passed. Set a new date in Settings.")}</p>}</div>
          <Link className="section-link" to="/settings">{t("Settings")}</Link></div>
        {forecast && <div className="forecast-total"><strong>{formatPeso(forecast.amount)}</strong><p>{t(forecast.items === 1 ? '{count} occurrence' : '{count} occurrences', { count: forecast.items })}{forecast.withoutAmount > 0 && ` · ${t('{count} without an estimate', { count: forecast.withoutAmount })}`}</p></div>}
      </section>}
      <div className="dashboard-columns">
        <div className="page-stack">
          <section aria-labelledby="attention-title">
            <div className="section-heading utility-heading"><h2 id="attention-title">{t("Asikasuhin")}</h2>
              {todayCount > 0 && <span className="status-pill orange">{t(todayCount === 1 ? '{count} item today' : '{count} items today', { count: todayCount })}</span>}
              <span className="section-kicker">{t(hasOverdue ? todayCount ? 'Due today and overdue' : 'Overdue' : 'Due Ngayon')}</span></div>
            {attentionCards.length ? <div className="tracker-list">{attentionCards}</div> :
              <EmptyState heading="h3" title={hasTrackers ? t("Ayos, you’re caught up!") : t("Your home starts here")} description={hasTrackers ? t("Nothing overdue or due today.") : t("Add your first bill, supply, or home task.")} action={!hasTrackers && <Link to="/add" className="button primary"><Plus size={18} aria-hidden="true" />{t("Add tracker")}</Link>} />}
          </section>
          <section aria-labelledby="upcoming-title">
            <div className="section-heading utility-heading"><h2 id="upcoming-title">{t("Paparating")}</h2><Link className="section-link" to="/timeline">{t("Timeline")}{" "} <ArrowRight size={16} aria-hidden="true" /></Link></div>
            {upcomingCards.length ? <div className="tracker-list">{upcomingCards}</div> :
              <EmptyState heading="h3" title={t("Nothing coming up")} description={t("Upcoming dates will appear here.")} />}
          </section>
        </div>
        <section aria-labelledby="recent-title">
          <div className="section-heading utility-heading"><h2 id="recent-title">{t("Kagagawa Lang")}</h2><Link className="section-link" to="/history">{t("Kasaysayan")}{" "} <ArrowRight size={16} aria-hidden="true" /></Link></div>
          {activity.length ? <ul className="activity-list">{activity.slice(0, 4).map(item => <ActivityRow key={item.id} activity={item} recent today={today}
            action={<Link className="recent-log" to={`/history?tracker=${encodeURIComponent(item.trackerId)}`}>{t('View log')}</Link>} />)}</ul> :
            <EmptyState heading="h3" title={t("Nothing completed yet")} description={t("Checked-off trackers will show up here.")} />}
          <div className="household-tip"><button className="tip-bulb" type="button" aria-label={t('Animate tip icon')} onClick={() => setTipMotion(value => value + 1)}>
            <Lightbulb key={tipMotion} className={tipMotion ? 'tip-wobble' : undefined} size={19} aria-hidden="true" />
          </button><p><strong>{t("Tip sa Bahay:")}</strong> {t("Regular na linisin ang filter ng aircon ayon sa gabay ng manufacturer.")}</p></div>
        </section>
      </div>
      <dialog ref={amountDialog} className="panel settings-panel sample-dialog" aria-labelledby="dashboard-amount-title"
        onCancel={event => { if (saving) event.preventDefault() }}>
        <h2 id="dashboard-amount-title">{t('Edit actual')}</h2>
        {editing && <p>{editing.name}</p>}
        <form className="form-stack" onSubmit={async event => {
          event.preventDefault()
          if (!editing || saving || !amountInput.current) return
          setAmountError(false)
          const saved = await settle(editing, true, amountInput.current.valueAsNumber)
          if (saved) amountDialog.current?.close()
          else setAmountError(true)
        }}>
          <label className="field">{t('Actual amount (₱)')}
            <input ref={amountInput} type="number" inputMode="decimal" min={0} max={999999999} step="0.01" required
              onChange={() => setAmountError(false)} />
          </label>
          {amountError && <p role="alert" className="field-error">{t('Payment could not be recorded. Close this dialog and check the tracker before trying again.')}</p>}
          <div className="tracker-actions">
            <button className="button secondary" type="button" disabled={saving} onClick={() => amountDialog.current?.close()}>{t('Cancel')}</button>
            <button className="button primary" type="submit" disabled={saving}>{t('Bayad na')}</button>
          </div>
        </form>
      </dialog>
    </>
  )
}

