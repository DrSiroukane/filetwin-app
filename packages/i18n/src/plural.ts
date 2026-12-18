import type { Language } from './languages';

/** CLDR's names. Arabic uses all six, English and French two. */
export type PluralForm = 'zero' | 'one' | 'two' | 'few' | 'many' | 'other';

/** The texts for a count. A form a language doesn't need falls back to `other`. */
export type Forms = Partial<Record<PluralForm, string>> & { other: string };

/**
 * Written here rather than taken from Intl.PluralRules, which the phone's JavaScript engine may
 * not have. Counts are whole numbers.
 */
export function pluralForm(language: Language, count: number): PluralForm {
  const n = Math.abs(Math.trunc(count));
  if (language === 'ar') {
    if (n === 0) return 'zero';
    if (n === 1) return 'one';
    if (n === 2) return 'two';
    const rest = n % 100;
    if (rest >= 3 && rest <= 10) return 'few';
    if (rest >= 11) return 'many';
    return 'other';
  }
  // French treats 0 as singular: "0 fichier".
  if (language === 'fr') return n <= 1 ? 'one' : 'other';
  return n === 1 ? 'one' : 'other';
}

export const plural = (language: Language, count: number, forms: Forms) =>
  forms[pluralForm(language, count)] ?? forms.other;
