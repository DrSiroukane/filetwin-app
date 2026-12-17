const { withDangerousMod } = require('expo/config-plugins');
const fs = require('node:fs');
const path = require('node:path');

// Development builds load JavaScript over the network, so only release builds lose the permissions.
const MANIFEST = `<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools">
  <uses-permission android:name="android.permission.INTERNET" tools:node="remove" />
  <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" tools:node="remove" />
  <uses-permission android:name="android.permission.ACCESS_WIFI_STATE" tools:node="remove" />
  <uses-permission android:name="android.permission.VIBRATE" tools:node="remove" />
</manifest>
`;

/** BR-PRIV-01: without the INTERNET permission, Android blocks every connection. */
module.exports = (config) =>
  withDangerousMod(config, [
    'android',
    (mod) => {
      const folder = path.join(mod.modRequest.platformProjectRoot, 'app/src/release');
      fs.mkdirSync(folder, { recursive: true });
      fs.writeFileSync(path.join(folder, 'AndroidManifest.xml'), MANIFEST);
      return mod;
    },
  ]);
