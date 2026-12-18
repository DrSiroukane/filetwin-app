import type { ResultRecord } from '@filetwin/core';
import { expect, it } from 'vitest';
import type { ListedFile } from '../modules/media-scanner';
import { labelFiles, share } from '../src/overview';

const file = (path: string, size: number): ListedFile => ({
  volume: 'external_primary',
  path,
  size,
  modified: Date.parse('2026-05-02T10:11:12Z') / 1000,
  id: 1,
  isVideo: false,
});
const record = (path: string, size: number, result: ResultRecord['result']): ResultRecord => ({
  type: 'result',
  volume: 'external_primary',
  path,
  size,
  modifiedAt: '2026-05-02T10:11:12Z',
  result,
  ...(result === 'identical' && {
    copies: [{ drive: 'D', path: 'D:\\a.jpg', seenAt: '2026-12-17T20:00:00Z' }],
  }),
  ...(result === 'not-checked' && { reason: 'scan-incomplete' }),
});

it('labels large files with the result, if it still applies', () => {
  const files = [file('a.jpg', 10), file('b.jpg', 20), file('c.jpg', 30), file('d.jpg', 40)];
  const edited = { ...file('e.jpg', 50), modified: 1 };
  const labels = labelFiles(
    [...files, edited],
    [
      record('a.jpg', 10, 'identical'),
      record('b.jpg', 20, 'not-found'),
      record('c.jpg', 31, 'identical'), // Its size changed since.
      record('e.jpg', 50, 'identical'),
    ],
  );
  expect([...labels]).toEqual([
    ['external_primary\na.jpg', 'Identical copy on the computer'],
    ['external_primary\nb.jpg', 'Not found on the computer'],
  ]);
  expect(labelFiles(files, undefined).size).toBe(0);
});

it('draws bars relative to the largest, always visible', () => {
  expect([share(50, 100), share(0, 100), share(10, 0)]).toEqual([0.5, 0.01, 0]);
});
