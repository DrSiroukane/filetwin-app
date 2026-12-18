import { DESCENDING_FIRST, SORTS, type SortKey } from '@filetwin/core';
import { type ReactNode, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import MediaScanner from '../modules/media-scanner';
import { text } from './i18n';
import type { Browsing, KindFilter } from './results';
import { formatCount } from './text';
import { Button, themed, useBottomInset, useColors } from './ui';

/** The ways to show files, as in a file manager. */
export const VIEWS = ['grid', 'list', 'details', 'folders'] as const;
export type ViewMode = (typeof VIEWS)[number];

/** Grid first, as in a gallery, until the user chooses (remembered). */
export function savedView(): ViewMode {
  try {
    const saved = MediaScanner.getViewSetting('resultsView');
    return VIEWS.find((view) => view === saved) ?? 'grid';
  } catch {
    return 'grid';
  }
}

export function savedSort(): SortKey {
  try {
    const saved = MediaScanner.getViewSetting('resultsSort');
    return SORTS.find((sort) => sort === saved) ?? 'size';
  } catch {
    return 'size';
  }
}

/** Drawn with boxes, so it looks the same on every phone and takes the theme's colours. */
function ViewIcon({ view, color }: { view: ViewMode; color: string }) {
  const box = (style: object, key?: number) => (
    <View key={key} style={[{ backgroundColor: color, borderRadius: 1 }, style]} />
  );
  if (view === 'grid') {
    return (
      <View style={icon.grid}>{[0, 1, 2, 3].map((i) => box({ width: 8, height: 8 }, i))}</View>
    );
  }
  if (view === 'folders') {
    return (
      <View style={icon.frame}>
        {box({ width: 8, height: 3, borderRadius: 1 })}
        {box({ width: 18, height: 11, marginTop: 1 })}
      </View>
    );
  }
  const lines = view === 'list' ? [0, 1, 2] : [0, 1, 2, 3];
  return (
    <View style={icon.lines}>
      {lines.map((i) => (
        <View key={i} style={icon.line}>
          {view === 'list' && box({ width: 5, height: 5 })}
          {box({ flex: 1, height: view === 'list' ? 3 : 2 })}
        </View>
      ))}
    </View>
  );
}

const icon = StyleSheet.create({
  grid: { width: 18, height: 18, flexDirection: 'row', flexWrap: 'wrap', gap: 2 },
  frame: { width: 18, height: 16, justifyContent: 'center' },
  lines: { width: 18, height: 18, justifyContent: 'space-around' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 2 },
});

/** A sheet from the bottom, for the sort and the filters. */
function Sheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const styles = useStyles();
  const inset = useBottomInset();
  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessible={false} />
        <View style={[styles.sheet, { paddingBottom: inset + 16 }]}>
          <Text accessibilityRole="header" style={styles.sheetTitle}>
            {title}
          </Text>
          <ScrollView contentContainerStyle={styles.sheetContent}>{children}</ScrollView>
          <Button label={text().common.close} secondary onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

/** A choice among several, as a rounded chip. */
function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      hitSlop={4}
      onPress={onPress}
      style={[styles.chip, selected && styles.chipSelected]}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </Pressable>
  );
}

interface BrowseBarProps {
  view: ViewMode;
  onView: (view: ViewMode) => void;
  browsing: Browsing;
  onBrowsing: (browsing: Browsing) => void;
  /** The years the group's files are from, newest first. */
  years: number[];
}

