// Between the main process and the scanner process. The window never sends these directly.
import type { Language } from '@filetwin/i18n';
import type { Clearing, Place, Request, State } from './api';

export type Command =
  | Request
  | { type: 'importReport'; path: string }
  | { type: 'addFolder'; path: string; place: Place }
  /** Only from the main process, after the user confirmed (BR-UI-03). */
  | { type: 'clear'; what: Clearing }
  | { type: 'technicalDetails' }
  | { type: 'setLanguage'; language: Language }
  | { type: 'locate'; index: number; copy: number | null }
  | { type: 'thumbnailPath'; index: number }
  | { type: 'trashPlan'; indexes: number[] }
  | { type: 'forgetDeleted'; indexes: number[] }
  | { type: 'exportResults'; kind: 'phone' | 'csv'; path: string; locale: string };

export interface CommandMessage {
  id: number;
  command: Command;
}

export type ScannerMessage =
  | { id: number; value: unknown }
  | { id: number; error: string }
  | { change: Pick<State, 'progress'> };
