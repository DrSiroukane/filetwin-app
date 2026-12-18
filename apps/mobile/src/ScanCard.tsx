import { useState } from 'react';
import MediaScanner, { type Progress, type Status } from '../modules/media-scanner';
import { askForNotifications } from './access';
import { text } from './i18n';
import { explainStop, explainUnread, formatDate, formatFiles, messageOf, sum } from './text';
import { Body, Button, Card, Notice, ProgressBar, Row } from './ui';

function Running({ progress }: { progress: Progress }) {
  const t = text().phone.scan;
  if (progress.phase === 'listing') return <Body>{t.listing}</Body>;
  const { phase, filesDone, filesTotal, bytesDone, bytesTotal } = progress;
  return (
    <>
      <ProgressBar value={bytesTotal > 0 ? bytesDone / bytesTotal : 0} />
      <Body>{t.progress(filesDone, filesTotal, bytesDone, bytesTotal)}</Body>
      {phase === 'cooling' ? <Notice>{t.cooling}</Notice> : <Body tone="muted">{t.leave}</Body>}
    </>
  );
}

export function ScanCard({ status, step }: { status: Status; step?: number }) {
  const [error, setError] = useState<string | null>(null);
  const { progress, lastScan, totals } = status;
  const failure = error ?? (status.failure && messageOf(new Error(status.failure)));
  const t = text().phone.scan;
  const start = (fromScratch: boolean) => () => {
    setError(null);
    askForNotifications()
      .then(() => MediaScanner.start(fromScratch))
      .catch((cause) => setError(messageOf(cause)));
  };

  if (progress) {
    return (
      <Card title={t.scanning} step={step}>
        <Running progress={progress} />
        <Button label={t.stop} secondary onPress={() => MediaScanner.stop()} />
      </Card>
    );
  }

  const ready = sum(totals, (total) => total.state === 'hashed');
  const pending = sum(totals, (total) => total.state === 'pending');
  const unread = totals.filter((total) => !['hashed', 'pending'].includes(total.state));
  const reasons = [...new Set(unread.map((total) => total.state))];

  return (
    <Card title={t.title} step={step}>
      {lastScan ? (
        <>
          <Row label={t.last} value={formatDate(lastScan.startedAt)} />
          <Row label={t.ready} value={formatFiles(ready.files)} />
          {pending.files > 0 && <Row label={t.pending} value={formatFiles(pending.files)} />}
          {reasons.map((reason) => (
            <Row
              key={reason}
              label={explainUnread(reason)}
              value={formatFiles(sum(unread, (total) => total.state === reason).files)}
            />
          ))}
          {!lastScan.complete && <Notice>{explainStop(status.stopReason)}</Notice>}
          {lastScan.partialAccess && <Notice>{t.partial}</Notice>}
        </>
      ) : (
        <Body>{t.first}</Body>
      )}
      {failure && <Body tone="error">{t.failed(failure)}</Body>}
      <Button
        label={!lastScan ? t.start : lastScan.complete ? t.again : t.continue}
        onPress={start(false)}
      />
      {lastScan && <Button label={t.readAgain} secondary onPress={start(true)} />}
    </Card>
  );
}
