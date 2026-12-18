import { useCallback, useState } from 'react';
import { Appearance } from 'react-native';
import MediaScanner from '../modules/media-scanner';

/** Auto follows Android (BR-UI-01). */
export const APPEARANCES = ['auto', 'light', 'dark'] as const;
export type AppearanceChoice = (typeof APPEARANCES)[number];

const isChoice = (value: string): value is AppearanceChoice =>
  (APPEARANCES as readonly string[]).includes(value);

/** "unspecified" gives the decision back to Android. */
export function applyAppearance(choice: AppearanceChoice) {
  Appearance.setColorScheme(choice === 'auto' ? 'unspecified' : choice);
}

export function savedAppearance(): AppearanceChoice {
  try {
    const saved = MediaScanner.getAppearance();
    return isChoice(saved) ? saved : 'auto';
  } catch {
    return 'auto';
  }
}

export function useAppearance() {
  const [choice, setChoice] = useState(savedAppearance);
  const choose = useCallback((next: AppearanceChoice) => {
    MediaScanner.setAppearance(next);
    applyAppearance(next);
    setChoice(next);
  }, []);
  return [choice, choose] as const;
}
