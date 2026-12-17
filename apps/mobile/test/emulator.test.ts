// Uses the installed app on an emulator and checks its reports. Run with "pnpm test:emulator".
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { APP, adb, adbBytes, requireEmulator, scrollToTop, shell, tap, waitFor } from './device';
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
  // Not real videos, but Android lists them as videos. The huge one takes no space, and takes long
  // enough to read that the scan can be interrupted.
  shell(`dd if=/dev/urandom of=${FOLDER}/large.mp4 bs=1048576 count=300 2>/dev/null`);
  shell(`truncate -s 900G ${FOLDER}/huge.mp4`);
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

it('BR-SCAN-01: a stopped scan gives an incomplete report', async () => {
  await tap('Start scan');
  // Android asks about notifications only the first time.
  await tap('Allow');
  await sleep(3000);
  // adb can't read the screen while the progress changes, so this goes by keyboard: past the photo
  // and video totals, to Stop.
  shell(
    'input keyevent KEYCODE_TAB KEYCODE_TAB KEYCODE_TAB; sleep 1; input keyevent KEYCODE_ENTER',
  );
  await waitFor("The last scan didn't finish.");
  const { header, files } = await exportReport();
  expect(header.complete).toBe(false);
  expect(files).toHaveLength(9);
  expect(files.filter((file) => file.hash).length).toBeGreaterThan(0);
  expect(files.find((file) => file.path.endsWith('huge.mp4'))).toMatchObject({
    size: 900 * 1024 ** 3,
    unread: 'not-reached',
  });
});

it('BR-SCAN-01: continues after the app is killed', async () => {
  scrollToTop();
  await tap('Continue scan');
  await sleep(3000);
  shell(`am force-stop ${APP}; rm ${FOLDER}/huge.mp4`);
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
  shell(`truncate -s 40G ${FOLDER}/a-slow.mp4`);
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
  refreshMediaStore();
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
  async function startAndLeave(size = '40G') {
    shell(`rm -f ${slow}; truncate -s ${size} ${slow}`);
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
    shell(`rm -f ${slow}`);
    refreshMediaStore();
  });

  it('finishes with the screen off, and says so', async () => {
    await startAndLeave();
    shell('input keyevent KEYCODE_SLEEP');
    await until(() => notifications().includes('Scan finished'));
    expect(notifications()).toMatch(/Ready to compare: \d+/);
    expect(isScanning()).toBe(false);
    shell('input keyevent KEYCODE_WAKEUP; wm dismiss-keyguard');
    open();
    await exportReport().then(({ header }) => expect(header.complete).toBe(true));
  });

  it('BR-PRIV-04: shows no file names in the notification', async () => {
    await startAndLeave('900G');
    expect(notifications()).not.toMatch(/a-slow|\.jpg|\.mp4/);
  });

  it('continues when the app is swiped away, and stops from the notification', async () => {
    const task = shell('am stack list').match(/taskId=(\d+): com\.filetwin\.app/)?.[1];
    shell(`am stack remove ${task}`);
    await sleep(3000);
    expect(isScanning()).toBe(true);
    shell('cmd statusbar expand-notifications');
    await sleep(1500);
    await tap('Stop');
    await until(() => !isScanning(), 20);
    shell('cmd statusbar collapse');
    expect(notifications()).not.toContain('Scan finished');
    open();
    await waitFor("The last scan didn't finish.");
  });

  it('pauses when the battery is low', async () => {
    await startAndLeave('900G');
    shell('dumpsys battery unplug; dumpsys battery set level 10');
    await until(() => notifications().includes('Scan paused'), 30);
    shell('dumpsys battery reset');
    open();
    await waitFor(/because the battery was low/);
  });

  it('waits while the phone is too hot', async () => {
    await startAndLeave('900G');
    shell('cmd thermalservice override-status 3');
    await until(() => notifications().includes('Waiting for the phone to cool down'), 20);
    shell('cmd thermalservice reset');
    await until(() => /Read \d+ of \d+, \d+%/.test(notifications()), 20);
  });

  it("pauses cleanly at Android's time limit", async () => {
    shell('device_config put activity_manager data_sync_fgs_timeout_duration 15000');
    // The limit is read when a scan starts, so this one is stopped first.
    shell(`am force-stop ${APP}`);
    await startAndLeave('900G');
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
  await waitFor('This scan covers only the photos and videos you selected for FileTwin.');
  const { header } = await exportReport();
  expect(header.partialAccess).toBe(true);
});
