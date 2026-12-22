# RealWars • Signal Yard

Original browser game for mobile and desktop. [Reference research in Hindi](RESEARCH.md). For adults in a clear private room. Agree on stationary positions, stay aware of surroundings and stop if uncomfortable. Includes flashing effects. Never play near traffic or stairs.

## Run from a PC without Android Studio

Install Node.js 22 or 24. In the extracted folder run

    npm ci
    npm run build
    npm start

Open http://127.0.0.1:8080/ in Chrome or Edge. Leave the server running. The prebuilt index.html and bundle.js also work together for offline practice in browsers allowing local scripts. Use localhost or trusted HTTPS for camera modes.

### Android via USB

Install Google's [standalone SDK Platform Tools](https://developer.android.com/tools/releases/platform-tools). Enable USB debugging on a personal phone, connect it to your trusted PC, unlock and authorize the PC. Run these commands from the platform-tools folder (PowerShell may require .\\adb.exe in place of adb).

    adb devices
    adb reverse tcp:8080 tcp:8080

Open http://127.0.0.1:8080/ on the phone in Chrome. Allow camera and motion. For two phones run adb -s SERIAL reverse tcp:8080 tcp:8080 for each serial printed by adb devices. Keep cables safely out of the way. When done use adb reverse --remove tcp:8080 on each device and disable debugging.

### Wireless / iOS

Set TLS_CERT and TLS_KEY to paths outside the game directory for a certificate trusted by both phones and its private key before npm start. This enables HTTPS on all interfaces. On a trusted private network use https://YOUR-CERTIFICATE-HOSTNAME:8080/ on both devices. Plain HTTP on a LAN IP normally cannot access cameras. Do not expose this prototype publicly.

## Play

* Solo AR overlays two waves on the rear camera. Hold the phone steadily facing forward when starting. Turn gently to aim, toggle AIM for magnification, press FIRE, or tap drones directly. Motion is optional. After five hits the wave expands, after ten a five-hit boss appears. Finish within 60 seconds before armor runs out.
* Drone Range works without a camera. Shoot drones before yellow warning lights turn into damage. Mouse click or touch to shoot. R reloads, Esc exits. Automatic reload after 12 shots.
* Camera Tag uses a bright magenta card. Center it until the ring turns green, fire, then move off the color to rearm.
* Two-player Duel uses the same card rule. Both players enter the same private 4–10 character alphanumeric code. Second join starts the round. First to 15 or higher score after 60 seconds wins. With the server running, node duel-test.cjs checks pairing, score replication and disconnects.

## Architecture and limitations

Three.js renders the hangar or a transparent drone scene and a separate first-person tagger with moving power cell, recoil and muzzle light. A relative device-orientation quaternion drives the Solo camera. There is no depth map, surface tracking or room occlusion. Raycasting scores virtual hits. A local 24 by 24 pixel color sample detects cards and can mistake similar colors for them. No face recognition. Camera frames stay local. Web Audio synthesizes layered effects, without recorded weapon samples.

Node and ws handle in-memory rooms, timing and scores. The server trusts client-reported tags with a rate limit. Room codes are for casual private games. No accounts, automatic nearby discovery, 3v3, equipment progression or native APK. Physical phone camera, sensor calibration and wireless TLS need device testing.
