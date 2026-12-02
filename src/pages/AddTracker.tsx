import { useLanguage } from '../localization/LanguageProvider'
import { Bell, CalendarDays, Check, ChevronRight, Droplet, House, ListChecks, LoaderCircle, LockKeyhole, Plus, ReceiptText, RotateCw, ShoppingBasket, SlidersHorizontal, Wifi, Wrench, X, Zap } from 'lucide-react'
import { useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { PageHeading } from '../components/PrototypeUI'
import { accountFieldLimits, categories, dueDate, isBillCategory, minTrackingDate, validateDraft, type Category, type Repeat, type Tracker, type TrackerDraft } from '../features/trackers/model'
import { presets } from '../features/trackers/presets'
import { isCalendarDate } from '../lib/date/calendar'
import { initials } from '../features/trackers/household'

const shortcuts = [
  { category: 'Bills', label: 'Bills', icon: ReceiptText },
  { category: 'Maintenance', label: 'Upkeep', icon: Wrench },
  { category: 'Household', label: 'Refill', icon: ShoppingBasket },
  { category: 'Subscriptions', label: 'Subscriptions', icon: Wifi },
  { category: 'Chores', label: 'Chores', icon: House },
] as const

export function TrackerForm({ today, initial, saving, saved = false, members = [], onSave }: {
  today: string; initial?: Tracker; saving: boolean; saved?: boolean; members?: string[]; onSave: (draft: TrackerDraft) => void | Promise<void>
}) {
  const { t } = useLanguage()
  const fixed = initial?.schedule.mode === 'fixed' ? initial.schedule : undefined
  const { state } = useLocation()
  const [search] = useSearchParams()
  const suggestedDate = search.get('date') ?? ''
  const cycle = initial?.schedule.mode === 'cycle' ? initial.schedule : undefined
  const [mode, setMode] = useState<'fixed' | 'cycle'>(initial?.schedule.mode ?? 'fixed')
  const [name, setName] = useState(initial?.name ?? '')
  const [category, setCategory] = useState<Category>(initial?.category ?? 'Bills')
  const [repeat, setRepeat] = useState<Repeat['kind'] | ''>(fixed?.repeat.kind ?? 'monthly')
  const [due, setDue] = useState(() => fixed ? dueDate({ schedule: fixed }) :
    !initial && suggestedDate >= minTrackingDate && isCalendarDate(suggestedDate) ? suggestedDate : '')
  const [repeatDays, setRepeatDays] = useState(fixed?.repeat.kind === 'custom' ? String(fixed.repeat.days) : '')
  const [lastDone, setLastDone] = useState(cycle?.lastDone ?? '')
  const [interval, setIntervalDays] = useState(cycle ? String(cycle.interval) : '')
  const [error, setError] = useState('')
  const [presetSelection, setPresetSelection] = useState('')
  const [presetPulse, setPresetPulse] = useState(0)
  const [nameShake, setNameShake] = useState(false)
  const missingName = error === 'Enter a tracker name.'
  const nameInput = useRef<HTMLInputElement>(null)
  const dateInput = useRef<HTMLInputElement>(null)
  const [assignee, setAssignee] = useState(initial?.assignee ?? '')
  const assignees = [...new Set([...members, ...(initial?.assignee ? [initial.assignee] : [])])]

  useLayoutEffect(() => {
    if (presetPulse) dateInput.current?.focus()
  }, [presetPulse])

  function applyPreset(presetName: string, quick = false) {
    setPresetSelection(presetName)
    const preset = presets.find(item => item.name === presetName)
    if (!preset) return
    setName(quick ? t(preset.name) : preset.name)
    setCategory(preset.category)
    setMode(preset.mode)
    setRepeat(quick ? 'monthly' : '')
    setError('')
    if (quick) setPresetPulse(value => value + 1)
  }

  function flagMissingName() {
    setError('Enter a tracker name.')
    setNameShake(true)
    nameInput.current?.focus()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const fields = new FormData(event.currentTarget)
    const value = (key: string) => String(fields.get(key) ?? '').trim()
    const name = value('name')
    if (!name) {
      flagMissingName()
      return
    }
    let schedule: TrackerDraft['schedule']
    if (mode === 'fixed') {
      if (!repeat) {
        setError('Choose how often this tracker repeats.')
        return
      }
      schedule = { mode, date: value('due'), repeat: repeat === 'custom' ? { kind: 'custom', days: Number(value('repeatDays')) } : { kind: repeat } }
    } else {
      schedule = { mode, lastDone: value('lastDone'), interval: Number(value('interval')) }
    }
    const draft: TrackerDraft = {
      name,
      category: value('category') as Category,
      amount: value('amount') ? Number(value('amount')) : undefined,
      notes: value('notes') || undefined,
      assignee: value('assignee') || undefined,
      remind: fields.has('remind') || undefined,
      variableAmount: fields.has('variable') || undefined,
      autoDebit: isBillCategory(category) && fields.has('autoDebit') ? true : undefined,
      account: { biller: value('biller'), nickname: value('nickname'), reference: value('reference'), number: value('number'), hotline: value('hotline') },
      schedule,
    }
    const validationError = validateDraft(draft, today)
    if (validationError) {
      setError(validationError)
      return
    }
    void onSave(draft)
  }

  return (
    <div className={`narrow-page entry-page${initial ? '' : ' create-entry'}`}>
      <PageHeading title={initial ? t("Edit tracker") : t("Magdagdag ng Tracker")} description={initial ? t('Update {name}.', { name: initial.name }) : t("Anong gusto mong bantayan sa bahay?")} />
      <form className="tracker-form" aria-label={initial ? t("Edit tracker") : t("New tracker")} onSubmit={submit}
        onInvalid={event => { if (!name.trim()) { event.preventDefault(); flagMissingName() } }}>
        {!initial && <div className="preset-choice"><div className="entry-preset-heading"><span className="screen-eyebrow">{t("Mabilisang pili (presets)")}</span><span>{t("1-tap fill")}</span></div><div className="pill-row quick-presets">
          {[{ value: 'Meralco', label: 'Kuryente (Meralco)', Icon: Zap }, { value: 'Water bill', label: 'Tubig', Icon: Droplet }, { value: 'Internet', label: 'Internet', Icon: Wifi }].map(({ value, label, Icon }) =>
            <button type="button" className="pill-button" key={value} onClick={() => applyPreset(value, true)}><Icon size={16} aria-hidden="true" />{t(label)}</button>)}
          </div><label className="field">{t("Philippine preset (optional)")}
          <select value={presetSelection} onChange={event => applyPreset(event.target.value)}>
            <option value="">{t("Choose a starting point")}</option>
            {categories.map(group => <optgroup key={group} label={t(group)}>
              {presets.filter(item => item.category === group).map(item => <option key={item.name} value={item.name}>{t(item.name)}</option>)}
            </optgroup>)}
          </select>
          <span className="fine-print">{t("Edit any field and enter your own schedule.")}</span>
        </label></div>}
        <fieldset className="form-stack entry-panel">
          <legend className="sr-only">{t("Tracker details")}</legend>
          <h2><ListChecks size={20} aria-hidden="true" />{t("Detalye ng Tracker")}</h2>
          <div className="field">
            <label htmlFor="tracker-name">{t("Name")}</label>
            <div className="name-entry" onAnimationEnd={() => setNameShake(false)} data-shake={nameShake || undefined}><input ref={nameInput} id="tracker-name" name="name" placeholder={t("Hal. Tubig")} required maxLength={80} value={name}
              aria-invalid={missingName} aria-describedby={missingName ? 'form-error' : undefined}
              onChange={event => { setName(event.target.value); if (error) setError('') }} />
              {name && <button type="button" className="icon-button" aria-label={t("Clear tracker name")} onClick={() => { setName(''); document.getElementById('tracker-name')?.focus() }}><X size={17} aria-hidden="true" /></button>}
            </div>
            {missingName && <p id="form-error" className="field-error" role="alert">{t(error)}</p>}
          </div>
          <div className="category-grid">{shortcuts.map(({ category: value, label, icon: Icon }) =>
            <button className="category-choice" type="button" key={value} aria-pressed={category === value} onClick={() => setCategory(value)}>
              <span><Icon size={19} aria-hidden="true" /></span>{t(String(label))}
            </button>)}</div>
          <label className="field">{t("Category")}
            <select name="category" value={category} onChange={event => setCategory(event.target.value as Category)}>
              {categories.map(option => <option key={option} value={option}>{t(option)}</option>)}
            </select>
          </label>
        </fieldset>
        <fieldset className="form-stack entry-mode">
          <legend>{t("Paraan ng Pagsubaybay")}</legend>
          <div className="mode-options">
            <label className="mode-option">
              <input type="radio" name="mode" checked={mode === 'fixed'} onChange={() => setMode('fixed')} />
              <CalendarDays size={20} aria-hidden="true" />
              <span><strong>{t("Nakatakdang Petsa (Fixed date)")}</strong><small>{t("Parehong petsa bawat buwan o linggo")}</small></span>
            </label>
            <label className="mode-option">
              <input type="radio" name="mode" checked={mode === 'cycle'} onChange={() => setMode('cycle')} />
              <RotateCw size={20} aria-hidden="true" />
              <span><strong>{t("Mula huling natapos (From last done)")}</strong><small>{t("Umuusad base sa huling araw na ginawa")}</small></span>
            </label>
          </div>
          <div className="entry-panel form-stack"><p className="entry-label">{t("Dalas ng Pag-ulit")}</p>{mode === 'fixed' ? (
            <div className="form-stack" key="fixed">
              <div className="pill-row">
                {([['weekly', '1 linggo'], ['custom', '2 linggo'], ['monthly', '1 buwan'], ['quarterly', '3 buwan']] as const).map(([value, label]) =>
                  <button type="button" className="pill-button" key={value}
                    aria-pressed={repeat === value && (value !== 'custom' || repeatDays === '14')}
                    onClick={() => { setRepeat(value); if (value === 'custom') setRepeatDays('14') }}>{t(String(label))}</button>)}
              </div>
              <div className="form-grid">
              <label className="field">{t("Next due date")}<input key={presetPulse} ref={dateInput} className={presetPulse ? 'preset-flash' : undefined} type="date" name="due" min={minTrackingDate} max="9999-12-31" required value={due} onChange={event => setDue(event.target.value)} /></label>
              <label className="field">{t("Repeats")}
                <select name="repeat" value={repeat} required onChange={event => setRepeat(event.target.value as Repeat['kind'] | '')}>
                  <option value="" disabled>{t("Choose a repeat interval")}</option>
                  <option value="monthly">{t("Kada Buwan (Monthly)")}</option><option value="weekly">{t("Weekly")}</option><option value="quarterly">{t("Every 3 months")}</option><option value="yearly">{t("Yearly")}</option><option value="custom">{t("Custom")}</option>
                </select>
              </label>
              {repeat === 'custom' && <label className="field">{t("Repeat every (days)")}<input type="number" name="repeatDays" min={1} max={3650} required value={repeatDays} onChange={event => setRepeatDays(event.target.value)} /></label>}
              </div>
            </div>
          ) : (
            <div className="form-stack" key="cycle"><div className="pill-row">
              {[[7,'1 linggo'],[14,'2 linggo'],[30,'1 buwan'],[90,'3 buwan']].map(([days,label]) => <button className="pill-button" type="button" key={days} aria-pressed={interval === String(days)} onClick={() => setIntervalDays(String(days))}>{t(String(label))}</button>)}
              </div><div className="form-grid">
              <label className="field">{t("Last done")}<input type="date" name="lastDone" min={minTrackingDate} max={today} required value={lastDone} onChange={event => setLastDone(event.target.value)} /></label>
              <label className="field">{t("Expected interval (days)")}<input type="number" name="interval" min={1} max={3650} placeholder={t("e.g. 30")} required value={interval} onChange={event => setIntervalDays(event.target.value)} /></label>
            </div></div>
          )}
          <label className="toggle-row reminder-choice"><span className="tracker-icon peach"><Bell size={18} aria-hidden="true" /></span><span>{t("Ipaalala bago ang deadline")}</span><input type="checkbox" role="switch" name="remind" defaultChecked={initial?.remind} /></label></div>
        </fieldset>
        <details className="entry-panel optional-fields" open>
          <summary><SlidersHorizontal size={20} aria-hidden="true" />{t("Opsyonal na Detalye")}<ChevronRight className="entry-disclosure-chevron" size={17} aria-hidden="true" /></summary>
          <div className="form-stack">
          <label className="field">{t("Estimated amount (₱)")}<input name="amount" type="number" inputMode="decimal" min={0} max={999999999} step="0.01" placeholder="0.00" defaultValue={initial?.amount} /></label>
          <label className="toggle-row"><span>{t("Variable (magkakaiba bawat buwan)")}</span><input type="checkbox" role="switch" name="variable" defaultChecked={initial?.variableAmount} /></label>
          {isBillCategory(category) && <label className="toggle-row"><span>{t("Auto-debit nakatakda ng biller")}</span><input type="checkbox" role="switch" name="autoDebit" defaultChecked={initial?.autoDebit} /></label>}
          <label className="field">{t("Notes")}<textarea name="notes" rows={3} maxLength={300} placeholder={t("Anything you’d like to remember")} defaultValue={initial?.notes} /></label>
          {assignees.length > 0 && <fieldset className="form-stack"><legend>{t("Toka / In-charge")}</legend>
            <div className="pill-row">{['', ...assignees].map(member => <label key={member} className="pill-button assignee-choice">
              <input type="radio" name="assignee" value={member} checked={assignee === member} onChange={() => setAssignee(member)} />
              {member && <span className="member-avatar" aria-hidden="true">{initials(member)}</span>}{member || t('Unassigned')}
            </label>)}</div>
          </fieldset>}
          </div>
        </details>
        <details className="optional-fields">
          <summary><ChevronRight className="entry-disclosure-chevron" size={17} aria-hidden="true" />{t("Account details (optional)")}</summary>
          <div className="form-stack">
            <p className="fine-print">{t("Stored in this browser and included in JSON backups. Use a biller reference only. Keep passwords, PINs, card codes, and e-wallet credentials out of NAKA.")}</p>
            <label className="field">{t("Biller name")}<input name="biller" autoComplete="off" maxLength={accountFieldLimits.biller} defaultValue={initial?.account?.biller} /></label>
            <label className="field">{t("Account nickname")}<input name="nickname" autoComplete="off" maxLength={accountFieldLimits.nickname} defaultValue={initial?.account?.nickname} /></label>
            <label className="field">{t('Reference code')}<input name="reference" autoComplete="off" spellCheck={false} maxLength={accountFieldLimits.reference} defaultValue={initial?.account?.reference} /></label>
            <label className="field">{t('Account number')}<input name="number" autoComplete="off" spellCheck={false} maxLength={accountFieldLimits.number} defaultValue={initial?.account?.number} /></label>
            <label className="field">{t('Customer service hotline')}<input type="tel" name="hotline" autoComplete="off" maxLength={accountFieldLimits.hotline} defaultValue={initial?.account?.hotline} /></label>
          </div>
        </details>
        {error && !missingName && <p className="field-error" role="alert">{t(error)}</p>}
        <div className={initial ? undefined : 'entry-footer save-dock'}><div className="form-actions">
          <Link className="button secondary" to={initial ? `/trackers/${initial.id}` : typeof state?.from === 'string' && /^\/timeline(?:\?.*)?$/.test(state.from) ? state.from : '/'}>{t("Cancel")}</Link>
          <button className="button primary" type="submit" disabled={saving}>{initial ? t("Save changes") : <>
            {saved ? <Check className="entry-saved-icon" size={18} aria-hidden="true" /> : saving ? <LoaderCircle className="entry-saving-icon" size={18} aria-hidden="true" /> : <Plus size={18} aria-hidden="true" />}
            {t(saved ? 'Tracker saved' : saving ? 'Saving tracker…' : 'I-save ang Tracker')}
          </>}</button>
        </div>
        <p className="fine-print entry-storage"><LockKeyhole size={14} aria-hidden="true" />{t("Nakatago sa iyong device · Local-first PWA")}</p></div>
      </form>
    </div>
  )
}

