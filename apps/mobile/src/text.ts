import type { Status, Total } from '../modules/media-scanner';
import { format, text } from './i18n';

/** Steps of 1000 and two decimals, like the computer (BR-UI-07). */
export const formatBytes = (bytes: number) => format().bytes(bytes);
export const formatCount = (count: number) => format().count(count);
export const formatFiles = (count: number) => text().common.files(count);
export const formatDate = (time: number) => format().date(time);
export const formatDay = (time: number) => format().day(time);
export const formatPercent = (share: number) => format().percent(share);
/** A month heading, or "No date" for the files without one. */
export const formatMonth = (month: number) =>
  month === 0
    ? text().common.browse.noDate
    : format().month(new Date(Math.floor(month / 100), (month % 100) - 1, 1).getTime());

export function sum(totals: Total[], matches: (total: Total) => boolean) {
  const selected = totals.filter(matches);
  return {
    files: selected.reduce((count, total) => count + total.files, 0),
    bytes: selected.reduce((bytes, total) => bytes + total.bytes, 0),
  };
}

export const explainUnread = (reason: string) => {
  const reasons: Record<string, string> = text().phone.scan.unread;
  return reasons[reason] ?? text().phone.scan.unread.other;
};

/** The Kotlin module's errors are in English. Known ones are shown in the user's language. */
const KOTLIN_ERRORS: Record<string, keyof ReturnType<typeof text>['phone']['errors']> = {
  'No access to photos and videos': 'noAccess',
  'Nothing has been scanned yet': 'nothingScanned',
  'A scan is running': 'running',
  'Android could not open the file': 'cannotOpen',
  'Android could not create the file': 'cannotCreate',
  'The file is too large': 'tooLarge',
  'Could not save the results': 'cannotSaveResults',
  'Could not name the report': 'cannotCreate',
  'Android did not return the list of photos and videos': 'noList',
  'Android returned no file': 'noFile',
};

export function messageOf(cause: unknown) {
  const message = cause instanceof Error ? cause.message : String(cause);
  const key = KOTLIN_ERRORS[message.replace(/\.$/, '')];
  return key ? text().phone.errors[key] : message;
}

export function explainStop(reason: Status['stopReason']): string {
  const stopped = text().phone.scan.stopped;
  if (reason === 'low-battery') return stopped['low-battery'];
  if (reason === 'time-limit') return stopped['time-limit'];
  return stopped.other;
}
