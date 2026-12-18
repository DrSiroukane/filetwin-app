// Small photos and videos with known details, built for tests.

const u16 = (n: number) => Buffer.from([n >> 8, n & 255]);
const u32 = (n: number) => {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
};
export const box = (type: string, ...content: Buffer[]) => {
  const data = Buffer.concat(content);
  return Buffer.concat([u32(data.length + 8), Buffer.from(type, 'latin1'), data]);
};
export const full = (type: string, version: number, ...content: Buffer[]) =>
  box(type, Buffer.from([version, 0, 0, 0]), ...content);

/** A big-endian TIFF block with a capture time, milliseconds and a size. */
export function tiff(date = '2026:05:02 10:11:12', fraction = '345') {
  const entry = (tag: number, type: number, count: number, value: Buffer) =>
    Buffer.concat([
      u16(tag),
      u16(type),
      u32(count),
      Buffer.concat([value, Buffer.alloc(4)]).subarray(0, 4),
    ]);
  const main = Buffer.concat([u16(1), entry(0x8769, 4, 1, u32(26)), u32(0)]);
  const dateText = Buffer.from(`${date}\0`, 'latin1');
  const exifStart = 26;
  const dateAt = exifStart + 2 + 4 * 12 + 4;
  const exif = Buffer.concat([
    u16(4),
    entry(0x9003, 2, dateText.length, u32(dateAt)),
    entry(0x9291, 2, fraction.length + 1, Buffer.from(`${fraction}\0`, 'latin1')),
    entry(0xa002, 4, 1, u32(4000)),
    entry(0xa003, 4, 1, u32(3000)),
    u32(0),
  ]);
  return Buffer.concat([Buffer.from('MM\0*', 'latin1'), u32(8), main, exif, dateText]);
}

export function jpeg(exif: Buffer | null, width = 4000, height = 3000) {
  const segment = (marker: number, data: Buffer) =>
    Buffer.concat([Buffer.from([0xff, marker]), u16(data.length + 2), data]);
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    ...(exif ? [segment(0xe1, Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), exif]))] : []),
    segment(0xc0, Buffer.concat([Buffer.from([8]), u16(height), u16(width), Buffer.from([3])])),
    Buffer.from([0xff, 0xda, 0, 2, 1, 2, 3, 0xff, 0xd9]),
  ]);
}

/** A movie with its "moov" box after the data, as cameras usually write it. */
export function movie(created: number, seconds: number, width: number, height: number) {
  const timescale = 1000;
  const header = full(
    'mvhd',
    0,
    u32(created),
    u32(created),
    u32(timescale),
    u32(seconds * timescale),
    Buffer.alloc(80),
  );
  const tkhdBody = Buffer.concat([
    u32(created),
    u32(created),
    u32(1),
    u32(0),
    u32(seconds * timescale),
    Buffer.alloc(8 + 8 + 36),
    u32(width * 65536),
    u32(height * 65536),
  ]);
  return Buffer.concat([
    box('ftyp', Buffer.from('isom', 'latin1'), u32(0)),
    box('mdat', Buffer.alloc(5000)),
    box('moov', header, box('trak', full('tkhd', 0, tkhdBody))),
  ]);
}

/** A HEIF photo whose EXIF item is found through "iinf" and "iloc". */
export function heif() {
  const exifData = Buffer.concat([
    u32(6),
    Buffer.from('Exif\0\0', 'latin1'),
    tiff('2026:05:02 10:11:12', '7'),
  ]);
  const infe = full('infe', 2, u16(1), u16(0), Buffer.from('hvc1', 'latin1'), Buffer.from('\0'));
  const exifInfe = full(
    'infe',
    2,
    u16(2),
    u16(0),
    Buffer.from('Exif', 'latin1'),
    Buffer.from('\0'),
  );
  const iinf = full('iinf', 0, u16(2), infe, exifInfe);
  const ipco = box(
    'ipco',
    full('ispe', 0, u32(512), u32(512)),
    full('ispe', 0, u32(4032), u32(3024)),
  );
  const iprp = box('iprp', ipco);
  const ftyp = box(
    'ftyp',
    Buffer.from('heic', 'latin1'),
    u32(0),
    Buffer.from('mif1heic', 'latin1'),
  );
  const ilocFor = (offset: number) =>
    full(
      'iloc',
      0,
      Buffer.from([0x44, 0x00]),
      u16(1),
      u16(2),
      u16(0),
      u16(1),
      u32(offset),
      u32(exifData.length),
    );
  const metaFor = (offset: number) => full('meta', 0, iinf, ilocFor(offset), iprp);
  const offset = ftyp.length + metaFor(0).length + 8;
  return Buffer.concat([ftyp, metaFor(offset), box('mdat', exifData)]);
}
