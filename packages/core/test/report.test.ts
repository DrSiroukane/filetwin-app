import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { ReportError, type ReportFile, ReportReader, writeReport } from '../src/index';
import { hashes, problems, report, reportNames } from './fixtures';

function readAll(pieces: Iterable<string>) {
  const files: ReportFile[] = [];
  const reader = new ReportReader((file) => files.push(file));
  for (const piece of pieces) reader.push(piece);
  return { header: reader.finish(), files };
}

function problemOf(pieces: Iterable<string>) {
  try {
    readAll(pieces);
  } catch (error) {
    if (error instanceof ReportError) return error.problem;
    throw error;
  }
  return 'accepted';
}

const header = {
  app: 'test/1',
  deviceName: 'Test',
  scannedAt: '2026-12-17T18:00:00Z',
  hashAlgorithm: 'sha256',
  scope: ['DCIM'],
  complete: true,
  partialAccess: false,
};

describe('shared reports', () => {
  it.each(reportNames)('%s', (name) => {
    expect(problemOf([report(name)])).toBe(name.startsWith('valid') ? 'accepted' : problems[name]);
  });

  it('BR-REPORT-01: a newer minor version keeps its files and ignores the rest', () => {
    const { files } = readAll([report('valid-newer-minor')]);
    expect(files).toHaveLength(2);
    expect(files[0]).not.toHaveProperty('rating');
    expect(files[1]?.unread).toBe('other');
  });
});

describe('reading in pieces', () => {
  const text = report('valid');
  const whole = readAll([text]);

  it('gives the same result wherever the report is split', () => {
    for (let at = 0; at <= text.length; at++) {
      expect(readAll([text.slice(0, at), text.slice(at)])).toEqual(whole);
    }
    expect(readAll(text)).toEqual(whole);
  });

  it('BR-REPORT-02: is refused wherever it is cut off', () => {
    // The very last character is a line break, which the report doesn't need.
    for (let at = 0; at < text.length - 1; at++) {
      expect(problemOf([text.slice(0, at)])).not.toBe('accepted');
    }
  });

  it('refuses an endless line instead of filling the memory', () => {
    const piece = 'x'.repeat(100_000);
    expect(problemOf(Array.from({ length: 11 }, () => piece))).toBe('not-a-report');
    expect(() => {
      const reader = new ReportReader(() => {});
      while (true) reader.push(piece);
    }).toThrow(ReportError);
  });
});

describe('writing', () => {
  const hash = 'a'.repeat(64);

  it('keeps unusual file names unchanged', () => {
    const names = ['été.jpg', 'صورة.jpg', '😀.jpg', 'two\nlines.jpg', 'quote".jpg', 'a\u2028b.jpg'];
    const files = names.map((path) => ({ volume: 'v', path, size: 1, hash }));
    expect(readAll(writeReport(header, files)).files.map((file) => file.path)).toEqual(names);
  });

  it('refuses to write a file with both a hash and a reason, or neither', () => {
    const file = { volume: 'v', path: 'a', size: 1 };
    expect(() => [...writeReport(header, [file])]).toThrow();
    expect(() => [...writeReport(header, [{ ...file, hash, unread: 'empty' }])]).toThrow();
  });

  it('BR-PRIV-02: never writes a location, even if given one', () => {
    const file = { volume: 'v', path: 'a', size: 1, hash, latitude: 48.8, location: '48.8,2.3' };
    expect([...writeReport(header, [file])].join('')).not.toContain('48.8');
  });
});

describe('shared hashes', () => {
  it.each(hashes)('$name', ({ text, times, sha256 }) => {
    expect(createHash('sha256').update(text.repeat(times)).digest('hex')).toBe(sha256);
  });
});
