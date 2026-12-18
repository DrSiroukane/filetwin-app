import type { FileKind, SortKey } from '@filetwin/core';
import type { Virtualizer } from '@tanstack/react-virtual';
import { type KeyboardEvent, type RefObject, useCallback, useRef, useState } from 'react';
import type { Direction, ResultGroup, Row } from '../shared/api';

/** The ways to show files, as in a file manager. The grid needs the files on this computer. */
export const VIEWS = ['grid', 'list', 'details', 'folders'] as const;
export type ViewMode = (typeof VIEWS)[number];

/** Which files to show, and in which order. */
export interface Query {
  direction: Direction;
  group: ResultGroup;
  search: string;
  sort: SortKey;
  reversed: boolean;
  kinds: FileKind[];
  year: number | null;
}

export const PAGE = 200;

/** Loads a query's files a page at a time. A component using it is mounted again for each query. */
export function usePagedRows(query: Query) {
  // The query a component was mounted with.
  const fixed = useRef(query).current;
  const requested = useRef(new Set<number>());
  const [total, setTotal] = useState<number | null>(null);
  const [rows, setRows] = useState<ReadonlyMap<number, Row>>(new Map());
  const load = useCallback(
    async (page: number) => {
      if (requested.current.has(page)) return;
      requested.current.add(page);
      const offset = page * PAGE;
      const result = await window.filetwin.getRows({ ...fixed, offset, limit: PAGE });
      setTotal(result.total);
      setRows((current) => {
        const next = new Map(current);
        result.rows.forEach((row, i) => {
          next.set(offset + i, row);
        });
        return next;
      });
    },
    [fixed],
  );
  return { total, rows, load };
}

interface ListKeys {
  rows: ReadonlyMap<number, Row>;
  total: number | null;
  selected: number | null;
  virtual: Virtualizer<HTMLDivElement, Element>;
  scroller: RefObject<HTMLDivElement | null>;
  onSelect: (index: number) => void;
  onMenu: (row: Row, x: number, y: number) => void;
}

/** The arrow keys move through a list, and the details follow. The menu key opens the menu. */
export function listKeys({ rows, total, selected, virtual, scroller, onSelect, onMenu }: ListKeys) {
  return (event: KeyboardEvent) => {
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
}

/** "Photos\2026" and "a.jpg" from "Photos\2026\a.jpg", with either separator. */
export function splitPath(path: string) {
  const last = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
  return { folder: path.slice(0, Math.max(last, 0)), name: path.slice(last + 1) };
}
