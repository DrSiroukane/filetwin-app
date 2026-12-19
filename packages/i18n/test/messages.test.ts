import { describe, expect, it } from 'vitest';
import { LANGUAGES, messagesFor } from '../src/index';

/** Every text of a catalogue, with functions called with sample values. */
function texts(value: unknown, path = ''): [string, string][] {
  if (typeof value === 'string') return [[path, value]];
  if (typeof value === 'function') {
    const call = value as (...args: unknown[]) => unknown;
    const sample = Array.from({ length: value.length }, (_, i) => (i === 0 ? 3 : 'X'));
    try {
      return [[path, String(call(...sample))]];
    } catch {
      // A list of folders.
      return [[path, String(call(['C:\\A', 'D:\\B']))]];
    }
  }
  if (Array.isArray(value)) return value.flatMap((item, i) => texts(item, `${path}.${i}`));
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, item]) => texts(item, `${path}.${key}`));
  }
  return [];
}

const english = new Map(texts(messagesFor('en')));

describe('BR-UI-05: every text exists in each language', () => {
  for (const language of LANGUAGES) {
    it(`${language} has the same texts as English`, () => {
      expect(texts(messagesFor(language)).map(([path]) => path)).toEqual([...english.keys()]);
    });
  }

  it('leaves no sentence untranslated', () => {
    for (const language of ['fr', 'ar'] as const) {
      const same = texts(messagesFor(language)).filter(
        ([path, text]) => text.length > 14 && text === english.get(path),
      );
      expect(same, language).toEqual([]);
    }
  });

  it('uses Arabic letters in Arabic', () => {
    const latin = texts(messagesFor('ar')).filter(
      ([, text]) => text.length > 3 && !/[\u0600-\u06FF]/.test(text),
    );
    expect(latin.map(([path]) => path)).toEqual([]);
  });
});

describe('BR-SAFE-03: the apps say what they delete', () => {
  // Saying that they never delete would no longer be true. Clearing FileTwin's own data, which
  // touches no file, may still say so.
  const untrue: Record<(typeof LANGUAGES)[number], RegExp> = {
    en: /never (changes, moves or deletes|changes or deletes|deletes)|only reports/i,
    fr: /ne supprime jamais|ni ne supprime jamais|ne fait que constater/i,
    ar: /يحذفها أبدًا|يحذفه أبدًا|يكتفي بالإبلاغ/,
  };
  for (const language of LANGUAGES) {
    it(`no ${language} text says that FileTwin never deletes`, () => {
      const said = texts(messagesFor(language)).filter(([, text]) => untrue[language].test(text));
      expect(said).toEqual([]);
    });
  }
});
