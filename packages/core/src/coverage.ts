/** A number of files and their size. */
export interface Amount {
  files: number;
  bytes: number;
}

export interface Coverage {
  /** Files with an identical copy on the other side. */
  copied: Amount;
  /** Files that probably have another version there. They are not copies (BR-MATCH-10). */
  probable: Amount;
  /** Every file of this side in the results. */
  all: Amount;
  /** Of the files, from 0 to 1. */
  share: number;
}

/**
 * How much of one side is already on the other: the phone on the computer, or side A in B. Only
 * identical copies count (BR-UI-09).
 */
export function coverage(totals: Readonly<Record<string, Amount>>): Coverage {
  const all = { files: 0, bytes: 0 };
  for (const total of Object.values(totals)) {
    all.files += total.files;
    all.bytes += total.bytes;
  }
  const copied = { ...(totals.identical ?? { files: 0, bytes: 0 }) };
  const probable = { ...(totals.probable ?? { files: 0, bytes: 0 }) };
  return { copied, probable, all, share: all.files === 0 ? 0 : copied.files / all.files };
}
