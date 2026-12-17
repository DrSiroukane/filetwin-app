# FileTwin mobile

Android app (13 or newer) that lists photos and videos, calculates a SHA-256 hash of each original file, and exports a report. It also shows the computer's results next to the photos.

The interface is React Native with Expo. Everything that touches files is in one Kotlin module, `modules/media-scanner`. Expo generates the `android/` folder from `app.json`, so don't edit it.

## Commands

Run these in `apps/mobile`. They need Android Studio with its SDK. On Windows, its Java and SDK are found automatically.

| Command | Use |
|---|---|
| `pnpm android` | Development build on an emulator or phone, with live reload |
| `pnpm apk` | Signed APK for phones, in `dist/` |
| `pnpm apk emulator` | The same for the emulator |
| `pnpm test` | Tests that need no Android tools |
| `pnpm test:kotlin` | Kotlin tests, and reading a Kotlin report with `packages/core`. Run `pnpm prebuild` once first |
| `pnpm test:emulator` | Uses the installed APK as a person would. Emulator only: it resets the app and adds files |

## Signing key

`pnpm apk` creates a key in `.filetwin` in your home folder the first time, outside Git. **Back that folder up.** Without it, a new version can't be installed over the old one.

## Good to know

- Release builds have no internet permission, so Android blocks every connection.
- On Windows, native libraries with long paths can exceed the 260-character limit. That is why the workspace uses `nodeLinker: hoisted`, and why `react-native-safe-area-context` isn't used.
- Builds are much slower while the emulator is running.
- Reading is limited to 1 GB per second. The emulator tests lower it with a file only adb can create. See `testReadSpeed` in `Scanner.kt`.
