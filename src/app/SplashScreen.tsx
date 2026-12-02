import { LockKeyhole } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useLanguage } from '../localization/LanguageProvider'

export function SplashScreen({ ready, onDismiss }: { ready: boolean; onDismiss: () => void }) {
  const { t } = useLanguage()
  const [minimumElapsed, setMinimumElapsed] = useState(false)
  const [reducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const leaving = ready && minimumElapsed

  useEffect(() => {
    const timer = window.setTimeout(() => setMinimumElapsed(true), reducedMotion ? 0 : 1300)
    return () => window.clearTimeout(timer)
  }, [reducedMotion])

  useEffect(() => {
    if (!leaving) return
    const timer = window.setTimeout(onDismiss, reducedMotion ? 0 : 300)
    return () => window.clearTimeout(timer)
  }, [leaving, onDismiss, reducedMotion])

  return <main className="launch-splash" data-leaving={leaving} aria-labelledby="launch-title">
    <div className="launch-ambient" aria-hidden="true" />
    <div className="launch-brand">
      <div className="launch-logo">
        <img src="/icons/naka-192.png" alt="" width={128} height={128} fetchPriority="high" />
      </div>
      <h1 id="launch-title">NAKA</h1>
      <p className="launch-tagline">{t('Tahanan & Gastusin')} <span aria-hidden="true">·</span> {t('All good sa bahay.')}</p>
    </div>
    <footer className="launch-footer">
      <span className="sr-only" role="status">{t('Opening your household…')}</span>
      <div className="launch-dots" aria-hidden="true"><i /><i /><i /></div>
      <p><LockKeyhole size={14} aria-hidden="true" />{t('Nakatago sa iyong device · Local-first PWA')}</p>
    </footer>
  </main>
}
