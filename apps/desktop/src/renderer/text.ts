const UNITS = ['B', 'KB', 'MB', 'GB', 'TB'];

/** Uses 1000, like the mobile app, so that both show the same size for a file. */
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

export const formatDate = (time: number | string) =>
  new Date(time).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

const DAY = 24 * 60 * 60 * 1000;

/** How long ago, such as "today" or "3 months ago". */
export function formatAge(time: number | string, now = Date.now()): string {
  const days = Math.floor((now - new Date(time).getTime()) / DAY);
  const ago = (count: number, unit: string) => `${count} ${unit}${count === 1 ? '' : 's'} ago`;
  if (days < 1) return 'today';
  if (days < 60) return ago(days, 'day');
  if (days < 730) return ago(Math.floor(days / 30), 'month');
  return ago(Math.floor(days / 365), 'year');
}

export const isOld = (time: number | string, now = Date.now()) =>
  now - new Date(time).getTime() > 30 * DAY;
