import type { Language } from './language'
import { messages } from './messages'

export type Values = Record<string, string | number>

export function translate(language: Language, source: string, values?: Values) {
  const pair = Object.hasOwn(messages, source) ? messages[source] : undefined
  const message = language === 'taglish' || !pair ? source : pair[language === 'en' ? 0 : 1]
  return values ? message.replace(/\{(\w+)\}/g, (token, key: string) => String(values[key] ?? token)) : message
}

export function dateLocale(language: Language, fallback = 'en-PH') {
  return language === 'taglish' ? fallback : language === 'en' ? 'en-PH' : 'fil-PH'
}

export function translateCountLabel(language: Language, label: string) {
  const template = label.replace(/\d+/g, '{count}')
  const count = label.match(/\d+/)?.[0]
  return count && Object.hasOwn(messages, template)
    ? translate(language, template, { count })
    : translate(language, label)
}
