import type { Clue, Doubt, UnreadReason } from '@filetwin/core';
import type { Messages } from '@filetwin/i18n';
import type { Mode } from './api';

/** Why a file was not checked, and what the user can do, in plain words. */
export function explain(doubt: Doubt, mode: Mode, t: Messages): string {
  const reasons = t.desktop.reasons;
  const phone = mode === 'phone';
  switch (doubt.reason) {
    case 'empty-file':
      return reasons.empty;
    case 'phone-file-unread': {
      const texts: Partial<Record<UnreadReason | 'other', string>> = phone
        ? reasons.phone
        : reasons.computer;
      return texts[doubt.unread] ?? texts.other ?? '';
    }
    case 'different-algorithm':
      return reasons.algorithm;
    case 'computer-files-unread':
      return doubt.files.every((file) => file.unread === 'cloud-only')
        ? reasons.copyInCloud(phone)
        : reasons.copyUnread(phone);
    case 'scan-incomplete':
      return reasons.incomplete;
  }
}

/** Why a computer file is probably another version of a phone file, in plain words. */
export const explainClues = (clues: readonly string[], t: Messages) =>
  clues.map((clue) => t.common.clues[clue as Clue] ?? clue).join(t.common.listSeparator);

/** Windows gives some drives no name. The scanner then keeps one of these two. */
export const UNNAMED = { local: 'Local disk', removable: 'Removable drive' } as const;

/** A drive's name in the user's language. */
export function driveName(label: string, t: Messages): string {
  if (label === UNNAMED.local) return t.desktop.drives.local;
  if (label === UNNAMED.removable) return t.desktop.drives.removable;
  return label;
}
