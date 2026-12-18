import { type FileKind, kindOf } from './kinds';

/** The ways both apps can order files. */
export const SORTS = ['size', 'name', 'date', 'folder'] as const;
export type SortKey = (typeof SORTS)[number];

/** Largest and newest come first. Names and folders go from A to Z. */
export const DESCENDING_FIRST: Readonly<Record<SortKey, boolean>> = {
  size: true,
  date: true,
  name: false,
  folder: false,
};

/** What browsing needs to know about a file. */
export interface Browsable {
  /** With "/" or "\". */
  path: string;
  size: number;
  /** When it was taken or modified, in milliseconds since 1970, if known. */
  time: number | undefined;
  /** From the extension, if not given. */
  kind?: FileKind | undefined;
}

export interface BrowseOptions {
  /** Part of the name or folder, in any case. */
  search?: string;
  sort: SortKey;
  /** The opposite of the usual order for the sort. */
  reversed?: boolean;
  /** Only these kinds. All if empty or not given. */
  kinds?: readonly FileKind[];
  /** Only files from this year, by local time. */
  year?: number | null;
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

const lastSeparator = (path: string) => Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
const nameOf = (path: string) => path.slice(lastSeparator(path) + 1);
const folderOf = (path: string) => path.slice(0, Math.max(lastSeparator(path), 0));

export const yearOf = (time: number) => new Date(time).getFullYear();

/**
 * The files to show: searched, filtered and sorted. Files without a date are left out when a
 * year is chosen, and come last when sorted by date.
 */
export function browse<T>(
  items: readonly T[],
  facts: (item: T) => Browsable,
  options: BrowseOptions,
) {
  const wanted = options.search?.trim().toLowerCase() ?? '';
  const kinds = options.kinds?.length ? new Set(options.kinds) : null;
  const { year = null } = options;
  const chosen: { item: T; file: Browsable }[] = [];
  for (const item of items) {
    const file = facts(item);
    if (wanted && !file.path.toLowerCase().includes(wanted)) continue;
    if (kinds && !kinds.has(file.kind ?? kindOf(file.path))) continue;
    if (year !== null && (file.time === undefined || yearOf(file.time) !== year)) continue;
    chosen.push({ item, file });
  }
  const descending = DESCENDING_FIRST[options.sort] !== Boolean(options.reversed);
  const sign = descending ? -1 : 1;
  const compare: Record<SortKey, (a: Browsable, b: Browsable) => number> = {
    size: (a, b) => a.size - b.size,
    name: (a, b) => collator.compare(nameOf(a.path), nameOf(b.path)),
    folder: (a, b) =>
      collator.compare(folderOf(a.path), folderOf(b.path)) ||
      collator.compare(nameOf(a.path), nameOf(b.path)),
    date: (a, b) => (a.time ?? 0) - (b.time ?? 0),
  };
  const by = compare[options.sort];
  chosen.sort((a, b) => {
    if (options.sort === 'date' && (a.file.time === undefined) !== (b.file.time === undefined)) {
      return a.file.time === undefined ? 1 : -1;
    }
    return sign * by(a.file, b.file);
  });
  return chosen.map(({ item }) => item);
}

/** The years that files are from, newest first, to choose from. */
export function yearsOf<T>(items: readonly T[], timeOf: (item: T) => number | undefined): number[] {
  const years = new Set<number>();
  for (const item of items) {
    const time = timeOf(item);
    if (time !== undefined) years.add(yearOf(time));
  }
  return [...years].sort((a, b) => b - a);
}

/** A month as a number that sorts, such as 202612 for December 2026. 0 when unknown. */
export const monthOf = (time: number | undefined) => {
  if (time === undefined) return 0;
  const date = new Date(time);
  return date.getFullYear() * 100 + date.getMonth() + 1;
};

/** Files in a row of months, in the order given, for headings in a grid. */
export function byMonth<T>(items: readonly T[], timeOf: (item: T) => number | undefined) {
  const months: { month: number; items: T[] }[] = [];
  for (const item of items) {
    const month = monthOf(timeOf(item));
    const last = months.at(-1);
    if (last?.month === month) last.items.push(item);
    else months.push({ month, items: [item] });
  }
  return months;
}
