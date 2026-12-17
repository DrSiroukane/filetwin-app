// Builds test files with made-up GPS positions. No real photos are used.
const BASE_JPEG = Buffer.from(
  '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDABQODxIPDRQSERIXFhQYHzMhHxwcHz8tLyUzSkFOTUlBSEZSXHZkUldvWEZIZoxob3p9hIWET2ORm4+AmnaBhH//2wBDARYXFx8bHzwhITx/VEhUf39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f3//wAARCAAwAEADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwBgFOAoApwFbSkc6QAUoFAFOArCUjVIAKUCgCnAVjKRqkAFKBQBTgKwlI1SKwFKBQBTgK7ZSOVIAKUCgCnAVjKRqkAFKBQBTgKwlI1SACnAUAUoFYSkaJFYClAoApwFd0pHMkAFKBQBTgKwlI1SACnAUAUoFYSkaJABTgKAKUCsJSNUj//Z',
  'base64',
);

const segment = (marker, data) => {
  const head = Buffer.from([0xff, marker, 0, 0]);
  head.writeUInt16BE(data.length + 2, 2);
  return Buffer.concat([head, data]);
};

const ASCII = 2, LONG = 4, RATIONAL = 5, BYTE = 1;

/** One EXIF directory: entries of [tag, type, count, data], placed at `offset` in the TIFF block. */
function directory(entries, offset) {
  const table = Buffer.alloc(2 + entries.length * 12 + 4);
  table.writeUInt16BE(entries.length, 0);
  const extra = [];
  let next = offset + table.length;
  entries.forEach(([tag, type, count, data], i) => {
    const at = 2 + i * 12;
    table.writeUInt16BE(tag, at);
    table.writeUInt16BE(type, at + 2);
    table.writeUInt32BE(count, at + 4);
    if (data.length <= 4) data.copy(table, at + 8);
    else {
      table.writeUInt32BE(next, at + 8);
      const padded = data.length % 2 ? Buffer.concat([data, Buffer.alloc(1)]) : data;
      extra.push(padded);
      next += padded.length;
    }
  });
  return Buffer.concat([table, ...extra]);
}

const text = (value) => Buffer.from(`${value}\0`, 'ascii');
const long = (value) => { const b = Buffer.alloc(4); b.writeUInt32BE(value); return b; };
const degrees = (values) => Buffer.concat(values.flatMap((v) => [long(v), long(1)]));

function exif(withLocation) {
  const date = text('2026:05:02 10:11:12');
  const main = (gpsAt) => [
    [0x010f, ASCII, 9, text('FileTwin')],
    [0x0132, ASCII, date.length, date],
    ...(withLocation ? [[0x8825, LONG, 1, long(gpsAt)]] : []),
  ];
  const gpsAt = 8 + directory(main(0), 8).length;
  const gps = [
    [0, BYTE, 4, Buffer.from([2, 3, 0, 0])],
    [1, ASCII, 2, text('N')],
    [2, RATIONAL, 3, degrees([48, 51, 30])],
    [3, ASCII, 2, text('E')],
    [4, RATIONAL, 3, degrees([2, 17, 40])],
  ];
  return Buffer.concat([
    Buffer.from('Exif\0\0', 'latin1'),
    Buffer.from([0x4d, 0x4d, 0, 42, 0, 0, 0, 8]),
    directory(main(gpsAt), 8),
    ...(withLocation ? [directory(gps, gpsAt)] : []),
  ]);
}

/** `note` is stored as a JPEG comment, so each sample has different content. */
export const jpeg = (note, withLocation) =>
  Buffer.concat([
    BASE_JPEG.subarray(0, 2),
    segment(0xe1, exif(withLocation)),
    segment(0xfe, Buffer.from(note)),
    BASE_JPEG.subarray(2),
  ]);

const box = (type, data) => Buffer.concat([long(data.length + 8), Buffer.from(type, 'latin1'), data]);

/** Adds a location to an MP4, using the padding after its "moov" box so that no offset changes. */
export function mp4WithLocation(video) {
  const type = (at) => video.toString('latin1', at + 4, at + 8);
  let at = 0;
  while (at < video.length && type(at) !== 'moov') at += Math.max(video.readUInt32BE(at), 8);
  const end = at + (at < video.length ? video.readUInt32BE(at) : 0);
  if (end + 8 > video.length || type(end) !== 'free') throw new Error('No padding after the "moov" box');

  const place = Buffer.from('+48.8583+002.2944/');
  const language = Buffer.from([0, place.length, 0x15, 0xc7]);
  const location = box('udta', box('\xa9xyz', Buffer.concat([language, place])));
  const padding = video.readUInt32BE(end) - location.length;
  if (padding < 8) throw new Error('Not enough padding after the "moov" box');
  return Buffer.concat([
    video.subarray(0, at),
    box('moov', Buffer.concat([video.subarray(at + 8, end), location])),
    box('free', Buffer.alloc(padding - 8)),
    video.subarray(end + padding + location.length),
  ]);
}
