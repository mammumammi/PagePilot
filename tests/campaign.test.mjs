import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
const read = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const { Campaign, cashOffer } = vm.runInNewContext(['moves.js', 'controls.js', 'timed.js', 'jobs.js', 'release.js', 'sprint.js', 'campaign.js'].map(read).join('\n') +
  ';({ Campaign, cashOffer })', { chrome: {}, Date });
const step = (n, lines, m = {}, now = 1000, markers = []) => JSON.parse(JSON.stringify(Campaign.step(n, { hudLines: lines, markers }, m, now)));
test('offers without cash are worth nothing', () => {
  assert.deepEqual(['$5M of vibes', '$2M GPU credits', '$3M in exposure', '$500k cash'].map(cashOffer), [0, 0, 0, 500000]);
});
test('mission 15 steps right of the barista, then runs the route', () => {
  const m = {}, lines = ['ACT III · 15/25', 'PAID PILOT', 'Sprint to Carmen before #204 ships twice.'];
  const at = (along, across) => ({ x: 4937.875 + (along + across) * Math.SQRT1_2, z: -2396.375 + (across - along) * Math.SQRT1_2, yaw: Math.PI / 4 });
  const keys = (radar, now) => JSON.parse(JSON.stringify(Campaign.step(15, { hudLines: lines, markers: [], radar }, m, now))).keys;
  assert.deepEqual(keys(at(13.5, 1.1), 1000), ['Shift', 'W', 'D']);
  assert.deepEqual(keys(at(18, 3.4), 1400), ['Shift', 'W']);
});
test('prompts are tapped once', () => {
  const t = {}, mic = ['ACT I · 8/25', 'E', 'Sit down and record'];
  assert.deepEqual(step(8, mic, t, 1000), { tap: 'E' });
  assert.deepEqual(step(8, mic, t, 1100), { keys: [] });
});
