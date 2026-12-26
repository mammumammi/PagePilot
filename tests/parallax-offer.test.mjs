import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const source = ['moves.js', 'controls.js'].map(file => readFileSync(new URL('../' + file, import.meta.url), 'utf8')).join('\n');
const hud = (...lines) => ({ hudLines: ['ACT I · 5/25', 'HUMAN IN THE LOOP', ...lines] });
const verdict = hud('Wait for the investor’s verdict.');
const dialogue = hud('Hear Priya’s offer.');
const offer = hud('Join the AI lab as a research', 'engineer.', 'E', 'Sign Parallax offer');
const complete = { hudLines: ['MISSION COMPLETE', '0 errors'] };

function controller(frames) {
  const actions = [];
  let clock = 0, reads = 0;
  const { StoryMoves, followStoryHud } = runInNewContext(source + '\n({ StoryMoves, followStoryHud })', {
    Date: { now: () => clock }, live() {},
    delay: async ms => { clock += ms; },
    page: async () => frames[Math.min(reads++, frames.length - 1)],
    cdpHoldKeys: async (_, key) => actions.push([reads, key])
  });
  return { StoryMoves, actions, play: gameHud => followStoryHud({ storyMission: 5 }, { gameHud }) };
}

test('waits through the verdict and offer dialogue, then signs once when E appears', async () => {
  const { StoryMoves, play, actions } = controller([dialogue, hud('Sign Parallax offer'), offer, offer, complete]);
  for (const frame of [verdict, dialogue]) {
    const move = StoryMoves.match(frame, 5);
    assert.equal(move.action.name, 'follow_story_hud');
    assert.equal(StoryMoves.passed(move, offer), false);
    assert.equal(StoryMoves.passed(move, complete), true);
  }
  assert.equal(await play(verdict), 'cleared');
  assert.deepEqual(actions, [[3, 'E']]);
});

test('leaves input untouched on missing HUD, menu, unrelated prompts, or a stalled offer', async () => {
  const { play, actions } = controller([dialogue]);
  assert.equal(await play(undefined), 'stuck');
  assert.equal(await play({ ...offer, menuOpen: true }), 'stuck');
  assert.equal(await play(hud('E', 'Get behind the wheel')), 'stuck');
  assert.equal(await play(dialogue), 'stuck');
  assert.deepEqual(actions, []);
});
