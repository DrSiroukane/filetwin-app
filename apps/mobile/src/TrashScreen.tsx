import { ltr } from '@filetwin/i18n';
import { useCallback, useEffect, useState } from 'react';
import { AppState, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import MediaScanner, { type TrashedFile } from '../modules/media-scanner';
import { FileRow, nameOf, ROW_HEIGHT } from './files';
import { text } from './i18n';
import { daysLeft } from './results';
import { messageOf } from './text';
import { ask, deleteForever, restore } from './trash';
import { Body, Button, TopBar, themed, useSnackbar } from './ui';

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

  // Files chosen to restore or delete for ever.
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const keyOf = (file: TrashedFile) => `${file.volume}\n${file.id}`;
  const picked = (files ?? []).filter((file) => chosen.has(keyOf(file)));
  const toggle = (file: TrashedFile) =>
    setChosen((current) => {
      const next = new Set(current);
      if (!next.delete(keyOf(file))) next.add(keyOf(file));
      return next;
    });

  /** FileTwin asks, then Android asks (BR-SAFE-06). */
  const act = async (kind: 'restore' | 'delete') => {
    const [only] = picked;
    if (!only) return;
    const count = picked.length;
    const bytes = picked.reduce((total, file) => total + file.size, 0);
    const asked =
      kind === 'restore'
        ? await ask(
            count === 1 ? t.restoreTitle : t.restoreManyTitle(count),
            count === 1 ? t.restoreMessage(ltr(nameOf(only.path))) : t.restoreManyMessage,
            t.restore,
          )
        : await ask(t.deleteTitle, t.deleteMessage(count, bytes), t.deleteButton);
    if (!asked) return;
    try {
      const done = kind === 'restore' ? await restore(picked) : await deleteForever(picked);
      if (!done) return;
      snackbar(
        kind === 'delete' ? t.deleted(count) : count === 1 ? t.restored : t.restoredMany(count),
      );
      setChosen(new Set());
      load();
      if (kind === 'restore') onChanged();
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
        {(files?.length ?? 0) > 0 && (
          <View style={styles.line}>
            <Text style={styles.count}>
              {picked.length > 0
                ? t.selected(
                    picked.length,
                    picked.reduce((total, file) => total + file.size, 0),
                  )
                : ''}
            </Text>
            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              onPress={() => setChosen(new Set((files ?? []).map(keyOf)))}
            >
              <Text style={styles.link}>{t.selectAll}</Text>
            </Pressable>
          </View>
        )}
      </View>
      <FlatList
        data={files ?? []}
        style={styles.list}
        contentContainerStyle={styles.listContent}
        keyExtractor={keyOf}
        getItemLayout={(_, index) => ({ length: ROW_HEIGHT, offset: ROW_HEIGHT * index, index })}
        renderItem={({ item }) => (
          <FileRow
            volume={item.volume}
            id={item.id}
            isVideo={item.isVideo}
            path={item.path}
            size={item.size}
            note={t.daysLeft(daysLeft(item.expires))}
            selected={chosen.has(keyOf(item))}
            onPress={() => toggle(item)}
          />
        )}
        ListEmptyComponent={files ? <Text style={styles.empty}>{t.empty}</Text> : undefined}
      />
      {picked.length > 0 && (
        <View style={styles.actions}>
          <View style={styles.action}>
            <Button label={t.restore} secondary onPress={() => act('restore')} />
          </View>
          <View style={styles.action}>
            <Button label={t.deleteButton} onPress={() => act('delete')} />
          </View>
        </View>
      )}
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
    line: { flexDirection: 'row', alignItems: 'center', minHeight: 32, gap: 12 },
    count: { flex: 1, fontSize: 15, fontWeight: '600', color: colors.text },
    link: { fontSize: 15, fontWeight: '600', color: colors.accent },
    actions: { flexDirection: 'row', gap: 12, padding: 16, backgroundColor: colors.page },
    action: { flex: 1 },
  }),
);
