import type { LocatedFile, Match } from '@filetwin/core';
import type { Messages } from '@filetwin/i18n';
import type { Mode } from '../shared/api';
import { explain, explainClues } from '../shared/reasons';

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

/** The files of one direction. A side is named only when two places are compared. */
export interface CsvPart {
  side?: 'A' | 'B';
  matches: Match<LocatedFile>[];
}

/** A table for spreadsheets, with one line per phone file, or per checked file of each side. */
export function toCsv(parts: CsvPart[], separator: Separator, mode: Mode, t: Messages): string {
  const sides = mode === 'folders';
  const rows = parts.flatMap(({ side, matches }) =>
    matches.map((match) => [
      ...(sides ? [side ? t.common.sides[side === 'A' ? 'a' : 'b'] : ''] : []),
      match.file.path,
      match.file.size,
      match.file.modifiedAt ?? '',
      t.common.results[match.result],
      match.result === 'not-checked'
        ? explain(match.doubt, mode, t)
        : match.result === 'probable'
          ? explainClues(match.suggestions[0]?.clues ?? [], t)
          : '',
      match.result === 'identical'
        ? match.copies.map((copy) => copy.path).join(' | ')
        : match.result === 'probable'
          ? match.suggestions.map(({ file }) => file.path).join(' | ')
          : '',
    ]),
  );
  const table = t.desktop.table;
  const header = [
    ...(sides ? [table.side, table.file] : [table.phoneFile]),
    table.size,
    table.modified,
    table.result,
    table.reason,
    table.copies,
  ];
  // Excel needs the mark at the start to read accents and Arabic correctly.
  return `\uFEFF${[header, ...rows].map((row) => row.map(cell).join(separator)).join('\r\n')}\r\n`;
}
