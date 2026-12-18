import { ReportError, type ResultHeader, ResultReader, type ResultRecord } from '@filetwin/core';
import type { CurrentFiles } from '../modules/media-scanner';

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

export const DAMAGED =
  'This file is damaged, or is not from FileTwin. Please copy it from the computer again.';

function describe(error: unknown): string {
  const problem = error instanceof ReportError ? error.problem : undefined;
  if (problem === 'unsupported-version') {
    return 'This file was made by a newer version of FileTwin. Please update this app.';
  }
  if (problem === 'not-a-report') {
    return 'This isn\'t a results file. On the computer, choose "Save for phone" in FileTwin.';
  }
  return DAMAGED;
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

const REASONS: Record<string, string> = {
  'empty-file': 'The file is empty',
  'phone-file-unread': 'FileTwin could not read this file during the scan',
  'different-algorithm': 'The two apps could not compare this file. Update both',
  'computer-files-unread': 'A possible copy on the computer could not be read',
  'scan-incomplete': 'Part of the chosen folders was not searched',
  'newer-version': 'The computer used a newer version of FileTwin. Update this app',
};

const CLUES: Record<string, string> = {
  'capture-time': 'Same capture time',
  'recording-time': 'Same recording time',
  proportions: 'Same proportions',
  duration: 'Same length',
  name: 'Same name',
  'modified-time': 'Same modified time',
};

/** Why a computer file is probably another version, in plain words. */
export const explainClues = (clues: readonly string[]) =>
  clues.map((clue) => CLUES[clue] ?? clue).join(', ');

export const explainReason = (reason: string | undefined) =>
  REASONS[reason ?? ''] ?? 'This file could not be compared';
