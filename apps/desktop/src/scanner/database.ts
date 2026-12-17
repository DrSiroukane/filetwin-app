import { DatabaseSync, type StatementSync } from 'node:sqlite';
import type { UnreadReason } from '@filetwin/core';
import type { Drive } from './drives';
import type { ListedFile } from './files';

/** A folder the user chose. Its path has no drive letter, because that can change. */
export interface Folder {
  id: number;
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

  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL');
    const { user_version: version } = this.db.prepare('PRAGMA user_version').get() as {
      user_version: number;
    };
    if (version > MIGRATIONS.length) {
      throw new Error('This data was saved by a newer version of FileTwin. Please update the app.');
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

  folders(): Folder[] {
    const rows = this.db.prepare('SELECT * FROM folder ORDER BY id').all() as unknown as {
      id: number;
      drive_id: string;
      path: string;
      drive_label: string;
      last_letter: string;
      scanned_at: number | null;
      complete: number;
    }[];
    return rows.map((row) => ({
      id: row.id,
      driveId: row.drive_id,
      path: row.path,
      driveLabel: row.drive_label,
      lastLetter: row.last_letter,
      scannedAt: row.scanned_at,
      complete: row.complete === 1,
    }));
  }

  addFolder(drive: Drive, path: string) {
    this.db
      .prepare(
        `INSERT INTO folder (drive_id, path, drive_label, last_letter) VALUES (?, ?, ?, ?)
          ON CONFLICT DO NOTHING`,
      )
      .run(drive.id, path, drive.label, drive.letter);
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

  /** Forgets files that were not found again. Only right after the whole folder was listed. */
  removeUnseen(folder: Folder, seenAt: number) {
    this.db
      .prepare('DELETE FROM file WHERE drive_id = ? AND path >= ? AND path < ? AND seen_at <> ?')
      .run(folder.driveId, ...below(folder.path), seenAt);
  }

  forgetHashes() {
    this.db.exec('UPDATE file SET hash = NULL');
  }

  setWantedSizes(sizes: Iterable<number>) {
    const insert = this.db.prepare('INSERT INTO temp.wanted VALUES (?)');
    this.transaction(() => {
      this.db.exec('DELETE FROM temp.wanted');
      for (const size of sizes) insert.run(size);
    });
  }

  /** Files in a folder with a wanted size, in the order they are on the disk's tree. */
  candidates(folder: Folder, onlyUnhashed = false): StoredFile[] {
    const rows = this.db
      .prepare(
        `SELECT file.* FROM temp.wanted CROSS JOIN file USING (size)
          WHERE drive_id = ? AND path >= ? AND path < ?
            ${onlyUnhashed ? "AND hash IS NULL AND unread IS NOT 'cloud-only'" : ''}
          ORDER BY path`,
      )
      .all(folder.driveId, ...below(folder.path)) as unknown as {
      drive_id: string;
      path: string;
      size: number;
      modified: number;
      hash: string | null;
      unread: UnreadReason | null;
      seen_at: number;
    }[];
    return rows.map((row) => ({
      driveId: row.drive_id,
      path: row.path,
      size: row.size,
      modified: row.modified,
      hash: row.hash,
      unread: row.unread,
      seenAt: row.seen_at,
    }));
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
