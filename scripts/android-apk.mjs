// Builds a debug APK of the Android app from the command line (no Android Studio needed).
// Run through `npm run android:apk`, which first builds the Angular app and syncs it into android/.
//
// Android SDK: the first one found of
//   --sdk=<folder>, ANDROID_HOME, ANDROID_SDK_ROOT, sdk.dir in android/local.properties,
//   C:\Colruyt\tools\androidsdk (a folder holding "cmdline-tools").
// JDK 21-24 (Capacitor 8 needs 21+, Gradle 8.14 runs on 24 at most): JAVA_HOME when it fits,
// else the oldest fitting JDK in ~/.jdks.
//
// The first run asks you to accept the Android SDK licences and downloads the missing SDK parts.
// The APK is copied to dist/android/badmin-<version>-debug.apk, ready to share.
import { execSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_SDK = 'C:\\Colruyt\\tools\\androidsdk';
const isWindows = process.platform === 'win32';
const root = fileURLToPath(new URL('../', import.meta.url));
const androidDir = join(root, 'android');
const localProperties = join(androidDir, 'local.properties');

function fail(message) {
  console.error(`\n[android-apk] ${message}`);
  process.exit(1);
}

function sdkDirFromLocalProperties() {
  if (!existsSync(localProperties)) return undefined;
  const line = readFileSync(localProperties, 'utf8').match(/^sdk\.dir=(.*)$/m);
  return line ? line[1].trim().replace(/\\(.)/g, '$1') : undefined;
}

function findSdk() {
  const arg = process.argv.find((a) => a.startsWith('--sdk='))?.slice('--sdk='.length);
  const candidates = [
    arg,
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    sdkDirFromLocalProperties(),
    DEFAULT_SDK,
  ];
  const sdk = candidates.find((dir) => dir && existsSync(dir));
  if (!sdk) fail(`No Android SDK found. Pass --sdk=<folder> or set ANDROID_HOME.`);
  return sdk;
}

/** sdkmanager in either the standard (cmdline-tools/latest/bin) or the unzipped (cmdline-tools/bin) layout. */
function findSdkManager(sdk) {
  const name = isWindows ? 'sdkmanager.bat' : 'sdkmanager';
  const found = ['latest', '']
    .map((sub) => join(sdk, 'cmdline-tools', sub, 'bin', name))
    .find((path) => existsSync(path));
  if (!found) fail(`No sdkmanager under ${join(sdk, 'cmdline-tools')}.`);
  return found;
}

function javaMajor(javaHome) {
  const release = join(javaHome, 'release');
  if (!existsSync(release)) return 0;
  const version = readFileSync(release, 'utf8').match(/^JAVA_VERSION="(\d+)/m);
  return version ? Number(version[1]) : 0;
}

/** Capacitor 8 needs Java 21+; Gradle 8.14 (android/gradle/wrapper) runs on Java 24 at most. */
function isSupportedJdk(javaHome) {
  const major = javaMajor(javaHome);
  return major >= 21 && major <= 24;
}

function findJdk() {
  const fromEnv = process.env.JAVA_HOME;
  if (fromEnv && isSupportedJdk(fromEnv)) return fromEnv;
  const jdks = join(homedir(), '.jdks');
  const found = existsSync(jdks)
    ? readdirSync(jdks)
        .map((name) => join(jdks, name))
        .filter(isSupportedJdk)
        .sort((a, b) => javaMajor(a) - javaMajor(b))
    : [];
  if (found.length === 0) fail('No JDK 21-24 found. Install JDK 21 and set JAVA_HOME to it.');
  return found[0];
}

function run(command, env, options = {}) {
  execSync(command, { cwd: androidDir, stdio: 'inherit', env, ...options });
}

/** Tells Gradle where the SDK is (android/local.properties is git-ignored). */
function writeLocalProperties(sdk) {
  const escaped = sdk.replace(/\\/g, '\\\\').replace(/:/g, '\\:');
  writeFileSync(localProperties, `sdk.dir=${escaped}\n`);
}

function compileSdkVersion() {
  const variables = readFileSync(join(androidDir, 'variables.gradle'), 'utf8');
  return variables.match(/compileSdkVersion\s*=\s*(\d+)/)?.[1] ?? '36';
}

/** Licences must be accepted by you, so this only runs in an interactive terminal. */
function ensureLicences(sdk, sdkManager, env) {
  if (existsSync(join(sdk, 'licenses', 'android-sdk-license'))) return;
  const command = `"${sdkManager}" --sdk_root="${sdk}" --licenses`;
  if (!process.stdin.isTTY) {
    fail(
      `The Android SDK licences are not accepted yet. Run this once in a terminal:\n  ${command}`,
    );
  }
  console.log('\n[android-apk] Please read and accept the Android SDK licences.');
  run(command, env);
}

function ensurePackages(sdk, sdkManager, env) {
  const platform = `platforms;android-${compileSdkVersion()}`;
  const missing = [platform, 'platform-tools'].filter(
    (pkg) => !existsSync(join(sdk, ...pkg.split(';'))),
  );
  if (missing.length === 0) return;
  console.log(`\n[android-apk] Installing ${missing.join(', ')} ...`);
  run(`"${sdkManager}" --sdk_root="${sdk}" ${missing.map((p) => `"${p}"`).join(' ')}`, env);
}

function copyApk() {
  const apk = join(androidDir, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
  if (!existsSync(apk)) fail(`Build finished, but ${apk} is missing.`);
  const gradle = readFileSync(join(androidDir, 'app', 'build.gradle'), 'utf8');
  const version = gradle.match(/versionName\s+"([^"]+)"/)?.[1] ?? 'dev';
  const outDir = join(root, 'dist', 'android');
  mkdirSync(outDir, { recursive: true });
  const target = join(outDir, `badmin-${version}-debug.apk`);
  copyFileSync(apk, target);
  console.log(`\n[android-apk] APK ready: ${target}`);
}

function main() {
  const sdk = findSdk();
  const sdkManager = findSdkManager(sdk);
  const jdk = findJdk();
  console.log(`[android-apk] Android SDK: ${sdk}\n[android-apk] JDK: ${jdk}`);
  const env = { ...process.env, JAVA_HOME: jdk, ANDROID_HOME: sdk, ANDROID_SDK_ROOT: sdk };

  writeLocalProperties(sdk);
  ensureLicences(sdk, sdkManager, env);
  ensurePackages(sdk, sdkManager, env);

  // Full path: cmd.exe may be set up not to run programs from the current folder.
  const gradlew = join(androidDir, isWindows ? 'gradlew.bat' : 'gradlew');
  run(`"${gradlew}" assembleDebug`, env);
  copyApk();
}

main();
