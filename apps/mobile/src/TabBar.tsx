import { Pressable, StyleSheet, Text, View } from 'react-native';
import { text } from './i18n';
import { themed, useBottomInset } from './ui';

export const TABS = ['home', 'results', 'space', 'settings'] as const;
export type Tab = (typeof TABS)[number];

/** Without Android's navigation bar below it. */
export const TAB_BAR_HEIGHT = 68;

const GLYPHS: Record<Tab, string> = {
  home: '\u{1F3E0}',
  results: '\u{1F4CB}',
  space: '\u{1F4CA}',
  settings: '\u2699\uFE0F',
};

/** The sections of the app, at the bottom where the thumb reaches, as Android apps have. */
export function TabBar({ tab, onChange }: { tab: Tab; onChange: (tab: Tab) => void }) {
  const styles = useStyles();
  const inset = useBottomInset();
  const t = text().phone.tabs;
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={t.label}
      testID="tabs"
      style={[styles.bar, { paddingBottom: inset }]}
    >
      {TABS.map((name) => {
        const selected = name === tab;
        return (
          <Pressable
            key={name}
            accessibilityRole="tab"
            accessibilityLabel={t[name]}
            accessibilityState={{ selected }}
            testID={`tab-${name}`}
            onPress={() => onChange(name)}
            style={styles.tab}
          >
            <View style={styles.pill}>
              {/* Made anew when selected: Android loses the rounded corners of a background added later. */}
              {selected && <View style={styles.highlight} />}
              <Text style={styles.glyph}>{GLYPHS[name]}</Text>
            </View>
            <Text numberOfLines={1} style={[styles.label, selected && styles.labelSelected]}>
              {t[name]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = themed((colors) =>
  StyleSheet.create({
    bar: {
      flexDirection: 'row',
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.track,
      backgroundColor: colors.card,
    },
    tab: {
      flex: 1,
      height: TAB_BAR_HEIGHT,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 2,
    },
    pill: {
      width: 56,
      height: 30,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
    },
    highlight: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      start: 0,
      end: 0,
      borderRadius: 15,
      backgroundColor: colors.accentPage,
    },
    glyph: { fontSize: 18 },
    label: { fontSize: 12, color: colors.muted },
    labelSelected: { fontWeight: '700', color: colors.text },
  }),
);
