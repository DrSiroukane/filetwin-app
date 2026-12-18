import { useCallback, useEffect, useState } from 'react';
import {
  APPEARANCES,
  type Appearance,
  type AppInfo,
  type Clearing,
  type State,
  type Storage,
} from '../shared/api';
import licences from './licences.json';
import { useToast } from './Toast';
import { formatBytes, formatCount } from './text';

type Run = (action: () => Promise<unknown>) => void;

const APPEARANCE_LABELS: Record<Appearance, string> = {
  auto: 'Auto',
  light: 'Light',
  dark: 'Dark',
};

/** Light or dark. Auto follows Windows (BR-UI-01). */
function AppearanceSwitch({ run }: { run: Run }) {
  const [appearance, setAppearance] = useState<Appearance | null>(null);
  useEffect(() => {
    window.filetwin.getAppearance().then(setAppearance);
  }, []);
  if (!appearance) return null;
  return (
    <fieldset className="modes appearance" aria-label="Appearance">
      {APPEARANCES.map((choice) => (
        <button
          key={choice}
          type="button"
          aria-pressed={appearance === choice}
          onClick={() =>
            run(async () => {
              await window.filetwin.setAppearance(choice);
              setAppearance(choice);
            })
          }
        >
          {APPEARANCE_LABELS[choice]}
        </button>
      ))}
    </fieldset>
  );
}

const DONE: Record<Clearing, string> = {
  hashes: 'FileTwin forgot the files it read.',
  answers: 'Your answers were forgotten.',
  report: 'The phone report was removed.',
  everything: 'FileTwin forgot everything.',
};

function SavedData({ state, run }: { state: State; run: Run }) {
  const toast = useToast();
  const [storage, setStorage] = useState<Storage | null>(null);
  const load = useCallback(() => window.filetwin.getStorage().then(setStorage), []);
  useEffect(() => {
    void state.summary?.revision;
    load();
  }, [load, state.summary?.revision]);
  if (!storage) return null;
  const busy = state.progress !== null;
  const clear = (what: Clearing) => () =>
    run(async () => {
      if (await window.filetwin.clearData(what)) toast(DONE[what]);
      await load();
    });
  return (
    <section className="card" aria-label="Saved data">
      <h2>Saved data</h2>
      <p className="muted">
        FileTwin remembers what it read, so a second search only reads new and changed files.
      </p>
      <dl className="facts-list">
        <dt>Size on the disk</dt>
        <dd>{formatBytes(storage.bytes)}</dd>
        <dt>Folders</dt>
        <dd>{formatCount(storage.folders)}</dd>
        <dt>Files known</dt>
        <dd>
          {formatCount(storage.files)}, of which {formatCount(storage.hashed)} read
        </dd>
        <dt>Answers about probable versions</dt>
        <dd>{formatCount(storage.answers)}</dd>
        <dt>Phone report</dt>
        <dd>{storage.report ? 'Saved' : 'None'}</dd>
      </dl>
      <div className="buttons">
        <button type="button" className="secondary" disabled={busy} onClick={clear('hashes')}>
          Forget read files
        </button>
        <button
          type="button"
          className="secondary"
          disabled={busy || storage.answers === 0}
          onClick={clear('answers')}
        >
          Forget answers
        </button>
        <button
          type="button"
          className="secondary"
          disabled={busy || !storage.report}
          onClick={clear('report')}
        >
          Remove the phone report
        </button>
        <button
          type="button"
          className="secondary danger"
          disabled={busy}
          onClick={clear('everything')}
        >
          Forget everything
        </button>
      </div>
      <p className="muted small">Each asks first. None of them changes or deletes your files.</p>
    </section>
  );
}

function About({ info }: { info: AppInfo | null }) {
  return (
    <section className="card" aria-label="About">
      <h2>About FileTwin</h2>
      {info && <p className="name">Version {info.version}</p>}
      <p>
        FileTwin finds which of your files already have a copy: the files of a phone on this
        computer, or the files of one folder in another.
      </p>
      <ul className="promises">
        <li>It only reports. It never changes, moves or deletes a file.</li>
        <li>It works without the internet. Nothing it finds leaves this computer by itself.</li>
        <li>It reads each file once, and remembers it until the file changes.</li>
      </ul>
    </section>
  );
}

function Licences({ run }: { run: Run }) {
  return (
    <section className="card" aria-label="Licences">
      <h2>Licences</h2>
      <p className="muted">FileTwin is built with these libraries. Their licences are below.</p>
      <ul className="licences">
        {licences.map((entry) => (
          <li key={`${entry.name}@${entry.version}`}>
            <details>
              <summary>
                {entry.name} {entry.version} <span className="muted">· {entry.licence}</span>
              </summary>
              <pre>{entry.text}</pre>
            </details>
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="plain"
        onClick={() => run(() => window.filetwin.openChromiumLicences())}
      >
        Show the licences of Chromium, which Electron includes
      </button>
    </section>
  );
}

function Help({ info, run }: { info: AppInfo | null; run: Run }) {
  const toast = useToast();
  return (
    <section className="card" aria-label="Help">
      <h2>Help</h2>
      <p className="muted">
        To report a problem, copy these details and paste them in your message. They contain
        versions and counts, but no file or folder names.
      </p>
      {info && (
        <p className="muted small">
          Electron {info.electron}, Chrome {info.chrome}. {info.system}
        </p>
      )}
      <div className="buttons">
        <button
          type="button"
          className="secondary"
          onClick={() =>
            run(async () => {
              await window.filetwin.copyTechnicalDetails();
              toast('Technical details copied.');
            })
          }
        >
          Copy technical details
        </button>
      </div>
    </section>
  );
}

export function Settings({ state, run, onBack }: { state: State; run: Run; onBack: () => void }) {
  const [info, setInfo] = useState<AppInfo | null>(null);
  useEffect(() => {
    window.filetwin.getAppInfo().then(setInfo);
  }, []);
  return (
    <div className="settings">
      <div className="heading">
        <button type="button" className="plain" onClick={onBack}>
          ← Back
        </button>
        <h2 className="title">Settings</h2>
      </div>
      <section className="card" aria-label="Appearance">
        <h2>Appearance</h2>
        <p className="muted">Auto follows the light or dark mode of Windows.</p>
        <AppearanceSwitch run={run} />
      </section>
      <SavedData state={state} run={run} />
      <About info={info} />
      <Licences run={run} />
      <Help info={info} run={run} />
    </div>
  );
}