/** Search, the view, the sort and the filters, above the files. */
export function BrowseBar({ view, onView, browsing, onBrowsing, years }: BrowseBarProps) {
  const styles = useStyles();
  const colors = useColors();
  const [open, setOpen] = useState<'sort' | 'filters' | null>(null);
  const all = text();
  const t = all.common.browse;
  const change = (part: Partial<Browsing>) => onBrowsing({ ...browsing, ...part });
  const descending = DESCENDING_FIRST[browsing.sort] !== browsing.reversed;
  const filters = (browsing.kind === null ? 0 : 1) + (browsing.year === null ? 0 : 1);
  const kinds: { value: KindFilter; label: string }[] = [
    { value: null, label: t.allKinds },
    { value: 'photos', label: all.phone.results.kinds.photos },
    { value: 'videos', label: all.phone.results.kinds.videos },
  ];

  return (
    <View style={styles.bar}>
      <TextInput
        value={browsing.search}
        onChangeText={(search) => change({ search })}
        placeholder={all.phone.results.search}
        placeholderTextColor={colors.muted}
        accessibilityLabel={all.phone.results.search}
        style={styles.search}
        autoCorrect={false}
        returnKeyType="search"
      />
      <View style={styles.tools}>
        <View
          style={styles.views}
          accessibilityRole="radiogroup"
          accessibilityLabel={t.views.label}
        >
          {VIEWS.map((option) => (
            <Pressable
              key={option}
              accessibilityRole="radio"
              accessibilityLabel={t.views[option]}
              accessibilityState={{ checked: view === option }}
              hitSlop={4}
              onPress={() => onView(option)}
              style={[styles.view, view === option && styles.viewSelected]}
            >
              <ViewIcon view={option} color={view === option ? colors.onAccent : colors.text} />
            </Pressable>
          ))}
        </View>
        <View style={styles.spacer} />
        {view !== 'folders' && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t.sort.label} ${t.sort[browsing.sort]}`}
            hitSlop={6}
            onPress={() => setOpen('sort')}
            style={styles.tool}
          >
            <Text style={styles.toolText}>
              {descending ? '↓' : '↑'} {t.sort[browsing.sort]}
            </Text>
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          hitSlop={6}
          onPress={() => setOpen('filters')}
          style={[styles.tool, filters > 0 && styles.toolActive]}
        >
          <Text style={[styles.toolText, filters > 0 && styles.toolTextActive]}>
            {filters > 0 ? `${t.filters} · ${formatCount(filters)}` : t.filters}
          </Text>
        </Pressable>
      </View>
      {open === 'sort' && (
        <Sheet title={t.sort.label} onClose={() => setOpen(null)}>
          <View style={styles.chips} accessibilityRole="radiogroup">
            {SORTS.map((sort) => (
              <Chip
                key={sort}
                label={t.sort[sort]}
                selected={browsing.sort === sort}
                onPress={() => change({ sort, reversed: false })}
              />
            ))}
          </View>
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: browsing.reversed }}
            onPress={() => change({ reversed: !browsing.reversed })}
            style={styles.reverse}
          >
            <Text style={styles.reverseText}>{t.reverse}</Text>
            <Text style={styles.reverseText}>{browsing.reversed ? '☑' : '☐'}</Text>
          </Pressable>
        </Sheet>
      )}
      {open === 'filters' && (
        <Sheet title={t.filters} onClose={() => setOpen(null)}>
          <Text style={styles.label}>{t.kind}</Text>
          <View style={styles.chips} accessibilityRole="radiogroup">
            {kinds.map(({ value, label }) => (
              <Chip
                key={label}
                label={label}
                selected={browsing.kind === value}
                onPress={() => change({ kind: value })}
              />
            ))}
          </View>
          {years.length > 0 && (
            <>
              <Text style={styles.label}>{t.year}</Text>
              <View style={styles.chips} accessibilityRole="radiogroup">
                <Chip
                  label={t.allYears}
                  selected={browsing.year === null}
                  onPress={() => change({ year: null })}
                />
                {years.map((year) => (
                  <Chip
                    key={year}
                    label={String(year)}
                    selected={browsing.year === year}
                    onPress={() => change({ year })}
                  />
                ))}
              </View>
            </>
          )}
          {filters > 0 && (
            <Button label={t.clear} secondary onPress={() => change({ kind: null, year: null })} />
          )}
        </Sheet>
      )}
    </View>
  );
}

const useStyles = themed((colors) =>
  StyleSheet.create({
    bar: { paddingHorizontal: 16, paddingBottom: 8, gap: 8 },
    search: {
      height: 44,
      paddingHorizontal: 14,
      borderRadius: 22,
      fontSize: 15,
      color: colors.text,
      backgroundColor: colors.card,
      textAlign: 'auto',
    },
    tools: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    views: {
      flexDirection: 'row',
      borderRadius: 20,
      padding: 2,
      gap: 2,
      backgroundColor: colors.card,
    },
    view: {
      width: 40,
      height: 36,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
    },
    viewSelected: { backgroundColor: colors.accent },
    spacer: { flex: 1 },
    tool: {
      height: 36,
      paddingHorizontal: 12,
      borderRadius: 18,
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: colors.accent,
    },
    toolActive: { backgroundColor: colors.accent },
    toolText: { fontSize: 14, fontWeight: '600', color: colors.accent },
    toolTextActive: { color: colors.onAccent },
    backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0, 0, 0, 0.5)' },
    sheet: {
      maxHeight: '75%',
      gap: 12,
      paddingHorizontal: 20,
      paddingTop: 20,
      borderTopLeftRadius: 16,
      borderTopRightRadius: 16,
      backgroundColor: colors.card,
    },
    sheetTitle: { fontSize: 18, fontWeight: '600', color: colors.text },
    sheetContent: { gap: 12 },
    label: { fontSize: 14, fontWeight: '600', color: colors.muted },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: {
      paddingHorizontal: 16,
      paddingVertical: 8,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: colors.accent,
    },
    chipSelected: { backgroundColor: colors.accent },
    chipText: { fontSize: 14, fontWeight: '600', color: colors.accent },
    chipTextSelected: { color: colors.onAccent },
    reverse: {
      minHeight: 48,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    reverseText: { fontSize: 16, color: colors.text },
  }),
);
