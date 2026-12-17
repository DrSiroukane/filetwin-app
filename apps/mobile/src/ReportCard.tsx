import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import MediaScanner, { type Status } from '../modules/media-scanner';
import { version } from '../package.json';
import { messageOf } from './text';
import { Body, Button, Card, Notice, Success } from './ui';

export function ReportCard({ status }: { status: Status }) {
  const [busy, setBusy] = useState(false);
  const [savedAs, setSavedAs] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!status.lastScan || status.progress) return null;

  const withReport = (use: (uri: string) => Promise<void>) => async () => {
    setBusy(true);
    setSavedAs(null);
    setError(null);
    try {
      await use(await MediaScanner.createReport(version));
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setBusy(false);
    }
  };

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
      {/* Beside the buttons, because anything lower could be off the screen. */}
      {savedAs && <Success>Saved as {savedAs}</Success>}
      {error && <Body tone="error">The report couldn't be created: {error}</Body>}
      <Button
        label="Save to Downloads"
        disabled={busy}
        onPress={withReport(async (uri) => setSavedAs(await MediaScanner.saveToDownloads(uri)))}
      />
      <Button
        label="Share"
        secondary
        disabled={busy}
        onPress={withReport((uri) =>
          Sharing.shareAsync(uri, { mimeType: 'application/gzip', dialogTitle: 'Share report' }),
        )}
      />
    </Card>
  );
}
