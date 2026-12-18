import type { ReportFile } from './format';

/**
 * What a computer file says about itself, read from inside it. All of it is optional, because
 * messaging apps and editors often remove it.
 */
export interface MediaDetails {
  /** The camera's local time, such as 2026-05-02T10:11:12 or 2026-05-02T10:11:12.345. */
  capturedAt?: string;
  /** When a video was recorded, in UTC. */
  recordedAt?: string;
  width?: number;
  height?: number;
  durationMs?: number;
}

/** Why a computer file is probably a version of a phone file. */
export type Clue =
  /** Strong: the same camera time, to the second, and to the millisecond if both have it. */
  | 'capture-time'
  /** Strong: the same recording time, within a second. */
  | 'recording-time'
  | 'proportions'
  | 'duration'
  | 'name'
  | 'modified-time';

/** What the rules need to know about a computer file. */
export interface Candidate {
  path: string;
  size: number;
  hash?: string;
  /** UTC. */
  modifiedAt?: string;
  details?: MediaDetails;
}

export type Decision = 'same' | 'different';

export interface Suggestion<C> {
  file: C;
  /** The strong clue first. */
  clues: Clue[];
  /** What the user said about this pair. Never makes it identical (BR-MATCH-10). */
  decision?: Decision;
}

/** The user's answer for a pair, if any. */
export type Decide<C> = (phone: ReportFile, computer: C) => Decision | undefined;

const MAX_SUGGESTIONS = 10;
const RECORDING_TOLERANCE_MS = 1000;
const MODIFIED_TOLERANCE_MS = 2000;
const PROPORTION_TOLERANCE = 0.01;

