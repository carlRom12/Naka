import { useLanguage } from '../localization/LanguageProvider'
import { Bell, Check, ChevronRight, Clipboard, Landmark, Share2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { completionShareText, copyText, displayReminder, shareText, type SnoozeDuration } from '../features/trackers/convenience'
import type { AccountDetails, Activity } from '../features/trackers/model'

export function ShareStatus({ activity, today, bill, haptics }: { activity: Activity; today: string; bill: boolean; haptics?: boolean }) {
  const { t, language } = useLanguage()
  const [feedback, setFeedback] = useState('')
  const [sharing, setSharing] = useState(false)
  const [copied, setCopied] = useState(false)
  const copyTimer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(copyTimer.current), [])
  const message = completionShareText(activity, today, bill, language)
  return (
    <details className="completion-details share-status">
      <summary><ChevronRight className="share-chevron" size={15} aria-hidden="true" /><Share2 size={17} aria-hidden="true" />{t("Share status")}</summary>
      <div className="share-message-panel">
      <label className="field">{t("Message for Messenger")}
        <textarea readOnly rows={2} value={message} onFocus={event => event.currentTarget.select()} />
      </label>
      <div className="tracker-actions">
        <button className="button secondary" type="button" disabled={sharing} onClick={async () => {
          setSharing(true)
          setFeedback('')
          try {
            const result = await shareText(message, navigator, t(bill ? 'NAKA payment status' : 'NAKA completion status'))
            if (result === 'copied') setFeedback(t("Copied. Paste the message into Messenger."))
            if (result === 'manual') setFeedback(t("Select and copy the message above."))
          } finally { setSharing(false) }
        }}><Share2 size={17} aria-hidden="true" />{t("Share message")}</button>
        <button className={`button secondary${copied ? ' copy-confirmed' : ''}`} type="button" onClick={async () => {
          window.clearTimeout(copyTimer.current)
          setCopied(false)
          try {
            await copyText(message)
            setCopied(true)
            copyTimer.current = window.setTimeout(() => setCopied(false), 2000)
            if (haptics) navigator.vibrate?.(10)
            setFeedback(t("Copied. Paste the message into Messenger."))
          } catch { setFeedback(t("Select and copy the message above.")) }
        }}>{copied ? <Check size={17} aria-hidden="true" /> : <Clipboard size={17} aria-hidden="true" />}{t(copied ? 'Copied to clipboard!' : 'Copy message')}</button>
      </div>
      {feedback && <p className="fine-print" role="status">{feedback}</p>}
      </div>
    </details>
  )
}

const choices: { duration: SnoozeDuration; label: string }[] = [
  { duration: 'hour', label: '1 hour' },
  { duration: 'tomorrow', label: 'Tomorrow, 8 AM' },
  { duration: 'three-days', label: 'In 3 days, 8 AM' },
]

export function SnoozeReminder({ until, now, disabled, onSnooze }: {
  until?: string; now: number; disabled: boolean; onSnooze: (duration?: SnoozeDuration) => Promise<boolean>
}) {
  const { t, dateLocale } = useLanguage()
  const expired = until !== undefined && Date.parse(until) <= now
  return (
    <details className="completion-details">
      <summary><Bell size={17} aria-hidden="true" /> {expired ? t("Reminder ready") : until ? t("Reminder snoozed") : t("Snooze reminder")}</summary>
      <p className="fine-print" role={until ? 'status' : undefined}>
        {until && !expired ? t('Snoozed until {date} (Manila).', { date: displayReminder(until, dateLocale()) }) + ' ' : expired ? t('Snooze has ended.') + ' ' : ''}{t("Reminders appear in NAKA. Your original due date still applies.")}
      </p>
      <div className="tracker-actions">
        {choices.map(({ duration, label }) => <button key={duration} type="button" disabled={disabled} className="button secondary" onClick={() => void onSnooze(duration)}>{t(label)}</button>)}
        {until && <button type="button" disabled={disabled} className="button secondary" onClick={() => void onSnooze()}>{expired ? t("Dismiss reminder") : t("Cancel snooze")}</button>}
      </div>
    </details>
  )
}

export function AccountCard({ account }: { account: AccountDetails }) {
  const { t } = useLanguage()
  const [visible, setVisible] = useState(false)
  const [showNumber, setShowNumber] = useState(false)
  const [feedback, setFeedback] = useState('')
  return (
    <section className="panel details-panel" aria-labelledby="tracker-account">
      <div className="settings-heading">
        <span className="tracker-icon sage"><Landmark size={20} aria-hidden="true" /></span>
        <div><h2 id="tracker-account">{t("Account details")}</h2><p>{t("Stored in this browser and included in JSON backups.")}</p></div>
      </div>
      <dl className="settings-data">
        {account.biller && <div><dt>{t("Biller")}</dt><dd>{account.biller}</dd></div>}
        {account.nickname && <div><dt>{t("Nickname")}</dt><dd>{account.nickname}</dd></div>}
        {account.number && <div><dt>{t('Account number')}</dt><dd><span>{showNumber ? account.number : t('Hidden')}</span> <button className="button secondary" type="button" aria-pressed={showNumber} onClick={() => setShowNumber(value => !value)}>{t(showNumber ? 'Hide account number' : 'Show account number')}</button></dd></div>}
        {account.reference && <div><dt>{t("Reference")}</dt><dd>{visible ? account.reference : t("Hidden")}</dd></div>}
        {account.hotline && <div><dt>{t('Customer service hotline')}</dt><dd>{account.hotline}</dd></div>}
      </dl>
      {account.reference && <div className="tracker-actions">
        <button type="button" className="button secondary" aria-pressed={visible} onClick={() => setVisible(value => !value)}>{visible ? t("Hide reference") : t("Show reference")}</button>
        <button type="button" className="button secondary" onClick={async () => {
          if (!account.reference) return
          try {
            await copyText(account.reference)
            setFeedback(t("Reference copied."))
          } catch {
            setVisible(true)
            setFeedback(t("Select and copy the reference above."))
          }
        }}><Clipboard size={17} aria-hidden="true" />{t("Copy reference")}</button>
      </div>}
      {feedback && <p className="fine-print" role="status">{feedback}</p>}
    </section>
  )
}

