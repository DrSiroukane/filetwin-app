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

/** A few names, to say which files were left out. */
export const namesOf = (paths: string[], shown = 3) => {
  const names = paths.slice(0, shown).map((path) => ltr(nameOf(path)));
  return names.join(text().common.listSeparator) + (paths.length > shown ? '…' : '');
};

export const fileOf = (item: Item) => ({
  volume: item.record.volume,
  id: item.id,
  isVideo: item.isVideo,
});

/** What FileTwin says before the trash: what goes, and where the copies were (BR-SAFE-06). */
function question(items: Item[], results: Results) {
  const t = text().phone.trash;
  const bytes = items.reduce((total, item) => total + item.record.size, 0);
  const copies = items.flatMap((item) => item.record.copies?.slice(0, 1) ?? []);
  const oldest = copies.reduce<string | null>(
    (first, copy) => (first === null || copy.seenAt < first ? copy.seenAt : first),
    null,
  );
  const drives = [...new Set(copies.map((copy) => copy.drive))].join(text().common.listSeparator);
  const [only] = items;
  const age = daysSince(results.header.comparedAt);
  return [
    items.length === 1 && only
      ? t.moveMessage(ltr(nameOf(only.record.path)), bytes)
      : t.moveManyMessage(items.length, bytes),
    oldest &&
      (items.length === 1
        ? t.seen(drives, formatDate(Date.parse(oldest)))
        : t.seenMany(drives, formatDate(Date.parse(oldest)))),
    age > OLD_RESULTS_DAYS && t.old(age),
  ]
    .filter(Boolean)
    .join('\n\n');
}

/**
 * Moves identical files to Android's trash after asking, then Android asks too. Each file is
 * checked again first, and one that changed since the scan stays where it is (BR-SAFE-04).
 */
export async function moveToTrash(items: Item[], results: Results) {
  const t = text().phone.trash;
  const nothing = { moved: [] as Item[], changed: [] as Item[] };
  if (items.length === 0) return nothing;
  if (!(await ask(t.moveTitle, question(items, results), t.moveButton))) return nothing;
  const current = await MediaScanner.getCurrentFiles();
  const unchanged = current ? items.filter((item) => stillIdentical(item, current)) : [];
  const changed = items.filter((item) => !unchanged.includes(item));
  if (unchanged.length === 0) return { moved: [], changed };
  const allowed = await MediaScanner.moveToTrash(...listsOf(unchanged.map(fileOf)), true);
  return { moved: allowed ? unchanged : [], changed };
}

/** Takes files out of Android's trash. Android asks first. */
export const restore = (files: { volume: string; id: number; isVideo: boolean }[]) =>
  MediaScanner.moveToTrash(...listsOf(files), false);

/** Deletes files of Android's trash for ever. Android asks first. */
export const deleteForever = (files: { volume: string; id: number; isVideo: boolean }[]) =>
  MediaScanner.deleteForever(...listsOf(files));
