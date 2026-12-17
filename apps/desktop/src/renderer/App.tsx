import { type DragEvent, useCallback, useEffect, useState } from 'react';
import type { State } from '../shared/api';
import { Results } from './Results';
import { Setup } from './Setup';

export function App() {
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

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

  if (!state) return null;
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: dropping is an extra. The button does the same.
    <div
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
      <Setup state={state} error={error ?? state.error} run={run} />
      <Results state={state} run={run} />
    </div>
  );
}
