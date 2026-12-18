import { describe, expect, it } from 'vitest';
import { type Browsable, browse, byMonth, coverage, monthOf, yearsOf } from '../src/index';

const at = (date: string) => new Date(`${date}T12:00:00`).getTime();
const files: Browsable[] = [
  { path: 'DCIM/Camera/IMG_10.jpg', size: 300, time: at('2024-05-02') },
  { path: 'DCIM/Camera/IMG_9.jpg', size: 100, time: at('2026-12-01') },
  { path: 'Movies/clip.mp4', size: 900, time: at('2024-05-20') },
  { path: 'Pictures/a.png', size: 50, time: undefined },
  { path: 'Movies/Holiday/trip.MOV', size: 700, time: at('2025-01-15') },
];
const paths = (options: Parameters<typeof browse>[2]) =>
  browse(files, (file) => file, options).map((file) => file.path);

describe('browse', () => {
  it('sorts by size, largest first', () => {
    expect(paths({ sort: 'size' })[0]).toBe('Movies/clip.mp4');
    expect(paths({ sort: 'size', reversed: true })[0]).toBe('Pictures/a.png');
  });

  it('sorts names as people count, so IMG_9 comes before IMG_10', () => {
    expect(paths({ sort: 'name' }).slice(0, 3)).toEqual([
      'Pictures/a.png',
      'Movies/clip.mp4',
      'DCIM/Camera/IMG_9.jpg',
    ]);
  });

  it('sorts by folder, then by name', () => {
    expect(paths({ sort: 'folder' })).toEqual([
      'DCIM/Camera/IMG_9.jpg',
      'DCIM/Camera/IMG_10.jpg',
      'Movies/clip.mp4',
      'Movies/Holiday/trip.MOV',
      'Pictures/a.png',
    ]);
  });

  it('sorts by date, newest first, with undated files last', () => {
    const sorted = paths({ sort: 'date' });
    expect(sorted[0]).toBe('DCIM/Camera/IMG_9.jpg');
    expect(sorted.at(-1)).toBe('Pictures/a.png');
    expect(paths({ sort: 'date', reversed: true }).at(-1)).toBe('Pictures/a.png');
  });

  it('filters by kind and year, and searches in any case', () => {
    expect(paths({ sort: 'name', kinds: ['videos'], year: 2024 })).toEqual(['Movies/clip.mp4']);
    expect(paths({ sort: 'name', search: 'holiday' })).toEqual(['Movies/Holiday/trip.MOV']);
    expect(paths({ sort: 'name', kinds: [] })).toHaveLength(5);
  });

  it('uses the kind given rather than the extension', () => {
    const given = browse(files, (file) => ({ ...file, kind: 'videos' as const }), {
      sort: 'size',
      kinds: ['images'],
    });
    expect(given).toEqual([]);
  });
});

describe('months and years', () => {
  it('lists years newest first', () => {
    expect(yearsOf(files, (file) => file.time)).toEqual([2026, 2025, 2024]);
  });

  it('groups files that follow each other in the same month', () => {
    const sorted = browse(files, (file) => file, { sort: 'date' });
    expect(
      byMonth(sorted, (file) => file.time).map(({ month, items }) => [month, items.length]),
    ).toEqual([
      [202612, 1],
      [202501, 1],
      [202405, 2],
      [0, 1],
    ]);
    expect(monthOf(undefined)).toBe(0);
  });
});

describe('coverage', () => {
  it('BR-UI-09: counts identical copies only, and probable versions apart', () => {
    const summary = coverage({
      identical: { files: 70, bytes: 1_200_000_000 },
      probable: { files: 5, bytes: 50_000_000 },
      'not-found': { files: 15_200, bytes: 189_520_000_000 },
    });
    expect(summary.all).toEqual({ files: 15_275, bytes: 190_770_000_000 });
    expect(summary.copied.files).toBe(70);
    expect(summary.probable.files).toBe(5);
    expect(summary.share).toBeCloseTo(70 / 15_275);
  });

  it('is 0 without files', () => {
    expect(coverage({}).share).toBe(0);
  });
});
