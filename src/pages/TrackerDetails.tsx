import { translateCountLabel } from '../localization/translate'
import { useLanguage } from '../localization/LanguageProvider'
import { Archive, ArchiveRestore, Check, Pencil, Undo2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { PageHeading, TrackerIcon } from '../components/PrototypeUI'
import { AccountCard, ShareStatus, SnoozeReminder } from '../components/TrackerExtras'
import type { SnoozeDuration } from '../features/trackers/convenience'
import { completionBlockReason, dueDate, isBillCategory, minTrackingDate, paymentMethods, repeatLabel, statusFor, validateCompletion, type Activity, type CompletionDetails, type Tracker, type TrackerDraft } from '../features/trackers/model'
import { formatPeso } from '../lib/format'
import { TrackerForm } from './AddTracker'

function TrackerUnavailable() {
  const { t } = useLanguage()
  return <div className="narrow-page">
    <PageHeading title={t("Tracker unavailable")} description={t("This tracker isn’t available on this device.")} />
    <Link className="button secondary" to="/">{t("Back to Ngayon")}</Link>
  </div>
}

export function EditTrackerPage({ trackers, today, saving, members, onSave }: {
  trackers: Tracker[]; today: string; saving: boolean; members: string[]; onSave: (tracker: Tracker, draft: TrackerDraft) => Promise<boolean>
}) {
  const { id } = useParams()
  const tracker = trackers.find(item => item.id === id && !item.archived)
  if (!tracker) return <TrackerUnavailable />
  return <TrackerEditor key={tracker.id} tracker={tracker} today={today} saving={saving} members={members} onSave={onSave} />
}

function TrackerEditor({ tracker, today, saving, members, onSave }: {
  tracker: Tracker; today: string; saving: boolean; members: string[]; onSave: (tracker: Tracker, draft: TrackerDraft) => Promise<boolean>
}) {
  const [original] = useState(tracker)
  const { state } = useLocation()
  const navigate = useNavigate()
  return <TrackerForm today={today} initial={original} saving={saving} members={members} onSave={async draft => {
    if (await onSave(original, draft)) navigate(`/trackers/${original.id}`, { replace: true, state: { from: state?.from, edited: true } })
  }} />
}

function CompletionForm({ activity, today, earliest, saving, onSave, open }: {
  activity: Activity; today: string; earliest?: string; saving: boolean; onSave: (details: CompletionDetails) => Promise<boolean>; open?: boolean
}) {
  const { t } = useLanguage()
  const [feedback, setFeedback] = useState<{ text: string; error?: boolean }>()
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const fields = new FormData(event.currentTarget)
    const amount = String(fields.get('amount') ?? '')
    const value = (key: string) => String(fields.get(key) ?? '').trim() || undefined
    const details: CompletionDetails = {
      date: String(fields.get('date') ?? ''),
      amount: amount === '' ? undefined : Number(amount),
      notes: String(fields.get('notes') ?? ''),
      method: paymentMethods.find(method => method === value('method')),
      handler: value('handler'),
      receipt: value('receipt'),
    }
    const error = validateCompletion(details, today, earliest)
    if (error) {
      setFeedback({ text: error, error: true })
      return
    }
    setFeedback(undefined)
    if (await onSave(details)) setFeedback({ text: 'Completion details saved.' })
  }
  return <details className="completion-details" id="completion-editor" open={open || undefined}>
    <summary>{t("Add or edit completion details")}</summary>
    <form onSubmit={submit} className="form-stack">
      <div className="form-grid">
        <label className="field">{t("Completion date")}<input type="date" name="date" min={earliest ?? minTrackingDate} max={today} required defaultValue={activity.date} /></label>
        <label className="field">{t("Actual amount (₱)")}<input type="number" inputMode="decimal" name="amount" min={0} max={999999999} step="0.01" defaultValue={activity.amount} /></label>
      </div>
      <div className="form-grid">
        <label className="field">{t("Settlement method")}<select name="method" defaultValue={activity.method ?? ''}><option value="">{t("Not specified")}</option>{paymentMethods.map(method => <option key={method} value={method}>{t(method)}</option>)}</select></label>
        <label className="field">{t("Handled by")}<input name="handler" maxLength={40} defaultValue={activity.handler} /></label>
      </div>
      <label className="field">{t("Settlement reference")}<input name="receipt" maxLength={80} defaultValue={activity.receipt} /></label>
      <label className="field">{t("Completion notes")}<textarea name="notes" maxLength={300} rows={2} defaultValue={activity.notes} /></label>
      <div><button className="button secondary" type="submit" disabled={saving}>{t("Save completion details")}</button></div>
      {feedback && <p className={feedback.error ? 'field-error' : 'fine-print'} role={feedback.error ? 'alert' : 'status'}>{t(feedback.text)}</p>}
    </form>
  </details>
}

