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
  /** When the photo or video was taken, in milliseconds since 1970, or 0 if Android doesn't know. */
  taken: number[];
  ids: number[];
  videos: boolean[];
}

export interface Total {
  files: number;
  bytes: number;
}

/** A photo or video, as Android lists it. */
export interface ListedFile {
  volume: string;
  path: string;
  size: number;
  /** Seconds since 1970. */
  modified: number;
  id: number;
  isVideo: boolean;
}

export interface Overview {
  photos: Total;
  videos: Total;
  /** Of the phone's main storage. */
  storage: { total: number; free: number };
  /** The 50 folders that take most space. "" is the top folder. */
  folders: (Total & { name: string })[];
  otherFolders: number;
  /** Newest first. */
  years: (Total & { year: number })[];
  /** The 100 largest files, largest first. */
  largest: ListedFile[];
}

/** A photo or video in Android's trash. */
export interface TrashedFile {
  volume: string;
  id: number;
  isVideo: boolean;
  /** As it was before the trash, such as DCIM/Camera/IMG_1.jpg. */
  path: string;
  size: number;
  /** When Android deletes it for ever, in seconds since 1970. */
  expires: number;
}

export interface Storage {
  databaseBytes: number;
  files: number;
  hashed: number;
  resultsBytes: number;
  temporaryBytes: number;
}

export interface AppInfo {
  version: string;
  build: number;
  android: string;
  sdk: number;
  /** Such as "samsung SM-S926B". */
  device: string;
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

  /** Reads only Android's list, so it is quick. Null without access to photos and videos. */
  getOverview(): Promise<Overview | null>;
  /** Null without access to photos and videos. */
  getCurrentFiles(): Promise<CurrentFiles | null>;
  /** A small JPEG as a data address, or null if there is none. */
  getThumbnail(volume: string, id: number, isVideo: boolean): Promise<string | null>;
  showInGallery(volume: string, id: number, isVideo: boolean): void;

  /** What FileTwin keeps on the phone. Sizes in bytes. */
  getStorage(): Promise<Storage>;
  /** The next scan reads every file again. Refused while a scan runs. */
  forgetHashes(): Promise<void>;
  removeResults(): Promise<void>;
  /** Report copies made for saving or sharing. Reports in Downloads stay. */
  clearTemporaryFiles(): Promise<void>;
  getAppInfo(): AppInfo;
  notificationsEnabled(): boolean;
  openNotificationSettings(): void;

  /** The chosen language, or "auto", and the system's languages. */
  getLanguage(): { choice: string; system: string[] };
  /** "auto", "en", "fr" or "ar". Refused while a scan runs. */
  setLanguage(choice: string): void;

  /** "auto", "light" or "dark". */
  getAppearance(): string;
  setAppearance(appearance: 'auto' | 'light' | 'dark'): void;
  /**
   * Asks Android to move these files to its trash, or with false to restore them (BR-SAFE-05).
   * Android asks the user: true if they allowed it.
   */
  moveToTrash(
    volumes: string[],
    ids: number[],
    videos: boolean[],
    trashed: boolean,
  ): Promise<boolean>;
  /** Asks Android to delete these files for ever. True if the user allowed it. */
  deleteForever(volumes: string[], ids: number[], videos: boolean[]): Promise<boolean>;
  /** The photos and videos in Android's trash, soonest to go first. */
  getTrash(): Promise<TrashedFile[]>;
  /** The height of Android's navigation bar, which the app draws under. */
  getBottomInset(): number;
  /** Null until the user chooses. */
  getViewSetting(key: 'resultsView' | 'resultsSort'): string | null;
  setViewSetting(key: 'resultsView' | 'resultsSort', value: string): void;
}

export default requireNativeModule<MediaScanner>('MediaScanner');
