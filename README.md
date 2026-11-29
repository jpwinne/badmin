# Badmin

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 22.2.4.

## Development server

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Web version on GitHub Pages

The web app is published at **https://jpwinne.github.io/badmin/** by the workflow `.github/workflows/deploy-pages.yml`. On every push to `master` it runs the unit tests (a failing test stops the deployment), builds with `npm run build:pages` (`ng build --base-href /badmin/`, because the site lives under `/badmin/`) and publishes `dist/badmin/browser`. It can also be started by hand from the Actions tab.

- One-time setup: repository **Settings → Pages → Build and deployment → Source: GitHub Actions**.
- The site is public; every user's data stays in their own browser (`localStorage`).
- On a phone: open the link, then *Add to Home Screen* (iPhone: Safari → Share). The app still needs internet to start; it has no offline caching yet.

## Mobile app with Capacitor

This project is packaged as a native mobile app using [Capacitor](https://capacitorjs.com/), which wraps the Angular build in a native WebView shell. No backend server is required — the app runs fully standalone on the device.

### Prerequisites

- **Android**: [Android Studio](https://developer.android.com/studio) (includes the Android SDK and emulator).
- **iOS**: Xcode, which only runs on macOS. The iOS platform has not been added to this project yet; see below for how to add it.

### Configuration

Capacitor is configured in `capacitor.config.ts` at the project root:

- `appId`: `com.badmin.app`
- `appName`: `badmin`
- `webDir`: `dist/badmin/browser` — the production build output that gets copied into each native project.

The router uses `withHashLocation()` (see `src/app/app.config.ts`) so navigation works reliably inside the native WebView without relying on server-side URL rewriting.

### Building and syncing

Whenever the Angular app changes, rebuild it and copy the new output into the native platform(s):

```bash
npm run cap:sync
```

This runs `ng build` followed by `npx cap sync`, which copies the web assets and updates native plugin configuration for every platform that has been added.

### Running on Android

```bash
npm run cap:android
```

This builds the app, syncs it, and opens the `android/` project in Android Studio, from which you can run it on an emulator or a USB-connected device.

Without opening Android Studio (needs JDK 21 and the Android SDK command-line tools; see `scripts/android-apk.mjs` for how both are found, e.g. `npm run android:apk -- --sdk=C:\path\to\sdk`). The first run asks you to accept the SDK licences and downloads the missing SDK parts:

```bash
npm run android:apk        # debug APK in dist/android/badmin-<version>-debug.apk
npm run android:apk:next   # raise versionCode (+1) and versionName (1.0 -> 1.1), then build
npm run android:apk:next -- --name=2.0   # same, with a chosen versionName
npm run android:run   # build, install and start on a connected device or emulator
```

The debug APK can be installed on a phone directly (sideloading). Use `android:apk:next` for every APK you share: Android only installs an update over the existing app when its `versionCode` is higher and it is signed with the same key (the debug key in `~/.android/debug.keystore` of the PC that built it; back that file up). Publishing to the Play Store needs a signed release build, which is not set up yet.

### Android-specific behaviour

- **Hardware back button** (`@capacitor/app`, handled in `src/app/app.ts`): closes the topmost popup, otherwise goes to the previous wizard step like the on-screen Back button (`previousStep` in `src/app/services/back-navigation.ts`). On the first step it moves the app to the background. Without this handler, back would close the app, because the wizard has no browser history.
- **System bars**: Capacitor keeps the web view clear of the status and navigation bars (Android 15+ draws apps edge-to-edge). The strip behind the bars is dark like the app header (`windowBackground` in `android/app/src/main/res/values/styles.xml`), and `SystemBars.style: 'DARK'` in `capacitor.config.ts` makes the bar icons light.

### Adding iOS (macOS only)

The iOS platform requires Xcode and can only be added from a Mac:

```bash
npm install @capacitor/ios
npx cap add ios
```

After that, use `npx cap sync ios` and `npx cap open ios` the same way as the Android equivalents.

## Running unit tests

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
ng test
```

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Build and test

```bash
npx ng build 2>&1 | Out-String -Width 220
```

## Run full test suite

````bash
npx ng test 2>&1 | Out-String -Width 220
```bash


## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
````
