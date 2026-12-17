import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('..', import.meta.url));
const windows = process.platform === 'win32';

/** The environment, with Android Studio's Java and SDK if none are set on Windows. */
export const env = { ...process.env };
if (windows) {
  env.JAVA_HOME ??= join(env.ProgramFiles ?? 'C:/Program Files', 'Android/Android Studio/jbr');
  env.ANDROID_HOME ??= join(env.LOCALAPPDATA ?? '', 'Android/Sdk');
}

/** Runs a command and stops the script if it fails. Arguments must not need quoting. */
export function run(command, options = {}) {
  const { status } = spawnSync(command, {
    cwd: root,
    env,
    stdio: 'inherit',
    shell: true,
    ...options,
  });
  if (status !== 0) process.exit(status ?? 1);
}

export function gradle(args, extraEnv = {}) {
  const cwd = join(root, 'android');
  if (!existsSync(cwd)) {
    console.error('The android folder is missing. Run: pnpm prebuild');
    process.exit(1);
  }
  run([windows ? '.\\gradlew.bat' : './gradlew', ...args].join(' '), {
    cwd,
    env: { ...env, ...extraEnv },
  });
}
