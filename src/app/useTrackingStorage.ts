import { liveQuery } from 'dexie'
import { useEffect, useState } from 'react'
import type { HouseholdSnapshot, NakaDatabase } from '../lib/database/database'

export function useTrackingStorage(db: NakaDatabase) {
  const [state, setState] = useState<HouseholdSnapshot>()
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const subscription = liveQuery(() => db.read()).subscribe({
      next: snapshot => { setState(snapshot); setError(false) },
      error: () => setError(true),
    })
    return () => subscription.unsubscribe()
  }, [db, attempt])
  return {
    state, error,
    refresh: async () => {
      try { setState(await db.read()) } catch { setError(true) }
    },
    retry: () => { setError(false); setAttempt(value => value + 1) },
  }
}

