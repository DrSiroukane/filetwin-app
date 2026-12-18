import type { ResultRecord } from '@filetwin/core';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import MediaScanner, { type Overview } from '../modules/media-scanner';
import { FileRow, ROW_HEIGHT } from './files';
import { text } from './i18n';
import { labelFiles, share } from './overview';
import { formatBytes, formatFiles, messageOf } from './text';
import { Body, Row, TopBar, themed } from './ui';

type Tab = 'largest' | 'folders' | 'years';
const TABS: Tab[] = ['largest', 'folders', 'years'];

function Bar({
  label,
  files,
  bytes,
  largest,
}: {
  label: string;
  files: number;
  bytes: number;
  largest: number;
}) {
  const styles = useStyles();
  return (
    <View
      style={styles.bar}
      accessible
      accessibilityLabel={text().phone.overview.bar(label, files, bytes)}
    >
      <View style={styles.barText}>
        <Text numberOfLines={2} style={styles.barLabel}>
          {label}
        </Text>
        <Text style={styles.barSize}>{formatBytes(bytes)}</Text>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${share(bytes, largest) * 100}%` }]} />
      </View>
      <Text style={styles.files}>{formatFiles(files)}</Text>
    </View>
  );
}

const TONES = {
  identical: 'success',
  probable: 'accent',
  'not-found': 'warning',
  'not-checked': 'muted',
} as const;

const badgeOf = (result: ResultRecord['result'] | undefined) =>
  result && { text: text().phone.overview.results[result], tone: TONES[result] };

interface OverviewScreenProps {
  overview: Overview;
  /** The last results from the computer, to say which large files have a copy. */
  records: ResultRecord[] | undefined;
}

/** The Space tab: how much the photos and videos take, and where. */
export function OverviewScreen({ overview, records }: OverviewScreenProps) {
  const styles = useStyles();
  const [view, setView] = useState<Tab>('largest');
  const t = text().phone.overview;
  const home = text().phone.home;
  const [error, setError] = useState<string | null>(null);
  const labels = useMemo(() => labelFiles(overview.largest, records), [overview, records]);
  const { folders, years, largest, otherFolders } = overview;
  const totals =
    view === 'folders'
      ? folders.map(({ name, ...total }) => ({ ...total, label: name || t.mainFolder }))
      : years.map(({ year, ...total }) => ({ ...total, label: String(year) }));
  const biggest = Math.max(0, ...totals.map((total) => total.bytes));

  const show = (volume: string, id: number, isVideo: boolean) => {
    try {
      setError(null);
      MediaScanner.showInGallery(volume, id, isVideo);
    } catch (cause) {
      setError(messageOf(cause));
    }
  };

  return (
    <View style={styles.screen}>
      <TopBar title={t.title} />
      <View style={styles.heading}>
        <View style={styles.totals}>
          <Row
            label={home.photos(overview.photos.files)}
            value={formatBytes(overview.photos.bytes)}
          />
          <Row
            label={home.videos(overview.videos.files)}
            value={formatBytes(overview.videos.bytes)}
          />
          <Row
            label={home.free}
            value={home.freeValue(overview.storage.free, overview.storage.total)}
          />
          <Body tone="muted">{home.notIncluded}</Body>
        </View>
        <Body tone="muted">{t.intro}</Body>
        {error && <Body tone="error">{error}</Body>}
      </View>
      <View accessibilityRole="tablist" style={styles.tabs}>
        {TABS.map((name) => (
          <Pressable
            key={name}
            accessibilityRole="tab"
            accessibilityState={{ selected: name === view }}
            onPress={() => setView(name)}
            style={[styles.tab, name === view && styles.selected]}
          >
            <Text style={[styles.tabLabel, name === view && styles.selectedLabel]}>
              {t.tabs[name]}
            </Text>
          </Pressable>
        ))}
      </View>
      {view === 'largest' && (
        <FlatList
          data={largest}
          style={styles.list}
          contentContainerStyle={styles.listContent}
          keyExtractor={(file) => `${file.volume}\n${file.path}`}
          getItemLayout={(_, index) => ({ length: ROW_HEIGHT, offset: ROW_HEIGHT * index, index })}
          renderItem={({ item }) => (
            <FileRow
              {...item}
              badge={badgeOf(labels.get(`${item.volume}\n${item.path}`))}
              onPress={() => show(item.volume, item.id, item.isVideo)}
            />
          )}
          ListEmptyComponent={<Text style={styles.empty}>{t.none}</Text>}
        />
      )}
      {view !== 'largest' && (
        <FlatList
          data={totals}
          style={styles.list}
          contentContainerStyle={styles.listContent}
          keyExtractor={(total) => total.label}
          renderItem={({ item }) => (
            <Bar label={item.label} files={item.files} bytes={item.bytes} largest={biggest} />
          )}
          ListFooterComponent={
            view === 'folders' && otherFolders > 0 ? (
              <Text style={styles.empty}>{t.smaller(otherFolders)}</Text>
            ) : undefined
          }
          ListEmptyComponent={<Text style={styles.empty}>{t.none}</Text>}
        />
      )}
    </View>
  );
}

const useStyles = themed((colors) =>
  StyleSheet.create({
    screen: { flex: 1 },
    heading: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12, gap: 6 },
    link: { fontSize: 15, fontWeight: '600', color: colors.accent },
    title: { fontSize: 24, fontWeight: '700', color: colors.text },
    tabs: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 12 },
    tab: {
      flex: 1,
      alignItems: 'center',
      paddingVertical: 10,
      borderRadius: 12,
      backgroundColor: colors.card,
    },
    selected: { backgroundColor: colors.accent },
    tabLabel: { fontSize: 15, fontWeight: '600', color: colors.text },
    selectedLabel: { color: colors.onAccent },
    list: { flex: 1, backgroundColor: colors.card },
    listContent: { paddingBottom: 16 },
    totals: { gap: 6, padding: 16, borderRadius: 16, backgroundColor: colors.card },
    empty: { padding: 24, textAlign: 'center', fontSize: 14, color: colors.muted },
    bar: {
      paddingHorizontal: 16,
      paddingVertical: 12,
      gap: 6,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.track,
    },
    barText: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
    barLabel: { flex: 1, fontSize: 15, color: colors.text },
    barSize: { fontSize: 15, fontWeight: '600', color: colors.text },
    track: { height: 8, borderRadius: 4, backgroundColor: colors.track, overflow: 'hidden' },
    fill: { height: 8, borderRadius: 4, backgroundColor: colors.accent },
    files: { fontSize: 13, color: colors.muted },
  }),
);
