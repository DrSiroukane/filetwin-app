import { type Comparison, type ComputerFile, compare } from './compare';
import type { ReportFile } from './format';
import type { Decision } from './probable';

/** One of two places compared on the same computer. */
export interface Side<C extends ComputerFile = ComputerFile> {
  files: readonly C[];
  /** Folders that were searched, shown with every "not found" (BR-MATCH-04). */
  scope: readonly string[];
  /** False if part of it could not be searched. */
  complete: boolean;
}

export interface SidesOptions<C extends ComputerFile> {
  hashAlgorithm: string;
  /**
   * Whether a file gets a result, such as only images. Every file can still be a copy, whatever
   * its kind (BR-MATCH-12).
   */
  checked: (file: C) => boolean;
  /** The user's answer about a probable match. */
  decide?: (source: C, copy: C) => Decision | undefined;
}

/** The results for one side's files. `sources[i]` is the file of `matches[i]`. */
export interface OneWay<C extends ComputerFile> extends Comparison<C> {
  sources: C[];
}

const keyOf = (file: ComputerFile) => `${file.volume}\n${file.path.toLowerCase()}`;

/**
 * Sizes worth reading: those of a checked file that also appear on the other side. A file of any
 * other size can't be identical to a file of the other side (BR-SCAN-10).
 */
export function sizesOnBothSides<F extends { size: number }>(
  a: Iterable<F>,
  b: Iterable<F>,
  checked: (file: F) => boolean,
): Set<number> {
  // Each side is read once, so it can come straight from a database, one file at a time.
  const sizesOf = (files: Iterable<F>) => {
    const all = new Set<number>();
    const mine = new Set<number>();
    for (const file of files) {
      if (file.size === 0) continue;
      all.add(file.size);
      if (checked(file)) mine.add(file.size);
    }
    return { all, mine };
  };
  const sideA = sizesOf(a);
  const sideB = sizesOf(b);
  const sizes = new Set<number>();
  for (const size of sideA.mine) if (sideB.all.has(size)) sizes.add(size);
  for (const size of sideB.mine) if (sideA.all.has(size)) sizes.add(size);
  return sizes;
}

/** Gives every checked file of each side one result, against the other side. */
export function compareSides<C extends ComputerFile>(
  a: Side<C>,
  b: Side<C>,
  options: SidesOptions<C>,
): { a: OneWay<C>; b: OneWay<C> } {
  // A file is never its own copy (BR-MATCH-11). The app keeps the sides apart, this checks it.
  const inA = new Set(a.files.map(keyOf));
  const shared = b.files.find((file) => inA.has(keyOf(file)));
  if (shared) throw new Error(`${shared.path} is on both sides.`);
  return { a: oneWay(a, b, options), b: oneWay(b, a, options) };
}

function oneWay<C extends ComputerFile>(
  from: Side<C>,
  to: Side<C>,
  { hashAlgorithm, checked, decide }: SidesOptions<C>,
): OneWay<C> {
  const sizes = new Set(to.files.map((file) => file.size));
  const sources = from.files.filter(checked);
  const sourceOf = new Map<ReportFile, C>();
  const files = sources.map((source) => {
    const record = toRecord(source, sizes.has(source.size));
    sourceOf.set(record, source);
    return record;
  });
  const comparison = compare(
    { header: { hashAlgorithm }, files },
    {
      hashAlgorithm,
      scope: to.scope,
      complete: to.complete,
      files: to.files,
      ...(decide && {
        decide: (record: ReportFile, copy: C) => decide(sourceOf.get(record) as C, copy),
      }),
    },
  );
  return { ...comparison, sources };
}

/**
 * A file described as the phone describes its files. Without a file of the same size on the other
 * side, it needs no hash, and its lack of one is not a doubt.
 */
function toRecord(file: ComputerFile, needed: boolean): ReportFile {
  const record: ReportFile = {
    type: 'file',
    volume: file.volume,
    path: file.path,
    size: file.size,
  };
  if (file.modifiedAt) record.modifiedAt = file.modifiedAt;
  if (file.hash) record.hash = file.hash;
  else if (needed) record.unread = file.unread ?? 'not-reached';
  const { capturedAt, recordedAt, width, height, durationMs } = file.details ?? {};
  if (capturedAt) record.capturedAt = capturedAt;
  if (recordedAt) record.recordedAt = recordedAt;
  if (width) record.width = width;
  if (height) record.height = height;
  if (durationMs) record.durationMs = durationMs;
  return record;
}
