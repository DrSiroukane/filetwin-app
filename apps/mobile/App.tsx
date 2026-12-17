import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { AccessCard } from './src/AccessCard';
import { ReportCard } from './src/ReportCard';
import { ResultsCard } from './src/ResultsCard';
import { ResultsScreen } from './src/ResultsScreen';
import { ScanCard } from './src/ScanCard';
import { formatBytes, formatFiles, sum } from './src/text';
import { Body, Card, colors, Row } from './src/ui';
import { useResults } from './src/useResults';
import { useScanner } from './src/useScanner';

export default function App() {
  const { status, refresh } = useScanner();
  const { results, busy, error, opened, choose } = useResults();
  const [showResults, setShowResults] = useState(false);
  const closeResults = useCallback(() => setShowResults(false), []);
  useEffect(() => {
    if (opened > 0) setShowResults(true);
  }, [opened]);
  // While a file opens, and if it fails, the results card is first on the main screen, so that
  // the user sees it whether they chose the file here or shared it from another app.
  const urgent = busy || error !== null;
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    if (busy) setShowResults(false);
    if (urgent) scroller.current?.scrollTo({ y: 0 });
  }, [busy, urgent]);

  const photos = sum(status?.totals ?? [], (total) => total.kind === 'photo');
  const videos = sum(status?.totals ?? [], (total) => total.kind === 'video');

  const resultsCard = status && status.mediaAccess !== 'none' && (
    <ResultsCard
      results={results}
      busy={busy}
      error={error}
      onChoose={choose}
      onShow={() => setShowResults(true)}
    />
  );

  if (showResults && results) {
    return (
      <View style={styles.page}>
        <StatusBar barStyle="dark-content" />
        <ResultsScreen key={opened} results={results} onClose={closeResults} />
      </View>
    );
  }
  return (
    <View style={styles.page}>
      <StatusBar barStyle="dark-content" />
      <ScrollView ref={scroller} contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={styles.name}>
          FileTwin
        </Text>
        {status && (
          <>
            <AccessCard status={status} onAnswer={refresh} />
            {urgent && resultsCard}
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
            {!urgent && resultsCard}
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
