// Between the main process and the scanner process. The window never sends these directly.
import type { Place, Request, State } from './api';

export type Command =
  | Request
  | { type: 'importReport'; path: string }
  | { type: 'addFolder'; path: string; place: Place }
  | { type: 'locate'; index: number; copy: number | null }
  | { type: 'exportResults'; kind: 'phone' | 'csv'; path: string; locale: string };

export interface CommandMessage {
  id: number;
  command: Command;
}

export type ScannerMessage =
  | { id: number; value: unknown }
  | { id: number; error: string }
  | { change: Pick<State, 'progress'> };
