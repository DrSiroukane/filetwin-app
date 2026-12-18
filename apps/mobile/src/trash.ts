import { ltr } from '@filetwin/i18n';
import { Alert } from 'react-native';
import MediaScanner from '../modules/media-scanner';
import { nameOf } from './files';
import { text } from './i18n';
import { daysSince, type Item, OLD_RESULTS_DAYS, type Results, stillIdentical } from './results';
import { formatDate } from './text';

/** FileTwin's own question, before Android's (BR-SAFE-06). */
export const ask = (title: string, message: string, action: string) =>
  new Promise<boolean>((resolve) =>
    Alert.alert(
      title,
      message,
      [
        { text: text().common.cancel, style: 'cancel', onPress: () => resolve(false) },
        { text: action, style: 'destructive', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    ),
  );

const listsOf = (files: { volume: string; id: number; isVideo: boolean }[]) =>
  [
    files.map((file) => file.volume),
    files.map((file) => file.id),
    files.map((file) => file.isVideo),
  ] as const;

/**
 * Moves an identical file to Android's trash after asking, then Android asks too. The file is
 * checked again first, and left alone if it changed since the scan (BR-SAFE-04).
 */
export async function moveToTrash(item: Item, results: Results) {
  const t = text().phone.trash;
  const { record } = item;
  const copy = record.copies?.[0];
  const age = daysSince(results.header.comparedAt);
  const message = [
    t.moveMessage(ltr(nameOf(record.path)), record.size),
    copy && t.seen(copy.drive, formatDate(Date.parse(copy.seenAt))),
    age > OLD_RESULTS_DAYS && t.old(age),
  ]
    .filter(Boolean)
    .join('\n\n');
  if (!(await ask(t.moveTitle, message, t.moveButton))) return 'cancelled';
  const current = await MediaScanner.getCurrentFiles();
  if (!current || !stillIdentical(item, current)) return 'changed';
  const file = { volume: record.volume, id: item.id, isVideo: item.isVideo };
  return (await MediaScanner.moveToTrash(...listsOf([file]), true)) ? 'moved' : 'cancelled';
}

/** Takes files out of Android's trash. Android asks first. */
export const restore = (files: { volume: string; id: number; isVideo: boolean }[]) =>
  MediaScanner.moveToTrash(...listsOf(files), false);
