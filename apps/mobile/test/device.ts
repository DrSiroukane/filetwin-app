// Drives the app on an emulator through adb, as a user would.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const sdkAdb = join(process.env.LOCALAPPDATA ?? '', 'Android/Sdk/platform-tools/adb.exe');
const ADB = existsSync(sdkAdb) ? sdkAdb : 'adb';
export const APP = 'com.filetwin.app';

interface Options {
  input?: string;
  allowFailure?: boolean;
}

export function adbBytes(args: string[], { input, allowFailure = false }: Options = {}): Buffer {
  const result = spawnSync(ADB, args, { input, maxBuffer: 1 << 28 });
  if (result.error) throw result.error;
  if (result.status !== 0 && !allowFailure) {
    throw new Error(`adb ${args.join(' ')}\n${result.stderr}${result.stdout}`);
  }
  return result.stdout;
}
export const adb = (args: string[], options?: Options) => adbBytes(args, options).toString('utf8');
export const shell = (command: string, options?: Options) => adb(['shell', command], options);

/** These tests add files and reset the app, so they must never run on a real phone. */
export function requireEmulator() {
  if (!shell('getprop ro.hardware').includes('ranchu')) {
    throw new Error('Run these tests on an emulator only.');
  }
}

const ENTITIES: Record<string, string> = { quot: '"', apos: "'", lt: '<', gt: '>', amp: '&' };
const decode = (text: string) =>
  text.replace(/&(?:#(\d+)|(\w+));/g, (whole, code, name) =>
    code ? String.fromCodePoint(Number(code)) : (ENTITIES[name] ?? whole),
  );

/** Everything on the screen that has a text or a description, with its centre. */
export function screen() {
  // Removed first, because a failed dump would leave the previous screen there.
  shell('rm -f /data/local/tmp/ui.xml; uiautomator dump /data/local/tmp/ui.xml', {
    allowFailure: true,
  });
  const xml = shell('cat /data/local/tmp/ui.xml', { allowFailure: true });
  return [...xml.matchAll(/<node (?:[^>"']|"[^"]*"|'[^']*')*>/g)]
    .map(([node]) => {
      // Android uses single quotes around a value that contains double quotes.
      const value = (name: string) => {
        const match = node.match(new RegExp(` ${name}=(?:"([^"]*)"|'([^']*)')`));
        return decode(match?.[1] ?? match?.[2] ?? '');
      };
      const [x1 = 0, y1 = 0, x2 = 0, y2 = 0] = value('bounds').match(/\d+/g)?.map(Number) ?? [];
      const raw = value('text') || value('content-desc');
      return {
        // Without the marks that keep paths left to right (BR-UI-06), so tests match plain text.
        text: raw.replace(/[\u2066-\u2069\u200e\u200f]/g, ''),
        raw,
        x: (x1 + x2) / 2,
        y: (y1 + y2) / 2,
        top: y1,
        id: value('resource-id'),
      };
    })
    .filter((node) => node.text);
}

type Wanted = string | RegExp;
const find = (wanted: Wanted) =>
  screen().find(({ text }) => (wanted instanceof RegExp ? wanted.test(text) : text === wanted));

export async function waitFor(wanted: Wanted, seconds = 20) {
  const deadline = Date.now() + seconds * 1000;
  do {
    const found = find(wanted);
    if (found) return found;
    await sleep(300);
  } while (Date.now() < deadline);
  const visible = screen().map((node) => node.text);
  throw new Error(`Not on the screen: ${wanted}\nVisible:\n${visible.join('\n')}`);
}

const swipe = (from: number, to: number) => shell(`input swipe 540 ${from} 540 ${to} 250`);

export function scrollToTop() {
  for (let i = 0; i < 3; i++) swipe(700, 2000);
}

/**
 * Lower than this, a tap could land on the app's tabs, as Android gives the whole size of a button
 * that is partly under them, or on Android's navigation bar.
 */
function lowestTap(nodes: ReturnType<typeof screen>, node: { id: string }) {
  if (node.id.startsWith('tab-')) return 2300;
  const tabs = nodes.find((candidate) => candidate.id === 'tabs');
  return tabs ? tabs.top - 40 : 2200;
}

/** Taps something, scrolling to find it if needed: first down, then from the top. */
export const tap = (wanted: Wanted) => press(wanted, false);

/** Presses something for a second, as to start choosing files. */
export const longPress = (wanted: Wanted) => press(wanted, true);

async function press(wanted: Wanted, long: boolean) {
  const matches = ({ text }: { text: string }) =>
    wanted instanceof RegExp ? wanted.test(text) : text === wanted;
  let before: { x: number; y: number } | undefined;
  for (let i = 0; i < 16; i++) {
    const nodes = screen();
    const found = nodes.find(matches);
    // Only once it stays in place: a list may still be moving after a swipe.
    const still = found && before && Math.abs(found.y - before.y) < 3;
    if (found && still && found.y < lowestTap(nodes, found)) {
      const [x, y] = [Math.round(found.x), Math.round(found.y)];
      shell(long ? `input swipe ${x} ${y} ${x} ${y} 1000` : `input tap ${x} ${y}`);
      return;
    }
    before = found;
    if (found) {
      if (found.y < lowestTap(nodes, found)) continue;
      before = undefined;
    }
    if (i === 6) scrollToTop();
    else if (i > 0) swipe(1600, 900);
    await sleep(500);
  }
  const found = await waitFor(wanted, 0);
  throw new Error(`Too low on the screen to tap safely: ${wanted} at ${found.y}`);
}

/** Waits for something anywhere on the screen, scrolling down and then from the top. */
export async function waitForAnywhere(wanted: Wanted) {
  for (let i = 0; i < 12; i++) {
    const found = find(wanted);
    if (found) return found;
    if (i === 5) scrollToTop();
    else swipe(1600, 900);
    await sleep(500);
  }
  return waitFor(wanted, 2);
}

/** The colour of one pixel of the screen, as red, green and blue from 0 to 255. */
export function pixel(x: number, y: number): [number, number, number] {
  const raw = adbBytes(['exec-out', 'screencap']);
  const width = raw.readUInt32LE(0);
  const height = raw.readUInt32LE(4);
  // Android 9 and later add a colour space after the format.
  const header = raw.length - width * height * 4;
  const at = header + (y * width + x) * 4;
  return [raw[at] ?? 0, raw[at + 1] ?? 0, raw[at + 2] ?? 0];
}
