import { describe, expect, it } from 'vitest';
import {
  type ComputerFile,
  compare,
  type Decide,
  type LocatedFile,
  type Match,
  type ReportFile,
  type ReportHeader,
  ReportReader,
  ResultReader,
  type ResultRecord,
  writeReport,
  writeResult,
} from '../src/index';

const hash = (n: number) => n.toString(16).padStart(64, '0');
let next = 1;

const photo = (extra: Partial<ReportFile> = {}): ReportFile => ({
  type: 'file',
  volume: 'external_primary',
  path: `DCIM/Camera/${next}.jpg`,
  size: 4_000_000,
  hash: hash(next++),
  modifiedAt: '2026-05-02T10:11:15Z',
  capturedAt: '2026-05-02T10:11:12',
  width: 4000,
  height: 3000,
  ...extra,
});
const video = (extra: Partial<ReportFile> = {}): ReportFile =>
  photo({
    path: `DCIM/Camera/${next}.mp4`,
    size: 90_000_000,
    capturedAt: undefined,
    recordedAt: '2026-05-02T09:11:12Z',
    durationMs: 42_000,
    width: 1920,
    height: 1080,
    ...extra,
  });

/** A reduced copy of a phone file: other content and size, the same details. */
const copyOf = (phone: ReportFile, extra: Partial<ComputerFile> = {}): ComputerFile => ({
  volume: 'disk',
  path: `D:\\Photos\\${phone.path.split('/').pop()}`,
  size: Math.round(phone.size / 4),
  hash: hash(next++),
  details: {
    ...(phone.capturedAt && { capturedAt: phone.capturedAt }),
    ...(phone.recordedAt && { recordedAt: phone.recordedAt }),
    ...(phone.width && { width: Math.round(phone.width / 2) }),
    ...(phone.height && { height: Math.round(phone.height / 2) }),
    ...(phone.durationMs && { durationMs: phone.durationMs + 300 }),
  },
  ...extra,
});

function run(
  phoneFiles: ReportFile[],
  computerFiles: ComputerFile[],
  decide?: Decide<ComputerFile>,
) {
  const header = { hashAlgorithm: 'sha256' };
  const scan = {
    hashAlgorithm: 'sha256',
    complete: true,
    scope: [],
    files: computerFiles,
    ...(decide && { decide }),
  };
  return compare({ header, files: phoneFiles }, scan).matches;
}
const resultOf = (phone: ReportFile, computer: ComputerFile[], others: ReportFile[] = []) =>
  run([phone, ...others], computer)[0] as Match<ComputerFile>;

describe('BR-MATCH-08: a strong clue and a supporting clue', () => {
  it('scenario 1: a reduced copy that kept its capture time', () => {
    const phone = photo();
    const match = resultOf(phone, [copyOf(phone)]);
    expect(match).toMatchObject({
      result: 'probable',
      suggestions: [{ clues: ['capture-time', 'proportions', 'name'] }],
    });
  });

  it('a renamed copy with other proportions is not enough', () => {
    const phone = photo();
    const copy = copyOf(phone, { path: 'D:\\renamed.jpg' });
    copy.details = { ...copy.details, width: 1000, height: 1000 };
    expect(resultOf(phone, [copy]).result).toBe('not-found');
  });

  it('a rotated copy keeps its proportions', () => {
    const phone = photo();
    const copy = copyOf(phone, { path: 'D:\\renamed.jpg' });
    copy.details = { ...copy.details, width: 1500, height: 2000 };
    expect(resultOf(phone, [copy])).toMatchObject({
      result: 'probable',
      suggestions: [{ clues: ['capture-time', 'proportions'] }],
    });
  });

  it('scenario 2: a messaging copy without metadata stays "not found"', () => {
    const phone = photo();
    expect(
      resultOf(phone, [copyOf(phone, { path: 'D:\\IMG-WA0001.jpg', details: {} })]).result,
    ).toBe('not-found');
  });

  it('scenario 4: the same name alone is never enough', () => {
    const phone = photo();
    const other = copyOf(phone, { details: { width: 2000, height: 1500 } });
    expect(resultOf(phone, [other]).result).toBe('not-found');
  });

  it('scenario 5: an edited version that kept its capture time', () => {
    const phone = photo();
    const edited = copyOf(phone, { path: 'D:\\Photos\\edited.jpg', size: phone.size + 5000 });
    edited.details = { ...edited.details, width: 4000, height: 3000 };
    expect(resultOf(phone, [edited])).toMatchObject({ result: 'probable' });
  });

  it('scenario 8: capture times that differ by hours are not the same', () => {
    const phone = photo();
    const shifted = copyOf(phone);
    shifted.details = { ...shifted.details, capturedAt: '2026-05-02T11:11:12' };
    expect(resultOf(phone, [shifted]).result).toBe('not-found');
  });

  it('a modified time alone supports the capture time', () => {
    const phone = photo({ width: undefined, height: undefined });
    const copy = copyOf(phone, { path: 'D:\\x.jpg', modifiedAt: '2026-05-02T10:11:16Z' });
    expect(resultOf(phone, [copy])).toMatchObject({
      suggestions: [{ clues: ['capture-time', 'modified-time'] }],
    });
  });
});

