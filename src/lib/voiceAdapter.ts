import type { ErrorCode, Lang, SpeakingSpeed } from '../types'
import { createSpeechRecognizer, speakText, stopSpeaking } from './speech'
import type { SpeechRecognizer } from './speech'

export type StructuredChoice = 'yes' | 'no' | 'not_sure'

/**
 * Adapter integrating Mahathi's existing speech.ts module with the eligibility
 * engine's question-answer loop without altering speech.ts internals.
 */
export function parseVoiceYesNoNotSure(transcript: string): {
  choice: StructuredChoice
  recognized: boolean
} {
  const cleaned = transcript.trim().toLowerCase()
  if (!cleaned) {
    return { choice: 'not_sure', recognized: false }
  }
  // Avoid ASCII-only \b because Devanagari characters are non-\w in JS RegExp.
  if (/^(हाँ|हां|जी|सही|yes|yeah|yep|true|correct|ok)(?:$|[\s.,!?।])/i.test(cleaned)) {
    return { choice: 'yes', recognized: true }
  }
  if (/^(नहीं|ना|गलत|no|nope|false|incorrect)(?:$|[\s.,!?।])/i.test(cleaned)) {
    return { choice: 'no', recognized: true }
  }
  if (/(पता नहीं|मालूम नहीं|not sure|unsure|don't know|dont know|maybe)/i.test(cleaned)) {
    return { choice: 'not_sure', recognized: true }
  }
  return { choice: 'not_sure', recognized: false }
}

export function speakEnginePrompt(
  textHi: string,
  textEn: string,
  lang: Lang,
  speed: SpeakingSpeed,
): boolean {
  return speakText(lang === 'hi' ? textHi : textEn, lang, speed)
}

export function stopEngineSpeech(): void {
  stopSpeaking()
}

export function listenForStructuredAnswer(
  lang: Lang,
  onStructuredResult: (choice: StructuredChoice, rawTranscript: string, recognized: boolean) => void,
  onError: (code: ErrorCode) => void,
  onEnd: () => void,
): SpeechRecognizer | null {
  return createSpeechRecognizer(
    lang,
    (transcript) => {
      const parsed = parseVoiceYesNoNotSure(transcript)
      onStructuredResult(parsed.choice, transcript, parsed.recognized)
    },
    onError,
    onEnd,
    { interimResults: false },
  )
}
