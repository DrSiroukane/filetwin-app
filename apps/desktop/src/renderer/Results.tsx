import {
  type KeyboardEvent,
  type PointerEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  type Direction,
  type DirectionSummary,
  type Mode,
  type Progress,
  RESULT_GROUPS,
  type ResultGroup,
  type Row,
  type State,
  type Summary,
} from '../shared/api';
import { ContextMenu, type MenuItem } from './ContextMenu';
import { FileDetails } from './FileDetails';
import { FileList } from './FileList';
import { useToast } from './Toast';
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

const FOLDER_EXPLANATIONS: Partial<Record<ResultGroup, string>> = {
  'not-checked': "FileTwin can't tell if these files are on the other side. Select one to see why.",
};

/** "A" for side A's files. */
const sideName = (direction: Direction) => direction.toUpperCase();
const otherName = (direction: Direction) => (direction === 'a' ? 'B' : 'A');

function Running({ progress, mode, run }: { progress: Progress; mode: Mode; run: Run }) {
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
          <p className="muted">
            {mode === 'phone'
              ? 'Only files with the same size as a phone file are read.'
              : 'Only files whose size is on both sides are read.'}
          </p>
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

/** Says plainly that every file has a copy, without suggesting to delete anything (BR-SAFE-02). */
function AllFound({ part }: { part: DirectionSummary }) {
  const { totals, direction } = part;
  const others = totals['not-found'].files + totals.probable.files + totals['not-checked'].files;
  if (others > 0 || totals.identical.files === 0) return null;
  return (
    <p className="success" role="status">
      {direction === 'phone'
        ? 'Every phone file has an identical copy in the folders you searched.'
        : `Every checked file from side ${sideName(direction)} has an identical copy on side ${otherName(direction)}.`}
    </p>
  );
}

function Directions({
  summary,
  direction,
  onChange,
}: {
  summary: Summary;
  direction: Direction;
  onChange: (direction: Direction) => void;
}) {
  return (
    <div className="directions" role="tablist" aria-label="Whose files">
      {summary.directions.map((part) => (
        <button
          key={part.direction}
          type="button"
          role="tab"
          aria-selected={part.direction === direction}
          onClick={() => onChange(part.direction)}
        >
          Files from side {sideName(part.direction)}
          <span className="muted">
            {' '}
            · {formatCount(part.totals['not-found'].files)} not on side {otherName(part.direction)}
          </span>
        </button>
      ))}
    </div>
  );
}

const MIN_WIDTH = 260;
const MAX_WIDTH = 720;
const WIDTH_KEY = 'details-width';

/** Between the list and the details. It can be dragged, or moved with the arrow keys. */
function Divider({ width, onChange }: { width: number; onChange: (width: number) => void }) {
  const set = (value: number) =>
    onChange(Math.round(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, value))));
  const drag = (event: PointerEvent<HTMLDivElement>) => {
    const start = event.clientX;
    const from = width;
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    const move = (moved: globalThis.PointerEvent) => set(from + start - moved.clientX);
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', () => handle.removeEventListener('pointermove', move), {
      once: true,
    });
  };
  const keys = (event: KeyboardEvent) => {
    const step = { ArrowLeft: 24, ArrowRight: -24, Home: MAX_WIDTH, End: -MAX_WIDTH }[event.key];
    if (!step) return;
    event.preventDefault();
    set(width + step);
  };
  return (
    // biome-ignore lint/a11y/useSemanticElements: a separator that can be moved has no element of its own.
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Width of the details"
      aria-valuenow={width}
      aria-valuemin={MIN_WIDTH}
      aria-valuemax={MAX_WIDTH}
      tabIndex={0}
      className="divider"
      onPointerDown={drag}
      onKeyDown={keys}
    />
  );
}

