import * as T from "three";
import assert from "node:assert/strict";
import { flight, direction } from "../flight.js";
const view = new T.PerspectiveCamera(65, 1.8, 0.05, 80);
const placement = {
  position: new T.Vector3(0, -1.5, -4),
  rotation: new T.Quaternion(),
  distance: 4,
};
for (let i = 0; i < 5; i++) {
  const at = () => flight(new T.Vector3(), placement, i, 2);
  view.position.set(0, 0, 0);
  view.rotation.y = 0;
  view.updateMatrixWorld();
  const original = at(),
    initial = original.clone().project(view);
  assert.equal(direction(view, original), "");
  view.rotation.y = -Math.PI / 2;
  view.updateMatrixWorld();
  assert.equal(direction(view, at()), "TURN LEFT");
  assert.deepEqual(original, at());
  view.rotation.y = 0;
  view.position.x = 0.6;
  view.updateMatrixWorld();
  assert(at().project(view).x < initial.x);
  assert.deepEqual(original, at());
}
console.log("Fixed world paths, turn-away and positional parallax passed");
placement.eye = new T.Vector3();
const scout = flight(new T.Vector3(), placement, 1, 13);
assert(scout.z > 1, "Scout should be behind original viewpoint");
view.rotation.y = Math.PI;
view.updateMatrixWorld();
assert.deepEqual(scout, flight(new T.Vector3(), placement, 1, 13));
console.log("Rear flyby independent of phone rotation passed");
