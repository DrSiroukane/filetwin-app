import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, useColorScheme, View } from 'react-native';
import { format, rightToLeft, text } from './i18n';
import { type Palette, palettes } from './palette';

/** The height of Android's navigation bar, which the app draws under. */
export const InsetContext = createContext(0);
export const useBottomInset = () => useContext(InsetContext);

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

interface CardProps {
  title: string;
  /** Numbers the steps on the home screen. */
  step?: number | undefined;
  children: ReactNode;
}

export function Card({ title, step, children }: CardProps) {
  const styles = useStyles();
  return (
    <View style={styles.card}>
      <View
        style={styles.heading}
        accessible
        accessibilityRole="header"
        accessibilityLabel={step ? `${text().phone.home.step(step)}: ${title}` : title}
      >
        {step !== undefined && (
          <Text style={styles.step} importantForAccessibility="no">
            {format().count(step)}
          </Text>
        )}
        <Text style={styles.title}>{title}</Text>
      </View>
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

interface SnackbarAction {
  label: string;
  run: () => void;
}
type ShowSnackbar = (text: string, action?: SnackbarAction) => void;
const SnackbarContext = createContext<ShowSnackbar>(() => {});

/** Says that something was done, then goes away by itself, as dyk.si advises. */
export const useSnackbar = () => useContext(SnackbarContext);

const SNACKBAR_TIME = 6000;

/** `bottom` keeps the message above the tabs and Android's navigation bar. */
export function SnackbarProvider({ bottom, children }: { bottom: number; children: ReactNode }) {
  const styles = useStyles();
  const [message, setMessage] = useState<{
    id: number;
    text: string;
    action?: SnackbarAction | undefined;
  } | null>(null);
  const show = useCallback<ShowSnackbar>(
    (text, action) => setMessage({ id: Date.now(), text, action }),
    [],
  );
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), SNACKBAR_TIME);
    return () => clearTimeout(timer);
  }, [message]);
  return (
    <SnackbarContext.Provider value={show}>
      <View style={styles.fill}>
        {children}
        {message && (
          <View
            key={message.id}
            style={[styles.snackbar, { bottom }]}
            accessibilityLiveRegion="polite"
          >
            <Text style={styles.snackbarText}>{message.text}</Text>
            {message.action && (
              <Pressable
                accessibilityRole="button"
                hitSlop={8}
                onPress={() => {
                  message.action?.run();
                  setMessage(null);
                }}
              >
                <Text style={styles.snackbarAction}>{message.action.label}</Text>
              </Pressable>
            )}
          </View>
        )}
      </View>
    </SnackbarContext.Provider>
  );
}

export type BadgeTone = 'success' | 'accent' | 'warning' | 'muted';

/** A short coloured label, quicker to read than a sentence. */
export function Badge({ text, tone }: { text: string; tone: BadgeTone }) {
  const styles = useStyles();
  const colors = useColors();
  const [color, background] = {
    success: [colors.success, colors.successPage],
    accent: [colors.accent, colors.accentPage],
    warning: [colors.warning, colors.warningPage],
    muted: [colors.muted, colors.page],
  }[tone];
  return (
    <Text numberOfLines={1} style={[styles.badge, { color, backgroundColor: background }]}>
      {text}
    </Text>
  );
}

interface TopBarProps {
  title: string;
  /** Shows a back arrow. Android's back gesture does the same. */
  onBack?: () => void;
  /** Buttons at the end of the bar, such as Settings. */
  children?: ReactNode;
}

/** The bar at the top of every screen, as Android apps have. */
export function TopBar({ title, onBack, children }: TopBarProps) {
  const styles = useStyles();
  return (
    <View style={styles.topBar}>
      {onBack && (
        <IconButton
          label={text().common.back}
          // The arrow points back, whichever way the language reads.
          glyph={rightToLeft() ? '→' : '←'}
          onPress={onBack}
        />
      )}
      <Text accessibilityRole="header" numberOfLines={1} style={styles.barTitle}>
        {title}
      </Text>
      {children}
    </View>
  );
}

/** A round button with a symbol, and a label for screen readers. */
export function IconButton({
  label,
  glyph,
  onPress,
}: {
  label: string;
  glyph: string;
  onPress: () => void;
}) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.icon, pressed && styles.iconPressed]}
    >
      <Text style={styles.glyph}>{glyph}</Text>
    </Pressable>
  );
}

const useStyles = themed((colors) =>
  StyleSheet.create({
    card: { backgroundColor: colors.card, borderRadius: 16, padding: 20, gap: 12 },
    topBar: {
      minHeight: 56,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
    },
    barTitle: {
      flex: 1,
      paddingHorizontal: 8,
      fontSize: 22,
      fontWeight: '700',
      color: colors.text,
    },
    icon: {
      width: 48,
      height: 48,
      borderRadius: 24,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconPressed: { backgroundColor: colors.accentPage },
    fill: { flex: 1 },
    snackbar: {
      position: 'absolute',
      left: 16,
      right: 16,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 16,
      paddingHorizontal: 16,
      paddingVertical: 14,
      borderRadius: 10,
      backgroundColor: colors.text,
      elevation: 6,
    },
    snackbarText: { flex: 1, fontSize: 15, lineHeight: 21, color: colors.page },
    snackbarAction: { fontSize: 15, fontWeight: '700', color: colors.page },
    badge: {
      alignSelf: 'flex-start',
      overflow: 'hidden',
      paddingHorizontal: 8,
      paddingVertical: 1,
      borderRadius: 999,
      fontSize: 12,
      fontWeight: '600',
    },
    glyph: { fontSize: 24, color: colors.text },
    heading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    title: { flex: 1, fontSize: 18, fontWeight: '600', color: colors.text },
    step: {
      width: 28,
      height: 28,
      borderRadius: 14,
      overflow: 'hidden',
      textAlign: 'center',
      textAlignVertical: 'center',
      fontSize: 15,
      fontWeight: '700',
      color: colors.onAccent,
      backgroundColor: colors.accent,
    },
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
