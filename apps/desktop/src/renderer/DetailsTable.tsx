import { DESCENDING_FIRST, type SortKey } from '@filetwin/core';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useEffect, useRef } from 'react';
import type { Row } from '../shared/api';
import {
  listKeys,
  PAGE,
  type Picking,
  type Query,
  splitPath,
  usePagedRows,
  usePickClick,
} from './browse';
import { format, text } from './i18n';
import { formatBytes } from './text';

const ROW_HEIGHT = 36;
const COLUMNS = ['name', 'folder', 'size', 'date'] as const satisfies readonly SortKey[];

interface DetailsTableProps {
  query: Query;
  selected: number | null;
  onSelect: (index: number) => void;
  onMenu: (row: Row, x: number, y: number) => void;
  /** A column heading was clicked: sort by it, or the other way if it already is. */
  onSort: (sort: SortKey) => void;
  picking?: Picking | undefined;
}

/**
 * A table of many files at once, as in Windows Explorer's details view. Only the visible rows are
 * made. Mounted again for each query.
 */
export function DetailsTable({
  query,
  selected,
  onSelect,
  onMenu,
  onSort,
  picking,
}: DetailsTableProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const { total, rows, load } = usePagedRows(query);
  const virtual = useVirtualizer({
    count: total ?? 0,
    getScrollElement: () => scroller.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 12,
  });
  const items = virtual.getVirtualItems();
  const first = Math.floor((items[0]?.index ?? 0) / PAGE);
  const last = Math.floor((items.at(-1)?.index ?? 0) / PAGE);
  useEffect(() => {
    for (let page = first; page <= last; page++) load(page);
  }, [first, last, load]);
  const keys = listKeys({ rows, total, selected, virtual, scroller, onSelect, onMenu });
  const pick = usePickClick(picking, (position) => rows.get(position));

  const all = text();
  const t = all.desktop.results;
  if (total === 0) {
    return <p className="empty muted">{query.search ? t.noMatch : t.noFiles}</p>;
  }
  const note = t.columns.note[query.group];
  const descending = DESCENDING_FIRST[query.sort] !== query.reversed;
  const before = items[0]?.start ?? 0;
  const after = virtual.getTotalSize() - (items.at(-1)?.end ?? 0);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the keys reach it from the rows' buttons.
    <div className="list table" ref={scroller} onKeyDown={keys}>
      <table aria-rowcount={(total ?? 0) + 1}>
        <thead>
          <tr>
            {picking && <th className="column-pick" />}
            {COLUMNS.map((column) => {
              const sorted = query.sort === column;
              return (
                <th
                  key={column}
                  className={`column-${column}`}
                  aria-sort={!sorted ? 'none' : descending ? 'descending' : 'ascending'}
                >
                  <button type="button" onClick={() => onSort(column)}>
                    {t.columns[column]}
                    {sorted && <span aria-hidden="true">{descending ? ' ↓' : ' ↑'}</span>}
                  </button>
                </th>
              );
            })}
            {note && <th className="column-note">{note}</th>}
          </tr>
        </thead>
        <tbody>
          {before > 0 && <tr className="gap" style={{ height: before }} />}
          {items.map((item) => {
            const row = rows.get(item.index);
            if (!row) {
              return <tr key={item.key} className="gap" style={{ height: ROW_HEIGHT }} />;
            }
            const { name, folder } = splitPath(row.path);
            return (
              <tr
                key={item.key}
                aria-rowindex={item.index + 2}
                aria-selected={row.index === selected}
                style={{ height: ROW_HEIGHT }}
                onClick={(event) =>
                  picking && event.ctrlKey ? pick(row, item.index, false) : onSelect(row.index)
                }
                onContextMenu={(event) => {
                  event.preventDefault();
                  onMenu(row, event.clientX, event.clientY);
                }}
              >
                {picking && (
                  <td className="column-pick">
                    <input
                      type="checkbox"
                      aria-label={t.selection.check(row.path)}
                      checked={picking.has(row.index)}
                      onChange={() => {}}
                      onClick={(event) => {
                        event.stopPropagation();
                        pick(row, item.index, event.shiftKey);
                      }}
                    />
                  </td>
                )}
                <td className="column-name">
                  <button
                    type="button"
                    data-position={item.index}
                    aria-pressed={row.index === selected}
                    onClick={(event) => {
                      if (picking && event.ctrlKey) {
                        event.stopPropagation();
                        pick(row, item.index, false);
                      }
                    }}
                  >
                    <bdi dir="ltr">{name}</bdi>
                  </button>
                </td>
                <td className="column-folder muted">
                  <bdi dir="ltr">{folder}</bdi>
                </td>
                <td className="column-size">{formatBytes(row.size)}</td>
                <td className="column-date">
                  {row.modifiedAt ? format().day(row.modifiedAt) : all.common.browse.noDate}
                </td>
                {note && (
                  <td className="column-note muted">
                    {row.note}
                    {row.copies > 1 && t.more(row.copies - 1)}
                  </td>
                )}
              </tr>
            );
          })}
          {after > 0 && <tr className="gap" style={{ height: after }} />}
        </tbody>
      </table>
    </div>
  );
}
