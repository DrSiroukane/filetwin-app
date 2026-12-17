import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AppState,
  BackHandler,
  FlatList,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import MediaScanner, { type CurrentFiles } from '../modules/media-scanner';
import {
  explainReason,
  GROUPS,
  type Group,
  type Item,
  matchCurrent,
  type Results,
  type Sort,
  select,
} from './results';
import { formatBytes, formatCount, formatDate, formatFiles, messageOf } from './text';
import { Body, Button, colors, Notice } from './ui';

const LABELS: Record<Group, string> = {
  identical: 'Identical',
  'not-found': 'Not found',
  'not-checked': 'Not checked',
  changed: 'Changed',
};

const EXPLANATIONS: Record<Group, string> = {
  identical:
    'The same content was on your computer when it was searched. Check that a copy is still there before you remove anything.',
  'not-found': 'No file with the same content was in the folders that were searched.',
  'not-checked': "FileTwin couldn't tell if these files are on the computer. Tap one to see why.",
  changed: 'Changed after the scan, so the results no longer apply. Scan and compare again.',
};

const ROW_HEIGHT = 76;

const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1);
const folderOf = (path: string) => path.slice(0, Math.max(path.lastIndexOf('/'), 0)) || '/';
const dateOf = (time: string) => formatDate(Date.parse(time));

function Thumbnail({ item }: { item: Item }) {
  const [source, setSource] = useState<string | null>(null);
  const { volume } = item.record;
  const { id, isVideo } = item;
  useEffect(() => {
    let visible = true;
    setSource(null);
    MediaScanner.getThumbnail(volume, id, isVideo).then(
      (uri) => visible && setSource(uri),
      () => {}, // The grey square stays.
    );
    return () => {
      visible = false;
    };
  }, [volume, id, isVideo]);
  return (
    <View style={styles.thumbnail}>
      {source && <Image source={{ uri: source }} style={StyleSheet.absoluteFill} />}
      {isVideo && <Text style={styles.video}>Video</Text>}
    </View>
  );
}

function FileRow({ item, onPress }: { item: Item; onPress: (item: Item) => void }) {
  const { path, size } = item.record;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => onPress(item)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Thumbnail item={item} />
      <View style={styles.rowText}>
        <Text numberOfLines={1} style={styles.fileName}>
          {nameOf(path)}
        </Text>
        <Text numberOfLines={1} style={styles.folder}>
          {folderOf(path)}
        </Text>
      </View>
      <Text style={styles.size}>{formatBytes(size)}</Text>
    </Pressable>
  );
}

