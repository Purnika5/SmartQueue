import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { MessageCircleQuestionMark, SendHorizontal, Settings2, X } from 'lucide-react'
import { api } from '../lib/api'
import { goTo } from '../lib/hooks'
import { useLanguage } from '../lib/language'
import { rememberCode } from '../lib/tokens'
import { readStore, writeStore } from '../lib/storage'
import { Field } from './common'

interface Message {
  from: 'you' | 'assistant'
  text: string
  service?: { id: number; name: string }
}

const KEY = 'smartqueue_gemini'
const suggestions = ['ask1', 'ask2', 'ask3'] as const

const bold = (text: string) =>
  text.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part))

/** Shows the small part of markdown that answers use: headings, lists and bold. */
function Markdown({ text }: { text: string }) {
  const blocks: ReactNode[] = []
  let items: string[] = []
  const flush = () => {
    if (items.length) blocks.push(<ul key={blocks.length}>{items.map((item, i) => <li key={i}>{bold(item)}</li>)}</ul>)
    items = []
  }
  for (const line of text.split('\n')) {
    const item = line.match(/^\s*[-*]\s+(.*)/)
    if (item) {
      items.push(item[1])
      continue
    }
    flush()
    const heading = line.match(/^#+\s+(.*)/)
    if (heading) blocks.push(<h3 key={blocks.length}>{bold(heading[1])}</h3>)
    else if (line.trim()) blocks.push(<p key={blocks.length}>{bold(line)}</p>)
  }
  flush()
  return <>{blocks}</>
}

export function Assistant() {
  const { t } = useLanguage()
  const [open, setOpen] = useState(false)
  const [settings, setSettings] = useState(false)
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [apiKey, setApiKey] = useState(() => readStore<string>(KEY) ?? '')
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [messages, busy])

  const add = (message: Message) => setMessages((all) => [...all, message])

  const ask = async (question: string) => {
    if (!question.trim() || busy) return
    setInput('')
    add({ from: 'you', text: question })
    setBusy(true)
    try {
      const answer = await api.ask(question, apiKey || undefined)
      add({
        from: 'assistant', text: answer.reply,
        service: answer.recommendedServiceId ? { id: answer.recommendedServiceId, name: answer.recommendedServiceName ?? '' } : undefined,
      })
    } catch (err) {
      add({ from: 'assistant', text: err instanceof Error ? err.message : 'That did not work. Try again.' })
    } finally {
      setBusy(false)
    }
  }

  const join = async (serviceId: number) => {
    setBusy(true)
    try {
      const { trackingCode } = await api.join({ serviceId })
      rememberCode(trackingCode)
      setOpen(false)
      goTo(`track/${trackingCode}`)
    } catch (err) {
      add({ from: 'assistant', text: err instanceof Error ? err.message : 'That did not work. Try again.' })
    } finally {
      setBusy(false)
    }
  }

  if (!open) {
    return (
      <button type="button" className="assistant-open" aria-label={t('askQuestion')} onClick={() => setOpen(true)}>
        <MessageCircleQuestionMark size={21} aria-hidden="true" /> <span>{t('askQuestion')}</span>
      </button>
    )
  }

  return (
    <section className="assistant" aria-label={t('askQuestion')} onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
      <header>
        <h2>{t('askQuestion')}</h2>
        <button type="button" className="icon-button" aria-label="Assistant settings" aria-expanded={settings} onClick={() => setSettings(!settings)}><Settings2 size={18} /></button>
        <button type="button" className="icon-button" aria-label={t('close')} onClick={() => setOpen(false)}><X size={18} /></button>
      </header>
      {settings && (
        <div className="assistant-settings">
          <Field label="Google Gemini API key (optional)" hint="Saved in this browser only. Without one, answers come from the service list.">
            <input type="password" value={apiKey} autoComplete="off" onChange={(e) => { setApiKey(e.target.value); writeStore(KEY, e.target.value || null) }} />
          </Field>
        </div>
      )}
      <div className="messages" aria-live="polite">
        {messages.length === 0 && (
          <div className="suggestions">
            <p className="muted">{t('askIntro')}</p>
            {suggestions.map((key) => <button key={key} type="button" className="button button-small" onClick={() => ask(t(key))}>{t(key)}</button>)}
          </div>
        )}
        {messages.map((message, i) => (
          <div key={i} className={`message from-${message.from}`}>
            <Markdown text={message.text} />
            {message.service && (
              <button type="button" className="button button-main button-small" disabled={busy} onClick={() => join(message.service!.id)}>
                {t('tokenFor', { name: message.service.name })}
              </button>
            )}
          </div>
        ))}
        {busy && <p className="muted">{t('lookingUp')}</p>}
        <div ref={end} />
      </div>
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); void ask(input) }}>
        <input autoFocus value={input} onChange={(e) => setInput(e.target.value)} aria-label={t('typeQuestion')} placeholder={t('typeQuestion')} maxLength={1000} />
        <button className="button button-main" aria-label={t('send')} disabled={busy || !input.trim()}><SendHorizontal size={18} /></button>
      </form>
    </section>
  )
}
