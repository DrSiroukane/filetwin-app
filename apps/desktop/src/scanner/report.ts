import { createReadStream } from 'node:fs';
import { createGunzip } from 'node:zlib';
import { ReportError, type ReportFile, type ReportHeader, ReportReader } from '@filetwin/core';
import { type Messages, messagesFor } from '@filetwin/i18n';

export interface LoadedReport {
  header: ReportHeader;
  files: ReportFile[];
}

/** Room for millions of files. A small file that unpacks to more than this is an attack. */
const MAX_TEXT_BYTES = 2 * 1024 ** 3;

/** Reads a whole report, or throws an error whose message can be shown to the user. */
export async function loadReport(
  path: string,
  t: Messages = messagesFor('en'),
  maxBytes = MAX_TEXT_BYTES,
): Promise<LoadedReport> {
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
      if (bytes > maxBytes) throw new Error(t.desktop.errors.tooLarge);
      reader.push(decoder.decode(piece, { stream: true }));
    }
    reader.push(decoder.decode());
    return { header: reader.finish(), files };
  } catch (error) {
    throw new Error(describe(error, t), { cause: error });
  } finally {
    source.destroy();
    unpacked.destroy();
  }
}

function describe(error: unknown, t: Messages): string {
  const errors = t.desktop.errors;
  const code = (error as NodeJS.ErrnoException).code;
  const problem = error instanceof ReportError ? error.problem : undefined;
  if (problem === 'unsupported-version') {
    return errors.newer;
  }
  if (problem === 'not-a-report' || code === 'Z_DATA_ERROR') {
    return errors.notReport;
  }
  if (code === 'ENOENT' || code === 'EACCES' || code === 'EPERM') {
    return errors.cannotOpen;
  }
  return errors.damaged;
}
