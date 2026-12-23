# RealWars · Signal Yard 1.4

**[Download RealWars APK for Android](https://github.com/badarbuilds/RealWars/raw/refs/heads/main/dist/RealWars.apk)** · [SHA-256](dist/SHA256SUMS) · [Build without Android Studio](android/README.md) · [Reference research](RESEARCH.md) · [Sound credits](public/audio/CREDITS.md)

This is a locally signed test build for Android 8+ with a current WebView and WebGL 2. The APK packages the game, models, pose detector and samples. One Android phone hosts the match directly on your private Wi-Fi. No PC, Internet account or external server is required for local multiplayer.

Play only with consenting adults in a clear, well-lit private space. Stay stationary and turn gently. Keep bystanders away. Includes flashing effects. Stop if uncomfortable.

## Screenshots

| Home | 3v3 lobby |
| --- | --- |
| ![RealWars home menu with solo, multiplayer and armory options](docs/screenshots/home.jpg) | ![Six occupied lobby slots split between Blue and Amber teams](docs/screenshots/lobby.jpg) |
| Choose Room AR to place drones in your space, or head straight into multiplayer. | Invite nearby players, check your team color and start when all six players are ready. |

| Camera Drills | Armory |
| --- | --- |
| ![First-person drone practice with touch controls and ammo and armor meters](docs/screenshots/range.jpg) | ![AK-47 preview with optic, muzzle and stock options](docs/screenshots/armory.png) |
| Practice aiming and reloading over the camera feed. This capture uses a test video stream. | Preview 23 models and try different optics, muzzles and stocks before you equip one. |

These screenshots were captured in Chromium. The nearby device names and six-player lobby are simulated.

## Start a 3v3 match on six Android phones

![Nearby players with individual invite buttons](docs/screenshots/nearby.jpg)

1. Install the same APK on each phone. Connect to one trusted private Wi-Fi network, or turn on the host phone’s hotspot and connect the other five. The network must allow peer connections and private IPv4.
2. Leave RealWars open on all phones. Open **Multiplayer** and select **3 vs 3** on the host. Tap **Invite** beside a device name, allow camera access, and invite more players from the lobby. Each guest chooses **Accept** or **Decline**. An invitation lasts 30 seconds.
3. The APK advertises your display name (default phone model) on the private network while available. Change the name under Multiplayer. Discovery uses UDP port 41763. If broadcasts are blocked, use **Host Room** and share the 12-character code privately. Guests can enter it under **Join Room**. Teams alternate in join order. Players 1, 3 and 5 wear solid blue tops. Players 2, 4 and 6 wear bright orange or yellow tops.
4. Keep all phones in the foreground. When the roster reads 6/6 the host taps **Start Match**. The lobby expires after three minutes. Each match lasts 60 seconds or until a side scores 15.
5. Aim at a consenting opponent’s torso. Keep shoulders and hips visible in good lighting. The local pose model samples shirt color. A friendly or unclassified torso in the reticle blocks scoring. This classifier can make mistakes, particularly with patterned clothes, shadows or partial views.

If joining fails, check the code and use a network without guest isolation. Leaving or backgrounding a phone can end the room. Start a new room after a disconnect. Codes encode a local endpoint and a short random value. LAN traffic is plain TCP and assumes trusted players. The host controls the clock and scores, but trusts rate-limited tag reports from each phone. Video is processed locally.

## Solo

* **Room AR** runs inside the APK. Allow camera access, then slowly scan a textured floor in good light. Aim at the far corner. When the mint ring appears, press FIRE to anchor the wave there. Turn away and back to check placement. A scout can circle behind the original viewing position. On Android, shots that miss drones leave up to 12 temporary marks on detected walls and floors. Scan textured surfaces first. Marks follow the tracked surfaces until tracking is lost or the round ends. Requires an ARCore-compatible phone and current Google Play Services for AR. If ARCore cannot start, the app tries Gyro Solo. Gyro mode cannot anchor drones to a floor.
* Android asks for camera permission on first use. If you previously denied it, go to Settings → Apps → RealWars → Permissions → Camera and choose Allow while using the app. If another app is using the camera, close it before retrying.
* **Gyro Solo** works with a camera and optional orientation sensors. Face forward when starting. The APK reads the Android rotation vector when available. This fallback tracks rotation only. Use Room AR for actual floor placement and positional tracking. It does not scan floors.
* Both modes have six waves and bosses at waves three and six. Land 28 hits within 110 seconds. Yellow lights warn of attacks. Use EMP twice per match to delay attacks by four seconds each. Pause stops the solo clock. Exit releases the camera.
* **Camera Drills** uses the live camera in a 15-hit, 60-second practice round with rotation tracking on supported phones. Without motion data, targets remain screen-relative. Choose Room AR for floor placement. Use the mouse or tap drones directly.
* **Armory** has 23 original procedural approximations with custom game stats. Swipe horizontally or use the arrows to browse the models. Choose an optic, muzzle and stock, then equip. Hold FIRE for automatic weapons. AIM toggles magnification outside immersive AR. In Room AR use the center sight to maintain the camera projection. Tap reload or press R. Empty magazines reload automatically.

## Player Tag and multiplayer

Player Tag uses local MoveNet MultiPose inference. Aim at a consenting player's torso until the reticle turns green, then tap FIRE. There is a 750 ms scoring cooldown. No cards are needed. The detector estimates body bounds. It can score a poster or teammate and miss players who are partially visible. There is no face recognition, player identification or camera upload.

Duel and free-for-all (three or four players) use the same host and join flow. All detected bodies count in those modes. Only 3v3 checks team colors. There is no facial identification.

### Optional browser server and PC build

Use Node.js 22 or 24 in the repo root.

    npm ci
    npm run build
    npm start

For PC testing open http://127.0.0.1:8080/ in Chromium. Run the following in another terminal while the local server runs.

    node duel-test.cjs
    node teams-test.cjs

For browser-only multiplayer across devices, set TLS_CERT and TLS_KEY to the paths of a trusted certificate chain and matching private key outside the repo before npm start. This enables WSS on all interfaces on port 8080. In the browser enter the certificate hostname and port, e.g. game.example.org:8080, without a URL scheme. Use a trusted private network. Scores are rate limited but client-reported. Codes are temporary and do not authenticate users.

For a USB browser test without a certificate, install [Android Platform Tools](https://developer.android.com/tools/releases/platform-tools) and run adb -s SERIAL reverse tcp:8080 tcp:8080 for each authorized device. Open http://127.0.0.1:8080/ in Chrome on each device. Browser rooms use 4–10 characters, start automatically when full and are separate from APK rooms. Remove the forwarding and disable USB debugging after testing.

## Implementation and validation

Three.js renders game and weapon geometry separately. The APK uses a native ARCore session, an OpenGL camera surface, plane hit tests and a world anchor. The separate browser build uses WebXR. In compatible browsers, anchors refine placement, light estimates adjust the directional light and CPU depth can hide a drone whose center is behind a surface. This is a coarse occlusion test. It does not reconstruct furniture or guarantee collision avoidance. Tracking can drift. Audio uses licensed downloaded samples decoded through Web Audio. Weapon profiles mix shared samples and do not claim exact recordings for each real model.

The APK was built and signature-checked in Linux. Chromium tests used simulated video and XR poses. The Android TCP room logic was exercised with six JVM endpoints. Automated tests also cover shirt classification, friendly blocking, turn-away and positional parallax. Physical device tracking, real jersey colors, latency, hotspot compatibility and six-phone play still require hardware validation.

Run the local checks with Node 22+ and a JDK on a private IPv4 network.

    node tests/flight.mjs
    node player-teams-test.mjs
    javac -d node_modules/.lan-tests android/LanGame.java android/test/LanTest.java
    java -cp node_modules/.lan-tests com.badarbuilds.realwars.LanTest
