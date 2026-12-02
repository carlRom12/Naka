export type Language = 'taglish' | 'en' | 'tl'

export function normalizeLanguage(value: unknown): Language {
  return value === 'en' || value === 'tl' ? value : 'taglish'
}
