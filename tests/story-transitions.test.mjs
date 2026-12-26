import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const source = ['moves.js', 'controls.js'].map(file => readFileSync(new URL('../' + file, import.meta.url), 'utf8')).join('\n');
const frame = (...hudLines) => ({ gameHud: { hudLines }, elements: [] });
const complete = frame('MISSION COMPLETE');
const arrival = frame('ACT IV · 20/25', 'SHOW YOUR WORK', 'Mask the private fields on H-204');
const travel = frame('ACT IV · 20/25', 'SHOW YOUR WORK', 'Follow the route to The Embarcadero.');
const map = { gameHud: { hudLines: ['MAP'], menuOpen: true }, elements: [
  { label: 'Fast travel', tag: 'button', frameId: 0, inViewport: true, rect: { x: 2, y: 4, width: 8, height: 14 } }
] };
const run = { localStory: true, storyMission: 19, storyThrough: 20,
  siteApproval: { tabId: 1, origin: 'https://www.returnoffergame.com' },
  tabId: 1, origin: 'https://www.returnoffergame.com' };

function controller(frames = []) {
  let clock = 0;
  const actions = [];
  const funcs = runInNewContext(source + '\n({ StoryMoves, continueStoryCampaign, routeStoryHandoff })', {
    Date: { now: () => clock }, live() {},
    delay: async ms => { clock += ms; },
    observe: async () => frames.shift() || frame(),
    ensureDebugger: async () => true,
    page: async () => frames.shift()?.gameHud,
    cdpApproachMarker: async (_, { wait_for_prompt }) => actions.push('approach:' + wait_for_prompt),
    cdpHoldKeys: async (_, key) => actions.push(key),
    cdpSend: async (_, __, { type, x, y }) => actions.push([type, x, y])
  });
  return { ...funcs, actions };
}

test('moves from a result to the next mission through its visible fast travel control', async () => {
  const { continueStoryCampaign, actions } = controller([travel, map, travel, arrival]);
  assert.equal(await continueStoryCampaign(run, complete), arrival);
  assert.deepEqual(actions, ['Enter', 'Escape', ['mousePressed', 6, 11], ['mouseReleased', 6, 11]]);
});

test('waits for the bell marker or prompt, then approaches or interacts', async () => {
  const hud = frame('ACT V · 25/25', 'RETURN OFFER', 'Meet Asha at the bell.').gameHud;
  const prompt = { ...hud, hudLines: [...hud.hudLines, 'E', 'Ring together'] };
  const { routeStoryHandoff, actions } = controller([{ gameHud: prompt }]);
  const session = { storyMission: 25 };
  assert.equal(await routeStoryHandoff(session, hud), 'stuck');
  assert.equal(await routeStoryHandoff(session, { ...hud, menuOpen: true }), 'stuck');
  await routeStoryHandoff(session, { ...hud, markers: [{ dist: 26 }] });
  await routeStoryHandoff(session, prompt);
  assert.deepEqual(actions, ['approach:true', 'E', 'E']);
});

test('does not advance without an opted-in next mission, a verified result or task approval', async () => {
  const { continueStoryCampaign, actions } = controller();
  assert.equal(await continueStoryCampaign({ ...run, storyThrough: 19 }, complete), undefined);
  await assert.rejects(continueStoryCampaign(run, frame()), /Could not verify/);
  await assert.rejects(continueStoryCampaign(run, frame('MISSION COMPLETE', 'Replay · Campaign score unchanged')), /Could not verify/);
  await assert.rejects(continueStoryCampaign({ ...run, siteApproval: undefined }, complete), /task approval/);
  assert.deepEqual(actions, []);
});

test('finds the marker approaches for missions 17 and 20 and consumes the resulting steps', () => {
  const { StoryMoves } = controller();
  const withMarker = ({ gameHud }) => ({ ...gameHud, markers: [{ dist: 4 }] });
  const drone = frame('ACT III · 17/25', 'NOT A FEATURE', 'Pilot Mei’s drone.');
  const trial = frame('ACT III · 17/25  /  BAY TRIAL', '0 / 2 SLOTS', 'Fly over two boats to test their fixes').gameHud;
  const start = StoryMoves.match(withMarker(drone), 17);
  assert.equal(start.action.name, 'follow_story_hud');
  assert.equal(StoryMoves.passed(start, trial), true);
  assert.equal(StoryMoves.match(trial, 17).id, 'boats');
  assert.equal(StoryMoves.match(drone.gameHud, 17), undefined);
  assert.equal(StoryMoves.match(arrival.gameHud, 20), undefined);
  const approach = StoryMoves.match(withMarker(arrival), 20);
  assert.equal(approach.id, 'workstation-open');
  const workstation = frame(...arrival.gameHud.hudLines, 'E', 'Use workstation').gameHud;
  assert.equal(StoryMoves.passed(approach, workstation), false);
  assert.equal(StoryMoves.match(workstation, 20).id, 'workstation-open');
  assert.equal(StoryMoves.passed(approach, frame('ACT IV · 20/25', 'SHOW YOUR WORK',
    'Prove access without sharing', 'PRIVATE PREVIEW').gameHud), true);
});
