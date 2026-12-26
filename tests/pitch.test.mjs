import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const source = ['moves.js', 'controls.js'].map(file => readFileSync(new URL('../' + file, import.meta.url), 'utf8')).join('\n');
const act = 'ACT I · 9/25';
const bid = (n, left, right) => ({
  hudLines: [act, 'FOMO ROUND ' + n + ' / 4', 'Take the most cash after fees.', left, right, 'E', 'Take offer']
});
const first = bid(1, '$3M in exposure', '$500k cash');
const second = bid(2, '$750k − $50k fee', '$800k cash');
const final = { hudLines: [act, 'THE LEAD INVESTOR', 'Compare the final terms.'] };
function pixels(side) {
  const data = new Uint8ClampedArray(8 * 4);
  for (let x = 0; x < 8; x++) if (side === 2 || Number(x >= 4) === side) data.set([137, 245, 199, 255], x * 4);
  return data;
}

function controller(frames = [], shots = [], labelled = []) {
  let clock = 0;
  const actions = [];
  const api = runInNewContext(source + '\n({ StoryMoves, storyKeys, cashOffer, highlightedOffer, routePitchBids, routeHudChoice })', {
    Date: { now: () => clock }, live() {},
    delay: async ms => { clock += ms; },
    page: async (_, __, fields) => fields?.choices ? { choiceSelection: labelled.shift() } : frames.shift(),
    tapKey: async (_, keys) => { actions.push(keys); }, cdpHoldKeys: async (_, keys) => { actions.push(keys); },
    cdpSend: async () => ({ data: 'capture' }),
    fetch: async () => ({ blob: async () => null }),
    createImageBitmap: async () => ({ width: 8, height: 1, close() {} }),
    OffscreenCanvas: class {
      constructor(width, height) { this.width = width; this.height = height; }
      getContext() { return { drawImage() {}, getImageData: () => ({ data: pixels(shots.shift()) }) }; }
    }
  });
  return { ...api, actions, run: gameHud => api.routePitchBids({}, { gameHud, viewport: [800, 400] }) };
}

test('compares cash net of fees and verifies the pitch and bidding transitions', () => {
  const { cashOffer, StoryMoves } = controller();
  assert.deepEqual(['$3M in exposure', '$1.2M − $200k fee', '$1,725k − $250k fee', '$800k cash', 'Unknown'].map(cashOffer),
    [0, 1000000, 1475000, 800000, undefined]);
  const start = { hudLines: [act, 'THE LEAD INVESTOR', 'Take the most cash after fees.', 'E', 'Start the bidding'] };
  assert.equal(StoryMoves.passed(StoryMoves.match(start, 9), first), true);
  const move = StoryMoves.match(first, 9);
  assert.equal(move.id, 'pitch-offers');
  assert.equal(StoryMoves.passed(move, final), true);
  const sign = { hudLines: [...final.hudLines.slice(0, 2), 'Choose how much to raise for the', 'company.', 'E', 'Sign term sheet'] };
  assert.equal(StoryMoves.passed(StoryMoves.match(sign, 9), { hudLines: ['MISSION COMPLETE', '0 ERRORS'] }), true);
});

test('confirms the visible highlight before accepting the highest net cash across rounds', async () => {
  const third = bid(3, '$1200k − $200k fee', '$900k cash');
  const fourth = bid(4, '$1725k − $250k fee', '$1600k − $100k fee');
  const { actions, run } = controller([first, second, second, third, fourth, fourth, final], [0, 1, 0, 1, 0, 0, 1]);
  assert.equal(await run(first), undefined, actions.join(' '));
  assert.deepEqual(actions, ['D', 'E', 'D', 'E', 'E', 'D', 'E']);
});

