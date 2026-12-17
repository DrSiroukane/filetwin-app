import { PermissionsAndroid, Platform } from 'react-native';

const { PERMISSIONS, RESULTS } = PermissionsAndroid;

/**
 * Asks for photos and videos, and for the locations stored in them. Android usually shows a single
 * question for all of it. Returns false if it won't ask any more.
 */
export async function askForMedia(): Promise<boolean> {
  // From Android 14, asking for the third one too lets the user change a partial selection.
  const partial =
    Number(Platform.Version) >= 34 ? [PERMISSIONS.READ_MEDIA_VISUAL_USER_SELECTED] : [];
  const answers = await PermissionsAndroid.requestMultiple([
    PERMISSIONS.READ_MEDIA_IMAGES,
    PERMISSIONS.READ_MEDIA_VIDEO,
    PERMISSIONS.ACCESS_MEDIA_LOCATION,
    ...partial,
  ]);
  return Object.values(answers).some((answer) => answer !== RESULTS.NEVER_ASK_AGAIN);
}

/**
 * Asks to show the progress of a scan in a notification. The scan works without it, so the answer
 * doesn't matter, and Android stops asking after two refusals.
 */
export async function askForNotifications(): Promise<void> {
  await PermissionsAndroid.request(PERMISSIONS.POST_NOTIFICATIONS);
}

/** Asks again for the locations alone, if they were refused. */
export async function askForLocation(): Promise<boolean> {
  const answer = await PermissionsAndroid.request(PERMISSIONS.ACCESS_MEDIA_LOCATION);
  return answer !== RESULTS.NEVER_ASK_AGAIN;
}
