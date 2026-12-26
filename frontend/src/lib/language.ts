import { createContext, useContext } from 'react'
import { en, languages, type Language, type WordKey } from './words'
import { readStore } from './storage'

export type Translate = (key: WordKey, values?: Record<string, string | number>) => string

export function translator(language: Language): Translate {
  const words = languages[language].words
  return (key, values = {}) =>
    words[key].replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ''))
}

export const LANGUAGE_KEY = 'smartqueue_language'

export function initialLanguage(): Language {
  const saved = readStore<string>(LANGUAGE_KEY)
  const wanted = [saved, ...navigator.languages.map((code) => code.slice(0, 2))]
  return (wanted.find((code) => code && Object.hasOwn(languages, code)) as Language | undefined) ?? 'en'
}

export const LanguageContext = createContext<{
  language: Language
  setLanguage: (language: Language) => void
  t: Translate
}>({ language: 'en', setLanguage: () => {}, t: (key) => en[key] })

export const useLanguage = () => useContext(LanguageContext)
