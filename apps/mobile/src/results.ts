import {
  browse,
  coverage,
  ReportError,
  type ResultHeader,
  ResultReader,
  type ResultRecord,
  type SortKey,
} from '@filetwin/core';
import type { CurrentFiles } from '../modules/media-scanner';
import { text } from './i18n';

export interface Results {
  header: ResultHeader;
  records: ResultRecord[];
}

/** Reads results piece by piece. Throws an error whose message can be shown to the user. */
export async function readResults(nextPiece: () => Promise<string | null>): Promise<Results> {
  const records: ResultRecord[] = [];
  const reader = new ResultReader((record) => records.push(record));
  try {
    for (let piece = await nextPiece(); piece !== null; piece = await nextPiece()) {
      reader.push(piece);
    }
    return { header: reader.finish(), records };
  } catch (error) {
    throw new Error(describe(error), { cause: error });
  }
}

export const damaged = () => text().phone.results.damaged;

function describe(error: unknown): string {
  const problem = error instanceof ReportError ? error.problem : undefined;
  if (problem === 'unsupported-version') return text().phone.results.newer;
  if (problem === 'not-a-report') return text().phone.results.notResults;
  return damaged();
}

/** "changed" is for files that are different now from when they were scanned. */
export const GROUPS = ['identical', 'probable', 'not-found', 'not-checked', 'changed'] as const;
export type Group = (typeof GROUPS)[number];

export interface Item {
  key: string;
  record: ResultRecord;
  group: Group;
  /** Identifies the file for Android. */
  id: number;
  isVideo: boolean;
  /** When it was taken, or else modified, in milliseconds since 1970. */
  time: number;
}

export interface CurrentResults {
  items: Item[];
  totals: Record<Group, { files: number; bytes: number }>;
  /** Files in the results that are no longer on the phone. */
  missing: number;
}

const keyOf = (volume: string, path: string) => `${volume}\n${path}`;

/** Compares the results with what is on the phone now, so that nothing outdated is shown as true. */
export function matchCurrent(records: ResultRecord[], current: CurrentFiles): CurrentResults {
  const positions = new Map<string, number>();
  current.paths.forEach((path, i) => {
    positions.set(keyOf(current.volumes[i] as string, path), i);
  });

  const items: Item[] = [];
  const totals: CurrentResults['totals'] = {
    identical: { files: 0, bytes: 0 },
    probable: { files: 0, bytes: 0 },
    'not-found': { files: 0, bytes: 0 },
    'not-checked': { files: 0, bytes: 0 },
    changed: { files: 0, bytes: 0 },
  };
  for (const record of records) {
    const key = keyOf(record.volume, record.path);
    const i = positions.get(key);
    if (i === undefined) continue;
    const unchanged =
      current.sizes[i] === record.size &&
      (record.modifiedAt === undefined ||
        Math.floor(Date.parse(record.modifiedAt) / 1000) === current.modified[i]);
    const group = unchanged ? record.result : 'changed';
    const taken = current.taken[i] ?? 0;
    items.push({
      key,
      record,
      group,
      id: current.ids[i] as number,
      isVideo: current.videos[i] as boolean,
      time: taken > 0 ? taken : (current.modified[i] as number) * 1000,
    });
    totals[group].files++;
    totals[group].bytes += current.sizes[i] as number;
  }
  return { items, totals, missing: records.length - items.length };
}

/** Photos or videos only. */
export type KindFilter = 'photos' | 'videos' | null;

export interface Browsing {
  sort: SortKey;
  reversed: boolean;
  search: string;
  kind: KindFilter;
  year: number | null;
}

export const FIRST_BROWSING: Browsing = {
  sort: 'size',
  reversed: false,
  search: '',
  kind: null,
  year: null,
};

/** A group's files, searched, filtered and sorted as the user chose. */
export function select(items: Item[], group: Group, browsing: Browsing): Item[] {
  const { kind, ...options } = browsing;
  return browse(
    items.filter((item) => item.group === group),
    (item) => ({
      path: item.record.path,
      size: item.record.size,
      time: item.time,
      kind: item.isVideo ? 'videos' : 'images',
    }),
    { ...options, kinds: kind === null ? [] : [kind === 'videos' ? 'videos' : 'images'] },
  );
}

/** How much of the phone is on the computer now (BR-UI-09). */
export const summaryOf = (current: CurrentResults) => coverage(current.totals);

/** Why a computer file is probably another version, in plain words. */
export function explainClues(clues: readonly string[]) {
  const names: Record<string, string> = text().common.clues;
  return clues.map((clue) => names[clue] ?? clue).join(text().common.listSeparator);
}

export function explainReason(reason: string | undefined) {
  const reasons: Record<string, string> = text().phone.results.reasons;
  return reasons[reason ?? ''] ?? text().phone.results.reasons.other;
}

const DAY = 24 * 60 * 60 * 1000;

/** Past this, the confirmation warns that the copies may have gone (BR-SAFE-06). */
export const OLD_RESULTS_DAYS = 7;

/** Whole days since the comparison. */
export const daysSince = (time: string, now = Date.now()) =>
  Math.max(0, Math.floor((now - Date.parse(time)) / DAY));

/** Whole days before Android deletes a file of its trash for ever. */
export const daysLeft = (expiresSeconds: number, now = Date.now()) =>
  Math.max(0, Math.floor((expiresSeconds * 1000 - now) / DAY));

/**
 * True if the file is still on the phone as it was scanned, and identical to a copy, so it may go
 * to the trash (BR-SAFE-04).
 */
export const stillIdentical = (item: Item, current: CurrentFiles) =>
  matchCurrent([item.record], current).items[0]?.group === 'identical';
