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
