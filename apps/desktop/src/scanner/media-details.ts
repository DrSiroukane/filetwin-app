// Reads capture time, dimensions and duration from inside photos and videos, for probable matches.
// Only the parts that hold them are read, never the whole file. Damaged or unusual files give no
// details instead of an error, because the details are only clues.
import { open } from 'node:fs/promises';
import type { MediaDetails } from '@filetwin/core';

/** Files that can have details. Others are skipped without being opened. */
export const MEDIA_EXTENSIONS = new Set([
  'jpg',
  'jpeg',
  'heic',
  'heif',
  'mp4',
  'mov',
  'm4v',
  '3gp',
]);

export const extensionOf = (path: string) => path.slice(path.lastIndexOf('.') + 1).toLowerCase();

const HEAD = 64 * 1024;
const MAX_MOVIE_BOX = 32 * 1024 * 1024;

interface Reader {
  size: number;
  read(position: number, length: number): Promise<Buffer>;
}

export async function readMediaDetails(path: string): Promise<MediaDetails> {
  const file = await open(path, 'r');
  try {
    const { size } = await file.stat();
    const reader: Reader = {
      size,
      async read(position, length) {
        const buffer = Buffer.alloc(Math.max(0, Math.min(length, size - position)));
        const { bytesRead } = await file.read(buffer, 0, buffer.length, position);
        return buffer.subarray(0, bytesRead);
      },
    };
    const head = await reader.read(0, 16);
    if (head[0] === 0xff && head[1] === 0xd8) return await jpegDetails(reader);
    if (head.toString('latin1', 4, 8) === 'ftyp') {
      const brand = head.toString('latin1', 8, 12);
      return /^(heic|heix|heim|heis|mif1|msf1|avif)$/.test(brand)
        ? await heifDetails(reader)
        : await movieDetails(reader);
    }
    return {};
  } catch {
    return {};
  } finally {
    await file.close();
  }
}

// --- EXIF, inside JPEG and HEIF files --------------------------------------------------------------

const TAG = {
  exifIfd: 0x8769,
  dateTimeOriginal: 0x9003,
  subSecTimeOriginal: 0x9291,
  pixelWidth: 0xa002,
  pixelHeight: 0xa003,
} as const;

/** Reads the few EXIF values needed from a TIFF block. */
export function exifDetails(tiff: Buffer): MediaDetails {
  const order = tiff.toString('latin1', 0, 2);
  if (order !== 'II' && order !== 'MM') return {};
  const little = order === 'II';
  const u16 = (at: number) => (little ? tiff.readUInt16LE(at) : tiff.readUInt16BE(at));
  const u32 = (at: number) => (little ? tiff.readUInt32LE(at) : tiff.readUInt32BE(at));

  const entries = (offset: number) => {
    const found = new Map<number, { type: number; count: number; at: number }>();
    if (offset < 8 || offset + 2 > tiff.length) return found;
    const count = Math.min(u16(offset), 500);
    for (let i = 0; i < count; i++) {
      const at = offset + 2 + i * 12;
      if (at + 12 > tiff.length) break;
      found.set(u16(at), { type: u16(at + 2), count: u32(at + 4), at: at + 8 });
    }
    return found;
  };
  type Entry = { type: number; count: number; at: number };
  const text = (entry?: Entry) => {
    if (!entry || entry.type !== 2) return undefined;
    const start = entry.count <= 4 ? entry.at : u32(entry.at);
    if (start + entry.count > tiff.length) return undefined;
    return tiff
      .toString('latin1', start, start + entry.count)
      .replace(/\0.*$/s, '')
      .trim();
  };
  const number = (entry?: Entry) => {
    if (!entry) return undefined;
    if (entry.type === 3) return u16(entry.at);
    if (entry.type === 4) return u32(entry.at);
    return undefined;
  };

  const main = entries(u32(4));
  const exifOffset = number(main.get(TAG.exifIfd));
  const exif = exifOffset ? entries(exifOffset) : new Map();
  const details: MediaDetails = {};
  const date = text(exif.get(TAG.dateTimeOriginal))?.match(
    /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)$/,
  );
  if (date && date[1] !== '0000') {
    const fraction = text(exif.get(TAG.subSecTimeOriginal))?.match(/^\d+$/)?.[0];
    const [, y, mo, d, h, mi, s] = date;
    details.capturedAt = `${y}-${mo}-${d}T${h}:${mi}:${s}${fraction ? `.${fraction}` : ''}`;
  }
  const width = number(exif.get(TAG.pixelWidth));
  const height = number(exif.get(TAG.pixelHeight));
  if (width && height) Object.assign(details, { width, height });
  return details;
}

