import { useEffect, useState } from 'react';
import {
  type Progress,
  RESULT_GROUPS,
  type ResultGroup,
  type State,
  type Summary,
} from '../shared/api';
import { FileDetails } from './FileDetails';
import { FileList } from './FileList';
import { formatBytes, formatCount, formatFiles } from './text';

type Run = (action: () => Promise<unknown>) => void;

const LABELS: Record<ResultGroup, string> = {
  'not-found': 'Not found',
  probable: 'Probably the same',
  identical: 'Identical',
  'not-checked': 'Not checked',
};

const EXPLANATIONS: Record<ResultGroup, string> = {
  'not-found': 'No file with the same content is in the folders you searched.',
  probable:
    'Not identical, but probably another version, such as a smaller copy made by a messaging app. Compare them, and say whether they are the same.',
  identical: 'At least one file with exactly the same content is in the folders you searched.',
  'not-checked': "FileTwin can't tell if these files are on the computer. Select one to see why.",
};

function Running({ progress, run }: { progress: Progress; run: Run }) {
  const { phase, files, filesTotal, bytes, bytesTotal } = progress;
  return (
    <div className="centered">
      <h2>
        {phase === 'listing'
          ? 'Looking for files…'
          : phase === 'details'
            ? 'Looking for other versions…'
            : 'Reading possible copies…'}
      </h2>
      {phase === 'details' && (
        <>
          <progress aria-label="Reading dates" value={files} max={Math.max(filesTotal, 1)} />
          <p>
            {formatCount(files)} of {formatFiles(filesTotal)}
          </p>
          <p className="muted">Only dates and sizes are read, once for each photo or video.</p>
        </>
      )}
      {phase === 'listing' && (
        <>
          <progress aria-label="Looking for files" />
          <p>{formatFiles(files)} found</p>
        </>
      )}
      {phase === 'reading' && (
        <>
          <progress aria-label="Reading files" value={bytes} max={Math.max(bytesTotal, 1)} />
          <p>
            {formatCount(files)} of {formatFiles(filesTotal)}, {formatBytes(bytes)} of{' '}
            {formatBytes(bytesTotal)}
          </p>
          <p className="muted">Only files with the same size as a phone file are read.</p>
        </>
      )}
      <button type="button" className="secondary" onClick={() => run(() => window.filetwin.stop())}>
        Stop
      </button>
    </div>
  );
}

function Problems({ problems }: { problems: State['problems'] }) {
  if (problems.count === 0) return null;
  return (
    <details className="notice">
      <summary>
        {problems.count === 1
          ? '1 file or folder could not be opened'
          : `${formatCount(problems.count)} files or folders could not be opened`}
      </summary>
      <ul>
        {problems.examples.map((path) => (
          <li key={path}>{path}</li>
        ))}
      </ul>
      {problems.count > problems.examples.length && <p>And others.</p>}
    </details>
  );
}

function Comparison({ summary, state, run }: { summary: Summary; state: State; run: Run }) {
  const [group, setGroup] = useState<ResultGroup>('not-found');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<'path' | 'size' | 'date'>('path');
  const [selected, setSelected] = useState<number | null>(null);
  const [saved, setSaved] = useState<{ kind: 'phone' | 'csv'; path: string | null } | null>(null);

  const exportAs = (kind: 'phone' | 'csv') => () =>
    run(async () => setSaved({ kind, path: await window.filetwin.exportResults(kind) }));

  return (
    <>
      {!summary.complete && (
        <p className="notice">
          Some folders were not searched completely, so files without a copy are listed under "Not
          checked".
        </p>
      )}
      <Problems problems={state.problems} />
      <div className="tabs" role="tablist" aria-label="Results">
        {RESULT_GROUPS.map((name) => (
          <button
            key={name}
            type="button"
            role="tab"
            aria-selected={name === group}
            aria-controls="files"
            onClick={() => {
              setGroup(name);
              setSelected(null);
            }}
          >
            <span>{LABELS[name]}</span>
            <strong>{formatCount(summary.totals[name].files)}</strong>
            <span className="muted">{formatBytes(summary.totals[name].bytes)}</span>
          </button>
        ))}
      </div>
      <div id="files" role="tabpanel" aria-label={LABELS[group]} className="panel">
        <p className="muted">{EXPLANATIONS[group]}</p>
        {group === 'not-found' && (
          <p className="muted">Searched: {state.folders.map((folder) => folder.path).join(', ')}</p>
        )}
        <div className="toolbar">
          <input
            type="search"
            placeholder="Search names and folders"
            aria-label="Search names and folders"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <label>
            Sort by{' '}
            <select value={sort} onChange={(event) => setSort(event.target.value as typeof sort)}>
              <option value="path">Folder</option>
              <option value="size">Largest first</option>
              <option value="date">Newest first</option>
            </select>
          </label>
          <span className="spacer" />
          <button type="button" className="secondary" onClick={exportAs('phone')}>
            Save for phone
          </button>
          <button type="button" className="secondary" onClick={exportAs('csv')}>
            Save as table
          </button>
        </div>
        {saved?.path && (
          <p className="success" role="status">
            Saved as {saved.path}
            {saved.kind === 'phone' && '. Copy it to your phone and open it in FileTwin there.'}
          </p>
        )}
        <div className="split">
          <FileList
            key={`${group} ${sort} ${search} ${summary.revision}`}
            query={{ group, search, sort }}
            selected={selected}
            onSelect={setSelected}
          />
          {selected !== null && (
            <FileDetails
              index={selected}
              revision={summary.revision}
              run={run}
              onClose={() => setSelected(null)}
            />
          )}
        </div>
      </div>
    </>
  );
}

export function Results({ state, run }: { state: State; run: Run }) {
  const { progress, summary, report, folders } = state;
  // A new comparison starts with a fresh screen.
  const [version, setVersion] = useState(0);
  const comparedAt = summary?.comparedAt;
  useEffect(() => {
    if (comparedAt) setVersion(comparedAt);
  }, [comparedAt]);

  let content = (
    <div className="centered muted">
      <h2>Which phone files are already on this computer?</h2>
      <p>
        {!report
          ? 'Start by opening a report from your phone.'
          : folders.length === 0
            ? 'Now choose where to search for copies.'
            : 'Ready. Press Compare.'}
      </p>
    </div>
  );
  if (progress) content = <Running progress={progress} run={run} />;
  else if (summary) {
    content = <Comparison key={version} summary={summary} state={state} run={run} />;
  }
  return <main className="results">{content}</main>;
}
