import { byMonth, folderTotals, yearsOf } from '@filetwin/core';
import { ltr } from '@filetwin/i18n';
import { type ReactElement, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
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
import MediaScanner from '../modules/media-scanner';
import { BrowseBar, savedSort, savedView, type ViewMode } from './BrowseBar';
import { DetailRow, FileRow, folderOf, GridCell, nameOf } from './files';
import { rightToLeft, text } from './i18n';
import {
  type Browsing,
  type CurrentResults,
  explainClues,
  explainReason,
  FIRST_BROWSING,
  GROUPS,
  type Group,
  type Item,
  type Results,
  select,
} from './results';
import {
  formatBytes,
  formatCount,
  formatDate,
  formatDay,
  formatFiles,
  formatMonth,
  messageOf,
} from './text';
import { fileOf, moveToTrash, namesOf, restore } from './trash';
import {
  Body,
  Button,
  IconButton,
  Notice,
  TopBar,
  themed,
  useBottomInset,
  useSnackbar,
} from './ui';

const dateOf = (time: string) => formatDate(Date.parse(time));

/** How far the sheet must be dragged down to close. Less, and it springs back. */
const CLOSE_DISTANCE = 120;

function Details({
  item,
  onClose,
  onTrash,
}: {
  item: Item;
  onClose: () => void;
  /** Only for an identical file (BR-SAFE-04). */
  onTrash?: (() => void) | undefined;
}) {
  const styles = useStyles();
  const [error, setError] = useState<string | null>(null);
  const { height } = useWindowDimensions();
  const inset = useBottomInset();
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
          <ScrollView contentContainerStyle={[styles.sheetContent, { paddingBottom: inset + 16 }]}>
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
            {onTrash && <Button label={all.phone.trash.move} secondary onPress={onTrash} />}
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

/** How a file shows and answers a long press while files can be chosen. */
interface Selection {
  of: (item: Item) => { selected?: boolean | undefined; onLongPress?: (() => void) | undefined };
}

interface GridRow {
  key: string;
  /** A heading. */
  month?: number;
  cells?: Item[];
}

const GAP = 2;

/** Three squares a row, as in a gallery. Sorted by date, the months are headings. */
function Grid({
  items,
  months,
  header,
  onOpen,
  selection,
}: {
  items: Item[];
  months: boolean;
  header: ReactElement;
  onOpen: (item: Item) => void;
  selection: Selection;
}) {
  const styles = useStyles();
  const { width } = useWindowDimensions();
  const side = Math.floor((width - 2 * GAP) / 3);
  const rows = useMemo(() => {
    const parts = months ? byMonth(items, (item) => item.time) : [{ month: -1, items }];
    const made: GridRow[] = [];
    for (const part of parts) {
      if (part.month >= 0) made.push({ key: `month ${part.month}`, month: part.month });
      for (let i = 0; i < part.items.length; i += 3) {
        const cells = part.items.slice(i, i + 3);
        made.push({ key: cells[0]?.key ?? String(i), cells });
      }
    }
    return made;
  }, [items, months]);
  const t = text().phone.results;
  return (
    <FlatList
      data={rows}
      style={styles.list}
      contentContainerStyle={styles.listContent}
      keyExtractor={(row) => row.key}
      ListHeaderComponent={header}
      renderItem={({ item: row }) =>
        row.cells ? (
          <View style={styles.gridRow}>
            {row.cells.map((item) => (
              <GridCell
                key={item.key}
                volume={item.record.volume}
                id={item.id}
                isVideo={item.isVideo}
                size={item.record.size}
                side={side}
                label={t.item(
                  ltr(nameOf(item.record.path)),
                  item.record.size,
                  formatDay(item.time),
                )}
                onPress={() => onOpen(item)}
                {...selection.of(item)}
              />
            ))}
          </View>
        ) : (
          <Text accessibilityRole="header" style={styles.month}>
            {formatMonth(row.month ?? 0)}
          </Text>
        )
      }
      ListEmptyComponent={<Text style={styles.empty}>{t.noFiles}</Text>}
      initialNumToRender={8}
      windowSize={5}
    />
  );
}

interface ResultsScreenProps {
  results: Results;
  /** Null while the phone's files are read. */
  matched: CurrentResults | null;
  error: string | null;
  /** Opens the trash. */
  onTrash: () => void;
  /** Files left the gallery or came back, so they are read again. */
  onChanged: () => void;
}

export function ResultsScreen({ results, matched, error, onTrash, onChanged }: ResultsScreenProps) {
  const styles = useStyles();
  const snackbar = useSnackbar();
  const [group, setGroup] = useState<Group>('identical');
  const [browsing, setBrowsing] = useState<Browsing>(() => ({
    ...FIRST_BROWSING,
    sort: savedSort(),
  }));
  const [view, setView] = useState<ViewMode>(savedView);
  const [open, setOpen] = useState<Item | null>(null);
  // By folder, one level: a phone's media sits in a few shallow folders (BR-UI-08).
  const [folder, setFolder] = useState<string | null>(null);
  // Identical files chosen to go to the trash together (BR-SAFE-04).
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const choosing = chosen.size > 0;
  const t = text().phone.results;
  const tr = text().phone.trash;
  const endChoosing = () => setChosen(new Set());
  const toggle = (item: Item) =>
    setChosen((current) => {
      const next = new Set(current);
      if (!next.delete(item.key)) next.add(item.key);
      return next;
    });
  const selection: Selection = {
    of: (item) =>
      group === 'identical'
        ? { selected: chosen.has(item.key), onLongPress: () => toggle(item) }
        : {},
  };
  /** A tap chooses while choosing, and otherwise opens the file's details. */
  const press = (item: Item) => (choosing ? toggle(item) : setOpen(item));

  /** BR-SAFE-04 to BR-SAFE-06: asked twice, then Android's trash, with a way back. */
  const trash = async (items: Item[]) => {
    try {
      const { moved, changed } = await moveToTrash(items, results);
      if (moved.length === 0 && changed.length === 0) return;
      setOpen(null);
      endChoosing();
      if (moved.length > 0) onChanged();
      const said = [
        moved.length === 1 ? tr.moved : moved.length > 1 && tr.movedMany(moved.length),
        items.length === 1 && changed.length === 1
          ? tr.changed
          : changed.length > 0 &&
            tr.leftOut(changed.length, namesOf(changed.map((item) => item.record.path))),
      ]
        .filter(Boolean)
        .join(' ');
      const back = moved.map(fileOf);
      snackbar(
        said,
        back.length > 0
          ? {
              label: tr.restore,
              run: () => {
                restore(back).then(
                  (done) => done && onChanged(),
                  (cause) => snackbar(messageOf(cause)),
                );
              },
            }
          : undefined,
      );
    } catch (cause) {
      snackbar(messageOf(cause));
    }
  };

  const changeView = (next: ViewMode) => {
    setView(next);
    setFolder(null);
    endChoosing();
    remember('resultsView', next);
  };
  const changeBrowsing = (next: Browsing) => {
    if (next.sort !== browsing.sort) remember('resultsSort', next.sort);
    setBrowsing(next);
    setFolder(null);
    endChoosing();
  };

  // Android's back gesture stops choosing, then leaves a folder.
  useEffect(() => {
    if (folder === null && !choosing) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (choosing) setChosen(new Set());
      else setFolder(null);
      return true;
    });
    return () => back.remove();
  }, [folder, choosing]);

  const years = useMemo(
    () => yearsOf(matched?.items.filter((item) => item.group === group) ?? [], (item) => item.time),
    [matched, group],
  );
  const items = useMemo(
    () => (matched ? select(matched.items, group, browsing) : []),
    [matched, group, browsing],
  );
  const folders = useMemo(
    () =>
      view === 'folders'
        ? folderTotals(
            items.map((item) => ({ path: item.record.path, size: item.record.size, item })),
            '/',
          )
        : [],
    [items, view],
  );
  const inFolder = folders.find((candidate) => candidate.path === folder);
  const shown = inFolder ? inFolder.files.map(({ item }) => item) : items;
  const chosenItems = items.filter((item) => chosen.has(item.key));
  const narrowed =
    browsing.search.trim() !== '' || browsing.kind !== null || browsing.year !== null;
  // Groups that are often empty are only shown when they are not.
  const groups = GROUPS.filter(
    (name) => !['changed', 'probable'].includes(name) || matched?.totals[name].files,
  );
  const listKey = `${view} ${group} ${JSON.stringify(browsing)} ${folder}`;

  const header = (
    <View style={styles.header}>
      <Info results={results} missing={matched?.missing ?? null} />
      <View style={styles.info}>
        <Body tone="muted">{t.explanations[group]}</Body>
        {narrowed && (
          <Body>
            {text().common.browse.shown(
              items.length,
              items.reduce((bytes, item) => bytes + item.record.size, 0),
            )}
          </Body>
        )}
        {view === 'folders' && inFolder && (
          <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setFolder(null)}>
            <Text style={styles.link}>
              {rightToLeft() ? '→' : '←'} {t.allFolders}
            </Text>
          </Pressable>
        )}
      </View>
    </View>
  );

  return (
    <View style={styles.screen}>
      <TopBar title={t.title}>
        <IconButton label={text().phone.trash.title} glyph={'\u{1F5D1}\uFE0F'} onPress={onTrash} />
      </TopBar>
      {error && (
        <View style={styles.info}>
          <Body tone="error">{error}</Body>
        </View>
      )}
      {!matched && !error && <Info results={results} missing={null} />}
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
                    endChoosing();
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
          {choosing ? (
            <View style={styles.choosing}>
              <View style={styles.choosingLine}>
                <IconButton label={tr.endSelection} glyph="✕" onPress={endChoosing} />
                <Text style={styles.choosingText}>
                  {tr.selected(
                    chosenItems.length,
                    chosenItems.reduce((bytes, item) => bytes + item.record.size, 0),
                  )}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  hitSlop={8}
                  onPress={() => setChosen(new Set(shown.map((item) => item.key)))}
                >
                  <Text style={styles.link}>{tr.selectAll}</Text>
                </Pressable>
              </View>
              <Button label={tr.move} onPress={() => trash(chosenItems)} />
            </View>
          ) : (
            <BrowseBar
              view={view}
              onView={changeView}
              browsing={browsing}
              onBrowsing={changeBrowsing}
              years={years}
            />
          )}
          {view === 'grid' && (
            <Grid
              key={listKey}
              items={items}
              months={browsing.sort === 'date'}
              header={header}
              onOpen={press}
              selection={selection}
            />
          )}
          {view === 'folders' && !inFolder && (
            <FlatList
              key={listKey}
              data={folders}
              style={styles.list}
              contentContainerStyle={styles.listContent}
              keyExtractor={(entry) => entry.path}
              ListHeaderComponent={header}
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
              key={listKey}
              data={shown}
              style={styles.list}
              contentContainerStyle={styles.listContent}
              keyExtractor={(item) => item.key}
              ListHeaderComponent={header}
              renderItem={({ item }) => (
                <FileRow
                  volume={item.record.volume}
                  path={item.record.path}
                  size={item.record.size}
                  id={item.id}
                  isVideo={item.isVideo}
                  onPress={() => press(item)}
                  {...selection.of(item)}
                />
              )}
              ListEmptyComponent={<Text style={styles.empty}>{t.noFiles}</Text>}
              initialNumToRender={10}
              windowSize={5}
            />
          )}
          {view === 'details' && (
            <FlatList
              key={listKey}
              data={items}
              style={styles.list}
              contentContainerStyle={styles.listContent}
              keyExtractor={(item) => item.key}
              ListHeaderComponent={header}
              renderItem={({ item }) => (
                <DetailRow
                  path={item.record.path}
                  size={item.record.size}
                  date={`${formatDay(item.time)}${text().common.listSeparator}${ltr(folderOf(item.record.path))}`}
                  onPress={() => press(item)}
                  {...selection.of(item)}
                />
              )}
              ListEmptyComponent={<Text style={styles.empty}>{t.noFiles}</Text>}
              initialNumToRender={16}
              windowSize={5}
            />
          )}
        </>
      )}
      {open && (
        <Details
          item={open}
          onClose={() => setOpen(null)}
          onTrash={open.group === 'identical' ? () => trash([open]) : undefined}
        />
      )}
    </View>
  );
}

