import type { ResultRecord } from '@filetwin/core';
import type { ListedFile } from '../modules/media-scanner';

export const LABELS: Record<ResultRecord['result'], string> = {
  identical: 'Identical copy on the computer',
  probable: 'Probably another version on the computer',
  'not-found': 'Not found on the computer',
  'not-checked': 'Not checked on the computer',
};

/**
 * What the computer's results say about each file, if they still apply: a file that changed since
 * it was scanned has no label (BR-REPORT-05).
 */
export function labelFiles(
  files: ListedFile[],
  records: ResultRecord[] | undefined,
): Map<string, ResultRecord['result']> {
  const labels = new Map<string, ResultRecord['result']>();
  if (!records) return labels;
  const byPath = new Map(records.map((record) => [`${record.volume}\n${record.path}`, record]));
  for (const file of files) {
    const key = `${file.volume}\n${file.path}`;
    const record = byPath.get(key);
    if (!record || record.size !== file.size) continue;
    const scanned = record.modifiedAt && Math.floor(Date.parse(record.modifiedAt) / 1000);
    if (scanned !== undefined && scanned !== file.modified) continue;
    labels.set(key, record.result);
  }
  return labels;
}

/** Part of the largest total, for a bar. */
export const share = (bytes: number, largest: number) =>
  largest > 0 ? Math.max(bytes / largest, 0.01) : 0;