export function TrackerDetails({ trackers, activity, today, now, saving, onComplete, onUndo, onRevise, onArchive, onSnooze }: {
  trackers: Tracker[]; activity: Activity[]; today: string; now: number; saving: boolean
  onComplete: (tracker: Tracker) => Promise<boolean>
  onUndo: (trackerId: string, completionId: string) => Promise<boolean>
  onRevise: (completionId: string, details: CompletionDetails) => Promise<boolean>
  onArchive: (id: string, archived: boolean) => Promise<boolean>
  onSnooze: (id: string, duration?: SnoozeDuration) => Promise<boolean>
}) {
  const { t, language, formatDate } = useLanguage()
  const { id } = useParams()
  const { state, hash } = useLocation()
  const [feedback, setFeedback] = useState<{ trackerId: string; text: string }>()
  const tracker = trackers.find(item => item.id === id)
  if (!tracker) return <TrackerUnavailable />

  const back = typeof state?.from === 'string' && /^\/timeline(?:\?.*)?$/.test(state.from)
    ? { path: state.from as string, label: 'Timeline' }
    : state?.from === '/settings' ? { path: '/settings', label: 'Settings' } : { path: '/', label: 'Ngayon' }
  const date = dueDate(tracker)
  const status = statusFor(tracker, today)
  const schedule = tracker.schedule
  const last = activity.find(item => item.id === tracker.lastCompletion?.id)
  const previous = tracker.lastCompletion?.previousSchedule
  const blocked = completionBlockReason(tracker, today, activity)
  const message = feedback?.trackerId === tracker.id ? feedback.text : state?.edited ? t("Tracker updated.") : state?.added ? t("Tracker added.") : ''

  return (
    <div className="narrow-page">
      <Link className="back-link" to={back.path}>{t("Back to")}{" "} {t(back.label)}</Link>
      <PageHeading title={tracker.name} description={t(tracker.category)} />
      <div className="page-stack">
        <section className="panel details-panel" aria-label={t("Tracker details")}>
          <div className="settings-heading">
            <TrackerIcon marker={tracker.marker} />
            <h2>{schedule.mode === 'fixed' ? t("Fixed date") : t("From last done")}</h2>
            <span className={`status-pill ${status.tone}`}>{translateCountLabel(language, status.label)}</span>
          </div>
          <dl className="settings-data">
            <div><dt>{schedule.mode === 'fixed' ? t("Next due date") : t("Expected date")}</dt><dd><time dateTime={date}>{formatDate(date, { month: 'long', day: 'numeric', year: 'numeric' })}</time></dd></div>
            {schedule.mode === 'fixed' ? <div><dt>{t("Repeats")}</dt><dd>{translateCountLabel(language, repeatLabel(schedule.repeat))}</dd></div> : <>
              <div><dt>{t("Last done")}</dt><dd><time dateTime={schedule.lastDone}>{formatDate(schedule.lastDone, { month: 'long', day: 'numeric', year: 'numeric' })}</time></dd></div>
              <div><dt>{t("Expected interval")}</dt><dd>{schedule.interval} {t("days")}</dd></div>
            </>}
            {tracker.amount !== undefined && <div><dt>{t("Estimated amount")}</dt><dd>{formatPeso(tracker.amount)}</dd></div>}
            {tracker.assignee && <div><dt>{t("Toka")}</dt><dd>{tracker.assignee}</dd></div>}
            {tracker.autoDebit && <div><dt>{t("Auto-debit")}</dt><dd>{t("Nakatakda ng biller")}</dd></div>}
            {tracker.notes && <div><dt>{t("Notes")}</dt><dd className="detail-note">{tracker.notes}</dd></div>}
          </dl>
          <div className="tracker-actions">
            {tracker.archived ? <button type="button" className="button primary" disabled={saving} onClick={async () => {
              if (await onArchive(tracker.id, false)) setFeedback({ trackerId: tracker.id, text: 'Tracker restored.' })
            }}><ArchiveRestore size={18} aria-hidden="true" />{t("Restore tracker")}</button> : <>
              <button type="button" className="button primary" disabled={saving || Boolean(blocked)} onClick={event => {
                if (event.detail > 1) return
                setFeedback(undefined)
                void onComplete(tracker)
              }}><Check size={19} aria-hidden="true" /> {last ? t("Complete next occurrence") : t("Naka na!")}</button>
              <Link className="button secondary" to={`/trackers/${tracker.id}/edit`} state={{ from: state?.from }}><Pencil size={17} aria-hidden="true" />{t("Edit")}</Link>
              <button type="button" className="button secondary" disabled={saving} onClick={async () => {
                if (await onArchive(tracker.id, true)) setFeedback({ trackerId: tracker.id, text: 'Tracker archived. Its activity is still in History.' })
              }}><Archive size={17} aria-hidden="true" />{t("Archive")}</button>
            </>}
          </div>
          {!tracker.archived && blocked && <p className="fine-print">{t(blocked)}</p>}
          {message && (!last || feedback) && <p className="fine-print" role="status">{t(message)}</p>}
          {!tracker.archived && <SnoozeReminder key={tracker.id} until={tracker.snoozedUntil} now={now} disabled={saving}
            onSnooze={duration => onSnooze(tracker.id, duration)} />}
        </section>
        {last && <section className="panel details-panel" aria-label={t("Latest completion")}>
          <p className="completion-state" role="status"><Check size={20} aria-hidden="true" />{t("Ayos! Naka na.")}{" "} <time dateTime={last.date}>{formatDate(last.date)}</time></p>
          <div className="tracker-actions">
            <button className="button secondary" type="button" disabled={saving} onClick={async () => {
              if (await onUndo(tracker.id, last.id)) setFeedback({ trackerId: tracker.id, text: 'Completion undone.' })
            }}><Undo2 size={17} aria-hidden="true" />{t("Undo completion")}</button>
            <Link className="button secondary" to="/history">{t("View history")}</Link>
          </div>
          <CompletionForm key={last.id} activity={last} today={today} saving={saving} earliest={previous?.mode === 'cycle' ? previous.lastDone : undefined}
            open={hash === '#completion-editor' && (!state?.completionId || state.completionId === last.id)} onSave={details => onRevise(last.id, details)} />
          <ShareStatus key={`share-${last.id}`} activity={last} today={today} bill={isBillCategory(last.category ?? tracker.category)} />
        </section>}
        {tracker.account && <AccountCard key={tracker.id} account={tracker.account} />}
      </div>
    </div>
  )
}

