import { useState } from 'react';
import { Linking } from 'react-native';
import type { Status } from '../modules/media-scanner';
import { askForLocation, askForMedia } from './access';
import { Body, Button, Card } from './ui';

/** Explains each permission before Android asks for it. Shows nothing once both are given. */
export function AccessCard({ status, onAnswer }: { status: Status; onAnswer: () => void }) {
  const [blocked, setBlocked] = useState(false);

  const ask = (question: () => Promise<boolean>) => async () => {
    setBlocked(!(await question()));
    onAnswer();
  };
  const settings = blocked && (
    <>
      <Body tone="error">
        Android no longer asks this question. Open Permissions in the settings.
      </Body>
      <Button label="Open settings" secondary onPress={() => Linking.openSettings()} />
    </>
  );

  if (status.mediaAccess === 'none') {
    return (
      <Card title="Let FileTwin see your photos and videos">
        <Body>
          FileTwin lists them and calculates a fingerprint of each one, so your computer can tell
          which it already has.
        </Body>
        <Body>
          It also asks for the locations stored in them. Android otherwise hides that part of each
          file, which makes the fingerprint wrong. Locations are never put in a report.
        </Body>
        <Body>
          It never changes or deletes your files, and nothing leaves your phone by itself.
        </Body>
        <Button label="Choose access" onPress={ask(askForMedia)} />
        {settings}
      </Card>
    );
  }
  if (!status.locationAccess) {
    return (
      <Card title="Photo locations are off">
        <Body>
          Without it, Android removes the location from your photos and videos when an app reads
          them. The fingerprint is then wrong, and files you already copied would look missing.
        </Body>
        <Body>FileTwin doesn't use your location, and never puts it in a report.</Body>
        <Button label="Allow photo locations" onPress={ask(askForLocation)} />
        {settings}
      </Card>
    );
  }
  return null;
}
