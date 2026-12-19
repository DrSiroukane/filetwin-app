// Runs in its own process, so that reading files never slows the window down.
import { mkdirSync } from 'node:fs';
import { isLanguage } from '@filetwin/i18n';
import type { Command, CommandMessage, ScannerMessage } from '../shared/messages';
import { cachedDrives, listWindowsDrives } from './drives';
import { Service } from './service';

const [dataFolder, appVersion, language] = process.argv.slice(2) as [string, string, string];
const send = (message: ScannerMessage) => process.parentPort.postMessage(message);

mkdirSync(dataFolder, { recursive: true });
const service = new Service({
  dataFolder,
  appVersion,
  listDrives: cachedDrives(listWindowsDrives),
  onChange: (change) => send({ change }),
  language: isLanguage(language) ? language : 'en',
});
const opened = service.open();

function run(command: Command): Promise<unknown> {
  switch (command.type) {
    case 'importReport':
      return service.importReport(command.path);
    case 'addFolder':
      return service.addFolder(command.path, command.place);
    case 'clear':
      return service.clear(command.what);
    case 'setLanguage':
      service.setLanguage(command.language);
      return Promise.resolve();
    case 'technicalDetails':
      return service.technicalDetails();
    case 'locate':
      return service.locate(command.index, command.copy);
    case 'thumbnailPath':
      return service.thumbnailPath(command.index);
    case 'trashPlan':
      return service.trashPlan(command.indexes);
    case 'forgetDeleted':
      return service.forgetDeleted(command.indexes);
    case 'exportResults':
      return service.exportResults(command.kind, command.path, command.locale);
    default:
      return service.handle(command);
  }
}

process.parentPort.on('message', async ({ data }: { data: CommandMessage }) => {
  const { id, command } = data;
  try {
    await opened;
    send({ id, value: await run(command) });
  } catch (error) {
    send({ id, error: error instanceof Error ? error.message : String(error) });
  }
});
