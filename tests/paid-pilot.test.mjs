import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const source = ['moves.js', 'controls.js'].map(file => readFileSync(new URL('../' + file, import.meta.url), 'utf8')).join('\n');
const hud = (...lines) => ({ hudLines: ['ACT III · 15/25', 'PAID PILOT', ...lines], markers: [{ dist: 21 }] });
const signed = hud('Beat the second dispatch to', 'Carmen.', 'SIGNED / #204');
const sprint = hud('Sprint to Carmen before #204 ships', 'twice.', 'COFFEE GAP OPEN');
const clear = hud('Sprint to Carmen before #204 ships', 'twice.', 'CLEAR / CATCH CARMEN');
const paid = { hudLines: ['INVOICE #204', '$500', 'PAID'] };

function controller(read) {
  let clock = 0;
  const actions = [];
  const context = {
    Date: { now: () => clock }, live() {},
    page: async () => read(clock),
    delay: async ms => { clock += ms; },
    cdpHoldKeys: async (_, keys, ms) => { actions.push(keys); clock += ms; },
    cdpKeyEdge: async (_, key, down) => actions.push(key + (down ? '+' : '-')),
    cdpApproachMarker: async (_, action) => { actions.push(action.interact_key); clock += 300; }
  };
  const api = runInNewContext(source + '\n({ routePaidPilot, StoryMoves })', context);
  return { ...api, actions };
}

test('waits for the timed leg, detours, then uses the clear Carmen marker', async () => {
  const { routePaidPilot, actions } = controller(t => t < 100 ? signed : t < 3700 ? sprint : t < 4000 ? clear : paid);
  assert.equal(await routePaidPilot({}, signed), 'cleared');
  assert.deepEqual(actions, ['D,Shift', 'Shift+', 'W+', 'W-', 'Shift-', 'E']);
});

test('does not drive without a timed HUD and stops approaching on failure or a missing marker', async () => {
  for (const [read, start, expected] of [
    [() => signed, signed, []],
    [() => ({ ...sprint, markers: [] }), signed, []],
    [() => ({ hudLines: ['MISSION FAILED', 'Retry return leg'] }), sprint, ['D,Shift']],
    [() => sprint, sprint, ['D,Shift', 'Shift+', 'W+', 'W-', 'Shift-']]
  ]) {
    const { routePaidPilot, actions } = controller(read);
    assert.equal(await routePaidPilot({}, start), 'stuck');
    assert.deepEqual(actions, expected);
  }
});

test('verifies the dispatch only with the paid invoice or a matching clean completion', () => {
  const { StoryMoves } = controller(() => {});
  const move = StoryMoves.match(signed, 15);
  assert.equal(move.id, 'pilot-dispatch');
  assert.equal(StoryMoves.match(sprint, 15).id, move.id);
  assert.equal(StoryMoves.passed(move, clear), false);
  assert.equal(StoryMoves.passed(move, { hudLines: ['INVOICE #204', '$500'] }), false);
  assert.equal(StoryMoves.passed(move, { hudLines: ['INVOICE #205', 'PAID'] }), false);
  assert.equal(StoryMoves.passed(move, paid), true);
  assert.equal(StoryMoves.state(paid).complete, true);
});
