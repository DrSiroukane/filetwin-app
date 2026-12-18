import { type KeyboardEvent, useCallback, useEffect, useRef, useState } from 'react';
import type { FolderContents, Row } from '../shared/api';
import type { Query } from './browse';
import { rightToLeft, text } from './i18n';
import { Path } from './Path';
import { formatBytes, formatCount } from './text';

interface FolderViewProps {
  query: Query;
  selected: number | null;
  onSelect: (index: number) => void;
  onMenu: (row: Row, x: number, y: number) => void;
}

type Line =
  | {
      kind: 'folder';
      key: string;
      level: number;
      path: string;
      name: string;
      files: number;
      bytes: number;
      open: boolean;
    }
  | { kind: 'file'; key: string; level: number; row: Row }
  | { kind: 'more'; key: string; level: number; shown: number; total: number };

const nameOf = (path: string) =>
  path.slice(Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')) + 1);

/**
 * The results by folder, with what each folder holds below it (BR-UI-08). Folders load when they
 * open. Mounted again for each query.
 */
export function FolderView({ query, selected, onSelect, onMenu }: FolderViewProps) {
  const [contents, setContents] = useState<ReadonlyMap<string, FolderContents>>(new Map());
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [focused, setFocused] = useState<string | null>(null);
  const tree = useRef<HTMLDivElement>(null);
  const requested = useRef(new Set<string>());
  // The query it was mounted with. The sort doesn't apply: folders are in order of size.
  const { direction, group, search, kinds, year } = useRef(query).current;

  const load = useCallback(
    async (folder: string) => {
      if (requested.current.has(folder)) return;
      requested.current.add(folder);
      const loaded = await window.filetwin.getFolders({
        ...{ direction, group, search, kinds, year },
        folder,
      });
      setContents((current) => new Map(current).set(folder, loaded));
    },
    [direction, group, search, kinds, year],
  );
  useEffect(() => {
    load('');
  }, [load]);

  const lines: Line[] = [];
  const walk = (folder: string, level: number) => {
    const inside = contents.get(folder);
    if (!inside) return;
    for (const child of inside.folders) {
      const isOpen = open.has(child.path);
      lines.push({ kind: 'folder', key: `d:${child.path}`, level, ...child, open: isOpen });
      if (isOpen) walk(child.path, level + 1);
    }
    for (const row of inside.files) lines.push({ kind: 'file', key: `f:${row.index}`, level, row });
    if (inside.ownFiles > inside.files.length) {
      const { length: shown } = inside.files;
      lines.push({ kind: 'more', key: `m:${folder}`, level, shown, total: inside.ownFiles });
    }
  };
  walk('', 1);
  const active = focused ?? lines[0]?.key ?? null;

  useEffect(() => {
    if (!focused) return;
    tree.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(focused)}"]`)?.focus();
  }, [focused]);

  const toggle = (path: string) => {
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
    load(path);
  };

  /** The ARIA tree's keys. In Arabic, the folder opens towards the left. */
  const keys = (event: KeyboardEvent) => {
    const at = lines.findIndex((line) => line.key === active);
    const line = lines[at];
    if (!line) return;
    const move = (to: number) => {
      const target = lines[Math.max(0, Math.min(lines.length - 1, to))];
      if (target) setFocused(target.key);
    };
    const inward = rightToLeft() ? 'ArrowLeft' : 'ArrowRight';
    const outward = rightToLeft() ? 'ArrowRight' : 'ArrowLeft';
    if (event.key === 'ArrowDown') move(at + 1);
    else if (event.key === 'ArrowUp') move(at - 1);
    else if (event.key === 'Home') move(0);
    else if (event.key === 'End') move(lines.length - 1);
    else if (event.key === inward && line.kind === 'folder') {
      if (line.open) move(at + 1);
      else toggle(line.path);
    } else if (event.key === outward) {
      if (line.kind === 'folder' && line.open) toggle(line.path);
      else {
        const parent = lines
          .slice(0, at)
          .reverse()
          .find((other) => other.kind === 'folder' && other.level === line.level - 1);
        if (parent) setFocused(parent.key);
      }
    } else if (event.key === 'Enter' || event.key === ' ') {
      if (line.kind === 'folder') toggle(line.path);
      else if (line.kind === 'file') onSelect(line.row.index);
    } else if (
      line.kind === 'file' &&
      (event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey))
    ) {
      const box = (event.target as HTMLElement).getBoundingClientRect();
      onMenu(line.row, box.left + 24, box.bottom - 8);
    } else return;
    event.preventDefault();
  };

  const t = text().desktop.results;
  if (contents.get('')?.folders.length === 0 && contents.get('')?.files.length === 0) {
    return <p className="empty muted">{search ? t.noMatch : t.noFiles}</p>;
  }
  return (
    <div ref={tree} role="tree" aria-label={t.tree} className="tree" onKeyDown={keys}>
      {lines.map((line) => {
        const indent = { paddingInlineStart: `${(line.level - 1) * 20 + 8}px` };
        if (line.kind === 'more') {
          return (
            <p key={line.key} className="more muted small" style={indent}>
              {t.moreInFolder(line.shown, line.total)}
            </p>
          );
        }
        const common = {
          'data-key': line.key,
          style: indent,
          onFocus: () => setFocused(line.key),
        } as const;
        if (line.kind === 'folder') {
          return (
            <div
              key={line.key}
              {...common}
              role="treeitem"
              tabIndex={line.key === active ? 0 : -1}
              aria-level={line.level}
              aria-expanded={line.open}
              className="folder-line"
              onClick={() => toggle(line.path)}
              onKeyDown={() => {}}
            >
              <span className="chevron" aria-hidden="true">
                {line.open ? '▾' : rightToLeft() ? '◂' : '▸'}
              </span>
              <Path className="tree-name">{line.name}</Path>
              <span className="count muted">{formatCount(line.files)}</span>
              <span className="size">{formatBytes(line.bytes)}</span>
            </div>
          );
        }
        const { row } = line;
        return (
          <div
            key={line.key}
            {...common}
            role="treeitem"
            tabIndex={line.key === active ? 0 : -1}
            aria-level={line.level}
            aria-selected={row.index === selected}
            className="file-line"
            onClick={() => onSelect(row.index)}
            onKeyDown={() => {}}
            onContextMenu={(event) => {
              event.preventDefault();
              onMenu(row, event.clientX, event.clientY);
            }}
          >
            <span className="chevron" aria-hidden="true" />
            <Path className="tree-name">{nameOf(row.path)}</Path>
            <span className="count muted" />
            <span className="size">{formatBytes(row.size)}</span>
          </div>
        );
      })}
    </div>
  );
}
