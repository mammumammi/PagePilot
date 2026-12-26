import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const source = ['moves.js', 'controls.js'].map(file =>
  readFileSync(new URL('../' + file, import.meta.url), 'utf8')).join('\n');
const booking = dinnerSelection => ({
  hudLines: ['Which table did you book for Kim?', 'Leah', 'Table 4',
    'Kim', 'Today', 'Lina', 'Table 6', 'Sasha', 'Table 8', 'E    Tell Kim'],
  dinnerSelection
});

function simulate(...frames) {
  let now = 0;
  const keys = [];
  const controllers = runInNewContext(source + '\n({ bookKimTable, playTableForTwo })', {
    page: async () => frames.length > 1 ? frames.shift() : frames[0],
    live() {},
    delay: async ms => { now += ms; },
    Date: { now: () => now },
    cdpHoldKeys: async (_, key) => keys.push(key),
    cdpApproachMarker: async () => keys.push('approach'),
    log: (_, __, kind) => keys.push(kind)
  });
  return { book: controllers.bookKimTable, play: controllers.playTableForTwo, keys };
}

test('moves toward Kim’s row from either side and submits only after it is highlighted', async () => {
  for (const [from, key] of [['Table 4', 'D'], ['Table 8', 'A']]) {
    const { book, keys } = simulate(booking(from), booking(from), booking('Table 6'));
    assert.equal(await book({}), true);
    assert.deepEqual(keys, [key, 'E']);
  }
  const { book, keys } = simulate(booking('Table 6'));
  assert.equal(await book({}), true);
  assert.deepEqual(keys, ['E']);
});

test('does not confirm a missing, unverified or interrupted booking choice', async () => {
  for (const frames of [[], [booking()], [{ ...booking('Table 6'), menuOpen: true }],
    [booking('Table 4'), { hudLines: ['Double-click on two'] }]]) {
    const { book, keys } = simulate(...frames);
    assert.equal(await book({}), false);
    assert.equal(keys.includes('E'), false);
  }
});

test('continues from booking through dinner and requires its own completion', async () => {
  const hud = (...hudLines) => ({ hudLines });
  const flow = [
    booking('Table 4'), booking('Table 6'),
    { ...hud('Meet Kim at table 6'), markers: [{}] },
    hud('Double-click on two'), hud('Send Kim'), hud('Make Kim')
  ];
  const { play, keys } = simulate(...flow, hud('MISSION COMPLETE', 'Second date on Thursday'));
  await play({}, booking('Table 4'));
  assert.deepEqual(keys, ['D', 'E', 'approach', 'D', 'E', 'D', 'E', 'E', 'answer']);
  const interrupted = simulate(...flow, hud('MISSION FAILED'));
  await assert.rejects(interrupted.play({}, booking('Table 4')), /No automatic retry/);
  assert.equal(interrupted.keys.includes('answer'), false);
});