test('does not accept unreadable cash offers, missing HUD or ambiguous highlights', async () => {
  const { actions, highlightedOffer, run } = controller([undefined], [2]);
  assert.equal(highlightedOffer(pixels(undefined), 8, 1), undefined);
  assert.equal(highlightedOffer(pixels(2), 8, 1), undefined);
  assert.equal(await run(undefined), 'stuck');
  assert.equal(await run(bid(1, 'Unknown', '$1M cash')), 'stuck');
  assert.equal(await run(first), 'stuck');
  assert.deepEqual(actions, []);
});

test('labels each Board Members photo after checking the visible selection', async () => {
  for (const [shot, selected, keys] of [[1, 0, ['E']], [2, 0, ['D', 'E']], [3, 1, ['A', 'E']]]) {
    const gameHud = { hudLines: ['ACT I · 4/25', 'BOARD MEMBERS', 'Label the subject · ' + shot + ' / 3',
      'Sea lion', 'Venture capitalist', 'E', 'Take photo'] };
    const { routeHudChoice, actions } = controller([gameHud], [selected, Number(shot === 2)]);
    assert.equal(await routeHudChoice({ storyMission: 4 }, { gameHud, viewport: [800, 400] }), undefined);
    assert.deepEqual(actions, keys);
  }
});

test('reads the highlight from the button labels, wherever the buttons are', async () => {
  const gameHud = { hudLines: ['ACT I · 4/25', 'BOARD MEMBERS', 'Label the subject · 2 / 3', 'Sea lion', 'Venture capitalist', 'E', 'Take photo'] };
  const { routeHudChoice, actions } = controller([gameHud], [], [0, 1]);
  assert.equal(await routeHudChoice({ storyMission: 4 }, { gameHud, viewport: [800, 400] }), undefined);
  assert.deepEqual(actions, ['D', 'E']);
});

test('selects Quarter Hire and does not confirm an ambiguous or missing choice', async () => {
  const gameHud = { hudLines: ['ACT IV · 18/25', 'RUNWAY WEATHER', 'Pick how to cover the quarter.',
    'Quarter hire · helper at Support', 'Flex cloud · 3 bursts', 'E', 'Open the counters'] };
  const run = { storyMission: 18 };
  const { routeHudChoice, actions } = controller([gameHud, gameHud], [1, 0]);
  assert.equal(await routeHudChoice(run, { gameHud, viewport: [800, 400] }), undefined);
  assert.deepEqual(actions, ['A', 'E']);
  const missing = controller([], [2]);
  assert.equal(await missing.routeHudChoice(run, { gameHud, viewport: [800, 400] }), 'stuck');
  assert.equal(await missing.routeHudChoice(run, {}), 'stuck');
  assert.deepEqual(missing.actions, []);
  const changed = controller([{ hudLines: ['ACT IV · 18/25', 'RUNWAY WEATHER', 'Your hire runs Support.'] }], [0]);
  assert.equal(await changed.routeHudChoice(run, { gameHud, viewport: [800, 400] }), 'stuck');
  assert.deepEqual(changed.actions, []);
});

test('walks to Dispatch only during the Runway Weather tutorial', () => {
  const tutorial = { hudLines: ['ACT IV · 18/25', 'RUNWAY WEATHER', 'Run to Dispatch. Stand there to', 'serve the crew.'] };
  const choice = { hudLines: ['ACT IV · 18/25', 'RUNWAY WEATHER', 'Pick how to cover the quarter.',
    'Quarter hire · helper at Support', 'Flex cloud · 3 bursts', 'E', 'Open the counters'] };
  const { StoryMoves, storyKeys } = controller();
  const move = StoryMoves.match(tutorial, 18);
  assert.equal(move.id, 'staff-tutorial');
  assert.equal(StoryMoves.passed(move, choice), true);
  assert.equal(storyKeys(tutorial.hudLines).join(' '), 'A');
  assert.equal(storyKeys(choice.hudLines), undefined);
  assert.equal(storyKeys(tutorial.hudLines.slice(1)), undefined);
  assert.equal(StoryMoves.match({ ...tutorial, menuOpen: true }, 18), undefined);
});
