import { folderTotals } from '@filetwin/core';
import { ltr } from '@filetwin/i18n';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  AppState,
  BackHandler,
  FlatList,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import MediaScanner, { type CurrentFiles } from '../modules/media-scanner';
import { FileRow, folderOf, nameOf, ROW_HEIGHT } from './files';
import { rightToLeft, text } from './i18n';
import {
  explainClues,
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
import { Body, Button, Notice, TopBar, themed } from './ui';

const dateOf = (time: string) => formatDate(Date.parse(time));

/** How far the sheet must be dragged down to close. Less, and it springs back. */
const CLOSE_DISTANCE = 120;

function Details({ item, onClose }: { item: Item; onClose: () => void }) {
  const styles = useStyles();
  const [error, setError] = useState<string | null>(null);
  const { height } = useWindowDimensions();
  const offset = useRef(new Animated.Value(height)).current;
  useEffect(() => {
    Animated.spring(offset, { toValue: 0, bounciness: 0, useNativeDriver: true }).start();
  }, [offset]);
  const close = useCallback(
    () =>
      Animated.timing(offset, { toValue: height, duration: 180, useNativeDriver: true }).start(() =>
        onClose(),
      ),
    [offset, height, onClose],
  );
  const drag = useMemo(() => {
    const back = () => Animated.spring(offset, { toValue: 0, useNativeDriver: true }).start();
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, move) => move.dy > 4,
      onPanResponderMove: (_, move) => offset.setValue(Math.max(0, move.dy)),
      onPanResponderRelease: (_, move) =>
        move.dy > CLOSE_DISTANCE || move.vy > 1.2 ? close() : back(),
      onPanResponderTerminate: back,
    });
  }, [offset, close]);
  const { record, id, isVideo, group } = item;
  const all = text();
  const t = all.phone.results;
  const show = () => {
    try {
      MediaScanner.showInGallery(record.volume, id, isVideo);
    } catch (cause) {
      setError(messageOf(cause));
    }
  };
  return (
    <Modal transparent animationType="fade" onRequestClose={close}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessible={false} />
        <Animated.View style={[styles.sheet, { transform: [{ translateY: offset }] }]}>
          <View
            {...drag.panHandlers}
            style={styles.handleArea}
            accessible
            accessibilityLabel={t.drag}
          >
            <View style={styles.handle} />
          </View>
          <ScrollView contentContainerStyle={styles.sheetContent}>
            <Text accessibilityRole="header" style={styles.sheetTitle}>
              {ltr(nameOf(record.path))}
            </Text>
            <Body tone="muted">
              {ltr(folderOf(record.path))}
              {all.common.listSeparator}
              {formatBytes(record.size)}
            </Body>
            {group === 'changed' && <Notice>{t.explanations.changed}</Notice>}
            {group === 'not-found' && <Body>{t.explanations['not-found']}</Body>}
            {group === 'not-checked' && <Notice>{explainReason(record.reason)}</Notice>}
            {group === 'probable' && <Notice>{t.explanations.probable}</Notice>}
            {group === 'probable' &&
              record.suggestions?.map((suggestion) => (
                <View key={suggestion.path} style={styles.copy}>
                  <Body>{ltr(suggestion.path)}</Body>
                  <Body tone="muted">
                    {t.suggestion(
                      explainClues(suggestion.clues),
                      suggestion.size,
                      dateOf(suggestion.seenAt),
                    )}
                  </Body>
                  {suggestion.decision === 'same' && <Body>{t.saidSame}</Body>}
                </View>
              ))}
            {group === 'identical' &&
              record.copies?.map((copy) => (
                <View key={copy.path} style={styles.copy}>
                  <Body>{ltr(copy.path)}</Body>
                  <Body tone="muted">{t.seen(copy.drive, dateOf(copy.seenAt))}</Body>
                </View>
              ))}
            {error && <Body tone="error">{error}</Body>}
            <Button label={t.openGallery} onPress={show} />
            <Button label={all.common.close} secondary onPress={close} />
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

/** What is still true about the results, in a few sentences. */
function Info({ results, missing }: { results: Results; missing: number | null }) {
  const styles = useStyles();
  const { header, records } = results;
  const incomplete = header.searched.some((folder) => !folder.complete);
  const otherPhone = records.length > 0 && missing === records.length;
  const t = text().phone.results;
  return (
    <View style={styles.info}>
      <Body tone="muted">
        {t.compared(dateOf(header.comparedAt), dateOf(header.phone.scannedAt))}
      </Body>
      {incomplete && <Notice>{t.incomplete}</Notice>}
      {otherPhone && <Notice>{t.otherPhone(header.phone.deviceName)}</Notice>}
      {!otherPhone && missing !== null && missing > 0 && (
        <Body tone="muted">{t.missing(missing)}</Body>
      )}
    </View>
  );
}

export function ResultsScreen({ results, onClose }: { results: Results; onClose: () => void }) {
  const styles = useStyles();
  const [current, setCurrent] = useState<CurrentFiles | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [group, setGroup] = useState<Group>('identical');
  const [sort, setSort] = useState<Sort>('size');
  const [open, setOpen] = useState<Item | null>(null);
  // By folder, one level: a phone's media sits in a few shallow folders (BR-UI-08).
  const [view, setView] = useState<'list' | 'folders'>('list');
  const [folder, setFolder] = useState<string | null>(null);
  const t = text().phone.results;

  // Read again on every return, because the user may have removed files in their gallery.
  const refresh = useCallback(() => {
    MediaScanner.getCurrentFiles().then(
      (files) => {
        setCurrent(files);
        setError(files ? null : text().phone.results.noAccess);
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
  const folders = useMemo(
    () =>
      folderTotals(
        items.map((item) => ({ path: item.record.path, size: item.record.size, item })),
        '/',
      ),
    [items],
  );
  const inFolder = folders.find((candidate) => candidate.path === folder);
  // Groups that are often empty are only shown when they are not.
  const groups = GROUPS.filter(
    (name) => !['changed', 'probable'].includes(name) || matched?.totals[name].files,
  );

  return (
    <View style={styles.screen}>
      <TopBar title={t.title} onBack={onClose} />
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
                  accessibilityLabel={t.tab(t.groups[name], files)}
                  onPress={() => {
                    setGroup(name);
                    setFolder(null);
                  }}
                  style={[styles.tab, name === group && styles.selected]}
                >
                  <Text style={styles.count}>{formatCount(files)}</Text>
                  <Text style={styles.tabLabel}>{t.groups[name]}</Text>
                  <Text style={styles.tabLabel}>{formatBytes(bytes)}</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.info}>
            <Body tone="muted">{t.explanations[group]}</Body>
            <View style={styles.switch} accessibilityRole="radiogroup">
              {(['list', 'folders'] as const).map((option) => (
                <Pressable
                  key={option}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: view === option }}
                  hitSlop={6}
                  onPress={() => {
                    setView(option);
                    setFolder(null);
                  }}
                  style={[styles.chip, view === option && styles.chipSelected]}
                >
                  <Text style={[styles.chipText, view === option && styles.chipTextSelected]}>
                    {t.view[option]}
                  </Text>
                </Pressable>
              ))}
            </View>
            {view === 'list' && (
              <Pressable
                accessibilityRole="button"
                hitSlop={8}
                onPress={() => setSort(sort === 'size' ? 'path' : 'size')}
              >
                <Text style={styles.link}>{sort === 'size' ? t.bySize : t.byFolder}</Text>
              </Pressable>
            )}
            {view === 'folders' && inFolder && (
              <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setFolder(null)}>
                <Text style={styles.link}>
                  {rightToLeft() ? '→' : '←'} {t.allFolders}
                </Text>
              </Pressable>
            )}
          </View>
          {view === 'folders' && !inFolder && (
            <FlatList
              key={`folders ${group}`}
              data={folders}
              style={styles.list}
              contentContainerStyle={styles.listContent}
              keyExtractor={(entry) => entry.path}
              renderItem={({ item: entry }) => {
                const name = entry.path ? ltr(entry.path) : text().phone.overview.mainFolder;
                return (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t.folder(name, entry.files.length, entry.bytes)}
                    onPress={() => setFolder(entry.path)}
                    style={({ pressed }) => [styles.folder, pressed && styles.pressed]}
                  >
                    <Text numberOfLines={2} style={styles.folderName}>
                      {name}
                    </Text>
                    <Text style={styles.folderTotal}>
                      {formatFiles(entry.files.length)}, {formatBytes(entry.bytes)}
                    </Text>
                  </Pressable>
                );
              }}
              ListEmptyComponent={<Text style={styles.empty}>{t.noFiles}</Text>}
            />
          )}
          {(view === 'list' || inFolder) && (
            <FlatList
              key={`${group} ${sort} ${folder}`}
              data={inFolder ? inFolder.files.map(({ item }) => item) : items}
              style={styles.list}
              contentContainerStyle={styles.listContent}
              keyExtractor={(item) => item.key}
              getItemLayout={(_, index) => ({
                length: ROW_HEIGHT,
                offset: ROW_HEIGHT * index,
                index,
              })}
              renderItem={({ item }) => (
                <FileRow
                  volume={item.record.volume}
                  path={item.record.path}
                  size={item.record.size}
                  id={item.id}
                  isVideo={item.isVideo}
                  onPress={() => setOpen(item)}
                />
              )}
              ListEmptyComponent={<Text style={styles.empty}>{t.noFiles}</Text>}
              initialNumToRender={10}
              windowSize={5}
            />
          )}
        </>
      )}
      {open && <Details item={open} onClose={() => setOpen(null)} />}
    </View>
  );
}

