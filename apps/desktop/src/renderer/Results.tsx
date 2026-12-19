import { coverage, DESCENDING_FIRST, type FileKind, SORTS, type SortKey } from '@filetwin/core';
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
import { type Picking, VIEWS, type ViewMode } from './browse';
import { ContextMenu, type MenuItem } from './ContextMenu';
import { DetailsTable } from './DetailsTable';
import { FileDetails } from './FileDetails';
import { FileList } from './FileList';
import { FolderView } from './FolderView';
import { GridView } from './GridView';
import { format, rightToLeft, text } from './i18n';
import { Path } from './Path';
import { useToast } from './Toast';
import { formatBytes, formatCount } from './text';

type Run = (action: () => Promise<unknown>) => void;

/** "A" for side A's files, in the user's language. */
const sideName = (direction: Direction) => text().common.sides[direction === 'b' ? 'b' : 'a'];
const otherName = (direction: Direction) => text().common.sides[direction === 'a' ? 'b' : 'a'];

function Running({ progress, mode, run }: { progress: Progress; mode: Mode; run: Run }) {
  const { phase, files, filesTotal, bytes, bytesTotal } = progress;
  const t = text().desktop.results;
  return (
    <div className="centered">
      <h2>{phase === 'listing' ? t.listing : phase === 'details' ? t.details : t.reading}</h2>
      {phase === 'details' && (
        <>
          <progress aria-label={t.readingDates} value={files} max={Math.max(filesTotal, 1)} />
          <p>{t.progress(files, filesTotal)}</p>
          <p className="muted">{t.detailsNote}</p>
        </>
      )}
      {phase === 'listing' && (
        <>
          <progress aria-label={t.listing} />
          <p>{t.found(files)}</p>
        </>
      )}
      {phase === 'reading' && (
        <>
          <progress aria-label={t.readingFiles} value={bytes} max={Math.max(bytesTotal, 1)} />
          <p>
            {t.progress(files, filesTotal)}, {t.progressBytes(bytes, bytesTotal)}
          </p>
          <p className="muted">{mode === 'phone' ? t.phoneNote : t.foldersNote}</p>
        </>
      )}
      <button type="button" className="secondary" onClick={() => run(() => window.filetwin.stop())}>
        {t.stop}
      </button>
    </div>
  );
}

function Problems({ problems }: { problems: State['problems'] }) {
  if (problems.count === 0) return null;
  const t = text().desktop.results;
  return (
    <details className="notice">
      <summary>{t.problems(problems.count)}</summary>
      <ul>
        {problems.examples.map((path) => (
          <li key={path}>
            <Path>{path}</Path>
          </li>
        ))}
      </ul>
      {problems.count > problems.examples.length && <p>{t.andOthers}</p>}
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
        ? text().desktop.results.allFoundPhone
        : text().desktop.results.allFoundSide(sideName(direction), otherName(direction))}
    </p>
  );
}

