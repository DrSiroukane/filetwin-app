import { useVirtualizer } from '@tanstack/react-virtual';
import { useEffect, useRef } from 'react';
import type { Row } from '../shared/api';
import { listKeys, PAGE, type Picking, type Query, usePagedRows, usePickClick } from './browse';
import { text } from './i18n';
import { Path } from './Path';
import { formatBytes } from './text';

const ROW_HEIGHT = 56;

interface FileListProps {
  query: Query;
  selected: number | null;
  onSelect: (index: number) => void;
  /** Right-click, the menu key or Shift+F10 on a row. */
  onMenu: (row: Row, x: number, y: number) => void;
  picking?: Picking | undefined;
}

/** Shows any number of files by loading only the visible pages. Mounted again for each query. */
export function FileList({ query, selected, onSelect, onMenu, picking }: FileListProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const { total, rows, load } = usePagedRows(query);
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
  const keys = listKeys({ rows, total, selected, virtual, scroller, onSelect, onMenu });
  const pick = usePickClick(picking, (position) => rows.get(position));
  const { search } = query;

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
              {row && picking && (
                <input
                  type="checkbox"
                  className="pick"
                  aria-label={text().desktop.results.selection.check(row.path)}
                  checked={picking.has(row.index)}
                  onChange={() => {}}
                  onClick={(event) => pick(row, item.index, event.shiftKey)}
                />
              )}
              {row && (
                <button
                  type="button"
                  className="row"
                  aria-pressed={row.index === selected}
                  data-position={item.index}
                  onClick={(event) =>
                    picking && event.ctrlKey ? pick(row, item.index, false) : onSelect(row.index)
                  }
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
