import { type ComponentRef, type ReactNode, useEffect, useRef, useState } from 'react';
import { AppState, BackHandler, ScrollView, StatusBar, StyleSheet, View } from 'react-native';
import MediaScanner from './modules/media-scanner';
import { AccessCard } from './src/AccessCard';
import { currentLanguage, text } from './src/i18n';
import { LicencesScreen } from './src/LicencesScreen';
import { OverviewScreen } from './src/OverviewScreen';
import { ReportCard } from './src/ReportCard';
import { ResultsCard } from './src/ResultsCard';
import { ResultsScreen } from './src/ResultsScreen';
import { ScanCard } from './src/ScanCard';
import { SettingsScreen } from './src/SettingsScreen';
import { SummaryCard } from './src/SummaryCard';
import { TAB_BAR_HEIGHT, type Tab, TabBar } from './src/TabBar';
import { TrashScreen } from './src/TrashScreen';
import { Body, InsetContext, SnackbarProvider, TopBar, themed, useColors } from './src/ui';
import { useCurrent } from './src/useCurrent';
import { useOverview } from './src/useOverview';
import { useResults } from './src/useResults';
import { useScanner } from './src/useScanner';

const readInset = () => {
  try {
    return MediaScanner.getBottomInset();
  } catch {
    return 0;
  }
};

export default function App() {
  // Read again on return, as the user may switch between gestures and buttons in the meantime.
  const [inset, setInset] = useState(readInset);
  useEffect(() => {
    const visible = AppState.addEventListener('change', (state) => {
      if (state === 'active') setInset(readInset());
    });
    return () => visible.remove();
  }, []);
  return (
    <InsetContext.Provider value={inset}>
      <SnackbarProvider bottom={TAB_BAR_HEIGHT + inset + 8}>
        <Screens />
      </SnackbarProvider>
    </InsetContext.Provider>
  );
}

function Screens() {
  const styles = useStyles();
  const colors = useColors();
  const { status, refresh } = useScanner();
  const { results, busy, error, opened, choose, forget } = useResults();
  // Drawn again when the language changes without changing direction.
  const [, setLanguage] = useState(currentLanguage());
  const [tab, setTab] = useState<Tab>('home');
  const [showLicences, setShowLicences] = useState(false);
  const [showTrash, setShowTrash] = useState(false);
  // Android's back gesture leaves Licences or the trash, then goes back to Home, then leaves.
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (showLicences) setShowLicences(false);
      else if (showTrash) setShowTrash(false);
      else if (tab !== 'home') setTab('home');
      else return false;
      return true;
    });
    return () => back.remove();
  }, [tab, showLicences, showTrash]);
  // Read again when access changes, and when a scan starts or ends.
  const scanKey = `${status?.mediaAccess} ${status?.progress === null}`;
  const overview = useOverview(scanKey);
  const current = useCurrent(results, scanKey);
  useEffect(() => {
    if (opened > 0) setTab('results');
  }, [opened]);
  // While a file opens, and if it fails, the results card is first on the home screen, so that
  // the user sees it whether they chose the file here or shared it from another app.
  const urgent = busy || error !== null;
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    if (busy) setTab('home');
    if (urgent) scroller.current?.scrollTo({ y: 0 });
  }, [busy, urgent]);
  const t = text().phone;

  const access = status !== null && status.mediaAccess !== 'none';
  const resultsCard = access && (
    <ResultsCard
      results={results}
      busy={busy}
      error={error}
      onChoose={choose}
      onShow={() => setTab('results')}
      step={urgent ? undefined : 3}
    />
  );

  let content: ReactNode;
  if (tab === 'settings') {
    content = showLicences ? (
      <LicencesScreen onClose={() => setShowLicences(false)} />
    ) : (
      <SettingsScreen
        status={status}
        resultFiles={results ? results.records.length : null}
        onForgetResults={forget}
        onLicences={() => setShowLicences(true)}
        onLanguage={setLanguage}
      />
    );
  } else if (tab === 'space') {
    content = overview ? (
      <OverviewScreen overview={overview} records={results?.records} />
    ) : (
      <>
        <TopBar title={t.overview.title} />
        <View style={styles.content}>
          <Body tone="muted">{t.results.noAccess}</Body>
        </View>
      </>
    );
  } else if (tab === 'results' && showTrash) {
    content = <TrashScreen onClose={() => setShowTrash(false)} onChanged={current.refresh} />;
  } else if (tab === 'results' && results) {
    content = (
      <ResultsScreen
        key={opened}
        results={results}
        matched={current.matched}
        error={current.error}
        onTrash={() => setShowTrash(true)}
        onChanged={current.refresh}
      />
    );
  } else if (tab === 'results') {
    content = (
      <>
        <TopBar title={t.results.title} />
        <ScrollView contentContainerStyle={styles.content}>{resultsCard}</ScrollView>
      </>
    );
  } else {
    content = (
      <>
        <TopBar title="FileTwin" />
        <ScrollView ref={scroller} contentContainerStyle={styles.content}>
          {status && (
            <>
              <AccessCard status={status} onAnswer={refresh} />
              {urgent && resultsCard}
              {access && (
                <SummaryCard
                  matched={current.matched}
                  device={results ? results.header.phone.deviceName : null}
                  onShow={() => setTab('results')}
                />
              )}
              {access && <ScanCard status={status} step={1} />}
              <ReportCard status={status} step={2} />
              {!urgent && resultsCard}
            </>
          )}
        </ScrollView>
      </>
    );
  }

  return (
    <View style={styles.page}>
      <StatusBar barStyle={colors.statusBar} />
      <View style={styles.screen}>{content}</View>
      <TabBar
        tab={tab}
        onChange={(next) => {
          setTab(next);
          setShowLicences(false);
          setShowTrash(false);
        }}
      />
    </View>
  );
}

const useStyles = themed((colors) =>
  StyleSheet.create({
    page: { flex: 1, backgroundColor: colors.page, paddingTop: StatusBar.currentHeight },
    screen: { flex: 1 },
    content: { padding: 16, gap: 16 },
  }),
);
