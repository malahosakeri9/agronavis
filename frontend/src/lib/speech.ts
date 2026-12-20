import type { SupportedLang } from '@/i18n/config';

const SPEECH_LANG_MAP: Record<SupportedLang, string> = {
  en: 'en-IN',
  hi: 'hi-IN',
  bn: 'bn-IN',
  kn: 'kn-IN',
  te: 'te-IN',
  ta: 'ta-IN',
  ml: 'ml-IN',
};

export function cleanSpeechText(raw: string): string {
  return raw
    .replace(/[#*_`>~]/g, ' ')
    .replace(/\[(.*?)\]\(.*?\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isTtsSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function stopSpeech(): void {
  if (!isTtsSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore browser synthesis errors
  }
}

export function speakText(
  text: string,
  lang: SupportedLang,
  onStart?: () => void,
  onEnd?: () => void
): boolean {
  if (!isTtsSupported() || !text.trim()) {
    onEnd?.();
    return false;
  }

  try {
    const synth = window.speechSynthesis;
    synth.cancel();

    const cleaned = cleanSpeechText(text);
    const UtteranceCtor = window.SpeechSynthesisUtterance;
    if (!UtteranceCtor) {
      onEnd?.();
      return false;
    }

    const utterance = new UtteranceCtor(cleaned);
    const targetLocale = SPEECH_LANG_MAP[lang] || 'en-IN';
    utterance.lang = targetLocale;
    utterance.rate = 0.94;
    utterance.pitch = 1.0;

    const voices = synth.getVoices?.() || [];
    const matched =
      voices.find((v) => v.lang.toLowerCase().replace('_', '-') === targetLocale.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(lang));
    if (matched) {
      utterance.voice = matched;
    }

    utterance.onstart = () => onStart?.();
    utterance.onend = () => onEnd?.();
    utterance.onerror = () => onEnd?.();

    synth.speak(utterance);
    return true;
  } catch {
    onEnd?.();
    return false;
  }
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function isVoiceInputSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

export function startVoiceRecognition(params: {
  lang: SupportedLang;
  onResult: (transcript: string) => void;
  onError?: (reason: string) => void;
  onEnd?: () => void;
}): () => void {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    params.onError?.('unsupported');
    params.onEnd?.();
    return () => undefined;
  }

  const rec = new Ctor();
  rec.lang = SPEECH_LANG_MAP[params.lang] || 'en-IN';
  rec.interimResults = false;
  rec.maxAlternatives = 1;
  rec.continuous = false;

  rec.onresult = (ev) => {
    const transcript = ev.results?.[0]?.[0]?.transcript?.trim() || '';
    if (transcript) {
      params.onResult(transcript);
    }
  };
  rec.onerror = (ev) => {
    params.onError?.(ev.error || 'error');
  };
  rec.onend = () => {
    params.onEnd?.();
  };

  try {
    rec.start();
  } catch {
    params.onError?.('start-failed');
    params.onEnd?.();
  }

  return () => {
    try {
      rec.stop();
    } catch {
      // Ignore stop failure
    }
  };
}
