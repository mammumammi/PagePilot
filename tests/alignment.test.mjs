import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const source = ['moves.js', 'controls.js'].map(file => readFileSync(new URL('../' + file, import.meta.url), 'utf8')).join('\n');
const hud = (...hudLines) => ({ hudLines: ['ACT I · 6/25', 'ALIGNMENT PROBLEM', ...hudLines] });
const plug = hud('Walk to the yellow plug to grab the', 'cable.');
const relay = n => hud(`Pull the cable to relay ${n}.`);
const cleared = hud('Relays online.', '3 / 3 tests passed');

function controller(read) {
  let clock = 0;
  const edges = [];
  const edgeTimes = [];
  const { routeStoryCable, StoryMoves } = runInNewContext(source + '\n({ routeStoryCable, StoryMoves })', {
    Date: { now: () => clock },
    live() {},
    page: async () => read(clock),
    delay: async ms => { clock += ms; },
    cdpKeyEdge: async (_, key, down) => {
      edges.push([key, down]);
      edgeTimes.push(clock);
    }
  });
  return { routeStoryCable, StoryMoves, edges, edgeTimes, time: () => clock };
}

test('routes relays in sequence and releases keys after the rendered completion cue', async () => {
  const { routeStoryCable, edges } = controller(t =>
    t < 150 ? plug : t < 920 ? relay(1) : t < 2860 ? relay(2) : t < 5990 ? relay(3) : cleared);
  assert.equal(await routeStoryCable({}, plug), 'cleared');
  assert.deepEqual(edges.filter(([, down]) => down).map(([key]) => key), ['W', 'S', 'A', 'S', 'S', 'D', 'W']);
  assert.deepEqual(edges.filter(([, down]) => !down).map(([key]) => key), ['W', 'S', 'A', 'S', 'S', 'D', 'W']);
});

test('stops and releases input when there is no initial cue or the expected relay does not appear', async () => {
  const { routeStoryCable, edges } = controller(() => relay(1));
  assert.equal(await routeStoryCable({}, undefined), 'stuck');
  assert.deepEqual(edges, []);
  assert.equal(await routeStoryCable({}, plug), 'stuck');
  assert.deepEqual(edges, [['W', true], ['W', false]]);
});

test('allows a late relay 3 cue without consuming the full grace period', async () => {
  const { routeStoryCable, edges, edgeTimes } = controller(t =>
    t < 150 ? plug : t < 920 ? relay(1) : t < 3100 ? relay(2) : t < 6210 ? relay(3) : cleared);
  assert.equal(await routeStoryCable({}, plug), 'cleared');
  assert.deepEqual(edges.filter(([, down]) => down).map(([key]) => key), ['W', 'S', 'A', 'S', 'S', 'D', 'W']);
  assert.deepEqual(edges[7], ['S', false]);
  assert.ok(edgeTimes[7] >= 3100 && edgeTimes[7] < 3115);
});

test('releases the S key if the relay 3 cue never appears within the grace period', async () => {
  const { routeStoryCable, edges, time } = controller(t => t < 150 ? plug : t < 920 ? relay(1) : relay(2));
  assert.equal(await routeStoryCable({}, plug), 'stuck');
  assert.ok(time() >= 3205 && time() < 3235);
  assert.deepEqual(edges.slice(-2), [['S', true], ['S', false]]);
  assert.equal(edges.length, 8);
});

test('stops and releases input when the HUD signals a failure', async () => {
  const { routeStoryCable, edges } = controller(t => t < 150 ? plug : { hudLines: ['MISSION FAILED'] });
  assert.equal(await routeStoryCable({}, plug), 'stuck');
  assert.deepEqual(edges, [['W', true], ['W', false]]);
});

test('routes are recognized only with their start cues and clear only on a new objective', () => {
  const { StoryMoves } = controller(() => {});
  const weights = hud('Catch 15T of weights.', '5 / 15T');
  const sneak = hud('Sneak to the photo.');
  for (const [start, end, id] of [[weights, sneak, 'weights'], [sneak, plug, 'stealth'], [plug, cleared, 'cable']]) {
    const move = StoryMoves.match(start, 6);
    assert.equal(move.id, id);
    assert.equal(StoryMoves.passed(move, start), false);
    assert.equal(StoryMoves.passed(move, end), true);
  }
  assert.equal(StoryMoves.match(relay(2), 6), undefined);
});
