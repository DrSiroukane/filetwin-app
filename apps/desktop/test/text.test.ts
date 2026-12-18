import { expect, it } from 'vitest';
import { formatAge, formatBytes, isOld } from '../src/renderer/text';
import { separatorFor } from '../src/scanner/csv';

const now = Date.parse('2026-12-17T12:00:00Z');

it.each([
  ['2026-12-17T01:00:00Z', 'today', false],
  ['2026-12-16T11:00:00Z', '1 day ago', false],
  ['2026-11-30T12:00:00Z', '17 days ago', false],
  ['2026-09-15T12:00:00Z', '3 months ago', true],
  ['2023-12-01T12:00:00Z', '3 years ago', true],
  ['2026-12-18T12:00:00Z', 'today', false], // The phone's clock may be ahead.
])('BR-REPORT-05: a report from %s is from %s', (time, age, old) => {
  expect(formatAge(time, now)).toBe(age);
  expect(isOld(time, now)).toBe(old);
});

it('shows sizes like the mobile app', () => {
  expect([999, 66_728, 4_182_201].map(formatBytes)).toEqual(['999 B', '66.73 KB', '4.18 MB']);
});

it('separates columns the way Excel expects in each region', () => {
  expect(['en-US', 'en-GB', 'fr-FR', 'fr-DZ', 'ar-DZ', 'de-DE'].map(separatorFor)).toEqual([
    ',',
    ',',
    ';',
    ';',
    ';',
    ';',
  ]);
});
