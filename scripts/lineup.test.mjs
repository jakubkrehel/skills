import assert from "node:assert/strict";
import test from "node:test";
import { ink, pauseLoop } from "../skills/lineup/sheet.mjs";

function animation(duration, options = {}) {
  const timing = { duration, iterations: Infinity, direction: "normal", delay: 0, ...options };
  return {
    effect: { getTiming: () => timing, getComputedTiming: () => timing },
    playState: "running",
    currentTime: 50,
    pause() { this.playState = "paused"; },
    play() { this.playState = "running"; },
  };
}

function slot(tracks, lineupPeriod) {
  return { getAnimations: () => tracks, dataset: { lineupPeriod } };
}

test("layer order does not change the duration of a complete loop", () => {
  for (const ms of [[500, 1000], [1000, 500]]) {
    const group = pauseLoop(slot(ms.map(n => animation(n))));
    assert.equal(group.period, 1000);
  }
});

test("an alternating track needs both directions and the group keeps its stagger", () => {
  const out = animation(300, { direction: "alternate", delay: 100 });
  const back = animation(600, { delay: -120 });
  const once = animation(200, { iterations: 1 });
  const group = pauseLoop(slot([out, back, once]));
  assert.equal(once.playState, "running");
  assert.equal(group.period, 600);
  group.seek(0);
  assert.ok(Math.abs(out.currentTime - 600) < 1e-6);
  assert.equal(out.currentTime, back.currentTime);
});

test("seeking to a steps() boundary reaches the new frame after conversion to seconds", () => {
  const track = animation(2600);
  const group = pauseLoop(slot([track]));
  for (const phase of [0, 0.874, 0.875, 0.876]) {
    group.seek(phase);
    const seconds = track.currentTime / 1000;
    assert.equal(Math.floor(seconds / 2.6 * 48), Math.floor(phase * 48));
  }
});

test("different layer periods can share an explicit full cycle", () => {
  const tracks = [animation(600), animation(400)];
  assert.equal(pauseLoop(slot(tracks)).period, null);
  assert.equal(pauseLoop(slot(tracks, "1000")).period, null);
  assert.ok(tracks.every(track => track.playState === "running"));
  assert.equal(pauseLoop(slot(tracks, "1200")).period, 1200);
});

test("one-off and disabled animations leave a static row without a playhead", () => {
  assert.equal(pauseLoop(slot([animation(0), animation(200, { iterations: 1 })])), null);
});

test("cleanup restores prior playback without reviving loops canceled by reduced motion", () => {
  const active = animation(600);
  const paused = animation(600);
  const removed = animation(600);
  paused.pause();
  const group = pauseLoop(slot([active, paused, removed]));
  assert.equal(active.playState, "paused");
  group.seek(0.5);
  removed.playState = "idle";
  removed.currentTime = null;
  group.restore();
  assert.deepEqual([active.playState, active.currentTime], ["running", 50]);
  assert.deepEqual([paused.playState, paused.currentTime], ["paused", 50]);
  assert.deepEqual([removed.playState, removed.currentTime], ["idle", null]);
});

test("bounds include the last painted pixel and clear when the next frame is empty", () => {
  const attrs = new Set();
  const values = new Map();
  const box = {
    toggleAttribute(key, on) { on ? attrs.add(key) : attrs.delete(key); },
    style: {
      setProperty(key, value) { values.set(key, value); },
      removeProperty(key) { values.delete(key); },
    },
  };
  const frame = { width: 8, height: 4, data: new Uint8ClampedArray(128) };
  frame.data[0] = 255; // Invisible RGB at the top left.
  frame.data[(8 + 2) * 4 + 3] = 1;
  frame.data[127] = 255;
  assert.deepEqual(ink(box, frame), { x: 2, y: 1, width: 6, height: 3 });
  assert.equal(values.get("--lineup-ink"), "25% 0% 0% 25%");
  assert.ok(attrs.has("data-lineup-ink"));

  frame.data.fill(0);
  assert.equal(ink(box, frame), null);
  assert.equal(values.size, 0);
  assert.equal(attrs.size, 0);
});
