import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import MediaScanner, { type Overview } from '../modules/media-scanner';

/** Android's list of photos and videos, read again whenever it may have changed. */
export function useOverview(key: unknown) {
  const [overview, setOverview] = useState<Overview | null>(null);
  const refresh = useCallback(() => {
    MediaScanner.getOverview().then(setOverview, () => setOverview(null));
  }, []);
  useEffect(() => {
    refresh();
  }, [refresh, key]);
  useEffect(() => {
    const visible = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => visible.remove();
  }, [refresh]);
  return overview;
}
