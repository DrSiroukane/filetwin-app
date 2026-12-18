import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { AccessCard } from './src/AccessCard';
import { AppearanceCard } from './src/AppearanceCard';
import { OverviewScreen } from './src/OverviewScreen';
import { ReportCard } from './src/ReportCard';
import { ResultsCard } from './src/ResultsCard';
import { ResultsScreen } from './src/ResultsScreen';
import { ScanCard } from './src/ScanCard';
import { formatBytes, formatFiles } from './src/text';
import { Body, Button, Card, Row, themed, useColors } from './src/ui';
import { useOverview } from './src/useOverview';
import { useResults } from './src/useResults';
import { useScanner } from './src/useScanner';

export default function App() {
  const styles = useStyles();
  const colors = useColors();
  const { status, refresh } = useScanner();
  const { results, busy, error, opened, choose } = useResults();
  const [showResults, setShowResults] = useState(false);
  const [showOverview, setShowOverview] = useState(false);
  const closeOverview = useCallback(() => setShowOverview(false), []);
  // Read again when access changes, and when a scan starts or ends.
  const overview = useOverview(`${status?.mediaAccess} ${status?.progress === null}`);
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

  const resultsCard = status && status.mediaAccess !== 'none' && (
    <ResultsCard
      results={results}
      busy={busy}
      error={error}
      onChoose={choose}
      onShow={() => setShowResults(true)}
    />
  );

  if (showOverview && overview) {
    return (
      <View style={styles.page}>
        <StatusBar barStyle={colors.statusBar} />
        <OverviewScreen overview={overview} records={results?.records} onClose={closeOverview} />
      </View>
    );
  }
  if (showResults && results) {
    return (
      <View style={styles.page}>
        <StatusBar barStyle={colors.statusBar} />
        <ResultsScreen key={opened} results={results} onClose={closeResults} />
      </View>
    );
  }
  return (
    <View style={styles.page}>
      <StatusBar barStyle={colors.statusBar} />
      <ScrollView ref={scroller} contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={styles.name}>
          FileTwin
        </Text>
        {status && (
          <>
            <AccessCard status={status} onAnswer={refresh} />
            {urgent && resultsCard}
            {overview && overview.photos.files + overview.videos.files > 0 && (
              <Card title="Photos and videos">
                <Row
                  label={`Photos, ${formatFiles(overview.photos.files)}`}
                  value={formatBytes(overview.photos.bytes)}
                />
                <Row
                  label={`Videos, ${formatFiles(overview.videos.files)}`}
                  value={formatBytes(overview.videos.bytes)}
                />
                <Row
                  label="Free on the phone"
                  value={`${formatBytes(overview.storage.free)} of ${formatBytes(overview.storage.total)}`}
                />
                <Body tone="muted">Apps, documents and system files aren't included.</Body>
                <Button
                  label="See what takes space"
                  secondary
                  onPress={() => setShowOverview(true)}
                />
              </Card>
            )}
            {status.mediaAccess !== 'none' && <ScanCard status={status} />}
            <ReportCard status={status} />
            {!urgent && resultsCard}
          </>
        )}
        <AppearanceCard />
      </ScrollView>
    </View>
  );
}

const useStyles = themed((colors) =>
  StyleSheet.create({
    page: { flex: 1, backgroundColor: colors.page, paddingTop: StatusBar.currentHeight },
    // The bottom space keeps the last button above Android's navigation bar.
    content: { padding: 16, paddingBottom: 72, gap: 16 },
    name: { fontSize: 28, fontWeight: '700', color: colors.text, paddingHorizontal: 4 },
  }),
);
