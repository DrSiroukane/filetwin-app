import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import MediaScanner, { type CurrentFiles } from '../modules/media-scanner';
import { text } from './i18n';
import { matchCurrent, type Results } from './results';
import { messageOf } from './text';

/**
 * The results compared with what is on the phone now. Read again on every return, because the
 * user may have removed files in their gallery, and when `refreshKey` changes.
 */
export function useCurrent(results: Results | null, refreshKey: string) {
  const [current, setCurrent] = useState<CurrentFiles | null>(null);
  const [error, setError] = useState<string | null>(null);
  const refresh = useCallback(() => {
    MediaScanner.getCurrentFiles().then(
      (files) => {
        setCurrent(files);
        setError(files ? null : text().phone.results.noAccess);
      },
      (cause) => setError(messageOf(cause)),
    );
  }, []);
  useEffect(() => {
    if (!results) return;
    refresh();
    const visible = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => visible.remove();
  }, [results, refresh, refreshKey]);
  const matched = useMemo(
    () => (results && current ? matchCurrent(results.records, current) : null),
    [results, current],
  );
  return { matched, error, refresh };
}
