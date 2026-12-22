# RealWars • Signal Yard

Original single-player PC prototype. Unzip everything together. Open index.html in Chrome or Edge with hardware acceleration enabled. If local files or camera permissions are restricted, run this in the extracted directory with Python 3 installed (Windows can use py instead of python).

    python -m http.server 8080 --bind 127.0.0.1

Open http://127.0.0.1:8080/ and leave the terminal running. Ctrl+C stops the server.

## Play
Move the mouse, click to shoot, R to reload, Esc to exit. Score 15 hits in 60 seconds. Reload takes 1.2 seconds and starts automatically on empty.

* Range — any visible drone part counts. Yellow cores warn of incoming damage. Each attack costs 10 armor. Shoot the threatening drone to interrupt it.
* Webcam — allow video access. Hold a bright magenta card in good light or ask a friend to move it. Fill the ring until it turns green. After each hit move off the color to rearm. Avoid other purple or pink objects. This is a color test, so similar colors can score. No person recognition, depth tracking, or multiplayer.

## Rebuild
Install Node.js 22 or 24 and run in this directory.

    npm ci
    npm run build

Refresh the browser. The prebuilt bundle includes Three.js. No Android SDK, API keys, cloud backend or runtime downloads required.

## Architecture and reference
The requested reference https://lightwarsar.com/ returned HTTP 403 at the network proxy. Its game features, engine, networking and tracking algorithms remain unverified. This design describes RealWars only.

index.html hosts the HUD and local video. game.js owns the round, input, rendering and synthesized Web Audio effects. esbuild bundles it into bundle.js. Each animation frame updates flight paths, warning timers and particles. Three.js projects a mouse ray into the perspective scene and tests visible drone meshes. The browser renders directional shadows, fog and animated rotors.

Webcam mode uses getUserMedia video only. A canvas maps the aim point through the video crop, samples a 24 by 24 patch and counts pixels with red and blue dominant over green. More than 180 matches locks the reticle. A latch prevents repeat scoring until the color leaves the aim point. Frames stay in memory locally and the camera track stops on round exit. This is a screen-space overlay, without world anchors or ARKit/ARCore.
