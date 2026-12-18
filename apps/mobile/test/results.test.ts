import {
  compare,
  type LocatedFile,
  type ReportFile,
  type ReportHeader,
  writeReport,
  writeResult,
} from '@filetwin/core';
import { describe, expect, it } from 'vitest';
import type { CurrentFiles } from '../modules/media-scanner';
import {
  daysLeft,
  daysSince,
  explainClues,
  explainReason,
  FIRST_BROWSING,
  matchCurrent,
  readResults,
  select,
  stillIdentical,
  summaryOf,
} from '../src/results';

const modifiedAt = '2026-05-02T10:11:12Z';
const phoneFile = (path: string, size: number, letter: string): ReportFile => ({
  type: 'file',
  volume: 'external_primary',
  path,
  size,
  modifiedAt,
  hash: letter.repeat(64),
});
const header: ReportHeader = {
  type: 'header',
  format: '1.0',
  app: 'mobile/test',
  deviceName: 'Test phone',
  scannedAt: '2026-12-17T18:00:00Z',
  hashAlgorithm: 'sha256',
  scope: ['DCIM'],
  complete: true,
  partialAccess: false,
};
const files = {
  a: phoneFile('DCIM/a.jpg', 10, 'a'),
  b: phoneFile('DCIM/b 😀 صورة.jpg', 20, 'b'),
  c: phoneFile('DCIM/c.jpg', 30, 'c'),
  d: phoneFile('DCIM/d.jpg', 40, 'd'),
};
const all = Object.values(files);
const copies: LocatedFile[] = [files.a, files.c, files.d].map(({ path, size, hash = '' }) => ({
  volume: 'disk',
  path: `D:\\${path}`,
  size,
  hash,
  drive: 'Backup (D:)',
  seenAt: '2026-12-17T20:00:00Z',
}));
const text = [
  ...writeResult(
    { app: 'desktop/test', comparedAt: '2026-12-17T21:00:00Z', phone: header, searched: [] },
    compare(
      { header, files: all },
      { hashAlgorithm: 'sha256', complete: true, scope: [], files: copies },
    ),
  ),
].join('');

/** Gives the text in small pieces, like the Kotlin module. */
function pieces(content: string, size = 50) {
  let at = 0;
  return async () => {
    if (at >= content.length) return null;
    at += size;
    return content.slice(at - size, at);
  };
}

const onPhone = (present: ReportFile[]): CurrentFiles => ({
  volumes: present.map((file) => file.volume),
  paths: present.map((file) => file.path),
  sizes: present.map((file) => file.size),
  modified: present.map(() => Date.parse(modifiedAt) / 1000),
  taken: present.map((_, i) => (i === 0 ? 0 : Date.UTC(2020 + i, 0, 15))),
  ids: present.map((_, i) => i + 100),
  videos: present.map(() => false),
});

