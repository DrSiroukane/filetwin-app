import { describe, expect, it } from 'vitest';
import { type ComputerFile, compareSides, kindOf, type Side, sizesOnBothSides } from '../src/index';

const hash = (letter: string) => letter.repeat(64);

const file = (path: string, size: number, extra: Partial<ComputerFile> = {}): ComputerFile => ({
  volume: path.slice(0, 2),
  path,
  size,
  ...extra,
});
const side = (files: ComputerFile[], complete = true): Side => ({
  files,
  complete,
  scope: [files[0]?.path.slice(0, 3) ?? 'X:\\'],
});
const everything = (_file: ComputerFile) => true;
const results = (a: ComputerFile[], b: ComputerFile[], checked = everything) => {
  const compared = compareSides(side(a), side(b), { hashAlgorithm: 'sha256', checked });
  const simple = (direction: typeof compared.a) =>
    direction.matches.map((match) => `${match.file.path}: ${match.result}`);
  return { a: simple(compared.a), b: simple(compared.b), compared };
};

describe('comparing two sides', () => {
  it('BR-MATCH-01: finds a copy under another name, in both directions', () => {
    const { a, b, compared } = results(
      [file('D:\\Photos\\beach.jpg', 5, { hash: hash('a') })],
      [file('E:\\Old\\copy of beach.jpg', 5, { hash: hash('a') })],
    );
    expect(a).toEqual(['D:\\Photos\\beach.jpg: identical']);
    expect(b).toEqual(['E:\\Old\\copy of beach.jpg: identical']);
    expect(compared.a.sources[0]?.path).toBe('D:\\Photos\\beach.jpg');
  });

  it('BR-MATCH-04: a file on one side only is not found there, and absent from the other', () => {
    const { a, b, compared } = results(
      [file('D:\\only here.pdf', 7)],
      [file('E:\\something else.pdf', 9)],
    );
    expect(a).toEqual(['D:\\only here.pdf: not-found']);
    expect(b).toEqual(['E:\\something else.pdf: not-found']);
    expect(compared.a.scope).toEqual(['E:\\']);
  });

  it('BR-MATCH-12: copies are searched among all files, only checked files get a result', () => {
    const documents = (candidate: ComputerFile) => kindOf(candidate.path) === 'documents';
    const { a, b } = results(
      [file('D:\\Taxes.pdf', 5, { hash: hash('a') }), file('D:\\clip.mp4', 8)],
      [file('E:\\Taxes.bak', 5, { hash: hash('a') })],
      documents,
    );
    expect(a).toEqual(['D:\\Taxes.pdf: identical']);
    expect(b).toEqual([]);
  });

  it('BR-MATCH-02: an edited document with the same name is not found', () => {
    const { a } = results(
      [file('D:\\Letter.docx', 5, { hash: hash('a') })],
      [file('E:\\Letter.docx', 5, { hash: hash('b') })],
    );
    expect(a).toEqual(['D:\\Letter.docx: not-found']);
  });

  it('BR-MATCH-08: a smaller version that kept its capture time is probably the same', () => {
    const details = { capturedAt: '2026-05-02T10:11:12.345', width: 4000, height: 3000 };
    const { a, b, compared } = results(
      [file('D:\\IMG_1.jpg', 900, { details })],
      [file('E:\\IMG-WA0007.jpg', 100, { details: { ...details, width: 1600, height: 1200 } })],
    );
    expect(a).toEqual(['D:\\IMG_1.jpg: probable']);
    expect(b).toEqual(['E:\\IMG-WA0007.jpg: probable']);
    const [match] = compared.a.matches;
    expect(match?.result === 'probable' && match.suggestions[0]?.clues).toEqual([
      'capture-time',
      'proportions',
    ]);
  });

  it('BR-MATCH-08: answers are asked with both computer files', () => {
    const details = { capturedAt: '2026-05-02T10:11:12', width: 400, height: 300 };
    const source = file('D:\\IMG_1.jpg', 900, { details });
    const copy = file('E:\\small.jpg', 100, { details });
    const asked: string[] = [];
    const compared = compareSides(side([source]), side([copy]), {
      hashAlgorithm: 'sha256',
      checked: everything,
      decide: (from, to) => {
        asked.push(`${from.path} > ${to.path}`);
        return 'different';
      },
    });
    expect(asked).toEqual(['D:\\IMG_1.jpg > E:\\small.jpg', 'E:\\small.jpg > D:\\IMG_1.jpg']);
    expect(compared.a.matches[0]?.result).toBe('not-found');
  });

  it('BR-MATCH-07: empty files are not checked', () => {
    const { a } = results([file('D:\\empty.txt', 0)], [file('E:\\empty.txt', 0)]);
    expect(a).toEqual(['D:\\empty.txt: not-checked']);
  });

  it('BR-SCAN-01: without a complete search, a file that could have a copy is not checked', () => {
    const compared = compareSides(
      side([file('D:\\a.jpg', 5, { hash: hash('a') })]),
      side([file('E:\\b.jpg', 9)], false),
      { hashAlgorithm: 'sha256', checked: everything },
    );
    expect(compared.a.matches[0]).toMatchObject({
      result: 'not-checked',
      doubt: { reason: 'scan-incomplete' },
    });
  });

  it('BR-SCAN-03: a cloud-only file is not checked only if the other side has its size', () => {
    const cloud = { unread: 'cloud-only' } as const;
    const { a } = results(
      [file('D:\\same size.jpg', 5, cloud), file('D:\\unique size.jpg', 6, cloud)],
      [file('E:\\x.jpg', 5, { hash: hash('a') })],
    );
    expect(a).toEqual(['D:\\same size.jpg: not-checked', 'D:\\unique size.jpg: not-found']);
  });

  it('BR-SCAN-01: a file with a size on both sides but no hash was not reached', () => {
    const compared = compareSides(
      side([file('D:\\a.jpg', 5)]),
      side([file('E:\\b.jpg', 5, { hash: hash('a') })]),
      { hashAlgorithm: 'sha256', checked: everything },
    );
    expect(compared.a.matches[0]).toMatchObject({
      doubt: { reason: 'phone-file-unread', unread: 'not-reached' },
    });
  });

  it('BR-MATCH-01: two copies on one side are both identical to the copy on the other', () => {
    const same = { hash: hash('a') };
    const { a, b } = results(
      [file('D:\\1.jpg', 5, same), file('D:\\2.jpg', 5, same)],
      [file('E:\\x.jpg', 5, same)],
    );
    expect(a).toEqual(['D:\\1.jpg: identical', 'D:\\2.jpg: identical']);
    expect(b).toEqual(['E:\\x.jpg: identical']);
  });

  it('BR-MATCH-11: refuses a file that is on both sides', () => {
    expect(() => results([file('D:\\a.jpg', 5)], [file('D:\\A.JPG', 5)])).toThrow(/both sides/);
  });
});

describe('sizesOnBothSides', () => {
  it('BR-SCAN-10: keeps only sizes of checked files that the other side also has', () => {
    const images = (candidate: ComputerFile) => kindOf(candidate.path) === 'images';
    const a = [file('D:\\a.jpg', 1), file('D:\\b.jpg', 2), file('D:\\c.pdf', 3), file('D:\\e', 0)];
    const b = [file('E:\\x.bin', 1), file('E:\\y.jpg', 3), file('E:\\z.jpg', 4), file('E:\\f', 0)];
    expect(sizesOnBothSides(a, b, images)).toEqual(new Set([1, 3]));
  });
});