/** Walks the JPEG sections, reading only their headers and the EXIF section. */
async function jpegDetails(reader: Reader): Promise<MediaDetails> {
  let details: MediaDetails = {};
  for (let at = 2, sections = 0; at + 4 <= reader.size && sections < 100; sections++) {
    const header = await reader.read(at, 4);
    if (header.length < 4 || header[0] !== 0xff) break;
    const marker = header[1] as number;
    if (marker === 0xff) {
      at += 1; // Padding.
      continue;
    }
    if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7)) {
      at += 2;
      continue;
    }
    const length = header.readUInt16BE(2);
    if (marker === 0xe1) {
      const data = await reader.read(at + 4, length - 2);
      if (data.toString('latin1', 0, 6) === 'Exif\0\0') {
        details = { ...exifDetails(data.subarray(6)), ...pick(details, 'width', 'height') };
      }
    }
    // The real size of the image, which EXIF may not give.
    const isFrame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (isFrame) {
      const frame = await reader.read(at + 4, 5);
      if (frame.length === 5) {
        details.height = frame.readUInt16BE(1);
        details.width = frame.readUInt16BE(3);
      }
      return details;
    }
    if (marker === 0xda) break; // The image data starts.
    at += 2 + length;
  }
  return details;
}

const pick = <T extends object, K extends keyof T>(value: T, ...keys: K[]) =>
  Object.fromEntries(
    keys.filter((key) => value[key] !== undefined).map((key) => [key, value[key]]),
  );

// --- ISO boxes, inside HEIF and MP4 files ------------------------------------------------------------

interface Box {
  type: string;
  /** Where its content starts, after the header. */
  start: number;
  end: number;
}

function* boxes(buffer: Buffer, start = 0, end = buffer.length): Generator<Box> {
  for (let at = start; at + 8 <= end; ) {
    let size = buffer.readUInt32BE(at);
    const type = buffer.toString('latin1', at + 4, at + 8);
    let header = 8;
    if (size === 1 && at + 16 <= end) {
      size = Number(buffer.readBigUInt64BE(at + 8));
      header = 16;
    } else if (size === 0) size = end - at;
    if (size < header || at + size > end) return;
    yield { type, start: at + header, end: at + size };
    at += size;
  }
}

const child = (buffer: Buffer, parent: Box, type: string, skip = 0) => {
  for (const box of boxes(buffer, parent.start + skip, parent.end))
    if (box.type === type) return box;
  return undefined;
};

/** Finds a top-level box in a file of any size, and reads it if it is not too large. */
async function topBox(reader: Reader, type: string, limit: number): Promise<Buffer | undefined> {
  for (let at = 0; at + 8 <= reader.size; ) {
    const header = await reader.read(at, 16);
    if (header.length < 8) return undefined;
    let size = header.readUInt32BE(0);
    if (size === 1 && header.length >= 16) size = Number(header.readBigUInt64BE(8));
    else if (size === 0) size = reader.size - at;
    if (size < 8) return undefined;
    if (header.toString('latin1', 4, 8) === type) {
      return size <= limit ? reader.read(at, size) : undefined;
    }
    at += size;
  }
  return undefined;
}

/** Seconds between 1904, when these files count from, and 1970. */
const EPOCH_1904 = 2_082_844_800;

async function movieDetails(reader: Reader): Promise<MediaDetails> {
  const buffer = await topBox(reader, 'moov', MAX_MOVIE_BOX);
  if (!buffer) return {};
  const [moov] = [...boxes(buffer)];
  if (!moov) return {};
  const details: MediaDetails = {};

  const header = child(buffer, moov, 'mvhd');
  if (header) {
    const version = buffer[header.start] as number;
    const long = version === 1;
    const at = header.start + 4;
    const created = long ? Number(buffer.readBigUInt64BE(at)) : buffer.readUInt32BE(at);
    const timescale = buffer.readUInt32BE(at + (long ? 16 : 8));
    const duration = long ? Number(buffer.readBigUInt64BE(at + 20)) : buffer.readUInt32BE(at + 12);
    // Cameras without a clock write 0, and some apps write the time of copying 1904 or 1970.
    const seconds = created - EPOCH_1904;
    if (created > 0 && seconds > 0) details.recordedAt = new Date(seconds * 1000).toISOString();
    if (timescale > 0 && duration > 0)
      details.durationMs = Math.round((duration / timescale) * 1000);
  }
  for (const track of boxes(buffer, moov.start, moov.end)) {
    if (track.type !== 'trak') continue;
    const trackHeader = child(buffer, track, 'tkhd');
    if (!trackHeader) continue;
    const version = buffer[trackHeader.start] as number;
    // Width and height are the last two values, in 16.16 fixed point.
    const at = trackHeader.start + (version === 1 ? 88 : 76);
    if (at + 8 > trackHeader.end) continue;
    const width = buffer.readUInt32BE(at) / 65536;
    const height = buffer.readUInt32BE(at + 4) / 65536;
    if (width > 0 && height > 0) {
      Object.assign(details, { width: Math.round(width), height: Math.round(height) });
      break;
    }
  }
  return details;
}

