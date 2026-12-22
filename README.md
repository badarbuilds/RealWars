# RealWars · Signal Yard 1.1

[Android APK](dist/RealWars.apk) · [SHA-256](dist/SHA256SUMS) · [Build without Android Studio](android/README.md) · [Reference research](RESEARCH.md) · [Sound credits](public/audio/CREDITS.md)

This is a locally signed test build for Android 8+ with a current WebView and WebGL 2. The APK packages the game, models, pose detector and samples. There is no public matchmaking service. Use your own match server for network games.

Play only with consenting adults in a clear, well-lit private space. Stay stationary and turn gently. Keep bystanders away. Includes flashing effects. Stop if uncomfortable.

## Solo

* **Room AR** opens the bundled game in Chrome using a local server on the phone. Keep RealWars open in the background. Tap Room AR again, accept Chrome's AR prompt, and slowly point your phone at a textured patch of floor in the far corner. When a mint ring appears, press FIRE to place the drones. Leave clearance above and around that point. If no ring appears, improve lighting and scan another area. Requires WebXR, ARCore and Google Play Services for AR.
* **Gyro Solo** works with a camera and optional orientation sensors. Face forward when starting. This fallback tracks rotation only. It does not scan floors.
* Both modes have six waves and bosses at waves three and six. Land 28 hits within 110 seconds. Yellow lights warn of attacks. Use EMP twice per match to delay attacks by four seconds each. Pause stops the solo clock. Exit releases the camera.
* **Drone Range** provides an offline 15-hit, 60-second practice session with no camera. Use the mouse or tap drones directly.
* **Armory** has 23 original procedural approximations with custom game stats. Choose an optic, muzzle and stock, then equip. Hold FIRE for automatic weapons. AIM toggles magnification outside immersive AR. In Room AR use the center sight to maintain the camera projection. Tap reload or press R. Empty magazines reload automatically.

## Player Tag and multiplayer

Player Tag uses local MoveNet MultiPose inference. Aim at a consenting player's torso until the reticle turns green, then tap FIRE. There is a 750 ms scoring cooldown. No cards are needed. The detector estimates body bounds. It can score a poster or teammate and miss players who are partially visible. There is no face recognition, player identification or camera upload.

For a network round select Multiplayer, choose duel, 3- or 4-player free-for-all, or 3v3. Enter the same 4–10 letter/digit code and server host including port on every device. The round starts when full. Players join alternating Blue and Amber in 3v3. Stand in separate rows facing the other team and keep teammates out of view. Tags add to your side's score. First to 15 or highest score after 60 seconds wins. A disconnect ends the match.

### Server and PC build

Use Node.js 22 or 24 in the repo root.

    npm ci
    npm run build
    npm start

For PC testing open http://127.0.0.1:8080/ in Chromium. Run the following in another terminal while the local server runs.

    node duel-test.cjs
    node teams-test.cjs

For the APK, set TLS_CERT and TLS_KEY to the paths of a trusted certificate chain and matching private key outside the repo before npm start. This enables WSS on all interfaces on port 8080. On the phones enter the certificate hostname and port, e.g. game.example.org:8080, without a URL scheme. Use a trusted private network. Scores are rate limited but client-reported. Codes are temporary and do not authenticate users.

For a USB browser test without a certificate, install [Android Platform Tools](https://developer.android.com/tools/releases/platform-tools) and run adb -s SERIAL reverse tcp:8080 tcp:8080 for each authorized device. Open http://127.0.0.1:8080/ in Chrome on each device. This forwarding option applies to the browser, not the APK's HTTPS WebView. Remove the forwarding and disable USB debugging after testing.

## Implementation and validation

Three.js renders game and weapon geometry separately. Room AR uses a WebXR hit test and a local reference space in metres. Where supported, anchors refine placement, light estimates adjust the directional light and CPU depth can hide a drone whose center is behind a surface. This is a coarse occlusion test. It does not reconstruct furniture or guarantee collision avoidance. Tracking can drift. Audio uses licensed downloaded samples decoded through Web Audio. Weapon profiles mix shared samples and do not claim exact recordings for each real model.

The APK was built and signature-checked in Linux. Chromium tests used simulated video and XR poses. Physical device tracking, latency, thermal performance, six-phone play and wireless TLS still require hardware validation.
