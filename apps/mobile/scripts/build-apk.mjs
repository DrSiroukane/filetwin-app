// Builds a signed APK that runs without a development server.
//   node scripts/build-apk.mjs             for phones (arm64)
//   node scripts/build-apk.mjs emulator    for the emulator (x86_64)
//
// The signing key is created on first use in ~/.filetwin, outside Git. Back that folder up: Android
// only installs an update over an existing app if both are signed with the same key.
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { env, gradle, root, run } from './android-env.mjs';

const emulator = process.argv[2] === 'emulator';
const architecture = emulator ? 'x86_64' : 'arm64-v8a';

const folder = join(homedir(), '.filetwin');
const keystore = join(folder, 'release.p12');
const passwordFile = join(folder, 'release-password.txt');
const ALIAS = 'filetwin';

if (!existsSync(keystore)) {
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  writeFileSync(passwordFile, randomBytes(24).toString('hex'), { mode: 0o600 });
  const keytool = env.JAVA_HOME ? join(env.JAVA_HOME, 'bin/keytool') : 'keytool';
  const { status } = spawnSync(
    keytool,
    ['-genkeypair', '-keystore', keystore, '-storetype', 'PKCS12', '-alias', ALIAS]
      .concat(['-keyalg', 'RSA', '-keysize', '4096', '-validity', '10950', '-dname', 'CN=FileTwin'])
      .concat(['-storepass:file', passwordFile]),
    { stdio: 'inherit' },
  );
  if (status !== 0) process.exit(status ?? 1);
  console.log(`Created a signing key in ${folder}. Back this folder up.`);
}
const password = readFileSync(passwordFile, 'utf8').trim();

// Starting clean is slow, so it is kept for the APK that goes to a phone.
const clean = emulator ? '' : ' --clean';
run(`npx expo prebuild --platform android${clean}`, { env: { ...env, CI: '1' } });
// The licences shown in the app follow exactly what goes into it (BR-UI-04).
run('node ../../scripts/licences.mjs mobile');
// Passed through the environment, so the password doesn't appear in the list of processes.
gradle([':app:assembleRelease', `-PreactNativeArchitectures=${architecture}`, '--console=plain'], {
  'ORG_GRADLE_PROJECT_android.injected.signing.store.file': keystore,
  'ORG_GRADLE_PROJECT_android.injected.signing.store.password': password,
  'ORG_GRADLE_PROJECT_android.injected.signing.key.alias': ALIAS,
  'ORG_GRADLE_PROJECT_android.injected.signing.key.password': password,
});

const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const apk = join(root, 'dist', `FileTwin-${version}${emulator ? '-emulator' : ''}.apk`);
mkdirSync(join(root, 'dist'), { recursive: true });
copyFileSync(join(root, 'android/app/build/outputs/apk/release/app-release.apk'), apk);
console.log(`\nAPK: ${apk}`);
