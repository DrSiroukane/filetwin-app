import type { LocatedFile, Match } from '@filetwin/core';
import { explain, explainClues } from '../shared/reasons';

const LABELS = {
  identical: 'Identical',
  probable: 'Probably the same',
  'not-found': 'Not found',
  'not-checked': 'Not checked',
} as const;

/** A spreadsheet runs a cell that starts with one of these as a formula. */
const FORMULA = /^[=+\-@\t\r]/;

function cell(value: string | number): string {
  if (typeof value === 'number') return String(value);
  const safe = FORMULA.test(value) ? `'${value}` : value;
  return /[",;\r\n]/.test(safe) || safe !== value ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/**
 * The column separator Excel expects. Regions that write 1,5 use semicolons between columns, and
 * Excel would otherwise put everything in one column.
 */
export const separatorFor = (locale: string): Separator =>
  new Intl.NumberFormat(locale).format(1.5).includes('.') ? ',' : ';';

export type Separator = ',' | ';';

/** A table for spreadsheets, with one line per phone file. */
export function toCsv(matches: Match<LocatedFile>[], separator: Separator): string {
  const rows = matches.map((match) => [
    match.file.path,
    match.file.size,
    match.file.modifiedAt ?? '',
    LABELS[match.result],
    match.result === 'not-checked'
      ? explain(match.doubt)
      : match.result === 'probable'
        ? explainClues(match.suggestions[0]?.clues ?? [])
        : '',
    match.result === 'identical'
      ? match.copies.map((copy) => copy.path).join(' | ')
      : match.result === 'probable'
        ? match.suggestions.map(({ file }) => file.path).join(' | ')
        : '',
  ]);
  const header = ['Phone file', 'Size in bytes', 'Modified', 'Result', 'Reason', 'Copies'];
  // Excel needs the mark at the start to read accents and Arabic correctly.
  return `\uFEFF${[header, ...rows].map((row) => row.map(cell).join(separator)).join('\r\n')}\r\n`;
}
