import { ReportError, type ResultHeader, ResultReader, type ResultRecord } from '@filetwin/core';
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
    items.push({
      key,
      record,
      group,
      id: current.ids[i] as number,
      isVideo: current.videos[i] as boolean,
    });
    totals[group].files++;
    totals[group].bytes += current.sizes[i] as number;
  }
  return { items, totals, missing: records.length - items.length };
}

export type Sort = 'size' | 'path';

export function select(items: Item[], group: Group, sort: Sort): Item[] {
  const selected = items.filter((item) => item.group === group);
  // The results are already in order of path.
  return sort === 'size' ? selected.sort((a, b) => b.record.size - a.record.size) : selected;
}

/** Why a computer file is probably another version, in plain words. */
export function explainClues(clues: readonly string[]) {
  const names: Record<string, string> = text().common.clues;
  return clues.map((clue) => names[clue] ?? clue).join(text().common.listSeparator);
}

export function explainReason(reason: string | undefined) {
  const reasons: Record<string, string> = text().phone.results.reasons;
  return reasons[reason ?? ''] ?? text().phone.results.reasons.other;
}
