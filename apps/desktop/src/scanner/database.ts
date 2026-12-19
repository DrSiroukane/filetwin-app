import { DatabaseSync, type StatementSync } from 'node:sqlite';
import type { Decision, MediaDetails, UnreadReason } from '@filetwin/core';
import type { Place } from '../shared/api';
import type { Drive } from './drives';
import type { ListedFile } from './files';
import { MEDIA_EXTENSIONS } from './media-details';

/** A folder the user chose. Its path has no drive letter, because that can change. */
export interface Folder {
  id: number;
  place: Place;
  driveId: string;
  /** Such as "\\" or "\\Photos". */
  path: string;
  driveLabel: string;
  lastLetter: string;
  /** When its files were last listed. Null if never. */
  scannedAt: number | null;
  /** False if part of it could not be listed, or the scan stopped. */
  complete: boolean;
}

export interface StoredFile {
  driveId: string;
  path: string;
  size: number;
  modified: number;
  hash: string | null;
  unread: UnreadReason | null;
  seenAt: number;
  /** Null if not read yet, or if the file is not a photo or video. */
  details: MediaDetails | null;
}

export interface StoredDecision {
  /** See phoneFileKey in service.ts. */
  phoneFile: string;
  driveId: string;
  path: string;
  size: number;
  modified: number;
  decision: Decision;
}

interface Row {
  drive_id: string;
  path: string;
  size: number;
  modified: number;
  hash: string | null;
  unread: UnreadReason | null;
  seen_at: number;
  details_read: number;
  captured_at: string | null;
  recorded_at: string | null;
  width: number | null;
  height: number | null;
  duration_ms: number | null;
}

function toStoredFile(row: Row): StoredFile {
  const details: MediaDetails = {};
  if (row.captured_at) details.capturedAt = row.captured_at;
  if (row.recorded_at) details.recordedAt = row.recorded_at;
  if (row.width) details.width = row.width;
  if (row.height) details.height = row.height;
  if (row.duration_ms) details.durationMs = row.duration_ms;
  return {
    driveId: row.drive_id,
    path: row.path,
    size: row.size,
    modified: row.modified,
    hash: row.hash,
    unread: row.unread,
    seenAt: row.seen_at,
    details: row.details_read ? details : null,
  };
}

const MIGRATIONS = [
  `CREATE TABLE folder (
    id INTEGER PRIMARY KEY, drive_id TEXT NOT NULL, path TEXT NOT NULL, drive_label TEXT NOT NULL,
    last_letter TEXT NOT NULL, scanned_at INTEGER, complete INTEGER NOT NULL DEFAULT 0,
    UNIQUE (drive_id, path)
  ) STRICT;
  CREATE TABLE file (
    drive_id TEXT NOT NULL, path TEXT NOT NULL, size INTEGER NOT NULL, modified INTEGER NOT NULL,
    hash TEXT, unread TEXT, seen_at INTEGER NOT NULL,
    PRIMARY KEY (drive_id, path)
  ) STRICT, WITHOUT ROWID;
  CREATE INDEX file_size ON file (size)`,
  // Version 2: details for probable matches, and the user's answers about them.
  `ALTER TABLE file ADD COLUMN details_read INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE file ADD COLUMN captured_at TEXT;
  ALTER TABLE file ADD COLUMN recorded_at TEXT;
  ALTER TABLE file ADD COLUMN width INTEGER;
  ALTER TABLE file ADD COLUMN height INTEGER;
  ALTER TABLE file ADD COLUMN duration_ms INTEGER;
  CREATE INDEX file_captured ON file (captured_at) WHERE captured_at IS NOT NULL;
  CREATE INDEX file_recorded ON file (recorded_at) WHERE recorded_at IS NOT NULL;
  CREATE TABLE decision (
    phone_file TEXT NOT NULL, drive_id TEXT NOT NULL, path TEXT NOT NULL, size INTEGER NOT NULL,
    modified INTEGER NOT NULL, decision TEXT NOT NULL CHECK (decision IN ('same', 'different')),
    PRIMARY KEY (phone_file, drive_id, path)
  ) STRICT`,
  // Version 3: folders belong to a place, and settings are remembered.
  `CREATE TABLE folder_new (
    id INTEGER PRIMARY KEY, place TEXT NOT NULL CHECK (place IN ('search', 'a', 'b')),
    drive_id TEXT NOT NULL, path TEXT NOT NULL, drive_label TEXT NOT NULL,
    last_letter TEXT NOT NULL, scanned_at INTEGER, complete INTEGER NOT NULL DEFAULT 0,
    UNIQUE (place, drive_id, path)
  ) STRICT;
  INSERT INTO folder_new
    SELECT id, 'search', drive_id, path, drive_label, last_letter, scanned_at, complete FROM folder;
  DROP TABLE folder;
  ALTER TABLE folder_new RENAME TO folder;
  CREATE TABLE setting (name TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT`,
];

