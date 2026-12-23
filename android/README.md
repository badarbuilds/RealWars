# RealWars APK from a PC

The app runs the bundled game inside Android System WebView in landscape. It requires Android 8.0+ (API 26), OpenGL ES 3.0 and an up-to-date WebView with hardware acceleration and WebGL enabled. Camera modes need camera permission. Motion controls need compatible sensors. The APK includes a private LAN match server. See the [phone hosting instructions](../README.md).

## Command-line build

Install Python 3.9+, Node.js 22 or 24, JDK 17 or 21, and the [Android SDK command-line tools](https://developer.android.com/tools/sdkmanager). Android Studio and Gradle are optional. Put the JDK and SDK command-line tools on PATH. Set ANDROID_HOME to the SDK directory. Accept the SDK license prompts after reading them.

From the repository root, run each command in order. On Windows use PowerShell, replace `python` with `py` if needed and use `sdkmanager.bat`.

```sh
sdkmanager "platforms;android-35" "build-tools;35.0.0" "platform-tools"
npm ci
npm run build
python android/build.py
```

The builder compiles the Java launcher, converts it to DEX, packages local assets with all paths relative to public/, aligns the APK and verifies its signature. It writes `dist/RealWars.apk`. Use `python android/build.py --help` for explicit SDK paths or an alternative Eclipse compiler JAR. Rebuild the web bundle before packaging changed game code.

A local test key is generated under `~/.android/realwars-test.p12`. Keep it outside the repository. This key uses a public test password and is unsuitable for distribution. Use the same key for local upgrades. A build signed on another PC may require uninstalling the old app first, which erases its data. Use [Android release signing](https://developer.android.com/studio/publish/app-signing) before publishing.

## Install and check on a phone

Transfer the APK to your test device or use `adb install -r dist/RealWars.apk` with an authorized USB debugging connection. For a physical smoke test, stand still in a safe, well-lit private space with consenting adults. Check the touch controls, accept the camera prompt for a camera mode, turn gently in place, and confirm the camera indicator goes away on leaving the round. Denying camera access should still allow the non-camera range.

The local document uses `https://appassets.androidplatform.net/index.html` as a secure origin. Android serves these assets directly from the APK. Only this origin may request video capture. The app never requests microphone access. Gyro Solo uses Android rotation-vector samples. Multiplayer uses a native TCP bridge restricted to the bundled game page. Use a trusted network because LAN messages are unencrypted. The WebView disallows cleartext networking. A tapped external HTTPS link opens in the default browser.

## Local Room AR handoff

The WebView does not provide immersive WebXR. Tapping the /open-room link starts a read-only server on a random loopback port and launches Chrome (or the default browser if Chrome is absent). The browser opens http://127.0.0.1:<port>/?roomar=1, a potentially trustworthy local origin. No external host is needed. Only GET requests for the bundled game files are served. This local server does not host multiplayer matches.

The server lives with the Android activity. Keep RealWars open in the background. If Android reclaims the app, reopen Room AR from the launcher menu. Allow the browser's separate AR prompt. Immersive mode requires a compatible phone, Chrome with WebXR support and Google Play Services for AR. Availability varies by device. The APK contains no native ARCore SDK.
