// Uses the installed app on an emulator and checks its reports. Run with "pnpm test:emulator".
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { gzipSync } from 'node:zlib';
import {
  type Comparison,
  compare,
  type LocatedFile,
  type PhoneScan,
  type ReportHeader,
  writeResult,
} from '@filetwin/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  APP,
  adb,
  adbBytes,
  longPress,
  pixel,
  requireEmulator,
  screen,
  scrollToTop,
  shell,
  tap,
  waitFor,
  waitForAnywhere,
} from './device';
import { photo } from './photo';
import { readReport } from './report';

const DCIM = '/storage/emulated/0/DCIM';
const FOLDER = `${DCIM}/FileTwinTest`;
const REPORTS = '/storage/emulated/0/Download/FileTwin';
const permission = (action: 'grant' | 'revoke', names: string[]) => {
  for (const name of names) shell(`pm ${action} ${APP} android.permission.${name}`);
};
const local = mkdtempSync(join(tmpdir(), 'filetwin-'));

function put(name: string, content: Buffer) {
  writeFileSync(join(local, 'file'), content);
  adb(['push', join(local, 'file'), `${FOLDER}/${name}`]);
}
const refreshMediaStore = () =>
  shell('content call --uri content://media --method scan_volume --arg external_primary');
const open = () => shell(`am start -W -n ${APP}/.MainActivity`);

/** Real data, because the emulator reads an empty file faster than Android can free memory. */
const realFile = (path: string, megabytes: number) =>
  shell(`dd if=/dev/urandom of=${path} bs=1048576 count=${megabytes} 2>/dev/null`);

/**
 * Makes scans read at most this many MB per second, or as fast as normal. See Scanner.kt. The app
 * can only read the file if others may.
 */
function readSpeed(megabytes: number | null) {
  const file = `/storage/emulated/0/Android/data/${APP}/files/test-read-speed`;
  shell(
    megabytes === null
      ? `rm -f ${file}`
      : `mkdir -p ${file.replace(/\/[^/]+$/, '')} && echo ${megabytes * 1_000_000} > ${file} && chmod 664 ${file}`,
  );
}

/** SHA-256 of every test file, calculated on the phone outside the app. */
function realHashes() {
  const lines = shell(`find ${FOLDER} -type f -print0 | xargs -0 sha256sum`).trim().split(/\r?\n/);
  return Object.fromEntries(
    lines.map((line) => [line.slice(66).replace('/storage/emulated/0/', ''), line.slice(0, 64)]),
  );
}

async function scan(button: string | RegExp = /^(Start scan|Scan again|Continue scan)$/) {
  scrollToTop();
  await tap(button);
  await sleep(500);
  await waitFor(/^(Scan again|Continue scan)$/, 180);
}