const nameOf = (path: string) => {
  const name = path.slice(Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')) + 1);
  const dot = name.lastIndexOf('.');
  return (dot > 0 ? name.slice(0, dot) : name).toLowerCase();
};

/** "2026-05-02T10:11:12.345" gives the second and "345". */
function splitTime(capturedAt: string): [second: string, fraction: string | undefined] {
  const [second = '', fraction] = capturedAt.split('.');
  // Some cameras pad with zeros or write fewer digits: 345, 3450 and 34500 are the same.
  return [second, fraction?.replace(/0+$/, '').padEnd(1, '0')];
}

/** Two capture times are the same if their seconds are, and their fractions when both have one. */
function sameCapture(a: string, b: string): boolean {
  const [secondA, fractionA] = splitTime(a);
  const [secondB, fractionB] = splitTime(b);
  if (secondA !== secondB) return false;
  return fractionA === undefined || fractionB === undefined || fractionA === fractionB;
}

const proportion = (width?: number, height?: number) =>
  width && height ? Math.max(width, height) / Math.min(width, height) : undefined;

function supportingClues(phone: ReportFile, computer: Candidate): Clue[] {
  const clues: Clue[] = [];
  const a = proportion(phone.width, phone.height);
  const b = proportion(computer.details?.width, computer.details?.height);
  // Width and height are compared in any order, because a phone may store a photo rotated.
  if (a && b && Math.abs(a - b) / a <= PROPORTION_TOLERANCE) clues.push('proportions');
  const durationA = phone.durationMs;
  const durationB = computer.details?.durationMs;
  if (durationA && durationB) {
    const tolerance = Math.max(1000, durationA * 0.01);
    if (Math.abs(durationA - durationB) <= tolerance) clues.push('duration');
  }
  if (nameOf(phone.path) === nameOf(computer.path)) clues.push('name');
  if (phone.modifiedAt && computer.modifiedAt) {
    const difference = Math.abs(Date.parse(phone.modifiedAt) - Date.parse(computer.modifiedAt));
    if (difference <= MODIFIED_TOLERANCE_MS) clues.push('modified-time');
  }
  return clues;
}

const SECOND = 1000;

/**
 * Finds computer files that are probably other versions of phone files: a strong clue and at least
 * one supporting clue (BR-MATCH-08). Phone files that share their strong clue with another phone
 * file get no suggestion, because nothing tells them apart (BR-MATCH-09).
 */
export class ProbableMatcher<C extends Candidate> {
  private readonly byCapture = new Map<string, C[]>();
  private readonly byRecording = new Map<number, C[]>();
  private readonly phoneCaptures = new Map<string, string[]>();
  private readonly phoneRecordings = new Map<number, number[]>();
  private readonly phoneHashes = new Set<string>();

  constructor(
    phoneFiles: readonly ReportFile[],
    computerFiles: Iterable<C>,
    private readonly decide: Decide<C> = () => undefined,
  ) {
    for (const file of phoneFiles) {
      if (file.hash) this.phoneHashes.add(file.hash);
      if (file.capturedAt)
        append(this.phoneCaptures, splitTime(file.capturedAt)[0], file.capturedAt);
      const recorded = file.recordedAt && Date.parse(file.recordedAt);
      if (recorded) append(this.phoneRecordings, Math.floor(recorded / SECOND), recorded);
    }
    for (const file of computerFiles) {
      // A copy of another phone file is that file, not a version of this one.
      if (file.hash && this.phoneHashes.has(file.hash)) continue;
      const { capturedAt, recordedAt } = file.details ?? {};
      if (capturedAt) append(this.byCapture, splitTime(capturedAt)[0], file);
      const recorded = recordedAt && Date.parse(recordedAt);
      if (recorded) append(this.byRecording, Math.floor(recorded / SECOND), file);
    }
  }

  /** Suggestions for a phone file that has no identical copy, clearest first. */
  suggest(phone: ReportFile): Suggestion<C>[] {
    const sizeGap = (suggestion: Suggestion<C>) => Math.abs(suggestion.file.size - phone.size);
    const confirmed = (suggestion: Suggestion<C>) => (suggestion.decision === 'same' ? 1 : 0);
    return [...this.byCaptureTime(phone), ...this.byRecordingTime(phone)]
      .flatMap((suggestion): Suggestion<C>[] => {
        const decision = this.decide(phone, suggestion.file);
        // The user said it is another photo or video.
        if (decision === 'different') return [];
        return [decision ? { ...suggestion, decision } : suggestion];
      })
      .sort(
        (a, b) =>
          confirmed(b) - confirmed(a) || b.clues.length - a.clues.length || sizeGap(a) - sizeGap(b),
      )
      .slice(0, MAX_SUGGESTIONS);
  }

  private byCaptureTime(phone: ReportFile): Suggestion<C>[] {
    const { capturedAt } = phone;
    if (!capturedAt) return [];
    const second = splitTime(capturedAt)[0];
    const twins = (this.phoneCaptures.get(second) ?? []).filter((other) =>
      sameCapture(other, capturedAt),
    );
    if (twins.length > 1) return [];
    return (this.byCapture.get(second) ?? [])
      .filter(
        (file) => file.details?.capturedAt && sameCapture(file.details.capturedAt, capturedAt),
      )
      .map((file) => ({ file, clues: ['capture-time', ...supportingClues(phone, file)] as Clue[] }))
      .filter((suggestion) => suggestion.clues.length > 1);
  }

  private byRecordingTime(phone: ReportFile): Suggestion<C>[] {
    const recorded = phone.recordedAt ? Date.parse(phone.recordedAt) : Number.NaN;
    if (Number.isNaN(recorded)) return [];
    const second = Math.floor(recorded / SECOND);
    const near = (time: number) => Math.abs(time - recorded) <= RECORDING_TOLERANCE_MS;
    const seconds = [second - 1, second, second + 1];
    const twins = seconds.flatMap((s) => this.phoneRecordings.get(s) ?? []).filter(near);
    if (twins.length > 1) return [];
    return seconds
      .flatMap((s) => this.byRecording.get(s) ?? [])
      .filter((file) => near(Date.parse(file.details?.recordedAt ?? '')))
      .map((file) => ({
        file,
        clues: ['recording-time', ...supportingClues(phone, file)] as Clue[],
      }))
      .filter((suggestion) => suggestion.clues.length > 1);
  }
}

function append<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}
