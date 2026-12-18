import { type Language, LOCALES } from './languages';
import { type Forms, plural } from './plural';

/** Numbers, sizes and dates as a language writes them. */
export interface Format {
  language: Language;
  locale: string;
  count(value: number): string;
  /** Steps of 1000, with two decimals above bytes (BR-UI-07). */
  bytes(value: number): string;
  date(time: number | string): string;
  /** The day without the time. */
  day(time: number | string): string;
  /** Such as "December 2026". */
  month(time: number): string;
  /** A share from 0 to 1, with one decimal. Never 0% or 100% when it is not exactly that. */
  percent(share: number): string;
  plural(count: number, forms: Forms): string;
}

/** French has its own units: octet, kilooctet… */
const UNITS: Record<Language, string[]> = {
  en: ['B', 'KB', 'MB', 'GB', 'TB'],
  fr: ['o', 'Ko', 'Mo', 'Go', 'To'],
  ar: ['B', 'KB', 'MB', 'GB', 'TB'],
};

/** Below this, two decimals never round up to 1000.00. */
const NEXT_UNIT = 999.995;

/** 0.1%, the smallest share one decimal shows. */
const SMALLEST_SHARE = 0.001;

const made = new Map<Language, Format>();

export function formatFor(language: Language): Format {
  const known = made.get(language);
  if (known) return known;
  const locale = LOCALES[language];
  const whole = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  const decimals = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  // Arabic's medium date is all digits. The long one names the month: 18 ديسمبر 2026.
  const dates = new Intl.DateTimeFormat(
    locale,
    language === 'ar'
      ? { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' }
      : { dateStyle: 'medium', timeStyle: 'short' },
  );
  const days = new Intl.DateTimeFormat(
    locale,
    language === 'ar'
      ? { day: 'numeric', month: 'long', year: 'numeric' }
      : { dateStyle: 'medium' },
  );
  const months = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' });
  const percents = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 });
  const units = UNITS[language];
  const format: Format = {
    language,
    locale,
    count: (value) => whole.format(value),
    bytes(value) {
      let amount = value;
      let unit = 0;
      while (amount >= NEXT_UNIT && unit < units.length - 1) {
        amount /= 1000;
        unit++;
      }
      return `${unit === 0 ? whole.format(amount) : decimals.format(amount)} ${units[unit]}`;
    },
    date: (time) => dates.format(new Date(time)),
    day: (time) => days.format(new Date(time)),
    month: (time) => months.format(new Date(time)),
    percent(share) {
      if (share > 0 && share < SMALLEST_SHARE) return `< ${percents.format(SMALLEST_SHARE)}`;
      if (share < 1 && share > 1 - SMALLEST_SHARE) return percents.format(1 - SMALLEST_SHARE);
      return percents.format(share);
    },
    plural: (count, forms) => plural(language, count, forms),
  };
  made.set(language, format);
  return format;
}