async function heifDetails(reader: Reader): Promise<MediaDetails> {
  const buffer = await topBox(reader, 'meta', 4 * 1024 * 1024);
  if (!buffer) return {};
  const [meta] = [...boxes(buffer)];
  if (!meta) return {};
  // "meta" has a version and flags before its children.
  const details: MediaDetails = {};

  const exifItem = exifItemId(buffer, child(buffer, meta, 'iinf', 4));
  const location =
    exifItem !== undefined
      ? itemLocation(buffer, child(buffer, meta, 'iloc', 4), exifItem)
      : undefined;
  if (location) {
    const data = await reader.read(location.offset, Math.min(location.length, HEAD));
    if (data.length >= 4) {
      // The item starts with the distance to the TIFF block.
      const skip = data.readUInt32BE(0);
      let tiff = data.subarray(4 + skip);
      if (tiff.toString('latin1', 0, 6) === 'Exif\0\0') tiff = tiff.subarray(6);
      Object.assign(details, exifDetails(tiff));
    }
  }
  // The largest image size listed is the photo. The others are tiles and previews.
  const properties = child(buffer, meta, 'iprp', 4);
  const container = properties && child(buffer, properties, 'ipco');
  let largest = 0;
  for (const box of container ? boxes(buffer, container.start, container.end) : []) {
    if (box.type !== 'ispe' || box.start + 12 > box.end) continue;
    const width = buffer.readUInt32BE(box.start + 4);
    const height = buffer.readUInt32BE(box.start + 8);
    if (width * height > largest) {
      largest = width * height;
      Object.assign(details, { width, height });
    }
  }
  return details;
}

function exifItemId(buffer: Buffer, info?: Box): number | undefined {
  if (!info) return undefined;
  const version = buffer[info.start] as number;
  const skip = 4 + (version === 0 ? 2 : 4);
  for (const entry of boxes(buffer, info.start + skip, info.end)) {
    if (entry.type !== 'infe') continue;
    const entryVersion = buffer[entry.start] as number;
    if (entryVersion < 2) continue;
    const wide = entryVersion === 3;
    const id = wide ? buffer.readUInt32BE(entry.start + 4) : buffer.readUInt16BE(entry.start + 4);
    const typeAt = entry.start + 4 + (wide ? 4 : 2) + 2;
    if (buffer.toString('latin1', typeAt, typeAt + 4) === 'Exif') return id;
  }
  return undefined;
}

function itemLocation(buffer: Buffer, location: Box | undefined, item: number) {
  if (!location) return undefined;
  const version = buffer[location.start] as number;
  let at = location.start + 4;
  const sizes = buffer.readUInt16BE(at);
  at += 2;
  const offsetSize = sizes >> 12;
  const lengthSize = (sizes >> 8) & 15;
  const baseSize = (sizes >> 4) & 15;
  const indexSize = version > 0 ? sizes & 15 : 0;
  const readSized = (size: number) => {
    const value =
      size === 0
        ? 0
        : size === 4
          ? buffer.readUInt32BE(at)
          : size === 8
            ? Number(buffer.readBigUInt64BE(at))
            : NaN;
    at += size;
    return value;
  };
  const count = version < 2 ? buffer.readUInt16BE(at) : buffer.readUInt32BE(at);
  at += version < 2 ? 2 : 4;
  for (let i = 0; i < count && at < location.end; i++) {
    const id = version < 2 ? buffer.readUInt16BE(at) : buffer.readUInt32BE(at);
    at += version < 2 ? 2 : 4;
    if (version > 0) at += 2; // How the item is stored. Only offsets in the file are supported.
    at += 2;
    const base = readSized(baseSize);
    const extents = buffer.readUInt16BE(at);
    at += 2;
    let first: { offset: number; length: number } | undefined;
    for (let e = 0; e < extents; e++) {
      readSized(indexSize);
      const offset = readSized(offsetSize);
      const length = readSized(lengthSize);
      first ??= { offset: base + offset, length };
    }
    if (id === item) return first && Number.isFinite(first.offset) ? first : undefined;
  }
  return undefined;
}