function Details({ item, onClose }: { item: Item; onClose: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const { record, id, isVideo, group } = item;
  const show = () => {
    try {
      MediaScanner.showInGallery(record.volume, id, isVideo);
    } catch (cause) {
      setError(messageOf(cause));
    }
  };
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <ScrollView contentContainerStyle={styles.sheetContent}>
            <Text accessibilityRole="header" style={styles.sheetTitle}>
              {nameOf(record.path)}
            </Text>
            <Body tone="muted">
              {folderOf(record.path)}, {formatBytes(record.size)}
            </Body>
            {group === 'changed' && <Notice>{EXPLANATIONS.changed}</Notice>}
            {group === 'not-found' && <Body>{EXPLANATIONS['not-found']}</Body>}
            {group === 'not-checked' && <Notice>{explainReason(record.reason)}</Notice>}
            {group === 'identical' &&
              record.copies?.map((copy) => (
                <View key={copy.path} style={styles.copy}>
                  <Body>{copy.path}</Body>
                  <Body tone="muted">
                    {copy.drive}, seen {dateOf(copy.seenAt)}
                  </Body>
                </View>
              ))}
            {error && <Body tone="error">{error}</Body>}
            <Button label="Open in gallery" onPress={show} />
            <Button label="Close" secondary onPress={onClose} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

/** What is still true about the results, in a few sentences. */
function Info({ results, missing }: { results: Results; missing: number | null }) {
  const { header, records } = results;
  const incomplete = header.searched.some((folder) => !folder.complete);
  const otherPhone = records.length > 0 && missing === records.length;
  return (
    <View style={styles.info}>
      <Body tone="muted">
        Compared {dateOf(header.comparedAt)}, with a phone scan from{' '}
        {dateOf(header.phone.scannedAt)}
      </Body>
      {incomplete && <Notice>Some folders on the computer were not searched completely.</Notice>}
      {otherPhone && (
        <Notice>
          None of these files are on this phone. The results are for: {header.phone.deviceName}.
        </Notice>
      )}
      {!otherPhone && missing !== null && missing > 0 && (
        <Body tone="muted">
          {formatFiles(missing)} from the results {missing === 1 ? 'is' : 'are'} no longer on this
          phone, or not shared with FileTwin.
        </Body>
      )}
    </View>
  );
}

export function ResultsScreen({ results, onClose }: { results: Results; onClose: () => void }) {
  const [current, setCurrent] = useState<CurrentFiles | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [group, setGroup] = useState<Group>('identical');
  const [sort, setSort] = useState<Sort>('size');
  const [open, setOpen] = useState<Item | null>(null);

  // Read again on every return, because the user may have removed files in their gallery.
  const refresh = useCallback(() => {
    MediaScanner.getCurrentFiles().then(
      (files) => {
        setCurrent(files);
        setError(files ? null : 'FileTwin has no access to your photos and videos.');
      },
      (cause) => setError(messageOf(cause)),
    );
  }, []);
  useEffect(() => {
    refresh();
    const visible = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => {
      visible.remove();
      back.remove();
    };
  }, [refresh, onClose]);

  const matched = useMemo(
    () => current && matchCurrent(results.records, current),
    [results, current],
  );
  const items = useMemo(
    () => (matched ? select(matched.items, group, sort) : []),
    [matched, group, sort],
  );
  const groups = GROUPS.filter((name) => name !== 'changed' || matched?.totals.changed.files);

  return (
    <View style={styles.screen}>
      <View style={styles.heading}>
        <Pressable accessibilityRole="button" onPress={onClose} hitSlop={12}>
          <Text style={styles.link}>Back</Text>
        </Pressable>
        <Text accessibilityRole="header" style={styles.title}>
          Results
        </Text>
      </View>
      <Info results={results} missing={matched?.missing ?? null} />
      {error && (
        <View style={styles.info}>
          <Body tone="error">{error}</Body>
        </View>
      )}
      {matched && (
        <>
          <View accessibilityRole="tablist" style={styles.tabs}>
            {groups.map((name) => {
              const { files, bytes } = matched.totals[name];
              return (
                <Pressable
                  key={name}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: name === group }}
                  accessibilityLabel={`${LABELS[name]}: ${formatFiles(files)}`}
                  onPress={() => setGroup(name)}
                  style={[styles.tab, name === group && styles.selected]}
                >
                  <Text style={styles.count}>{formatCount(files)}</Text>
                  <Text style={styles.tabLabel}>{LABELS[name]}</Text>
                  <Text style={styles.tabLabel}>{formatBytes(bytes)}</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.info}>
            <Body tone="muted">{EXPLANATIONS[group]}</Body>
            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              onPress={() => setSort(sort === 'size' ? 'path' : 'size')}
            >
              <Text style={styles.link}>
                {sort === 'size' ? 'Largest first. Sort by folder' : 'By folder. Sort by size'}
              </Text>
            </Pressable>
          </View>
          <FlatList
            key={`${group} ${sort}`}
            data={items}
            style={styles.list}
            contentContainerStyle={styles.listContent}
            keyExtractor={(item) => item.key}
            getItemLayout={(_, index) => ({
              length: ROW_HEIGHT,
              offset: ROW_HEIGHT * index,
              index,
            })}
            renderItem={({ item }) => <FileRow item={item} onPress={setOpen} />}
            ListEmptyComponent={<Text style={styles.empty}>No files</Text>}
            initialNumToRender={10}
            windowSize={5}
          />
        </>
      )}
      {open && <Details item={open} onClose={() => setOpen(null)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  heading: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8, gap: 4 },
  link: { fontSize: 15, fontWeight: '600', color: colors.accent },
  title: { fontSize: 24, fontWeight: '700', color: colors.text },
  info: { paddingHorizontal: 20, paddingBottom: 10, gap: 8 },
  tabs: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 12 },
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: colors.card,
  },
  selected: { borderColor: colors.accent },
  count: { fontSize: 18, fontWeight: '700', color: colors.text },
  tabLabel: { fontSize: 12, color: colors.muted },
  list: { flex: 1, backgroundColor: colors.card },
  listContent: { paddingBottom: 72 },
  empty: { padding: 32, textAlign: 'center', fontSize: 15, color: colors.muted },
  row: {
    height: ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.track,
  },
  pressed: { backgroundColor: colors.accentPage },
  thumbnail: {
    width: 56,
    height: 56,
    borderRadius: 8,
    overflow: 'hidden',
    justifyContent: 'flex-end',
    backgroundColor: colors.track,
  },
  video: {
    textAlign: 'center',
    fontSize: 11,
    color: '#FFFFFF',
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  rowText: { flex: 1, gap: 2 },
  fileName: { fontSize: 15, color: colors.text },
  folder: { fontSize: 13, color: colors.muted },
  size: { fontSize: 14, color: colors.text },
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  sheet: { maxHeight: '85%', borderRadius: 16, backgroundColor: colors.card },
  sheetContent: { padding: 20, gap: 12 },
  sheetTitle: { fontSize: 18, fontWeight: '600', color: colors.text },
  copy: { gap: 2 },
});
