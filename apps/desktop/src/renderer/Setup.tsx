import { FILE_KINDS, type FileKind } from '@filetwin/core';
import type { FolderState, PhoneReport, Place, State } from '../shared/api';
import { driveName } from '../shared/reasons';
import { text } from './i18n';
import { Path } from './Path';
import { formatAge, formatDate, isOld } from './text';

type Run = (action: () => Promise<unknown>) => void;

function Report({ report }: { report: PhoneReport }) {
  const t = text().desktop.setup;
  return (
    <>
      <p className="name">{report.deviceName}</p>
      <p className="muted">{t.reportSize(report.files, report.bytes)}</p>
      <p className="muted">
        {t.scanned(formatDate(report.scannedAt), formatAge(report.scannedAt))}
      </p>
      {isOld(report.scannedAt) && <p className="notice">{t.old}</p>}
      {!report.complete && <p className="notice">{t.incomplete}</p>}
      {report.partialAccess && <p className="notice">{t.partial}</p>}
    </>
  );
}

function Folder({ folder, busy, run }: { folder: FolderState; busy: boolean; run: Run }) {
  const all = text();
  const t = all.desktop.setup;
  const scanned = folder.scannedAt
    ? t.searched(formatAge(folder.scannedAt), folder.complete)
    : t.notSearched;
  const other = all.common.sides[folder.place === 'a' ? 'b' : 'a'];
  return (
    <li className="folder">
      <div>
        <p>
          <Path>{folder.path}</Path>
        </p>
        <p className="muted">
          {driveName(folder.drive, all)}. {scanned}
        </p>
        {folder.leftOut.map((path) => (
          <p key={path} className="muted small">
            {t.leftOut(path, other)}
          </p>
        ))}
        {!folder.connected && (
          <p className="notice">
            {folder.scannedAt ? t.notConnectedUsing(formatDate(folder.scannedAt)) : t.notConnected}
          </p>
        )}
      </div>
      <button
        type="button"
        className="plain"
        disabled={busy}
        aria-label={t.removeFolder(folder.path)}
        onClick={() => run(() => window.filetwin.removeFolder(folder.id))}
      >
        {t.remove}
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
        {text().desktop.setup.addFolder}
      </button>
    </section>
  );
}

function Kinds({ state, run }: { state: State; run: Run }) {
  const t = text().desktop;
  const chosen = new Set(state.kinds);
  const toggle = (kind: FileKind) => {
    const next = new Set(chosen);
    if (next.has(kind)) next.delete(kind);
    else next.add(kind);
    if (next.size > 0) run(() => window.filetwin.setKinds([...next]));
  };
  return (
    <section className="card">
      <h2>{t.setup.kindsTitle}</h2>
      <div className="kinds">
        {FILE_KINDS.map((kind) => (
          <label key={kind}>
            <input
              type="checkbox"
              checked={chosen.has(kind)}
              disabled={state.progress !== null || (chosen.size === 1 && chosen.has(kind))}
              onChange={() => toggle(kind)}
            />
            {t.kinds[kind]}
          </label>
        ))}
      </div>
      <p className="muted small">{t.setup.kindsNote}</p>
    </section>
  );
}

function ModeSwitch({ state, run }: { state: State; run: Run }) {
  const t = text().desktop.modes;
  return (
    <fieldset className="modes" aria-label={t.label}>
      {(['phone', 'folders'] as const).map((mode) => (
        <button
          key={mode}
          type="button"
          aria-pressed={state.mode === mode}
          disabled={state.progress !== null}
          onClick={() => run(() => window.filetwin.setMode(mode))}
        >
          {t[mode]}
        </button>
      ))}
    </fieldset>
  );
}

interface SetupProps {
  state: State;
  error: string | null;
  run: Run;
  onSettings: () => void;
}

export function Setup({ state, error, run, onSettings }: SetupProps) {
  const { report, folders, progress, mode } = state;
  const busy = progress !== null;
  const mine = folders.filter((folder) =>
    mode === 'phone' ? folder.place === 'search' : folder.place !== 'search',
  );
  const has = (place: Place) => mine.some((folder) => folder.place === place);
  const ready = mode === 'phone' ? report !== null && has('search') : has('a') && has('b');
  const searched = mine.some((folder) => folder.scannedAt !== null);
  const all = text();
  const t = all.desktop.setup;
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
            <h2>{t.reportTitle}</h2>
            {report ? <Report report={report} /> : <p className="muted">{t.reportEmpty}</p>}
            <button
              type="button"
              className={report ? 'secondary' : ''}
              disabled={busy}
              onClick={() => run(() => window.filetwin.chooseReport())}
            >
              {report ? t.openAnother : t.openReport}
            </button>
          </section>
          <Folders
            title={t.searchTitle}
            empty={t.searchEmpty}
            place="search"
            state={state}
            next={report !== null}
            run={run}
          />
        </>
      ) : (
        <>
          <Folders
            title={t.sideTitle(1, all.common.sides.a)}
            empty={t.sideAEmpty}
            place="a"
            state={state}
            next
            run={run}
          />
          <Folders
            title={t.sideTitle(2, all.common.sides.b)}
            empty={t.sideBEmpty}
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
            {state.summary ? t.compareAgain : t.compare}
          </button>
          {searched && (
            <button
              type="button"
              className="plain"
              title={t.readAgainHint}
              onClick={() => run(() => window.filetwin.start(true))}
            >
              {t.readAgain}
            </button>
          )}
        </section>
      )}
      <p className="muted small">{t.promise}</p>
      <button type="button" className="plain settings-button" onClick={onSettings}>
        <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18">
          <path
            fill="currentColor"
            d="M19.4 13a7.5 7.5 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.7 7.7 0 0 0-1.7-1L15 3h-4l-.3 2.9a7.7 7.7 0 0 0-1.7 1l-2.5-1-2 3.5L6.6 11a7.5 7.5 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1c.5.4 1.1.7 1.7 1L11 21h4l.3-2.9c.6-.3 1.2-.6 1.7-1l2.5 1 2-3.5zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z"
          />
        </svg>
        {t.settings}
      </button>
    </aside>
  );
}
