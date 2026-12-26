import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const source = readFileSync(new URL('../moves.js', import.meta.url), 'utf8');
const storage = {};
const chrome = { storage: { local: {
  get: async () => structuredClone(storage),
  set: async data => Object.assign(storage, structuredClone(data))
} } };
const moves = runInNewContext(source + '\nStoryMoves', { chrome });
const run = { origin: moves.origin, allowActions: true, storyMoves: true, storyMission: 5, settings: { trustedInput: true } };
const hud = (...hudLines) => ({ hudLines, markers: [{ dist: 115 }] });
const driving = (...lines) => hud('ACT I · 5/25', 'HUMAN IN THE LOOP', ...lines);
const drive = driving('W to drive. Stop in the green box.');
test.beforeEach(() => {
  for (const key of Object.keys(storage)) delete storage[key];
  delete run.disabledMoves;
});

test('does not replay outside the approved game, mission, or trusted-input mode', async () => {
  for (const change of [{ origin: 'https://example.com' }, { storyMoves: false }, { allowActions: false },
    { storyMission: 4 }, { settings: { trustedInput: false } }, { replayWorkflow: true }, { devinInfo: {} }, { kahootInfo: {} }]) {
    assert.equal(await moves.select({ ...run, ...change }, drive), undefined);
  }
  for (const change of [{ menuOpen: true }, { markers: [] }, { markers: [{dist: 3}, {dist: 5}] }, { hudLines: [...drive.hudLines, 'MISSION FAILED'] }]) {
    assert.equal(await moves.select(run, { ...drive, ...change }), undefined);
  }
});

test('saves only verified outcomes, reuses across runs, pauses after a miss', async () => {
  const move = await moves.select(run, drive);
  assert.equal(move.replay, false);
  assert.equal(moves.passed(move, hud('0:30.5', '35 m')), false);
  assert.equal(moves.passed(move, hud('MISSION FAILED')), false);
  const after = driving('Yield to the other autonomous', 'vehicle.');
  assert.equal(moves.passed(move, after), true);
  assert.equal(moves.passed(move, driving('Wait for the investor’s verdict.')), true);
  await moves.record(run, move, true, drive, after);
  const replay = await moves.select({ ...run }, drive);
  assert.equal(replay.replay, true);
  assert.equal(moves.passed(replay, after), true);
  const wrong = driving('Wait for the investor’s verdict.');
  assert.equal(moves.passed(replay, wrong), false);
  await moves.record(run, replay, true, drive, wrong);
  assert.equal(await moves.select({ ...run, disabledMoves: undefined }, drive), undefined);
  assert.equal(storage.returnOfferRoutesV2[5][0].paused, true);
  assert.equal(storage.returnOfferRoutesV2[5][0].wins, 1);
});

test('recognizes a cue only with its required interaction', () => {
  const flip = hud('ACT I · 2/25', 'INTERVIEW', 'Flip when the pointer hits green.', 'Invert tree');
  assert.equal(moves.match(flip, 2), undefined);
  flip.hudLines.push('E');
  const move = moves.match(flip, 2);
  assert.equal(move.action.key, 'E');
  assert.equal(moves.passed(move, hud('Missed. Try again')), false);
  assert.equal(moves.passed(move, hud('ACT I · 2/25', 'INTERVIEW', 'Optimizing time complexity…')), true);
});

test('approaches each Cold Start rack before holding its breaker', () => {
  for (const i of [0, 1, 2]) {
    const cue = ['ACT I · 3/25', 'COLD START', `Cool the GPU racks · ${i} / 3`];
    const move = moves.match(hud(...cue, '25 m'), 3);
    const breaker = hud(...cue, 'E', 'Hold to throw breaker');
    assert.equal(move.action.name, 'approach_marker');
    assert.equal(moves.match(breaker, 3).action.name, 'follow_story_hud');
    assert.equal(moves.passed(move, breaker), true);
    assert.equal(moves.match({ ...hud(...cue), markers: [] }, 3), undefined);
  }
});

test('failure, distance and timers do not count as an act or completion', () => {
  assert.equal(moves.state(hud('MISSION FAILED', '0:12.2', '3 / 25')).number, 0);
  assert.equal(moves.state(hud('MISSION FAILED')).complete, false);
  assert.equal(moves.state(hud('ACT IV · 21/25')).number, 21);
  assert.equal(moves.state(hud('MISSION COMPLETE')).complete, true);
  assert.equal(moves.state(hud('25/25 · CAMPAIGN COMPLETE')).complete, true);
});

test('only observed successes become steps, not dialogue, timers, failure or missing evidence', async () => {
  const start = driving('Start the driverless demo.', 'E', 'Get behind the wheel');
  const rule = moves.match(start, 5);
  await moves.record(run, rule, true);
  assert.equal(storage.returnOfferMovesV2?.demo, undefined);
  for (const after of [start, driving('Start the driverless demo.', 'N', 'PRIYA', 'W to drive'),
    hud('ACT I · 5/25', 'PRIYA', 'W to drive'), driving('W to drive', 'MISSION FAILED'),
    hud('ACT II · 6/25', 'OTHER', 'W to drive'), { ...drive, menuOpen: true }]) {
    assert.equal(moves.passed(rule, after), false);
    await moves.learn(run, start, rule.action, after);
  }
  await moves.learn(run, start, { ...rule.action, key: 'F' }, drive);
  assert.equal(storage.returnOfferRoutesV2, undefined);
  await moves.learn(run, start, rule.action, drive);
  assert.equal(storage.returnOfferRoutesV2[5].length, 1);
  assert.equal(storage.returnOfferRoutesV2[5][0].expected, moves.cue(drive));
});

