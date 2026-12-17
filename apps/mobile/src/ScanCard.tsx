import { useState } from 'react';
import MediaScanner, { type Progress, type Status } from '../modules/media-scanner';
import { askForNotifications } from './access';
import {
  explainStop,
  explainUnread,
  formatBytes,
  formatCount,
  formatDate,
  formatFiles,
  messageOf,
  sum,
} from './text';
import { Body, Button, Card, Notice, ProgressBar, Row } from './ui';

function Running({ progress }: { progress: Progress }) {
  if (progress.phase === 'listing') return <Body>Listing your photos and videos…</Body>;
  const { phase, filesDone, filesTotal, bytesDone, bytesTotal } = progress;
  return (
    <>
      <ProgressBar value={bytesTotal > 0 ? bytesDone / bytesTotal : 0} />
      <Body>
        {formatCount(filesDone)} of {formatFiles(filesTotal)}, {formatBytes(bytesDone)} of{' '}
        {formatBytes(bytesTotal)}
      </Body>
      {phase === 'cooling' ? (
        <Notice>The phone is too hot. The scan continues when it has cooled down.</Notice>
      ) : (
        <Body tone="muted">
          You can leave the app or turn off the screen. If the scan stops, you can continue it later
          without starting again.
        </Body>
      )}
    </>
  );
}

export function ScanCard({ status }: { status: Status }) {
  const [error, setError] = useState<string | null>(null);
  const { progress, lastScan, totals } = status;
  const failure = error ?? status.failure;
  const start = (fromScratch: boolean) => () => {
    setError(null);
    askForNotifications()
      .then(() => MediaScanner.start(fromScratch))
      .catch((cause) => setError(messageOf(cause)));
  };

  if (progress) {
    return (
      <Card title="Scanning">
        <Running progress={progress} />
        <Button label="Stop" secondary onPress={() => MediaScanner.stop()} />
      </Card>
    );
  }

  const ready = sum(totals, (total) => total.state === 'hashed');
  const pending = sum(totals, (total) => total.state === 'pending');
  const unread = totals.filter((total) => !['hashed', 'pending'].includes(total.state));
  const reasons = [...new Set(unread.map((total) => total.state))];

  return (
    <Card title="Scan">
      {lastScan ? (
        <>
          <Row label="Last scan" value={formatDate(lastScan.startedAt)} />
          <Row label="Ready to compare" value={formatFiles(ready.files)} />
          {pending.files > 0 && <Row label="Still to read" value={formatFiles(pending.files)} />}
          {reasons.map((reason) => (
            <Row
              key={reason}
              label={explainUnread(reason)}
              value={formatFiles(sum(unread, (total) => total.state === reason).files)}
            />
          ))}
          {!lastScan.complete && <Notice>{explainStop(status.stopReason)}</Notice>}
          {lastScan.partialAccess && (
            <Notice>This scan covers only the photos and videos you selected for FileTwin.</Notice>
          )}
        </>
      ) : (
        <Body>
          The first scan reads every photo and video once. Later scans only read new ones.
        </Body>
      )}
      {failure && <Body tone="error">The scan failed: {failure}</Body>}
      <Button
        label={!lastScan ? 'Start scan' : lastScan.complete ? 'Scan again' : 'Continue scan'}
        onPress={start(false)}
      />
      {lastScan && <Button label="Read every file again" secondary onPress={start(true)} />}
    </Card>
  );
}
