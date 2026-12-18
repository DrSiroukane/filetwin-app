import { FILE_KINDS, type FileKind } from '@filetwin/core';
import { useEffect, useState } from 'react';
import {
  APPEARANCES,
  type Appearance,
  type FolderState,
  type Mode,
  type PhoneReport,
  type Place,
  type State,
} from '../shared/api';
import { formatAge, formatBytes, formatDate, formatFiles, isOld } from './text';

type Run = (action: () => Promise<unknown>) => void;

const KIND_LABELS: Record<FileKind, string> = {
  images: 'Images',
  videos: 'Videos',
  audio: 'Audio',
  documents: 'Documents',
  archives: 'Archives',
  other: 'Other files',
};

const MODE_LABELS: Record<Mode, string> = {
  phone: 'Phone and computer',
  folders: 'Two folders',
};

function Report({ report }: { report: PhoneReport }) {
  return (
    <>
      <p className="name">{report.deviceName}</p>
      <p className="muted">
        {formatFiles(report.files)}, {formatBytes(report.bytes)}
      </p>
      <p className="muted">
        Scanned {formatDate(report.scannedAt)} ({formatAge(report.scannedAt)})
      </p>
      {isOld(report.scannedAt) && (
        <p className="notice">This report is old. Files on the phone may have changed since.</p>
      )}
      {!report.complete && <p className="notice">The phone scan didn't finish.</p>}
      {report.partialAccess && (
        <p className="notice">
          This report covers only the photos and videos shared with FileTwin.
        </p>
      )}
    </>
  );
}

function Folder({ folder, busy, run }: { folder: FolderState; busy: boolean; run: Run }) {
  const scanned = folder.scannedAt
    ? `Searched ${formatAge(folder.scannedAt)}${folder.complete ? '' : ', not completely'}`
    : 'Not searched yet';
  const other = folder.place === 'a' ? 'B' : 'A';
  return (
    <li className="folder">
      <div>
        <p className="path">{folder.path}</p>
        <p className="muted">
          {folder.drive}. {scanned}
        </p>
        {folder.leftOut.map((path) => (
          <p key={path} className="muted small">
            {path} is on side {other}, so it is left out here.
          </p>
        ))}
        {!folder.connected && (
          <p className="notice">
            {folder.scannedAt
              ? `Not connected. Using the search from ${formatDate(folder.scannedAt)}.`
              : 'Not connected. Connect it to search it.'}
          </p>
        )}
      </div>
      <button
        type="button"
        className="plain"
        disabled={busy}
        aria-label={`Remove ${folder.path}`}
        onClick={() => run(() => window.filetwin.removeFolder(folder.id))}
      >
        Remove
      </button>
    </li>
  );
}

interface FoldersProps {
  title: string;
  empty: string;
  place: Place;
  state: State;
  /** Whether adding a folder is the next thing to do. */
  next: boolean;
  run: Run;
}

function Folders({ title, empty, place, state, next, run }: FoldersProps) {
  const busy = state.progress !== null;
  const folders = state.folders.filter((folder) => folder.place === place);
  return (
    <section className="card" aria-label={title}>
      <h2>{title}</h2>
      {folders.length === 0 ? (
        <p className="muted">{empty}</p>
      ) : (
        <ul>
          {folders.map((folder) => (
            <Folder key={folder.id} folder={folder} busy={busy} run={run} />
          ))}
        </ul>
      )}
      <button
        type="button"
        className={next && folders.length === 0 ? '' : 'secondary'}
        disabled={busy}
        onClick={() => run(() => window.filetwin.chooseFolder(place))}
      >
        Add folder or drive
      </button>
    </section>
  );
}

function Kinds({ state, run }: { state: State; run: Run }) {
  const chosen = new Set(state.kinds);
  const toggle = (kind: FileKind) => {
    const next = new Set(chosen);
    if (next.has(kind)) next.delete(kind);
    else next.add(kind);
    if (next.size > 0) run(() => window.filetwin.setKinds([...next]));
  };
  return (
    <section className="card">
      <h2>3. Kinds of files to check</h2>
      <div className="kinds">
        {FILE_KINDS.map((kind) => (
          <label key={kind}>
            <input
              type="checkbox"
              checked={chosen.has(kind)}
              disabled={state.progress !== null || (chosen.size === 1 && chosen.has(kind))}
              onChange={() => toggle(kind)}
            />
            {KIND_LABELS[kind]}
          </label>
        ))}
      </div>
      <p className="muted small">
        Copies are found whatever their kind, even with another extension.
      </p>
    </section>
  );
}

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
          title={choice === 'auto' ? 'Follows the light or dark mode of Windows' : undefined}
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

function ModeSwitch({ state, run }: { state: State; run: Run }) {
  return (
    <fieldset className="modes" aria-label="What to compare">
      {(['phone', 'folders'] as const).map((mode) => (
        <button
          key={mode}
          type="button"
          aria-pressed={state.mode === mode}
          disabled={state.progress !== null}
          onClick={() => run(() => window.filetwin.setMode(mode))}
        >
          {MODE_LABELS[mode]}
        </button>
      ))}
    </fieldset>
  );
}

export function Setup({ state, error, run }: { state: State; error: string | null; run: Run }) {
  const { report, folders, progress, mode } = state;
  const busy = progress !== null;
  const mine = folders.filter((folder) =>
    mode === 'phone' ? folder.place === 'search' : folder.place !== 'search',
  );
  const has = (place: Place) => mine.some((folder) => folder.place === place);
  const ready = mode === 'phone' ? report !== null && has('search') : has('a') && has('b');
  const searched = mine.some((folder) => folder.scannedAt !== null);
  return (
    <aside className="setup">
      <h1>FileTwin</h1>
      <ModeSwitch state={state} run={run} />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {mode === 'phone' ? (
        <>
          <section className="card">
            <h2>1. Phone report</h2>
            {report ? (
              <Report report={report} />
            ) : (
              <p className="muted">
                Save a report in FileTwin on your phone, copy it here, and open it. You can also
                drop it on this window.
              </p>
            )}
            <button
              type="button"
              className={report ? 'secondary' : ''}
              disabled={busy}
              onClick={() => run(() => window.filetwin.chooseReport())}
            >
              {report ? 'Open another report' : 'Open report'}
            </button>
          </section>
          <Folders
            title="2. Where to search"
            empty="Choose the folders or drives where you keep copies."
            place="search"
            state={state}
            next={report !== null}
            run={run}
          />
        </>
      ) : (
        <>
          <Folders
            title="1. Side A"
            empty="Choose a folder or drive, such as the one you copy files from."
            place="a"
            state={state}
            next
            run={run}
          />
          <Folders
            title="2. Side B"
            empty="Choose where copies may be, such as a USB drive or a backup."
            place="b"
            state={state}
            next={has('a')}
            run={run}
          />
          <Kinds state={state} run={run} />
        </>
      )}
      {ready && !busy && (
        <section className="actions">
          <button type="button" onClick={() => run(() => window.filetwin.start(false))}>
            {state.summary ? 'Compare again' : 'Compare'}
          </button>
          {searched && (
            <button
              type="button"
              className="plain"
              title="Normally, files that look unchanged are not read again."
              onClick={() => run(() => window.filetwin.start(true))}
            >
              Compare and read every file again
            </button>
          )}
        </section>
      )}
      <p className="muted small">FileTwin never changes or deletes your files.</p>
      <AppearanceSwitch run={run} />
    </aside>
  );
}
