import { NativeModule, requireNativeModule } from 'expo';

export interface Progress {
  /** "cooling" means waiting because the phone is too hot. */
  phase: 'listing' | 'reading' | 'cooling';
  filesDone: number;
  filesTotal: number;
  bytesDone: number;
  bytesTotal: number;
}

export interface Total {
  kind: 'photo' | 'video';
  /** "hashed", "pending", or the reason a file could not be read. */
  state: string;
  files: number;
  bytes: number;
}

export interface Status {
  mediaAccess: 'full' | 'partial' | 'none';
  locationAccess: boolean;
  /** Null when no scan is running. */
  progress: Progress | null;
  failure: string | null;
  /** Why the last scan ended early. Null if it didn't, or if the app was closed since. */
  stopReason: 'user' | 'low-battery' | 'time-limit' | null;
  totals: Total[];
  lastScan: { startedAt: number; complete: boolean; partialAccess: boolean } | null;
}

/** The phone's photos and videos now, as lists of the same length. */
export interface CurrentFiles {
  volumes: string[];
  paths: string[];
  sizes: number[];
  /** Seconds since 1970. */
  modified: number[];
  ids: number[];
  videos: boolean[];
}

declare class MediaScanner extends NativeModule<{
  change(event: Pick<Status, 'progress'>): void;
}> {
  getStatus(): Promise<Status>;
  /** Continues from the last scan, or reads every file again if `fromScratch`. */
  start(fromScratch: boolean): Promise<void>;
  stop(): void;
  /** Returns the address of a report in the app's private storage. */
  createReport(appVersion: string): Promise<string>;
  /** Returns where the report was saved, such as Download/FileTwin/name. */
  saveToDownloads(uri: string): Promise<string>;

  hasResults(): boolean;
  /** Stores a results file as a candidate, which must be read before it is kept. */
  importResults(uri: string): Promise<void>;
  openResults(isCandidate: boolean): Promise<void>;
  /** The next piece of the open results, or null at the end. */
  readResults(): Promise<string | null>;
  keepResults(): Promise<void>;
  discardResults(): Promise<void>;
  /** The address of a file that another app opened or shared with this one, only once. */
  takeSharedFile(): string | null;

  /** Null without access to photos and videos. */
  getCurrentFiles(): Promise<CurrentFiles | null>;
  /** A small JPEG as a data address, or null if there is none. */
  getThumbnail(volume: string, id: number, isVideo: boolean): Promise<string | null>;
  showInGallery(volume: string, id: number, isVideo: boolean): void;
}

export default requireNativeModule<MediaScanner>('MediaScanner');
