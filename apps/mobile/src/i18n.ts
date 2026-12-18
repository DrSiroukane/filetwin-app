import { formatFor, isRightToLeft, type Language, messagesFor } from '@filetwin/i18n';

// Without React Native, so that tests can use the texts.
let current: Language = 'en';

export const setCurrentLanguage = (language: Language) => {
  current = language;
};
export const currentLanguage = () => current;
export const text = () => messagesFor(current);
export const format = () => formatFor(current);
export const rightToLeft = () => isRightToLeft(current);
