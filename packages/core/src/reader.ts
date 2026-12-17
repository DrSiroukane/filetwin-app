import type { z } from 'zod';
import type { ReportFile, ReportHeader } from './format';
import { endSchema, FORMAT_VERSION, fileSchema, headerSchema } from './format';
import type { ResultHeader, ResultRecord } from './result';
import { resultHeaderSchema, resultSchema } from './result';

export type ReportProblem =
  /** This isn't the kind of FileTwin file that was expected. */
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

interface Kind<H, R> {
  header: { type: string; schema: z.ZodType<H> };
  record: { type: string; schema: z.ZodType<R> };
  /** Returns what is wrong with a record that is valid by itself, but not with this header. */
  problem?(record: R, header: H): string | undefined;
}

/**
 * Reads a decompressed file given in pieces of any size.
 *
 * `onRecord` runs before the end of the file is known, so discard what it received if `push` or
 * `finish` throws: a damaged file must be refused as a whole (BR-REPORT-02).
 */
class RecordReader<H, R> {
  private pending: string[] = [];
  private pendingLength = 0;
  private lineNumber = 0;
  private header: H | undefined;
  private newerMinor = false;
  private records = 0;
  private ended = false;

  constructor(
    private readonly kind: Kind<H, R>,
    private readonly onRecord: (record: R) => void,
  ) {}

  push(text: string): void {
    let start = 0;
    for (let end = text.indexOf('\n'); end !== -1; end = text.indexOf('\n', start)) {
      this.keep(text.slice(start, end));
      this.readPendingLine();
      start = end + 1;
    }
    this.keep(text.slice(start));
  }

  /** Call once after the last piece. Returns the header if the file is whole. */
  finish(): H {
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

    if (record.type === this.kind.record.type) {
      const result = this.kind.record.schema.safeParse(record);
      if (!result.success) throw this.error('invalid-record', describe(result.error));
      const problem = this.kind.problem?.(result.data, this.header);
      if (problem) throw this.error('invalid-record', problem);
      this.records++;
      this.onRecord(result.data);
    } else if (record.type === 'end') {
      const end = endSchema.safeParse(record);
      if (!end.success) throw this.error('damaged', describe(end.error));
      if (end.data.files !== this.records) {
        throw this.error('damaged', `expected ${end.data.files} records, found ${this.records}`);
      }
      this.ended = true;
    } else if (!this.newerMinor) {
      throw this.error('invalid-record', 'unknown type of record');
    }
  }

  private readHeader(record: Json | undefined): H {
    const format = record?.type === this.kind.header.type ? record.format : undefined;
    if (typeof format !== 'string' || !/^\d{1,4}\.\d{1,4}$/.test(format)) {
      throw this.error('not-a-report', 'the header is missing');
    }
    // Checked before the rest, because a newer major version may have a different header.
    const [major, minor] = numbers(format);
    if (major !== MAJOR) throw this.error('unsupported-version', `format ${format}`);
    this.newerMinor = minor > MINOR;

    const header = this.kind.header.schema.safeParse(record);
    if (!header.success) throw this.error('invalid-record', describe(header.error));
    return header.data;
  }

  private error(problem: ReportProblem, detail: string) {
    return new ReportError(problem, this.lineNumber, detail);
  }
}

/** Reads a scan report. See format.ts. */
export class ReportReader extends RecordReader<ReportHeader, ReportFile> {
  constructor(onFile: (file: ReportFile) => void) {
    super(
      {
        header: { type: 'header', schema: headerSchema },
        record: { type: 'file', schema: fileSchema },
        problem: (file, header) =>
          file.hash && header.hashAlgorithm === 'sha256' && file.hash.length !== 64
            ? 'hash: not a SHA-256 hash'
            : undefined,
      },
      onFile,
    );
  }
}

/** Reads the result of a comparison. See result.ts. */
export class ResultReader extends RecordReader<ResultHeader, ResultRecord> {
  constructor(onResult: (result: ResultRecord) => void) {
    super(
      {
        header: { type: 'result-header', schema: resultHeaderSchema },
        record: { type: 'result', schema: resultSchema },
      },
      onResult,
    );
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
