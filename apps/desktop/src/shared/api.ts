// What the window can ask for, and what it gets back. Everything else is refused.
import { FILE_KINDS, type FileKind } from '@filetwin/core';
import { LANGUAGES, type Language } from '@filetwin/i18n';
import { z } from 'zod';

export const RESULT_GROUPS = ['not-found', 'probable', 'identical', 'not-checked'] as const;
export type ResultGroup = (typeof RESULT_GROUPS)[number];

/** Phone and computer, or two places on the computer. */
export const MODES = ['phone', 'folders'] as const;
export type Mode = (typeof MODES)[number];

/** Where a folder is used: the phone mode's search, or side A or B. */
export const PLACES = ['search', 'a', 'b'] as const;
export type Place = (typeof PLACES)[number];

/** Automatic follows Windows' language (BR-UI-05). */
export const LANGUAGE_CHOICES = ['auto', ...LANGUAGES] as const;
export type LanguageChoice = (typeof LANGUAGE_CHOICES)[number];

/** Auto follows Windows (BR-UI-01). */
export const APPEARANCES = ['auto', 'light', 'dark'] as const;
export type Appearance = (typeof APPEARANCES)[number];

/** Whose files a list shows: the phone's, side A's or side B's. */
export const DIRECTIONS = ['phone', 'a', 'b'] as const;
export type Direction = (typeof DIRECTIONS)[number];

/** Requests answered by the scanner process, with their arguments. */
export const requestSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('getState') }),
  z.object({ type: z.literal('removeFolder'), id: z.int() }),
  z.object({ type: z.literal('start'), fromScratch: z.boolean() }),
  z.object({ type: z.literal('stop') }),
  z.object({ type: z.literal('setMode'), mode: z.enum(MODES) }),
  z.object({ type: z.literal('getStorage') }),
  z.object({
    type: z.literal('setKinds'),
    kinds: z.array(z.enum(FILE_KINDS)).min(1).max(FILE_KINDS.length),
  }),
  z.object({
    type: z.literal('getRows'),
    direction: z.enum(DIRECTIONS),
    group: z.enum(RESULT_GROUPS),
    search: z.string().max(500),
    sort: z.enum(['path', 'size', 'date']),
    offset: z.int().nonnegative(),
    limit: z.int().positive().max(500),
  }),
  z.object({
    type: z.literal('getFolders'),
    direction: z.enum(DIRECTIONS),
    group: z.enum(RESULT_GROUPS),
    search: z.string().max(500),
    /** "" is the top. */
    folder: z.string().max(8192),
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

/** What FileTwin keeps between searches. */
export interface Storage {
  /** The database's size on the disk. */
  bytes: number;
  folders: number;
  /** Files listed, and those of them read. */
  files: number;
  hashed: number;
  answers: number;
  report: boolean;
}

/** What Settings can forget. Each is confirmed first in a Windows dialog (BR-UI-03). */
export const CLEARINGS = ['hashes', 'answers', 'report', 'everything'] as const;
export type Clearing = (typeof CLEARINGS)[number];

/** Versions shown in Settings. */
export interface AppInfo {
  version: string;
  electron: string;
  chrome: string;
  system: string;
}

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
  place: Place;
  /** The full path with the current letter, or the last known one. */
  path: string;
  drive: string;
  connected: boolean;
  scannedAt: number | null;
  complete: boolean;
  /** Folders inside this one that are on the other side, so they are left out of this one. */
  leftOut: string[];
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

export type Totals = Record<ResultGroup, { files: number; bytes: number }>;

/** The results for one direction: the phone's files, or one side's. */
export interface DirectionSummary {
  direction: Direction;
  totals: Totals;
  /** True if every folder searched for copies was listed completely. */
  complete: boolean;
  /** The folders searched for copies. */
  searched: string[];
}

export interface Summary {
  comparedAt: number;
  /** Changes whenever the results change, including after an answer. */
  revision: number;
  /** One for the phone, or two for two places: A's files, then B's. */
  directions: DirectionSummary[];
}

export interface State {
  mode: Mode;
  /** The kinds of files checked when comparing two places. */
  kinds: FileKind[];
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
  /** The whole path, to copy: on the phone, or on this computer. */
  fullPath: string;
}

/** A folder's subfolders with their totals, and its own files (BR-UI-08). */
export interface FolderContents {
  folders: { path: string; name: string; files: number; bytes: number; hasFolders: boolean }[];
  /** At most FOLDER_FILES of them. */
  files: Row[];
  ownFiles: number;
}

/** Files shown in one folder. The search finds the others. */
export const FOLDER_FILES = 500;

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
  direction: Direction;
  path: string;
  /** For two places: where the checked file is. */
  source: { drive: string; connected: boolean } | null;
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
  /** Opens a folder dialog and adds the folder to a place. Returns an error message, or null. */
  chooseFolder(place: Place): Promise<string | null>;
  setMode(mode: Mode): Promise<void>;
  getStorage(): Promise<Storage>;
  /** Asks first. Returns true if it was done. */
  clearData(what: Clearing): Promise<boolean>;
  getAppInfo(): Promise<AppInfo>;
  /** Copies versions and counts, without any name or path (BR-PRIV-05). */
  copyTechnicalDetails(): Promise<void>;
  /** Opens the licences of Chromium, which Electron includes, in the browser. */
  openChromiumLicences(): Promise<string | null>;
  getAppearance(): Promise<Appearance>;
  /** The choice, and the language it gives. */
  getLanguage(): Promise<{ choice: LanguageChoice; language: Language }>;
  setLanguage(choice: LanguageChoice): Promise<Language>;
  setAppearance(appearance: Appearance): Promise<void>;
  setKinds(kinds: FileKind[]): Promise<void>;
  removeFolder(id: number): Promise<void>;
  start(fromScratch: boolean): Promise<void>;
  stop(): Promise<void>;
  getRows(options: Omit<Extract<Request, { type: 'getRows' }>, 'type'>): Promise<Rows>;
  getFolders(
    options: Omit<Extract<Request, { type: 'getFolders' }>, 'type'>,
  ): Promise<FolderContents>;
  getDetails(index: number): Promise<Details | null>;
  /** Says whether a probable match is the same photo or video. Null removes the answer. */
  decide(index: number, suggestion: number, decision: 'same' | 'different' | null): Promise<void>;
  /**
   * Shows a copy in Windows Explorer, or with null the checked file itself when two places are
   * compared. Returns an error message, or null.
   */
  showCopy(index: number, copy: number | null): Promise<string | null>;
  /** Returns where the file was saved, or null if the user cancelled. */
  exportResults(kind: 'phone' | 'csv'): Promise<string | null>;
  copyText(text: string): Promise<void>;
  /** Shows the last saved file in Windows Explorer. */
  showSaved(): Promise<void>;
}
