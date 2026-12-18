import { isLanguage, isRightToLeft, type Language, pickLanguage } from '@filetwin/i18n';
import { reloadAppAsync } from 'expo';
import { I18nManager } from 'react-native';
import MediaScanner from '../modules/media-scanner';
import { setCurrentLanguage } from './i18n';

export type LanguageChoice = 'auto' | Language;

/** Automatic takes the first of Android's languages that FileTwin speaks (BR-UI-05). */
export const languageOf = (choice: LanguageChoice, system: string[]): Language =>
  choice === 'auto' ? pickLanguage(system) : choice;

export function savedLanguage(): { choice: LanguageChoice; language: Language } {
  try {
    const { choice, system } = MediaScanner.getLanguage();
    const known: LanguageChoice = isLanguage(choice) ? choice : 'auto';
    return { choice: known, language: languageOf(known, system) };
  } catch {
    return { choice: 'auto', language: 'en' };
  }
}

/**
 * React Native reads the direction when it starts. Returns true if it has to start again to
 * read in this language's direction.
 */
function needsRestart(language: Language) {
  const wanted = isRightToLeft(language);
  I18nManager.allowRTL(wanted);
  I18nManager.forceRTL(wanted);
  return I18nManager.isRTL !== wanted;
}

/** Before the first screen. Starts again at once if the direction must change. */
export function startLanguage() {
  const { language } = savedLanguage();
  setCurrentLanguage(language);
  if (needsRestart(language)) reloadAppAsync('The language reads in another direction');
}

/**
 * Saves the choice in Android. Returns the language, after asking to restart if the direction
 * changes. `confirm` asks the user, and false keeps the language as it was.
 */
export async function chooseLanguage(
  choice: LanguageChoice,
  confirm: () => Promise<boolean>,
): Promise<Language | null> {
  const system = MediaScanner.getLanguage().system;
  const language = languageOf(choice, system);
  const turning = isRightToLeft(language) !== I18nManager.isRTL;
  if (turning && !(await confirm())) return null;
  MediaScanner.setLanguage(choice);
  setCurrentLanguage(language);
  if (needsRestart(language)) await reloadAppAsync('The language reads in another direction');
  return language;
}
