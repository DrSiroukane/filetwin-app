import { format, text } from './i18n';

/** Steps of 1000 and two decimals, as on the phone (BR-UI-07). */
export const formatBytes = (bytes: number) => format().bytes(bytes);
export const formatCount = (count: number) => format().count(count);
export const formatFiles = (count: number) => text().common.files(count);
export const formatDate = (time: number | string) => format().date(time);

const DAY = 24 * 60 * 60 * 1000;

/** How long ago, such as "today" or "3 months ago". */
export const formatAge = (time: number | string, now = Date.now()) =>
  text().common.age(Math.floor((now - new Date(time).getTime()) / DAY));

export const isOld = (time: number | string, now = Date.now()) =>
  now - new Date(time).getTime() > 30 * DAY;
