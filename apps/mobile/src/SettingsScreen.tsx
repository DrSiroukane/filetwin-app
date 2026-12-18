import { LANGUAGE_NAMES, LANGUAGES, type Language, ltr } from '@filetwin/i18n';
import { useCallback, useEffect, useState } from 'react';
import { Alert, AppState, Linking, ScrollView, Share, StyleSheet, View } from 'react-native';
import MediaScanner, { type Status, type Storage } from '../modules/media-scanner';
import { AppearanceCard } from './AppearanceCard';
import { text } from './i18n';
import { chooseLanguage, type LanguageChoice, savedLanguage } from './language';
import licences from './licences.json';
import { formatBytes } from './text';
import { Body, Button, Card, Row, TopBar, useSnackbar } from './ui';

interface SettingsProps {
  status: Status | null;
  /** How many files the computer's results cover, or null without results. */
  resultFiles: number | null;
  onForgetResults: () => Promise<void>;
  onLicences: () => void;
  /** The language changed without changing direction, so the screens are drawn again. */
  onLanguage: (language: Language) => void;
  /** Shows a back arrow. Without it, Settings is a tab. */
  onClose?: () => void;
}

/** Asks first, with Android's own dialog (BR-UI-03). */
const confirm = (title: string, message: string, action: string) =>
  new Promise<boolean>((resolve) =>
    Alert.alert(
      title,
      message,
      [
        { text: text().common.cancel, style: 'cancel', onPress: () => resolve(false) },
        { text: action, style: 'destructive', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    ),
  );

/** Automatic follows Android. Each language is shown in its own name (BR-UI-05). */
function LanguageCard({
  scanning,
  onLanguage,
}: {
  scanning: boolean;
  onLanguage: (language: Language) => void;
}) {
  const [choice, setChoice] = useState<LanguageChoice>(() => savedLanguage().choice);
  const all = text();
  const t = all.phone.settings;
  const choices: LanguageChoice[] = ['auto', ...LANGUAGES];
  const choose = async (next: LanguageChoice) => {
    const language = await chooseLanguage(next, () =>
      confirm(t.restartTitle, t.restartMessage, t.restart),
    );
    if (!language) return;
    setChoice(next);
    onLanguage(language);
  };
  return (
    <Card title={all.common.language.title}>
      <Body tone="muted">{scanning ? t.whileScanning : t.languageNote}</Body>
      <View style={styles.choices} accessibilityRole="radiogroup">
        {choices.map((option) => (
          <View key={option} style={styles.choice}>
            <Button
              label={option === 'auto' ? all.common.language.auto : LANGUAGE_NAMES[option]}
              secondary={option !== choice}
              selected={option === choice}
              disabled={scanning}
              onPress={() => choose(option)}
            />
          </View>
        ))}
      </View>
    </Card>
  );
}

export function SettingsScreen({
  status,
  resultFiles,
  onForgetResults,
  onLicences,
  onLanguage,
  onClose,
}: SettingsProps) {
  const [storage, setStorage] = useState<Storage | null>(null);
  const [notifications, setNotifications] = useState(true);
  const snackbar = useSnackbar();
  const info = MediaScanner.getAppInfo();
  const all = text();
  const t = all.phone.settings;

  const load = useCallback(async () => {
    setStorage(await MediaScanner.getStorage());
    setNotifications(MediaScanner.notificationsEnabled());
  }, []);
  useEffect(() => {
    load();
    // Permissions change in Android's settings, while FileTwin waits behind.
    const visible = AppState.addEventListener('change', (state) => {
      if (state === 'active') load();
    });
    return () => visible.remove();
  }, [load]);

  const clear = async (
    question: [string, string, string],
    action: () => Promise<void>,
    said: string,
  ) => {
    if (!(await confirm(...question))) return;
    try {
      await action();
      snackbar(said);
    } catch (cause) {
      snackbar(cause instanceof Error ? cause.message : String(cause));
    }
    await load();
  };

  const share = () => {
    // BR-PRIV-05: versions, settings and counts, never a name or a path. In English, for the
    // person who helps.
    const lines = [
      `FileTwin ${info.version} (${info.build})`,
      `Android ${info.android} (SDK ${info.sdk}), ${info.device}`,
      `Language: ${savedLanguage().choice}, shown in ${savedLanguage().language}`,
      `Photo access: ${status?.mediaAccess ?? 'unknown'}, locations: ${status?.locationAccess ? 'yes' : 'no'}`,
      `Notifications: ${notifications ? 'on' : 'off'}`,
      `Files known: ${storage?.files ?? 0}, read: ${storage?.hashed ?? 0}`,
      `Results from the computer: ${resultFiles === null ? 'none' : `${resultFiles} files`}`,
    ];
    Share.share({ message: lines.join('\n') });
  };

  const scanning = status?.progress != null;
  const permissions = t.permissions;
  const saved = t.saved;
  return (
    <>
      <TopBar title={t.title} onBack={onClose} />
      <ScrollView contentContainerStyle={styles.content}>
        <LanguageCard scanning={scanning} onLanguage={onLanguage} />
        <AppearanceCard />
        <Card title={permissions.title}>
          <Row
            label={permissions.photos}
            value={permissions.access[status?.mediaAccess ?? 'none']}
          />
          <Row
            label={permissions.locations}
            value={status?.locationAccess ? permissions.allowed : permissions.notAllowed}
          />
          <Row
            label={permissions.notifications}
            value={notifications ? permissions.on : permissions.off}
          />
          <Body tone="muted">{permissions.why}</Body>
          <Button
            label={permissions.openSettings}
            secondary
            onPress={() => Linking.openSettings()}
          />
          {!notifications && (
            <Button
              label={permissions.turnOn}
              secondary
              onPress={() => MediaScanner.openNotificationSettings()}
            />
          )}
        </Card>
        {storage && (
          <Card title={saved.title}>
            <Body tone="muted">{saved.intro}</Body>
            <Row label={saved.files} value={saved.filesValue(storage.files, storage.hashed)} />
            <Row label={saved.size} value={formatBytes(storage.databaseBytes)} />
            <Row
              label={saved.results}
              value={storage.resultsBytes > 0 ? formatBytes(storage.resultsBytes) : saved.none}
            />
            <Row
              label={saved.temporary}
              value={storage.temporaryBytes > 0 ? formatBytes(storage.temporaryBytes) : saved.none}
            />
            <Button
              label={saved.forgetFiles}
              secondary
              disabled={scanning || storage.hashed === 0}
              onPress={() =>
                clear(
                  [saved.forgetFilesTitle, saved.forgetFilesMessage, saved.forget],
                  () => MediaScanner.forgetHashes(),
                  saved.forgetFilesDone,
                )
              }
            />
            <Button
              label={saved.removeResults}
              secondary
              disabled={storage.resultsBytes === 0}
              onPress={() =>
                clear(
                  [saved.removeResultsTitle, saved.removeResultsMessage, saved.remove],
                  onForgetResults,
                  saved.removeResultsDone,
                )
              }
            />
            <Button
              label={saved.clearTemporary}
              secondary
              disabled={storage.temporaryBytes === 0}
              onPress={() =>
                clear(
                  [saved.clearTemporaryTitle, saved.clearTemporaryMessage, saved.clear],
                  () => MediaScanner.clearTemporaryFiles(),
                  saved.clearTemporaryDone,
                )
              }
            />
            <Body tone="muted">{saved.note}</Body>
          </Card>
        )}
        <Card title={t.about.title}>
          <Row label={t.about.version} value={ltr(info.version)} />
          <Body>{t.about.text}</Body>
          <Body tone="muted">{t.about.offline}</Body>
        </Card>
        <Card title={t.licences.title}>
          <Body tone="muted">{t.licences.intro(licences.length)}</Body>
          <Button label={t.licences.show} secondary onPress={onLicences} />
        </Card>
        <Card title={t.help.title}>
          <Body tone="muted">{t.help.intro}</Body>
          <Button label={t.help.share} secondary onPress={share} />
        </Card>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  // The bottom space keeps the last button above Android's navigation bar.
  content: { padding: 16, gap: 16 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: { flexGrow: 1, flexBasis: '45%' },
});
