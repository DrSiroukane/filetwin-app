import { byMonth, type FileKind, kindOf } from '@filetwin/core';
import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import type { Row, Thumbnail } from '../shared/api';
import { PAGE, type Picking, type Query, splitPath, usePagedRows, usePickClick } from './browse';
import { rightToLeft, text } from './i18n';
import { formatBytes, formatMonth } from './text';

/** Shown when Windows gives no picture. */
const GLYPHS: Record<FileKind, string> = {
  images: '\u{1F5BC}\uFE0F',
  videos: '\u{1F39E}\uFE0F',
  audio: '\u{1F3B5}',
  documents: '\u{1F4C4}',
  archives: '\u{1F5DC}\uFE0F',
  other: '\u{1F4E6}',
};

/** Pictures already made, by comparison and file. */
const made = new Map<string, Thumbnail>();
const PARALLEL = 4;
let running = 0;
const waiting: (() => void)[] = [];

/** Asks Windows for a few pictures at a time, so that scrolling stays smooth. */
async function thumbnailOf(key: string, index: number): Promise<Thumbnail> {
  const known = made.get(key);
  if (known) return known;
  if (running >= PARALLEL) await new Promise<void>((resolve) => waiting.push(resolve));
  running++;
  try {
    const thumbnail = await window.filetwin.getThumbnail(index);
    if (made.size > 5000) made.clear();
    made.set(key, thumbnail);
    return thumbnail;
  } finally {
    running--;
    waiting.shift()?.();
  }
}

interface CellProps {
  row: Row;
  position: number;
  revision: number;
  selected: boolean;
  onSelect: (index: number) => void;
  onMenu: (row: Row, x: number, y: number) => void;
  /** Undefined where files can't be chosen. */
  picked: boolean | undefined;
  onPick: (shift: boolean) => void;
}

function Cell({ row, position, revision, selected, onSelect, onMenu, picked, onPick }: CellProps) {
  const key = `${revision} ${row.index}`;
  const [thumbnail, setThumbnail] = useState(() => made.get(key) ?? null);
  const button = useRef<HTMLButtonElement>(null);
  // Only when it comes into view.
  useEffect(() => {
    const element = button.current;
    if (thumbnail || !element) return;
    let shown = true;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      thumbnailOf(key, row.index).then((made) => shown && setThumbnail(made));
    });
    observer.observe(element);
    return () => {
      shown = false;
      observer.disconnect();
    };
  }, [key, row.index, thumbnail]);
  const { name } = splitPath(row.path);
  const cloudOnly = thumbnail?.cloudOnly === true;
  return (
    <div className={picked ? 'cell-box picked' : 'cell-box'}>
      {picked !== undefined && (
        <input
          type="checkbox"
          className="pick"
          aria-label={text().desktop.results.selection.check(row.path)}
          checked={picked}
          onChange={() => {}}
          onClick={(event) => onPick(event.shiftKey)}
        />
      )}
      <button
        ref={button}
        type="button"
        className="cell"
        aria-pressed={selected}
        data-position={position}
        title={cloudOnly ? text().desktop.results.cloudOnly : undefined}
        onClick={(event) =>
          picked !== undefined && event.ctrlKey ? onPick(false) : onSelect(row.index)
        }
        onContextMenu={(event) => {
          event.preventDefault();
          onMenu(row, event.clientX, event.clientY);
        }}
      >
        <span className="picture">
          {thumbnail?.url ? (
            <img src={thumbnail.url} alt="" />
          ) : (
            <span className="glyph" aria-hidden="true">
              {cloudOnly ? '\u2601\uFE0F' : GLYPHS[kindOf(row.path)]}
            </span>
          )}
        </span>
        <bdi dir="ltr" className="cell-name">
          {name}
        </bdi>
        <span className="muted">{formatBytes(row.size)}</span>
      </button>
    </div>
  );
}

interface GridViewProps {
  query: Query;
  /** Pictures are kept for one comparison. */
  revision: number;
  selected: number | null;
  onSelect: (index: number) => void;
  onMenu: (row: Row, x: number, y: number) => void;
  picking?: Picking | undefined;
}

const timeOf = (row: Row) => (row.modifiedAt ? Date.parse(row.modifiedAt) : undefined);

/**
 * Files as pictures from Windows, more of them as the user scrolls. Sorted by date, the months are
 * headings. Mounted again for each query.
 */
export function GridView({ query, revision, selected, onSelect, onMenu, picking }: GridViewProps) {
  const container = useRef<HTMLDivElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const { total, rows, load } = usePagedRows(query);
  const [pages, setPages] = useState(1);
  useEffect(() => {
    for (let page = 0; page < pages; page++) load(page);
  }, [pages, load]);
  // The next page when the end comes into view.
  const loadedPages = Math.ceil(rows.size / PAGE);
  useEffect(() => {
    const element = end.current;
    if (!element || total === null || pages * PAGE >= total || loadedPages < pages) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) setPages((count) => count + 1);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [total, pages, loadedPages]);

  const loaded: Row[] = [];
  for (let i = 0; rows.has(i); i++) loaded.push(rows.get(i) as Row);
  const sections = query.sort === 'date' ? byMonth(loaded, timeOf) : [{ month: -1, items: loaded }];
  const pick = usePickClick(picking, (position) => loaded[position]);

  /** The arrow keys move through the squares, a row at a time up and down. */
  const keys = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement;
    const position = Number(target.dataset.position ?? -1);
    if (event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey)) {
      const row = loaded[position];
      if (!row) return;
      const box = target.getBoundingClientRect();
      event.preventDefault();
      onMenu(row, box.left + 24, box.bottom - 8);
      return;
    }
    const cells = [...(container.current?.querySelectorAll<HTMLElement>('.cell') ?? [])];
    const top = cells[0]?.offsetTop;
    const columns = Math.max(1, cells.filter((cell) => cell.offsetTop === top).length);
    const sideways = rightToLeft() ? -1 : 1;
    const step = {
      ArrowRight: sideways,
      ArrowLeft: -sideways,
      ArrowDown: columns,
      ArrowUp: -columns,
    }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = Math.max(0, Math.min(loaded.length - 1, position + step));
    const row = loaded[next];
    if (!row) return;
    onSelect(row.index);
    cells[next]?.focus();
    cells[next]?.scrollIntoView({ block: 'nearest' });
  };

  const t = text().desktop.results;
  if (total === 0) return <p className="empty muted">{query.search ? t.noMatch : t.noFiles}</p>;
  let position = 0;
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the keys reach it from the squares, which are buttons.
    <div className="grid-view" ref={container} onKeyDown={keys}>
      {sections.map(({ month, items }) => (
        <section
          key={`${month} ${items[0]?.index}`}
          aria-label={month >= 0 ? formatMonth(month) : t.grid}
        >
          {month >= 0 && <h3>{formatMonth(month)}</h3>}
          <div className="cells">
            {items.map((row) => (
              <Cell
                key={row.index}
                row={row}
                picked={picking?.has(row.index)}
                onPick={(
                  (at) => (shift: boolean) =>
                    pick(row, at, shift)
                )(position)}
                position={position++}
                revision={revision}
                selected={row.index === selected}
                onSelect={onSelect}
                onMenu={onMenu}
              />
            ))}
          </div>
        </section>
      ))}
      <div ref={end} className="grid-end" />
    </div>
  );
}
