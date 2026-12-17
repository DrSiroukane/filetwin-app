import { describe, expect, it } from 'vitest';
import { type ComputerFile, compare, type ReportFile, sizesToHash } from '../src/index';
import { comparison } from './fixtures';

const HASH = 'a'.repeat(64);
const OTHER = 'b'.repeat(64);

const phoneFile = (extra: Partial<ReportFile> = {}): ReportFile => ({
  type: 'file',
  volume: 'phone',
  path: 'DCIM/IMG_0001.jpg',
  size: 10,
  hash: HASH,
  ...extra,
});
const computerFile = (extra: Partial<ComputerFile> = {}): ComputerFile => ({
  volume: 'disk',
  path: 'Photos/a.jpg',
  size: 10,
  hash: HASH,
  ...extra,
});

function matchOne(
  file: ReportFile,
  files: ComputerFile[],
  { complete = true, hashAlgorithm = 'sha256' } = {},
) {
  const phone = { header: { hashAlgorithm: 'sha256' }, files: [file] };
  const computer = { hashAlgorithm, complete, scope: ['D:/Photos'], files };
  const { matches, scope } = compare(phone, computer);
  const [match] = matches;
  if (!match) throw new Error('No result for the file');
  return { ...match, scope };
}

it('gives the expected results for the shared example', () => {
  const { matches } = compare(comparison.phone, comparison.computer);
  const simple = matches.map((match) => ({
    result: match.result,
    ...(match.result === 'identical' && { copies: match.copies.map((copy) => copy.path) }),
    ...(match.result === 'not-checked' && { reason: match.doubt.reason }),
  }));
  expect(simple).toEqual(comparison.expected);
});

describe('identical', () => {
  it('BR-MATCH-01: ignores names and folders', () => {
    const result = matchOne(phoneFile(), [computerFile({ path: 'Other/renamed.png' })]);
    expect(result.result).toBe('identical');
  });

  it('BR-MATCH-01: needs the same size as well as the same hash', () => {
    const files = [computerFile({ size: 11 })];
    expect(matchOne(phoneFile(), files).result).toBe('not-found');
    // Size 11 is also wanted by another phone file, so the computer file is not filtered out.
    const phone = {
      header: { hashAlgorithm: 'sha256' },
      files: [phoneFile(), phoneFile({ size: 11, hash: OTHER })],
    };
    const computer = { hashAlgorithm: 'sha256', complete: true, scope: [], files };
    expect(compare(phone, computer).totals.identical.files).toBe(0);
  });

  it('BR-MATCH-02: same name and size is never enough', () => {
    const files = [computerFile({ path: 'DCIM/IMG_0001.jpg', hash: OTHER })];
    expect(matchOne(phoneFile(), files).result).toBe('not-found');
  });

  it('BR-SCAN-01: a match found before the scan stopped is kept', () => {
    expect(matchOne(phoneFile(), [computerFile()], { complete: false }).result).toBe('identical');
  });
});

describe('not found', () => {
  it('BR-MATCH-04: comes with the folders that were searched', () => {
    expect(matchOne(phoneFile(), [])).toMatchObject({ result: 'not-found', scope: ['D:/Photos'] });
  });
});

describe('BR-MATCH-05: doubt means not checked', () => {
  it('when the phone file has no hash', () => {
    const { hash, ...unread } = phoneFile({ unread: 'read-error' });
    expect(matchOne(unread, [computerFile()])).toMatchObject({
      result: 'not-checked',
      doubt: { reason: 'phone-file-unread', unread: 'read-error' },
    });
  });

  it('when a computer file of the same size was not read', () => {
    const { hash, ...noHash } = computerFile();
    for (const file of [noHash, { ...noHash, unread: 'cloud-only' as const }]) {
      expect(matchOne(phoneFile(), [file])).toMatchObject({
        result: 'not-checked',
        doubt: { reason: 'computer-files-unread', files: [file] },
      });
    }
  });

  it('but not when the unread file has another size', () => {
    const { hash, ...noHash } = computerFile({ size: 999 });
    expect(matchOne(phoneFile(), [noHash]).result).toBe('not-found');
  });

  it('BR-SCAN-01: when the computer scan did not finish', () => {
    expect(matchOne(phoneFile(), [], { complete: false })).toMatchObject({
      result: 'not-checked',
      doubt: { reason: 'scan-incomplete' },
    });
  });

  it('BR-MATCH-06: when the algorithms differ', () => {
    expect(matchOne(phoneFile(), [computerFile()], { hashAlgorithm: 'blake3' })).toMatchObject({
      result: 'not-checked',
      doubt: { reason: 'different-algorithm' },
    });
  });

  it('BR-MATCH-07: when the file is empty, even with a hash', () => {
    expect(matchOne(phoneFile({ size: 0 }), [computerFile({ size: 0 })])).toMatchObject({
      result: 'not-checked',
      doubt: { reason: 'empty-file' },
    });
  });
});

it('BR-SCAN-08: only sizes of readable phone files are worth hashing', () => {
  const { hash, ...unread } = phoneFile({ size: 30, unread: 'read-error' });
  expect(sizesToHash([phoneFile(), phoneFile({ size: 0 }), unread])).toEqual(new Set([10]));
});

it('compares 200,000 files quickly and loses none', () => {
  const count = 200_000;
  const hash = (i: number) => i.toString(16).padStart(64, '0');
  const size = (i: number) => 1 + (i % 50_000);
  const files = Array.from({ length: count }, (_, i) =>
    phoneFile({ path: `${i}`, size: size(i), hash: hash(i) }),
  );
  const copies = files
    .filter((_, i) => i % 2 === 0)
    .map((file) => computerFile({ size: file.size, hash: file.hash as string }));
  const phone = { header: { hashAlgorithm: 'sha256' }, files };
  const computer = { hashAlgorithm: 'sha256', complete: true, scope: [], files: copies };

  const started = performance.now();
  const { totals } = compare(phone, computer);
  const elapsed = performance.now() - started;

  expect(totals.identical.files).toBe(count / 2);
  expect(totals['not-found'].files).toBe(count / 2);
  console.log(`Compared ${count} files in ${Math.round(elapsed)} ms`);
  expect(elapsed).toBeLessThan(2000);
});
