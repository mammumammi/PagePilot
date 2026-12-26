import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
const read = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const code = ['moves.js', 'controls.js', 'timed.js', 'jobs.js'].map(read).join('\n');
const load = (ctx = {}) => vm.runInNewContext(code + '\n;({ SideJobs, playCharacterJob, playAllSideJobs, mapJob })', { chrome: {}, Date, ...ctx });
const { SideJobs: J } = load();
const hud = (lines, extra = {}) => ({ hudLines: lines, markers: [], ...extra });
const act = (id, lines, extra, memory = {}, now = 10000) => JSON.parse(JSON.stringify(J.step(id, hud(lines, extra), memory, now)));

test('lists the 15 jobs that count, once each', () => {
  assert.deepEqual([...J.all.map(j => j.id)].sort(), ['attendance', 'burrito', 'chairs', 'coffeerun', 'deck-drop', 'dinner', 'exit',
    'ferry-dash', 'lombard-trial', 'routine', 'scooter-slalom', 'theft', 'tip', 'twin-peaks-drift', 'zero-disengagement']);
});
test('recognises jobs by title, never during a main mission or with the map open', () => {
  assert.equal(J.identify(hud(['CONTACTLESS', 'Find out what happened to lunch.'])), 'burrito');
  assert.equal(J.identify(hud(['workplace / attendance.ts', 'E Send to Devin'])), 'attendance');
  assert.equal(J.identify(hud(['South Park Book Swap', 'E Check bookmark'])), 'exit');
  assert.equal(J.identify(hud(['ACT I · 4/25', 'CONTACTLESS'])), undefined);
  assert.equal(J.identify(hud(['CONTACTLESS'], { menuOpen: true })), undefined);
});
test('attendance waits for green', () => {
  assert.deepEqual(act('attendance', ['RETURN TO OFFICE', 'E', 'Raise gate on green']), { keys: [] });
  assert.deepEqual(act('attendance', ['RETURN TO OFFICE', 'VERIFIED', 'E', 'Raise gate on green']), { tap: ['E'] });
});
test('burrito sprints, freezes on red and stops the cart', () => {
  const m = { markers: [{ dist: 20, offsetX: 5 }] };
  assert.deepEqual(act('burrito', ['CONTACTLESS', 'SPRINT'], m), { keys: ['Shift', 'W'] });
  const memory = {};
  assert.deepEqual(act('burrito', ['CONTACTLESS', 'FREEZE'], m, memory, 10000), { keys: ['Shift', 'W'] });
  assert.deepEqual(act('burrito', ['CONTACTLESS', 'FREEZE'], m, memory, 10450), { keys: [] });
  assert.deepEqual(act('burrito', ['CONTACTLESS', 'SPOTTED / RUN'], m), { keys: ['Shift', 'W'] });
  assert.deepEqual(act('burrito', ['CONTACTLESS', 'STOP THE CART', 'E', 'Intercept delivery']), { keys: ['E'] });
});
test('answers match the game: third stack, PROD laptop', () => {
  assert.deepEqual(act('exit', ['South Park Book Swap', 'E Check bookmark']), { tap: ['D', 'E'] });
  assert.deepEqual(act('theft', ['LOCAL CHANGES', 'PROD', 'INFRA', 'E', 'Pick up laptop']), { tap: ['A', 'E'] });
});
test('one press per prompt, and unknown prompts are left alone', () => {
  const memory = {};
  assert.deepEqual(act('theft', ['LOCAL CHANGES', 'E', 'Take photo'], {}, memory, 1000), { tap: ['E'] });
  assert.deepEqual(act('theft', ['LOCAL CHANGES', 'E', 'Take photo'], {}, memory, 1100), { keys: [] });
  assert.deepEqual(act('theft', ['LOCAL CHANGES', 'E', 'Buy something']), { keys: [] });
});
test('the backpack distance is not mistaken for a marker on the left', () => {
  assert.deepEqual(act('theft', ['LOCAL CHANGES', 'Follow the signal to your backpack.', 'PROD', '54 m'],
    { markers: [{ dist: 54, offsetX: -500 }] }), { keys: ['Shift', 'W'] });
});
test('checkout presses while each button is green, at slow and fast polling', () => {
  for (const poll of [16, 33, 50, 70]) for (const lag of [0, 25, 50]) {
    const memory = {}, names = ['No tip', 'Yes, I’m sure', 'Decline equity'];
    let stage = 0, since = 0, t = 0;
    while (stage < 3 && t < 30000) {
      t += poll;
      const lines = ['TIP OF THE CAP TABLE', 'E', `${names[stage]} · ${stage + 1} / 3`];
      if (J.checkout(lines, memory, t)) {
        const age = (t + lag - since) / 1000;
        assert.ok(age > .18, 'too early');
        const x = .107 * Math.cos(age * (2.16 + stage * .76));
        assert.ok(Math.abs(x) < .0505, `missed stage ${stage} at poll ${poll} lag ${lag}: ${x}`);
        stage++; since = t + lag;
      }
    }
    assert.equal(stage, 3);
  }
});
// Same motion, gear layout and finish rules as the game's chair-race.ts and moving-day.ts.
function race({ poll, slope, yaw, jitter }) {
  const start = { x: 3000, z: -900 }, sides = [.48, 1.59, 2.51, 3.37, 4.26], rows = [30, 63, 97, 132, 167];
  const gear = rows.flatMap((at, i) => sides.map(s => ({ at: at + jitter, side: (i % 2 ? 1 : -1) * s })));
  const pos = (at, side) => ({ x: start.x + Math.sin(yaw) * at + Math.cos(yaw) * side, z: start.z - Math.cos(yaw) * at + Math.sin(yaw) * side, yaw });
  const memory = {}, dt = 1 / 60;
  let at = 0, side = -1.74, speed = 3.6, steering = 0, t = 0, next = 0, keys = [], hits = 0, lastHit = -10;
  J.step('chairs', hud(['EXIT VELOCITY', 'E', 'Push off'], { radar: pos(0, side) }), memory, 0);
  while (at < 205 && t < 60) {
    if (t * 1000 >= next) {
      keys = J.step('chairs', hud(['EXIT VELOCITY', '1ST / 20 MPH'], { radar: pos(at, side) }), memory, 1000 + t * 1000).keys;
      next = t * 1000 + poll;
    }
    const input = keys.includes('D') ? 1 : keys.includes('A') ? -1 : 0;
    steering += (input * 5.6 - steering) * (1 - Math.exp(-8.4 * dt));
    side = Math.max(-4.42, Math.min(4.42, side + steering * dt));
    speed = Math.max(3.5, speed + (9.81 * Math.sin(slope) - .2 - .0034 * speed ** 2) * dt);
    const to = at + speed * dt;
    if (gear.some(g => g.at >= at + .56 && g.at < to + .56 && Math.abs(g.side - side) <= .79) && t - lastHit > .65) { hits++; lastHit = t; speed *= .64; }
    at = to; t += dt;
  }
  return { hits, side, t };
}
test('the chair clears every row and lines up with the ramp', () => {
  for (const poll of [30, 50, 80]) for (const slope of [.08, .14, .2]) for (const yaw of [0, 1.2, 3.1, -2]) for (const jitter of [0, .6]) {
    const r = race({ poll, slope, yaw, jitter });
    assert.equal(r.hits, 0, JSON.stringify({ poll, slope, yaw, jitter, ...r }));
    assert.ok(Math.abs(r.side) < 1, 'missed the ramp: ' + r.side);
  }
});
test('sidesteps when blocked, wider each time', () => {
  const memory = {}, seen = [];
  for (let t = 0; t < 9000; t += 50) seen.push(J.follow({ markers: [{ dist: 8, offsetX: 0 }] }, memory, t).join('+'));
  assert.ok(seen.includes('D') && seen.includes('A'));
});
function play(frames, retries = 0) {
  let now = 0; const events = [];
  const api = load({ Date: { now: () => now }, live() {}, delay: async ms => { now += ms; },
    page: async () => frames.length > 1 ? frames.shift() : frames[0], log: (_, m, kind) => { if (kind === 'answer') events.push('success'); },
    tapKey: async (_, key) => events.push(key), cdpHoldKeys: async (_, key) => events.push(key), waitForGreen: async () => true,
    cdpKeyEdge: async (_, key, on) => events.push(key + (on ? '+' : '-')) });
  return { run: id => api.playCharacterJob({}, id, retries), events };
}
test('needs the matching result, and releases keys when stopped', async () => {
  const chase = hud(['CONTACTLESS', 'SPRINT'], { markers: [{ dist: 20, offsetX: 0 }] });
  const good = play([chase, hud(['MISSION COMPLETE', 'Lunch recovered'])]);
  await good.run('burrito');
  assert.deepEqual(good.events, ['Shift+', 'W+', 'W-', 'Shift-', 'success']);
  const map = play([chase, hud([], { menuOpen: true })]);
  await assert.rejects(map.run('burrito'), /map opened/);
  assert.deepEqual(map.events.slice(-2), ['W-', 'Shift-']);
  await assert.rejects(play([hud(['MISSION FAILED', 'E', 'Retry mission'])]).run('burrito'), /failed/);
});
test('retries only as often as allowed', async () => {
  const p = play([hud(['MISSION FAILED', 'E', 'Retry mission']), hud(['MISSION COMPLETE', 'Lunch recovered'])], 1);
  await p.run('burrito');
  assert.deepEqual(p.events, ['E', 'success']);
});
test('the all-jobs queue skips finished jobs, carries on after failures and reports honestly', async () => {
  let now = 0; const said = [], asked = [];
  const { playAllSideJobs } = load({ Date: { now: () => now }, live() {}, delay: async ms => { now += ms; },
    page: async () => hud(['Nothing here']), log: (_, m, kind) => { if (kind === 'answer') said.push(m); }, tapKey: async () => {}, cdpHoldKeys: async () => {},
    chrome: { scripting: { executeScript: async ({ args: [id, action] }) => { asked.push(id);
      return [{ result: id === 'tip' ? 'finished' : action === 'select' ? 'selected' : 'travelling' }]; } } } });
  await playAllSideJobs({ tabId: 1 });
  assert.equal(new Set(asked).size, 15);
  assert.match(said[0], /Tip of the Cap Table: already finished/);
  assert.match(said[0], /Contactless: stopped/);
  assert.match(said[0], /already counted: 1 of 15/);
});
