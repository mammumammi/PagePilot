import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const source = ['moves.js', 'controls.js'].map(file => readFileSync(new URL('../' + file, import.meta.url), 'utf8')).join('\n');
const hud = (...lines) => ({ hudLines: ['ACT V · 24/25', 'TERM SHEET WAR', ...lines] });
const folder = hud('Pick one thing to add. It goes in both', 'deals.');
const compare = hud('Show what you added to either side.');
const left = hud('Run the Apex bid to Series B.');
const right = hud('Run the Series B bid to Apex.');
const mei = hud('Compare both deals, then meet Mei.');
const close = hud('Sign one before they both leave.');
const dialogue = { hudLines: ['ACT V · 24/25', 'MEI', 'Clean Series B.'] };
const complete = { hudLines: ['MISSION COMPLETE', 'Independent Series B', '8.851S ACTIVE   ·   0', 'ERRORS'] };
const withPrompt = (screen, prompt) => ({ hudLines: [...screen.hudLines, 'E', prompt] });

function controller(read) {
  let clock = 0;
  const actions = [];
  const api = runInNewContext(source + '\n({ followStoryHud, StoryMoves })', {
    Date: { now: () => clock }, live() {},
    delay: async ms => { clock += ms; },
    page: async () => read(clock),
    cdpKeyEdge: async (_, key, down) => { actions.push(key + (down ? '+' : '-')); }
  });
  return { ...api, actions, route: gameHud => api.followStoryHud({ storyMission: 24 }, { gameHud }) };
}

test('matches each visible Term Sheet War objective and verifies only its next stage', () => {
  const { StoryMoves } = controller(() => {});
  for (const [before, id, after] of [
    [folder, 'terms-folder', compare], [compare, 'terms-compare', mei],
    [left, 'terms-compare', mei], [right, 'terms-compare', mei],
    [mei, 'terms-mei', close], [close, 'terms-close', complete]
  ]) {
    const move = StoryMoves.match(before, 24);
    assert.equal(move.id, id);
    assert.equal(StoryMoves.passed(move, before), false);
    assert.equal(StoryMoves.passed(move, after), true);
  }
  const move = StoryMoves.match(close, 24);
  assert.equal(StoryMoves.passed(move, dialogue), false);
  assert.equal(StoryMoves.passed(move, { hudLines: ['MISSION COMPLETE', '1 ERROR'] }), false);
});

test('accepts the team folder and Mei papers only at their interaction prompts', async () => {
  for (const [before, prompt, after, movement] of [
    [folder, 'Pay the team today', compare, 'D+'],
    [mei, 'Take final papers', close, 'A+']
  ]) {
    const { route, actions } = controller(t => t < 100 ? before : t < 200 ? withPrompt(before, prompt) : after);
    assert.equal(await route(before), 'cleared');
    assert.ok(actions.includes(movement));
    assert.deepEqual(actions.slice(-4), [movement.replace('+', '-'), 'W-', 'E+', 'E-']);
  }
});

test('goes around the lawyer lane in both bid directions', async () => {
  const { route, actions } = controller(t => t < 150 ? withPrompt(compare, 'Show Apex your terms')
    : t < 900 ? left : t < 1000 ? withPrompt(left, 'Ask Series B for more') : t < 1850 ? right : mei);
  assert.equal(await route(compare), 'cleared');
  assert.ok(actions.join(' ').includes('Shift+ W+ A+'));
  assert.ok(actions.join(' ').includes('Shift+ W+ D+'));
  assert.equal(actions.filter(action => action === 'W+').length, 2);
  assert.equal(actions.filter(action => action === 'W-').length, 2);
});

test('signs at the visible Series B prompt and releases all keys for result verification', async () => {
  const { route, actions } = controller(t => t < 900 ? close
    : t < 1000 ? withPrompt(close, 'Sign Series B') : t < 1200 ? { hudLines: ['ACT V · 24/25'] }
      : dialogue);
  assert.equal(await route(close), undefined);
  assert.deepEqual(actions.slice(0, 3), ['Shift+', 'A+', 'W+']);
  assert.ok(actions.join(' ').includes('A- Shift- E+'));
  assert.equal(actions.at(-1), 'E-');
});

test('no input for missing HUD; releases keys without signing on failure or unexpected dialogue', async () => {
  const empty = controller(() => undefined);
  assert.equal(await empty.route(undefined), 'stuck');
  assert.deepEqual(empty.actions, []);
  for (const after of [undefined, dialogue, hud('Both bidders walked out.', 'E', 'Call them back'), { ...close, menuOpen: true }]) {
    const { route, actions } = controller(() => after);
    assert.equal(await route(close), 'stuck');
    assert.deepEqual(actions, ['Shift+', 'A+', 'W+', 'W-', 'A-', 'Shift-']);
  }
});
