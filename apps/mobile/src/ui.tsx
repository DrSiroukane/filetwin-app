import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, useColorScheme, View } from 'react-native';
import { type Palette, palettes } from './palette';

/** The colours of the current mode, light or dark (BR-UI-01). */
export function useColors(): Palette {
  return useColorScheme() === 'dark' ? palettes.dark : palettes.light;
}

/**
 * Turns styles made from colours into a hook, so that a screen changes at once with the mode.
 * Each mode's styles are made only once.
 */
export function themed<T>(make: (colors: Palette) => T): () => T {
  const made = new Map<Palette, T>();
  return function useThemed() {
    const colors = useColors();
    let value = made.get(colors);
    if (value === undefined) {
      value = make(colors);
      made.set(colors, value);
    }
    return value;
  };
}

export function Card({ title, children }: { title: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      {children}
    </View>
  );
}

type Tone = 'normal' | 'muted' | 'error';

export function Body({ children, tone = 'normal' }: { children: ReactNode; tone?: Tone }) {
  const styles = useStyles();
  const colors = useColors();
  const tones = { normal: colors.text, muted: colors.muted, error: colors.error };
  return <Text style={[styles.body, { color: tones[tone] }]}>{children}</Text>;
}

export function Notice({ children }: { children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.notice}>
      <Text style={styles.noticeText}>{children}</Text>
    </View>
  );
}

export function Success({ children }: { children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={[styles.notice, styles.success]} accessibilityLiveRegion="polite">
      <Text style={[styles.noticeText, styles.successText]}>{children}</Text>
    </View>
  );
}

export function Row({ label, value }: { label: string; value: string }) {
  const styles = useStyles();
  return (
    <View style={styles.row} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

export function ProgressBar({ value }: { value: number }) {
  const styles = useStyles();
  const percent = Math.round(Math.min(Math.max(value, 0), 1) * 100);
  return (
    <View
      style={styles.track}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: percent }}
    >
      <View style={[styles.bar, { width: `${percent}%` }]} />
    </View>
  );
}

interface ButtonProps {
  label: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
  /** For a choice among several buttons. */
  selected?: boolean;
}

export function Button({
  label,
  onPress,
  secondary = false,
  disabled = false,
  selected,
}: ButtonProps) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole={selected === undefined ? 'button' : 'radio'}
      accessibilityState={selected === undefined ? { disabled } : { disabled, checked: selected }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        secondary && styles.secondary,
        (pressed || disabled) && styles.faded,
      ]}
    >
      <Text style={[styles.buttonText, secondary && styles.secondaryText]}>{label}</Text>
    </Pressable>
  );
}

const useStyles = themed((colors) =>
  StyleSheet.create({
    card: { backgroundColor: colors.card, borderRadius: 16, padding: 20, gap: 12 },
    title: { fontSize: 18, fontWeight: '600', color: colors.text },
    body: { fontSize: 15, lineHeight: 22 },
    notice: { backgroundColor: colors.warningPage, borderRadius: 10, padding: 12 },
    noticeText: { fontSize: 14, lineHeight: 20, color: colors.warning },
    success: { backgroundColor: colors.successPage },
    successText: { color: colors.success },
    row: { flexDirection: 'row', justifyContent: 'space-between', gap: 16 },
    rowLabel: { flex: 1, fontSize: 15, lineHeight: 22, color: colors.muted },
    rowValue: { fontSize: 15, lineHeight: 22, fontWeight: '500', color: colors.text },
    track: { height: 8, borderRadius: 4, backgroundColor: colors.track, overflow: 'hidden' },
    bar: { height: 8, borderRadius: 4, backgroundColor: colors.accent },
    button: {
      minHeight: 48,
      borderRadius: 12,
      paddingHorizontal: 16,
      paddingVertical: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accent,
    },
    secondary: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.accent },
    faded: { opacity: 0.55 },
    buttonText: { fontSize: 16, fontWeight: '600', color: colors.onAccent },
    secondaryText: { color: colors.accent },
  }),
);
