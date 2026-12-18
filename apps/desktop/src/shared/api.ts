// What the window can ask for, and what it gets back. Everything else is refused.
import { z } from 'zod';

export const RESULT_GROUPS = ['not-found', 'probable', 'identical', 'not-checked'] as const;
export type ResultGroup = (typeof RESULT_GROUPS)[number];

/** Requests answered by the scanner process, with their arguments. */
export const requestSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('getState') }),
  z.object({ type: z.literal('removeFolder'), id: z.int() }),
  z.object({ type: z.literal('start'), fromScratch: z.boolean() }),
  z.object({ type: z.literal('stop') }),
  z.object({
    type: z.literal('getRows'),
    group: z.enum(RESULT_GROUPS),
    search: z.string().max(500),
    sort: z.enum(['path', 'size', 'date']),
    offset: z.int().nonnegative(),
    limit: z.int().positive().max(500),
  }),
  z.object({ type: z.literal('getDetails'), index: z.int().nonnegative() }),
  z.object({
    type: z.literal('decide'),
    index: z.int().nonnegative(),
    suggestion: z.int().nonnegative(),
    /** Null removes the answer. */
    decision: z.enum(['same', 'different']).nullable(),
  }),
]);
export type Request = z.infer<typeof requestSchema>;

export interface PhoneReport {
  deviceName: string;
  scannedAt: string;
  files: number;
  bytes: number;
  scope: string[];
  complete: boolean;
  partialAccess: boolean;
}

export interface FolderState {
  id: number;
  /** The full path with the current letter, or the last known one. */
  path: string;
  drive: string;
  connected: boolean;
  scannedAt: number | null;
  complete: boolean;
}

export interface Progress {
  /** "details" reads dates and sizes inside photos and videos, for probable matches. */
  phase: 'listing' | 'reading' | 'details';
  /** Files listed so far, or read so far. */
  files: number;
  filesTotal: number;
  bytes: number;
  bytesTotal: number;
}

export interface Summary {
  comparedAt: number;
  /** Changes whenever the results change, including after an answer. */
  revision: number;
  totals: Record<ResultGroup, { files: number; bytes: number }>;
  /** True if every chosen folder was listed completely. */
  complete: boolean;
}

export interface State {
  report: PhoneReport | null;
  folders: FolderState[];
  progress: Progress | null;
  summary: Summary | null;
  /** Folders and files that could not be opened in the last scan. */
  problems: { count: number; examples: string[] };
  error: string | null;
}

export interface Row {
  /** Identifies the file in this comparison. */
  index: number;
  path: string;
  size: number;
  modifiedAt: string | undefined;
  /** Where the first copy is, or why the file was not checked. */
  note: string;
  copies: number;
}

export interface Rows {
  total: number;
  bytes: number;
  rows: Row[];
}

/** What both sides know about a photo or video, to compare them. */
export interface FileFacts {
  size: number;
  capturedAt?: string | undefined;
  recordedAt?: string | undefined;
  width?: number | undefined;
  height?: number | undefined;
  durationMs?: number | undefined;
}

export interface Details {
  path: string;
  size: number;
  modifiedAt: string | undefined;
  capturedAt: string | undefined;
  /** The phone file's facts, to compare with probable matches. */
  facts: FileFacts;
  result: ResultGroup;
  reason: string | null;
  /** Identical copies, probable matches, or the unread files that could be copies. */
  files: {
    path: string;
    drive: string;
    seenAt: string;
    connected: boolean;
    /** Only for probable matches. */
    probable?: { clues: string[]; decision: 'same' | 'different' | null; facts: FileFacts };
  }[];
}

/** What the window sees as `window.filetwin`. */
export interface Api {
  getState(): Promise<State>;
  onChange(listener: (state: Pick<State, 'progress'>) => void): () => void;
  /** Opens a file dialog. Returns an error message, or null. */
  chooseReport(): Promise<string | null>;
  openDroppedReport(file: File): Promise<string | null>;
  chooseFolder(): Promise<string | null>;
  removeFolder(id: number): Promise<void>;
  start(fromScratch: boolean): Promise<void>;
  stop(): Promise<void>;
  getRows(options: Omit<Extract<Request, { type: 'getRows' }>, 'type'>): Promise<Rows>;
  getDetails(index: number): Promise<Details | null>;
  /** Says whether a probable match is the same photo or video. Null removes the answer. */
  decide(index: number, suggestion: number, decision: 'same' | 'different' | null): Promise<void>;
  /** Shows a copy in Windows Explorer. Returns an error message, or null. */
  showCopy(index: number, copy: number): Promise<string | null>;
  /** Returns where the file was saved, or null if the user cancelled. */
  exportResults(kind: 'phone' | 'csv'): Promise<string | null>;
}