test('replays matching objectives at new distances, rejects changed inputs and pauses on lost HUD', async () => {
  const session = { ...run, storyMission: 1 };
  const before = hud('Enable sound', 'ACT I · 1/25', 'LOCALHOST', 'Catch the robotaxi.', '12 m');
  const after = { hudLines: ['Mute', 'ACT I · 1/25', 'LOCALHOST', 'Pass the human verification.', 'E', 'Dance to prove you’re human'] };
  const move = await moves.select(session, before);
  await moves.record(session, move, true, before, after);
  const route = storage.returnOfferRoutesV2[1];
  const changed = { ...before, markers: [{dist: 22}] };
  route[0].input.interact_key = 'F';
  assert.equal(await moves.select(session, changed), undefined);
  route[0].input.interact_key = 'E';
  const replay = await moves.select(session, changed);
  assert.equal(replay.replay, true);
  await moves.record(session, replay, false, changed, undefined);
  assert.equal(storage.returnOfferRoutesV2[1][0].paused, true);
  assert.equal(storage.returnOfferRoutesV2[1][0].wins, 1);
});

test('an error prompt blocks both the initial input and confirmation', async () => {
  const move = moves.match(drive, 5);
  for (const issue of ['Too late', 'Collision! Rebooting', 'Jammed!', 'Incorrect', 'Retry', 'Wrong answer', '+1 ERROR / SLOWED']) {
    assert.equal(await moves.select(run, { ...drive, hudLines: [...drive.hudLines, issue] }), undefined);
    assert.equal(moves.passed(move, driving('Wait for the investor’s verdict.', issue)), false);
    assert.equal(moves.state(hud('MISSION COMPLETE', issue)).complete, false);
  }
});

test('a speaker quoting the expected cue is not a new objective', () => {
  const move = moves.match(drive, 5);
  assert.equal(moves.passed(move, hud('ACT I · 5/25', 'BLAKE', 'Wait for the investor’s verdict.')), false);
  assert.equal(moves.passed(move, driving('BLAKE', 'Wait for the investor’s verdict.')), false);
});

test('a completion with errors does not teach the last move', () => {
  const before = hud('ACT III · 13/25', 'EVERYTHING IS FINE', 'Stop the feed first', '0:25');
  const move = moves.match(before, 13);
  assert.equal(moves.passed(move, hud('MISSION COMPLETE', '15.7s active · 2 errors')), false);
  assert.equal(moves.passed(move, hud('MISSION COMPLETE', '15.7s active · 0 errors')), true);
});

test('uses the new bell controller instead of the paused legacy bell move', async () => {
  const session = { ...run, storyMission: 25 };
  const before = hud('ACT V · 25/25', 'RETURN OFFER', 'Meet Asha at the bell.');
  const after = { ...hud('25/25 · CAMPAIGN COMPLETE', 'Errors', '6',
    'Replay finished. Your campaign score is unchanged.', 'Free roam'), menuOpen: true };
  storage.returnOfferMovesV2 = { bell: { paused: true, misses: 1 } };
  storage.returnOfferRoutesV2 = { 25: [{
    target: moves.cue(before), input: { name: 'approach_marker', interact_key: 'E' },
    expected: 'CAMPAIGN COMPLETE', paused: true
  }] };
  const move = await moves.select(session, before);
  assert.equal(move.id, 'bell-ring');
  assert.equal(move.action.name, 'follow_story_hud');
  assert.equal(moves.passed(move, after), true);
  assert.equal(moves.state(after).complete, true);
  assert.equal(moves.passed(move, hud('MISSION COMPLETE', 'Unrelated result')), false);
  await moves.record(session, move, true, before, after);
  assert.equal((await moves.select(session, before)).replay, true);
});

test('Chrome storage may reorder an action’s fields without changing its meaning', async () => {
  const move = await moves.select(run, drive);
  const after = driving('Yield to the other autonomous vehicle.');
  await moves.record(run, move, true, drive, after);
  const step = storage.returnOfferRoutesV2[5][0];
  step.input = Object.fromEntries(Object.entries(step.input).reverse());
  await moves.record(run, await moves.select(run, drive), true, drive, after);
  assert.equal(storage.returnOfferRoutesV2[5][0].wins, 2);
  assert.equal((await moves.select(run, drive)).replay, true);
});

test('each packaged step matches a local rule and confirms the expected objective', async () => {
  const pack = JSON.parse(readFileSync(new URL('../starter-routes.json', import.meta.url)));
  storage.returnOfferRoutesV2 = pack;
  function fixture(cue) {
    const [act, n, title, goal, detail] = cue.split(' · ');
    const hudLines = [`${act} · ${n}`, title, goal];
    if (detail?.startsWith('E: ')) hudLines.push('E', detail.slice(3));
    const markers = /Waypoint|Stop at/.test(detail) ? [{ dist: Number(detail.match(/\d+/)?.[0] || 38) }] : [];
    return { hudLines, markers };
  }
  for (const [mission, route] of Object.entries(pack)) {
    for (const step of route) {
      assert.ok(step.wins > 0 && !step.paused);
      const before = fixture(step.target);
      assert.equal(moves.match(before, +mission)?.id, step.rule);
      const selected = await moves.select({ ...run, storyMission: +mission }, before);
      assert.equal(selected?.replay, true);
      assert.equal(moves.passed(selected, fixture(step.expected)), true);
    }
  }
});
