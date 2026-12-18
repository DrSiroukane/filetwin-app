import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, ScrollView, StatusBar, StyleSheet, View } from 'react-native';
import { AccessCard } from './src/AccessCard';
import { currentLanguage, text } from './src/i18n';
import { LicencesScreen } from './src/LicencesScreen';
import { OverviewScreen } from './src/OverviewScreen';
import { ReportCard } from './src/ReportCard';
import { ResultsCard } from './src/ResultsCard';
import { ResultsScreen } from './src/ResultsScreen';
import { ScanCard } from './src/ScanCard';
import { SettingsScreen } from './src/SettingsScreen';
import { formatBytes } from './src/text';
import {
  Body,
  Button,
  Card,
  IconButton,
  Row,
  SnackbarProvider,
  TopBar,
  themed,
  useColors,
} from './src/ui';
import { useOverview } from './src/useOverview';
import { useResults } from './src/useResults';
import { useScanner } from './src/useScanner';

export default function App() {
  return (
    <SnackbarProvider>
      <Screens />
    </SnackbarProvider>
  );
}

function Screens() {
  const styles = useStyles();
  const colors = useColors();
  const { status, refresh } = useScanner();
  const { results, busy, error, opened, choose, forget } = useResults();
  // Drawn again when the language changes without changing direction.
  const [, setLanguage] = useState(currentLanguage());
  const t = text().phone;
  const [showSettings, setShowSettings] = useState(false);
  const [showLicences, setShowLicences] = useState(false);
  // Android's back gesture leaves Licences, then Settings.
  useEffect(() => {
    if (!showSettings) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (showLicences) setShowLicences(false);
      else setShowSettings(false);
      return true;
    });
    return () => back.remove();
  }, [showSettings, showLicences]);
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

  if (showSettings) {
    return (
      <View style={styles.page}>
        <StatusBar barStyle={colors.statusBar} />
        {showLicences ? (
          <LicencesScreen onClose={() => setShowLicences(false)} />
        ) : (
          <SettingsScreen
            status={status}
            resultFiles={results ? results.records.length : null}
            onForgetResults={forget}
            onLicences={() => setShowLicences(true)}
            onLanguage={setLanguage}
            onClose={() => setShowSettings(false)}
          />
        )}
      </View>
    );
  }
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
      <TopBar title="FileTwin">
        <IconButton
          label={t.settingsButton}
          glyph={'\u2699\uFE0F'}
          onPress={() => setShowSettings(true)}
        />
      </TopBar>
      <ScrollView ref={scroller} contentContainerStyle={styles.content}>
        {status && (
          <>
            <AccessCard status={status} onAnswer={refresh} />
            {urgent && resultsCard}
            {overview && overview.photos.files + overview.videos.files > 0 && (
              <Card title={t.home.title}>
                <Row
                  label={t.home.photos(overview.photos.files)}
                  value={formatBytes(overview.photos.bytes)}
                />
                <Row
                  label={t.home.videos(overview.videos.files)}
                  value={formatBytes(overview.videos.bytes)}
                />
                <Row
                  label={t.home.free}
                  value={t.home.freeValue(overview.storage.free, overview.storage.total)}
                />
                <Body tone="muted">{t.home.notIncluded}</Body>
                <Button label={t.home.seeSpace} secondary onPress={() => setShowOverview(true)} />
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

const useStyles = themed((colors) =>
  StyleSheet.create({
    page: { flex: 1, backgroundColor: colors.page, paddingTop: StatusBar.currentHeight },
    // The bottom space keeps the last button above Android's navigation bar.
    content: { padding: 16, paddingBottom: 72, gap: 16 },
  }),
);
