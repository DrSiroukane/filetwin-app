import { type Language, messagesFor } from '@filetwin/i18n';
import { app, type UtilityProcess, utilityProcess } from 'electron';
import scannerPath from '../scanner/index?modulePath';
import type { State } from '../shared/api';
import type { Command, ScannerMessage } from '../shared/messages';

interface Waiting {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
}

/** Talks to the scanner process, and starts it again if it stops unexpectedly. */
export class ScannerProcess {
  private process: UtilityProcess | null = null;
  private nextId = 0;
  private readonly waiting = new Map<number, Waiting>();

  constructor(
    private readonly onChange: (change: Pick<State, 'progress'>) => void,
    /** The app's language, given to the scanner when it starts. */
    private readonly language: () => Language,
  ) {}

  send(command: Command): Promise<unknown> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      this.start().postMessage({ id, command });
    });
  }

  stop() {
    this.process?.kill();
  }

  private start(): UtilityProcess {
    if (this.process) return this.process;
    const started = utilityProcess.fork(
      scannerPath,
      [app.getPath('userData'), app.getVersion(), this.language()],
      { serviceName: 'FileTwin scanner' },
    );
    started.on('message', (message: ScannerMessage) => {
      if ('change' in message) {
        this.onChange(message.change);
        return;
      }
      const waiting = this.waiting.get(message.id);
      this.waiting.delete(message.id);
      if ('error' in message) waiting?.reject(new Error(message.error));
      else waiting?.resolve(message.value);
    });
    started.on('exit', () => {
      this.process = null;
      for (const { reject } of this.waiting.values()) {
        reject(new Error(messagesFor(this.language()).desktop.errors.scannerStopped));
      }
      this.waiting.clear();
      this.onChange({ progress: null });
    });
    this.process = started;
    return started;
  }
}
