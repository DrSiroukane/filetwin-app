import { ltr } from '@filetwin/i18n';
import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import MediaScanner from '../modules/media-scanner';
import { text } from './i18n';
import { formatBytes } from './text';
import { Badge, type BadgeTone, themed } from './ui';

export const ROW_HEIGHT = 76;
/** A row of the details view: name, size and date, without a picture. */
export const DETAIL_HEIGHT = 56;

export const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1);
export const folderOf = (path: string) =>
  path.slice(0, Math.max(path.lastIndexOf('/'), 0)) || text().phone.overview.mainFolder;

interface FileProps {
  volume: string;
  id: number;
  isVideo: boolean;
}

/** A small picture of a photo or video, loaded when it appears. */
export function Thumbnail({ volume, id, isVideo, size }: FileProps & { size?: number }) {
  const styles = useStyles();
  const [source, setSource] = useState<string | null>(null);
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
    <View
      style={[
        styles.thumbnail,
        size !== undefined && { width: size, height: size, borderRadius: 0 },
      ]}
    >
      {source && <Image source={{ uri: source }} style={StyleSheet.absoluteFill} />}
      {isVideo && <Text style={styles.video}>{text().phone.overview.video}</Text>}
    </View>
  );
}

/** Files can be chosen, to act on several at once. Undefined when choosing is not possible. */
interface Selectable {
  selected?: boolean | undefined;
  /** Starts choosing. */
  onLongPress?: (() => void) | undefined;
}

/** A tick on a chosen file. */
function Check() {
  const styles = useStyles();
  return (
    <View style={styles.check} importantForAccessibility="no">
      <Text style={styles.checkMark}>✓</Text>
    </View>
  );
}

type FileRowProps = FileProps & {
  path: string;
  size: number;
  /** Shown under the name, instead of the folder. */
  note?: string | undefined;
  /** What the computer's results say about the file. */
  badge?: { text: string; tone: BadgeTone } | undefined;
  onPress: () => void;
} & Selectable;

export function FileRow({
  path,
  size,
  note,
  badge,
  onPress,
  onLongPress,
  selected,
  ...file
}: FileRowProps) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole={selected === undefined ? 'button' : 'checkbox'}
      accessibilityState={selected === undefined ? undefined : { checked: selected }}
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [styles.row, (pressed || selected) && styles.pressed]}
    >
      <View>
        <Thumbnail {...file} />
        {selected && <Check />}
      </View>
      <View style={styles.text}>
        <Text numberOfLines={1} style={styles.name}>
          {ltr(nameOf(path))}
        </Text>
        {badge ? (
          <Badge text={badge.text} tone={badge.tone} />
        ) : (
          <Text numberOfLines={1} style={styles.detail}>
            {note ?? ltr(folderOf(path))}
          </Text>
        )}
      </View>
      <Text style={styles.size}>{formatBytes(size)}</Text>
    </Pressable>
  );
}

type CellProps = FileProps & {
  size: number;
  /** The width and height of the square. */
  side: number;
  label: string;
  onPress: () => void;
} & Selectable;

/** A square of the grid, as in a gallery, with the size of the file. */
export function GridCell({
  size,
  side,
  label,
  onPress,
  onLongPress,
  selected,
  ...file
}: CellProps) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole={selected === undefined ? 'button' : 'checkbox'}
      accessibilityState={selected === undefined ? undefined : { checked: selected }}
      accessibilityLabel={label}
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [{ width: side, height: side }, pressed && styles.cellPressed]}
    >
      <Thumbnail {...file} size={side} />
      <Text style={styles.cellSize}>{formatBytes(size)}</Text>
      {selected && <View style={styles.cellSelected} />}
      {selected && <Check />}
    </Pressable>
  );
}

type DetailRowProps = {
  path: string;
  size: number;
  date: string;
  onPress: () => void;
} & Selectable;

/** A compact row, to see many files at once. */
export function DetailRow({ path, size, date, onPress, onLongPress, selected }: DetailRowProps) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole={selected === undefined ? 'button' : 'checkbox'}
      accessibilityState={selected === undefined ? undefined : { checked: selected }}
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [styles.detailRow, (pressed || selected) && styles.pressed]}
    >
      {selected !== undefined && (
        <View style={[styles.box, selected && styles.boxChecked]}>
          {selected && <Text style={styles.checkMark}>✓</Text>}
        </View>
      )}
      <View style={styles.text}>
        <Text numberOfLines={1} style={styles.name}>
          {ltr(nameOf(path))}
        </Text>
        <Text numberOfLines={1} style={styles.detail}>
          {date}
        </Text>
      </View>
      <Text style={styles.size}>{formatBytes(size)}</Text>
    </Pressable>
  );
}

const useStyles = themed((colors) =>
  StyleSheet.create({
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
    cellPressed: { opacity: 0.7 },
    cellSelected: {
      ...StyleSheet.absoluteFill,
      borderWidth: 4,
      borderColor: colors.accent,
      backgroundColor: 'rgba(11, 99, 206, 0.25)',
    },
    check: {
      position: 'absolute',
      top: 4,
      start: 4,
      width: 24,
      height: 24,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accent,
    },
    checkMark: { fontSize: 14, fontWeight: '700', color: colors.onAccent },
    box: {
      width: 22,
      height: 22,
      borderRadius: 4,
      borderWidth: 2,
      borderColor: colors.muted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    boxChecked: { borderColor: colors.accent, backgroundColor: colors.accent },
    cellSize: {
      position: 'absolute',
      top: 4,
      end: 4,
      paddingHorizontal: 5,
      borderRadius: 4,
      overflow: 'hidden',
      fontSize: 11,
      color: '#FFFFFF',
      backgroundColor: 'rgba(0, 0, 0, 0.55)',
    },
    detailRow: {
      height: DETAIL_HEIGHT,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 16,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.track,
    },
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
    text: { flex: 1, gap: 2 },
    name: { fontSize: 15, color: colors.text },
    detail: { fontSize: 13, color: colors.muted },
    size: { fontSize: 14, color: colors.text },
  }),
);
