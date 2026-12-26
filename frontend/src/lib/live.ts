import { useCallback, useEffect, useRef, useState } from 'react'
import type { QueueEvent } from '../types'
import { eventsUrl } from './api'

type Listener = (event: QueueEvent | null) => void

const listeners = new Set<Listener>()
const statusListeners = new Set<(online: boolean) => void>()
let source: EventSource | null = null
let online = false

function setOnline(next: boolean) {
  online = next
  statusListeners.forEach((listener) => listener(next))
}

function connect() {
  if (source) return
  const current = new EventSource(eventsUrl)
  source = current
  current.addEventListener('ready', () => {
    setOnline(true)
    // Catch up on anything missed while disconnected.
    listeners.forEach((listener) => listener(null))
  })
  current.addEventListener('queue', (message) => {
    const event = JSON.parse(message.data) as QueueEvent
    listeners.forEach((listener) => listener(event))
  })
  current.onerror = () => {
    setOnline(false)
    // The browser retries by itself, except after an error response (e.g. while the backend restarts).
    if (current.readyState === EventSource.CLOSED) {
      source = null
      setTimeout(connect, 3000)
    }
  }
}

export function useQueueEvents(handler: (event: QueueEvent) => void) {
  const latest = useRef(handler)
  useEffect(() => {
    latest.current = handler
  })
  useEffect(() => {
    const listener: Listener = (event) => event && latest.current(event)
    listeners.add(listener)
    connect()
    return () => void listeners.delete(listener)
  }, [])
}

export function useOnline() {
  const [value, setValue] = useState(online)
  useEffect(() => {
    statusListeners.add(setValue)
    connect()
    setValue(online)
    return () => void statusListeners.delete(setValue)
  }, [])
  return value
}

/** Loads data, and loads it again whenever the queue changes. Pass null to load nothing. */
export function useLive<T>(load: (() => Promise<T>) | null) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const loadRef = useRef(load)
  const sequence = useRef(0)

  const refresh = useCallback(async () => {
    const current = loadRef.current
    if (!current) return
    const mine = ++sequence.current
    try {
      const next = await current()
      if (mine !== sequence.current) return // A newer request has been made.
      setData(next)
      setError(null)
    } catch (err) {
      if (mine === sequence.current) setError(err instanceof Error ? err.message : 'Something went wrong.')
    }
  }, [])

  useEffect(() => {
    loadRef.current = load
    sequence.current++
    setData(null)
    setError(null)
    refresh()
  }, [load, refresh])

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const listener = () => {
      clearTimeout(timer)
      timer = setTimeout(refresh, 120) // Several events at once cause one reload.
    }
    listeners.add(listener)
    connect()
    const fallback = setInterval(refresh, 20_000) // Also keeps time-based numbers fresh.
    return () => {
      listeners.delete(listener)
      clearTimeout(timer)
      clearInterval(fallback)
    }
  }, [refresh])

  return { data, error, refresh }
}
