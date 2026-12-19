import { copyFile, mkdir, realpath, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import {
  browse,
  type Comparison,
  compare,
  compareSides,
  FILE_KINDS,
  type FileKind,
  FolderTree,
  kindOf,
  type Match,
  type MediaDetails,
  type ReportFile,
  type Side,
  sizesOnBothSides,
  sizesToHash,
  type UnreadReason,
  writeResult,
  yearsOf,
} from '@filetwin/core';
import { type Language, ltr, type Messages, messagesFor } from '@filetwin/i18n';
import {
  type Clearing,
  type Details,
  type Direction,
  FOLDER_FILES,
  type FolderContents,
  type Mode,
  type Place,
  type Progress,
  type Request,
  type RequestInput,
  type Row,
  type Rows,
  requestSchema,
  type State,
  type Storage,
  type Thumbnailable,
  type TrashPlan,
  type TrashRefusal,
} from '../shared/api';
import { driveName, explain } from '../shared/reasons';
import { separatorFor, toCsv } from './csv';
import { Database, type Folder, type StoredFile } from './database';
import type { Drive, ListDrives } from './drives';
import {
  hashFile,
  isCloudOnly,
  type ListedFile,
  listFiles,
  reasonFor,
  Stopped,
  stateOf,
} from './files';
import { MEDIA_EXTENSIONS, readMediaDetails } from './media-details';
import { type LoadedReport, loadReport } from './report';

/** A file on the computer, with what the results show about it. */
class Copy {
  readonly volume: string;
  /** The path without the drive letter, as it is stored. */
  readonly stored: string;
  readonly size: number;
  readonly modified: number;
  declare readonly hash?: string;
  declare readonly unread?: UnreadReason;
  /** Missing if not read yet. */
  declare readonly details?: MediaDetails;

  /**
   * A drive can hold a million files, so text that can be worked out is not kept for each one.
   * Its folder is shared by all its files.
   */
  constructor(
    private readonly folder: { lastLetter: string; label: string },
    file: StoredFile,
    private readonly seen: number,
  ) {
    this.volume = file.driveId;
    this.stored = file.path;
    this.size = file.size;
    this.modified = file.modified;
    const self = this as { hash?: string; unread?: UnreadReason; details?: MediaDetails };
    if (file.hash) self.hash = file.hash;
    else if (file.unread) self.unread = file.unread;
    if (file.details) self.details = file.details;
  }

  /** The full path, with the last known drive letter. */
  get path() {
    return this.folder.lastLetter + this.stored;
  }

  /** The drive's own name, and its letter. Results files keep it as Windows gives it. */
  get drive() {
    return `${this.folder.label} (${this.folder.lastLetter})`;
  }

  /** The drive's name in a language. */
  driveIn(t: Messages) {
    return `${driveName(this.folder.label, t)} (${this.folder.lastLetter})`;
  }

  get modifiedAt() {
    return new Date(this.modified).toISOString();
  }

  get seenAt() {
    return new Date(this.seen).toISOString();
  }
}

/** The results of one direction. Its matches have the numbers start, start + 1 and so on. */
interface Part {
  direction: Direction;
  start: number;
  matches: Match<Copy>[];
  totals: Comparison['totals'];
  complete: boolean;
  searched: string[];
  /** For two places: the file of each match. */
  sources?: Copy[];
  /** For two places: this side's folders. */
  roots?: string[];
}

/** A result placed in the folder tree, by its number in its direction. */
interface Placed {
  path: string;
  size: number;
  i: number;
}

/** Identifies a phone file in the user's answers: the same path with other content is another file. */
const phoneFileKey = (file: ReportFile) =>
  `${file.volume}\n${file.path}\n${file.hash ?? file.size}`;

/** Identifies a computer file in the user's answers. Any change makes it another file. */
const sideFileKey = (file: Copy) =>
  `side\n${file.volume}\n${file.stored}\n${file.size}\n${file.modified}`;

interface Options {
  dataFolder: string;
  appVersion: string;
  listDrives: ListDrives;
  /** Called when the state changed. With `progress` alone, only that part did. */
  onChange: (change: Pick<State, 'progress'>) => void;
  /** For errors, explanations and tables. English if not given. */
  language?: Language;
}

const ALGORITHM = 'sha256';
const UPDATE_INTERVAL = 250;
const BATCH = 2000;
const PLACES_OF: Record<Mode, Place[]> = { phone: ['search'], folders: ['a', 'b'] };
/** Chosen at first, as in the phone mode. */
const FIRST_KINDS: FileKind[] = ['images', 'videos'];

/** Everything the app does with files. It has no connection to Electron, so tests can use it. */
export class Service {
  private readonly database: Database;
  private readonly savedReport: string;
  private mode: Mode = 'phone';
  private kinds = new Set<FileKind>(FIRST_KINDS);
  private report: LoadedReport | null = null;
  private parts: Part[] | null = null;
  private comparedAt = 0;
  private revision = 0;
  private progress: Progress | null = null;
  private problems: State['problems'] = { count: 0, examples: [] };
  private error: string | null = null;
  private running: { controller: AbortController; done: Promise<void> } | null = null;
  private sorted: { key: string; matches: number[]; bytes: number; years: number[] } | null = null;
  private tree: { key: string; tree: FolderTree<Placed> } | null = null;
  private t: Messages;

  constructor(private readonly options: Options) {
    this.t = messagesFor(options.language ?? 'en');
    this.database = new Database(
      join(options.dataFolder, 'filetwin.db'),
      this.t.desktop.errors.newerData,
    );
    this.savedReport = join(options.dataFolder, 'report.filetwin.gz');
  }

  /** Errors, explanations and tables follow the app's language (BR-UI-05). */
  setLanguage(language: Language) {
    this.t = messagesFor(language);
  }

  /** Loads the last report and settings, and compares with what earlier scans found. */
  async open() {
    const mode = this.database.setting('mode');
    if (mode === 'phone' || mode === 'folders') this.mode = mode;
    const kinds = this.database.setting('kinds');
    if (kinds) {
      const known = (JSON.parse(kinds) as string[]).filter((kind): kind is FileKind =>
        (FILE_KINDS as readonly string[]).includes(kind),
      );
      if (known.length > 0) this.kinds = new Set(known);
    }
    try {
      await stat(this.savedReport);
      this.report = await loadReport(this.savedReport, this.t);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') this.error = messageOf(error);
    }
    this.compareIfSearched();
  }

  async close() {
    this.running?.controller.abort();
    await this.running?.done;
    this.database.close();
  }

  /** Fills in what a request may leave out, such as the filters. */
  async handle(input: RequestInput): Promise<unknown> {
    const request = requestSchema.parse(input);
    switch (request.type) {
      case 'getState':
        return this.getState();
      case 'removeFolder':
        return this.removeFolder(request.id);
      case 'start':
        return this.start(request.fromScratch);
      case 'stop':
        this.running?.controller.abort();
        return this.running?.done;
      case 'setMode':
        return this.setMode(request.mode);
      case 'setKinds':
        return this.setKinds(request.kinds);
      case 'getStorage':
        return this.storage();
      case 'getRows':
        return this.getRows(request);
      case 'getFolders':
        return this.getFolders(request);
      case 'getDetails':
        return this.getDetails(request.index);
      case 'decide':
        return this.decide(request.index, request.suggestion, request.decision);
    }
  }

  async getState(): Promise<State> {
    const drives = await this.drives();
    const { report, parts } = this;
    const folders = this.database.folders();
    return {
      mode: this.mode,
      kinds: FILE_KINDS.filter((kind) => this.kinds.has(kind)),
      report: report && {
        deviceName: report.header.deviceName,
        scannedAt: report.header.scannedAt,
        files: report.files.length,
        bytes: report.files.reduce((sum, file) => sum + file.size, 0),
        scope: report.header.scope,
        complete: report.header.complete,
        partialAccess: report.header.partialAccess,
      },
      folders: folders.map((folder) => ({
        id: folder.id,
        place: folder.place,
        path: fullPath(folder),
        drive: folder.driveLabel,
        connected: drives.has(folder.driveId),
        scannedAt: folder.scannedAt,
        complete: folder.complete,
        leftOut: leftOut(folder, folders).map((path) => folder.lastLetter + path),
      })),
      progress: this.progress,
      summary: parts && {
        comparedAt: this.comparedAt,
        revision: this.revision,
        directions: parts.map(({ direction, totals, complete, searched }) => ({
          direction,
          totals,
          complete,
          searched,
        })),
      },
      problems: this.problems,
      error: this.error,
    };
  }

  async importReport(path: string) {
    this.requireIdle();
    const report = await loadReport(path, this.t);
    // Copied only once it is known to be good. The user may delete the original.
    await mkdir(this.options.dataFolder, { recursive: true });
    const temporary = `${this.savedReport}.tmp`;
    await copyFile(path, temporary);
    await rename(temporary, this.savedReport);
    this.report = report;
    this.error = null;
    if (this.mode === 'phone') this.forgetComparison();
    else this.changed();
  }

  async addFolder(chosen: string, place: Place = 'search') {
    this.requireIdle();
    // The real path has the capital letters used on the disk, so a folder has only one spelling.
    const path = (await realpath(chosen)).replace(/\\+$/, '');
    const drives = await this.drives();
    const drive = [...drives.values()].find(({ letter }) => letter === path.slice(0, 2));
    if (!drive) {
      throw new Error(this.t.desktop.errors.network);
    }
    const inside = path.slice(2) || '\\';
    const onDrive = this.database.folders().filter((folder) => folder.driveId === drive.id);
    const existing = onDrive.filter((folder) => folder.place === place);
    const container = existing.find((folder) => contains(folder.path, inside));
    if (container) {
      throw new Error(this.t.desktop.errors.included(fullPath(container)));
    }
    // A file is never its own copy (BR-MATCH-11).
    const other = otherSide(place);
    if (other && onDrive.some((folder) => folder.place === other && folder.path === inside)) {
      throw new Error(
        this.t.desktop.errors.bothSides(this.t.common.sides[other === 'a' ? 'a' : 'b']),
      );
    }
    this.database.transaction(() => {
      // A file is never counted twice (BR-SCAN-07). Hashes of the smaller folders are kept.
      for (const folder of existing) {
        if (contains(inside, folder.path)) this.database.removeFolder(folder.id);
      }
      this.database.addFolder(place, drive, inside);
    });
    this.forgetComparison();
  }

  private removeFolder(id: number) {
    this.requireIdle();
    this.database.removeFolder(id);
    this.forgetComparison();
  }

  private setMode(mode: Mode) {
    this.requireIdle();
    if (mode === this.mode) return;
    this.database.saveSetting('mode', mode);
    this.mode = mode;
    this.problems = { count: 0, examples: [] };
    this.error = null;
    this.parts = null;
    this.sorted = null;
    this.compareIfSearched();
    this.changed();
  }

  /** Files of newly chosen kinds may need reading, so the user compares again. */
  private setKinds(kinds: FileKind[]) {
    this.requireIdle();
    this.kinds = new Set(kinds);
    this.database.saveSetting(
      'kinds',
      JSON.stringify(FILE_KINDS.filter((kind) => this.kinds.has(kind))),
    );
    if (this.mode === 'folders') this.forgetComparison();
    else this.changed();
  }

  async storage(): Promise<Storage> {
    const database = join(this.options.dataFolder, 'filetwin.db');
    let bytes = 0;
    for (const file of [database, `${database}-wal`]) {
      bytes += await stat(file).then(
        ({ size }) => size,
        () => 0,
      );
    }
    const { files, hashed, answers, folders } = this.database.counts();
    return { bytes, folders, files, hashed, answers, report: this.report !== null };
  }

  /**
   * Forgets some of FileTwin's own data. The main process asks the user first (BR-UI-03). No file
   * of the user's is touched (BR-SAFE-03).
   */
  async clear(what: Clearing) {
    this.requireIdle();
    if (what === 'hashes') {
      this.database.forgetHashes();
      this.forgetComparison();
    } else if (what === 'answers') {
      this.database.forgetAnswers();
      if (this.parts) this.compareNow();
    } else {
      await rm(this.savedReport, { force: true });
      this.report = null;
      if (what === 'everything') {
        this.database.forgetEverything();
        this.mode = 'phone';
        this.kinds = new Set(FIRST_KINDS);
        this.problems = { count: 0, examples: [] };
        this.error = null;
        this.forgetComparison();
      } else if (this.mode === 'phone') this.forgetComparison();
    }
    this.database.shrink();
    this.changed();
  }

  /** For reporting a problem: settings and counts, never a name or a path (BR-PRIV-05). */
  async technicalDetails() {
    const { files, hashed, answers, folders } = this.database.counts();
    const sides = this.database.folders();
    const connected = await this.drives();
    return [
      `Mode: ${this.mode}`,
      `Kinds: ${[...this.kinds].join(', ')}`,
      `Folders: ${folders} (${sides.filter((folder) => connected.has(folder.driveId)).length} connected)`,
      `Files known: ${files}, read: ${hashed}`,
      `Answers: ${answers}`,
      `Phone report: ${this.report ? `${this.report.files.length} files, format ${this.report.header.format}` : 'none'}`,
      `Results: ${this.parts ? this.parts.map((part) => `${part.direction} ${part.matches.length}`).join(', ') : 'none'}`,
    ].join('\n');
  }

  /** Results for other folders than the ones on the screen would be misleading. */
  private forgetComparison() {
    this.parts = null;
    this.sorted = null;
    this.changed();
  }

  /** Shows what earlier searches found, if there is enough to compare. */
  private compareIfSearched() {
    const searched = (place: Place) =>
      this.database.folders([place]).some((folder) => folder.scannedAt !== null);
    const ready =
      this.mode === 'phone'
        ? this.report !== null && searched('search')
        : searched('a') && searched('b');
    if (!ready) return;
    try {
      this.comparedAt = Date.now();
      this.compareNow();
    } catch (error) {
      this.error = messageOf(error);
    }
  }

  private start(fromScratch: boolean) {
    this.requireIdle();
    if (this.mode === 'phone') {
      if (!this.report) throw new Error(this.t.desktop.errors.openReport);
      if (this.folders().length === 0) throw new Error(this.t.desktop.errors.addFolder);
    } else {
      const folders = this.folders();
      for (const side of ['a', 'b'] as const) {
        if (!folders.some((folder) => folder.place === side)) {
          throw new Error(this.t.desktop.errors.addToSide(this.t.common.sides[side]));
        }
      }
    }
    const controller = new AbortController();
    this.progress = { phase: 'listing', files: 0, filesTotal: 0, bytes: 0, bytesTotal: 0 };
    this.problems = { count: 0, examples: [] };
    this.error = null;
    this.parts = null;
    this.sorted = null;
    const done = this.run(fromScratch, controller.signal)
      .catch((error) => {
        this.error = messageOf(error);
      })
      .finally(() => {
        this.progress = null;
        this.running = null;
        this.changed();
      });
    this.running = { controller, done };
    this.changed();
  }

  /** Waits for a running scan. */
  async finished() {
    await this.running?.done;
  }

  private async run(fromScratch: boolean, signal: AbortSignal) {
    this.comparedAt = Date.now();
    if (fromScratch) this.database.forgetHashes();
    try {
      await this.listAll(signal);
      this.chooseSizes();
      await this.hashAll(signal);
      this.compareNow();
      // Without new details, the comparison above is already the result.
      if ((await this.readDetails(signal)) === 0) return;
    } catch (error) {
      if (!(error instanceof Stopped)) throw error;
      // What was found so far is kept and compared. The rest becomes "not checked".
    }
    this.compareNow();
  }

  /** The folders of the current mode. */
  private folders() {
    return this.database.folders(PLACES_OF[this.mode]);
  }

  private async listAll(signal: AbortSignal) {
    const drives = await this.drives();
    const progress = this.track({
      phase: 'listing',
      files: 0,
      filesTotal: 0,
      bytes: 0,
      bytesTotal: 0,
    });
    const folders = this.folders();
    for (const folder of folders) {
      const drive = drives.get(folder.driveId);
      if (!drive) continue; // Not connected. Its last scan is used, with its date.
      this.database.updateDrive(drive);

      const root = drive.letter + folder.path;
      const skipped = leftOut(folder, folders);
      const seenAt = Date.now();
      let problems = 0;
      let batch: ListedFile[] = [];
      const save = () => {
        this.database.saveListed(folder.driveId, batch, seenAt);
        batch = [];
      };
      // Until the end, the folder counts as incomplete.
      this.database.finishListing(folder, seenAt, false);
      await listFiles(root, {
        ntfs: drive.fileSystem === 'NTFS',
        skip: new Set(skipped.map((path) => (drive.letter + path).toLowerCase())),
        signal,
        onFile: (file) => {
          batch.push({ ...file, path: file.path.slice(2) });
          if (batch.length >= BATCH) save();
          progress.add(1, 0);
        },
        onProblem: (path) => {
          problems++;
          this.addProblem(path);
        },
      });
      save();
      // After unplugging a drive, its folders look empty. What was found before is then kept.
      if (!(await this.isConnected(drive, root))) {
        this.addProblem(root);
        continue;
      }
      this.database.removeUnseen(folder, seenAt, skipped);
      this.database.finishListing(folder, seenAt, problems === 0);
    }
  }

  /** Remembers which sizes are worth reading (BR-SCAN-08, BR-SCAN-10). */
  private chooseSizes() {
    if (this.mode === 'phone') {
      this.database.setWantedSizes(sizesToHash((this.report as LoadedReport).files));
      return;
    }
    // Only sizes and names are needed, so no file is kept in memory.
    const checked = (file: StoredFile) => this.kinds.has(kindOf(file.path));
    const sizes = sizesOnBothSides(this.storedFiles('a'), this.storedFiles('b'), checked);
    this.database.setWantedSizes(sizes);
  }

  /** A side's files, read one at a time, without the folders of the other side. */
  private *storedFiles(place: Place): Generator<StoredFile> {
    const folders = this.folders();
    for (const folder of folders) {
      if (folder.place === place) yield* this.database.filesIn(folder, leftOut(folder, folders));
    }
  }

  private readonly checked = (file: Copy) => this.kinds.has(kindOf(file.stored));

  private async hashAll(signal: AbortSignal) {
    const drives = await this.drives();
    const byDrive = new Map<Drive, StoredFile[]>();
    const folders = this.folders();
    for (const folder of folders) {
      const drive = drives.get(folder.driveId);
      if (!drive) continue;
      const list = byDrive.get(drive) ?? [];
      const files = this.database.candidates(folder, true, leftOut(folder, folders));
      byDrive.set(drive, list.concat(files));
    }
    const all = [...byDrive.values()].flat();
    const progress = this.track({
      phase: 'reading',
      files: 0,
      filesTotal: all.length,
      bytes: 0,
      bytesTotal: all.reduce((sum, file) => sum + file.size, 0),
    });

    // One file at a time on each drive, because mechanical drives are slow at anything else.
    const results = await Promise.allSettled(
      [...byDrive].map(async ([drive, files]) => {
        for (const file of files) {
          if (signal.aborted) throw new Stopped();
          const path = drive.letter + file.path;
          let read = 0;
          try {
            const result = await hashFile(path, file, signal, (count) => {
              read += count;
              progress.add(0, count);
            });
            if ('hash' in result) this.database.saveHash(file, result.hash);
            else this.database.saveUnread(file, result.unread);
          } catch (error) {
            if (error instanceof Stopped) throw error;
            this.database.saveUnread(file, reasonFor(error));
            this.addProblem(path);
            if (!(await this.isConnected(drive, `${drive.letter}\\`))) return;
          }
          progress.add(1, file.size - read);
        }
      }),
    );
    for (const result of results) if (result.status === 'rejected') throw result.reason;
  }

  /**
   * Reads dates and sizes inside photos and videos, for probable matches, once per file. With a
   * phone, only if a phone file has no identical copy but has a capture or recording time. With two
   * places, only for photos and videos without an identical copy on the other side. Needs the
   * comparison made just before, and returns how many files it read.
   */
  private async readDetails(signal: AbortSignal): Promise<number> {
    const parts = this.parts ?? [];
    const wanted: { driveId: string; path: string }[] = [];
    if (this.mode === 'phone') {
      const searching = parts[0]?.matches.some(
        ({ result, file }) => result !== 'identical' && (file.capturedAt || file.recordedAt),
      );
      if (!searching) return 0;
      for (const folder of this.folders()) wanted.push(...this.database.needingDetails(folder));
    } else {
      for (const { matches, sources = [] } of parts) {
        matches.forEach(({ result }, i) => {
          const file = sources[i];
          if (result === 'identical' || !file || file.details || file.unread === 'cloud-only') {
            return;
          }
          if (isMedia(file.stored)) wanted.push({ driveId: file.volume, path: file.stored });
        });
      }
    }
    const drives = await this.drives();
    const byDrive = new Map<Drive, { driveId: string; path: string }[]>();
    for (const file of wanted) {
      const drive = drives.get(file.driveId);
      if (!drive) continue;
      const list = byDrive.get(drive);
      if (list) list.push(file);
      else byDrive.set(drive, [file]);
    }
    const all = [...byDrive.values()].flat();
    if (all.length === 0) return 0;
    const progress = this.track({
      phase: 'details',
      files: 0,
      filesTotal: all.length,
      bytes: 0,
      bytesTotal: 0,
    });
    // One file at a time on each drive, as for hashing.
    const results = await Promise.allSettled(
      [...byDrive].map(async ([drive, files]) => {
        for (const file of files) {
          if (signal.aborted) throw new Stopped();
          // A file that can't be read gives no details. It is not a problem worth reporting.
          this.database.saveDetails(file, await readMediaDetails(drive.letter + file.path));
          progress.add(1, 0);
        }
      }),
    );
    for (const result of results) if (result.status === 'rejected') throw result.reason;
    return all.length;
  }

  private async decide(index: number, suggestion: number, decision: 'same' | 'different' | null) {
    this.requireIdle();
    const found = this.matchAt(index);
    const match = found?.match;
    const file = match?.result === 'probable' ? match.suggestions[suggestion]?.file : undefined;
    if (!found || !match || !file) throw new Error(this.t.desktop.errors.gone);
    this.database.saveDecision(
      {
        phoneFile: found.source ? sideFileKey(found.source) : phoneFileKey(match.file),
        driveId: file.volume,
        path: file.stored,
        size: file.size,
        modified: file.modified,
      },
      decision,
    );
    // The same comparison, so the screen keeps its place.
    this.compareNow();
  }

  private async isConnected(drive: Drive, path: string) {
    try {
      await stat(path);
      return (await this.drives()).get(drive.id)?.letter === drive.letter;
    } catch {
      return false;
    }
  }

  /** The user's answers. An answer only counts while the computer file is unchanged. */
  private answers() {
    const key = (owner: string, drive: string, path: string, size: number, modified: number) =>
      [owner, drive, path, size, modified].join('\n');
    const answers = new Map(
      this.database
        .decisions()
        .map((a) => [key(a.phoneFile, a.driveId, a.path, a.size, a.modified), a.decision]),
    );
    return (owner: string, copy: Copy) =>
      answers.get(key(owner, copy.volume, copy.stored, copy.size, copy.modified));
  }

  private compareNow() {
    // The old results would otherwise stay in memory while the new ones are made.
    this.parts = null;
    this.sorted = null;
    if (this.mode === 'phone') this.comparePhone();
    else this.compareFolders();
    this.revision++;
    this.sorted = null;
  }

  private comparePhone() {
    const report = this.report as LoadedReport;
    this.database.setWantedSizes(sizesToHash(report.files));
    const folders = this.folders();
    const copies = new Map<string, Copy>();
    for (const folder of folders) {
      const files = [...this.database.candidates(folder), ...this.database.withTimes(folder)];
      const toCopy = copiesOf(folder);
      for (const file of files) copies.set(`${file.driveId}\n${file.path}`, toCopy(file));
    }
    const answer = this.answers();
    const complete = folders.every((folder) => folder.complete);
    const scope = folders.map(fullPath);
    const comparison = compare(report, {
      hashAlgorithm: ALGORITHM,
      scope,
      complete,
      files: copies.values(),
      decide: (phone, copy) => answer(phoneFileKey(phone), copy),
    });
    const { matches, totals } = comparison;
    this.parts = [{ direction: 'phone', start: 0, matches, totals, complete, searched: scope }];
  }

  /** Each side's files, without the folders that belong to the other side (BR-MATCH-11). */
  private sides(): { a: Side<Copy>; b: Side<Copy> } {
    const folders = this.folders();
    const side = (place: Place): Side<Copy> => {
      const mine = folders.filter((folder) => folder.place === place);
      const files: Copy[] = [];
      for (const folder of mine) {
        const toCopy = copiesOf(folder);
        for (const file of this.database.filesIn(folder, leftOut(folder, folders))) {
          files.push(toCopy(file));
        }
      }
      return {
        files,
        scope: mine.map(fullPath),
        complete: mine.every((folder) => folder.complete),
      };
    };
    return { a: side('a'), b: side('b') };
  }

  private compareFolders() {
    const sides = this.sides();
    const answer = this.answers();
    const { a, b } = compareSides(sides.a, sides.b, {
      hashAlgorithm: ALGORITHM,
      checked: this.checked,
      decide: (source, copy) => answer(sideFileKey(source), copy),
    });
    const part = (direction: 'a' | 'b', start: number, other: Side<Copy>): Part => {
      const { matches, totals, sources } = direction === 'a' ? a : b;
      const searched = [...other.scope];
      const roots = [...(direction === 'a' ? sides.a : sides.b).scope];
      const complete = other.complete;
      return { direction, start, matches, totals, complete, searched, sources, roots };
    };
    this.parts = [part('a', 0, sides.b), part('b', a.matches.length, sides.a)];
  }

  /** The match with this number, and its file if it is on the computer. */
  private matchAt(index: number) {
    const part = this.parts?.find(
      ({ start, matches }) => index >= start && index < start + matches.length,
    );
    if (!part) return undefined;
    const match = part.matches[index - part.start] as Match<Copy>;
    return { part, match, source: part.sources?.[index - part.start] };
  }

  private getRows({ offset, limit, ...wanted }: Extract<Request, { type: 'getRows' }>): Rows {
    const part = this.parts?.find((candidate) => candidate.direction === wanted.direction);
    if (!part) return { total: 0, bytes: 0, rows: [], years: [] };
    const key = JSON.stringify([this.revision, wanted]);
    if (this.sorted?.key !== key) {
      this.sorted = { key, ...select(part.matches, wanted) };
    }
    const { matches, bytes, years } = this.sorted;
    return {
      total: matches.length,
      bytes,
      years,
      rows: matches
        .slice(offset, offset + limit)
        .map((i) => toRow(part.matches[i] as Match<Copy>, part.start + i, this.mode, part, this.t)),
    };
  }

  /** One folder of the results' tree. The tree is made once for a group and a search. */
  private getFolders({
    folder,
    ...wanted
  }: Extract<Request, { type: 'getFolders' }>): FolderContents {
    const part = this.parts?.find((candidate) => candidate.direction === wanted.direction);
    if (!part) return { folders: [], files: [], ownFiles: 0 };
    const key = JSON.stringify([this.revision, wanted]);
    if (this.tree?.key !== key) {
      const { matches } = select(part.matches, { ...wanted, sort: 'folder', reversed: false });
      const placed = matches.map((i) => {
        const match = part.matches[i] as Match<Copy>;
        // As the list shows them: from the side's folder, or as on the phone.
        return { path: fromFolder(match.file.path, part.roots), size: match.file.size, i };
      });
      this.tree = { key, tree: new FolderTree(placed, part.roots ? '\\' : '/') };
    }
    const { folders, files, ownFiles } = this.tree.tree.contents(folder, FOLDER_FILES);
    return {
      folders,
      files: files.map(({ i }) =>
        toRow(part.matches[i] as Match<Copy>, part.start + i, this.mode, part, this.t),
      ),
      ownFiles,
    };
  }

  private async getDetails(index: number): Promise<Details | null> {
    const found = this.matchAt(index);
    if (!found) return null;
    const { match, part, source } = found;
    const drives = await this.drives();
    return {
      direction: part.direction,
      path: match.file.path,
      source: source ? { drive: source.drive, connected: drives.has(source.volume) } : null,
      size: match.file.size,
      modifiedAt: match.file.modifiedAt,
      capturedAt: match.file.capturedAt,
      facts: {
        size: match.file.size,
        capturedAt: match.file.capturedAt,
        recordedAt: match.file.recordedAt,
        width: match.file.width,
        height: match.file.height,
        durationMs: match.file.durationMs,
      },
      result: match.result,
      reason: match.result === 'not-checked' ? explain(match.doubt, this.mode, this.t) : null,
      files: filesOf(match).map((file, i) => ({
        path: file.path,
        drive: file.driveIn(this.t),
        seenAt: file.seenAt,
        connected: drives.has(file.volume),
        ...(match.result === 'probable' && {
          probable: {
            clues: match.suggestions[i]?.clues ?? [],
            decision: match.suggestions[i]?.decision ?? null,
            facts: { size: file.size, ...file.details },
          },
        }),
      })),
    };
  }

  /**
   * The current full path of a copy, or with null of the checked file itself, if its drive is
   * connected.
   */
  async locate(index: number, copy: number | null): Promise<string | null> {
    const found = this.matchAt(index);
    const file = copy === null ? found?.source : found && filesOf(found.match)[copy];
    if (!file) return null;
    const drive = (await this.drives()).get(file.volume);
    return drive ? drive.letter + file.stored : null;
  }

  /**
   * The full path of a checked file, to make a picture of it, if its drive is connected. Never a
   * file that is only in the cloud now, as opening it would download it (BR-SCAN-03).
   */
  async thumbnailPath(index: number): Promise<Thumbnailable> {
    const source = this.matchAt(index)?.source;
    if (!source) return null;
    if (source.unread === 'cloud-only') return { cloudOnly: true };
    const drive = (await this.drives()).get(source.volume);
    if (!drive) return null;
    const path = drive.letter + source.stored;
    return (await isCloudOnly(path)) ? { cloudOnly: true } : { path };
  }

  /**
   * Which of these files of two places may go to the Recycle Bin, checked just now: identical,
   * unchanged since the comparison, on a drive with a Recycle Bin, on the disk rather than only in
   * the cloud, and with an identical copy still there (BR-SAFE-04, BR-SAFE-05).
   */
  async trashPlan(indexes: readonly number[]): Promise<TrashPlan> {
    const drives = await this.drives();
    const plan: TrashPlan = {
      files: [],
      refused: [],
      copyDrives: [],
      oldestSeenAt: null,
      comparedAt: this.comparedAt,
    };
    const copyDrives = new Set<string>();
    for (const index of new Set(indexes)) {
      const found = this.matchAt(index);
      const source = found?.source;
      const refuse = (reason: TrashRefusal) =>
        plan.refused.push({ path: source?.path ?? '', reason });
      if (this.mode !== 'folders' || !found || !source || found.match.result !== 'identical') {
        refuse('not-identical');
        continue;
      }
      const drive = drives.get(source.volume);
      if (!drive) {
        refuse('not-connected');
        continue;
      }
      if (drive.removable) {
        refuse('no-recycle-bin');
        continue;
      }
      const path = drive.letter + source.stored;
      const now = await stateOf(path);
      if (now?.cloudOnly) {
        refuse('cloud-only');
        continue;
      }
      if (!now || now.size !== source.size || now.modified !== source.modified) {
        refuse('changed');
        continue;
      }
      let copy: Copy | undefined;
      for (const candidate of found.match.copies) {
        const where = drives.get(candidate.volume);
        const there = where && (await stateOf(where.letter + candidate.stored));
        if (there && there.size === candidate.size && there.modified === candidate.modified) {
          copy = candidate;
          break;
        }
      }
      if (!copy) {
        refuse('copy-gone');
        continue;
      }
      copyDrives.add(copy.driveIn(this.t));
      if (plan.oldestSeenAt === null || copy.seenAt < plan.oldestSeenAt) {
        plan.oldestSeenAt = copy.seenAt;
      }
      plan.files.push({ index, path, size: source.size });
    }
    plan.copyDrives = [...copyDrives];
    return plan;
  }

  /** Forgets the files that the user moved to the Recycle Bin, and shows the results without them. */
  async forgetDeleted(indexes: readonly number[]) {
    let forgotten = 0;
    for (const index of indexes) {
      const source = this.matchAt(index)?.source;
      if (!source) continue;
      const drive = (await this.drives()).get(source.volume);
      // Only a file that is really gone.
      if (!drive || (await stateOf(drive.letter + source.stored))) continue;
      this.database.removeFile(source.volume, source.stored);
      forgotten++;
    }
    if (forgotten > 0) this.compareNow();
    return forgotten;
  }

  async exportResults(kind: 'phone' | 'csv', path: string, locale: string) {
    const { report, parts } = this;
    if (!parts) throw new Error(this.t.desktop.errors.nothingToExport);
    if (kind === 'csv') {
      const csvParts = parts.map(({ direction, matches }) => ({
        ...(direction !== 'phone' && { side: direction === 'a' ? ('A' as const) : ('B' as const) }),
        matches,
      }));
      await writeFile(path, toCsv(csvParts, separatorFor(locale), this.mode, this.t));
      return;
    }
    const [part] = parts;
    if (this.mode !== 'phone' || !report || !part) {
      throw new Error(this.t.desktop.errors.onlyPhone);
    }
    const lines = writeResult(
      {
        app: `desktop/${this.options.appVersion}`,
        comparedAt: new Date(this.comparedAt).toISOString(),
        phone: report.header,
        searched: this.folders().map((folder) => ({
          drive: `${folder.driveLabel} (${folder.lastLetter})`,
          path: fullPath(folder),
          complete: folder.complete,
          ...(folder.scannedAt && { scannedAt: new Date(folder.scannedAt).toISOString() }),
        })),
      },
      { matches: part.matches },
    );
    await writeFile(path, gzipSync([...lines].join('')));
  }

  private async drives() {
    return new Map((await this.options.listDrives()).map((drive) => [drive.id, drive]));
  }

  private requireIdle() {
    if (this.running) throw new Error(this.t.desktop.errors.running);
  }

  private addProblem(path: string) {
    this.problems.count++;
    if (this.problems.examples.length < 20) this.problems.examples.push(path);
  }

  private track(progress: Progress) {
    this.progress = progress;
    this.options.onChange({ progress });
    let lastUpdate = Date.now();
    return {
      add: (files: number, bytes: number) => {
        progress.files += files;
        progress.bytes += bytes;
        if (Date.now() - lastUpdate < UPDATE_INTERVAL) return;
        lastUpdate = Date.now();
        this.options.onChange({ progress: { ...progress } });
      },
    };
  }

  private changed() {
    this.options.onChange({ progress: null });
  }
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

const fullPath = (folder: Folder) => folder.lastLetter + folder.path;

const otherSide = (place: Place): Place | null =>
  place === 'a' ? 'b' : place === 'b' ? 'a' : null;

/** Both paths come from the disk itself, so their capital letters can be compared. */
const contains = (outer: string, inner: string) =>
  outer === inner || inner.startsWith(outer.endsWith('\\') ? outer : `${outer}\\`);

/**
 * Folders of the other side inside this one, which belong only to the other side (BR-MATCH-11).
 * Paths without the drive letter.
 */
function leftOut(folder: Folder, folders: readonly Folder[]): string[] {
  const other = otherSide(folder.place);
  return folders
    .filter(
      (candidate) =>
        candidate.place === other &&
        candidate.driveId === folder.driveId &&
        candidate.path !== folder.path &&
        contains(folder.path, candidate.path),
    )
    .map((candidate) => candidate.path);
}

const isMedia = (path: string) =>
  MEDIA_EXTENSIONS.has(path.slice(path.lastIndexOf('.') + 1).toLowerCase());

/** Makes the files of one folder, which share what they know about it. */
function copiesOf(folder: Folder) {
  const shared = { lastLetter: folder.lastLetter, label: folder.driveLabel };
  return (file: StoredFile) => new Copy(shared, file, file.seenAt);
}

const filesOf = (match: Match<Copy>): Copy[] => {
  if (match.result === 'identical') return match.copies;
  if (match.result === 'probable') return match.suggestions.map(({ file }) => file);
  if (match.result === 'not-checked' && match.doubt.reason === 'computer-files-unread') {
    return match.doubt.files;
  }
  return [];
};

/**
 * A path from the folder that holds it, such as "Photos\2026\a.jpg" for "D:\Backup\Photos". A list
 * of long paths that all start the same way is hard to read. The details still show the full path.
 */
export function fromFolder(path: string, roots: readonly string[] = []): string {
  const lower = path.toLowerCase();
  for (const root of roots) {
    const base = root.endsWith('\\') ? root : `${root}\\`;
    if (!lower.startsWith(base.toLowerCase())) continue;
    // A drive keeps its letter: "E:\Photos\a.jpg".
    return root.endsWith('\\') ? path : path.slice(root.lastIndexOf('\\') + 1);
  }
  return path;
}

function toRow(match: Match<Copy>, index: number, mode: Mode, part: Part, t: Messages): Row {
  const { size, modifiedAt } = match.file;
  const path = fromFolder(match.file.path, part.roots);
  const copies = match.result === 'not-checked' ? [] : filesOf(match);
  const first =
    copies[0] && (part.roots ? fromFolder(copies[0].path, part.searched) : copies[0].path);
  const confirmed = match.result === 'probable' && match.suggestions[0]?.decision === 'same';
  const notes = t.desktop.notes;
  const note =
    match.result === 'not-checked'
      ? explain(match.doubt, mode, t)
      : match.result === 'probable'
        ? (confirmed ? notes.saidSame : notes.probably)(first ?? '')
        : first
          ? ltr(first)
          : '';
  const fullPath = match.file.path;
  return { index, path, size, modifiedAt, note, copies: copies.length, fullPath };
}

type Wanted = Omit<Extract<Request, { type: 'getRows' }>, 'type' | 'offset' | 'limit'>;

const timeOf = (match: Match<Copy>) =>
  match.file.modifiedAt === undefined ? undefined : Date.parse(match.file.modifiedAt);

/** A group's files, searched, filtered and sorted, with the years to filter by. */
function select(matches: Match<Copy>[], wanted: Wanted) {
  const { group, search, sort, reversed, kinds, year } = wanted;
  const inGroup: number[] = [];
  matches.forEach(({ result }, index) => {
    if (result === group) inGroup.push(index);
  });
  const at = (index: number) => matches[index] as Match<Copy>;
  const selected = browse(
    inGroup,
    (index) => ({ path: at(index).file.path, size: at(index).file.size, time: timeOf(at(index)) }),
    { search, sort, reversed, kinds, year },
  );
  const bytes = selected.reduce((total, index) => total + at(index).file.size, 0);
  return { matches: selected, bytes, years: yearsOf(inGroup, (index) => timeOf(at(index))) };
}
