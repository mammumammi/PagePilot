import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
test('a bumped car backs away, then carries on along the course', () => {
  let now = 1000;
  const box = { Date: { now: () => now }, Math, StoryMoves: {} };
  vm.createContext(box);
  vm.runInContext(fs.readFileSync(new URL('../timed.js', import.meta.url), 'utf8') + ';globalThis.T=TimedRuns', box);
  const steer = box.T.steering('ferry');
  const here = { x: 5172, z: -3646.5, yaw: -.735, speed: 1 };
  steer(here);
  now += 1600;
  assert.equal(steer(here)[0], 'S');
  now += 400;
  assert.equal(steer(here)[0], 'S');
  now += 600;
  assert.ok(steer(here).includes('W'));
});
