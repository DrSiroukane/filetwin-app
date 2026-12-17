# Hash probe

Does an Android app read the same bytes that are stored on the phone? This throwaway app reads each file in four ways, and a script compares the hashes with those made on the phone outside any app. It belongs to `hash_fidelity_plan`, task 03, in `filetwin-plans`.

## Run it

Requires Node 22, the Android SDK and one connected device or emulator. `JAVA_HOME` must point to Java 17 or newer, such as the one in Android Studio's `jbr` folder, and `ANDROID_HOME` to the SDK.

```bash
./gradlew assembleDebug
node run.mjs samples          # emulator only: creates test files with made-up locations
node run.mjs test             # tests those files
node run.mjs test list.txt    # tests real files: one full phone path per line
```

The script installs the app and changes only that app's own permissions. `test` never changes a photo or video. `samples` refuses to run on a real phone.

Results are printed and saved to `results/`, which Git ignores because they can contain personal file names.

## The four ways

| Name | How the file is opened |
|---|---|
| `uri` | Plain content URI |
| `uri-original` | Content URI with `MediaStore.setRequireOriginal` |
| `uri-original-format` | Same, and also asking Android not to convert videos |
| `path` | File path |
