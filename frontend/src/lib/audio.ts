let context: AudioContext | null = null

/** Browsers only allow sound after a click, so call this from one. */
export function unlockAudio() {
  context ??= new AudioContext()
  void context.resume()
}

export function playChime() {
  if (!context || context.state !== 'running') return
  const start = context.currentTime
  ;[587.33, 880].forEach((frequency, i) => {
    const oscillator = context!.createOscillator()
    const gain = context!.createGain()
    const at = start + i * 0.22
    oscillator.frequency.value = frequency
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(0.25, at + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.8)
    oscillator.connect(gain).connect(context!.destination)
    oscillator.start(at)
    oscillator.stop(at + 0.85)
  })
}

const phrases: Record<string, { label: string; say: (token: string, counter: string) => string }> = {
  'en-IN': { label: 'English', say: (t, c) => `Token ${t}, please go to counter ${c}.` },
  'hi-IN': { label: 'हिन्दी', say: (t, c) => `टोकन नंबर ${t}, कृपया काउंटर ${c} पर जाएँ।` },
  'ta-IN': { label: 'தமிழ்', say: (t, c) => `டோக்கன் எண் ${t}, தயவுசெய்து கவுண்டர் ${c}க்கு செல்லவும்.` },
  'te-IN': { label: 'తెలుగు', say: (t, c) => `టోకెన్ నంబర్ ${t}, దయచేసి కౌంటర్ ${c}కి వెళ్ళండి.` },
}

const voiceFor = (language: string) => {
  const voices = window.speechSynthesis?.getVoices() ?? []
  return voices.find((v) => v.lang.replace('_', '-') === language)
    ?? voices.find((v) => v.lang.startsWith(language.slice(0, 2)))
}

/** Languages this computer has a voice for. English is always offered. */
export const announcementLanguages = () =>
  Object.entries(phrases)
    .filter(([language]) => language === 'en-IN' || voiceFor(language))
    .map(([language, { label }]) => ({ language, label }))

export function announce(token: string, counterName: string, languages: string[]) {
  playChime()
  if (!('speechSynthesis' in window)) return
  const spokenToken = token.split('').join(' ')
  const counter = counterName.match(/\d+/)?.[0].replace(/^0+/, '') || counterName
  setTimeout(() => {
    // Calls made close together are spoken one after the other.
    for (const language of languages) {
      const speech = new SpeechSynthesisUtterance(phrases[language].say(spokenToken, counter))
      speech.lang = language
      speech.voice = voiceFor(language) ?? null
      speech.rate = 0.9
      window.speechSynthesis.speak(speech)
    }
  }, 1000)
}
