import { useState } from 'react';
import { Linking } from 'react-native';
import type { Status } from '../modules/media-scanner';
import { askForLocation, askForMedia } from './access';
import { text } from './i18n';
import { Body, Button, Card } from './ui';

/** Explains each permission before Android asks for it. Shows nothing once both are given. */
export function AccessCard({ status, onAnswer }: { status: Status; onAnswer: () => void }) {
  const [blocked, setBlocked] = useState(false);
  const t = text().phone.access;

  const ask = (question: () => Promise<boolean>) => async () => {
    setBlocked(!(await question()));
    onAnswer();
  };
  const settings = blocked && (
    <>
      <Body tone="error">{t.blocked}</Body>
      <Button label={t.openSettings} secondary onPress={() => Linking.openSettings()} />
    </>
  );

  if (status.mediaAccess === 'none') {
    return (
      <Card title={t.title}>
        <Body>{t.why}</Body>
        <Body>{t.locations}</Body>
        <Body>{t.never}</Body>
        <Button label={t.choose} onPress={ask(askForMedia)} />
        {settings}
      </Card>
    );
  }
  if (!status.locationAccess) {
    return (
      <Card title={t.locationTitle}>
        <Body>{t.locationWhy}</Body>
        <Body>{t.locationNever}</Body>
        <Button label={t.allowLocation} onPress={ask(askForLocation)} />
        {settings}
      </Card>
    );
  }
  return null;
}
