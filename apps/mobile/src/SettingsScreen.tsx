import { useCallback, useEffect, useState } from 'react';
import { Alert, AppState, Linking, ScrollView, Share, StyleSheet } from 'react-native';
import MediaScanner, { type Status, type Storage } from '../modules/media-scanner';
import { AppearanceCard } from './AppearanceCard';
import licences from './licences.json';
import { formatBytes, formatCount } from './text';
import { Body, Button, Card, Row, TopBar, useSnackbar } from './ui';

interface SettingsProps {
  status: Status | null;
  /** How many files the computer's results cover, or null without results. */
  resultFiles: number | null;
  onForgetResults: () => Promise<void>;
  onLicences: () => void;
  onClose: () => void;
}

const ACCESS = { full: 'All', partial: 'Only some', none: 'Not allowed' } as const;

/** Asks before clearing, and says what will be lost (BR-UI-03). */
const confirm = (title: string, message: string, action: string) =>
  new Promise<boolean>((resolve) =>
    Alert.alert(
      title,
      message,
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        { text: action, style: 'destructive', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    ),
  );

export function SettingsScreen({
  status,
  resultFiles,
  onForgetResults,
  onLicences,
  onClose,
}: SettingsProps) {
  const [storage, setStorage] = useState<Storage | null>(null);
  const [notifications, setNotifications] = useState(true);
  const snackbar = useSnackbar();
  const info = MediaScanner.getAppInfo();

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
    const lines = [
      `FileTwin ${info.version} (${info.build})`,
      `Android ${info.android} (SDK ${info.sdk}), ${info.device}`,
      `Photo access: ${status?.mediaAccess ?? 'unknown'}, locations: ${status?.locationAccess ? 'yes' : 'no'}`,
      `Notifications: ${notifications ? 'on' : 'off'}`,
      `Files known: ${storage?.files ?? 0}, read: ${storage?.hashed ?? 0}`,
      `Results from the computer: ${resultFiles === null ? 'none' : `${resultFiles} files`}`,
    ];
    // BR-PRIV-05: versions, settings and counts, never a name or a path.
    Share.share({ message: lines.join('\n') });
  };

  const scanning = status?.progress != null;
  return (
    <>
      <TopBar title="Settings" onBack={onClose} />
      <ScrollView contentContainerStyle={styles.content}>
        <AppearanceCard />
        <Card title="Permissions">
          <Row label="Photos and videos" value={ACCESS[status?.mediaAccess ?? 'none']} />
          <Row
            label="Locations in photos"
            value={status?.locationAccess ? 'Allowed' : 'Not allowed'}
          />
          <Row label="Notifications" value={notifications ? 'On' : 'Off'} />
          <Body tone="muted">
            FileTwin needs the original photos and videos, with their locations, to read them
            exactly. Locations never go into a report. Notifications show a scan that continues in
            the background.
          </Body>
          <Button label="Open Android settings" secondary onPress={() => Linking.openSettings()} />
          {!notifications && (
            <Button
              label="Turn on notifications"
              secondary
              onPress={() => MediaScanner.openNotificationSettings()}
            />
          )}
        </Card>
        {storage && (
          <Card title="Saved data">
            <Body tone="muted">
              FileTwin remembers what it read, so the next scan only reads new and changed files.
            </Body>
            <Row
              label="Files known"
              value={`${formatCount(storage.files)}, ${formatCount(storage.hashed)} read`}
            />
            <Row label="Size of what was read" value={formatBytes(storage.databaseBytes)} />
            <Row
              label="Results from the computer"
              value={storage.resultsBytes > 0 ? formatBytes(storage.resultsBytes) : 'None'}
            />
            <Row
              label="Temporary files"
              value={storage.temporaryBytes > 0 ? formatBytes(storage.temporaryBytes) : 'None'}
            />
            <Button
              label="Forget read files"
              secondary
              disabled={scanning || storage.hashed === 0}
              onPress={() =>
                clear(
                  [
                    'Forget the files FileTwin read?',
                    'The next scan reads every photo and video again, which can take a while. Your photos and videos are not changed.',
                    'Forget',
                  ],
                  () => MediaScanner.forgetHashes(),
                  'FileTwin forgot the files it read.',
                )
              }
            />
            <Button
              label="Remove the computer's results"
              secondary
              disabled={storage.resultsBytes === 0}
              onPress={() =>
                clear(
                  [
                    "Remove the computer's results?",
                    'You can open them again from the file the computer saved.',
                    'Remove',
                  ],
                  onForgetResults,
                  "The computer's results were removed.",
                )
              }
            />
            <Button
              label="Clear temporary files"
              secondary
              disabled={storage.temporaryBytes === 0}
              onPress={() =>
                clear(
                  [
                    'Clear temporary files?',
                    'Copies of reports made for saving or sharing are removed. Reports already saved in Downloads stay.',
                    'Clear',
                  ],
                  () => MediaScanner.clearTemporaryFiles(),
                  'Temporary files were cleared.',
                )
              }
            />
            <Body tone="muted">Each asks first. None of them changes your photos and videos.</Body>
          </Card>
        )}
        <Card title="About FileTwin">
          <Row label="Version" value={info.version} />
          <Body>
            FileTwin finds which of your photos and videos are already on your computer. It only
            reports: it never changes, moves or deletes a file.
          </Body>
          <Body tone="muted">
            It has no internet access. A report or a file of results leaves the phone only when you
            save or share it.
          </Body>
        </Card>
        <Card title="Licences">
          <Body tone="muted">
            FileTwin is built with {licences.length} libraries and components. Their licences can be
            read here.
          </Body>
          <Button label="Show licences" secondary onPress={onLicences} />
        </Card>
        <Card title="Help">
          <Body tone="muted">
            To report a problem, share these details with your message. They contain versions and
            counts, but no file or folder names.
          </Body>
          <Button label="Share technical details" secondary onPress={share} />
        </Card>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  // The bottom space keeps the last button above Android's navigation bar.
  content: { padding: 16, paddingBottom: 72, gap: 16 },
});
