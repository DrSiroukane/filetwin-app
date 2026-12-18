import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { text } from './i18n';
import licences from './licences.json';
import { TopBar, themed } from './ui';

/** Every library and component in the app, with its licence (BR-UI-04). */
export function LicencesScreen({ onClose }: { onClose: () => void }) {
  const styles = useStyles();
  const [open, setOpen] = useState<string | null>(null);
  return (
    <>
      <TopBar title={text().phone.settings.licences.title} onBack={onClose} />
      <FlatList
        data={licences}
        keyExtractor={(entry) => `${entry.name}@${entry.version}`}
        contentContainerStyle={styles.content}
        renderItem={({ item }) => {
          const key = `${item.name}@${item.version}`;
          return (
            <View style={styles.entry}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: open === key }}
                onPress={() => setOpen(open === key ? null : key)}
              >
                <Text style={styles.name}>
                  {item.name} {item.version}
                </Text>
                <Text style={styles.licence}>{item.licence}</Text>
              </Pressable>
              {open === key && <Text style={styles.text}>{item.text}</Text>}
            </View>
          );
        }}
      />
    </>
  );
}

const useStyles = themed((colors) =>
  StyleSheet.create({
    content: { paddingHorizontal: 16, paddingBottom: 72 },
    entry: {
      paddingVertical: 12,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.track,
      gap: 8,
    },
    name: { fontSize: 16, color: colors.text },
    licence: { fontSize: 14, color: colors.muted },
    text: { fontSize: 12, lineHeight: 17, color: colors.text, fontFamily: 'monospace' },
  }),
);
