import { expect, it } from 'vitest';
import { explainStop, formatBytes, formatFiles } from '../src/text';

it.each([
  [0, '0 B'],
  [999, '999 B'],
  [1000, '1.00 KB'],
  [66_728, '66.73 KB'],
  [999_499, '999.50 KB'],
  [999_995, '1.00 MB'],
  [4_182_201, '4.18 MB'],
  [123_456_789_000, '123.46 GB'],
  [5e15, '5,000.00 TB'],
])('BR-UI-07: %i bytes is %s, as on the computer', (bytes, expected) => {
  expect(formatBytes(bytes)).toBe(expected);
});

it('uses the singular for one file', () => {
  expect([formatFiles(0), formatFiles(1), formatFiles(1200)]).toEqual([
    '0 files',
    '1 file',
    '1,200 files',
  ]);
});

it('explains why a scan ended early, if it is known', () => {
  expect(explainStop('low-battery')).toMatch(/battery was low/);
  expect(explainStop('time-limit')).toMatch(/Android limits/);
  expect(explainStop('user')).toBe("The last scan didn't finish.");
  expect(explainStop(null)).toBe("The last scan didn't finish.");
});
