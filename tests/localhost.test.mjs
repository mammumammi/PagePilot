import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const source = ['moves.js', 'controls.js'].map(file => readFileSync(new URL('../' + file, import.meta.url), 'utf8')).join('\n');
const hud = (...lines) => ({ hudLines: ['ACT I · 1/25', 'LOCALHOST', ...lines], markers: [] });
const pickup = hud('Recover the demo laptop.', 'E', 'Take laptop');
const deliver = hud('Bring the laptop to Priya.', 'E', 'Deliver laptop');
const done = hud('Find out if you got the job.');
const returning = (dist, offsetX, ...lines) => ({
  ...hud('Bring the laptop to Priya.', ...lines), markers: [{ dist, offsetX }]
});

function controller(frames = [], storage = {}) {
  let clock = 0;
  const actions = [];
  const api = runInNewContext(source + '\n({ StoryMoves, localhostReturnKeys, routeLocalhost })', {
    Date: { now: () => clock },
    live() {},
    delay: async ms => { clock += ms; },
    page: async () => frames.shift(),
    cdpHoldKeys: async (_, key) => { actions.push(key); },
    cdpKeyEdge: async (_, key, down) => { actions.push(key + (down ? '+' : '-')); },
    chrome: { storage: { local: { get: async key => ({ [key]: storage[key] }), set: async data => Object.assign(storage, data) } } }
  });
  return { ...api, actions };
}

test('dodges a red right lane immediately after pickup and keeps clear before delivery', async () => {
  const { routeLocalhost, actions } = controller([pickup, returning(219, 150, 'RED LANE / GO RIGHT'),
    returning(219, 150, 'CLEAR OF THE CART'), deliver, done]);
  assert.equal(await routeLocalhost({}, pickup), undefined);
  assert.deepEqual(actions, ['E', 'Shift+', 'D+', 'D-', 'Shift-', 'E']);
});

test('dodges left cues without a marker and sidesteps before retrying a blocked approach', () => {
  const { localhostReturnKeys: keys } = controller();
  const memory = {};
  assert.equal(keys(hud('PASS BEHIND THE CART / GO LEFT'), memory, 0).join(' '), 'Shift A');
  assert.equal(keys(returning(52, 0), memory, 360).join(' '), 'Shift W');
  assert.equal(keys(returning(52, 0), memory, 1860).join(' '), 'Shift D');
  assert.equal(keys(returning(53, 0), memory, 2710).join(' '), 'Shift W');
  assert.equal(keys(returning(47, -170), memory, 4410).join(' '), 'I');
  const right = hud('RED LANE / GO RIGHT');
  assert.equal(keys(right, memory, 4500).join(' '), 'Shift D');
  assert.equal(keys(right, memory, 4750).join(' '), 'Shift D');
  assert.equal(keys(right, memory, 4900).join(' '), 'Shift D W');
  assert.equal(keys(returning(150, -100), memory, 5300).join(' '), 'Shift W');
});

test('releases the keys on a penalty and does not act on missing HUD', async () => {
  const { routeLocalhost, actions } = controller([hud('Bring the laptop to Priya.', '+1 ERROR / SLOWED')]);
  assert.equal(await routeLocalhost({}, undefined), 'stuck');
  assert.equal(await routeLocalhost({}, returning(160, 0)), 'stuck');
  assert.deepEqual(actions, ['Shift+', 'W+', 'W-', 'Shift-']);
});

test('takes the sidewalk on departure unless the HUD directs a dodge', () => {
  const { localhostReturnKeys: keys } = controller();
  const memory = { leavingPickup: true };
  assert.equal(keys(returning(221, 90), memory, 100).join(' '), 'Shift A');
  assert.equal(keys(returning(219, 110), memory, 800).join(' '), 'Shift W');
  assert.equal(keys(returning(216, 110, 'RED LANE / GO RIGHT'), memory, 850).join(' '), 'Shift D');
  assert.equal(memory.leavingPickup, false);
});

test('replaces a saved pickup-only route after verified delivery', async () => {
  const storage = { returnOfferRoutesV2: { 1: [] } };
  const { StoryMoves } = controller([], storage);
  const run = { origin: StoryMoves.origin, storyMission: 1, storyMoves: true, allowActions: true, settings: { trustedInput: true } };
  const saved = { target: StoryMoves.cue(pickup), input: { name: 'press_key', key: 'E' }, expected: 'return', paused: true };
  storage.returnOfferRoutesV2[1].push(saved);
  const move = await StoryMoves.select(run, pickup);
  assert.equal(move.action.name, 'follow_story_hud');
  assert.equal(StoryMoves.passed(move, returning(220, 0)), false);
  assert.equal(StoryMoves.passed(move, done), true);
  await StoryMoves.record(run, move, true, pickup, done);
  assert.equal(saved.input.name, 'follow_story_hud');
  assert.equal(saved.paused, false);
  assert.equal((await StoryMoves.select(run, pickup)).replay, true);
});
