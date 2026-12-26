import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const { StoryMoves: M, storyKeys, auditStep, W } = vm.runInNewContext(
  read('moves.js') + read('catch.js') + read('controls.js') + ';({ StoryMoves, storyKeys, auditStep, W: WeightCatch })', { chrome: {}, Date });
const hud = (...hudLines) => ({ hudLines, markers: [] });
// Text captured from the live game on 25 Dec 2026.
const carts = c => hud(c, '0 / 3 landed · 0 / 3 misses', 'A', 'D', 'Aim', 'S', 'Pull back', 'W', 'Ease', 'E', 'Launch');
const mask = s => hud('01 / 02 PRIVATE PREVIEW', 'HANDOFF RECEIPT', 'H-204', 'Cover all five locks. Leave the proof visible.', s, 'E', 'Project proof');
const trail = (goal, day, ...rest) => hud('02 / 02 ACCESS PROOF SENT', 'COPY TRAIL', 'H-204', goal, 'DAY ' + day, ...rest);
test('mission 11 is recognised and played without its header', () => {
  const h = carts('Pull back to reach cart 01.');
  assert.equal(M.state(h).number, 11);
  assert.equal(M.match(h, 11)?.id, 'launcher');
  assert.ok(M.match(h, 11).start);
  assert.deepEqual([...storyKeys(h.hudLines, {})], ['S']);
  assert.deepEqual([...storyKeys(carts('On target. Launch!').hudLines, {})], ['E']);
});
test('mission 20 matches both panels without its header', () => {
  for (const h of [mask('Not sent · NAME exposed'), trail('Scrub to day 30. Does anything survive?', 28)]) {
    assert.equal(M.state(h).number, 20);
    assert.equal(M.match(h, 20)?.id, 'audit');
  }
});
test('mission 20 masks first and never submits an incomplete receipt', () => {
  const memory = {}, keys = [];
  for (let i = 0; i < 8; i++) keys.push(auditStep(mask('Not sent'), memory).key);
  assert.deepEqual(keys, ['W', 'W', 'Space', 'A', 'A', 'Space', 'S', 'S']);
  assert.equal(auditStep(mask('Not sent'), memory), undefined);
  assert.equal(auditStep(mask('5/5 MASKED · 4/4 PROOF VISIBLE'), memory).key, 'E');
});
test('mission 20 steers by the day counter', () => {
  assert.equal(auditStep(trail('Scrub to day 30. Does anything survive?', 28), {}).key, 'D');
  assert.equal(auditStep(trail('Find the backup’s first day.', 30), {}).key, 'A');
  assert.equal(auditStep(trail('Find the backup’s first day.', 16), {}).key, 'D');
  assert.equal(auditStep(trail('Backup found. Set it to expire on day 30.', 18, 'E', 'Stamp expiry'), {}).key, 'E');
});
test('mission 6 finds the cart at the right edge', () => {
  const w = 480, h = 109, data = new Uint8ClampedArray(w * h * 4).fill(90);
  const fill = (l, r, t, b, c) => { for (let y = t; y < b; y++) for (let x = l; x < r; x++) data.set(c, (w * y + x) * 4); };
  fill(373, 453, 20, 41, [12, 20, 23]);
  fill(383, 443, 26, 34, [45, 115, 100]);
  assert.ok(Math.abs(W.see(data, w, h).cart - .86) < .01);
});
test('mission 20 plays through to the stamp against a simulated slider', async () => {
  let day = 0, stage = 'mask', moves = [], found = false, down = null, at = 0, now = 0;
  const speed = 11 / 1000, want = 'W W Space A A Space S S';
  const settle = () => { if (down && stage === 'trail') day = Math.max(0, Math.min(30, day + (down === 'D' ? 1 : -1) * (now - at) * speed)); at = now; };
  const tap = key => {
    if (stage === 'mask') { if (key === 'E') { assert.equal(moves.join(' '), want); stage = 'trail'; } else moves.push(key); }
    else if (key === 'E') { assert.equal(Math.round(day), 18); stage = 'done'; }
  };
  const view = () => {
    settle();
    if (stage === 'done') return hud('MISSION COMPLETE');
    if (stage === 'mask') return mask(moves.join(' ') === want ? '5/5 MASKED · 4/4 PROOF VISIBLE' : 'Not sent');
    const d = Math.round(day);
    if (d === 30) found = true;
    if (!found) return trail('Scrub to day 30. Does anything survive?', d);
    return d === 18 ? trail('Backup found. Set it to expire on day 30.', d, 'E', 'Stamp expiry') : trail('Find the backup’s first day.', d);
  };
  const edge = async (_, key, on) => { settle(); if (on) { tap(key); down = key; } else down = null; at = now; };
  const ctx = { chrome: {}, Date: { now: () => now }, live() {}, page: async () => { now += 15; return view(); },
    delay: async ms => { now += ms; }, cdpKeyEdge: edge,
    cdpHoldKeys: async (r, key, ms) => { await edge(r, key, true); now += Math.max(100, ms); await edge(r, key, false); } };
  const routeAudit = vm.runInNewContext(read('moves.js') + read('controls.js') + ';routeAudit', ctx);
  assert.equal(await routeAudit({ storyMission: 20, auditDragged: true }), undefined);
  assert.equal(stage, 'done');
});
