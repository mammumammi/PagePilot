import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const source = ['moves.js', 'controls.js', 'timed.js'].map(file => readFileSync(new URL('../' + file, import.meta.url), 'utf8')).join('\n');
const hud = (...hudLines) => ({ hudLines, markers: [] });
const title = 'STEALTH DECK DROP';
const start = hud(title, 'E', 'Start');
const active = hud(title, 'Drive the deck to the bottom of the hill.');
function simulate(...frames) {
  let now = 0;
  const events = [];
  const result = runInNewContext(source + '\n({ playTimedRun, TimedRuns })', {
    live() {},
    Date: { now: () => now },
    setTimeout: () => 0, clearTimeout() {},
    delay: async ms => { now += ms; },
    page: async () => frames.shift(),
    log: (_, message, kind) => { if (kind === 'answer') events.push('success'); },
    cdpHoldKeys: async (_, key) => events.push(key),
    cdpKeyEdge: async (_, key, down) => events.push(key + (down ? '+' : '-'))
  });
  return { ...result, events };
}
test('only starts a recognized course at its own prompt', async () => {
  const { TimedRuns, playTimedRun, events } = simulate();
  for (const h of [hud(title), hud('OTHER', 'E', 'Start'), hud(title, 'Start'), hud(title, 'E', 'Retry'),
    { ...start, menuOpen: true }, hud('ACT I · 1/25', ...start.hudLines)]) assert.equal(TimedRuns.course(h), undefined);
  await assert.rejects(playTimedRun({}), /Fast travel/);
  assert.deepEqual(events, []);
});
test('releases controls on mission change, menu, failure, missing HUD or another course result', async () => {
  for (const end of [hud('OTHER'), hud('ACT II · 10/25', title), { ...active, menuOpen: true },
    hud('MISSION FAILED', 'Retry'), null, hud('MISSION COMPLETE', 'Descent cleared')]) {
    const { playTimedRun, events } = simulate(start, active, end);
    await assert.rejects(playTimedRun({}), /No automatic retry/);
    assert.deepEqual(events, ['W+', 'W-']);
  }
});
test('requires the start, gameplay and matching result before reporting success', async () => {
  const end = hud('MISSION COMPLETE', 'Deck dropped');
  const { playTimedRun, events } = simulate(start, active, active, end);
  await playTimedRun({});
  assert.deepEqual(events, ['W+', 'success', 'W-']);
  await assert.rejects(simulate(start, end).playTimedRun({}), /No automatic retry/);
});
test('steering stops if the minimap disappears or position is far off track', () => {
  const steer = simulate().TimedRuns.steering('lombard');
  assert.ok(steer({x:2734, z:-4675.5, yaw:2.31, speed:0}).includes('W'));
  assert.deepEqual([...steer()], []);
  for (let i = 0; i < 47; i++) steer();
  assert.throws(() => steer(), /Minimap/);
  assert.ok(steer({x:2734, z:-4675.5, yaw:2.31, speed:0}).includes('W'));
  assert.throws(() => steer({x:0, z:0, yaw:0, speed:0}), /Off course/);
});
test('Lombard turns into the last hairpin before reaching the outside edge', () => {
  const steer = simulate().TimedRuns.steering('lombard');
  for (const [x, z] of [[2734,-4675.5],[2741,-4666.5],[2746,-4668],[2754,-4681],
    [2758,-4683],[2769.5,-4671],[2775,-4671.5],[2784,-4687],[2789,-4687]]) {
    steer({x, z, yaw:0, speed:0});
  }
  assert.deepEqual([...steer({x:2794.2, z:-4682.5, yaw:2.82, speed:7.5})], ['A']);
});
test('sprinting follows one marker only', () => {
  const { sprint } = simulate().TimedRuns;
  const marker = {offsetX:-60};
  assert.deepEqual([...sprint({markers:[marker]})], ['Shift', 'W', 'I']);
  assert.deepEqual([...sprint({markers:[marker, marker]})], []);
});
