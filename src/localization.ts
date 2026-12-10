export type Language = 'pl' | 'en';
export type Message = Record<Language, string>;
export const message = (pl: string, en: string): Message => ({ pl, en });

export class LocalizedError extends Error {
  constructor(readonly translation: Message) {
    super(translation.pl);
  }
}

const languageKey = 'turing-language';

export function loadLanguage(): Language {
  try {
    const saved = localStorage.getItem(languageKey);
    if (saved === 'en' || saved === 'pl') return saved;
  } catch {
    // The simulator also works with storage disabled.
  }
  return 'pl';
}

export function saveLanguage(language: Language) {
  try {
    localStorage.setItem(languageKey, language);
  } catch {
    // The in-session language still changes.
  }
}

export const translate = (language: Language) =>
  (pl: string, en: string) => language === 'pl' ? pl : en;
