import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { collect } from '../../../scripts/licences.mjs';

it('BR-UI-04: lists every library the app ships, with its licence', () => {
  const saved = JSON.parse(
    readFileSync(new URL('../src/renderer/licences.json', import.meta.url), 'utf8'),
  );
  // If this fails after adding or updating a library, run: node scripts/licences.mjs desktop
  expect(saved).toEqual(collect('desktop'));
  expect(saved.filter((entry: { text: string | null }) => !entry.text)).toEqual([]);
});