/** How much of this side is already on the other, counting identical copies only (BR-UI-09). */
function Coverage({ part }: { part: DirectionSummary }) {
  const { copied, probable, all, share } = coverage(part.totals);
  if (all.files === 0) return null;
  const { direction } = part;
  const common = text().common;
  const t = text().desktop.results;
  const percent = format().percent(share);
  const title =
    direction === 'phone'
      ? t.sharePhone(percent)
      : t.shareSide(percent, sideName(direction), otherName(direction));
  return (
    <section className="coverage" aria-label={title}>
      <strong className="percent" aria-hidden="true">
        {percent}
      </strong>
      <div>
        <p className="share">{title}</p>
        <div className="bar" aria-hidden="true">
          <span style={{ width: `${Math.min(share, 1) * 100}%` }} />
        </div>
        <p>{common.coverage.amount(copied.files, all.files, copied.bytes, all.bytes)}</p>
        <p className="muted">
          {probable.files > 0 && `${common.coverage.probable(probable.files)} `}
          {common.coverage.identicalOnly}
        </p>
      </div>
    </section>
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
  const t = text().desktop.results;
  return (
    <div className="directions" role="tablist" aria-label={t.whose}>
      {summary.directions.map((part) => (
        <button
          key={part.direction}
          type="button"
          role="tab"
          aria-selected={part.direction === direction}
          onClick={() => onChange(part.direction)}
        >
          {t.filesFrom(sideName(part.direction))}
          <span className="muted">
            {' '}
            · {t.notOn(part.totals['not-found'].files, otherName(part.direction))}
          </span>
        </button>
      ))}
    </div>
  );
}

const MIN_WIDTH = 260;
const MAX_WIDTH = 720;
const WIDTH_KEY = 'details-width';
const VIEW_KEY = 'results-view';
const SORT_KEY = 'results-sort';

const savedView = (): ViewMode =>
  VIEWS.find((view) => view === localStorage.getItem(VIEW_KEY)) ?? 'list';
const savedSort = (): SortKey =>
  SORTS.find((sort) => sort === localStorage.getItem(SORT_KEY)) ?? 'folder';

/** Between the list and the details. It can be dragged, or moved with the arrow keys. */
function Divider({ width, onChange }: { width: number; onChange: (width: number) => void }) {
  // In Arabic the details are on the left, so moving towards the list is to the right.
  const towardsList = rightToLeft() ? -1 : 1;
  const set = (value: number) =>
    onChange(Math.round(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, value))));
  const drag = (event: PointerEvent<HTMLDivElement>) => {
    const start = event.clientX;
    const from = width;
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    const move = (moved: globalThis.PointerEvent) =>
      set(from + (start - moved.clientX) * towardsList);
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', () => handle.removeEventListener('pointermove', move), {
      once: true,
    });
  };
  const keys = (event: KeyboardEvent) => {
    const step = {
      ArrowLeft: 24 * towardsList,
      ArrowRight: -24 * towardsList,
      Home: MAX_WIDTH,
      End: -MAX_WIDTH,
    }[event.key];
    if (!step) return;
    event.preventDefault();
    set(width + step);
  };
  return (
    // biome-ignore lint/a11y/useSemanticElements: a separator that can be moved has no element of its own.
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={text().desktop.results.width}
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
  const [sort, setSort] = useState<SortKey>(savedSort);
  const [reversed, setReversed] = useState(false);
  const [kind, setKind] = useState<FileKind | null>(null);
  const [year, setYear] = useState<number | null>(null);
  // Remembered (BR-UI-08). The grid needs the files on this computer, so not the phone's.
  const [chosenView, setView] = useState<ViewMode>(savedView);
  const views = VIEWS.filter((option) => option !== 'grid' || state.mode === 'folders');
  const view = views.includes(chosenView) ? chosenView : 'list';
  const showAs = (next: ViewMode) => {
    setView(next);
    localStorage.setItem(VIEW_KEY, next);
  };
  const sortBy = (next: SortKey, reverse = false) => {
    setSort(next);
    setReversed(reverse);
    localStorage.setItem(SORT_KEY, next);
  };
  // The years to filter by, and the totals of what is shown.
  // Identical files of two places chosen for the Recycle Bin, with their sizes (BR-SAFE-04).
  const [picked, setPicked] = useState<ReadonlyMap<number, number>>(new Map());
  const [shown, setShown] = useState<{ total: number; bytes: number; years: number[] } | null>(
    null,
  );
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
  const t = text().desktop.results;

  const menuItems = (row: Row): MenuItem[] => {
    const items: MenuItem[] = [{ label: t.menu.details, run: () => setSelected(row.index) }];
    if (state.mode === 'folders') {
      items.push({
        label: t.menu.show,
        run: () => run(() => window.filetwin.showCopy(row.index, null)),
      });
    } else if (row.copies > 0) {
      items.push({
        label: t.menu.showCopy,
        run: () => run(() => window.filetwin.showCopy(row.index, 0)),
      });
    }
    items.push({
      label: t.menu.copyPath,
      run: () =>
        run(async () => {
          await window.filetwin.copyText(row.fullPath);
          toast(t.pathCopied);
        }),
    });
    return items;
  };

  const exportAs = (kind: 'phone' | 'csv') => () =>
    run(async () => {
      const path = await window.filetwin.exportResults(kind);
      if (!path) return;
      toast(kind === 'phone' ? t.savedForPhone(path) : t.saved(path), {
        label: t.showInFolder,
        run: () => run(() => window.filetwin.showSaved()),
      });
    });

  const part =
    summary.directions.find((candidate) => candidate.direction === direction) ??
    summary.directions[0];
  const query = {
    direction: part?.direction ?? direction,
    group,
    search,
    sort,
    reversed,
    kinds: kind ? [kind] : [],
    year,
  };
  const queryKey = `${JSON.stringify(query)} ${summary.revision}`;
  // queryKey stands for the query, which is a new object each time.
  useEffect(() => {
    let current = true;
    setPicked(new Map());
    window.filetwin
      .getRows({ ...query, offset: 0, limit: 1 })
      .then(({ total, bytes, years }) => current && setShown({ total, bytes, years }));
    return () => {
      current = false;
    };
  }, [queryKey]);
  if (!part) return null;
  const folders = state.mode === 'folders';
  // The phone has photos and videos. Two places have the kinds the user chose.
  const kinds: FileKind[] = folders ? state.kinds : ['images', 'videos'];
  const narrowed = search.trim() !== '' || kind !== null || year !== null;
  const browse = text().common.browse;
  const descending = DESCENDING_FIRST[sort] !== reversed;
  const select = (index: number | null) => setSelected(index);
  const choose = t.selection;
  const picking: Picking | undefined =
    folders && group === 'identical'
      ? {
          has: (index) => picked.has(index),
          change: (rows, on) =>
            setPicked((current) => {
              const next = new Map(current);
              for (const row of rows) {
                if (on) next.set(row.index, row.size);
                else next.delete(row.index);
              }
              return next;
            }),
        }
      : undefined;
  const pickedBytes = [...picked.values()].reduce((total, size) => total + size, 0);
  // Windows asks first, and only checked files go (BR-SAFE-04 to BR-SAFE-06).
  const toRecycleBin = () =>
    run(async () => {
      const done = await window.filetwin.trashFiles([...picked.keys()]);
      if (!done) return;
      setPicked(new Map());
      toast(
        [done.moved > 0 && choose.moved(done.moved), done.failed > 0 && choose.failed(done.failed)]
          .filter(Boolean)
          .join(' '),
      );
    });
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
      <Coverage part={part} />
      {!part.complete && <p className="notice">{t.incomplete}</p>}
      <AllFound part={part} />
      <Problems problems={state.problems} />
      <div className="tabs" role="tablist" aria-label={t.tabs}>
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
            <span>{text().common.results[name]}</span>
            <strong>{formatCount(part.totals[name].files)}</strong>
            <span className="muted">{formatBytes(part.totals[name].bytes)}</span>
          </button>
        ))}
      </div>
      <div id="files" role="tabpanel" aria-label={text().common.results[group]} className="panel">
        <p className="muted">
          {folders && group === 'not-checked' ? t.notCheckedOtherSide : t.explanations[group]}
        </p>
        {group === 'not-found' && <p className="muted">{t.searched(part.searched)}</p>}
        <div className="toolbar">
          <input
            ref={searchField}
            type="search"
            placeholder={t.search}
            aria-label={t.search}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <fieldset className="modes view" aria-label={browse.views.label}>
            {views.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={view === option}
                onClick={() => showAs(option)}
              >
                {browse.views[option]}
              </button>
            ))}
          </fieldset>
          {view !== 'folders' && (
            <>
              <label>
                {browse.sort.label}{' '}
                <select value={sort} onChange={(event) => sortBy(event.target.value as SortKey)}>
                  {SORTS.map((option) => (
                    <option key={option} value={option}>
                      {browse.sort[option]}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="secondary order"
                aria-label={browse.reverse}
                aria-pressed={reversed}
                title={browse.reverse}
                onClick={() => setReversed(!reversed)}
              >
                {descending ? '↓' : '↑'}
              </button>
            </>
          )}
          {kinds.length > 1 && (
            <label>
              {browse.kind}{' '}
              <select
                value={kind ?? ''}
                onChange={(event) => setKind((event.target.value || null) as FileKind | null)}
              >
                <option value="">{browse.allKinds}</option>
                {kinds.map((option) => (
                  <option key={option} value={option}>
                    {text().desktop.kinds[option]}
                  </option>
                ))}
              </select>
            </label>
          )}
          {(shown?.years.length ?? 0) > 0 && (
            <label>
              {browse.year}{' '}
              <select
                value={year ?? ''}
                onChange={(event) =>
                  setYear(event.target.value ? Number(event.target.value) : null)
                }
              >
                <option value="">{browse.allYears}</option>
                {shown?.years.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>
          )}
          {narrowed && shown && (
            <span className="muted" aria-live="polite">
              {browse.shown(shown.total, shown.bytes)}
            </span>
          )}
          {picking && picked.size > 0 && (
            <span className="picked">
              <strong aria-live="polite">{choose.selected(picked.size, pickedBytes)}</strong>
              <button type="button" onClick={toRecycleBin}>
                {choose.move}
              </button>
              <button type="button" className="secondary" onClick={() => setPicked(new Map())}>
                {choose.clear}
              </button>
            </span>
          )}
          <span className="spacer" />
          {!folders && (
            <button type="button" className="secondary" onClick={exportAs('phone')}>
              {t.saveForPhone}
            </button>
          )}
          <button type="button" className="secondary" onClick={exportAs('csv')}>
            {t.saveTable}
          </button>
        </div>
        <div className="split">
          {view === 'list' && (
            <FileList
              key={queryKey}
              query={query}
              selected={selected}
              onSelect={select}
              picking={picking}
              onMenu={(row, x, y) => setMenu({ row, x, y })}
            />
          )}
          {view === 'details' && (
            <DetailsTable
              key={queryKey}
              query={query}
              selected={selected}
              onSelect={select}
              picking={picking}
              onMenu={(row, x, y) => setMenu({ row, x, y })}
              onSort={(column) => (column === sort ? setReversed(!reversed) : sortBy(column))}
            />
          )}
          {view === 'grid' && (
            <GridView
              key={queryKey}
              query={query}
              revision={summary.revision}
              selected={selected}
              onSelect={select}
              picking={picking}
              onMenu={(row, x, y) => setMenu({ row, x, y })}
            />
          )}
          {view === 'folders' && (
            <FolderView
              key={queryKey}
              query={query}
              selected={selected}
              onSelect={select}
              onMenu={(row, x, y) => setMenu({ row, x, y })}
            />
          )}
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
  const t = text().desktop.results;
  let content =
    state.mode === 'phone' ? (
      <div className="centered muted">
        <h2>{t.phoneTitle}</h2>
        <p>{!report ? t.noReport : !has('search') ? t.noSearch : t.readyPhone}</p>
      </div>
    ) : (
      <div className="centered muted">
        <h2>{t.foldersTitle}</h2>
        <p>{!has('a') ? t.noSideA : !has('b') ? t.noSideB : t.readyFolders}</p>
      </div>
    );
  if (progress) content = <Running progress={progress} mode={state.mode} run={run} />;
  else if (summary) {
    content = <Comparison key={version} summary={summary} state={state} run={run} />;
  }
  return <main className="results">{content}</main>;
}
