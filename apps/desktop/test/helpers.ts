import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { type NewFile, type NewHeader, writeReport } from '@filetwin/core';

export const sha256 = (content: string | Buffer) =>
  createHash('sha256').update(content).digest('hex');

/** An empty folder with helpers to fill it, deleted by `clean`. */
export function temporaryFolder() {
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), 'filetwin-')));
  return {
    root,
    path: (name: string) => join(root, name),
    write(name: string, content: string | Buffer) {
      const path = join(root, name);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, content);
      return path;
    },
    clean: () => rmSync(root, { recursive: true, force: true, maxRetries: 5 }),
  };
}

/** A phone file with this content. */
export const phoneFile = (
  path: string,
  content: string,
  extra: Partial<NewFile> = {},
): NewFile => ({
  volume: 'external_primary',
  path,
  size: Buffer.byteLength(content),
  modifiedAt: '2026-05-02T10:11:12Z',
  hash: sha256(content),
  ...extra,
});

export function reportBytes(files: NewFile[], header: Partial<NewHeader> = {}) {
  const lines = writeReport(
    {
      app: 'mobile/test',
      deviceName: 'Test phone',
      scannedAt: '2026-12-17T18:00:00Z',
      hashAlgorithm: 'sha256',
      scope: ['DCIM'],
      complete: true,
      partialAccess: false,
      ...header,
    },
    files,
  );
  return gzipSync([...lines].join(''));
}
