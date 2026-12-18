import { execFileSync } from 'node:child_process';
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  truncateSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { type NewFile, ResultReader, type ResultRecord } from '@filetwin/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Database, Folder } from '../src/scanner/database';
import type { Drive } from '../src/scanner/drives';
import { listWindowsDrives } from '../src/scanner/drives';
import { hashFile } from '../src/scanner/files';
import { Service } from '../src/scanner/service';
import type { Details, ResultGroup } from '../src/shared/api';
import { phoneFile, reportBytes, sha256, temporaryFolder } from './helpers';
import { jpeg, tiff } from './media';

const sharedHashes: { name: string; text: string; times: number; sha256: string }[] = JSON.parse(
  readFileSync(new URL('../../../packages/core/fixtures/hashes.json', import.meta.url), 'utf8'),
);

let disk: ReturnType<typeof temporaryFolder>;
let data: ReturnType<typeof temporaryFolder>;
let drives: Drive[];
let service: Service;
let onProgress: () => void;

function newService() {
  return new Service({
    dataFolder: data.root,
    appVersion: 'test',
    listDrives: async () => drives,
    onChange: () => onProgress(),
  });
}

beforeEach(() => {
  disk = temporaryFolder();
  data = temporaryFolder();
  const letter = disk.root.slice(0, 2);
  drives = [{ id: 'AAAA1111', letter, label: 'Backup', fileSystem: 'NTFS' }];
  onProgress = () => {};
  service = newService();
});
afterEach(async () => {
  await service.close();
  disk.clean();
  data.clean();
});

const importReport = (files: NewFile[]) =>
  service.importReport(data.write('phone.filetwin.gz', reportBytes(files)));

async function compareAll(fromScratch = false) {
  await service.handle({ type: 'start', fromScratch });
  await service.finished();
  const state = await service.getState();
  expect(state.error).toBeNull();
  return state;
}

async function rows(
  group: ResultGroup | 'probable',
  search = '',
  sort: 'path' | 'size' | 'date' = 'path',
) {
  const options = { type: 'getRows', group, search, sort, offset: 0, limit: 500 } as const;
  return (await service.handle(options)) as Awaited<{
    total: number;
    rows: { path: string; note: string; index: number }[];
  }>;
}
const paths = async (group: ResultGroup) => (await rows(group)).rows.map((row) => row.path);

