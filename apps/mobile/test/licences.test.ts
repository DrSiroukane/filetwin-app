import { join } from 'node:path';
import { expect, it } from 'vitest';
import { imported, packageFolder, readManifest, root } from '../../../scripts/licences.mjs';
import saved from '../src/licences.json';

it('BR-UI-04: lists every library the app imports, at its installed version', () => {
  // The full list comes from the APK build. This checks what can change without one. If it
  // fails after adding or updating a library, run: node scripts/licences.mjs mobile
  const listed = new Set(saved.map((entry) => `${entry.name}@${entry.version}`));
  const app = join(root, 'apps/mobile');
  const missing = [...imported('mobile')]
    .filter((name) => !name.startsWith('@filetwin/'))
    .map((name) => {
      const folder = packageFolder(name, app);
      const { version } = readManifest(folder as string);
      return `${name}@${version}`;
    })
    .filter((key) => !listed.has(key));
  expect(missing).toEqual([]);
  expect(saved.filter((entry) => !entry.text).map((entry) => entry.name)).toEqual([]);
});
