import { StyleSheet, Text, View } from 'react-native';
import { text } from './i18n';
import { type CurrentResults, summaryOf } from './results';
import { formatPercent } from './text';
import { Body, Button, Card, ProgressBar, themed } from './ui';

interface SummaryCardProps {
  /** Null until the results are compared with the phone, or without results. */
  matched: CurrentResults | null;
  /** The phone the results are for. Null without results. */
  device: string | null;
  onShow: () => void;
}

/** How much of the phone is already on the computer, first on the home screen (BR-UI-09). */
export function SummaryCard({ matched, device, onShow }: SummaryCardProps) {
  const styles = useStyles();
  const all = text();
  const t = all.phone.home;
  if (device === null) {
    return (
      <Card title={t.summaryTitle}>
        <Body tone="muted">{t.noResults}</Body>
      </Card>
    );
  }
  if (!matched) return null;
  const { copied, probable, all: total, share } = summaryOf(matched);
  if (total.files === 0) {
    // The results are for another phone, or every file was removed since.
    return (
      <Card title={t.summaryTitle}>
        <Body tone="muted">{all.phone.results.otherPhone(device)}</Body>
      </Card>
    );
  }
  const percent = formatPercent(share);
  return (
    <Card title={t.summaryTitle}>
      <View accessible accessibilityLabel={t.shareLabel(percent)} style={styles.share}>
        <Text style={styles.percent}>{percent}</Text>
        <Text style={styles.of}>{t.share}</Text>
      </View>
      <ProgressBar value={share} />
      <Body>
        {all.common.coverage.amount(copied.files, total.files, copied.bytes, total.bytes)}
      </Body>
      {probable.files > 0 && (
        <Body tone="muted">{all.common.coverage.probable(probable.files)}</Body>
      )}
      <Body tone="muted">{all.common.coverage.identicalOnly}</Body>
      <Button label={t.seeResults} secondary onPress={onShow} />
    </Card>
  );
}

const useStyles = themed((colors) =>
  StyleSheet.create({
    share: { gap: 2 },
    percent: { fontSize: 40, fontWeight: '700', color: colors.accent },
    of: { fontSize: 16, color: colors.text },
  }),
);