describe('comparing', () => {
  it('BR-MATCH-01, BR-MATCH-02: finds copies by content, whatever their name', async () => {
    disk.write('Holiday/été صورة 😀.jpg', 'beach');
    disk.write('a/b/second copy.bin', 'beach');
    disk.write('IMG_2.jpg', 'other');
    await importReport([
      phoneFile('DCIM/IMG_1.jpg', 'beach'),
      phoneFile('DCIM/IMG_2.jpg', 'phone'),
    ]);
    await service.addFolder(disk.root);
    const state = await compareAll();

    expect(state.summary).toMatchObject({
      complete: true,
      totals: { identical: { files: 1, bytes: 5 }, 'not-found': { files: 1, bytes: 5 } },
    });
    expect(await paths('not-found')).toEqual(['DCIM/IMG_2.jpg']);
    const [row] = (await rows('identical')).rows;
    const details = await service.handle({ type: 'getDetails', index: row?.index ?? -1 });
    expect(details).toMatchObject({
      path: 'DCIM/IMG_1.jpg',
      files: [
        { path: disk.path('Holiday\\été صورة 😀.jpg'), connected: true },
        { path: disk.path('a\\b\\second copy.bin'), connected: true },
      ],
    });
    expect(await service.locate(row?.index ?? -1, 0)).toBe(disk.path('Holiday\\été صورة 😀.jpg'));
    expect(await service.locate(row?.index ?? -1, 9)).toBeNull();
  });

  it('searches and sorts', async () => {
    await importReport([
      phoneFile('DCIM/small.jpg', 'a', { modifiedAt: '2026-01-03T00:00:00Z' }),
      phoneFile('DCIM/LARGE.jpg', 'aaa', { modifiedAt: '2026-01-01T00:00:00Z' }),
      phoneFile('Pictures/medium.jpg', 'aa', { modifiedAt: '2026-01-02T00:00:00Z' }),
    ]);
    await service.addFolder(disk.root);
    await compareAll();
    const names = async (...args: Parameters<typeof rows>) =>
      (await rows(...args)).rows.map((row) => row.path.replace(/.*\//, ''));
    expect(await names('not-found', '', 'size')).toEqual(['LARGE.jpg', 'medium.jpg', 'small.jpg']);
    expect(await names('not-found', '', 'date')).toEqual(['small.jpg', 'medium.jpg', 'LARGE.jpg']);
    expect(await names('not-found', ' large ')).toEqual(['LARGE.jpg']);
  });

  it('remembers the report and the result after a restart', async () => {
    disk.write('a.jpg', 'beach');
    await importReport([phoneFile('DCIM/1.jpg', 'beach')]);
    await service.addFolder(disk.root);
    await compareAll();
    await service.close();
    rmSync(data.path('phone.filetwin.gz'));

    service = newService();
    await service.open();
    const state = await service.getState();
    expect(state.report).toMatchObject({ deviceName: 'Test phone', files: 1 });
    expect(state.summary?.totals.identical.files).toBe(1);
  });
});

describe('scanning again', () => {
  it('BR-SCAN-04: reads only new and changed files, unless asked to read everything', async () => {
    const time = new Date('2026-05-02T10:00:00Z');
    const same = disk.write('same-time.jpg', 'one');
    utimesSync(same, time, time);
    disk.write('deleted.jpg', 'two');
    disk.write('changed.jpg', 'old');
    await importReport(['one', 'two', 'six', 'new'].map((text) => phoneFile(`DCIM/${text}`, text)));
    await service.addFolder(disk.root);
    await compareAll();
    expect(await paths('identical')).toEqual(['DCIM/one', 'DCIM/two']);

    // Same size and time: a normal scan can't notice it, which proves that it wasn't read.
    writeFileSync(same, 'six');
    utimesSync(same, time, time);
    rmSync(disk.path('deleted.jpg'));
    disk.write('changed.jpg', 'new');
    utimesSync(disk.path('changed.jpg'), time, time);
    await compareAll();
    expect(await paths('identical')).toEqual(['DCIM/one', 'DCIM/new']);

    await compareAll(true);
    expect(await paths('identical')).toEqual(['DCIM/six', 'DCIM/new']);
  });

  it('uses another report without reading the same files again', async () => {
    const file = disk.write('a.jpg', 'one');
    await importReport([phoneFile('DCIM/1', 'one')]);
    await service.addFolder(disk.root);
    await compareAll();
    await importReport([phoneFile('DCIM/other', 'one'), phoneFile('DCIM/x', 'four')]);
    expect((await service.getState()).summary).toBeNull();
    const before = statSync(file).atimeMs;
    await compareAll();
    expect(await paths('identical')).toEqual(['DCIM/other']);
    expect(statSync(file).atimeMs).toBe(before);
  });
});

describe('BR-SCAN-01: unfinished scans', () => {
  it('keeps what was found when stopped, and continues later', async () => {
    disk.write('a.jpg', 'first');
    // Takes no space, and takes long enough to read that the scan can be stopped.
    disk.write('b.mp4', '');
    execFileSync('fsutil', ['sparse', 'setflag', disk.path('b.mp4')]);
    truncateSync(disk.path('b.mp4'), 30 * 1024 ** 3);
    drives = drives.map((drive) => ({ ...drive, fileSystem: 'test' })); // Not taken for cloud-only.
    await importReport([
      phoneFile('DCIM/first.jpg', 'first'),
      phoneFile('DCIM/big.mp4', 'x', { size: 30 * 1024 ** 3 }),
      phoneFile('DCIM/nowhere.jpg', 'nowhere'),
    ]);
    await service.addFolder(disk.root);
    await service.handle({ type: 'start', fromScratch: false });
    await new Promise((resolve) => setTimeout(resolve, 800));
    expect((await service.getState()).progress).toMatchObject({ phase: 'reading', files: 1 });
    await service.handle({ type: 'stop' });

    const state = await service.getState();
    expect(state.progress).toBeNull();
    expect(await paths('identical')).toEqual(['DCIM/first.jpg']);
    expect(await paths('not-checked')).toEqual(['DCIM/big.mp4']);
    // Listing had finished, so a file of any other size is certainly not there.
    expect(await paths('not-found')).toEqual(['DCIM/nowhere.jpg']);

    truncateSync(disk.path('b.mp4'), 0);
    await compareAll();
    expect(await paths('not-checked')).toEqual([]);
  });

  it('never says "not found" if listing stopped', async () => {
    for (let i = 0; i < 300; i++) disk.write(`folder ${i}/a.jpg`, `${i}`);
    await importReport([phoneFile('DCIM/nowhere.jpg', 'nowhere')]);
    await service.addFolder(disk.root);
    await service.handle({ type: 'start', fromScratch: false });
    await service.handle({ type: 'stop' });
    expect(await paths('not-found')).toEqual([]);
    expect((await rows('not-checked')).rows[0]?.note).toMatch(/was not searched/);
    expect((await service.getState()).folders[0]?.complete).toBe(false);
  });

  it('keeps earlier results when a drive is unplugged during a scan', async () => {
    disk.write('a.jpg', 'beach');
    await importReport([phoneFile('DCIM/1.jpg', 'beach'), phoneFile('DCIM/2.jpg', 'mountain')]);
    await service.addFolder(disk.root);
    await compareAll();

    const [drive] = drives as [Drive];
    let asked = 0;
    // There when the scan starts, and gone when it ends.
    const unplugged = new Service({
      dataFolder: data.root,
      appVersion: 'test',
      listDrives: async () => (asked++ === 0 ? [drive] : []),
      onChange: () => {},
    });
    await unplugged.open();
    renameSync(disk.root, `${disk.root}-gone`);
    await unplugged.handle({ type: 'start', fromScratch: false });
    await unplugged.finished();
    const state = await unplugged.getState();
    await unplugged.close();
    renameSync(`${disk.root}-gone`, disk.root);
    expect(state.summary?.totals).toMatchObject({
      identical: { files: 1 },
      'not-checked': { files: 1 },
      'not-found': { files: 0 },
    });
  });
});

describe('hashing', () => {
  it.each(sharedHashes)(
    'gives the shared hash: $name',
    async ({ text, times, sha256: expected }) => {
      const path = disk.write('file', text.repeat(times));
      const { size, mtimeMs } = statSync(path);
      const file = { size, modified: Math.trunc(mtimeMs) };
      expect(await hashFile(path, file, new AbortController().signal)).toEqual({ hash: expected });
    },
  );

  it('keeps finished files when the app closes during a scan', async () => {
    const path = disk.write('a.jpg', 'first');
    disk.write('b.mp4', '');
    execFileSync('fsutil', ['sparse', 'setflag', disk.path('b.mp4')]);
    truncateSync(disk.path('b.mp4'), 30 * 1024 ** 3);
    drives = drives.map((drive) => ({ ...drive, fileSystem: 'test' }));
    await importReport([
      phoneFile('DCIM/first.jpg', 'first'),
      phoneFile('DCIM/big.mp4', 'x', { size: 30 * 1024 ** 3 }),
    ]);
    await service.addFolder(disk.root);
    await service.handle({ type: 'start', fromScratch: false });
    await new Promise((resolve) => setTimeout(resolve, 800));
    await service.close();

    service = newService();
    await service.open();
    expect(await paths('identical')).toEqual(['DCIM/first.jpg']);
    expect(await paths('not-checked')).toEqual(['DCIM/big.mp4']);
    expect(existsSync(path)).toBe(true);
  });
});

describe('drives', () => {
  it('recognises a drive after its letter changed, and says when it is missing', async () => {
    disk.write('a.jpg', 'beach');
    await importReport([phoneFile('DCIM/1.jpg', 'beach'), phoneFile('DCIM/2.jpg', 'none')]);
    await service.addFolder(disk.root);
    await compareAll();
    const [drive] = drives as [Drive];

    drives = [];
    let state = await compareAll();
    expect(state.folders).toMatchObject([{ connected: false, complete: true }]);
    expect(await paths('identical')).toEqual(['DCIM/1.jpg']);
    expect(await service.locate((await rows('identical')).rows[0]?.index ?? -1, 0)).toBeNull();

    drives = [{ ...drive, letter: 'Q:' }];
    state = await service.getState();
    expect(state.folders[0]?.connected).toBe(true);
    const index = (await rows('identical')).rows[0]?.index ?? -1;
    expect(await service.locate(index, 0)).toBe(`Q:${disk.path('a.jpg').slice(2)}`);

    // Another drive with the same letter and label is not the same drive.
    drives = [{ ...drive, id: 'BBBB2222' }];
    expect((await service.getState()).folders[0]?.connected).toBe(false);
  });

  it('never says "not found" for a drive that was never scanned', async () => {
    await importReport([phoneFile('DCIM/1.jpg', 'beach')]);
    await service.addFolder(disk.root);
    drives = [];
    await compareAll();
    expect(await paths('not-checked')).toEqual(['DCIM/1.jpg']);
  });

  it('lists the real drives of this computer', async () => {
    const real = await listWindowsDrives();
    const system = real.find(({ letter }) => letter === process.env.SystemDrive);
    expect(system).toMatchObject({ id: expect.stringMatching(/^[0-9A-F]+$/), fileSystem: 'NTFS' });
  });
});

describe('BR-SCAN-07: each file once', () => {
  it('merges folders inside each other', async () => {
    disk.write('Photos/2026/a.jpg', 'beach');
    await importReport([phoneFile('DCIM/1.jpg', 'beach')]);
    await service.addFolder(disk.path('Photos/2026'));
    await compareAll();
    await service.addFolder(disk.path('Photos').toUpperCase());
    expect((await service.getState()).folders.map((folder) => folder.path)).toEqual([
      disk.path('Photos'),
    ]);
    await expect(service.addFolder(disk.path('Photos/2026'))).rejects.toThrow(/already included/);
    await compareAll();
    expect((await rows('identical')).rows).toMatchObject([{ copies: 1 }]);
  });

  it('does not confuse folders whose names start the same', async () => {
    disk.write('Photos/a.jpg', 'one');
    disk.write('Photos 2/b.jpg', 'two');
    disk.write('Photos-old/c.jpg', 'six');
    await importReport(['one', 'two', 'six'].map((text) => phoneFile(text, text)));
    await service.addFolder(disk.path('Photos'));
    await service.addFolder(disk.path('Photos 2'));
    await compareAll();
    expect(await paths('identical')).toEqual(['one', 'two']);
    const [first] = (await service.getState()).folders;
    await service.handle({ type: 'removeFolder', id: first?.id ?? -1 });
    await compareAll();
    expect(await paths('identical')).toEqual(['two']);
  });

  it('does not follow junctions', async () => {
    disk.write('Photos/a.jpg', 'beach');
    symlinkSync(disk.root, disk.path('Photos/loop'), 'junction');
    await importReport([phoneFile('DCIM/1.jpg', 'beach')]);
    await service.addFolder(disk.root);
    const state = await compareAll();
    expect(state.summary?.complete).toBe(true);
    expect((await rows('identical')).rows).toMatchObject([{ copies: 1 }]);
  });
});

describe('files that cannot be used', () => {
  it('BR-SCAN-09: ignores the recycle bin', async () => {
    disk.write('$RECYCLE.BIN/S-1-5/$R1.jpg', 'beach');
    await importReport([phoneFile('DCIM/1.jpg', 'beach')]);
    await service.addFolder(disk.root);
    await compareAll();
    expect(await paths('not-found')).toEqual(['DCIM/1.jpg']);
  });

  it('BR-SCAN-03: never opens a file that takes no space on the disk', async () => {
    const path = disk.write('cloud.jpg', '');
    execFileSync('fsutil', ['sparse', 'setflag', path]);
    truncateSync(path, 5000);
    const content = '\0'.repeat(5000);
    await importReport([phoneFile('DCIM/1.jpg', content)]);
    await service.addFolder(disk.root);
    await compareAll();
    expect((await rows('not-checked')).rows[0]?.note).toMatch(/only in the cloud/);

    // Its content does match, so opening it would have given another result.
    writeFileSync(path, content);
    execFileSync('fsutil', ['sparse', 'setflag', path, '0']);
    await compareAll();
    expect(await paths('identical')).toEqual(['DCIM/1.jpg']);
  });

  it('BR-MATCH-05: a locked file or folder leads to doubt, and the scan continues', async () => {
    const user = `${process.env.USERDOMAIN}\\${process.env.USERNAME}`;
    const file = disk.write('locked.jpg', 'beach');
    mkdirSync(disk.path('closed'));
    disk.write('open/b.jpg', 'mountain');
    const deny = (path: string) => execFileSync('icacls', [path, '/deny', `${user}:(RD)`]);
    const allow = (path: string) => execFileSync('icacls', [path, '/remove:d', user]);
    await importReport([
      phoneFile('DCIM/1.jpg', 'beach'),
      phoneFile('DCIM/2.jpg', 'mountain'),
      phoneFile('DCIM/3.jpg', 'nowhere'),
    ]);
    await service.addFolder(disk.root);
    deny(file);
    try {
      let state = await compareAll();
      expect(await paths('identical')).toEqual(['DCIM/2.jpg']);
      expect((await rows('not-checked')).rows[0]?.note).toMatch(/could not be read/);
      expect(await paths('not-found')).toEqual(['DCIM/3.jpg']);
      expect(state.problems).toEqual({ count: 1, examples: [file] });

      deny(disk.path('closed'));
      state = await compareAll();
      expect(state.problems.examples).toContain(disk.path('closed'));
      expect(await paths('not-found')).toEqual([]);
    } finally {
      allow(file);
      allow(disk.path('closed'));
    }
  });

  it('BR-SCAN-05: does not trust a file that changes while it is read', async () => {
    const path = disk.write('growing.jpg', 'a'.repeat(50_000_000));
    await importReport([phoneFile('DCIM/1.jpg', 'a'.repeat(50_000_000))]);
    await service.addFolder(disk.root);
    onProgress = () => appendFileSync(path, 'b');
    await compareAll();
    expect(await paths('identical')).toEqual([]);
  });

  it('reads paths longer than 260 characters', async () => {
    const name = `${'long folder name/'.repeat(20)}a.jpg`;
    disk.write(name, 'beach');
    expect(disk.path(name).length).toBeGreaterThan(330);
    await importReport([phoneFile('DCIM/1.jpg', 'beach')]);
    await service.addFolder(disk.root);
    await compareAll();
    expect(await paths('identical')).toEqual(['DCIM/1.jpg']);
  });
});

describe('reports', () => {
  const good = () => reportBytes([phoneFile('DCIM/1.jpg', 'beach')]);

  it('BR-REPORT-02: refuses a damaged report and keeps the previous one', async () => {
    await service.importReport(data.write('good.gz', good()));
    const cases: [string, Buffer, RegExp][] = [
      ['cut.gz', good().subarray(0, -20), /damaged/],
      ['photo.jpg', Buffer.from('not compressed'), /not a FileTwin report/],
      ['other.gz', gz('Name,Size\n'), /not a FileTwin report/],
      ['newer.gz', gz('{"type":"header","format":"2.0"}\n'), /newer version/],
    ];
    for (const [name, content, message] of cases) {
      await expect(service.importReport(data.write(name, content))).rejects.toThrow(message);
    }
    await expect(service.importReport(data.path('missing.gz'))).rejects.toThrow(/not be opened/);
    expect((await service.getState()).report?.files).toBe(1);
  });

  it('refuses a small file that unpacks to an enormous one', async () => {
    const { loadReport } = await import('../src/scanner/report');
    const path = data.write('bomb.gz', gz(`${'\n'.repeat(5_000_000)}`));
    await expect(loadReport(path, 1_000_000)).rejects.toThrow();
  });
});

describe('exporting', () => {
  beforeEach(async () => {
    disk.write('a.jpg', 'beach');
    await importReport([
      phoneFile('DCIM/1, "one".jpg', 'beach'),
      phoneFile('=HYPERLINK("http://x")', 'none'),
      phoneFile('DCIM/صورة.jpg', 'x', { hash: undefined, unread: 'original-unavailable' }),
    ]);
    await service.addFolder(disk.root);
    await compareAll();
  });

  it('writes a file the phone can read', async () => {
    const path = data.path('out.gz');
    await service.exportResults('phone', path, 'en-US');
    const records: ResultRecord[] = [];
    const reader = new ResultReader((record) => records.push(record));
    reader.push(gunzipSync(readFileSync(path)).toString('utf8'));
    expect(reader.finish()).toMatchObject({
      phone: { deviceName: 'Test phone' },
      searched: [{ path: disk.root, complete: true }],
    });
    expect(records.map((record) => record.result)).toEqual([
      'identical',
      'not-found',
      'not-checked',
    ]);
    expect(records[0]?.copies).toMatchObject([{ path: disk.path('a.jpg') }]);
  });

  it('writes a table that a spreadsheet cannot run', async () => {
    const path = data.path('out.csv');
    await service.exportResults('csv', path, 'en-US');
    const lines = readFileSync(path, 'utf8').split('\r\n');
    expect(lines[0]).toBe('\uFEFFPhone file,Size in bytes,Modified,Result,Reason,Copies');
    expect(lines[1]).toBe(
      `"DCIM/1, ""one"".jpg",5,2026-05-02T10:11:12Z,Identical,,${disk.path('a.jpg')}`,
    );
    expect(lines[2]).toMatch(/^"'=HYPERLINK\(""http:\/\/x""\)",4,/);
    expect(lines[3]).toMatch(/^DCIM\/صورة\.jpg,1,.*Not checked/);
  });
});

it('BR-SAFE-01: changes nothing in the folders it scans', async () => {
  const path = disk.write('a.jpg', 'beach');
  const before = statSync(path);
  await importReport([phoneFile('DCIM/1.jpg', 'beach')]);
  await service.addFolder(disk.root);
  await compareAll(true);
  const after = statSync(path);
  expect([after.mtimeMs, after.ctimeMs, after.size]).toEqual([
    before.mtimeMs,
    before.ctimeMs,
    before.size,
  ]);
  expect(sha256(readFileSync(path))).toBe(sha256('beach'));
  expect(existsSync(disk.path('filetwin.db'))).toBe(false);
});

function gz(text: string) {
  return gzipSync(text);
}

describe('BR-MATCH-08: probable matches', () => {
  /** A phone photo, and a smaller copy on the computer: other content, the same capture time. */
  async function setUp() {
    const original = jpeg(tiff('2026:05:02 10:11:12', '345'), 4000, 3000);
    disk.write(
      'Shared/IMG-20260502-WA0001.jpg',
      jpeg(tiff('2026:05:02 10:11:12', '345'), 1600, 1200),
    );
    disk.write('Shared/burst.jpg', jpeg(tiff('2026:05:02 10:11:12', '999'), 1600, 1200));
    await importReport([
      phoneFile('DCIM/Camera/20260502_101112.jpg', original.toString('latin1'), {
        size: original.length,
        capturedAt: '2026-05-02T10:11:12.345',
        width: 4000,
        height: 3000,
      }),
    ]);
    await service.addFolder(disk.root);
    return compareAll();
  }
  const details = async () => {
    const index = (await rows('probable')).rows[0]?.index ?? -1;
    return { index, details: (await service.handle({ type: 'getDetails', index })) as Details };
  };

  it('suggests a smaller copy that kept its capture time, with the reasons', async () => {
    const state = await setUp();
    expect(state.summary?.totals.probable.files).toBe(1);
    const { details: shown } = await details();
    expect(shown.files).toEqual([
      expect.objectContaining({
        path: disk.path('Shared\\IMG-20260502-WA0001.jpg'),
        probable: {
          clues: ['capture-time', 'proportions'],
          decision: null,
          facts: {
            size: expect.any(Number),
            capturedAt: '2026-05-02T10:11:12.345',
            width: 1600,
            height: 1200,
          },
        },
      }),
    ]);
  });

  it('BR-MATCH-10: remembers answers, and never turns them into identical', async () => {
    await setUp();
    let { index } = await details();
    await service.handle({ type: 'decide', index, suggestion: 0, decision: 'same' });
    await service.close();
    service = newService();
    await service.open();
    ({ index } = await details());
    expect((await rows('probable')).rows[0]?.note).toMatch(/^You said it is the same/);
    expect((await service.getState()).summary?.totals.identical.files).toBe(0);

    await service.handle({ type: 'decide', index, suggestion: 0, decision: 'different' });
    expect(await paths('not-found')).toEqual(['DCIM/Camera/20260502_101112.jpg']);
    await service.handle({ type: 'decide', index, suggestion: 0, decision: null }).catch(() => {});
  });

  it('forgets an answer when the computer file changes', async () => {
    await setUp();
    const { index } = await details();
    await service.handle({ type: 'decide', index, suggestion: 0, decision: 'different' });
    expect(await paths('probable')).toEqual([]);
    disk.write(
      'Shared/IMG-20260502-WA0001.jpg',
      jpeg(tiff('2026:05:02 10:11:12', '345'), 800, 600),
    );
    await compareAll();
    expect(await paths('probable')).toEqual(['DCIM/Camera/20260502_101112.jpg']);
  });

  it('exports the suggestions for the phone and in the table', async () => {
    await setUp();
    const gz = data.path('out.gz');
    await service.exportResults('phone', gz, 'en-US');
    const records: ResultRecord[] = [];
    const reader = new ResultReader((record) => records.push(record));
    reader.push(gunzipSync(readFileSync(gz)).toString('utf8'));
    reader.finish();
    expect(records[0]).toMatchObject({
      result: 'probable',
      suggestions: [{ clues: ['capture-time', 'proportions'] }],
    });
    const csv = data.path('out.csv');
    await service.exportResults('csv', csv, 'en-US');
    expect(readFileSync(csv, 'utf8')).toMatch(
      /Probably the same,"Same capture time, Same proportions",/,
    );
  });

  it('reads no details when every phone file has an identical copy', async () => {
    disk.write('a.jpg', 'beach');
    disk.write('photo.jpg', jpeg(tiff(), 10, 10));
    await importReport([phoneFile('DCIM/1.jpg', 'beach', { capturedAt: '2026-05-02T10:11:12' })]);
    await service.addFolder(disk.root);
    await compareAll();
    // Both files named .jpg are still waiting for their details: they were never read.
    const { database } = service as unknown as { database: Database };
    expect(database.needingDetails(database.folders()[0] as Folder)).toHaveLength(2);

    // With a phone file to look for, they are read once.
    await importReport([phoneFile('DCIM/2.jpg', 'other', { capturedAt: '2026-05-02T10:11:12' })]);
    await compareAll();
    expect(database.needingDetails(database.folders()[0] as Folder)).toHaveLength(0);
  });
});
