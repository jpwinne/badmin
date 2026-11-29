// Raises the Android app version and builds a new APK (`npm run android:apk`).
//
//   npm run android:apk:next                  versionCode +1, versionName 1.0 -> 1.1
//   npm run android:apk:next -- --name=2.0    versionCode +1, versionName 2.0
//   npm run android:apk:next -- --dry-run     only show the new version, change nothing
//
// Android only installs an update over the existing app when versionCode is higher, so
// raise it for every APK you share. If the build fails the raised version is kept; that is
// harmless (versionCode only has to go up), the next run raises it again.
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const buildGradle = fileURLToPath(new URL('../android/app/build.gradle', import.meta.url));
const CODE = /(versionCode\s+)(\d+)/;
const NAME = /(versionName\s+")([^"]+)(")/;

function fail(message) {
  console.error(`\n[android-next-version] ${message}`);
  process.exit(1);
}

/** 1.0 -> 1.1, 1.9 -> 1.10, 2 -> 3; a name without a trailing number cannot be raised. */
function nextName(name) {
  const match = name.match(/^(.*?)(\d+)$/);
  if (!match) fail(`Cannot raise versionName "${name}". Pass one with --name=<version>.`);
  return `${match[1]}${Number(match[2]) + 1}`;
}

function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const nameArg = args.find((a) => a.startsWith('--name='))?.slice('--name='.length);

  const gradle = readFileSync(buildGradle, 'utf8');
  const code = gradle.match(CODE);
  const name = gradle.match(NAME);
  if (!code || !name) fail(`No versionCode / versionName found in ${buildGradle}.`);

  const newCode = Number(code[2]) + 1;
  const newName = nameArg || nextName(name[2]);
  console.log(
    `[android-next-version] versionCode ${code[2]} -> ${newCode}, versionName ${name[2]} -> ${newName}`,
  );
  if (dryRun) return;

  const updated = gradle
    .replace(CODE, `$1${newCode}`)
    .replace(NAME, (_, before, _old, after) => `${before}${newName}${after}`);
  writeFileSync(buildGradle, updated);

  execSync('npm run android:apk', { cwd: root, stdio: 'inherit' });
}

main();
