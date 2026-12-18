import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const source = new URL('../src/', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1');
const read = (path: string) => readFileSync(join(source, path), 'utf8');
const files = (folder: string, end: RegExp) =>
  readdirSync(join(source, folder))
    .filter((name) => end.test(name))
    .map((name) => `${folder}/${name}`);

/** Words that are names, the same in every language. */
const NAMES = /^(FileTwin|Electron|Chrome|Chromium|Windows|USB|[A-Z]:\\?)$/;

describe('BR-UI-05: no text is left in English in the code', () => {
  it('the window has its texts in the catalogue', () => {
    const found: string[] = [];
    for (const file of files('renderer', /\.tsx$/)) {
      const code = read(file);
      // Text between tags. Code such as useState<string | null>(null) has brackets or operators.
      for (const [, text = ''] of code.matchAll(/(?<![=-])>([^<>{}]*)</g)) {
        const words = text.trim();
        if (!/[A-Za-z]{2,}/.test(words) || /[();=&|?]/.test(words) || NAMES.test(words)) continue;
        found.push(`${file}: ${words}`);
      }
      for (const [whole] of code.matchAll(
        /\b(title|placeholder|aria-label|label)="[^"]*[A-Za-z]{2,}[^"]*"/g,
      )) {
        found.push(`${file}: ${whole}`);
      }
    }
    expect(found).toEqual([]);
  });

  it('the dialogs and the scanner have their texts in the catalogue', () => {
    const found: string[] = [];
    for (const file of [...files('main', /\.ts$/), ...files('scanner', /\.ts$/)]) {
      const code = read(file);
      for (const [whole] of code.matchAll(
        /\b(message|detail|title|button|name):\s*['"`][^'"`]*[A-Za-z]{3,}[^'"`]*['"`]/g,
      )) {
        if (!/['"`]FileTwin['"`]/.test(whole)) found.push(`${file}: ${whole}`);
      }
      for (const [whole] of code.matchAll(/new Error\(\s*['"`][^'"`]*['"`]/g)) {
        // The page can't see this one: it answers a request from another page.
        if (!whole.includes("'Refused'")) found.push(`${file}: ${whole}`);
      }
    }
    expect(found).toEqual([]);
  });
});
