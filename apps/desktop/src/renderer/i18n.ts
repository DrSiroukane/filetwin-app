import { formatFor, isRightToLeft, type Language, messagesFor } from '@filetwin/i18n';

let current: Language = 'en';

/** Sets the window's language and direction (BR-UI-05). The app is drawn again after. */
export function applyLanguage(language: Language) {
  current = language;
  document.documentElement.lang = language;
  document.documentElement.dir = isRightToLeft(language) ? 'rtl' : 'ltr';
}

export const text = () => messagesFor(current);
export const format = () => formatFor(current);
export const rightToLeft = () => isRightToLeft(current);
