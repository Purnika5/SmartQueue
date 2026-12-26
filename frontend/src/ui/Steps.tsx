import { Check } from 'lucide-react'
import { useLanguage } from '../lib/language'

export function Steps({ current }: { current: 1 | 2 | 3 }) {
  const { t } = useLanguage()
  return (
    <ol className="steps">
      {[t('stepService'), t('stepDetails'), t('stepToken')].map((label, i) => {
        const step = i + 1
        return (
          <li key={label} className={step < current ? 'is-done' : undefined} aria-current={step === current ? 'step' : undefined}>
            <i>{step < current ? <Check size={15} aria-hidden="true" /> : step}</i><span>{label}</span>
          </li>
        )
      })}
    </ol>
  )
}
