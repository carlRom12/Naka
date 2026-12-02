import { normalizeLanguage } from '../localization/language'
import { useLanguage } from '../localization/LanguageProvider'
import { Bell, CalendarDays, Check, ChevronRight, Clock3, Coins, House, Languages, Monitor, PiggyBank, Sun, Vibrate, Wallet } from 'lucide-react'
import { formatPeso } from '../lib/format'
import { currentAppearance, setAppearance } from '../app/appearance'
import { useState, type FormEvent } from 'react'
import { useLocation } from 'react-router'
import type { Household } from '../features/trackers/household'
import { initials } from '../features/trackers/household'

export function HouseholdSettings({ household, saving, onSave }: {
  household: Household; saving: boolean; onSave: (value: Household) => Promise<boolean>
}) {
  const { t } = useLanguage()
  const [appearance, updateAppearance] = useState(currentAppearance)
  const [message, setMessage] = useState('')
  const { hash } = useLocation()
  const [notificationIssue, setNotificationIssue] = useState('')
  const [deviceNotifications, setDeviceNotifications] = useState(Boolean(household.deviceNotifications))
  const [members, setMembers] = useState(household.members.join('\n'))
  const names = [...new Set(members.split('\n').map(name => name.trim()).filter(Boolean))]
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const value = (key: string) => String(fields.get(key) ?? '')
    const updated: Household = {
      name: value('name'), members: names, me: value('me'), reserved: Number(value('reserved')),
      target: value('target') ? Number(value('target')) : undefined, reminderDays: Number(value('lead')),
      startOfWeek: value('week') === 'sunday' ? 'sunday' : 'monday',
      paydayCycle: value('cycle') === '15-30' ? '15-30' : 'manual', haptics: fields.has('haptics'),
      deviceNotifications, language: normalizeLanguage(value('language')), digestTime: value('digest') || '08:00',
    }
    if (await onSave(updated)) setMessage('Preferences updated')
  }
  return <form className="page-stack household-form" onSubmit={save} aria-label={t("Household settings")} onChange={() => setMessage('')}>
    <section className="panel settings-panel" aria-labelledby="household-title">
      <div className="settings-heading"><span className="tracker-icon sage"><House size={21} aria-hidden="true" /></span>
        <div><h2 id="household-title">{household.name || t('Ang inyong tahanan')}</h2><p>{t("Lokal na Bahay · On this device")}</p></div>
      </div>
      {household.members.length > 0 && <div className="household-members-preview"><div className="avatar-stack">{household.members.map(name => <span key={name} className="member-avatar" role="img" aria-label={name}>{initials(name)}</span>)}</div><span>{household.members.length} {t("kasama sa bahay")}</span></div>}
      <details className="settings-disclosure" open={hash === '#household-title' || undefined}>
      <summary><ChevronRight className="settings-chevron" size={16} aria-hidden="true" />{t("Edit household profile")}</summary><div className="form-stack">
        <label className="field">{t("Household name")}<input name="name" maxLength={80} defaultValue={household.name} placeholder={t("Hal. Bahay nila Juan at Maria")} /></label>
        <label className="field">{t("Household members")}<textarea name="members" rows={2} value={members} onChange={event => setMembers(event.target.value)} placeholder={t("One name per line")} /></label>
        <label className="field">{t("Your profile")}<select name="me" defaultValue={household.me}><option value="">{t("Choose your name")}</option>{names.map(name => <option key={name}>{name}</option>)}</select></label>
      </div></details>
    </section>
    <details className="panel settings-panel settings-disclosure savings-disclosure" open={hash === '#savings-title' || undefined}>
      <summary id="savings-title"><ChevronRight className="settings-chevron" size={16} aria-hidden="true" /><PiggyBank size={19} aria-hidden="true" /><span>{t("Auto-tabi · Set aside for bills")}</span>
        <span className="savings-preview"><strong>{formatPeso(household.reserved)}</strong>{household.target !== undefined && <span> / {formatPeso(household.target)} {t('target')}</span>}</span>
      </summary>
      <p className="fine-print">{t("Record money you’ve set aside. NAKA calculates your progress on this device.")}</p>
      <div className="form-grid">
        <label className="field">{t("Amount set aside (₱)")}<input name="reserved" type="number" min={0} max={999999999} step="0.01" defaultValue={household.reserved} /></label>
        <label className="field">{t("Monthly target (₱)")}<input name="target" type="number" min={0} max={999999999} step="0.01" defaultValue={household.target} placeholder={t("Use upcoming estimates")} /></label>
      </div>
    </details>
    <section aria-labelledby="preferences-title">
      <h2 id="preferences-title" className="settings-group-label">{t("Kagustuhan (Preferences)")}</h2>
      <div className="panel settings-list">
        <div className="setting-row"><span className="tracker-icon sage"><Coins size={17} aria-hidden="true" /></span><span>{t("Currency")}</span><span className="status-pill green">₱ PHP</span></div>
        <label className="setting-row"><span className="tracker-icon sage"><Wallet size={17} aria-hidden="true" /></span><span>{t("Payday cycle")}</span><select name="cycle" defaultValue={household.paydayCycle}><option value="manual">{t("Manual date")}</option><option value="15-30">{t("Quincena · 15 & 30")}</option></select></label>
        <label className="setting-row"><span className="tracker-icon sage"><Languages size={17} aria-hidden="true" /></span><span>{t("Language")}</span><select name="language" defaultValue={normalizeLanguage(household.language)}>
          <option value="taglish">Taglish</option><option value="en" lang="en">English</option><option value="tl" lang="tl">Tagalog</option>
        </select></label>
        <label className="setting-row"><span className="tracker-icon sage"><Monitor size={17} aria-hidden="true" /></span><span>{t('Appearance')}</span>
          <select value={appearance} onChange={event => updateAppearance(setAppearance(event.target.value))}>
            <option value="system">{t('System')}</option><option value="light">{t('Light')}</option><option value="dark">{t('Dark')}</option>
          </select>
        </label>
        <label className="setting-row"><span className="tracker-icon sage"><CalendarDays size={17} aria-hidden="true" /></span><span>{t("Start of week")}</span><select name="week" defaultValue={household.startOfWeek}><option value="monday">{t("Lunes")}</option><option value="sunday">{t("Linggo")}</option></select></label>
      </div>
    </section>
    <section aria-labelledby="reminder-settings-title">
      <h2 id="reminder-settings-title" className="settings-group-label">{t("Mga Paalala (Reminders)")}</h2>
      <div className="panel settings-list">
        <label className="setting-row toggle-row"><span className="tracker-icon sage"><Bell size={17} aria-hidden="true" /></span><span>{t("Device notifications")}</span><input type="checkbox" role="switch" checked={deviceNotifications} onChange={async event => {
          setNotificationIssue('')
          if (!event.target.checked) { setDeviceNotifications(false); return }
          if (typeof Notification === 'undefined') { setNotificationIssue('This browser does not support device notifications. In-app reminders are available.'); return }
          try {
            const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission()
            setDeviceNotifications(permission === 'granted')
            if (permission !== 'granted') setNotificationIssue('Notifications were not allowed. You can still see reminders in NAKA.')
          } catch { setNotificationIssue('Device notifications could not be enabled. Check your browser settings.') }
        }} /></label>
        <label className="setting-row"><span className="tracker-icon sage"><Clock3 size={17} aria-hidden="true" /></span><span>{t("Reminder lead time (days)")}</span><input name="lead" type="number" step={1} min={0} max={30} required defaultValue={household.reminderDays} /></label>
        <label className="setting-row"><span className="tracker-icon sage"><Sun size={17} aria-hidden="true" /></span><span>{t("Daily digest time (Manila)")}</span><input type="time" name="digest" defaultValue={household.digestTime ?? '08:00'} required /></label>
        {notificationIssue && <p className="fine-print settings-list-foot" role="status">{t(notificationIssue)}</p>}
        <label className="setting-row toggle-row"><span className="tracker-icon sage"><Vibrate size={17} aria-hidden="true" /></span><span>{t("Haptics after completion")}</span><input type="checkbox" name="haptics" role="switch" defaultChecked={household.haptics} /></label>
        <p className="fine-print settings-list-foot">{t("Due-date reminders appear in NAKA when it’s open. Vibration depends on your device.")}</p>
      </div>
      <div className="settings-actions household-save"><button type="submit" className="button primary" disabled={saving}>{message && <Check size={17} aria-hidden="true" />}{t("Save household settings")}</button></div>
      {message && <p className="settings-success" role="status"><Check size={17} aria-hidden="true" />{t(message)}</p>}
    </section>
  </form>
}

