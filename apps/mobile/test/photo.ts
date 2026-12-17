// A tiny JPEG with an invented date and, if wanted, an invented position.
const IMAGE = Buffer.from(
  '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDABQODxIPDRQSERIXFhQYHzMhHxwcHz8tLyUzSkFOTUlBSEZSXHZkUldvWEZIZoxob3p9hIWET2ORm4+AmnaBhH//2wBDARYXFx8bHzwhITx/VEhUf39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f3//wAARCAAwAEADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwBgFOAoApwFbSkc6QAUoFAFOArCUjVIAKUCgCnAVjKRqkAFKBQBTgKwlI1SKwFKBQBTgK7ZSOVIAKUCgCnAVjKRqkAFKBQBTgKwlI1SACnAUAUoFYSkaJFYClAoApwFd0pHMkAFKBQBTgKwlI1SACnAUAUoFYSkaJABTgKAKUCsJSNUj//Z',
  'base64',
);

const uint32 = (value: number) => {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32BE(value);
  return bytes;
};
const text = (value: string) => Buffer.from(`${value}\0`, 'ascii');

function segment(marker: number, data: Buffer) {
  const head = Buffer.from([0xff, marker, 0, 0]);
  head.writeUInt16BE(data.length + 2, 2);
  return Buffer.concat([head, data]);
}

type Entry = [tag: number, type: number, count: number, data: Buffer];
const ASCII = 2;
const LONG = 4;
const RATIONAL = 5;

/** One EXIF directory that starts at `offset` in the block. */
function directory(entries: Entry[], offset: number) {
  const table = Buffer.alloc(2 + entries.length * 12 + 4);
  table.writeUInt16BE(entries.length, 0);
  const extra: Buffer[] = [];
  let next = offset + table.length;
  entries.forEach(([tag, type, count, data], index) => {
    const at = 2 + index * 12;
    table.writeUInt16BE(tag, at);
    table.writeUInt16BE(type, at + 2);
    table.writeUInt32BE(count, at + 4);
    if (data.length <= 4) {
      data.copy(table, at + 8);
      return;
    }
    table.writeUInt32BE(next, at + 8);
    extra.push(data);
    next += data.length;
  });
  return Buffer.concat([table, ...extra]);
}

function exif(withLocation: boolean) {
  const degrees = (values: number[]) =>
    Buffer.concat(values.flatMap((value) => [uint32(value), uint32(1)]));
  const details: Entry[] = [[0x9003, ASCII, 20, text('2026:05:02 10:11:12')]];
  const gps: Entry[] = [
    [1, ASCII, 2, text('N')],
    [2, RATIONAL, 3, degrees([48, 51, 30])],
    [3, ASCII, 2, text('E')],
    [4, RATIONAL, 3, degrees([2, 17, 40])],
  ];
  const main = (detailsAt: number, gpsAt: number): Entry[] => [
    [0x8769, LONG, 1, uint32(detailsAt)],
    ...(withLocation ? [[0x8825, LONG, 1, uint32(gpsAt)] satisfies Entry] : []),
  ];
  const detailsAt = 8 + directory(main(0, 0), 8).length;
  const gpsAt = detailsAt + directory(details, detailsAt).length;
  return Buffer.concat([
    Buffer.from('Exif\0\0', 'latin1'),
    Buffer.from([0x4d, 0x4d, 0, 42, 0, 0, 0, 8]),
    directory(main(detailsAt, gpsAt), 8),
    directory(details, detailsAt),
    ...(withLocation ? [directory(gps, gpsAt)] : []),
  ]);
}

/** Photos with notes of the same length have the same size but different content. */
export const photo = (note: string, withLocation = true) =>
  Buffer.concat([
    IMAGE.subarray(0, 2),
    segment(0xe1, exif(withLocation)),
    segment(0xfe, Buffer.from(note)),
    IMAGE.subarray(2),
  ]);
