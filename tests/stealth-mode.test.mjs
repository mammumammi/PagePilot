import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const source = ['moves.js', 'controls.js'].map(file => readFileSync(new URL('../' + file, import.meta.url), 'utf8')).join('\n');
const hud = (...lines) => ({ hudLines: ['ACT I · 7/25', 'STEALTH MODE', ...lines] });
const start = hud('Get the agent to Priya’s standup.', 'E', 'Start field test');
const drive = distance => hud('WASD or arrows to drive. Dodge', 'scooters.', distance + ' m');
const call = hud('Respond before Priya hangs up.', '0:07.0', 'E', 'Unmute agent');
const cleared = hud('OOO Labs   ·   $30 monthly revenue');
const failed = { hudLines: ['MISSION FAILED', 'Meter expired.', 'E', 'Retry drive'] };
const run = { storyMission: 7, origin: 'https://www.returnoffergame.com', storyMoves: true,
  allowActions: true, settings: { trustedInput: true } };

function controller(frames = [], storage = {}) {
  let clock = 0;
  const actions = [];
  const { StoryMoves, followStoryHud } = runInNewContext(source + '\n({ StoryMoves, followStoryHud })', {
    Date: { now: () => clock }, live() {},
    delay: async ms => { clock += ms; },
    page: async () => frames.shift(),
    cdpHoldKeys: async (_, key) => actions.push(key),
    cdpKeyEdge: async (_, key, down) => actions.push((down ? '+' : '-') + key),
    chrome: { storage: { local: {
      get: async key => ({ [key]: storage[key] }),
      set: async value => Object.assign(storage, value)
    } } }
  });
  return { StoryMoves, actions, play: gameHud => followStoryHud(run, { gameHud }) };
}

test('starts, drives, releases keys before dialogue, and unmutes once in the same controller', async () => {
  const { StoryMoves, play, actions } = controller([start, drive(69), drive(48), { hudLines: ['ACT I · 7/25'] }, call, call, cleared]);
  const move = StoryMoves.match(start, 7);
  assert.equal(move.action.name, 'follow_story_hud');
  assert.equal(StoryMoves.passed(move, call), false);
  assert.equal(StoryMoves.passed(move, cleared), true);
  assert.equal(await play(start), 'cleared');
  assert.deepEqual(actions, ['E', '+W', '+A', '-A', '+D', '-W', '-D', 'E']);
});

test('submits the visible Devin prompts and hands off to the field test without another command', async () => {
  const prompt = { hudLines: ['ACT I · 7/25', 'meetings / definitely-miles.ts', 'E    Send to Devin'] };
  const response = { hudLines: ['ACT I · 7/25', 'meetings / definitely-miles.ts', 'Merge and deploy', 'E    Confirm'] };
  const { StoryMoves, play, actions } = controller([prompt, response, response, start]);
  const move = StoryMoves.match(prompt, 7);
  assert.equal(move.id, 'deploy');
  assert.equal(await play(prompt), 'cleared');
  assert.equal(StoryMoves.passed(move, start), true);
  assert.deepEqual(actions, ['E', 'E']);
});

test('resumes driving after reboot and releases keys on failure without retrying', async () => {
  const reboot = drive(51);
  reboot.hudLines.push('Collision! Rebooting');
  const { play, actions } = controller([reboot, drive(50), failed]);
  assert.equal(await play(drive(53)), 'stuck');
  assert.deepEqual(actions, ['+W', '+A', '-W', '-A', '+W', '+A', '-W', '-A']);
});

test('only unmutes at the matching visible prompt and does not act when the HUD is missing', async () => {
  const { play, actions } = controller([cleared]);
  assert.equal(await play(undefined), 'stuck');
  assert.equal(await play({ ...call, menuOpen: true }), 'stuck');
  assert.equal(await play(hud('Unmute agent')), 'stuck');
  assert.deepEqual(actions, []);
  assert.equal(await play(call), 'cleared');
  assert.deepEqual(actions, ['E']);
});

test('replaces previously split saved moves rather than replaying or leaving them paused', async () => {
  const legacy = [
    [start, { name: 'press_key', key: 'E' }, 'WASD or arrows to drive. Dodge'],
    [drive(69), { name: 'follow_story_hud' }, 'Respond before Priya hangs up'],
    [call, { name: 'press_key', key: 'E' }, 'monthly revenue']
  ];
  const routes = [];
  const { StoryMoves } = controller([], { returnOfferRoutesV2: { 7: routes } });
  for (const [before, input, expected] of legacy) {
    routes.push({ target: StoryMoves.cue(before), input, expected, paused: true });
    const move = await StoryMoves.select(run, before);
    assert.equal(move.replay, false);
    assert.equal(move.action.name, 'follow_story_hud');
    await StoryMoves.record(run, move, true, before, cleared);
    assert.equal((await StoryMoves.select(run, before)).replay, true);
  }
});