describe('reading', () => {
  it('reads what the computer wrote', async () => {
    const results = await readResults(pieces(text));
    expect(results.header.phone.deviceName).toBe('Test phone');
    expect(results.records.map((record) => record.result)).toEqual([
      'identical',
      'not-found',
      'identical',
      'identical',
    ]);
  });

  it('explains what is wrong with another file', async () => {
    await expect(readResults(pieces(text.slice(0, -10)))).rejects.toThrow(/damaged/);
    await expect(readResults(pieces('hello\n'))).rejects.toThrow(/isn't a results file/);
    // The phone's own report is the easiest file to choose by mistake.
    const report = [...writeReport(header, [])].join('');
    await expect(readResults(pieces(report))).rejects.toThrow(/Save for phone/);
    const newer = text.replace(/"format":"1\.\d+"/, '"format":"2.0"');
    await expect(readResults(pieces(newer))).rejects.toThrow(/update this app/);
    await expect(readResults(() => Promise.reject(new Error('zip')))).rejects.toThrow(/damaged/);
  });
});

describe('comparing with the phone now', () => {
  it('has the same totals as the computer if nothing changed', async () => {
    const { records } = await readResults(pieces(text));
    const { totals, missing } = matchCurrent(records, onPhone(all));
    expect(missing).toBe(0);
    expect(totals).toEqual({
      identical: { files: 3, bytes: 80 },
      probable: { files: 0, bytes: 0 },
      'not-found': { files: 1, bytes: 20 },
      'not-checked': { files: 0, bytes: 0 },
      changed: { files: 0, bytes: 0 },
    });
  });

  it('BR-REPORT-05: shows no old result for a changed or removed file', async () => {
    const { records } = await readResults(pieces(text));
    const { b, c, d } = files;
    const current = onPhone([b, c, { ...d, size: 41 }]);
    current.modified[1] = 5; // c was edited, and happens to have the same size.
    const { items, totals, missing } = matchCurrent(records, current);
    expect(missing).toBe(1);
    expect(items.map((item) => [item.record.path, item.group, item.id])).toEqual([
      [b.path, 'not-found', 100],
      [c.path, 'changed', 101],
      [d.path, 'changed', 102],
    ]);
    expect(totals.identical.files).toBe(0);
  });

  it('does not confuse files with the same path on another volume', async () => {
    const { records } = await readResults(pieces(text));
    const card = all.map((file) => ({ ...file, volume: 'sd-card' }));
    expect(matchCurrent(records, onPhone(card)).missing).toBe(4);
  });

  it('sorts by size or by folder', async () => {
    const { records } = await readResults(pieces(text));
    const { items } = matchCurrent(records, onPhone(all));
    const sizes = (sort: 'size' | 'folder') =>
      select(items, 'identical', { ...FIRST_BROWSING, sort }).map((item) => item.record.size);
    expect(sizes('size')).toEqual([40, 30, 10]);
    expect(sizes('folder')).toEqual([10, 30, 40]);
  });

  it('dates a file when it was taken, or else when it was modified', async () => {
    const { records } = await readResults(pieces(text));
    const { items } = matchCurrent(records, onPhone(all));
    expect(items[0]?.time).toBe(Date.parse(modifiedAt));
    expect(items[1]?.time).toBe(Date.UTC(2021, 0, 15));
    const group = items[1]?.group ?? 'identical';
    const in2021 = select(items, group, { ...FIRST_BROWSING, year: 2021 });
    expect(in2021.map((item) => item.record.path)).toEqual([items[1]?.record.path]);
    expect(select(items, group, { ...FIRST_BROWSING, kind: 'videos' })).toEqual([]);
    expect(select(items, group, { ...FIRST_BROWSING, kind: 'photos' }).length).toBeGreaterThan(0);
  });

  it('BR-UI-09: counts only identical files in the share on the computer', async () => {
    const { records } = await readResults(pieces(text));
    const summary = summaryOf(matchCurrent(records, onPhone(all)));
    expect(summary.copied.files).toBe(3);
    expect(summary.share).toBeCloseTo(3 / summary.all.files);
    expect(summary.all.files).toBeGreaterThan(summary.copied.files);
  });
});

it('has a text for a reason that a later version adds', () => {
  expect(explainReason('something-new')).toBe('This file could not be compared');
});

it('shows probable versions in their own group, never as identical', async () => {
  const phone = { header, files: all };
  const smaller = {
    ...copies[0],
    path: 'D:\\small.jpg',
    size: 3,
    hash: 'f'.repeat(64),
  } as LocatedFile;
  const comparison = compare(phone, {
    hashAlgorithm: 'sha256',
    complete: true,
    scope: [],
    files: copies,
  });
  comparison.matches[1] = {
    result: 'probable',
    file: files.b,
    suggestions: [{ file: smaller, clues: ['capture-time', 'proportions'], decision: 'same' }],
  };
  const text = [
    ...writeResult(
      { app: 'desktop/test', comparedAt: '2026-12-17T21:00:00Z', phone: header, searched: [] },
      comparison,
    ),
  ].join('');
  const { records } = await readResults(pieces(text));
  const { totals } = matchCurrent(records, onPhone(all));
  expect(totals.probable).toEqual({ files: 1, bytes: 20 });
  expect(totals.identical.files).toBe(3);
  expect(records[1]?.suggestions?.[0]).toMatchObject({ decision: 'same', size: 3 });
  expect(explainClues(records[1]?.suggestions?.[0]?.clues ?? [])).toBe(
    'Same capture time, Same proportions',
  );
});

describe('the trash', () => {
  it('BR-SAFE-04: lets only an identical file that is unchanged go to the trash', async () => {
    const { records } = await readResults(pieces(text));
    const current = onPhone(all);
    const { items } = matchCurrent(records, current);
    const identical = items.find((item) => item.group === 'identical');
    const other = items.find((item) => item.group !== 'identical');
    if (!identical || !other) throw new Error('Test results without both kinds');
    expect(stillIdentical(identical, current)).toBe(true);
    expect(stillIdentical(other, current)).toBe(false);
    // Edited since the scan, or already gone.
    const position = current.paths.indexOf(identical.record.path);
    const edited = {
      ...current,
      sizes: current.sizes.map((size, i) => (i === position ? size + 1 : size)),
    };
    expect(stillIdentical(identical, edited)).toBe(false);
    expect(stillIdentical(identical, onPhone([]))).toBe(false);
  });

  it('counts the days since the comparison, and those left in the trash', () => {
    const now = Date.parse('2026-12-18T12:00:00Z');
    expect(daysSince('2026-12-10T11:00:00Z', now)).toBe(8);
    expect(daysSince('2026-12-19T11:00:00Z', now)).toBe(0);
    expect(daysLeft(now / 1000 + 30 * 86_400, now)).toBe(30);
    expect(daysLeft(now / 1000 - 10, now)).toBe(0);
  });
});
