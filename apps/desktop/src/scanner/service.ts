import { copyFile, mkdir, realpath, rename, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import {
  type Comparison,
  compare,
  type Match,
  type MediaDetails,
  type ReportFile,
  sizesToHash,
  type UnreadReason,
  writeResult,
} from '@filetwin/core';
import type { Details, Progress, Request, ResultGroup, Row, Rows, State } from '../shared/api';
import { explain } from '../shared/reasons';
import { separatorFor, toCsv } from './csv';
import { Database, type Folder, type StoredFile } from './database';
import type { Drive, ListDrives } from './drives';
import { hashFile, type ListedFile, listFiles, reasonFor, Stopped } from './files';
import { readMediaDetails } from './media-details';
import { type LoadedReport, loadReport } from './report';

/** A file on the computer, with what the results show about it. */
interface Copy {
  volume: string;
  /** The full path, with the last known drive letter. */
  path: string;
  /** The path without the drive letter, as it is stored. */
  stored: string;
  size: number;
  modified: number;
  modifiedAt: string;
  hash?: string;
  unread?: UnreadReason;
  details?: MediaDetails;
  drive: string;
  seenAt: string;
}

/** Identifies a phone file in the user's answers: the same path with other content is another file. */
const phoneFileKey = (file: ReportFile) =>
  `${file.volume}\n${file.path}\n${file.hash ?? file.size}`;

interface Options {
  dataFolder: string;
  appVersion: string;
  listDrives: ListDrives;
  /** Called when the state changed. With `progress` alone, only that part did. */
  onChange: (change: Pick<State, 'progress'>) => void;
}

const ALGORITHM = 'sha256';
const UPDATE_INTERVAL = 250;
const BATCH = 2000;

/** Everything the app does with files. It has no connection to Electron, so tests can use it. */
export class Service {
  private readonly database: Database;
  private readonly savedReport: string;
  private report: LoadedReport | null = null;
  private comparison: Comparison<Copy> | null = null;
  private comparedAt = 0;
  private revision = 0;
  private comparedAll = false;
  private progress: Progress | null = null;
  private problems: State['problems'] = { count: 0, examples: [] };
  private error: string | null = null;
  private running: { controller: AbortController; done: Promise<void> } | null = null;
  private sorted: { key: string; matches: number[]; bytes: number } | null = null;

  constructor(private readonly options: Options) {
    this.database = new Database(join(options.dataFolder, 'filetwin.db'));
    this.savedReport = join(options.dataFolder, 'report.filetwin.gz');
  }

  /** Loads the last report and compares it with what earlier scans found. */
  async open() {
    try {
      await stat(this.savedReport);
    } catch {
      return;
    }
    try {
      this.report = await loadReport(this.savedReport);
      if (this.database.folders().some((folder) => folder.scannedAt !== null)) {
        this.comparedAt = Date.now();
        this.compareNow();
      }
    } catch (error) {
      this.error = messageOf(error);
    }
  }

  async close() {
    this.running?.controller.abort();
    await this.running?.done;
    this.database.close();
  }

  async handle(request: Request): Promise<unknown> {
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
      case 'getRows':
        return this.getRows(request);
      case 'getDetails':
        return this.getDetails(request.index);
      case 'decide':
        return this.decide(request.index, request.suggestion, request.decision);
    }
  }

  async getState(): Promise<State> {
    const drives = await this.drives();
    const { report, comparison } = this;
    return {
      report: report && {
        deviceName: report.header.deviceName,
        scannedAt: report.header.scannedAt,
        files: report.files.length,
        bytes: report.files.reduce((sum, file) => sum + file.size, 0),
        scope: report.header.scope,
        complete: report.header.complete,
        partialAccess: report.header.partialAccess,
      },
      folders: this.database.folders().map((folder) => ({
        id: folder.id,
        path: fullPath(folder),
        drive: folder.driveLabel,
        connected: drives.has(folder.driveId),
        scannedAt: folder.scannedAt,
        complete: folder.complete,
      })),
      progress: this.progress,
      summary: comparison && {
        comparedAt: this.comparedAt,
        revision: this.revision,
        totals: comparison.totals,
        complete: this.comparedAll,
      },
      problems: this.problems,
      error: this.error,
    };
  }

  async importReport(path: string) {
    this.requireIdle();
    const report = await loadReport(path);
    // Copied only once it is known to be good. The user may delete the original.
    await mkdir(this.options.dataFolder, { recursive: true });
    const temporary = `${this.savedReport}.tmp`;
    await copyFile(path, temporary);
    await rename(temporary, this.savedReport);
    this.report = report;
    this.comparison = null;
    this.sorted = null;
    this.error = null;
    this.changed();
  }

  async addFolder(chosen: string) {
    this.requireIdle();
    // The real path has the capital letters used on the disk, so a folder has only one spelling.
    const path = (await realpath(chosen)).replace(/\\+$/, '');
    const drives = await this.drives();
    const drive = [...drives.values()].find(({ letter }) => letter === path.slice(0, 2));
    if (!drive) {
      throw new Error(
        'Choose a folder on this computer or on a USB drive. Network folders are not supported yet.',
      );
    }
    const inside = path.slice(2) || '\\';
    const existing = this.database.folders().filter((folder) => folder.driveId === drive.id);
    const container = existing.find((folder) => contains(folder.path, inside));
    if (container) {
      throw new Error(`This folder is already included in ${fullPath(container)}.`);
    }
    this.database.transaction(() => {
      // A file is never counted twice (BR-SCAN-07). Hashes of the smaller folders are kept.
      for (const folder of existing) {
        if (contains(inside, folder.path)) this.database.removeFolder(folder.id);
      }
      this.database.addFolder(drive, inside);
    });
    this.forgetComparison();
  }

  private removeFolder(id: number) {
    this.requireIdle();
    this.database.removeFolder(id);
    this.forgetComparison();
  }

  /** Results for other folders than the ones on the screen would be misleading. */
  private forgetComparison() {
    this.comparison = null;
    this.sorted = null;
    this.changed();
  }

  private start(fromScratch: boolean) {
    this.requireIdle();
    if (!this.report) throw new Error('Open a phone report first.');
    if (this.database.folders().length === 0) throw new Error('Add a folder first.');
    const controller = new AbortController();
    this.progress = { phase: 'listing', files: 0, filesTotal: 0, bytes: 0, bytesTotal: 0 };
    this.problems = { count: 0, examples: [] };
    this.error = null;
    this.comparison = null;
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
    const report = this.report as LoadedReport;
    if (fromScratch) this.database.forgetHashes();
    this.database.setWantedSizes(sizesToHash(report.files));
    try {
      await this.listAll(signal);
      await this.hashAll(signal);
      await this.readDetails(signal);
    } catch (error) {
      if (!(error instanceof Stopped)) throw error;
      // What was found so far is kept and compared. The rest becomes "not checked".
    }
    this.compareNow();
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
    for (const folder of this.database.folders()) {
      const drive = drives.get(folder.driveId);
      if (!drive) continue; // Not connected. Its last scan is used, with its date.
      this.database.updateDrive(drive);

      const root = drive.letter + folder.path;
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
      this.database.removeUnseen(folder, seenAt);
      this.database.finishListing(folder, seenAt, problems === 0);
    }
  }

  private async hashAll(signal: AbortSignal) {
    const drives = await this.drives();
    const byDrive = new Map<Drive, StoredFile[]>();
    for (const folder of this.database.folders()) {
      const drive = drives.get(folder.driveId);
      if (!drive) continue;
      const list = byDrive.get(drive) ?? [];
      byDrive.set(drive, list.concat(this.database.candidates(folder, true)));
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
   * Reads dates and sizes inside photos and videos, for probable matches. Only needed if a phone
   * file has no identical copy but has a capture or recording time, and only once per file.
   */
  private async readDetails(signal: AbortSignal) {
    this.compareNow();
    const searching = this.comparison?.matches.some(
      ({ result, file }) => result !== 'identical' && (file.capturedAt || file.recordedAt),
    );
    if (!searching) return;
    const drives = await this.drives();
    const byDrive = new Map<Drive, StoredFile[]>();
    for (const folder of this.database.folders()) {
      const drive = drives.get(folder.driveId);
      if (!drive) continue;
      byDrive.set(drive, (byDrive.get(drive) ?? []).concat(this.database.needingDetails(folder)));
    }
    const all = [...byDrive.values()].flat();
    if (all.length === 0) return;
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
  }

  private async decide(index: number, suggestion: number, decision: 'same' | 'different' | null) {
    this.requireIdle();
    const match = this.comparison?.matches[index];
    const file = match?.result === 'probable' ? match.suggestions[suggestion]?.file : undefined;
    if (!match || !file) throw new Error('This file is no longer in the results.');
    this.database.saveDecision(
      {
        phoneFile: phoneFileKey(match.file),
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

  private compareNow() {
    const report = this.report as LoadedReport;
    this.database.setWantedSizes(sizesToHash(report.files));
    const folders = this.database.folders();
    const copies = new Map<string, Copy>();
    for (const folder of folders) {
      const files = [...this.database.candidates(folder), ...this.database.withTimes(folder)];
      for (const file of files) {
        const copy: Copy = {
          volume: file.driveId,
          path: folder.lastLetter + file.path,
          stored: file.path,
          size: file.size,
          modified: file.modified,
          modifiedAt: new Date(file.modified).toISOString(),
          drive: `${folder.driveLabel} (${folder.lastLetter})`,
          seenAt: new Date(file.seenAt).toISOString(),
        };
        if (file.hash) copy.hash = file.hash;
        else if (file.unread) copy.unread = file.unread;
        if (file.details) copy.details = file.details;
        copies.set(`${file.driveId}\n${file.path}`, copy);
      }
    }
    // An answer only counts while the computer file is unchanged.
    const key = (phone: string, drive: string, path: string, size: number, modified: number) =>
      [phone, drive, path, size, modified].join('\n');
    const answers = new Map(
      this.database
        .decisions()
        .map((a) => [key(a.phoneFile, a.driveId, a.path, a.size, a.modified), a.decision]),
    );
    const decide = (phone: ReportFile, copy: Copy) =>
      answers.get(key(phoneFileKey(phone), copy.volume, copy.stored, copy.size, copy.modified));
    this.comparedAll = folders.every((folder) => folder.complete);
    this.comparison = compare(report, {
      hashAlgorithm: ALGORITHM,
      scope: folders.map(fullPath),
      complete: this.comparedAll,
      files: copies.values(),
      decide,
    });
    this.revision++;
    this.sorted = null;
  }

  private getRows({
    group,
    search,
    sort,
    offset,
    limit,
  }: Extract<Request, { type: 'getRows' }>): Rows {
    const { comparison } = this;
    if (!comparison) return { total: 0, bytes: 0, rows: [] };
    const key = JSON.stringify([group, search, sort]);
    if (this.sorted?.key !== key) {
      this.sorted = { key, ...select(comparison.matches, group, search, sort) };
    }
    const { matches, bytes } = this.sorted;
    return {
      total: matches.length,
      bytes,
      rows: matches
        .slice(offset, offset + limit)
        .map((index) => toRow(comparison.matches[index] as Match<Copy>, index)),
    };
  }

  private async getDetails(index: number): Promise<Details | null> {
    const match = this.comparison?.matches[index];
    if (!match) return null;
    const drives = await this.drives();
    return {
      path: match.file.path,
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
      reason: match.result === 'not-checked' ? explain(match.doubt) : null,
      files: filesOf(match).map(({ path, drive, seenAt, volume, size, details }, i) => ({
        path,
        drive,
        seenAt,
        connected: drives.has(volume),
        ...(match.result === 'probable' && {
          probable: {
            clues: match.suggestions[i]?.clues ?? [],
            decision: match.suggestions[i]?.decision ?? null,
            facts: { size, ...details },
          },
        }),
      })),
    };
  }

  /** The current full path of a copy, if its drive is connected. */
  async locate(index: number, copy: number): Promise<string | null> {
    const match = this.comparison?.matches[index];
    const file = match && filesOf(match)[copy];
    if (!file) return null;
    const drive = (await this.drives()).get(file.volume);
    return drive ? drive.letter + file.path.slice(2) : null;
  }

  async exportResults(kind: 'phone' | 'csv', path: string, locale: string) {
    const { report, comparison } = this;
    if (!report || !comparison) throw new Error('There is nothing to export yet.');
    if (kind === 'csv') {
      await writeFile(path, toCsv(comparison.matches, separatorFor(locale)));
      return;
    }
    const lines = writeResult(
      {
        app: `desktop/${this.options.appVersion}`,
        comparedAt: new Date(this.comparedAt).toISOString(),
        phone: report.header,
        searched: this.database.folders().map((folder) => ({
          drive: `${folder.driveLabel} (${folder.lastLetter})`,
          path: fullPath(folder),
          complete: folder.complete,
          ...(folder.scannedAt && { scannedAt: new Date(folder.scannedAt).toISOString() }),
        })),
      },
      comparison,
    );
    await writeFile(path, gzipSync([...lines].join('')));
  }

  private async drives() {
    return new Map((await this.options.listDrives()).map((drive) => [drive.id, drive]));
  }

  private requireIdle() {
    if (this.running) throw new Error('A scan is running. Stop it first.');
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

/** Both paths come from the disk itself, so their capital letters can be compared. */
const contains = (outer: string, inner: string) =>
  outer === inner || inner.startsWith(outer.endsWith('\\') ? outer : `${outer}\\`);

const filesOf = (match: Match<Copy>): Copy[] => {
  if (match.result === 'identical') return match.copies;
  if (match.result === 'probable') return match.suggestions.map(({ file }) => file);
  if (match.result === 'not-checked' && match.doubt.reason === 'computer-files-unread') {
    return match.doubt.files;
  }
  return [];
};

function toRow(match: Match<Copy>, index: number): Row {
  const { path, size, modifiedAt } = match.file;
  const copies = match.result === 'not-checked' ? [] : filesOf(match);
  const confirmed = match.result === 'probable' && match.suggestions[0]?.decision === 'same';
  const note =
    match.result === 'not-checked'
      ? explain(match.doubt)
      : match.result === 'probable'
        ? `${confirmed ? 'You said it is the same' : 'Probably'}: ${copies[0]?.path}`
        : (copies[0]?.path ?? '');
  return { index, path, size, modifiedAt, note, copies: copies.length };
}

function select(
  matches: Match<Copy>[],
  group: ResultGroup,
  search: string,
  sort: 'path' | 'size' | 'date',
) {
  const wanted = search.trim().toLowerCase();
  const selected: number[] = [];
  let bytes = 0;
  matches.forEach(({ result, file }, index) => {
    if (result !== group || !file.path.toLowerCase().includes(wanted)) return;
    selected.push(index);
    bytes += file.size;
  });
  const fileAt = (index: number) => (matches[index] as Match<Copy>).file;
  // Reports are already in order of path.
  if (sort === 'size') selected.sort((a, b) => fileAt(b).size - fileAt(a).size);
  if (sort === 'date') {
    const date = (index: number) => fileAt(index).modifiedAt ?? '';
    selected.sort((a, b) => (date(a) < date(b) ? 1 : date(a) > date(b) ? -1 : 0));
  }
  return { matches: selected, bytes };
}