async function exportReport() {
  shell(`rm -rf ${REPORTS}`);
  await tap('Save to Downloads');
  await waitFor(/^Saved as Download\/FileTwin\//);
  const [name, ...others] = shell(`ls ${REPORTS}`).trim().split(/\r?\n/);
  expect(others).toEqual([]);
  expect(name).toMatch(/^FileTwin-[\w-]+-\d{4}-\d\d-\d\d-\d{4}\.filetwin\.gz$/);
  const report = readReport(adbBytes(['exec-out', `cat '${REPORTS}/${name}'`]));
  const files = report.files.filter((file) => file.path.startsWith('DCIM/FileTwinTest/'));
  return {
    ...report,
    files,
    hashes: Object.fromEntries(files.map((file) => [file.path, file.hash])),
    find: (end: string) => files.find((file) => file.path.endsWith(end)),
  };
}

beforeAll(() => {
  requireEmulator();
  shell(`pm clear ${APP}`);
  shell(`rm -rf ${DCIM}/FileTwinTest ${DCIM}/FileTwinProbe; mkdir -p ${FOLDER}/album`);
  put('located.jpg', photo('located'));
  put('plain.jpg', photo('plain', false));
  put("album/été صورة 😀 it's.jpg", photo('unusual name'));
  put('same-time.jpg', photo('version one'));
  put('edited.jpg', photo('before'));
  put('deleted.jpg', photo('deleted'));
  put('empty.jpg', Buffer.alloc(0));
  // Not real videos, but Android lists them as videos. Reading the large one at 10 MB/s takes long
  // enough to interrupt the scan.
  realFile(`${FOLDER}/large.mp4`, 300);
  realFile(`${FOLDER}/huge.mp4`, 1000);
  refreshMediaStore();
});

afterAll(() => {
  shell(`rm -rf ${FOLDER} ${REPORTS}`);
  refreshMediaStore();
  rmSync(local, { recursive: true, force: true });
});

it('explains itself when access is refused, and points to the settings', async () => {
  open();
  for (let i = 0; i < 2; i++) {
    await tap('Choose access');
    await tap(/^Don.t allow$/);
  }
  // Android doesn't show its question a third time.
  await tap('Choose access');
  await waitFor('Open settings');
  shell(`pm clear ${APP}`);
  open();
  await waitFor('Choose access');
});

it('asks once for photos, videos and locations', async () => {
  await tap('Choose access');
  await tap('Allow all');
  await waitFor('Start scan');
  const access = shell(`dumpsys package ${APP}`);
  expect(access).toMatch(/ACCESS_MEDIA_LOCATION: granted=true/);
});

it('shows what takes space before any scan', async () => {
  await tap('Space');
  await waitFor('Photos, 7 files');
  await waitFor('Videos, 2 files');
  // Largest first: the 1000 MB video, then the 300 MB one.
  const names = screen().map((node) => node.text);
  expect(names.indexOf('huge.mp4')).toBeLessThan(names.indexOf('large.mp4'));
  await tap('Folders');
  await waitFor(/^DCIM\/FileTwinTest: 8 files, 1\.\d\d GB$/);
  await waitFor(/^DCIM\/FileTwinTest\/album: 1 file, /);
  await tap('Years');
  // The photos were taken in 2026, and the videos have no date but were made today.
  await waitFor(/^2026: 9 files, 1\.\d\d GB$/);
  await tap('Home');
  await waitFor('Start scan');
});

it('BR-SCAN-01: a stopped scan gives an incomplete report', async () => {
  readSpeed(10);
  await tap('Start scan');
  // Android asks about notifications only the first time.
  await tap('Allow');
  await sleep(3000);
  await tap('Stop');
  await waitFor("The last scan didn't finish.");
  const { header, files } = await exportReport();
  expect(header.complete).toBe(false);
  expect(files).toHaveLength(9);
  expect(files.filter((file) => file.hash).length).toBeGreaterThan(0);
  expect(files.find((file) => file.path.endsWith('huge.mp4'))).toMatchObject({
    size: 1000 * 1048576,
    unread: 'not-reached',
  });
});

it('BR-SCAN-01: continues after the app is killed', async () => {
  scrollToTop();
  await tap('Continue scan');
  await sleep(3000);
  shell(`am force-stop ${APP}; rm ${FOLDER}/huge.mp4`);
  readSpeed(null);
  refreshMediaStore();
  open();
  await waitFor('Continue scan');
  await scan('Continue scan');
});

it('BR-SCAN-02: every hash is the hash of the original file', async () => {
  const { header, files, hashes, find, text } = await exportReport();
  const { 'DCIM/FileTwinTest/empty.jpg': _, ...expected } = realHashes();
  expect(header).toMatchObject({ complete: true, partialAccess: false });
  expect(Object.keys(expected)).toHaveLength(7);
  expect(hashes).toEqual({ ...expected, 'DCIM/FileTwinTest/empty.jpg': undefined });
  expect(find('empty.jpg')).toMatchObject({ size: 0, unread: 'empty' });
  expect(find('large.mp4')?.size).toBe(300 * 1048576);
  expect(find('located.jpg')).toMatchObject({ capturedAt: '2026-05-02T10:11:12', width: 64 });
  expect(files).toHaveLength(8);
  // BR-PRIV-02
  expect(text).not.toMatch(/latitude|longitude|gps|"location"/i);
});

it('offers the report to other apps', async () => {
  await tap('Share');
  await waitFor(/FileTwin-.*\.filetwin\.gz/);
  shell('input keyevent KEYCODE_BACK');
  await waitFor('Save to Downloads');
});

it('BR-SCAN-04: reads only what changed, unless asked to read everything', async () => {
  const before = realHashes();
  // Same size and same time: a normal scan can't notice this, which proves that it didn't read it.
  const same = `${FOLDER}/same-time.jpg`;
  const time = shell(`stat -c %Y ${same}`).trim();
  put('same-time.jpg', photo('version two'));
  shell(`touch -d @${time} ${same}`);
  put('edited.jpg', photo('after, and longer'));
  shell(`rm ${FOLDER}/deleted.jpg`);
  put('new.jpg', photo('new'));
  refreshMediaStore();

  await scan();
  const quick = await exportReport();
  const now = realHashes();
  expect(quick.find('same-time.jpg')?.hash).toBe(before['DCIM/FileTwinTest/same-time.jpg']);
  expect(quick.find('edited.jpg')?.hash).toBe(now['DCIM/FileTwinTest/edited.jpg']);
  expect(quick.find('new.jpg')?.hash).toBe(now['DCIM/FileTwinTest/new.jpg']);
  expect(quick.find('deleted.jpg')).toBeUndefined();

  await scan('Read every file again');
  const full = await exportReport();
  expect(full.find('same-time.jpg')?.hash).toBe(now['DCIM/FileTwinTest/same-time.jpg']);
});

it('survives a photo that is deleted during the scan', async () => {
  // Read first, and slow enough to delete another file meanwhile.
  realFile(`${FOLDER}/a-slow.mp4`, 400);
  readSpeed(20);
  put('vanishing.jpg', photo('vanishing'));
  refreshMediaStore();
  scrollToTop();
  await tap('Scan again');
  await sleep(2000);
  shell(`rm ${FOLDER}/vanishing.jpg`);
  await waitFor('Scan again', 180);
  const { header, find } = await exportReport();
  expect(header.complete).toBe(true);
  expect(find('a-slow.mp4')?.hash).toBeDefined();
  expect(find('vanishing.jpg')).toMatchObject({ unread: 'read-error' });
  shell(`rm ${FOLDER}/a-slow.mp4`);
  readSpeed(null);
  refreshMediaStore();
});

describe('results from the computer', () => {
  const DOWNLOADS = '/storage/emulated/0/Download';
  const header = { app: 'desktop/test', comparedAt: '2026-12-17T21:00:00Z', searched: [] };

  /** What the desktop app would write if these files were also on the computer. */
  function resultsFor(
    phone: PhoneScan & { header: ReportHeader },
    copied: (path: string) => boolean,
    change: (comparison: Comparison<LocatedFile>) => void = () => {},
  ) {
    const files = phone.files
      .filter((file) => file.hash && copied(file.path))
      .map(({ path, size, hash = '' }) => ({
        ...{ volume: 'disk', path: `D:\\Copies\\${path.split('/').pop()}`, size, hash },
        ...{ drive: 'Backup (D:)', seenAt: '2026-12-17T20:00:00Z' },
      }));
    const scan = { hashAlgorithm: 'sha256', complete: true, scope: [], files };
    const comparison = compare(phone, scan);
    change(comparison);
    const lines = writeResult({ ...header, phone: phone.header }, comparison);
    return gzipSync([...lines].join(''));
  }
  function download(name: string, content: Buffer) {
    writeFileSync(join(local, 'file'), content);
    adb(['push', join(local, 'file'), `${DOWNLOADS}/${name}`]);
    refreshMediaStore();
  }
  async function choose(name: string) {
    await tap(/^Open (newer )?results$/);
    await waitFor(name);
    // A single tap chooses the file in Android's own file list.
    await tap(name);
  }
  afterAll(() => {
    shell(`rm -f ${DOWNLOADS}/results-*`);
    refreshMediaStore();
  });

  it('shows the same totals as the computer, and where each copy is', async () => {
    const report = await exportReport();
    const identical = report.files.filter(
      (file) => file.hash && /located|plain|large/.test(file.path),
    );
    expect(identical).toHaveLength(3);
    const isCopied = (path: string) => identical.some((file) => file.path === path);
    download('results-1.filetwin.gz', resultsFor(report, isCopied));
    await choose('results-1.filetwin.gz');

    await waitFor('Identical: 3 files');
    await waitFor('Not checked: 1 file');
    // Two files of earlier tests were removed after the scan, and are left out.
    await waitFor(`Not found: ${report.files.length - 6} files`);
    await waitFor(/^2 files from the results are no longer on this phone/);
    // A grid at first, as in a gallery: each square says its name, size and date.
    await tap(/^large\.mp4, 3\d\d\.\d\d MB, /);
    await waitFor('D:\\Copies\\large.mp4');
    await tap('Close');
    await tap(/located\.jpg/);
    await tap('Open in gallery');
    await sleep(4000);
    expect(shell('dumpsys activity activities | grep topResumedActivity')).not.toContain(APP);
    open();
    await tap('Close');
  });

  it('sorts by date in months, and filters by kind and year', async () => {
    await tap(/^Sort by /);
    await tap('Date');
    await tap('Close');
    // Android dates these test files when they were copied to the phone.
    const month = /^\w+ 2026$/;
    await waitFor(month);
    await tap('Filters');
    await tap('Videos');
    await tap('Close');
    await waitFor(/^1 file, 3\d\d\.\d\d MB$/);
    await tap('Filters · 1');
    await tap('Photos');
    await tap('2026');
    await tap('Close');
    await waitFor(/^2 files, /);
    await waitFor(month);
    await tap('Filters · 2');
    await tap('Clear filters');
    await tap('Close');
    const shots = process.env.SCREENSHOTS ?? local;
    writeFileSync(join(shots, 'grid.png'), adbBytes(['exec-out', 'screencap', '-p']));
    await tap(/^Sort by /);
    await tap('Size');
    await tap('Close');
  });

  it('shows details in compact rows', async () => {
    await tap('Details');
    await waitFor('large.mp4');
    await waitFor(/^\d+ \w+ 20\d\d, DCIM\/FileTwinTest$/);
  });

  it('BR-UI-08: shows the results by folder', async () => {
    await tap('Folders');
    const folder = await waitFor(/^DCIM\/FileTwinTest: \d+ files?, /);
    shell(`input tap ${Math.round(folder.x)} ${Math.round(folder.y)}`);
    await waitFor(/located\.jpg/);
    await tap(/All folders$/);
    await waitFor(/^DCIM\/FileTwinTest: /);
    await tap('List');
    await waitFor('large.mp4');
  });

  it('closes the details when dragged down, and not after a short drag', async () => {
    await tap(/large\.mp4/);
    await waitFor('D:\\Copies\\large.mp4');
    const handle = await waitFor('Drag down to close');
    const at = `${Math.round(handle.x)} ${Math.round(handle.y)}`;
    shell(`input swipe ${at} ${Math.round(handle.x)} ${Math.round(handle.y + 80)} 400`);
    await sleep(1000);
    await waitFor('D:\\Copies\\large.mp4', 2);
    shell(`input swipe ${at} ${Math.round(handle.x)} ${Math.round(handle.y + 900)} 300`);
    await sleep(1000);
    expect(screen().some((node) => node.text === 'D:\\Copies\\large.mp4')).toBe(false);
  });

  it('shows a probable version, with its reasons', async () => {
    await sleep(1000);
    await tap('Home');
    const report = await exportReport();
    const isCopied = (path: string) => /located|plain|large/.test(path);
    const probable = (comparison: Comparison<LocatedFile>) => {
      const index = comparison.matches.findIndex(({ file }) => file.path.includes('album/'));
      const match = comparison.matches[index];
      if (!match) throw new Error('No album photo');
      comparison.matches[index] = {
        result: 'probable',
        file: match.file,
        suggestions: [
          {
            file: {
              ...{
                volume: 'disk',
                path: 'D:\\Shared\\IMG-WA0001.jpg',
                size: 400,
                hash: 'f'.repeat(64),
              },
              ...{ drive: 'Backup (D:)', seenAt: '2026-12-17T20:00:00Z' },
            },
            clues: ['capture-time', 'proportions'],
          },
        ],
      };
    };
    download('results-5.filetwin.gz', resultsFor(report, isCopied, probable));
    await choose('results-5.filetwin.gz');
    await waitFor('Identical: 3 files');
    await tap('Probably: 1 file');
    await tap(/été/);
    await waitFor('D:\\Shared\\IMG-WA0001.jpg');
    await waitFor(/^Same capture time, Same proportions\. 400 B on the computer/);
    await waitFor(/^Not identical, but probably another version/);
    await tap('Close');
  });

  it('says which of the largest files have a copy', async () => {
    // The details window of the previous test fades out first.
    await sleep(1000);
    await tap('Space');
    await waitFor('Identical copy on the computer');
    await waitFor('Not found on the computer');
    await tap('Results');
  });

  it('BR-UI-09: says how much of the phone is on the computer, counting identical copies only', async () => {
    await tap('Home');
    const share = await waitFor(/% of your photos and videos are already on your computer$/);
    // 3 identical of the files in the results, and the probable one apart.
    expect(share.text).toMatch(/^\d+(\.\d)?%/);
    await waitFor(/^3 of \d+ files · /);
    await waitFor(/^Not counted: 1 file with a probable other version/);
    await tap('Results');
  });

  it('BR-SAFE-06: moves a photo to the trash after asking twice, and restores it', async () => {
    await tap(/^plain\.jpg$/);
    await tap('Move to trash');
    // FileTwin asks first, and says where the copy was seen.
    await waitFor(/An identical copy was on Backup \(D:\)/);
    await tap(/^cancel$/i);
    // Cancelling changes nothing: the file's details are still open.
    await waitFor('D:\\Copies\\plain.jpg');
    await tap('Move to trash');
    await tap(/^move$/i);
    // Then Android asks.
    await tap(/^allow$/i);
    await waitFor('Moved to the trash.');
    await waitFor('Identical: 2 files');
    expect(shell(`ls ${FOLDER}`)).not.toMatch(/^plain\.jpg$/m);

    await tap('Trash');
    await waitFor('plain.jpg');
    await waitFor(/^(29|30) days left$/);
    const shots = process.env.SCREENSHOTS ?? local;
    writeFileSync(join(shots, 'trash.png'), adbBytes(['exec-out', 'screencap', '-p']));
    await tap('plain.jpg');
    await waitFor(/^1 selected, /);
    await tap('Restore');
    // FileTwin's question, in capitals on Android's dialog.
    await tap(/^restore$/i);
    await tap(/^allow$/i);
    await waitFor('Restored.');
    expect(shell(`ls ${FOLDER}`)).toMatch(/^plain\.jpg$/m);
    await tap('Back');
    await waitFor('Identical: 3 files');
  });

  it('BR-SAFE-04: chooses several identical photos, and deletes one for ever after asking twice', async () => {
    await longPress(/^plain\.jpg$/);
    await waitFor(/^1 selected, /);
    await tap(/^located\.jpg$/);
    await waitFor(/^2 selected, /);
    // Other groups can't be chosen.
    await tap(/^Not found: /);
    await longPress(/^same-time\.jpg$/);
    await sleep(500);
    expect(screen().some((node) => /selected, /.test(node.text))).toBe(false);
    if (screen().some((node) => node.text === 'Drag down to close')) await tap('Close');

    await tap(/^Identical: /);
    await longPress(/^plain\.jpg$/);
    await tap(/^located\.jpg$/);
    await tap('Move to trash');
    await waitFor(/^2 files \(\d[\d.,]* (B|KB)\) go to Android's trash/);
    await tap(/^move$/i);
    await tap(/^allow$/i);
    await waitFor('2 files moved to the trash.');
    await waitFor('Identical: 1 file');

    await tap('Trash');
    await tap('located.jpg');
    await tap('Restore');
    await tap(/^restore$/i);
    await tap(/^allow$/i);
    await waitFor('Restored.');
    await tap('plain.jpg');
    await tap('Delete for ever');
    await waitFor(/^1 file \(842 B\) will be deleted for ever\. This cannot be undone\.$/);
    await tap(/^cancel$/i);
    await waitFor('plain.jpg');
    await tap('Delete for ever');
    await tap(/^delete for ever$/i);
    // Then Android asks.
    await tap(/^allow$/i);
    await waitFor('1 file deleted for ever.');
    expect(screen().some((node) => node.text === 'plain.jpg')).toBe(false);
    expect(shell(`ls -a ${FOLDER}`)).not.toMatch(/plain\.jpg/);
    await tap('Back');
    await waitFor('Identical: 2 files');
  });

  it('leaves out a file that was removed, and marks one that was edited', async () => {
    // Deleted for ever by the test before.
    shell(`rm -f ${FOLDER}/plain.jpg`);
    put('located.jpg', photo('edited after the comparison'));
    refreshMediaStore();
    shell('input keyevent KEYCODE_HOME');
    await sleep(1000);
    open();
    await waitFor('Identical: 1 file');
    await waitFor('Changed: 1 file');
    await waitFor(/^3 files from the results are no longer on this phone/);
  });

  it('keeps the previous results when another file is wrong', async () => {
    shell('input keyevent KEYCODE_BACK');
    await waitFor('FileTwin');
    download('results-2.txt', Buffer.from('not results'));
    await choose('results-2.txt');
    await waitFor(/^This file is damaged, or is not from FileTwin/);
    shell(`am force-stop ${APP}`);
    open();
    await tap('Results');
    await waitFor('Identical: 1 file');
  });

  it('explains when it may not open a shared file', async () => {
    // adb can't give the app access to the file, so this only tests the refusal. Sharing from
    // another app has to be tried on a real phone.
    download('results-3.filetwin.gz', Buffer.from('x'));
    const id = shell(
      `content query --uri content://media/external/downloads --projection _id --where "_display_name='results-3.filetwin.gz'"`,
    ).match(/_id=(\d+)/)?.[1];
    shell(
      `am start -a android.intent.action.SEND -t application/gzip --eu android.intent.extra.STREAM content://media/external/downloads/${id} -n ${APP}/.MainActivity`,
    );
    await waitFor(/^FileTwin was not allowed to open this file/);
  });

  it('opens 50,000 results quickly enough', async () => {
    const { header: phone } = await exportReport();
    const files = Array.from({ length: 50_000 }, (_, i) => ({
      ...{ type: 'file' as const, volume: 'external_primary', path: `DCIM/other/${i} 😀.jpg` },
      ...{ size: i + 1, hash: i.toString(16).padStart(64, '0') },
    }));
    download(
      'results-4.filetwin.gz',
      resultsFor({ header: phone, files }, () => true),
    );
    await choose('results-4.filetwin.gz');
    const started = Date.now();
    await waitFor(/^None of these files are on this phone/, 60);
    console.log(`Opened 50,000 results in about ${Math.round((Date.now() - started) / 1000)} s`);
    await tap('Home');
  });
});

describe('in the background', () => {
  const slow = `${FOLDER}/a-slow.mp4`;
  const notifications = () =>
    [...shell('dumpsys notification --noredact').matchAll(/android\.(?:title|text)=\w+ \((.*)\)/g)]
      .map((match) => match[1])
      .join('\n');
  const isScanning = () => notifications().includes('Scanning photos and videos');
  async function until(check: () => boolean, seconds = 120) {
    for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(1000)) {
      if (check()) return;
    }
    throw new Error(`It did not happen. Notifications:\n${notifications()}`);
  }
  /** Starts a scan that takes a while, and leaves the app. */
  /** At the default speed, a scan lasts about 100 seconds. */
  async function startAndLeave(megabytesPerSecond = 10) {
    shell(`rm -f ${slow}`);
    realFile(slow, 1000);
    readSpeed(megabytesPerSecond);
    refreshMediaStore();
    open();
    scrollToTop();
    await tap(/^(Scan again|Continue scan)$/);
    await sleep(1500);
    shell('input keyevent KEYCODE_HOME');
    await until(isScanning, 15);
  }
  afterAll(() => {
    shell(
      'dumpsys battery reset; cmd thermalservice reset; input keyevent KEYCODE_WAKEUP; device_config delete activity_manager data_sync_fgs_timeout_duration',
    );
    readSpeed(null);
    shell(`rm -f ${slow}`);
    refreshMediaStore();
  });

  it('finishes with the screen off, and says so', async () => {
    await startAndLeave(100);
    shell('input keyevent KEYCODE_SLEEP');
    await until(() => notifications().includes('Scan finished'));
    expect(notifications()).toMatch(/Ready to compare: \d+/);
    expect(isScanning()).toBe(false);
    shell('input keyevent KEYCODE_WAKEUP; wm dismiss-keyguard');
    open();
    await exportReport().then(({ header }) => expect(header.complete).toBe(true));
  });

  it('BR-PRIV-04: shows no file names in the notification', async () => {
    await startAndLeave();
    expect(notifications()).not.toMatch(/a-slow|\.jpg|\.mp4/);
  });

  it('continues when the app is swiped away, and stops from the notification', async () => {
    const task = shell('am stack list').match(/taskId=(\d+): com\.filetwin\.app/)?.[1];
    shell(`am stack remove ${task}`);
    await sleep(3000);
    expect(isScanning()).toBe(true);
    shell('cmd statusbar expand-notifications');
    await sleep(1500);
    // Other notifications can leave this one collapsed, which hides its button. Its own
    // Expand is the one nearest its title. Scrolling would close the shade.
    if (!screen().some(({ text }) => text === 'Stop')) {
      const nodes = screen();
      const title = nodes.find(({ text }) => text === 'Scanning photos and videos');
      const expand = nodes
        .filter(({ text }) => text === 'Expand')
        .sort((a, b) => Math.abs(a.y - (title?.y ?? 0)) - Math.abs(b.y - (title?.y ?? 0)))[0];
      if (expand) shell(`input tap ${Math.round(expand.x)} ${Math.round(expand.y)}`);
    }
    const stop = await waitFor('Stop', 5);
    shell(`input tap ${Math.round(stop.x)} ${Math.round(stop.y)}`);
    await until(() => !isScanning(), 20);
    shell('cmd statusbar collapse');
    expect(notifications()).not.toContain('Scan finished');
    open();
    await waitFor("The last scan didn't finish.");
  });

  it('pauses when the battery is low', async () => {
    await startAndLeave();
    shell('dumpsys battery unplug; dumpsys battery set level 10');
    await until(() => notifications().includes('Scan paused'), 30);
    shell('dumpsys battery reset');
    open();
    await waitFor(/because the battery was low/);
  });

  it('waits while the phone is too hot', async () => {
    await startAndLeave();
    shell('cmd thermalservice override-status 3');
    await until(() => notifications().includes('Waiting for the phone to cool down'), 20);
    shell('cmd thermalservice reset');
    await until(() => /Read \d+ of \d+, \d+%/.test(notifications()), 20);
  });

  it("pauses cleanly at Android's time limit", async () => {
    shell('device_config put activity_manager data_sync_fgs_timeout_duration 15000');
    // The limit is read when a scan starts, so this one is stopped first.
    shell(`am force-stop ${APP}`);
    await startAndLeave();
    await until(() => notifications().includes('Scan paused'), 60);
    expect(shell(`pidof ${APP}`).trim()).not.toBe('');
    open();
    await waitFor(/Android limits work in the background/);
    shell('device_config delete activity_manager data_sync_fgs_timeout_duration');
  });
});

it('BR-SCAN-02: records no hash when Android hides locations', async () => {
  permission('revoke', ['ACCESS_MEDIA_LOCATION']);
  open();
  await waitFor('Photo locations are off');
  await scan('Read every file again');
  const { files } = await exportReport();
  expect(files.filter((file) => file.hash)).toEqual([]);
  expect(new Set(files.map((file) => file.unread))).toEqual(new Set(['original-unavailable']));
});

it('BR-SCAN-06: says so when only some photos are shared', async () => {
  permission('revoke', ['READ_MEDIA_IMAGES', 'READ_MEDIA_VIDEO']);
  permission('grant', ['READ_MEDIA_VISUAL_USER_SELECTED', 'ACCESS_MEDIA_LOCATION']);
  open();
  await scan();
  await waitForAnywhere('This scan covers only the photos and videos you selected for FileTwin.');
  const { header } = await exportReport();
  expect(header.partialAccess).toBe(true);
});

describe('settings', () => {
  it('BR-UI-03: clears temporary files after asking, and keeps reports in Downloads', async () => {
    shell(`am force-stop ${APP}`);
    open();
    await waitFor('FileTwin');
    shell(`rm -rf ${REPORTS}`);
    await tap('Save to Downloads');
    // The snackbar, which goes away by itself.
    await waitFor(/^Saved as Download\/FileTwin\//);
    await tap('Settings');
    await waitForAnywhere(/^Temporary files: (?!None)/);
    await tap('Clear temporary files');
    await tap(/^cancel$/i);
    await waitForAnywhere(/^Temporary files: (?!None)/);
    await tap('Clear temporary files');
    await tap(/^clear$/i);
    await waitForAnywhere('Temporary files: None');
    // BR-SAFE-03: the saved report is the user's.
    expect(shell(`ls ${REPORTS}`).trim()).toMatch(/\.filetwin\.gz$/);
    await tap('Home');
    await waitFor('FileTwin');
  });
});

describe('languages', () => {
  it('BR-UI-05, BR-UI-06: Arabic reads right to left, with paths left to right', async () => {
    shell(`am force-stop ${APP}`);
    open();
    await waitFor('FileTwin');
    await tap('Settings');
    await tap('العربية');
    // The question is asked in the language being left.
    await waitFor('Restart FileTwin?');
    await tap(/^restart$/i);

    // FileTwin starts again in Arabic. The tabs are mirrored: Settings is on the left.
    const gear = await waitFor('الإعدادات', 40);
    expect(gear.x).toBeLessThan(540);
    // A saved report's path stays left to right, isolated from the Arabic around it.
    shell(`rm -rf ${REPORTS}`);
    await tap('حفظ في التنزيلات');
    const saved = await waitFor(/^حُفظ باسم /);
    expect(saved.raw).toContain('\u2066Download/FileTwin/');
    const shots = process.env.SCREENSHOTS ?? local;
    writeFileSync(join(shots, 'arabic.png'), adbBytes(['exec-out', 'screencap', '-p']));

    // Back to the system's language.
    scrollToTop();
    await tap('الإعدادات');
    // Sizes as in Algeria: a decimal comma and two decimals (BR-UI-07).
    await waitForAnywhere(/^حجم ما قُرئ: \d+,\d\d (KB|MB)$/);
    scrollToTop();
    await tap('تلقائية');
    await waitFor('إعادة تشغيل FileTwin؟');
    await tap('إعادة التشغيل');
    const english = await waitFor('Settings', 40);
    expect(english.x).toBeGreaterThan(540);
  });
});

describe('appearance', () => {
  /** The page beside the cards, halfway down the screen. */
  const dark = () => pixel(8, 1200).reduce((sum, value) => sum + value, 0) < 150;
  async function until(wanted: boolean) {
    for (let i = 0; i < 20 && dark() !== wanted; i++) await sleep(250);
    expect(dark()).toBe(wanted);
  }
  const restart = async () => {
    shell(`am force-stop ${APP}`);
    open();
    await waitFor('FileTwin');
  };
  afterAll(() => shell('cmd uimode night no'));

  it('BR-UI-01: follows Android, or the mode chosen, after a restart too', async () => {
    shell('cmd uimode night no');
    await restart();
    await until(false);

    await tap('Settings');
    await tap('Dark');
    await until(true);
    await restart();
    await until(true);

    await tap('Settings');
    await tap('Auto');
    await until(false);
    // Android switches while the app is open.
    shell('cmd uimode night yes');
    await until(true);
    shell('cmd uimode night no');
    await until(false);
  });
});
