// Compares a phone report with folders on this computer, until the desktop app exists.
//   pnpm compare <report.filetwin.gz> <folder> [more folders]
// Files are only read. Folders that OneDrive or similar tools manage are better avoided for now.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { opendir, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { createGunzip } from 'node:zlib';
import {
  type ComputerFile,
  compare,
  type ReportFile,
  ReportReader,
  sizesToHash,
} from '@filetwin/core';

async function readReport(path: string) {
  const files: ReportFile[] = [];
  const reader = new ReportReader((file) => files.push(file));
  const decoder = new TextDecoder('utf-8', { fatal: true });
  await pipeline(createReadStream(path), createGunzip(), async (pieces) => {
    for await (const piece of pieces)
      reader.push(decoder.decode(piece as Buffer, { stream: true }));
  });
  reader.push(decoder.decode());
  return { header: reader.finish(), files };
}

async function sha256(path: string) {
  const hash = createHash('sha256');
  await pipeline(createReadStream(path, { highWaterMark: 1 << 20 }), hash);
  return hash.digest('hex');
}

async function scan(folders: string[], sizes: Set<number>) {
  const files = new Map<string, ComputerFile>();
  let complete = true;

  async function visit(folder: string): Promise<void> {
    try {
      for await (const entry of await opendir(folder)) {
        const path = resolve(folder, entry.name);
        // Links and junctions are neither, so they are not followed (BR-SCAN-07).
        if (entry.isDirectory()) await visit(path);
        else if (entry.isFile() && !files.has(path)) await add(path);
      }
    } catch (error) {
      complete = false;
      console.error(`Could not open ${folder}: ${(error as Error).message}`);
    }
  }

  async function add(path: string) {
    const file: ComputerFile = { volume: 'computer', path, size: -1 };
    try {
      const { size, blocks } = await stat(path);
      file.size = size;
      if (!sizes.has(size)) return;
      // A file that takes no space is probably only in the cloud, and reading it would download it.
      if (blocks === 0 && size > 4096) file.unread = 'cloud-only';
      else file.hash = await sha256(path);
    } catch (error) {
      console.error(`Could not read ${path}: ${(error as Error).message}`);
      if (file.size < 0) complete = false;
      else file.unread = 'read-error';
    }
    files.set(path, file);
    if (files.size % 100 === 0) console.error(`${files.size} possible matches read…`);
  }

  for (const folder of folders) await visit(folder);
  return { hashAlgorithm: 'sha256', scope: folders, complete, files: [...files.values()] };
}

const [reportPath, ...folders] = process.argv.slice(2);
if (!reportPath || folders.length === 0) {
  console.error('Usage: pnpm compare <report.filetwin.gz> <folder> [more folders]');
  process.exit(1);
}
const report = await readReport(reportPath);
const computer = await scan(
  folders.map((folder) => resolve(folder)),
  sizesToHash(report.files),
);
const { matches, totals } = compare(report, computer);

for (const match of matches) {
  if (match.result === 'not-checked') console.log(`?  ${match.file.path}  (${match.doubt.reason})`);
  if (match.result === 'not-found') console.log(`-  ${match.file.path}`);
  if (match.result === 'identical')
    console.log(`=  ${match.file.path}  ->  ${match.copies[0]?.path}`);
}
const line = (label: string, { files, bytes }: { files: number; bytes: number }) =>
  console.log(
    `${label.padEnd(12)} ${String(files).padStart(7)} files  ${(bytes / 1e9).toFixed(2)} GB`,
  );
console.log(`\n${report.header.deviceName}, scanned ${report.header.scannedAt}`);
if (!report.header.complete) console.log('The phone scan did not finish.');
if (report.header.partialAccess) console.log('The phone scan covers only selected photos.');
if (!computer.complete) console.log('Some folders on this computer could not be opened.');
line('Identical', totals.identical);
line('Not found', totals['not-found']);
line('Not checked', totals['not-checked']);
console.log(`\nSearched: ${computer.scope.join(', ')}`);
