import type { Doubt, UnreadReason } from '@filetwin/core';

const PHONE: Partial<Record<UnreadReason, string>> = {
  'original-unavailable': 'The phone hid part of this file. Allow photo locations and scan again',
  'not-reached': 'The phone scan stopped before this file',
  'changed-during-read': 'The file changed during the phone scan',
};

/** Why a file was not checked, and what the user can do, in plain words. */
export function explain(doubt: Doubt): string {
  switch (doubt.reason) {
    case 'empty-file':
      return 'The file is empty, so there is nothing to compare';
    case 'phone-file-unread':
      return PHONE[doubt.unread] ?? 'The phone could not read this file';
    case 'different-algorithm':
      return 'The report was made in a way this app cannot compare';
    case 'computer-files-unread':
      return doubt.files.every((file) => file.unread === 'cloud-only')
        ? 'A possible copy is only in the cloud. Download it and compare again'
        : 'A possible copy on this computer could not be read';
    case 'scan-incomplete':
      return 'Part of the chosen folders was not searched';
  }
}