describe('BR-MATCH-09: bursts and other files that look alike', () => {
  it('scenario 3: two phone photos from the same second get no suggestion', () => {
    const first = photo();
    const second = photo();
    const matches = run([first, second], [copyOf(first)]);
    expect(matches.map((match) => match.result)).toEqual(['not-found', 'not-found']);
  });

  it('but milliseconds tell a burst apart', () => {
    const first = photo({ capturedAt: '2026-05-02T10:11:12.100' });
    const second = photo({ capturedAt: '2026-05-02T10:11:12.400' });
    const matches = run([first, second], [copyOf(first)]);
    expect(matches.map((match) => match.result)).toEqual(['probable', 'not-found']);
  });

  it('milliseconds written with more digits are the same', () => {
    const phone = photo({ capturedAt: '2026-05-02T10:11:12.1' });
    const copy = copyOf(phone);
    copy.details = { ...copy.details, capturedAt: '2026-05-02T10:11:12.100' };
    expect(resultOf(phone, [copy]).result).toBe('probable');
  });

  it('is not fooled by a copy of another phone photo from the same moment', () => {
    const first = photo({ capturedAt: '2026-05-02T10:11:12.100' });
    const second = photo({ capturedAt: '2026-05-02T10:11:12.100', path: 'DCIM/Camera/b.jpg' });
    // An exact copy of the second photo, with the same details as the first.
    const copy = copyOf(first, { hash: second.hash as string, size: second.size });
    expect(run([first], [copy])[0]?.result).toBe('probable');
    expect(run([first, second], [copy]).map((match) => match.result)).toEqual([
      'not-found',
      'identical',
    ]);
  });
});

describe('order and priority', () => {
  it('scenario 6: an identical copy wins over a probable one', () => {
    const phone = photo();
    const exact: ComputerFile = {
      volume: 'disk',
      path: 'D:\\a.jpg',
      size: phone.size,
      hash: phone.hash ?? '',
    };
    expect(resultOf(phone, [copyOf(phone), exact]).result).toBe('identical');
  });

  it('scenario 7: several copies are all listed, clearest first', () => {
    const phone = photo();
    const renamed = copyOf(phone, { path: 'D:\\other name.jpg' });
    const named = copyOf(phone);
    const match = resultOf(phone, [renamed, named]);
    expect(match?.result === 'probable' && match.suggestions.map((s) => s.file.path)).toEqual([
      named.path,
      renamed.path,
    ]);
  });

  it('comes before doubt: a probable copy is more useful than "not checked"', () => {
    const phone = photo();
    const unread: ComputerFile = {
      volume: 'disk',
      path: 'D:\\u.jpg',
      size: phone.size,
      unread: 'read-error',
    };
    expect(resultOf(phone, [unread, copyOf(phone)]).result).toBe('probable');
  });
});

