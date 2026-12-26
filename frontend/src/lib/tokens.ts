import { readStore, writeStore } from './storage'

const KEY = 'smartqueue_tokens'

/** Tracking codes of tokens taken in this browser, newest first. */
export const savedCodes = () => readStore<string[]>(KEY) ?? []

export function rememberCode(code: string) {
  writeStore(KEY, [code, ...savedCodes().filter((saved) => saved !== code)].slice(0, 10))
}
