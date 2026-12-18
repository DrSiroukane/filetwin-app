import { describe, expect, it } from 'vitest';
import { palettes } from '../src/palette';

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
  ['text', 'accentPage'],
  ['muted', 'page'],
  ['muted', 'card'],
  ['muted', 'accentPage'],
  ['accent', 'page'],
  ['accent', 'card'],
  ['onAccent', 'accent'],
  ['error', 'card'],
  ['warning', 'warningPage'],
  ['success', 'successPage'],
] as const;

describe('BR-UI-02: text stays readable in both modes', () => {
  for (const mode of ['light', 'dark'] as const) {
    it.each(PAIRS)(`${mode}: %s on %s`, (text, background) => {
      const palette = palettes[mode];
      expect(contrast(palette[text], palette[background])).toBeGreaterThanOrEqual(4.5);
    });
  }

  it('dark text in the status bar for light mode, and light text for dark mode', () => {
    expect([palettes.light.statusBar, palettes.dark.statusBar]).toEqual([
      'dark-content',
      'light-content',
    ]);
  });
});
