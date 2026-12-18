// Lists every library an app ships, with its licence (BR-UI-04).
//   node scripts/licences.mjs [desktop|mobile]    writes the list of one app, or of both
//
// The desktop's list follows what its code imports. The phone's comes from what really ships: the
// libraries in its JavaScript bundle and the native modules Expo links, because Expo's own
// dependencies are mostly build tools. The APK build writes it again each time.
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

// Metro can't find linked packages when the drive letter is in lower case, as some shells give it.
export const root = join(dirname(fileURLToPath(import.meta.url)), '..').replace(
  /^[a-z]:/,
  (drive) => drive.toUpperCase(),
);

export const APPS = {
  desktop: {
    folder: 'apps/desktop',
    sources: ['src'],
    output: 'apps/desktop/src/renderer/licences.json',
    // Electron is shipped whole. Its own dependencies only download it.
    leaves: ['electron'],
  },
  mobile: {
    folder: 'apps/mobile',
    sources: ['App.tsx', 'index.ts', 'src', 'modules/media-scanner/index.ts'],
    output: 'apps/mobile/src/licences.json',
    leaves: [],
  },
};

const CODE = /\.(c|m)?(t|j)sx?$/;
function* files(path, pattern = CODE) {
  if (statSync(path).isDirectory()) {
    for (const name of readdirSync(path)) yield* files(join(path, name), pattern);
  } else if (pattern.test(path)) yield path;
}

/** Packages the code imports, without Node's own modules and type-only imports. */
export function imported(app) {
  const { folder: relativeFolder, sources } = APPS[app];
  const folder = join(root, relativeFolder);
  const names = new Set();
  for (const source of sources) {
    for (const file of files(join(folder, source))) {
      const text = readFileSync(file, 'utf8');
      for (const [, kind, specifier] of text.matchAll(
        /(?:^|\n)\s*(import(?:\s+type)?|export)\b[^'"]*?from\s+['"]([^'"]+)['"]/g,
      )) {
        if (kind === 'import type') continue;
        if (specifier.startsWith('.') || specifier.startsWith('node:')) continue;
        if (specifier.endsWith('.css') || specifier.includes('?')) continue;
        const parts = specifier.split('/');
        names.add(specifier.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0]);
      }
    }
  }
  return names;
}

const LICENCE_FILE = /^(licen[cs]e|copying)(\.(md|txt|markdown))?$/i;

/** Packages without a licence file of their own, that are part of another one. */
const PART_OF = { '@react-native/': 'react-native' };

function describe(directory, manifest) {
  const owner = Object.entries(PART_OF).find(([prefix]) => manifest.name.startsWith(prefix))?.[1];
  const from = owner && !readdirSync(directory).some((name) => LICENCE_FILE.test(name));
  if (from) directory = packageFolder(owner, directory) ?? directory;
  const file = readdirSync(directory).find((name) => LICENCE_FILE.test(name));
  const licence =
    typeof manifest.license === 'string'
      ? manifest.license
      : (manifest.license?.type ?? manifest.licenses?.map((l) => l.type).join(' OR ') ?? 'Unknown');
  return {
    name: manifest.name,
    version: manifest.version,
    licence,
    text: file ? readFileSync(join(directory, file), 'utf8').replace(/\r\n/g, '\n').trim() : null,
  };
}

/** Finds a package's folder from another folder, as Node would. */
export function packageFolder(name, from) {
  try {
    return dirname(createRequire(join(from, 'package.json')).resolve(`${name}/package.json`));
  } catch {
    // Some packages don't export their package.json. Find it by walking up.
    let directory = from;
    while (!existsSync(join(directory, 'node_modules', name, 'package.json'))) {
      const parent = dirname(directory);
      if (parent === directory) return null;
      directory = parent;
    }
    return join(directory, 'node_modules', name);
  }
}

export const readManifest = (directory) =>
  JSON.parse(readFileSync(join(directory, 'package.json'), 'utf8'));

/** Every package the desktop ships, found from its imports and their dependencies. */
function collectDesktop() {
  const { folder, leaves } = APPS.desktop;
  const appFolder = join(root, folder);
  const found = new Map();
  const visit = (name, from) => {
    const directory = packageFolder(name, from);
    if (!directory) return;
    const manifest = readManifest(directory);
    const key = `${manifest.name}@${manifest.version}`;
    if (found.has(key)) return;
    // FileTwin's own packages are not listed, but what they use is.
    found.set(key, manifest.name.startsWith('@filetwin/') ? null : describe(directory, manifest));
    if (leaves.includes(manifest.name)) return;
    for (const dependency of Object.keys({
      ...manifest.dependencies,
      ...manifest.optionalDependencies,
    })) {
      visit(dependency, directory);
    }
  };
  for (const name of imported('desktop')) visit(name, appFolder);
  return sorted([...found.values()].filter((entry) => entry !== null));
}

const sorted = (list) =>
  list.sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));

/** The last package folder in a path inside node_modules, such as "@expo/cli". */
function packageOf(path) {
  const at = path.lastIndexOf('node_modules/');
  if (at < 0) return null;
  const parts = path.slice(at + 'node_modules/'.length).split('/');
  return parts[0]?.startsWith('@') ? `${parts[0]}/${parts[1]}` : parts[0];
}

/** Everything the phone ships: its JavaScript bundle's libraries and Expo's native modules. */
function collectMobile() {
  const appFolder = join(root, APPS.mobile.folder);
  const run = (command) =>
    execFileSync(command, {
      cwd: appFolder,
      encoding: 'utf8',
      env: { ...process.env, CI: '1' },
      maxBuffer: 1 << 26,
      shell: true,
    });
  const names = new Set();
  const output = mkdtempSync(join(tmpdir(), 'filetwin-bundle-'));
  try {
    run(`npx expo export --platform android --source-maps --output-dir "${output}"`);
    for (const map of files(output, /\.map$/)) {
      for (const source of JSON.parse(readFileSync(map, 'utf8')).sources) {
        const name = packageOf(source.replaceAll('\\', '/'));
        if (name) names.add(name);
      }
    }
  } finally {
    rmSync(output, { recursive: true, force: true });
  }
  const linked = JSON.parse(run('npx expo-modules-autolinking resolve --platform android --json'));
  for (const module of linked.modules) names.add(module.packageName);

  const list = [];
  for (const name of names) {
    const directory = packageFolder(name, appFolder);
    if (!directory) continue; // FileTwin's own module has no package of its own.
    const manifest = readManifest(directory);
    if (!manifest.name.startsWith('@filetwin/')) list.push(describe(directory, manifest));
  }
  // Built into the APK by Gradle, not by npm.
  const apache = readFileSync(join(root, 'node_modules/typescript/LICENSE'), 'utf8');
  list.push({
    name: 'Android components',
    version: '',
    licence: 'Apache-2.0',
    text: `AndroidX, Kotlin and the other Google components the app is built with are under the Apache License 2.0.\n\n${apache.replace(/\r\n/g, '\n').trim()}`,
  });
  return sorted(list);
}

export const collect = (app) => (app === 'desktop' ? collectDesktop() : collectMobile());

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const app of process.argv[2] ? [process.argv[2]] : Object.keys(APPS)) {
    const list = collect(app);
    const output = join(root, APPS[app].output);
    writeFileSync(output, `${JSON.stringify(list, null, 2)}\n`);
    const size = Math.round(statSync(output).size / 1024);
    const missing = list.filter((entry) => !entry.text).length;
    console.log(
      `${relative(root, output)}: ${list.length} packages, ${size} KB, ${missing} without a licence file`,
    );
  }
}
