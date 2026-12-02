import { useLanguage } from '../localization/LanguageProvider'
import { Archive, CalendarDays, Check, Database, Download, Globe2, LayoutGrid, Shield, Smartphone, Upload } from 'lucide-react'
import { setAppearance } from '../app/appearance'
import { useLayoutEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { PageHeading, TrackerCard } from '../components/PrototypeUI'
import type { Activity, Tracker } from '../features/trackers/model'
import type { Household } from '../features/trackers/household'
import { exportLedger } from '../features/trackers/ledger'
import { HouseholdSettings } from '../components/HouseholdSettings'
import { copyText } from '../features/trackers/convenience'
import { isSampleTracker } from '../demo/data'
import type { ImportSummary } from '../lib/database/backup'

export function Settings({ trackers, activity, today, payday, household, saving, installed, install, onHousehold, onResetAll, onPayday, onLoadSamples, onResetSamples, onExport, onImport }: {
  trackers: Tracker[]; activity: Activity[]; today: string; saving: boolean; installed: boolean; install?: () => Promise<void>
  household: Household
  onHousehold: (value: Household) => Promise<boolean>
  onResetAll: () => Promise<boolean>
  payday?: string
  onPayday: (date?: string) => Promise<boolean>
  onLoadSamples: () => Promise<ImportSummary | undefined>
  onResetSamples: () => Promise<Pick<ImportSummary, 'trackers' | 'completions'> | undefined>
  onExport: () => Promise<string>
  onImport: (source: string) => Promise<ImportSummary>
}) {
  const { t } = useLanguage()
  const archived = trackers.filter(tracker => tracker.archived)
  const [sampleMessage, setSampleMessage] = useState('')
  const [backupMessage, setBackupMessage] = useState<{ text: string; error?: boolean }>()
  const [backupBusy, setBackupBusy] = useState(false)
  const [importSummary, setImportSummary] = useState('')
  const importDialog = useRef<HTMLDialogElement>(null)
  const [installError, setInstallError] = useState(false)
  const [paydayMessage, setPaydayMessage] = useState('')
  const resetDialog = useRef<HTMLDialogElement>(null)
  const resetAllDialog = useRef<HTMLDialogElement>(null)
  const [resetAllMessage, setResetAllMessage] = useState('')
  const [resetText, setResetText] = useState('')
  const [resetError, setResetError] = useState(false)
  const [householdReset, setHouseholdReset] = useState(0)
  const [feedbackNotice, setFeedbackNotice] = useState('')
  const feedbackTemplate = [t('NAKA feedback'), t('What were you trying to do?'), t('What happened?'), t('What did you expect?'), t('Device and browser:')].join('\n')
  const loadSamplesButton = useRef<HTMLButtonElement>(null)
  const restoreSampleFocus = useRef(false)

  useLayoutEffect(() => {
    if (!saving && !backupBusy && restoreSampleFocus.current) {
      restoreSampleFocus.current = false
      loadSamplesButton.current?.focus()
    }
  }, [saving, backupBusy, sampleMessage])

  async function updatePayday(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const date = String(new FormData(event.currentTarget).get('payday'))
    if (await onPayday(date)) setPaydayMessage(t("Payday saved."))
  }

  async function download() {
    setBackupBusy(true)
    setBackupMessage(undefined)
    try {
      const source = await onExport()
      const url = URL.createObjectURL(new Blob([source], { type: 'application/json' }))
      const link = document.createElement('a')
      link.href = url
      link.download = `naka-backup-${today}.json`
      document.body.append(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      if (household.haptics) navigator.vibrate?.(10)
      setBackupMessage({ text: 'Backup download started.' })
    } catch {
      setBackupMessage({ text: 'Couldn’t export a backup. Try again.', error: true })
    } finally {
      setBackupBusy(false)
    }
  }

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return
    setBackupBusy(true)
    setBackupMessage(undefined)
    try {
      const result = await onImport(await file.text())
      const count = (number: number, label: string) => t(`{count} ${label}${number === 1 ? '' : 's'}`, { count: number })
      setImportSummary(t('Imported {trackers} and {completions}. Updated {schedules}. Skipped {records} ({duplicates}, {conflicts}).', {
        trackers: count(result.trackers, 'tracker'), completions: count(result.completions, 'completion'),
        schedules: count(result.updated, 'schedule'), records: count(result.skipped, 'record'),
        duplicates: count(result.duplicates, 'duplicate completion'), conflicts: count(result.conflicts, 'conflict'),
      }))
      importDialog.current?.showModal()
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Couldn’t import this backup.'
      const field = /^Invalid NAKA backup field: (.+)\.$/.exec(message)?.[1]
      setBackupMessage({ text: field ? t('Invalid NAKA backup field: {field}.', { field }) : t(message), error: true })
    } finally {
      setBackupBusy(false)
    }
  }

  return (
    <div className="narrow-page settings-page">
      <p className="screen-eyebrow">{t("Konfigurasyon")}</p>
      <PageHeading title={t("Mga Setting")} description={t("Mga setting at lokal na datos ng inyong bahay.")} />
      <div className="page-stack">
        <HouseholdSettings key={householdReset} household={household} saving={saving} onSave={onHousehold} />
        <section className="panel settings-panel settings-privacy" aria-labelledby="backup-title">
          <div className="settings-heading">
            <span className="tracker-icon amber"><Database size={20} aria-hidden="true" /></span>
            <div><h2 id="backup-title">{t("Backup and restore")}</h2><p>{t("Export trackers and history as JSON. Import keeps local edits and updates schedules when matching completions are found.")}</p></div>
          </div>
          <div className="settings-actions backup-actions">
            <button type="button" className="button primary" disabled={backupBusy || saving} onClick={download}><Download size={17} aria-hidden="true" />{t("Export JSON")}</button>
            <label className="button secondary file-button">
              <input type="file" accept=".json,application/json" aria-label={t("Import JSON")} disabled={backupBusy || saving} onChange={importFile} />
              <Upload size={17} aria-hidden="true" />{t("Import JSON")}
            </label>
            <button type="button" className="button secondary" disabled={backupBusy || saving} onClick={() => {
              exportLedger(activity, today)
              if (household.haptics) navigator.vibrate?.(10)
            }}>{t("Export CSV")}</button>
          </div>
          <p className="fine-print">{t("Backups include amounts, notes, and saved account references. Keep the file somewhere private.")}</p>
          {backupMessage && <p className={backupMessage.error ? 'field-error' : 'fine-print'} role={backupMessage.error ? 'alert' : 'status'}>{t(backupMessage.text)}</p>}
          <dialog ref={importDialog} className="panel settings-panel sample-dialog" aria-labelledby="import-result-title" aria-describedby="import-result-detail">
            <h2 id="import-result-title"><Check size={19} aria-hidden="true" />{t('Import complete')}</h2>
            <p id="import-result-detail">{importSummary}</p>
            <button className="button primary" type="button" onClick={() => importDialog.current?.close()}>{t('Done')}</button>
          </dialog>
        </section>
        <section className="panel settings-panel" aria-labelledby="install-title">
          <div className="settings-heading">
            <span className="tracker-icon sage"><Smartphone size={20} aria-hidden="true" /></span>
            <div><h2 id="install-title">{t("Install NAKA")}</h2><p>{installed ? t("NAKA is installed on this device.") : t("Open NAKA from your home screen. Once loaded, it can reopen offline.")}</p></div>
          </div>
          {install && !installed ? <button className="button primary" type="button" onClick={async () => {
            setInstallError(false)
            try { await install() } catch { setInstallError(true) }
          }}>{t("Install app")}</button> : !installed && <p className="fine-print install-instructions">{t("Look for Install app or Add to Home Screen in your browser menu. In Safari on iPhone, use Share → Add to Home Screen.")}</p>}
          {installError && <p className="field-error" role="alert">{t("The install prompt couldn’t open. Try the browser menu.")}</p>}
        </section>
        {household.paydayCycle === 'manual' && <section className="panel settings-panel" aria-labelledby="payday-title">
          <div className="settings-heading">
            <span className="tracker-icon amber"><CalendarDays size={20} aria-hidden="true" /></span>
            <div><h2 id="payday-title">{t("Payday forecast")}</h2><p>{t("Set a date to see estimates for overdue trackers and those due through payday on Ngayon.")}</p></div>
          </div>
          <form className="form-stack" onSubmit={updatePayday}>
            <label className="field">{t("Next payday")}
              <input key={payday ?? ''} name="payday" type="date" min={today} max="9999-12-31" defaultValue={payday} required />
            </label>
            <div className="settings-actions">
              <button className="button primary" type="submit" disabled={saving}>{t("Save payday")}</button>
              {payday && <button className="button secondary" type="button" disabled={saving} onClick={async () => {
                if (await onPayday()) setPaydayMessage(t("Payday forecast turned off."))
              }}>{t("Turn off forecast")}</button>}
            </div>
          </form>
          {paydayMessage && <p className="fine-print" role="status">{t(paydayMessage)}</p>}
        </section>}
        <section className="panel settings-panel" aria-labelledby="regional-title">
          <div className="settings-heading">
            <span className="tracker-icon sage"><Globe2 size={20} aria-hidden="true" /></span>
            <div><h2 id="regional-title">{t("Regional preferences")}</h2><p>{t("Used for dates and estimated amounts.")}</p></div>
          </div>
          <dl className="settings-data">
            <div><dt>{t("Time zone")}</dt><dd>Asia/Manila</dd></div>
            <div><dt>{t("Currency")}</dt><dd>{t("Philippine peso (PHP)")}</dd></div>
          </dl>
        </section>
        <section className="panel settings-panel" aria-labelledby="archive-title">
          <div className="settings-heading">
            <span className="tracker-icon sage"><Archive size={20} aria-hidden="true" /></span>
            <div><h2 id="archive-title">{t("Archived trackers")}</h2><p>{archived.length ? t("Open a tracker to restore it.") : t("No archived trackers yet.")}</p></div>
          </div>
          {archived.length > 0 && <div className="tracker-list">
            {archived.map(tracker => <TrackerCard key={tracker.id} tracker={tracker} today={today} from="/settings" />)}
          </div>}
        </section>
        <section className="panel settings-panel" aria-labelledby="privacy-title">
          <div className="settings-heading">
            <span className="tracker-icon sage"><Shield size={20} aria-hidden="true" /></span>
            <div><h2 id="privacy-title">{t("Privacy on this device")}</h2><p>{t("NAKA uses browser storage for your trackers, history, and preferences. It has no account, cloud sync, or in-app analytics.")}</p></div>
          </div>
          <ul className="privacy-list">
            <li>{t("Anyone with access to this browser profile may be able to read its stored data. Keep passwords, PINs, and card details out of trackers.")}</li>
            <li>{t("JSON backups can include account references and notes in readable text. Clearing this site’s browser data can erase your household. Export a backup first if you want to keep it.")}</li>
            <li>{t("Status sharing sends only the previewed message to the app you choose or to your clipboard.")}</li>
          </ul>
        </section>
        <section className="panel settings-panel" aria-labelledby="demo-title">
          <div className="settings-heading">
            <span className="tracker-icon amber"><LayoutGrid size={20} aria-hidden="true" /></span>
            <div><h2 id="demo-title">{t("Sample data")}</h2><p>{t("Add example trackers and history to explore NAKA.")}</p></div>
          </div>
          <div className="settings-actions">
            <button ref={loadSamplesButton} type="button" className="button secondary" disabled={saving || backupBusy} onClick={async () => {
              setSampleMessage('')
              const result = await onLoadSamples()
              if (result) setSampleMessage(result.trackers || result.completions ? t("Sample data loaded.") : t("Sample data is already present."))
            }}>{t("Load sample data")}</button>
            {trackers.some(({ id }) => isSampleTracker(id)) && <button type="button" className="button secondary" disabled={saving || backupBusy}
              onClick={() => resetDialog.current?.showModal()}>{t("Reset sample data")}</button>}
          </div>
          <dialog ref={resetDialog} className="panel settings-panel sample-dialog" aria-labelledby="sample-reset-title" aria-describedby="sample-reset-description"
            onCancel={event => { if (saving) event.preventDefault() }}>
            <h2 id="sample-reset-title">{t("Reset sample data?")}</h2>
            <p id="sample-reset-description">{t("This removes the built-in samples, including edits and completions on those trackers. Trackers you created and your payday preference stay on this device.")}</p>
            <div className="settings-actions">
              <button type="button" className="button secondary" disabled={saving} onClick={() => resetDialog.current?.close()}>{t("Cancel")}</button>
              <button type="button" className="button primary" disabled={saving} onClick={async () => {
                setSampleMessage('')
                const result = await onResetSamples()
                resetDialog.current?.close()
                if (result) {
                  restoreSampleFocus.current = true
                  setSampleMessage(t("Sample data reset."))
                }
              }}>{t("Remove samples")}</button>
            </div>
          </dialog>
          {sampleMessage && <p className="fine-print" role="status">{t(sampleMessage)}</p>}
        </section>
        <section className="panel settings-panel settings-about" aria-labelledby="about-title">
          <div className="settings-heading"><img src="/icons/naka-192.png" alt="" width={44} height={44} /><div><h2 id="about-title">NAKA</h2><p>{t("Your home, in good hands.")}</p></div></div>
          <div className="settings-actions">
            <a href="#privacy-title" className="button secondary">{t("Privacy information")}</a>
            <button type="button" className="button secondary" onClick={async () => {
              try { await copyText(feedbackTemplate); setFeedbackNotice(t("Feedback template copied. Paste it where you want to share feedback.")) }
              catch { setFeedbackNotice('Copy the feedback template below.') }
            }}>{t("Copy feedback template")}</button>
          </div>
          {feedbackNotice && <p role="status" className="fine-print">{t(feedbackNotice)}</p>}
          {feedbackNotice === 'Copy the feedback template below.' && <label className="field">{t("Feedback template")}<textarea readOnly value={feedbackTemplate} rows={5} /></label>}
        </section>
        <section className="panel settings-panel danger-zone" aria-labelledby="reset-all-title">
          <div className="settings-heading"><div><h2 id="reset-all-title">{t("I-reset ang datos")}</h2><p>{t("Remove the trackers, history, and preferences stored on this device. Export a JSON backup first if you want to keep tracker records.")}</p></div></div>
          <button type="button" className="button danger-button" disabled={saving || backupBusy} onClick={() => {
            setResetText('')
            setResetError(false)
            resetAllDialog.current?.showModal()
          }}>{t("I-reset ang Lahat ng Datos")}</button>
          <dialog ref={resetAllDialog} className="panel settings-panel sample-dialog" aria-labelledby="confirm-all-title" onCancel={event => { if (saving) event.preventDefault() }}>
            <h2 id="confirm-all-title">{t("Are you sure you want to reset all data?")}</h2>
            <p>{t("This permanently removes this device’s NAKA data. Exported files stay where you saved them.")}</p>
            <form className="form-stack" onSubmit={async event => {
              event.preventDefault()
              if (resetText !== 'RESET' || saving || backupBusy) return
              setResetError(false)
              if (!await onResetAll()) {
                setResetError(true)
                return
              }
              resetAllDialog.current?.close()
              setAppearance('system')
              setSampleMessage('')
              setPaydayMessage('')
              setFeedbackNotice('')
              setBackupMessage(undefined)
              setImportSummary('')
              setResetAllMessage('Local data reset.')
              setHouseholdReset(value => value + 1)
            }}>
            <label className="field">{t('Type RESET to confirm erasing all trackers and local history.')}
              <input value={resetText} onChange={event => setResetText(event.target.value)} autoComplete="off" spellCheck={false} disabled={saving} />
            </label>
            {resetError && <p className="field-error" role="alert">{t('Couldn’t erase local data. Try again.')}</p>}
            <div className="settings-actions">
              <button type="button" className="button secondary" disabled={saving} onClick={() => resetAllDialog.current?.close()}>{t("Cancel")}</button>
              <button type="submit" className="button danger-button" disabled={saving || backupBusy || resetText !== 'RESET'}>{t("Confirm erase")}</button>
            </div>
            </form>
          </dialog>
          {resetAllMessage && <p role="status" className="fine-print">{t(resetAllMessage)}</p>}
        </section>
      </div>
    </div>
  )
}

