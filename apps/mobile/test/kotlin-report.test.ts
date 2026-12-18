import { expect, it } from 'vitest';
import { readReportFile } from './report';

// Written by ScannerTest.kt just before this test. See the "test:kotlin" script.
const report = new URL(
  '../modules/media-scanner/android/build/test-reports/kotlin.filetwin.gz',
  import.meta.url,
);

it('a report written in Kotlin is read correctly by packages/core', () => {
  const { header, files } = readReportFile(report);
  expect(header).toMatchObject({ format: '1.1', hashAlgorithm: 'sha256', complete: true });
  expect(files.map(({ path, size, hash, unread }) => ({ path, size, hash, unread }))).toEqual([
    { path: 'DCIM/été صورة 😀.jpg', size: 5_000_000_000, hash: 'a'.repeat(64) },
    { path: 'DCIM/line\nbreak "quote" \\ </script>.jpg', size: 10, hash: 'b'.repeat(64) },
    { path: 'DCIM/unread.jpg', size: 10, unread: 'read-error' },
    { path: 'DCIM/not-reached.jpg', size: 10, unread: 'not-reached' },
    { path: 'a.mp4', size: 0, unread: 'empty' },
  ]);
  expect(files[0]).toMatchObject({ capturedAt: '2026-05-02T10:11:12.345', width: 4000 });
  expect(files[4]).toMatchObject({ recordedAt: '2026-05-02T09:11:12Z' });
});
