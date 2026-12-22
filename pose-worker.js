import * as tf from "@tensorflow/tfjs";
import { setWasmPaths } from "@tensorflow/tfjs-backend-wasm";
let net;
onmessage = async ({ data }) => {
  try {
    if (!net) {
      setWasmPaths(new URL("./", location.href).href);
      await tf.setBackend("wasm");
      await tf.ready();
      net = await tf.loadGraphModel(
        new URL("movenet-multipose.json", location.href).href,
      );
    }
    const input = tf.tidy(() => tf.browser.fromPixels(data).expandDims());
    const result = await net.executeAsync(input);
    input.dispose();
    const poses = await result.array();
    result.dispose();
    postMessage({ poses: poses[0].filter((row) => row[55] > 0.21) });
  } catch (e) {
    postMessage({ error: e.message });
  }
};
