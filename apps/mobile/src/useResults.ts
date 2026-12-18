import * as DocumentPicker from 'expo-document-picker';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import MediaScanner from '../modules/media-scanner';
import { DAMAGED, type Results, readResults } from './results';
import { messageOf } from './text';

const NOT_OPENED =
  'FileTwin was not allowed to open this file. In FileTwin, tap "Open results" and choose it there.';

const load = async (isCandidate: boolean) => {
  try {
    await MediaScanner.openResults(isCandidate);
  } catch (cause) {
    // Android's own message, such as "Not in GZIP format", would mean nothing to the user.
    throw new Error(DAMAGED, { cause });
  }
  return readResults(() => MediaScanner.readResults());
};

/** The last results from the computer, and the ways to open newer ones. */
export function useResults() {
  const [results, setResults] = useState<Results | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Counts newly opened files, so that the app can show each one at once. */
  const [opened, setOpened] = useState(0);
  const working = useRef(false);

  const work = useCallback(async (action: () => Promise<void>) => {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      working.current = false;
      setBusy(false);
    }
  }, []);

  const open = useCallback(
    (uri: string) =>
      work(async () => {
        try {
          await MediaScanner.importResults(uri);
        } catch (cause) {
          throw new Error(NOT_OPENED, { cause });
        }
        try {
          const loaded = await load(true);
          await MediaScanner.keepResults();
          setResults(loaded);
          setOpened((count) => count + 1);
        } catch (cause) {
          // The previous results stay.
          await MediaScanner.discardResults();
          throw cause;
        }
      }),
    [work],
  );

  const choose = useCallback(async () => {
    // Android doesn't know this kind of file, so every file has to be offered.
    const answer = await DocumentPicker.getDocumentAsync({ type: '*/*' });
    const uri = answer.assets?.[0]?.uri;
    if (uri) await open(uri);
  }, [open]);

  useEffect(() => {
    const openShared = () => {
      const uri = MediaScanner.takeSharedFile();
      if (uri) open(uri);
      return uri !== null;
    };
    if (!openShared() && MediaScanner.hasResults()) {
      work(async () => setResults(await load(false)));
    }
    const visible = AppState.addEventListener('change', (state) => {
      if (state === 'active') openShared();
    });
    return () => visible.remove();
  }, [open, work]);

  /** Forgets the computer's results. The file it saved stays where it is. */
  const forget = useCallback(async () => {
    await MediaScanner.removeResults();
    setResults(null);
  }, []);

  return { results, busy, error, opened, choose, forget };
}
