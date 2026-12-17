// Compares the hashes an app gets with the hashes of the files on the phone.
//   node run.mjs samples           emulator only: create test files in DCIM/FileTwinProbe
//   node run.mjs test [list.txt]   test those files, or the phone paths in list.txt
// Media files are only read, except that "samples" adds its own to an emulator.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { jpeg, mp4WithLocation } from './samples.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const APP = 'com.filetwin.hashprobe';
const FOLDER = '/storage/emulated/0/DCIM/FileTwinProbe';
const sdkAdb = join(process.env.LOCALAPPDATA ?? '', 'Android/Sdk/platform-tools/adb.exe');
const ADB = existsSync(sdkAdb) ? sdkAdb : 'adb';

function adb(args, { input, allowFailure = false } = {}) {
  const result = spawnSync(ADB, args, { input, encoding: 'utf8', maxBuffer: 1 << 28 });
  if (result.error) throw result.error;
  if (result.status !== 0 && !allowFailure) {
    throw new Error(`adb ${args.join(' ')}\n${result.stderr || result.stdout}`);
  }
  return result.stdout;
}
const shell = (command, options) => adb(['shell', command], options);

function makeSamples() {
  if (shell('getprop ro.kernel.qemu').trim() !== '1' && !shell('getprop ro.hardware').includes('ranchu')) {
    throw new Error('Samples are only created on an emulator, not on a real phone.');
  }
  const local = join(here, 'samples');
  rmSync(local, { recursive: true, force: true });
  mkdirSync(local);
  shell(`rm -rf ${FOLDER}; mkdir -p ${FOLDER}`);

  shell('screenrecord --time-limit 3 --size 720x1280 /data/local/tmp/probe.mp4');
  adb(['pull', '/data/local/tmp/probe.mp4', join(local, 'video-no-location.mp4')]);
  shell('rm /data/local/tmp/probe.mp4');
  const video = readFileSync(join(local, 'video-no-location.mp4'));

  writeFileSync(join(local, 'photo-no-location.jpg'), jpeg('plain', false));
  writeFileSync(join(local, 'photo-location.jpg'), jpeg('located', true));
  writeFileSync(join(local, 'photo-location été صورة 😀.jpg'), jpeg('unicode', true));
  writeFileSync(join(local, 'video-location.mp4'), mp4WithLocation(video));
  adb(['push', `${local}/.`, FOLDER]);
  shell('content call --uri content://media --method scan_volume --arg external_primary');
  console.log(shell(`ls -l ${FOLDER}`));
}

async function probe(label) {
  shell(`run-as ${APP} rm -f files/${label}.jsonl files/${label}.partial`);
  shell(`am start -W -n ${APP}/.MainActivity --es label ${label}`);
  for (let waited = 0; waited < 3600; waited++) {
    const output = shell(`run-as ${APP} cat files/${label}.jsonl 2>/dev/null`, { allowFailure: true });
    if (output) return output.trim().split('\n').map((line) => JSON.parse(line));
    if (!shell(`pidof ${APP}`, { allowFailure: true }).trim()) {
      throw new Error(`The app stopped. See: adb logcat -d -s AndroidRuntime (${label})`);
    }
    await sleep(1000);
  }
  throw new Error(`No result after an hour (${label})`);
}

async function test(list) {
  const paths = list
    ? readFileSync(list, 'utf8').split(/\r?\n/).filter(Boolean)
    : shell(`ls -1 ${FOLDER}`).trim().split(/\r?\n/).map((name) => `${FOLDER}/${name}`);

  // The reference: hashes made on the phone, outside any app.
  const reference = new Map();
  const lines = shell('while IFS= read -r file; do sha256sum "$file" 2>/dev/null </dev/null; done', {
    input: paths.map((path) => `${path}\n`).join(''),
    allowFailure: true,
  });
  for (const line of lines.trim().split(/\r?\n/)) reference.set(line.slice(66), line.slice(0, 64));

  adb(['install', '-r', join(here, 'app/build/outputs/apk/debug/app-debug.apk')]);
  shell(`run-as ${APP} mkdir -p files`);
  shell(`run-as ${APP} sh -c 'cat > files/paths.txt'`, { input: paths.join('\n') });
  for (const name of ['READ_MEDIA_IMAGES', 'READ_MEDIA_VIDEO', 'READ_MEDIA_VISUAL_USER_SELECTED']) {
    shell(`pm grant ${APP} android.permission.${name}`);
  }

  const report = [];
  for (const [label, action] of [['granted', 'grant'], ['denied', 'revoke']]) {
    shell(`am force-stop ${APP}`);
    shell(`pm ${action} ${APP} android.permission.ACCESS_MEDIA_LOCATION`);
    const results = await probe(label);
    console.log(`\nLocation permission ${label}`);
    for (const path of paths) {
      const file = results.find((result) => result.path === path);
      const expected = reference.get(path);
      const row = { permission: label, file: path.split('/').pop() };
      if (!file || !expected) row.problem = file ? 'no reference hash' : 'not listed by MediaStore';
      for (const [way, read] of Object.entries(file?.reads ?? {})) {
        row[way] = read.error ? `refused: ${read.error.split(':')[0]}`
          : read.sha256 === expected ? 'same'
          : `DIFFERENT (${read.bytes === file.size ? 'same size' : `${read.bytes} bytes`})`;
      }
      report.push({ ...row, details: file });
      console.log(row);
    }
  }
  mkdirSync(join(here, 'results'), { recursive: true });
  const device = shell('getprop ro.product.model; getprop ro.build.version.release').trim().split(/\r?\n/);
  writeFileSync(join(here, 'results/latest.json'), JSON.stringify({ device, report }, null, 2));
}

const [command, argument] = process.argv.slice(2);
if (command === 'samples') makeSamples();
else if (command === 'test') await test(argument);
else {
  console.error('Usage: node run.mjs samples | test [list.txt]');
  process.exitCode = 1;
}
