import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import MediaScanner, { type Status } from '../modules/media-scanner';
import { version } from '../package.json';
import { messageOf } from './text';
import { Body, Button, Card, Notice, useSnackbar } from './ui';

export function ReportCard({ status }: { status: Status }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const snackbar = useSnackbar();
  if (!status.lastScan || status.progress) return null;

  const withReport = (use: (uri: string) => Promise<void>) => async () => {
    setBusy(true);
    setError(null);
    try {
      await use(await MediaScanner.createReport(version));
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setBusy(false);
    }
  };

  const share = withReport((uri) =>
    Sharing.shareAsync(uri, { mimeType: 'application/gzip', dialogTitle: 'Share report' }),
  );

  return (
    <Card title="Report">
      <Body>Send the report to your computer to see which files it already has.</Body>
      <Body tone="muted">
        It contains names, folders, sizes, dates and fingerprints, but no pictures and no locations.
        Someone who has the same file could tell from its fingerprint that you have it too, so only
        share the report with people you trust.
      </Body>
      {!status.lastScan.complete && (
        <Notice>The scan didn't finish, so the report will be marked as incomplete.</Notice>
      )}
      {error && <Body tone="error">The report couldn't be created: {error}</Body>}
      <Button
        label="Save to Downloads"
        disabled={busy}
        onPress={withReport(async (uri) => {
          const savedAs = await MediaScanner.saveToDownloads(uri);
          snackbar(`Saved as ${savedAs}`, { label: 'Share', run: share });
        })}
      />
      <Button label="Share" secondary disabled={busy} onPress={share} />
    </Card>
  );
}
