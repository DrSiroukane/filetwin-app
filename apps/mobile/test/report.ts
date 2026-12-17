import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { type ReportFile, ReportReader } from '@filetwin/core';

export function readReport(compressed: Buffer) {
  const text = gunzipSync(compressed).toString('utf8');
  const files: ReportFile[] = [];
  const reader = new ReportReader((file) => files.push(file));
  reader.push(text);
  return { header: reader.finish(), files, text };
}
export const readReportFile = (path: string | URL) => readReport(readFileSync(path));
