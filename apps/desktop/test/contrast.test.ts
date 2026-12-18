import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../src/renderer/style.css', import.meta.url), 'utf8');

/** The colour variables of a CSS block. */
function variables(block: string): Record<string, string> {
  return Object.fromEntries(
    [...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]),
  );
}
const light = variables(css.slice(0, css.indexOf('@media (prefers-color-scheme: dark)')));
const dark = {
  ...light,
  ...variables(css.slice(css.indexOf('@media (prefers-color-scheme: dark)'))),
};

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (high + 0.05) / (low + 0.05);
};

/** Every text colour, with each background it appears on. */
const PAIRS = [
  ['text', 'page'],
  ['text', 'card'],
  ['text', 'line'],
  ['text', 'accent-soft'],
  ['muted', 'page'],
  ['muted', 'card'],
  ['muted', 'accent-soft'],
  ['accent', 'page'],
  ['accent', 'card'],
  ['accent', 'accent-soft'],
  ['on-accent', 'accent'],
  ['warning', 'warning-soft'],
  ['success', 'success-soft'],
  ['error', 'error-soft'],
] as const;

describe('BR-UI-02: text stays readable in both modes', () => {
  for (const [mode, palette] of [
    ['light', light],
    ['dark', dark],
  ] as const) {
    it.each(PAIRS)(`${mode}: %s on %s`, (text, background) => {
      const ratio = contrast(palette[text] as string, palette[background] as string);
      expect(ratio, `${palette[text]} on ${palette[background]}`).toBeGreaterThanOrEqual(4.5);
    });
  }

  it('the dark mode changes every colour', () => {
    expect(Object.keys(dark).filter((name) => dark[name] === light[name])).toEqual([]);
  });
});
