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

On the first build, the script downloads ARCore 1.46.0 and AndroidX annotations from Google Maven, verifies pinned checksums and caches them under ~/.android/realwars-cache. The builder compiles the Java launcher, converts it to DEX, packages local assets with all paths relative to public/, aligns the APK and verifies its signature. It writes `dist/RealWars.apk`. Use `python android/build.py --help` for explicit SDK paths or an alternative Eclipse compiler JAR. Rebuild the web bundle before packaging changed game code.

A local test key is generated under `~/.android/realwars-test.p12`. Keep it outside the repository. This key uses a public test password and is unsuitable for distribution. Use the same key for local upgrades. A build signed on another PC may require uninstalling the old app first, which erases its data. Use [Android release signing](https://developer.android.com/studio/publish/app-signing) before publishing.

## Install and check on a phone

Transfer the APK to your test device or use `adb install -r dist/RealWars.apk` with an authorized USB debugging connection. For a physical smoke test, stand still in a safe, well-lit private space with consenting adults. Check the touch controls, accept the camera prompt for a camera mode, turn gently in place, and confirm the camera indicator goes away on leaving the round. Deny camera access once to check the recovery instructions. Grant the permission and try again.

## Native Room AR

The APK requests Android camera permission before starting a camera mode. Room AR uses ARCore and a GLSurfaceView beneath a transparent WebView. The ARCore session owns the camera and supplies view and projection matrices and a tracked anchor to Three.js. No browser handoff or local HTTP server is needed. Other camera modes use the WebView's video capture API with access limited to the packaged HTTPS origin. No microphone permission is requested.

Install or update Google Play Services for AR on a compatible phone. Verify stable floor placement, turn away and back, then exit and check camera release. Check Gyro Solo and Camera Drills separately. Android LAN play requires a trusted network. ARCore is subject to [Google's AR terms](https://developers.google.com/ar/develop/terms).

The camera bridge smoke test uses simulated Android responses and a test video stream. With playwright-core installed, run `node tests/android-camera.cjs` from the repository root. Set CHROMIUM to the executable path if needed.
