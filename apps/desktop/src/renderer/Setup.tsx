import type { FolderState, PhoneReport, State } from '../shared/api';
import { formatAge, formatBytes, formatDate, formatFiles, isOld } from './text';

type Run = (action: () => Promise<unknown>) => void;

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
  return (
    <li className="folder">
      <div>
        <p className="path">{folder.path}</p>
        <p className="muted">
          {folder.drive}. {scanned}
        </p>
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

export function Setup({ state, error, run }: { state: State; error: string | null; run: Run }) {
  const { report, folders, progress } = state;
  const busy = progress !== null;
  const ready = report !== null && folders.length > 0;
  const searched = folders.some((folder) => folder.scannedAt !== null);
  return (
    <aside className="setup">
      <h1>FileTwin</h1>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <section className="card">
        <h2>1. Phone report</h2>
        {report ? (
          <Report report={report} />
        ) : (
          <p className="muted">
            Save a report in FileTwin on your phone, copy it here, and open it. You can also drop it
            on this window.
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
      <section className="card">
        <h2>2. Where to search</h2>
        {folders.length === 0 ? (
          <p className="muted">Choose the folders or drives where you keep copies.</p>
        ) : (
          <ul>
            {folders.map((folder) => (
              <Folder key={folder.id} folder={folder} busy={busy} run={run} />
            ))}
          </ul>
        )}
        <button
          type="button"
          className={report && folders.length === 0 ? '' : 'secondary'}
          disabled={busy}
          onClick={() => run(() => window.filetwin.chooseFolder())}
        >
          Add folder or drive
        </button>
      </section>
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
    </aside>
  );
}
