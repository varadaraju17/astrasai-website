export type SupportedLanguageCode = 'en' | 'hi' | 'kn' | 'te' | 'ta';

export interface LanguagePack {
  code: SupportedLanguageCode;
  name: string;
  nativeName: string;
  locale: string;
  sampleGreeting: string;
  scriptLabel: string;
}

export const SUPPORTED_LANGUAGES: readonly LanguagePack[] = [
  {
    code: 'en',
    name: 'English',
    nativeName: 'English',
    locale: 'en-IN',
    sampleGreeting: 'Hi! How can I help your business today?',
    scriptLabel: 'Latin',
  },
  {
    code: 'hi',
    name: 'Hindi',
    nativeName: 'हिन्दी',
    locale: 'hi-IN',
    sampleGreeting: 'नमस्ते! आज मैं आपके व्यवसाय में कैसे मदद कर सकता हूँ?',
    scriptLabel: 'Devanagari',
  },
  {
    code: 'kn',
    name: 'Kannada',
    nativeName: 'ಕನ್ನಡ',
    locale: 'kn-IN',
    sampleGreeting: 'ನಮಸ್ಕಾರ! ಇಂದು ನಿಮ್ಮ ವ್ಯವಹಾರಕ್ಕೆ ನಾನು ಹೇಗೆ ಸಹಾಯ ಮಾಡಬಹುದು?',
    scriptLabel: 'Kannada',
  },
  {
    code: 'te',
    name: 'Telugu',
    nativeName: 'తెలుగు',
    locale: 'te-IN',
    sampleGreeting: 'నమస్కారం! ఈరోజు మీ వ్యాపారానికి నేను ఎలా సహాయం చేయగలను?',
    scriptLabel: 'Telugu',
  },
  {
    code: 'ta',
    name: 'Tamil',
    nativeName: 'தமிழ்',
    locale: 'ta-IN',
    sampleGreeting: 'வணக்கம்! இன்று உங்கள் வணிகத்திற்கு நான் எவ்வாறு உதவ முடியும்?',
    scriptLabel: 'Tamil',
  },
];

const SCRIPT_RANGES: readonly { code: SupportedLanguageCode; regex: RegExp }[] = [
  { code: 'hi', regex: /[\u0900-\u097F]/g },
  { code: 'kn', regex: /[\u0C80-\u0CFF]/g },
  { code: 'te', regex: /[\u0C00-\u0C7F]/g },
  { code: 'ta', regex: /[\u0B80-\u0BFF]/g },
];

export function detectDominantLanguage(text: string): {
  code: SupportedLanguageCode;
  mixed: boolean;
} {
  const counts: Record<SupportedLanguageCode, number> = {
    en: (text.match(/[A-Za-z]/g) ?? []).length,
    hi: 0,
    kn: 0,
    te: 0,
    ta: 0,
  };

  for (const entry of SCRIPT_RANGES) {
    counts[entry.code] = (text.match(entry.regex) ?? []).length;
  }

  let best: SupportedLanguageCode = 'en';
  let bestCount = counts.en;
  let activeScripts = counts.en > 0 ? 1 : 0;

  for (const code of ['hi', 'kn', 'te', 'ta'] as const) {
    if (counts[code] > 0) activeScripts += 1;
    if (counts[code] > bestCount) {
      best = code;
      bestCount = counts[code];
    }
  }

  return { code: best, mixed: activeScripts > 1 };
}

export function buildMultilingualSystemPrompt(
  targetLanguage: SupportedLanguageCode,
  options?: { allowMixedLanguage?: boolean }
): string {
  const pack = SUPPORTED_LANGUAGES.find((l) => l.code === targetLanguage) ?? SUPPORTED_LANGUAGES[0];
  const mixClause = options?.allowMixedLanguage
    ? 'If the user mixes English technical/business terms with their regional language, mirror that natural style while keeping numbers, URLs, and citations exact.'
    : 'Keep the final response strictly in the target language except for proper nouns, URLs, and currency codes.';

  return [
    `Respond clearly in ${pack.name} (${pack.nativeName}, locale ${pack.locale}).`,
    mixClause,
    'Never fabricate prices, dates, or legal commitments.',
  ].join(' ');
}