function Comparison({ summary, state, run }: { summary: Summary; state: State; run: Run }) {
  const [direction, setDirection] = useState<Direction>(
    summary.directions[0]?.direction ?? 'phone',
  );
  const [group, setGroup] = useState<ResultGroup>('not-found');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<'path' | 'size' | 'date'>('path');
  const [selected, setSelected] = useState<number | null>(null);
  const [menu, setMenu] = useState<{ row: Row; x: number; y: number } | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const [width, setWidth] = useState(
    () => Number(localStorage.getItem(WIDTH_KEY)) || MIN_WIDTH + 60,
  );
  const resize = (value: number) => {
    setWidth(value);
    localStorage.setItem(WIDTH_KEY, String(value));
  };
  const searchField = useRef<HTMLInputElement>(null);
  // Ctrl+F searches, and Escape closes the details.
  useEffect(() => {
    const keys = (event: globalThis.KeyboardEvent) => {
      if (event.ctrlKey && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        searchField.current?.focus();
        searchField.current?.select();
      } else if (event.key === 'Escape' && !event.defaultPrevented) {
        setSelected(null);
      }
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, []);
  const toast = useToast();

  const menuItems = (row: Row): MenuItem[] => {
    const items: MenuItem[] = [{ label: 'Show details', run: () => setSelected(row.index) }];
    if (state.mode === 'folders') {
      items.push({
        label: 'Show in Explorer',
        run: () => run(() => window.filetwin.showCopy(row.index, null)),
      });
    } else if (row.copies > 0) {
      items.push({
        label: 'Show the copy in Explorer',
        run: () => run(() => window.filetwin.showCopy(row.index, 0)),
      });
    }
    items.push({
      label: 'Copy path',
      run: () =>
        run(async () => {
          await window.filetwin.copyText(row.fullPath);
          toast('Path copied.');
        }),
    });
    return items;
  };

  const exportAs = (kind: 'phone' | 'csv') => () =>
    run(async () => {
      const path = await window.filetwin.exportResults(kind);
      if (!path) return;
      const where =
        kind === 'phone' ? '. Copy it to your phone and open it in FileTwin there.' : '';
      toast(`Saved as ${path}${where}`, {
        label: 'Show in folder',
        run: () => run(() => window.filetwin.showSaved()),
      });
    });

  const part =
    summary.directions.find((candidate) => candidate.direction === direction) ??
    summary.directions[0];
  if (!part) return null;
  const folders = state.mode === 'folders';
  return (
    <>
      {summary.directions.length > 1 && (
        <Directions
          summary={summary}
          direction={part.direction}
          onChange={(next) => {
            setDirection(next);
            setSelected(null);
          }}
        />
      )}
      {!part.complete && (
        <p className="notice">
          Some folders were not searched completely, so files without a copy are listed under "Not
          checked".
        </p>
      )}
      <AllFound part={part} />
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
            <strong>{formatCount(part.totals[name].files)}</strong>
            <span className="muted">{formatBytes(part.totals[name].bytes)}</span>
          </button>
        ))}
      </div>
      <div id="files" role="tabpanel" aria-label={LABELS[group]} className="panel">
        <p className="muted">{(folders && FOLDER_EXPLANATIONS[group]) || EXPLANATIONS[group]}</p>
        {group === 'not-found' && <p className="muted">Searched: {part.searched.join(', ')}</p>}
        <div className="toolbar">
          <input
            ref={searchField}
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
          {!folders && (
            <button type="button" className="secondary" onClick={exportAs('phone')}>
              Save for phone
            </button>
          )}
          <button type="button" className="secondary" onClick={exportAs('csv')}>
            Save as table
          </button>
        </div>
        <div className="split">
          <FileList
            key={`${part.direction} ${group} ${sort} ${search} ${summary.revision}`}
            query={{ direction: part.direction, group, search, sort }}
            selected={selected}
            onSelect={setSelected}
            onMenu={(row, x, y) => setMenu({ row, x, y })}
          />
          {selected !== null && <Divider width={width} onChange={resize} />}
          {selected !== null && (
            <FileDetails
              index={selected}
              width={width}
              revision={summary.revision}
              run={run}
              onClose={() => setSelected(null)}
            />
          )}
        </div>
      </div>
      {menu && (
        <ContextMenu x={menu.x} y={menu.y} items={menuItems(menu.row)} onClose={closeMenu} />
      )}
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

  const has = (place: string) => folders.some((folder) => folder.place === place);
  let content =
    state.mode === 'phone' ? (
      <div className="centered muted">
        <h2>Which phone files are already on this computer?</h2>
        <p>
          {!report
            ? 'Start by opening a report from your phone.'
            : !has('search')
              ? 'Now choose where to search for copies.'
              : 'Ready. Press Compare.'}
        </p>
      </div>
    ) : (
      <div className="centered muted">
        <h2>Which files of one place are already in the other?</h2>
        <p>
          {!has('a')
            ? 'Start by choosing a folder or drive for side A.'
            : !has('b')
              ? 'Now choose a folder or drive for side B.'
              : 'Ready. Choose the kinds of files, then press Compare.'}
        </p>
      </div>
    );
  if (progress) content = <Running progress={progress} mode={state.mode} run={run} />;
  else if (summary) {
    content = <Comparison key={version} summary={summary} state={state} run={run} />;
  }
  return <main className="results">{content}</main>;
}
