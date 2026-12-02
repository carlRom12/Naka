import { translate } from '../localization/translate'
import { LanguageProvider } from '../localization/LanguageProvider'
import { normalizeLanguage } from '../localization/language'
import { ArrowLeft, Bell, CalendarCheck, CalendarDays, Check, History as HistoryIcon, Plus, Settings as SettingsIcon, UserRound, WifiOff } from 'lucide-react'
import { formatPeso } from '../lib/format'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { SplashScreen } from './SplashScreen'
import { Link, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router'
import { PageHeading } from '../components/PrototypeUI'
import { removeSampleData, seedDemo } from '../demo/data'
import { snoozeUntil } from '../features/trackers/convenience'
import { defaultHousehold, digestDue, initials, resolvePayday, trackerReminderReady } from '../features/trackers/household'
import { completeTracker, createTracker, dueDate, isBillCategory, reviseCompletion, setArchived, setSnooze, undoCompletion, updateTracker, type Tracker, type TrackerDraft } from '../features/trackers/model'
import { database, type NakaDatabase } from '../lib/database/database'
import { daysBetween, manilaToday, startOfCalendarWeek } from '../lib/date/calendar'
import { TrackerForm } from '../pages/AddTracker'
import { Dashboard } from '../pages/Dashboard'
import { History } from '../pages/History'
import { Settings } from '../pages/Settings'
import { Timeline } from '../pages/Timeline'
import { EditTrackerPage, TrackerDetails } from '../pages/TrackerDetails'
import { useAppAvailability } from './useAppAvailability'
import { useManilaClock } from './useManilaToday'
import { useTrackingStorage } from './useTrackingStorage'

const destinations = [
  { path: '/', title: 'Ngayon', icon: CalendarCheck },
  { path: '/timeline', title: 'Timeline', icon: CalendarDays },
  { path: '/add', title: 'Magdagdag', icon: Plus },
  { path: '/history', title: 'History', icon: HistoryIcon },
  { path: '/settings', title: 'Settings', icon: SettingsIcon },
]

export function App({ db = database, launchSplash = false }: { db?: NakaDatabase; launchSplash?: boolean }) {
  const { today, now } = useManilaClock()
  const storage = useTrackingStorage(db)
  const { offline, installed, install } = useAppAvailability()
  const [operationError, setOperationError] = useState('')
  const [saving, setSaving] = useState(false)
  const [addConfirmed, setAddConfirmed] = useState(false)
  const [checkoff, setCheckoff] = useState<{ id: string; tracker: Tracker; amount?: number; dashboard: boolean }>()
  const [restored, setRestored] = useState<{ trackerId: string; completionId: string }>()
  const [undoEngaged, setUndoEngaged] = useState(false)
  const busy = useRef(false)
  const main = useRef<HTMLElement>(null)
  const { pathname, search, hash, state } = useLocation()
  const lastPath = useRef(pathname)
  const [showSplash, setShowSplash] = useState(() => launchSplash && pathname === '/')
  const dismissSplash = useCallback(() => setShowSplash(false), [])
  const navigate = useNavigate()

  useLayoutEffect(() => {
    if (lastPath.current === pathname) return
    lastPath.current = pathname
    setOperationError('')
    main.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [pathname])

  const data = storage.state
  useEffect(() => {
    if (storage.error || pathname !== '/') dismissSplash()
  }, [storage.error, pathname, dismissSplash])
  const household = data?.household ?? defaultHousehold
  const language = normalizeLanguage(household.language)
  const t = (source: string) => translate(language, source)

  useEffect(() => {
    document.documentElement.lang = language === 'en' ? 'en' : 'tl'
  }, [language])

  async function persist<Result>(label: string, run: () => Promise<Result>) {
    if (busy.current) return
    busy.current = true
    setSaving(true)
    setOperationError('')
    try {
      return await run()
    } catch (error) {
      setOperationError(error instanceof RangeError ? t(error.message) : translate(language, 'Couldn’t {action}. Check that this browser allows local storage and try again.', { action: label }))
    } finally {
      busy.current = false
      setSaving(false)
    }
  }

  async function addTracker(draft: TrackerDraft) {
    await persist(t("save the tracker"), async () => {
      const creationDay = manilaToday()
      const tracker = createTracker(draft, crypto.randomUUID(), creationDay)
      await db.update(current => ({ ...current, trackers: [...current.trackers, tracker] }))
      await storage.refresh()
      if (lastPath.current !== '/add') return
      setAddConfirmed(true)
      if (household.haptics) navigator.vibrate?.(15)
      if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        await new Promise<void>(resolve => window.setTimeout(resolve, 200))
      }
      setAddConfirmed(false)
      if (lastPath.current !== '/add') return
      const date = dueDate(tracker)
      const offset = daysBetween(startOfCalendarWeek(creationDay, household.startOfWeek), date)
      const fromTimeline = typeof state?.from === 'string' && /^\/timeline(?:\?.*)?$/.test(state.from)
      const destination = fromTimeline && offset >= 0 ? `/timeline?week=${Math.floor(offset / 7)}&day=${date}` : '/'
      navigate(destination, { state: { createdId: tracker.id }, replace: true })
    })
  }

  const payday = resolvePayday(today, household, data?.payday)
  const isEntry = pathname === '/add'
  const created = (pathname === '/' || pathname === '/timeline') && typeof state?.createdId === 'string'
    ? data?.trackers.find(tracker => tracker.id === state.createdId && !tracker.archived) : undefined
  const reminders = data?.trackers.filter(tracker => trackerReminderReady(tracker, today, now, household.reminderDays)).length ?? 0

  useEffect(() => {
    if (!checkoff?.dashboard || undoEngaged || saving) return
    const timer = window.setTimeout(() => setCheckoff(current => current?.id === checkoff.id ? undefined : current), 5000)
    return () => window.clearTimeout(timer)
  }, [checkoff, undoEngaged, saving])

  useLayoutEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView?.({ block: 'start' })
  }, [hash, pathname, Boolean(data)])

  useEffect(() => {
    if (!household.deviceNotifications || !reminders || typeof Notification === 'undefined' ||
      Notification.permission !== 'granted' || !digestDue(now, household.digestTime ?? '08:00')) return
    void (async () => {
      try {
        const registration = await navigator.serviceWorker?.getRegistration()
        if (!await db.claimDigest(today)) return
        const body = translate(language, reminders === 1 ? '{count} tracker needs your attention. Open NAKA to review.' : '{count} trackers need your attention. Open NAKA to review.', { count: reminders })
        const title = translate(language, 'NAKA · Paalala sa bahay')
        if (registration) await registration.showNotification(title, { body, icon: '/icons/naka-192.png', tag: 'naka-digest' })
        else new Notification(title, { body, icon: '/icons/naka-192.png', tag: 'naka-digest' })
      } catch {
        // In-app reminders remain available if the browser cannot show the digest.
      }
    })()
  }, [db, today, now, reminders, household.deviceNotifications, household.digestTime, language])

  async function recordCompletion(tracker: Tracker, quick = false, amount?: number) {
    const instant = new Date()
    const id = crypto.randomUUID()
    const saved = await persist(t("record the completion"), () => db.update(current => completeTracker(current, tracker, id, instant, amount)))
    if (saved && household.haptics) navigator.vibrate?.(pathname === '/' ? 10 : 35)
    if (saved && quick) {
      setUndoEngaged(false)
      setCheckoff({ id, tracker, amount, dashboard: pathname === '/' })
    }
    return Boolean(saved)
  }

  async function undoCheckoff() {
    if (!checkoff) return
    const undone = await persist(t("undo the completion"), () => db.update(current => undoCompletion(current, checkoff.tracker.id, checkoff.id)))
    if (undone) setRestored({ trackerId: checkoff.tracker.id, completionId: checkoff.id })
    if (undone !== undefined) setCheckoff(undefined)
  }

  if (showSplash && pathname === '/' && !storage.error) {
    return <LanguageProvider language={language}><SplashScreen ready={Boolean(data)} onDismiss={dismissSplash} /></LanguageProvider>
  }

  return (
    <LanguageProvider language={language}>
      <a className="skip-link" href="#main-content">{t("Skip to content")}</a>
      <header className={`app-rail${isEntry ? ' entry-rail' : ''}`}>
        {isEntry ? <Link to={typeof state?.from === 'string' && /^\/timeline(?:\?.*)?$/.test(state.from) ? state.from : '/'} className="entry-back"><ArrowLeft size={20} aria-hidden="true" />{t("Add Entry")}</Link> :
          <div className="brand-group">
            <Link to="/" aria-label={t("NAKA home")} className="brand"><img src="/icons/naka-192.png" alt="" width={32} height={32} />NAKA</Link>
            <span className="household-tag"><i aria-hidden="true" />{household.name || t('Bahay')}</span>
          </div>}
        {offline && <span className="demo-tag" role="status"><WifiOff size={16} aria-hidden="true" />{t("Offline")}</span>}
        <div className="header-actions">
          {!isEntry && <Link to="/?reminders=1#reminders-title" className="header-bell" aria-label={reminders ? translate(language, 'Reminders ({count} ready)', { count: reminders }) : t("Reminders")}>
            <Bell size={22} aria-hidden="true" />{reminders > 0 && <i aria-hidden="true" />}
          </Link>}
          <Link to="/settings#household-title" className="header-avatar" aria-label={t("Household profile")}>
            {household.me ? initials(household.me) : <UserRound size={19} aria-hidden="true" />}
          </Link>
        </div>
        {!isEntry && <nav aria-label={t("Main navigation")} className="shell-nav motion-nav">
          {destinations.map(({ path, title, icon: Icon }) => (
            <NavLink key={path} to={path} end={path === '/'} className={path === '/add' ? 'nav-item nav-add' : 'nav-item'}
              onClick={path === '/add' && household.haptics ? () => navigator.vibrate?.(15) : undefined}>
              <span className="nav-icon"><Icon size={20} aria-hidden="true" /></span><span>{t(title)}</span>
            </NavLink>
          ))}
        </nav>}
      </header>
      <main id="main-content" ref={main} tabIndex={-1} className={`shell-main${isEntry ? ' entry-main' : pathname === '/' ? ' dashboard-main' : ''}`}>
        {operationError && <p className="storage-message field-error" role="alert">{operationError}</p>}
        {created && <div className="tracker-added-notice narrow-page">
          <p role="status"><Check size={17} aria-hidden="true" />{t('Tracker added.')}</p>
          <Link to={`/trackers/${created.id}`} state={{ from: pathname + search }}>{t('View tracker')}</Link>
        </div>}
        {storage.error ? <section className="panel settings-panel" aria-labelledby="storage-error">
          <h1 id="storage-error">{t("Couldn’t open your household")}</h1>
          <p>{t("Check that this browser allows local storage or close older NAKA tabs and try again.")}</p>
          <button className="button secondary" type="button" onClick={storage.retry}>{t("Try again")}</button>
        </section> : !data ? <p className="storage-message fine-print" role="status">{t("Opening your household…")}</p> :
          <Routes>
            <Route path="/" element={<Dashboard {...data} today={today} now={now} payday={payday} household={household}
              saving={saving} restored={restored} createdId={created?.id} onComplete={(tracker, amount) => recordCompletion(tracker, true, amount)} />} />
            <Route path="/timeline" element={<Timeline trackers={data.trackers} today={today} household={household} payday={payday}
              activity={data.activity} saving={saving} createdId={created?.id} onComplete={tracker => void recordCompletion(tracker, true)} />} />
            <Route path="/add" element={<TrackerForm today={today} saving={saving} saved={addConfirmed} members={household.members} onSave={addTracker} />} />
            <Route path="/history" element={<History activity={data.activity} today={today} currentTrackers={data.trackers} target={household.target} haptics={household.haptics} />} />
            <Route path="/settings" element={<Settings trackers={data.trackers} activity={data.activity} today={today} payday={data.payday} household={household}
              saving={saving} installed={installed} install={install}
              onHousehold={async value => Boolean(await persist(t("save household settings"), async () => { await db.saveHousehold(value); await storage.refresh(); return true }))}
              onResetAll={async () => Boolean(await persist(t("reset local data"), async () => { await db.clearHousehold(); await storage.refresh(); setCheckoff(undefined); return true }))}
              onPayday={async date => Boolean(await persist(t("save the forecast preference"), async () => {
                if (date && date < manilaToday()) throw new RangeError(t("Choose today or a future payday."))
                await db.savePayday(date)
                return true
              }))}
              onLoadSamples={() => persist(t("load sample data"), async () => {
                const { mergeBackup } = await import('../lib/database/backup')
                const samples = seedDemo(manilaToday())
                return db.change(current => mergeBackup(current, samples))
              })}
              onResetSamples={() => persist(t("reset sample data"), () => db.change(removeSampleData))}
              onExport={async () => {
                const { serializeBackup } = await import('../lib/database/backup')
                const snapshot = await db.read()
                return serializeBackup(snapshot)
              }}
              onImport={async source => {
                const { mergeBackup, parseBackup } = await import('../lib/database/backup')
                const incoming = parseBackup(source)
                return db.change(current => mergeBackup(current, incoming))
              }} />} />
            <Route path="/trackers/:id/edit" element={<EditTrackerPage trackers={data.trackers} today={today} saving={saving} members={household.members}
              onSave={async (tracker, draft) => Boolean(await persist(t("save changes"), async () => {
                const updated = await db.update(current => updateTracker(current, tracker.id, draft, manilaToday(), tracker))
                await storage.refresh()
                return updated
              }))} />} />
            <Route path="/trackers/:id" element={<TrackerDetails {...data} today={today} now={now} saving={saving}
              onComplete={tracker => recordCompletion(tracker)}
              onUndo={async (id, completionId) => Boolean(await persist(t("undo the completion"), () => db.update(current => undoCompletion(current, id, completionId))))}
              onSnooze={async (id, duration) => Boolean(await persist(t("update the reminder"), () => {
                const until = duration ? snoozeUntil(new Date(), duration) : undefined
                return db.update(current => setSnooze(current, id, until))
              }))}
              onRevise={async (id, details) => Boolean(await persist(t("save completion details"), () => db.update(current => reviseCompletion(current, id, details, manilaToday()))))}
              onArchive={async (id, archived) => Boolean(await persist(t("update the archive"), () => db.update(current => setArchived(current, id, archived))))} />} />
            <Route path="*" element={<div className="narrow-page">
              <PageHeading title={t("Page not found")} description={t("This page isn’t available in NAKA.")} />
              <Link className="button secondary" to="/">{t("Back to Ngayon")}</Link>
            </div>} />
          </Routes>}
      </main>
      {(pathname === '/' || pathname === '/timeline') && checkoff && <aside key={checkoff.id} className="undo-snackbar" aria-label={t("Completion")}
        onFocus={() => setUndoEngaged(true)} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setUndoEngaged(false) }}>
        <span role="status"><Check size={19} aria-hidden="true" /> <span className="undo-message">{isBillCategory(checkoff.tracker.category) ? t("Nabayaran na ang") : t("Natapos na ang")} {checkoff.tracker.name}{checkoff.amount !== undefined && ` (${formatPeso(checkoff.amount, true)})`}</span></span>
        <div className="undo-actions">
          <Link to={`/trackers/${checkoff.tracker.id}#completion-editor`} state={{ from: pathname + search, completionId: checkoff.id }}>{t("Edit actual")}</Link>
          <button type="button" disabled={saving} onClick={() => void undoCheckoff()}>{t("I-undo")}</button>
        </div>
      </aside>}
    </LanguageProvider>
  )
}

