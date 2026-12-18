import { StyleSheet, View } from 'react-native';
import { APPEARANCES, useAppearance } from './appearance';
import { text } from './i18n';
import { Body, Button, Card } from './ui';

export function AppearanceCard() {
  const [choice, choose] = useAppearance();
  const t = text();
  return (
    <Card title={t.common.appearance.title}>
      <Body tone="muted">{t.phone.settings.appearanceNote}</Body>
      <View style={styles.choices} accessibilityRole="radiogroup">
        {APPEARANCES.map((option) => (
          <View key={option} style={styles.choice}>
            <Button
              label={t.common.appearance[option]}
              secondary={option !== choice}
              selected={option === choice}
              onPress={() => choose(option)}
            />
          </View>
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  choices: { flexDirection: 'row', gap: 8 },
  choice: { flex: 1 },
});
