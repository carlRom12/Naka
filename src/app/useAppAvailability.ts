import { useEffect, useState } from 'react'

interface InstallPrompt extends Event {
  prompt(): Promise<{ outcome: 'accepted' | 'dismissed' } | undefined>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

function standalone() {
  return window.matchMedia?.('(display-mode: standalone)').matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
}

export function useAppAvailability() {
  const [offline, setOffline] = useState(() => !navigator.onLine)
  const [installed, setInstalled] = useState(standalone)
  const [installPrompt, setInstallPrompt] = useState<InstallPrompt>()
  useEffect(() => {
    const updateOnline = () => setOffline(!navigator.onLine)
    const capture = (event: Event) => {
      event.preventDefault()
      setInstallPrompt(event as InstallPrompt)
    }
    const reportInstall = () => {
      setInstalled(true)
      setInstallPrompt(undefined)
    }
    window.addEventListener('online', updateOnline)
    window.addEventListener('offline', updateOnline)
    window.addEventListener('beforeinstallprompt', capture)
    window.addEventListener('appinstalled', reportInstall)
    return () => {
      window.removeEventListener('online', updateOnline)
      window.removeEventListener('offline', updateOnline)
      window.removeEventListener('beforeinstallprompt', capture)
      window.removeEventListener('appinstalled', reportInstall)
    }
  }, [])

  return {
    offline, installed,
    install: installPrompt ? async () => {
      try {
        const result = await installPrompt.prompt() ?? await installPrompt.userChoice
        if (result.outcome === 'accepted') setInstalled(true)
      } finally {
        setInstallPrompt(undefined)
      }
    } : undefined,
  }
}