const remember = (key: 'resultsView' | 'resultsSort', value: string) => {
  try {
    MediaScanner.setViewSetting(key, value);
  } catch {
    // Only the next visit would forget it.
  }
};

const useStyles = themed((colors) =>
  StyleSheet.create({
    screen: { flex: 1 },
    heading: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8, gap: 4 },
    link: { fontSize: 15, fontWeight: '600', color: colors.accent },
    title: { fontSize: 24, fontWeight: '700', color: colors.text },
    info: { paddingHorizontal: 20, paddingBottom: 10, gap: 8 },
    header: { paddingTop: 12, backgroundColor: colors.page },
    choosing: { paddingHorizontal: 16, paddingBottom: 8, gap: 8 },
    choosingLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    choosingText: { flex: 1, fontSize: 16, fontWeight: '600', color: colors.text },
    gridRow: { flexDirection: 'row', gap: GAP, marginBottom: GAP },
    month: {
      paddingHorizontal: 16,
      paddingTop: 16,
      paddingBottom: 8,
      fontSize: 16,
      fontWeight: '700',
      color: colors.text,
    },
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
    listContent: { paddingBottom: 16 },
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
    sheetContent: { paddingHorizontal: 20, paddingTop: 8, gap: 12 },
    sheetTitle: { fontSize: 18, fontWeight: '600', color: colors.text },
    copy: { gap: 2 },
  }),
);
