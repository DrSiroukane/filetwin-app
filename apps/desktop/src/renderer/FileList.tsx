import { useVirtualizer } from '@tanstack/react-virtual';
import { type KeyboardEvent, useCallback, useEffect, useRef, useState } from 'react';
import type { Direction, ResultGroup, Row } from '../shared/api';
import { text } from './i18n';
import { Path } from './Path';
import { formatBytes } from './text';

const PAGE = 200;
const ROW_HEIGHT = 56;

interface Query {
  direction: Direction;
  group: ResultGroup;
  search: string;
  sort: 'path' | 'size' | 'date';
}

interface FileListProps {
  query: Query;
  selected: number | null;
  onSelect: (index: number) => void;
  /** Right-click, the menu key or Shift+F10 on a row. */
  onMenu: (row: Row, x: number, y: number) => void;
}

/** Shows any number of files by loading only the visible pages. Mounted again for each query. */
export function FileList({ query, selected, onSelect, onMenu }: FileListProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const requested = useRef(new Set<number>());
  const [total, setTotal] = useState<number | null>(null);
  const [rows, setRows] = useState<ReadonlyMap<number, Row>>(new Map());
  const { direction, group, search, sort } = query;

  const load = useCallback(
    async (page: number) => {
      if (requested.current.has(page)) return;
      requested.current.add(page);
      const offset = page * PAGE;
      const result = await window.filetwin.getRows({
        direction,
        group,
        search,
        sort,
        offset,
        limit: PAGE,
      });
      setTotal(result.total);
      setRows((current) => {
        const next = new Map(current);
        result.rows.forEach((row, i) => {
          next.set(offset + i, row);
        });
        return next;
      });
    },
    [direction, group, search, sort],
  );

  const virtual = useVirtualizer({
    count: total ?? 0,
    getScrollElement: () => scroller.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 10,
  });
  const items = virtual.getVirtualItems();
  const first = Math.floor((items[0]?.index ?? 0) / PAGE);
  const last = Math.floor((items.at(-1)?.index ?? 0) / PAGE);
  useEffect(() => {
    for (let page = first; page <= last; page++) load(page);
  }, [first, last, load]);

  /** The arrow keys move through the list, and its details follow. */
  const keys = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement;
    const position = Number(target.dataset.position ?? -1);
    if (event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey)) {
      const row = rows.get(position);
      if (!row) return;
      const box = target.getBoundingClientRect();
      event.preventDefault();
      onMenu(row, box.left + 24, box.bottom - 8);
      return;
    }
    const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 10, PageUp: -10 }[event.key];
    if (!step) return;
    event.preventDefault();
    const current = [...rows].find(([, row]) => row.index === selected)?.[0] ?? position;
    const next = Math.max(0, Math.min((total ?? 1) - 1, current + step));
    virtual.scrollToIndex(next);
    const row = rows.get(next);
    if (!row) return;
    onSelect(row.index);
    requestAnimationFrame(() =>
      scroller.current?.querySelector<HTMLElement>(`[data-position="${next}"]`)?.focus(),
    );
  };

  if (total === 0) {
    const t = text().desktop.results;
    return <p className="empty muted">{search ? t.noMatch : t.noFiles}</p>;
  }
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the keys reach it from the rows, which are buttons.
    <div className="list" ref={scroller} onKeyDown={keys}>
      <ul style={{ height: virtual.getTotalSize() }} aria-label={`${total ?? 0} files`}>
        {items.map((item) => {
          const row = rows.get(item.index);
          return (
            <li
              key={item.key}
              style={{ height: ROW_HEIGHT, transform: `translateY(${item.start}px)` }}
            >
              {row && (
                <button
                  type="button"
                  className="row"
                  aria-pressed={row.index === selected}
                  data-position={item.index}
                  onClick={() => onSelect(row.index)}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    onMenu(row, event.clientX, event.clientY);
                  }}
                >
                  <Path>{row.path}</Path>
                  <span className="size">{formatBytes(row.size)}</span>
                  <span className="note muted">
                    {row.note}
                    {row.copies > 1 && text().desktop.results.more(row.copies - 1)}
                  </span>
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
