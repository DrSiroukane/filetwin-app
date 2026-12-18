import { describe, expect, it } from 'vitest';
import { formatFor, pickLanguage, pluralForm } from '../src/index';

describe('BR-UI-07: sizes', () => {
  it('uses steps of 1000 and two decimals above bytes', () => {
    const { bytes } = formatFor('en');
    expect([0, 999, 1000, 1_100_000, 66_728, 4_182_201, 999_999, 2.5e12].map(bytes)).toEqual([
      '0 B',
      '999 B',
      '1.00 KB',
      '1.10 MB',
      '66.73 KB',
      '4.18 MB',
      '1.00 MB',
      '2.50 TB',
    ]);
  });

  it('writes sizes as each language does', () => {
    // French and Algerian Arabic use a comma; French has its own units.
    expect(formatFor('fr').bytes(1_100_000)).toBe('1,10 Mo');
    expect(formatFor('ar').bytes(1_100_000)).toBe('1,10 MB');
    expect(formatFor('fr').bytes(151)).toBe('151 o');
  });
});

describe('numbers and dates', () => {
  const time = Date.UTC(2026, 11, 18, 16, 45);
  it('uses Western digits and Algerian month names in Arabic', () => {
    expect(formatFor('ar').count(1_234_567)).toBe('1.234.567');
    expect(formatFor('ar').date(time)).toMatch(/18 ديسمبر 2026/);
    expect(formatFor('ar').date(Date.UTC(2026, 0, 18))).toMatch(/جانفي/);
  });

  it('groups thousands as each language does', () => {
    expect(formatFor('en').count(1_234_567)).toBe('1,234,567');
    // French separates thousands with a narrow space.
    expect(formatFor('fr').count(1_234_567).replace(/\s/g, ' ')).toBe('1 234 567');
    expect(formatFor('fr').date(time)).toMatch(/18 déc\. 2026/);
  });
});

describe('BR-UI-05: plurals', () => {
  it('has the six Arabic forms', () => {
    expect(
      [0, 1, 2, 3, 10, 11, 99, 100, 101, 102, 103, 111].map((n) => pluralForm('ar', n)),
    ).toEqual([
      'zero',
      'one',
      'two',
      'few',
      'few',
      'many',
      'many',
      'other',
      'other',
      'other',
      'few',
      'many',
    ]);
  });

  it('treats 0 as singular in French only', () => {
    expect([0, 1, 2].map((n) => pluralForm('fr', n))).toEqual(['one', 'one', 'other']);
    expect([0, 1, 2].map((n) => pluralForm('en', n))).toEqual(['other', 'one', 'other']);
  });

  it('picks the text of the right form, or the general one', () => {
    const files = { one: 'ملف واحد', two: 'ملفان', few: 'ملفات', other: 'ملف' };
    expect([1, 2, 5, 100, 15].map((n) => formatFor('ar').plural(n, files))).toEqual([
      'ملف واحد',
      'ملفان',
      'ملفات',
      'ملف',
      'ملف',
    ]);
  });
});

describe('BR-UI-05: choosing the language', () => {
  it('takes the first system language FileTwin speaks, or English', () => {
    expect(pickLanguage(['fr-DZ', 'ar-DZ'])).toBe('fr');
    expect(pickLanguage(['de-DE', 'ar_DZ', 'en-US'])).toBe('ar');
    expect(pickLanguage(['de-DE'])).toBe('en');
    expect(pickLanguage([])).toBe('en');
  });
});
