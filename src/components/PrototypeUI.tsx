import { translateCountLabel } from '../localization/translate'
import { useLanguage } from '../localization/LanguageProvider'
import { Check, CircleUserRound, ClipboardList, Droplets, Flame, House, ReceiptText, ShoppingBasket, Wifi, Wrench, Zap } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { dueDate, isBillCategory, repeatLabel, statusFor, type Activity, type Marker, type Tracker } from '../features/trackers/model'
import { daysBetween } from '../lib/date/calendar'
import { formatPeso } from '../lib/format'
import { initials } from '../features/trackers/household'

const markers = {
  power: [Zap, 'amber'], water: [Droplets, 'blue'], gas: [Flame, 'peach'], wifi: [Wifi, 'lavender'],
  basket: [ShoppingBasket, 'sage'], home: [House, 'lavender'], person: [CircleUserRound, 'blue'],
  tools: [Wrench, 'peach'], document: [ReceiptText, 'amber'],
} as const

export function TrackerIcon({ marker }: { marker: Marker }) {
  const [Icon, tone] = markers[marker]
  return <span className={`tracker-icon ${tone}`}><Icon size={20} aria-hidden="true" /></span>
}

export function PageHeading({ title, description }: { title: string; description: string }) {
  return <div className="page-heading"><h1>{title}</h1><p>{description}</p></div>
}

export function EmptyState({ icon: Icon = ClipboardList, title, description, action, heading: Heading = 'h2' }: {
  icon?: LucideIcon; title: string; description: string; action?: ReactNode; heading?: 'h2' | 'h3'
}) {
  return (
    <div className="empty-state">
      <span className="tracker-icon sage"><Icon size={23} aria-hidden="true" /></span>
      <Heading>{title}</Heading>
      <p>{description}</p>
      {action}
    </div>
  )
}

export function TrackerCard({ tracker, today, from, compact, urgent, action, projectedDate, onEditActual }: {
  tracker: Tracker; today: string; from: string; compact?: boolean; urgent?: boolean
  action?: { disabled: boolean; onComplete: () => void; quiet?: boolean }
  projectedDate?: string
  onEditActual?: () => void
}) {
  const { t, language, formatDate } = useLanguage()
  const status = statusFor(tracker, today)
  const date = projectedDate ?? dueDate(tracker)
  const remaining = daysBetween(today, date)
  const statusLabel = compact && remaining > 0 && !tracker.archived
    ? t(remaining === 1 ? 'In {count} day' : 'In {count} days', { count: remaining })
    : translateCountLabel(language, status.label)
  const label = isBillCategory(tracker.category) ? t("Bayad na") : t("Tapos na")
  const reference = from === '/' && urgent ? tracker.account?.number || tracker.account?.reference : undefined
  const maskedReference = reference && (reference.length > 4 ? `•••• ${reference.slice(-4)}` : '••••')
  const content = (
    <Link className={compact ? 'utility-card-link' : 'tracker-card'} to={`/trackers/${tracker.id}`} state={{ from }}>
      <TrackerIcon marker={tracker.marker} />
      <div className="row-content">
        <strong>{tracker.name}</strong>
        {urgent && <span className={`status-pill urgency ${status.tone}`}>{translateCountLabel(language, status.label)}</span>}
        <span>{t(tracker.category)}{tracker.assignee ? ` · ${t('Toka ni {name}', { name: tracker.assignee })}` :
          compact && tracker.schedule.mode === 'cycle' ? ` · ${t('From last done')}` :
            compact && tracker.account?.reference && !maskedReference ? ` · ${t('Account saved')}` : !maskedReference && <> · <time dateTime={date}>{formatDate(date)}</time></>}</span>
        {maskedReference && <span>{t('Account {reference}', { reference: maskedReference })}</span>}
        {urgent && tracker.amount !== undefined && <strong className="urgent-amount">{formatPeso(tracker.amount, true)}</strong>}
        {urgent && tracker.variableAmount && <span>{t("Variable estimate")}</span>}
        {compact && from === '/' && !urgent && tracker.autoDebit && <span className="status-pill green">{t("Auto-debit nakatakda")}</span>}
        {compact && from.startsWith('/timeline') && <div className="pill-row">
          {tracker.autoDebit && <span className="status-pill green">{t("Auto-debit nakatakda")}</span>}
          <span className="status-pill neutral">{tracker.schedule.mode === 'cycle' ? t('Bawat {count} araw', { count: tracker.schedule.interval }) : translateCountLabel(language, repeatLabel(tracker.schedule.repeat))}</span>
        </div>}
      </div>
      {!urgent && <div className="row-end">
        <span className={`status-pill ${projectedDate ? 'neutral' : status.tone}`}>{projectedDate ? t("Projected") : statusLabel}</span>
        {tracker.amount !== undefined && <strong>{formatPeso(tracker.amount, compact)}</strong>}
      </div>}
    </Link>
  )
  if (!compact) return content
  return <div className={`utility-card${urgent ? ' utility-urgent' : ''}${status.tone === 'red' ? ' is-overdue' : ''}`}>
    {onEditActual ? <div className="utility-card-main">
      {content}
      <button className="dashboard-edit-actual" type="button" disabled={action?.disabled}
        aria-label={t('Edit actual for {name}', { name: tracker.name })} onClick={onEditActual}>{t('Edit actual')}</button>
    </div> : content}
    {action && <button type="button" className={urgent && !action.quiet ? 'button primary' : 'icon-button quick-check'}
      aria-label={`${label}: ${tracker.name}`} disabled={action.disabled} onClick={action.onComplete}>
      <Check size={17} aria-hidden="true" />{urgent && !action.quiet && <span className="quick-action-label">{label}</span>}
    </button>}
  </div>
}

