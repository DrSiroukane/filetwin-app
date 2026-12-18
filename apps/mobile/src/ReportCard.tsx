import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import MediaScanner, { type Status } from '../modules/media-scanner';
import { version } from '../package.json';
import { text } from './i18n';
import { messageOf } from './text';
import { Body, Button, Card, Notice, useSnackbar } from './ui';

export function ReportCard({ status, step }: { status: Status; step?: number }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const snackbar = useSnackbar();
  const t = text().phone.report;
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
    Sharing.shareAsync(uri, { mimeType: 'application/gzip', dialogTitle: t.shareTitle }),
  );

  return (
    <Card title={t.title} step={step}>
      <Body>{t.send}</Body>
      <Body tone="muted">{t.contains}</Body>
      {!status.lastScan.complete && <Notice>{t.incomplete}</Notice>}
      {error && <Body tone="error">{t.failed(error)}</Body>}
      <Button
        label={t.save}
        disabled={busy}
        onPress={withReport(async (uri) => {
          const savedAs = await MediaScanner.saveToDownloads(uri);
          snackbar(t.saved(savedAs), { label: t.share, run: share });
        })}
      />
      <Button label={t.share} secondary disabled={busy} onPress={share} />
    </Card>
  );
}
