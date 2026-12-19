import { createHash } from 'node:crypto';
import { open, readdir, stat } from 'node:fs/promises';
import type { UnreadReason } from '@filetwin/core';

/** Thrown when the user stops the scan. */
export class Stopped extends Error {}

export interface ListedFile {
  path: string;
  size: number;
  modified: number;
  /** The file is not really on the disk, and opening it would download it (BR-SCAN-03). */
  cloudOnly: boolean;
}

interface ListOptions {
  /** Cloud-only files need NTFS. Other file systems may not report the space a file takes. */
  ntfs: boolean;
  /** Full paths of folders not to enter, in lower case. */
  skip?: ReadonlySet<string>;
  onFile: (file: ListedFile) => void;
  onProblem: (folder: string) => void;
  signal: AbortSignal;
}

/** Deleted files are not copies, and the second folder is always closed to apps (BR-SCAN-09). */
const SKIPPED = new Set(['$recycle.bin', 'system volume information']);

/** NTFS stores files up to about this size inside its index, where they also take no space. */
const SMALLEST_CLOUD_FILE = 1024;

/** A file's size and date now, as a scan records them, or null if it is gone. */
export async function stateOf(path: string) {
  try {
    const { size, blocks, mtimeMs } = await stat(path);
    return {
      size,
      modified: Math.trunc(mtimeMs),
      cloudOnly: blocks === 0 && size > SMALLEST_CLOUD_FILE,
    };
  } catch {
    return null;
  }
}

/**
 * True if the file takes no space on the disk, so it is only in the cloud now. Also true if it
 * can't be checked, so that nothing opens it.
 */
export async function isCloudOnly(path: string): Promise<boolean> {
  try {
    const { size, blocks } = await stat(path);
    return blocks === 0 && size > SMALLEST_CLOUD_FILE;
  } catch {
    return true;
  }
}
const PARALLEL = 32;

const codeOf = (error: unknown) => (error as NodeJS.ErrnoException).code;

/** Walks a folder without opening any file. Links and junctions are not followed (BR-SCAN-07). */
export async function listFiles(root: string, options: ListOptions): Promise<void> {
  const { ntfs, onFile, onProblem, signal, skip } = options;
  const folders = [root];
  for (let folder = folders.pop(); folder !== undefined; folder = folders.pop()) {
    if (signal.aborted) throw new Stopped();
    const prefix = folder.endsWith('\\') || folder.endsWith('/') ? folder : `${folder}\\`;
    let entries: Awaited<ReturnType<typeof readEntries>>;
    try {
      entries = await readEntries(folder);
    } catch (error) {
      // A subfolder that was deleted meanwhile is not a problem. The root itself is.
      if (codeOf(error) !== 'ENOENT' || folder === root) onProblem(folder);
      continue;
    }
    const files: string[] = [];
    for (const entry of entries) {
      if (entry.isFile()) files.push(prefix + entry.name);
      else if (entry.isDirectory() && !SKIPPED.has(entry.name.toLowerCase())) {
        const path = prefix + entry.name;
        if (!skip?.has(path.toLowerCase())) folders.push(path);
      }
    }
    for (let i = 0; i < files.length; i += PARALLEL) {
      if (signal.aborted) throw new Stopped();
      await Promise.all(
        files.slice(i, i + PARALLEL).map(async (path) => {
          try {
            const { size, blocks, mtimeMs } = await stat(path);
            const cloudOnly = ntfs && blocks === 0 && size > SMALLEST_CLOUD_FILE;
            onFile({ path, size, modified: Math.trunc(mtimeMs), cloudOnly });
          } catch (error) {
            if (codeOf(error) !== 'ENOENT') onProblem(path);
          }
        }),
      );
    }
  }
}

const readEntries = (folder: string) => readdir(folder, { withFileTypes: true });

export type HashResult = { hash: string } | { unread: UnreadReason };

/**
 * Hashes a file that should still have this size and time. If it changes meanwhile, it is tried
 * once more and then given up (BR-SCAN-05).
 */
export async function hashFile(
  path: string,
  expected: { size: number; modified: number },
  signal: AbortSignal,
  onBytes: (count: number) => void = () => {},
): Promise<HashResult> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const hash = await hashOnce(path, expected, signal, onBytes);
    if (hash) return { hash };
  }
  return { unread: 'changed-during-read' };
}

async function hashOnce(
  path: string,
  expected: { size: number; modified: number },
  signal: AbortSignal,
  onBytes: (count: number) => void,
): Promise<string | undefined> {
  const file = await open(path, 'r');
  try {
    const unchanged = async (bytes: number) => {
      const { size, mtimeMs } = await file.stat();
      return size === bytes && Math.trunc(mtimeMs) === expected.modified;
    };
    if (!(await unchanged(expected.size))) return undefined;
    const digest = createHash('sha256');
    const buffer = Buffer.allocUnsafe(1 << 20);
    let total = 0;
    while (true) {
      if (signal.aborted) throw new Stopped();
      const { bytesRead } = await file.read(buffer, 0, buffer.length, null);
      if (bytesRead === 0) break;
      digest.update(buffer.subarray(0, bytesRead));
      total += bytesRead;
      onBytes(bytesRead);
    }
    return (await unchanged(total)) && total === expected.size ? digest.digest('hex') : undefined;
  } finally {
    await file.close();
  }
}

export function reasonFor(error: unknown): UnreadReason {
  const code = codeOf(error);
  return code === 'EACCES' || code === 'EPERM' ? 'permission-denied' : 'read-error';
}
