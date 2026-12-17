import type { ReportFile, ReportHeader } from './format';
import { endSchema, FORMAT_VERSION, fileSchema, headerSchema } from './format';

export type ReportProblem =
  /** This isn't a FileTwin report. */
  | 'not-a-report'
  /** Made by a newer app: the user should update this one (BR-REPORT-01). */
  | 'unsupported-version'
  /** Cut off or altered (BR-REPORT-02). */
  | 'damaged'
  /** A record has missing or impossible values (BR-REPORT-06). */
  | 'invalid-record';

export class ReportError extends Error {
  override name = 'ReportError';
  constructor(
    readonly problem: ReportProblem,
    readonly line: number,
    detail: string,
  ) {
    super(`${problem} at line ${line}: ${detail}`);
  }
}

/** Longer than any real record, so a hostile file is refused before it fills the memory. */
const MAX_LINE_LENGTH = 1_000_000;

const numbers = (version: string) => version.split('.').map(Number) as [number, number];
const [MAJOR, MINOR] = numbers(FORMAT_VERSION);

/**
 * Reads a decompressed report given in pieces of any size.
 *
 * `onFile` runs before the end of the report is known, so discard what it received if `push` or
 * `finish` throws: a damaged report must be refused as a whole (BR-REPORT-02).
 */
export class ReportReader {
  private pending: string[] = [];
  private pendingLength = 0;
  private lineNumber = 0;
  private header: ReportHeader | undefined;
  private newerMinor = false;
  private files = 0;
  private ended = false;

  constructor(private readonly onFile: (file: ReportFile) => void) {}

  push(text: string): void {
    let start = 0;
    for (let end = text.indexOf('\n'); end !== -1; end = text.indexOf('\n', start)) {
      this.keep(text.slice(start, end));
      this.readPendingLine();
      start = end + 1;
    }
    this.keep(text.slice(start));
  }

  /** Call once after the last piece. Returns the header if the report is whole. */
  finish(): ReportHeader {
    if (this.pendingLength > 0) this.readPendingLine();
    if (!this.header) throw this.error('not-a-report', 'the file is empty');
    if (!this.ended) throw this.error('damaged', 'the closing record is missing');
    return this.header;
  }

  private keep(text: string): void {
    if (text === '') return;
    this.pending.push(text);
    this.pendingLength += text.length;
    if (this.pendingLength > MAX_LINE_LENGTH) {
      this.lineNumber++;
      throw this.error(this.header ? 'damaged' : 'not-a-report', 'the line is too long');
    }
  }

  private readPendingLine(): void {
    const line = this.pending.join('');
    this.pending = [];
    this.pendingLength = 0;
    this.lineNumber++;

    const record = parse(line);
    if (!this.header) {
      this.header = this.readHeader(record);
      return;
    }
    if (this.ended) throw this.error('damaged', 'there is data after the closing record');
    if (!record) throw this.error('damaged', 'the line is not a record');

    if (record.type === 'file') {
      const file = fileSchema.safeParse(record);
      if (!file.success) throw this.error('invalid-record', describe(file.error));
      if (
        file.data.hash &&
        this.header.hashAlgorithm === 'sha256' &&
        file.data.hash.length !== 64
      ) {
        throw this.error('invalid-record', 'hash: not a SHA-256 hash');
      }
      this.files++;
      this.onFile(file.data);
    } else if (record.type === 'end') {
      const end = endSchema.safeParse(record);
      if (!end.success) throw this.error('damaged', describe(end.error));
      if (end.data.files !== this.files) {
        throw this.error('damaged', `expected ${end.data.files} files, found ${this.files}`);
      }
      this.ended = true;
    } else if (!this.newerMinor) {
      throw this.error('invalid-record', 'unknown type of record');
    }
  }

  private readHeader(record: Json | undefined): ReportHeader {
    const format = record?.type === 'header' ? record.format : undefined;
    if (typeof format !== 'string' || !/^\d{1,4}\.\d{1,4}$/.test(format)) {
      throw this.error('not-a-report', 'the header is missing');
    }
    // Checked before the rest, because a newer major version may have a different header.
    const [major, minor] = numbers(format);
    if (major !== MAJOR) throw this.error('unsupported-version', `format ${format}`);
    this.newerMinor = minor > MINOR;

    const header = headerSchema.safeParse(record);
    if (!header.success) throw this.error('invalid-record', describe(header.error));
    return header.data;
  }

  private error(problem: ReportProblem, detail: string) {
    return new ReportError(problem, this.lineNumber, detail);
  }
}

type Json = Record<string, unknown>;

function parse(line: string): Json | undefined {
  try {
    const value: unknown = JSON.parse(line);
    return typeof value === 'object' && value !== null ? (value as Json) : undefined;
  } catch {
    return undefined;
  }
}

/** Names the first wrong field, without repeating values that may be private. */
function describe(error: { issues: { path: PropertyKey[]; message: string }[] }): string {
  const issue = error.issues[0];
  return issue ? `${issue.path.map(String).join('.') || 'record'}: ${issue.message}` : 'invalid';
}
