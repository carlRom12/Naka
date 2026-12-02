const key = 'naka.appearance'
export type Appearance = 'system' | 'light' | 'dark'

function normalize(value: string | null | undefined): Appearance {
  return value === 'light' || value === 'dark' ? value : 'system'
}

export function currentAppearance() {
  return normalize(document.documentElement.dataset.appearance)
}

function applyAppearance(appearance: Appearance) {
  document.documentElement.dataset.appearance = appearance
  const dark = appearance === 'dark' || (appearance === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#161d19' : '#244c3a')
}

export function setAppearance(value: string) {
  const appearance = normalize(value)
  applyAppearance(appearance)
  try { localStorage.setItem(key, appearance) } catch { /* Keep the selection for this session. */ }
  return appearance
}

export function initializeAppearance() {
  let saved: string | null = null
  try { saved = localStorage.getItem(key) } catch { /* Use the system preference. */ }
  applyAppearance(normalize(saved))
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyAppearance(currentAppearance()))
}
