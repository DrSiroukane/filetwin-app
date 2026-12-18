import { formatFor } from '../format';
import type { Language } from '../languages';
import { ar } from './ar';
import { en, type Messages } from './en';
import { fr } from './fr';

export type { Messages };

const MAKERS = { en, fr, ar } satisfies Record<Language, unknown>;
const made = new Map<Language, Messages>();

/** Every text in one language. */
export function messagesFor(language: Language): Messages {
  let messages = made.get(language);
  if (!messages) {
    messages = MAKERS[language](formatFor(language));
    made.set(language, messages);
  }
  return messages;
}
