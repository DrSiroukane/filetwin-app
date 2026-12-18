import { z } from 'zod';
import type { Comparison, ComputerFile } from './compare';
import type { ReportHeader } from './format';
import { FORMAT_VERSION } from './format';

const shortText = z.string().min(1).max(256);
const path = z.string().min(1).max(8192);

/** First line of an exported comparison: which scans were compared, and when. */
export const resultHeaderSchema = z.object({
  type: z.literal('result-header'),
  format: z.string().regex(/^\d{1,4}\.\d{1,4}$/),
  app: shortText,
  comparedAt: z.iso.datetime(),
  phone: z.object({
    deviceName: shortText,
    scannedAt: z.iso.datetime(),
    complete: z.boolean(),
    partialAccess: z.boolean(),
  }),
  /** The folders searched on the computer (BR-MATCH-04). */
  searched: z
    .array(
      z.object({
        /** The drive, as the user knows it. */
        drive: shortText,
        path,
        /** Missing if the folder was never scanned. */
        scannedAt: z.iso.datetime().optional(),
        complete: z.boolean(),
      }),
    )
    .max(1000),
});
export type ResultHeader = z.infer<typeof resultHeaderSchema>;

const RESULTS = ['identical', 'probable', 'not-checked', 'not-found'] as const;

/**
 * A result that a later version adds becomes "not checked", so that an older app can still open the
 * file without claiming anything it doesn't understand (BR-REPORT-01).
 */
const knownResult = (record: unknown) => {
  if (typeof record !== 'object' || record === null) return record;
  const { result, copies, suggestions, ...rest } = record as Record<string, unknown>;
  return (RESULTS as readonly unknown[]).includes(result) || typeof result !== 'string'
    ? record
    : { ...rest, result: 'not-checked', reason: 'newer-version' };
};

/** The result for one phone file. */
export const resultSchema = z.preprocess(
  knownResult,
  z
    .object({
      type: z.literal('result'),
      volume: shortText,
      path,
      size: z.int().nonnegative(),
      /** With the size, lets the phone notice that the file changed since it was scanned. */
      modifiedAt: z.iso.datetime().optional(),
      result: z.enum(RESULTS),
      /** Why the file was not checked. */
      reason: shortText.optional(),
      copies: z
        .array(z.object({ drive: shortText, path, seenAt: z.iso.datetime() }))
        .min(1)
        .optional(),
      /** Probably other versions of the file, clearest first. Added in 1.1. */
      suggestions: z
        .array(
          z.object({
            drive: shortText,
            path,
            seenAt: z.iso.datetime(),
            size: z.int().nonnegative(),
            clues: z.array(shortText).max(20),
            /** The user said that it is, or is not, the same photo or video. */
            decision: z.enum(['same', 'different']).optional(),
          }),
        )
        .min(1)
        .max(10)
        .optional(),
    })
    .refine(({ result, copies }) => (result === 'identical') === (copies !== undefined), {
      message: 'Only identical files have copies',
    })
    .refine(({ result, reason }) => (result === 'not-checked') === (reason !== undefined), {
      message: 'Only files that were not checked have a reason',
    })
    .refine(({ result, suggestions }) => (result === 'probable') === (suggestions !== undefined), {
      message: 'Only probable matches have suggestions',
    }),
);
export type ResultRecord = z.infer<typeof resultSchema>;

/** What an app knows about a copy, besides its content. */
export interface LocatedFile extends ComputerFile {
  drive: string;
  seenAt: string;
}

/** Yields an exported comparison one line at a time. */
export function* writeResult<C extends LocatedFile>(
  header: Omit<ResultHeader, 'type' | 'format' | 'phone'> & { phone: ReportHeader },
  { matches }: Pick<Comparison<C>, 'matches'>,
): Generator<string> {
  // Parsing also leaves out the fields that don't belong in the file.
  yield line(
    resultHeaderSchema.parse({ ...header, type: 'result-header', format: FORMAT_VERSION }),
  );
  for (const match of matches) {
    const { volume, path, size, modifiedAt } = match.file;
    const record = { type: 'result', volume, path, size, modifiedAt, result: match.result };
    yield line(
      resultSchema.parse({
        ...record,
        ...(match.result === 'identical' && { copies: match.copies }),
        ...(match.result === 'probable' && {
          suggestions: match.suggestions.map(({ file, clues, decision }) => ({
            drive: file.drive,
            path: file.path,
            seenAt: file.seenAt,
            size: file.size,
            clues,
            decision,
          })),
        }),
        ...(match.result === 'not-checked' && { reason: match.doubt.reason }),
      }),
    );
  }
  yield line({ type: 'end', files: matches.length });
}

const line = (record: object) => `${JSON.stringify(record)}\n`;
