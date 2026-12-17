import { expect, it } from 'vitest';
import {
  compare,
  type LocatedFile,
  ReportError,
  type ReportHeader,
  ReportReader,
  ResultReader,
  type ResultRecord,
  writeResult,
} from '../src/index';
import { comparison, report } from './fixtures';

const searched = [{ drive: 'Backup (D:)', path: 'D:\\Photos', complete: true }];
const files: LocatedFile[] = comparison.computer.files.map((file) => ({
  ...file,
  drive: 'Backup (D:)',
  seenAt: '2026-12-17T20:00:00Z',
}));
const result = compare(comparison.phone, { ...comparison.computer, files });
const text = [
  ...writeResult(
    {
      app: 'desktop/test',
      comparedAt: '2026-12-17T21:00:00Z',
      phone: comparison.phone.header as ReportHeader,
      searched,
    },
    result,
  ),
].join('');

function read(content: string) {
  const records: ResultRecord[] = [];
  const reader = new ResultReader((record) => records.push(record));
  reader.push(content);
  return { header: reader.finish(), records };
}

it('keeps the result of every file', () => {
  const { header, records } = read(text);
  expect(header).toMatchObject({ phone: { deviceName: 'Test phone' }, searched });
  expect(
    records.map(({ result, reason, copies }) => ({
      result,
      ...(reason && { reason }),
      ...(copies && { copies: copies.map((copy) => copy.path) }),
    })),
  ).toEqual(comparison.expected);
  expect(records[0]?.copies?.[0]).toEqual({
    drive: 'Backup (D:)',
    path: 'Photos/Holiday/beach.jpg',
    seenAt: '2026-12-17T20:00:00Z',
  });
});

it('contains no hashes, because the reader has no use for them', () => {
  expect(text).not.toMatch(/[0-9a-f]{64}/);
});

it('BR-REPORT-02: is refused if it is cut off', () => {
  expect(() => read(text.slice(0, -30))).toThrow(ReportError);
});

it('is not mistaken for a scan report, or the other way round', () => {
  expect(() => read(report('valid'))).toThrow(/not-a-report/);
  expect(() => new ReportReader(() => {}).push(text)).toThrow(/not-a-report/);
});