export function ActivityRow({ activity, showNotes = false, action, recent, today, ledger, weekLabel }: {
  activity: Activity; showNotes?: boolean; action?: ReactNode; recent?: boolean; today?: string; ledger?: boolean; weekLabel?: string
}) {
  const { t, language, formatDate, dateLocale } = useLanguage()
  const ledgerTime = new Intl.DateTimeFormat(dateLocale(), { timeZone: 'Asia/Manila', hour: 'numeric', minute: '2-digit' })
  const dateLabel = today === activity.date ? t("Ngayong araw") : today && daysBetween(activity.date, today) === 1 ? t("Kahapon") :
    formatDate(activity.date, undefined, recent ? 'fil-PH' : 'en-PH')
  const content = <>
      <TrackerIcon marker={activity.marker} />
      <div className="row-content">
        <div className="activity-title"><strong>{activity.name}</strong>{recent && <span className="status-pill green"><Check size={13} aria-hidden="true" /> {isBillCategory(activity.category) ? t("Bayad na") : t("Naka-ayos")}</span>}</div>
        <span><time dateTime={activity.date}>{dateLabel}</time>
          {ledger ? ` · ${ledgerTime.format(new Date(activity.recordedAt))}${activity.method ? ` · ${t(activity.method)}` : ''}${activity.handler ? ` · ${activity.handler}` : ''}` :
            `${activity.handler ? language === 'taglish' ? ` ni ${activity.handler}` : ` · ${t('by {name}', { name: activity.handler })}` : ` ${t('· Completed')}`}${activity.method ? ` · ${t(activity.method)}` : ''}`}</span>
        {showNotes && activity.receipt && <span>{t("Reference:")}{" "} {activity.receipt}</span>}
        {showNotes && activity.notes && <p className="activity-note">{activity.notes}</p>}
        {!ledger && action}
      </div>
      {ledger ? <div className="ledger-entry-end"><strong className="activity-amount">{activity.amount === undefined ? '—' : formatPeso(activity.amount)}</strong>
        <span className="status-pill green">{isBillCategory(activity.category) || activity.method ? t("✓ Bayad na") : t("Natapos")}</span></div> :
        activity.amount !== undefined && <strong className="activity-amount">{formatPeso(activity.amount)}</strong>}
      {recent && activity.handler && <span className="member-avatar" aria-hidden="true">{initials(activity.handler)}</span>}
      {ledger && action && <div className="ledger-row-actions">{action}</div>}
  </>
  return ledger ? <li>{weekLabel && <p className="ledger-group">{weekLabel}</p>}<article className="activity-row ledger-entry">{content}</article></li> :
    <li className="activity-row">{content}</li>
}

