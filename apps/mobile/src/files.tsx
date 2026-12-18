import { ltr } from '@filetwin/i18n';
import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import MediaScanner from '../modules/media-scanner';
import { text } from './i18n';
import { formatBytes } from './text';
import { Badge, type BadgeTone, themed } from './ui';

export const ROW_HEIGHT = 76;

export const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1);
export const folderOf = (path: string) =>
  path.slice(0, Math.max(path.lastIndexOf('/'), 0)) || text().phone.overview.mainFolder;

interface FileProps {
  volume: string;
  id: number;
  isVideo: boolean;
}

/** A small picture of a photo or video, loaded when the row appears. */
export function Thumbnail({ volume, id, isVideo }: FileProps) {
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
    <View style={styles.thumbnail}>
      {source && <Image source={{ uri: source }} style={StyleSheet.absoluteFill} />}
      {isVideo && <Text style={styles.video}>{text().phone.overview.video}</Text>}
    </View>
  );
}

interface FileRowProps extends FileProps {
  path: string;
  size: number;
  /** Shown under the name, instead of the folder. */
  note?: string | undefined;
  /** What the computer's results say about the file. */
  badge?: { text: string; tone: BadgeTone } | undefined;
  onPress: () => void;
}

export function FileRow({ path, size, note, badge, onPress, ...file }: FileRowProps) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Thumbnail {...file} />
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
