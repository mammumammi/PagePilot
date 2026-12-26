import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const source = ['moves.js', 'controls.js'].map(file => readFileSync(new URL('../' + file, import.meta.url), 'utf8')).join('\n');
const act = 'ACT V · 22/25';
const intro = { hudLines: [act, 'KIM', 'Catch us before those shuttles leave.', 'E', 'Skip intro'] };
const target = (status, marks, ...cues) => ({
  hudLines: [act, 'ACQUI-HIRE RUMOR', 'Run to whoever leaves next', status, ...cues],
  markers: marks.map(offsetX => ({ offsetX, dist: 24 }))
});
const dev = target('0 / 3 safe   ·   Dev leaves next', [0]);
const kim = target('1 / 3 safe   ·   Kim leaves next', [-40], 'TURN RIGHT TO KIM: HOLD O OR DRAG MOUSE');
const toni = target('2 / 3 safe   ·   Toni leaves next', [], 'TURN LEFT TO TONI: HOLD I OR DRAG MOUSE');

function controller(read) {
  let clock = 0;
  const actions = [];
  const api = runInNewContext(source + '\n({ StoryMoves, followStoryHud, shuttleKeys })', {
    Date: { now: () => clock }, live() {},
    delay: async ms => { clock += ms; },
    page: async () => read(clock),
    cdpHoldKeys: async (_, keys) => { actions.push(keys); },
    cdpKeyEdge: async (_, key, down) => { actions.push(key + (down ? '+' : '-')); }
  });
  return { ...api, actions, route: gameHud => api.followStoryHud({ storyMission: 22 }, { gameHud }) };
}

test('skips Kim’s visible intro and verifies the start of the chase', async () => {
  const { StoryMoves, route, actions } = controller(() => dev);
  const move = StoryMoves.match(intro, 22);
  assert.equal(move.id, 'shuttle-intro');
  assert.equal(StoryMoves.passed(move, dev), true);
  assert.equal(await route(intro), undefined);
  assert.deepEqual(actions, ['E']);
});

test('uses the next departure cue over marker alignment and releases keys after rescue', async () => {
  const { route, actions, StoryMoves } = controller(t => t < 70 ? dev : t < 140 ? kim : t < 210 ? toni
    : t < 280 ? { hudLines: [act] } : { hudLines: [act, 'KIM', 'We’re all staying.'] });
  assert.equal(await route(dev), undefined);
  assert.deepEqual(actions, ['Shift+', 'W+', 'W-', 'Shift-', 'O+', 'O-', 'I+', 'I-']);
  assert.equal(StoryMoves.passed(StoryMoves.match(dev, 22), { hudLines: ['MISSION COMPLETE', 'Core team retained'] }), true);
});

test('does not sprint on missing, ambiguous, or contradictory waypoints and stops on failure', async () => {
  const { route, actions, shuttleKeys } = controller(() => ({ hudLines: ['MISSION FAILED'] }));
  assert.equal(await route(undefined), 'stuck');
  assert.deepEqual(actions, []);
  for (const sample of [
    target('0 / 3 safe · Dev leaves next', []),
    target('0 / 3 safe · Dev leaves next', [-20, 20]),
    target('0 / 3 safe · Dev leaves next', [0], 'TURN RIGHT TO KIM: HOLD O OR DRAG MOUSE')
  ]) assert.deepEqual([...shuttleKeys(sample)], []);
  assert.equal(await route(dev), 'stuck');
  assert.deepEqual(actions, ['Shift+', 'W+', 'W-', 'Shift-']);
});
