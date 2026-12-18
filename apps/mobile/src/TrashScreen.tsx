import { ltr } from '@filetwin/i18n';
import { useCallback, useEffect, useState } from 'react';
import { AppState, FlatList, StyleSheet, Text, View } from 'react-native';
import MediaScanner, { type TrashedFile } from '../modules/media-scanner';
import { FileRow, nameOf, ROW_HEIGHT } from './files';
import { text } from './i18n';
import { daysLeft } from './results';
import { messageOf } from './text';
import { ask, restore } from './trash';
import { Body, TopBar, themed, useSnackbar } from './ui';

interface TrashScreenProps {
  onClose: () => void;
  /** Something left or came back to the gallery. */
  onChanged: () => void;
}

/** Android's trash, for the photos and videos FileTwin may see (BR-SAFE-05). */
export function TrashScreen({ onClose, onChanged }: TrashScreenProps) {
  const styles = useStyles();
  const snackbar = useSnackbar();
  const [files, setFiles] = useState<TrashedFile[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const t = text().phone.trash;
  const load = useCallback(() => {
    MediaScanner.getTrash().then(setFiles, (cause) => setError(messageOf(cause)));
  }, []);
  useEffect(() => {
    load();
    const visible = AppState.addEventListener('change', (state) => {
      if (state === 'active') load();
    });
    return () => visible.remove();
  }, [load]);

  const bringBack = async (file: TrashedFile) => {
    const name = ltr(nameOf(file.path));
    if (!(await ask(t.restoreTitle, t.restoreMessage(name), t.restore))) return;
    try {
      if (!(await restore([file]))) return;
      snackbar(t.restored);
      load();
      onChanged();
    } catch (cause) {
      setError(messageOf(cause));
    }
  };

  return (
    <View style={styles.screen}>
      <TopBar title={t.title} onBack={onClose} />
      <View style={styles.heading}>
        <Body tone="muted">{t.intro}</Body>
        {error && <Body tone="error">{error}</Body>}
      </View>
      <FlatList
        data={files ?? []}
        style={styles.list}
        contentContainerStyle={styles.listContent}
        keyExtractor={(file) => `${file.volume}\n${file.id}`}
        getItemLayout={(_, index) => ({ length: ROW_HEIGHT, offset: ROW_HEIGHT * index, index })}
        renderItem={({ item }) => (
          <FileRow
            volume={item.volume}
            id={item.id}
            isVideo={item.isVideo}
            path={item.path}
            size={item.size}
            note={t.daysLeft(daysLeft(item.expires))}
            onPress={() => bringBack(item)}
          />
        )}
        ListEmptyComponent={files ? <Text style={styles.empty}>{t.empty}</Text> : undefined}
      />
    </View>
  );
}

const useStyles = themed((colors) =>
  StyleSheet.create({
    screen: { flex: 1 },
    heading: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 12, gap: 6 },
    list: { flex: 1, backgroundColor: colors.card },
    listContent: { paddingBottom: 16 },
    empty: { padding: 32, textAlign: 'center', fontSize: 15, color: colors.muted },
  }),
);
