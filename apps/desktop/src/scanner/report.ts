import { createReadStream } from 'node:fs';
import { createGunzip } from 'node:zlib';
import { ReportError, type ReportFile, type ReportHeader, ReportReader } from '@filetwin/core';

export interface LoadedReport {
  header: ReportHeader;
  files: ReportFile[];
}

/** Room for millions of files. A small file that unpacks to more than this is an attack. */
const MAX_TEXT_BYTES = 2 * 1024 ** 3;

/** Reads a whole report, or throws an error whose message can be shown to the user. */
export async function loadReport(path: string, maxBytes = MAX_TEXT_BYTES): Promise<LoadedReport> {
  const files: ReportFile[] = [];
  const reader = new ReportReader((file) => files.push(file));
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const source = createReadStream(path);
  const unpacked = createGunzip();
  source.on('error', (error) => unpacked.destroy(error));
  source.pipe(unpacked);
  let bytes = 0;
  try {
    for await (const piece of unpacked as AsyncIterable<Buffer>) {
      bytes += piece.length;
      if (bytes > maxBytes) throw new Error('The report is too large');
      reader.push(decoder.decode(piece, { stream: true }));
    }
    reader.push(decoder.decode());
    return { header: reader.finish(), files };
  } catch (error) {
    throw new Error(describe(error), { cause: error });
  } finally {
    source.destroy();
    unpacked.destroy();
  }
}

function describe(error: unknown): string {
  const code = (error as NodeJS.ErrnoException).code;
  const problem = error instanceof ReportError ? error.problem : undefined;
  if (problem === 'unsupported-version') {
    return 'This report was made by a newer version of FileTwin. Please update this app.';
  }
  if (problem === 'not-a-report' || code === 'Z_DATA_ERROR') {
    return 'This file is not a FileTwin report. Its name should end in .filetwin.gz.';
  }
  if (code === 'ENOENT' || code === 'EACCES' || code === 'EPERM') {
    return 'This file could not be opened.';
  }
  return 'This report is damaged or was not copied completely. Please copy it from the phone again.';
}
