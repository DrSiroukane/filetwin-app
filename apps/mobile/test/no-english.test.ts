import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1');
const files = [
  'App.tsx',
  ...readdirSync(join(root, 'src'))
    .filter((name) => name.endsWith('.tsx'))
    .map((name) => `src/${name}`),
];

/** Names, the same in every language. */
const NAMES = /^(FileTwin|Android)$/;

it('BR-UI-05: the screens have their texts in the catalogue', () => {
  const found: string[] = [];
  for (const file of files) {
    const code = readFileSync(join(root, file), 'utf8');
    // Text between tags. Code such as useState<Item | null>(null) has brackets or operators.
    for (const [, text = ''] of code.matchAll(/(?<![=-])>([^<>{}]*)</g)) {
      const words = text.trim();
      if (!/[A-Za-z]{2,}/.test(words) || /[();=&|?]/.test(words) || NAMES.test(words)) continue;
      found.push(`${file}: ${words}`);
    }
    for (const [whole, value = ''] of code.matchAll(
      /\b(?:title|label|accessibilityLabel)="([^"]*)"/g,
    )) {
      if (/[A-Za-z]{2,}/.test(value) && !NAMES.test(value)) found.push(`${file}: ${whole}`);
    }
    for (const [whole] of code.matchAll(/Alert\.alert\(\s*['"`]/g)) found.push(`${file}: ${whole}`);
  }
  expect(found).toEqual([]);
});
