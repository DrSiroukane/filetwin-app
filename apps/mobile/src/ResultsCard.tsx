import { text } from './i18n';
import type { Results } from './results';
import { formatDate, formatFiles } from './text';
import { Body, Button, Card, Row } from './ui';

interface ResultsCardProps {
  results: Results | null;
  busy: boolean;
  error: string | null;
  onChoose: () => void;
  onShow: () => void;
  step?: number;
}

/** On the first screen: opens the computer's answer. */
export function ResultsCard({ results, busy, error, onChoose, onShow, step }: ResultsCardProps) {
  const t = text().phone.resultsCard;
  return (
    <Card title={t.title} step={step}>
      {results ? (
        <>
          <Row label={t.compared} value={formatDate(Date.parse(results.header.comparedAt))} />
          <Row label={t.inResults} value={formatFiles(results.records.length)} />
          <Button label={t.show} disabled={busy} onPress={onShow} />
        </>
      ) : (
        <Body>{t.how}</Body>
      )}
      {error && <Body tone="error">{error}</Body>}
      {busy && <Body tone="muted">{t.opening}</Body>}
      <Button
        label={results ? t.openNewer : t.open}
        secondary={results !== null}
        disabled={busy}
        onPress={onChoose}
      />
    </Card>
  );
}
