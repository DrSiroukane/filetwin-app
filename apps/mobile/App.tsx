import { ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { AccessCard } from './src/AccessCard';
import { ReportCard } from './src/ReportCard';
import { ScanCard } from './src/ScanCard';
import { formatBytes, formatFiles, sum } from './src/text';
import { Body, Card, colors, Row } from './src/ui';
import { useScanner } from './src/useScanner';

export default function App() {
  const { status, refresh } = useScanner();

  const photos = sum(status?.totals ?? [], (total) => total.kind === 'photo');
  const videos = sum(status?.totals ?? [], (total) => total.kind === 'video');

  return (
    <View style={styles.page}>
      <StatusBar barStyle="dark-content" />
      <ScrollView contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={styles.name}>
          FileTwin
        </Text>
        {status && (
          <>
            <AccessCard status={status} onAnswer={refresh} />
            {photos.files + videos.files > 0 && (
              <Card title="Photos and videos">
                <Row
                  label={`Photos, ${formatFiles(photos.files)}`}
                  value={formatBytes(photos.bytes)}
                />
                <Row
                  label={`Videos, ${formatFiles(videos.files)}`}
                  value={formatBytes(videos.bytes)}
                />
                <Body tone="muted">Apps, documents and system files aren't included.</Body>
              </Card>
            )}
            {status.mediaAccess !== 'none' && <ScanCard status={status} />}
            <ReportCard status={status} />
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.page, paddingTop: StatusBar.currentHeight },
  // The bottom space keeps the last button above Android's navigation bar.
  content: { padding: 16, paddingBottom: 72, gap: 16 },
  name: { fontSize: 28, fontWeight: '700', color: colors.text, paddingHorizontal: 4 },
});