/** Everything below a folder sorts between "folder\" and "folder]", as "]" follows "\". */
const below = (path: string) => {
  const start = path.endsWith('\\') ? path : `${path}\\`;
  return [start, `${start.slice(0, -1)}]`] as const;
};

/** Remembers folders, files and hashes between scans. */
export class Database {
  private readonly db: DatabaseSync;
  private readonly upsert: StatementSync;
  private readonly statements = new Map<string, StatementSync>();

  /** `newerData` is the error shown if a newer FileTwin made this database. */
  constructor(path: string, newerData = 'This data was saved by a newer version of FileTwin.') {
    this.db = new DatabaseSync(path);
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL');
    const { user_version: version } = this.db.prepare('PRAGMA user_version').get() as {
      user_version: number;
    };
    if (version > MIGRATIONS.length) {
      throw new Error(newerData);
    }
    for (let i = version; i < MIGRATIONS.length; i++) {
      this.transaction(() => {
        this.db.exec(MIGRATIONS[i] as string);
        this.db.exec(`PRAGMA user_version = ${i + 1}`);
      });
    }
    this.db.exec('CREATE TEMP TABLE wanted (size INTEGER PRIMARY KEY) STRICT');
    // Keeps the hash of a file that looks unchanged (BR-SCAN-04).
    this.upsert = this.db.prepare(
      `INSERT INTO file (drive_id, path, size, modified, unread, seen_at)
        VALUES ($driveId, $path, $size, $modified, $unread, $seenAt)
        ON CONFLICT (drive_id, path) DO UPDATE SET
          hash = CASE WHEN size = $size AND modified = $modified THEN hash END,
          details_read = CASE WHEN size = $size AND modified = $modified THEN details_read ELSE 0 END,
          size = $size, modified = $modified, unread = $unread, seen_at = $seenAt`,
    );
  }

  close() {
    this.db.close();
  }

