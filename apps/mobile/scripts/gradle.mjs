// Runs Gradle in the generated android folder: node scripts/gradle.mjs <arguments>
import { gradle } from './android-env.mjs';

gradle(process.argv.slice(2));
