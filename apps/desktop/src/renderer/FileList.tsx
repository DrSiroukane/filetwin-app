import { useVirtualizer } from '@tanstack/react-virtual';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Direction, ResultGroup, Row } from '../shared/api';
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
}

/** Shows any number of files by loading only the visible pages. Mounted again for each query. */
export function FileList({ query, selected, onSelect }: FileListProps) {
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

  if (total === 0) {
    return <p className="empty muted">{search ? 'No file matches your search.' : 'No files.'}</p>;
  }
  return (
    <div className="list" ref={scroller}>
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
                  onClick={() => onSelect(row.index)}
                >
                  <span className="path">{row.path}</span>
                  <span className="size">{formatBytes(row.size)}</span>
                  <span className="note muted">
                    {row.note}
                    {row.copies > 1 && ` and ${row.copies - 1} more`}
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
