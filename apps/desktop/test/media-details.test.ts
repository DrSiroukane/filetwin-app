import { afterAll, describe, expect, it } from 'vitest';
import { exifDetails, readMediaDetails } from '../src/scanner/media-details';
import { temporaryFolder } from './helpers';
import { box, full, heif, jpeg, movie, tiff } from './media';

const folder = temporaryFolder();
afterAll(() => folder.clean());

const read = (name: string, content: Buffer) => readMediaDetails(folder.write(name, content));

describe('photos', () => {
  it('reads a JPEG capture time with milliseconds, and its real size', async () => {
    expect(await read('a.jpg', jpeg(tiff(), 4032, 3024))).toEqual({
      capturedAt: '2026-05-02T10:11:12.345',
      width: 4032,
      height: 3024,
    });
  });

  it('reads a JPEG without EXIF, as a messaging app sends it', async () => {
    expect(await read('b.jpg', jpeg(null, 1600, 1200))).toEqual({ width: 1600, height: 1200 });
  });

  it('ignores the date of a camera without a clock', async () => {
    expect(exifDetails(tiff('0000:00:00 00:00:00')).capturedAt).toBeUndefined();
    expect(exifDetails(tiff('    :  :     :  :  ')).capturedAt).toBeUndefined();
  });

  it('reads a HEIC photo', async () => {
    expect(await read('c.heic', heif())).toEqual({
      capturedAt: '2026-05-02T10:11:12.7',
      width: 4032,
      height: 3024,
    });
  });
});

describe('videos', () => {
  const created = 3_861_000_000; // 2026-05-07 in seconds since 1904

  it('reads the recording time in UTC, the duration and the size', async () => {
    const details = await read('d.mp4', movie(created, 42, 1920, 1080));
    expect(details).toEqual({
      recordedAt: new Date((created - 2_082_844_800) * 1000).toISOString(),
      durationMs: 42_000,
      width: 1920,
      height: 1080,
    });
  });

  it('ignores a recording time of zero', async () => {
    expect((await read('e.mov', movie(0, 5, 640, 480))).recordedAt).toBeUndefined();
  });
});

it('gives nothing for damaged or other files, instead of failing', async () => {
  const cut = movie(3_861_000_000, 42, 1920, 1080);
  const files: [string, Buffer][] = [
    ['empty.jpg', Buffer.alloc(0)],
    ['text.jpg', Buffer.from('hello')],
    ['cut.mp4', cut.subarray(0, cut.length - 40)],
    ['cut.jpg', jpeg(tiff()).subarray(0, 30)],
    [
      'random.heic',
      Buffer.concat([box('ftyp', Buffer.from('heic', 'latin1')), Buffer.alloc(300, 0xff)]),
    ],
  ];
  for (const [name, content] of files) {
    await expect(read(name, content)).resolves.toBeTypeOf('object');
  }
  expect(await read('text.jpg', Buffer.from('hello'))).toEqual({});
});
