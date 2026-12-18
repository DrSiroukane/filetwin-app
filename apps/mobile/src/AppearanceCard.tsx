import { StyleSheet, View } from 'react-native';
import { APPEARANCES, type AppearanceChoice, useAppearance } from './appearance';
import { Body, Button, Card } from './ui';

const LABELS: Record<AppearanceChoice, string> = { auto: 'Auto', light: 'Light', dark: 'Dark' };

export function AppearanceCard() {
  const [choice, choose] = useAppearance();
  return (
    <Card title="Appearance">
      <Body tone="muted">Auto follows the dark theme of Android.</Body>
      <View style={styles.choices} accessibilityRole="radiogroup">
        {APPEARANCES.map((option) => (
          <View key={option} style={styles.choice}>
            <Button
              label={LABELS[option]}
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
