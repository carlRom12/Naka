import { createContext, useContext, type ReactNode } from 'react'
import type { Language } from './language'
import { dateLocale, translate, type Values } from './translate'
import { displayDate } from '../lib/date/calendar'

const LanguageContext = createContext<Language>('taglish')

export function LanguageProvider({ language, children }: { language: Language; children: ReactNode }) {
  return <LanguageContext.Provider value={language}>{children}</LanguageContext.Provider>
}

export function useLanguage() {
  const language = useContext(LanguageContext)
  return {
    language,
    t: (source: string, values?: Values) => translate(language, source, values),
    dateLocale: (fallback?: string) => dateLocale(language, fallback),
    formatDate: (date: string, options?: Intl.DateTimeFormatOptions, fallback?: string) =>
      displayDate(date, options, dateLocale(language, fallback)),
  }
}
