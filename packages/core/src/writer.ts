import type { ReportFile, ReportHeader } from './format';
import { endSchema, FORMAT_VERSION, fileSchema, headerSchema } from './format';

export type NewHeader = Omit<ReportHeader, 'type' | 'format'>;
export type NewFile = Omit<ReportFile, 'type'>;

/** Yields a report one line at a time. The app compresses the lines and writes them to a file. */
export function* writeReport(header: NewHeader, files: Iterable<NewFile>): Generator<string> {
  yield line(headerSchema.parse({ ...header, type: 'header', format: FORMAT_VERSION }));
  let count = 0;
  for (const file of files) {
    yield line(fileSchema.parse({ ...file, type: 'file' }));
    count++;
  }
  yield line(endSchema.parse({ type: 'end', files: count }));
}

const line = (record: object) => `${JSON.stringify(record)}\n`;
