import type { ReportFile, ReportHeader, UnreadReason } from './format';
import { type Decide, type MediaDetails, ProbableMatcher, type Suggestion } from './probable';

/**
 * A file found on the computer. Apps can add their own fields, which are kept in the results.
 * It has no hash if it was not read, whatever the reason.
 */
export interface ComputerFile {
  volume: string;
  path: string;
  size: number;
  hash?: string;
  unread?: UnreadReason;
  /** UTC. A supporting clue for probable matches. */
  modifiedAt?: string;
  /** Only needed for probable matches. */
  details?: MediaDetails;
}

export interface PhoneScan {
  header: Pick<ReportHeader, 'hashAlgorithm'>;
  files: readonly ReportFile[];
}

export interface ComputerScan<C extends ComputerFile = ComputerFile> {
  hashAlgorithm: string;
  /** Folders that were scanned, shown with every "not found" (BR-MATCH-04). */
  scope: readonly string[];
  complete: boolean;
  files: Iterable<C>;
  /** The user's answers about probable matches. */
  decide?: Decide<C>;
}

export type Doubt<C extends ComputerFile = ComputerFile> =
  | { reason: 'empty-file' }
  | { reason: 'phone-file-unread'; unread: UnreadReason }
  | { reason: 'different-algorithm' }
  | { reason: 'computer-files-unread'; files: C[] }
  | { reason: 'scan-incomplete' };

export type Match<C extends ComputerFile = ComputerFile> =
  | { result: 'identical'; file: ReportFile; copies: C[] }
  /** Never counted as identical: the user decides (BR-MATCH-10). */
  | { result: 'probable'; file: ReportFile; suggestions: Suggestion<C>[] }
  | { result: 'not-checked'; file: ReportFile; doubt: Doubt<C> }
  | { result: 'not-found'; file: ReportFile };

export interface Total {
  files: number;
  bytes: number;
}

export interface Comparison<C extends ComputerFile = ComputerFile> {
  /** One entry per phone file, in the same order. */
  matches: Match<C>[];
  totals: Record<Match['result'], Total>;
  scope: readonly string[];
}

/** Sizes worth hashing on the computer. A file of any other size can't be identical (BR-SCAN-08). */
export function sizesToHash(phoneFiles: Iterable<ReportFile>): Set<number> {
  const sizes = new Set<number>();
  for (const file of phoneFiles) {
    if (file.size > 0 && file.hash !== undefined) sizes.add(file.size);
  }
  return sizes;
}

/** Gives every phone file exactly one result, following docs/business-rules/matching.md. */
export function compare<C extends ComputerFile>(
  phone: PhoneScan,
  computer: ComputerScan<C>,
): Comparison<C> {
  const sizes = sizesToHash(phone.files);
  const byHash = new Map<string, C[]>();
  const unreadBySize = new Map<number, C[]>();
  const all: C[] = [];
  for (const file of computer.files) {
    all.push(file);
    if (!sizes.has(file.size)) continue;
    if (file.hash === undefined) append(unreadBySize, file.size, file);
    else append(byHash, file.hash, file);
  }
  const probable = new ProbableMatcher(phone.files, all, computer.decide);
  const sameAlgorithm = phone.header.hashAlgorithm === computer.hashAlgorithm;

  const decide = (file: ReportFile): Match<C> => {
    const notChecked = (doubt: Doubt<C>): Match<C> => ({ result: 'not-checked', file, doubt });

    if (file.size === 0) return notChecked({ reason: 'empty-file' });
    // A file with neither a hash nor a reason was not read because nothing has its size.
    if (file.hash === undefined && file.unread !== undefined) {
      return notChecked({ reason: 'phone-file-unread', unread: file.unread });
    }
    if (!sameAlgorithm) return notChecked({ reason: 'different-algorithm' });

    const { hash } = file;
    const copies =
      hash === undefined ? [] : (byHash.get(hash) ?? []).filter((copy) => copy.size === file.size);
    if (copies.length > 0) return { result: 'identical', file, copies };

    const suggestions = probable.suggest(file);
    if (suggestions.length > 0) return { result: 'probable', file, suggestions };

    const unread = unreadBySize.get(file.size);
    if (unread) return notChecked({ reason: 'computer-files-unread', files: unread });
    if (!computer.complete) return notChecked({ reason: 'scan-incomplete' });
    return { result: 'not-found', file };
  };

  const matches = phone.files.map(decide);
  const totals: Comparison['totals'] = {
    identical: { files: 0, bytes: 0 },
    probable: { files: 0, bytes: 0 },
    'not-checked': { files: 0, bytes: 0 },
    'not-found': { files: 0, bytes: 0 },
  };
  for (const { result, file } of matches) {
    totals[result].files++;
    totals[result].bytes += file.size;
  }
  return { matches, totals, scope: computer.scope };
}

function append<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}
