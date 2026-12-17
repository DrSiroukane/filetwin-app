import type { Results } from './results';
import { formatDate, formatFiles } from './text';
import { Body, Button, Card, Row } from './ui';

interface ResultsCardProps {
  results: Results | null;
  busy: boolean;
  error: string | null;
  onChoose: () => void;
  onShow: () => void;
}

/** On the first screen: opens the computer's answer. */
export function ResultsCard({ results, busy, error, onChoose, onShow }: ResultsCardProps) {
  return (
    <Card title="Results from your computer">
      {results ? (
        <>
          <Row label="Compared" value={formatDate(Date.parse(results.header.comparedAt))} />
          <Row label="In the results" value={formatFiles(results.records.length)} />
          <Button label="Show results" disabled={busy} onPress={onShow} />
        </>
      ) : (
        <Body>
          In FileTwin on the computer, choose "Save for phone". Copy that file to this phone, then
          open it here.
        </Body>
      )}
      {error && <Body tone="error">{error}</Body>}
      {busy && <Body tone="muted">Opening results…</Body>}
      <Button
        label={results ? 'Open newer results' : 'Open results'}
        secondary={results !== null}
        disabled={busy}
        onPress={onChoose}
      />
    </Card>
  );
}
