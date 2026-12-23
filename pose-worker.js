import * as tf from "@tensorflow/tfjs";
import { setWasmPaths } from "@tensorflow/tfjs-backend-wasm";
import { classifyShirt } from "./players.js";
let net;
onmessage = async ({ data }) => {
  const { image = data, teams = false } = data;
  try {
    if (!net) {
      setWasmPaths(new URL("./", location.href).href);
      await tf.setBackend("wasm");
      await tf.ready();
      net = await tf.loadGraphModel(
        new URL("movenet-multipose.json", location.href).href,
      );
    }
    const input = tf.tidy(() => tf.browser.fromPixels(image).expandDims());
    const result = await net.executeAsync(input);
    input.dispose();
    const poses = await result.array();
    result.dispose();
    const players = poses[0].filter((row) => row[55] > 0.21);
    postMessage({
      poses: players,
      shirts: teams ? players.map((p) => classifyShirt(p, image)) : undefined,
    });
  } catch (e) {
    postMessage({ error: e.message });
  }
};
