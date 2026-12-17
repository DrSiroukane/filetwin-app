import type { Status, Total } from '../modules/media-scanner';

const UNITS = ['B', 'KB', 'MB', 'GB', 'TB'];

/** Uses 1000, like Android's own storage settings. */
export function formatBytes(bytes: number): string {
  let value = bytes;
  let unit = 0;
  while (value >= 999.5 && unit < UNITS.length - 1) {
    value /= 1000;
    unit++;
  }
  return `${value.toFixed(unit === 0 || value >= 99.5 ? 0 : 1)} ${UNITS[unit]}`;
}

export const formatCount = (count: number) => count.toLocaleString('en-US');

export const formatFiles = (count: number) =>
  `${formatCount(count)} ${count === 1 ? 'file' : 'files'}`;

export const formatDate = (time: number) =>
  new Date(time).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

export function sum(totals: Total[], matches: (total: Total) => boolean) {
  const selected = totals.filter(matches);
  return {
    files: selected.reduce((count, total) => count + total.files, 0),
    bytes: selected.reduce((bytes, total) => bytes + total.bytes, 0),
  };
}

const REASONS: Record<string, string> = {
  'original-unavailable': 'Android hid part of the file, because location access is off',
  'changed-during-read': 'Changed while being read',
  'permission-denied': 'Android refused access',
  'read-error': 'Could not be opened',
  empty: 'Empty file',
};

export const explainUnread = (reason: string) => REASONS[reason] ?? 'Could not be read';

export const messageOf = (cause: unknown) =>
  cause instanceof Error ? cause.message : String(cause);

export function explainStop(reason: Status['stopReason']): string {
  if (reason === 'low-battery') {
    return "The last scan didn't finish, because the battery was low. Charge the phone and continue.";
  }
  if (reason === 'time-limit') {
    return "The last scan didn't finish, because Android limits work in the background. Continue it now.";
  }
  return "The last scan didn't finish.";
}