describe('videos', () => {
  it('match by recording time and duration', () => {
    const phone = video();
    const copy = copyOf(phone, { path: 'D:\\VID-renamed.mp4' });
    copy.details = { ...copy.details, recordedAt: '2026-05-02T09:11:12.800Z' };
    expect(resultOf(phone, [copy])).toMatchObject({
      result: 'probable',
      suggestions: [{ clues: ['recording-time', 'proportions', 'duration'] }],
    });
  });

  it('two phone videos within a second get no suggestion', () => {
    const first = video();
    const second = video({ recordedAt: '2026-05-02T09:11:12.500Z' });
    expect(run([first, second], [copyOf(first)]).map((match) => match.result)).toEqual([
      'not-found',
      'not-found',
    ]);
  });

  it('a recording time two seconds away is another video', () => {
    const phone = video();
    const copy = copyOf(phone);
    copy.details = { ...copy.details, recordedAt: '2026-05-02T09:11:14.100Z' };
    expect(resultOf(phone, [copy]).result).toBe('not-found');
  });
});

describe("BR-MATCH-10: the user's answers", () => {
  it('a pair marked different is no longer suggested, and one marked the same comes first', () => {
    const phone = photo();
    const a = copyOf(phone);
    const b = copyOf(phone, { path: 'D:\\other.jpg' });
    const answers =
      (answer: 'same' | 'different', of: ComputerFile): Decide<ComputerFile> =>
      (_, computer) =>
        computer === of ? answer : undefined;

    const different = run([phone], [a, b], answers('different', a))[0];
    expect(different?.result === 'probable' && different.suggestions.map((s) => s.file)).toEqual([
      b,
    ]);

    const same = run([phone], [a, b], answers('same', b))[0];
    expect(same).toMatchObject({
      result: 'probable',
      suggestions: [{ file: b, decision: 'same' }, { file: a }],
    });
  });

  it('a pair marked the same is still not identical', () => {
    const phone = photo();
    const copy = copyOf(phone);
    expect(run([phone], [copy], () => 'same')[0]?.result).toBe('probable');
  });
});

describe('files', () => {
  const header: ReportHeader = {
    type: 'header',
    format: '1.1',
    app: 'test',
    deviceName: 'Test phone',
    scannedAt: '2026-12-17T18:00:00Z',
    hashAlgorithm: 'sha256',
    scope: [],
    complete: true,
    partialAccess: false,
  };

  it('a report keeps the recording time of videos', () => {
    const { type, ...file } = video();
    const files: ReportFile[] = [];
    const reader = new ReportReader((read) => files.push(read));
    reader.push([...writeReport(header, [file])].join(''));
    reader.finish();
    expect(files[0]?.recordedAt).toBe('2026-05-02T09:11:12Z');
  });

  function results(
    phoneFiles: ReportFile[],
    computerFiles: LocatedFile[],
    decide?: Decide<LocatedFile>,
  ) {
    const comparison = compare(
      { header, files: phoneFiles },
      {
        hashAlgorithm: 'sha256',
        complete: true,
        scope: [],
        files: computerFiles,
        ...(decide && { decide }),
      },
    );
    return [
      ...writeResult(
        { app: 'test', comparedAt: header.scannedAt, phone: header, searched: [] },
        comparison,
      ),
    ].join('');
  }
  const located = (file: ComputerFile): LocatedFile => ({
    ...file,
    drive: 'Backup (D:)',
    seenAt: '2026-12-17T20:00:00Z',
  });

  it('results carry the suggestions, their clues and the answers', () => {
    const phone = photo();
    const text = results([phone], [located(copyOf(phone))], () => 'same');
    const records: ResultRecord[] = [];
    const reader = new ResultReader((record) => records.push(record));
    reader.push(text);
    reader.finish();
    expect(records[0]).toMatchObject({
      result: 'probable',
      suggestions: [
        { clues: ['capture-time', 'proportions', 'name'], decision: 'same', size: 1_000_000 },
      ],
    });
    expect(records[0]?.copies).toBeUndefined();
  });

  it('BR-REPORT-01: an app reads a result that a later version adds as "not checked"', () => {
    const phone = photo();
    const text = results([phone], []).replace(
      '"result":"not-found"',
      '"result":"similar","extra":[1]',
    );
    const records: ResultRecord[] = [];
    const reader = new ResultReader((record) => records.push(record));
    reader.push(text);
    reader.finish();
    expect(records[0]).toMatchObject({ result: 'not-checked', reason: 'newer-version' });
  });
});