const useStyles = themed((colors) =>
  StyleSheet.create({
    screen: { flex: 1 },
    heading: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8, gap: 4 },
    link: { fontSize: 15, fontWeight: '600', color: colors.accent },
    title: { fontSize: 24, fontWeight: '700', color: colors.text },
    info: { paddingHorizontal: 20, paddingBottom: 10, gap: 8 },
    switch: { flexDirection: 'row', gap: 8 },
    chip: {
      paddingHorizontal: 16,
      paddingVertical: 6,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.accent,
    },
    chipSelected: { backgroundColor: colors.accent },
    chipText: { fontSize: 14, fontWeight: '600', color: colors.accent },
    chipTextSelected: { color: colors.onAccent },
    folder: {
      minHeight: 64,
      justifyContent: 'center',
      gap: 2,
      paddingHorizontal: 16,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.track,
    },
    pressed: { backgroundColor: colors.accentPage },
    folderName: { fontSize: 15, fontWeight: '600', color: colors.text },
    folderTotal: { fontSize: 13, color: colors.muted },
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
    backdrop: {
      flex: 1,
      justifyContent: 'flex-end',
      backgroundColor: 'rgba(0, 0, 0, 0.5)',
    },
    sheet: {
      maxHeight: '85%',
      borderTopLeftRadius: 16,
      borderTopRightRadius: 16,
      backgroundColor: colors.card,
    },
    handleArea: { alignItems: 'center', paddingTop: 12, paddingBottom: 4 },
    handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.muted },
    // The bottom space keeps the last button above Android's navigation bar.
    sheetContent: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 56, gap: 12 },
    sheetTitle: { fontSize: 18, fontWeight: '600', color: colors.text },
    copy: { gap: 2 },
  }),
);