  transaction<T>(work: () => T): T {
    this.db.exec('BEGIN');
    try {
      const result = work();
      this.db.exec('COMMIT');
      return result;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  /** The folders of these places, or of all of them. */
  folders(places?: readonly Place[]): Folder[] {
    const rows = this.db.prepare('SELECT * FROM folder ORDER BY id').all() as unknown as {
      id: number;
      place: Place;
      drive_id: string;
      path: string;
      drive_label: string;
      last_letter: string;
      scanned_at: number | null;
      complete: number;
    }[];
    return rows
      .filter((row) => !places || places.includes(row.place))
      .map((row) => ({
        id: row.id,
        place: row.place,
        driveId: row.drive_id,
        path: row.path,
        driveLabel: row.drive_label,
        lastLetter: row.last_letter,
        scannedAt: row.scanned_at,
        complete: row.complete === 1,
      }));
  }

  addFolder(place: Place, drive: Drive, path: string) {
    this.db
      .prepare(
        `INSERT INTO folder (place, drive_id, path, drive_label, last_letter) VALUES (?, ?, ?, ?, ?)
          ON CONFLICT DO NOTHING`,
      )
      .run(place, drive.id, path, drive.label, drive.letter);
  }

  setting(name: string): string | undefined {
    const row = this.db.prepare('SELECT value FROM setting WHERE name = ?').get(name) as
      | { value: string }
      | undefined;
    return row?.value;
  }

  saveSetting(name: string, value: string) {
    this.db
      .prepare('INSERT INTO setting VALUES (?, ?) ON CONFLICT DO UPDATE SET value = excluded.value')
      .run(name, value);
  }

  removeFolder(id: number) {
    this.db.prepare('DELETE FROM folder WHERE id = ?').run(id);
  }

  updateDrive(drive: Drive) {
    this.db
      .prepare('UPDATE folder SET drive_label = ?, last_letter = ? WHERE drive_id = ?')
      .run(drive.label, drive.letter, drive.id);
  }

  finishListing(folder: Folder, scannedAt: number, complete: boolean) {
    this.db
      .prepare('UPDATE folder SET scanned_at = ?, complete = ? WHERE id = ?')
      .run(scannedAt, complete ? 1 : 0, folder.id);
  }

  saveListed(driveId: string, files: ListedFile[], seenAt: number) {
    this.transaction(() => {
      for (const { path, size, modified, cloudOnly } of files) {
        const unread = cloudOnly ? 'cloud-only' : null;
        this.upsert.run({ driveId, path, size, modified, unread, seenAt });
      }
    });
  }

  /**
   * Forgets files that were not found again. Only right after the whole folder was listed, except
   * the folders inside it that were left out.
   */
  removeUnseen(folder: Folder, seenAt: number, leftOut: readonly string[] = []) {
    const kept = leftOut.map(() => 'AND NOT (path >= ? AND path < ?)').join(' ');
    this.db
      .prepare(
        `DELETE FROM file WHERE drive_id = ? AND path >= ? AND path < ? AND seen_at <> ? ${kept}`,
      )
      .run(folder.driveId, ...below(folder.path), seenAt, ...leftOut.flatMap(below));
  }

  forgetHashes() {
    this.db.exec('UPDATE file SET hash = NULL, details_read = 0');
  }

  forgetAnswers() {
    this.db.exec('DELETE FROM decision');
  }

  /** As on the first start. */
  forgetEverything() {
    this.transaction(() => {
      this.db.exec(
        'DELETE FROM folder; DELETE FROM file; DELETE FROM decision; DELETE FROM setting',
      );
    });
  }

  /** Gives the space of forgotten rows back to the disk. */
  shrink() {
    this.db.exec('PRAGMA wal_checkpoint(TRUNCATE); VACUUM; PRAGMA wal_checkpoint(TRUNCATE)');
  }

  counts() {
    const files = this.db
      .prepare('SELECT count(*) AS files, count(hash) AS hashed FROM file')
      .get() as { files: number; hashed: number };
    const { answers } = this.db.prepare('SELECT count(*) AS answers FROM decision').get() as {
      answers: number;
    };
    return { ...files, answers, folders: this.folders().length };
  }

  setWantedSizes(sizes: Iterable<number>) {
    const insert = this.db.prepare('INSERT INTO temp.wanted VALUES (?)');
    this.transaction(() => {
      this.db.exec('DELETE FROM temp.wanted');
      for (const size of sizes) insert.run(size);
    });
  }

  /**
   * Files in a folder with a wanted size, in the order they are on the disk's tree. Files in a
   * left-out folder are not included.
   */
  candidates(folder: Folder, onlyUnhashed = false, leftOut: readonly string[] = []): StoredFile[] {
    return this.files(
      `SELECT file.* FROM temp.wanted CROSS JOIN file USING (size)
        WHERE drive_id = ? AND path >= ? AND path < ?
          ${onlyUnhashed ? "AND hash IS NULL AND unread IS NOT 'cloud-only'" : ''}
          ${leftOut.map(() => 'AND NOT (path >= ? AND path < ?)').join(' ')}
        ORDER BY path`,
      folder.driveId,
      ...below(folder.path),
      ...leftOut.flatMap(below),
    );
  }

  /**
   * Every file in a folder, except those in a left-out folder. They are read one at a time, because
   * a drive can hold a million.
   */
  *filesIn(folder: Folder, leftOut: readonly string[] = []): Generator<StoredFile> {
    const statement = this.prepared(
      `SELECT * FROM file WHERE drive_id = ? AND path >= ? AND path < ?
          ${leftOut.map(() => 'AND NOT (path >= ? AND path < ?)').join(' ')}
        ORDER BY path`,
    );
    const values = [folder.driveId, ...below(folder.path), ...leftOut.flatMap(below)];
    for (const row of statement.iterate(...values)) yield toStoredFile(row as unknown as Row);
  }

  /** Photos and videos in a folder whose details are not known yet. */
  needingDetails(folder: Folder): StoredFile[] {
    const media = [...MEDIA_EXTENSIONS].map((extension) => `lower(path) LIKE '%.${extension}'`);
    return this.files(
      `SELECT * FROM file WHERE drive_id = ? AND path >= ? AND path < ? AND details_read = 0
        AND unread IS NOT 'cloud-only' AND (${media.join(' OR ')}) ORDER BY path`,
      folder.driveId,
      ...below(folder.path),
    );
  }

  saveDetails({ driveId, path }: Pick<StoredFile, 'driveId' | 'path'>, details: MediaDetails) {
    this.db
      .prepare(
        `UPDATE file SET details_read = 1, captured_at = ?, recorded_at = ?, width = ?, height = ?,
          duration_ms = ? WHERE drive_id = ? AND path = ?`,
      )
      .run(
        details.capturedAt ?? null,
        details.recordedAt ?? null,
        details.width ?? null,
        details.height ?? null,
        details.durationMs ?? null,
        driveId,
        path,
      );
  }

  /** Files in a folder with a capture or recording time, which can be probable matches. */
  withTimes(folder: Folder): StoredFile[] {
    return this.files(
      `SELECT * FROM file WHERE drive_id = ? AND path >= ? AND path < ?
        AND (captured_at IS NOT NULL OR recorded_at IS NOT NULL)`,
      folder.driveId,
      ...below(folder.path),
    );
  }

  decisions(): StoredDecision[] {
    const rows = this.db.prepare('SELECT * FROM decision').all() as unknown as {
      phone_file: string;
      drive_id: string;
      path: string;
      size: number;
      modified: number;
      decision: Decision;
    }[];
    return rows.map((row) => ({
      phoneFile: row.phone_file,
      driveId: row.drive_id,
      path: row.path,
      size: row.size,
      modified: row.modified,
      decision: row.decision,
    }));
  }

  /** Null removes the answer. */
  saveDecision(answer: Omit<StoredDecision, 'decision'>, decision: Decision | null) {
    const key = [answer.phoneFile, answer.driveId, answer.path];
    if (decision === null) {
      this.db
        .prepare('DELETE FROM decision WHERE phone_file = ? AND drive_id = ? AND path = ?')
        .run(...key);
      return;
    }
    this.db
      .prepare(
        `INSERT INTO decision VALUES (?, ?, ?, ?, ?, ?)
          ON CONFLICT DO UPDATE SET size = excluded.size, modified = excluded.modified,
            decision = excluded.decision`,
      )
      .run(...key, answer.size, answer.modified, decision);
  }

  /**
   * A statement prepared once. Rows read one at a time also need it kept: once it is collected,
   * they stop.
   */
  private prepared(sql: string): StatementSync {
    let statement = this.statements.get(sql);
    if (!statement) {
      statement = this.db.prepare(sql);
      this.statements.set(sql, statement);
    }
    return statement;
  }

  private files(sql: string, ...values: (string | number)[]): StoredFile[] {
    const rows = this.db.prepare(sql).all(...values) as unknown as Row[];
    return rows.map(toStoredFile);
  }

  /** Forgets a file the user deleted. */
  removeFile(driveId: string, path: string) {
    this.db.prepare('DELETE FROM file WHERE drive_id = ? AND path = ?').run(driveId, path);
  }

  saveHash({ driveId, path }: StoredFile, hash: string) {
    this.db
      .prepare('UPDATE file SET hash = ?, unread = NULL WHERE drive_id = ? AND path = ?')
      .run(hash, driveId, path);
  }

  saveUnread({ driveId, path }: StoredFile, reason: UnreadReason) {
    this.db
      .prepare('UPDATE file SET unread = ? WHERE drive_id = ? AND path = ?')
      .run(reason, driveId, path);
  }
}
