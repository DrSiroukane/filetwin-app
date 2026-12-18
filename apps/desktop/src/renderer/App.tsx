import type { Language } from '@filetwin/i18n';
import { type DragEvent, useCallback, useEffect, useState } from 'react';
import type { State } from '../shared/api';
import { applyLanguage } from './i18n';
import { Results } from './Results';
import { Settings } from './Settings';
import { Setup } from './Setup';
import { ToastProvider } from './Toast';

export function App() {
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [settings, setSettings] = useState(false);
  const [language, setLanguage] = useState<Language | null>(null);
  const changeLanguage = useCallback((next: Language) => {
    applyLanguage(next);
    setLanguage(next);
  }, []);
  useEffect(() => {
    window.filetwin.getLanguage().then(({ language }) => changeLanguage(language));
  }, [changeLanguage]);
  // A search that starts shows its progress.
  const searching = state?.progress != null;
  useEffect(() => {
    if (searching) setSettings(false);
  }, [searching]);

  const refresh = useCallback(async () => setState(await window.filetwin.getState()), []);

  useEffect(() => {
    refresh();
    return window.filetwin.onChange(({ progress }) => {
      if (progress) setState((current) => current && { ...current, progress });
      else refresh();
    });
  }, [refresh]);

  /** Runs an action that returns an error message, or throws one. */
  const run = useCallback(
    async (action: () => Promise<unknown>) => {
      setError(null);
      try {
        const problem = await action();
        if (typeof problem === 'string') setError(problem);
      } catch (cause) {
        // Electron puts the name of the channel before the message.
        const message = cause instanceof Error ? cause.message : String(cause);
        setError(message.replace(/^Error invoking remote method '\w+': (Error: )?/, ''));
      }
      await refresh();
    },
    [refresh],
  );

  const drop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) run(() => window.filetwin.openDroppedReport(file));
  };

  if (!state || !language) return null;
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: dropping is an extra. The button does the same.
    <div
      // Drawn again in another language.
      key={language}
      className={dragging ? 'app dragging' : 'app'}
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (event.currentTarget === event.target) setDragging(false);
      }}
      onDrop={drop}
    >
      <ToastProvider>
        <Setup
          state={state}
          error={error ?? state.error}
          run={run}
          onSettings={() => setSettings(true)}
        />
        {settings ? (
          <main className="results">
            <Settings
              state={state}
              run={run}
              onBack={() => setSettings(false)}
              onLanguage={(next) => {
                changeLanguage(next);
                refresh();
              }}
            />
          </main>
        ) : (
          <Results state={state} run={run} />
        )}
      </ToastProvider>
    </div>
  );
}
