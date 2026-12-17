import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import MediaScanner, { type Status } from '../modules/media-scanner';

/** The scanner's status, kept up to date while the screen is visible. */
export function useScanner() {
  const [status, setStatus] = useState<Status | null>(null);

  const refresh = useCallback(async () => setStatus(await MediaScanner.getStatus()), []);

  useEffect(() => {
    refresh();
    let wasReading = false;
    const change = MediaScanner.addListener('change', ({ progress }) => {
      const isReading = progress?.phase === 'reading';
      // Totals change when listing ends and when the scan ends. Progress alone is cheap.
      if (!progress || isReading !== wasReading) refresh();
      else setStatus((current) => current && { ...current, progress });
      wasReading = isReading;
    });
    // Access can change in Android's settings while the app is in the background.
    const visible = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      change.remove();
      visible.remove();
    };
  }, [refresh]);

  return { status, refresh };
}
