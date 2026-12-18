import { z } from 'zod';

/** Version of the report format this code writes. See docs in report_format_plan. */
export const FORMAT_VERSION = '1.1';

/** Why a file has no hash. A reason added by a later minor version is read as "other". */
export const UNREAD_REASONS = [
  'original-unavailable',
  'cloud-only',
  'changed-during-read',
  'permission-denied',
  'read-error',
  'empty',
  'not-reached',
  'other',
] as const;
export type UnreadReason = (typeof UNREAD_REASONS)[number];

const isKnownReason = (value: string): value is UnreadReason =>
  (UNREAD_REASONS as readonly string[]).includes(value);

const shortText = z.string().min(1).max(256);
const path = z.string().min(1).max(8192);
const positive = z.int().positive();

export const headerSchema = z.object({
  type: z.literal('header'),
  format: z.string().regex(/^\d{1,4}\.\d{1,4}$/),
  app: shortText,
  deviceName: shortText,
  /** UTC. */
  scannedAt: z.iso.datetime(),
  hashAlgorithm: shortText,
  /** Folders that were scanned. */
  scope: z.array(path).max(1000),
  /** False if the scan stopped before the end (BR-SCAN-01). */
  complete: z.boolean(),
  /** True if the user shared only some photos (BR-SCAN-06). */
  partialAccess: z.boolean(),
});
export type ReportHeader = z.infer<typeof headerSchema>;

export const fileSchema = z
  .object({
    type: z.literal('file'),
    volume: shortText,
    /** Relative to the volume, separated by "/". */
    path,
    size: z.int().nonnegative(),
    /** UTC. */
    modifiedAt: z.iso.datetime().optional(),
    mime: shortText.optional(),
    hash: z
      .string()
      .regex(/^[0-9a-f]{32,128}$/)
      .optional(),
    unread: shortText
      .transform((value): UnreadReason => (isKnownReason(value) ? value : 'other'))
      .optional(),
    /** Local time without a zone, because cameras often don't record one. */
    capturedAt: z.iso.datetime({ local: true }).regex(/\d$/).optional(),
    /** When a video was recorded, in UTC. Added in 1.1. */
    recordedAt: z.iso.datetime().optional(),
    width: positive.optional(),
    height: positive.optional(),
    durationMs: positive.optional(),
  })
  .refine((file) => (file.hash === undefined) !== (file.unread === undefined), {
    message: 'A file needs either a hash or a reason for being unread',
  });
export type ReportFile = z.infer<typeof fileSchema>;

export const endSchema = z.object({
  type: z.literal('end'),
  files: z.int().nonnegative(),
});
