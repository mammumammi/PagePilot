// Return Offer mission 6. The minimap gives the exact position in the lab, and the weights fall by fixed rules,
// so the safe spot can be worked out instead of read from screenshots. Only the drawn HUD is read; nothing is changed.
const Release = (() => {
  const lab = { x: 4588.5, z: -2870 };
  const lesson = ['small', 'small', 'both'];
  const waves = ['guarded', 'guarded', 'pinched', 'both', 'guarded', 'pinched'];
  const place = hud => hud?.radar && { x: hud.radar.x - lab.x, z: hud.radar.z - lab.z };
  const words = hud => (hud?.hudLines || []).join(' ').replace(/\s+/g, ' ');
  const inside = p => p && Math.abs(p.x) < 4 && Math.abs(p.z) < 9;

  // Where one wave lands, from where the cart stood when it was dropped.
  function wave(index, cart) {
    const kind = lesson[index] ?? waves[(index - lesson.length) % waves.length];
    const far = Math.abs(cart) < .3 ? (index % 2 ? -1 : 1) : -Math.sign(cart);
    const split = Math.abs(cart - far * 1.15) <= 2;
    const small = cart + (split ? -far : far) * 1.15;
    const big = cart + far * (split ? 2.1 : 3.2);
    const good = [{ x: small, size: 1 }], bad = [];
    if (kind !== 'small') good.push({ x: big, size: 3 });
    if (kind === 'guarded' || kind === 'pinched') bad.push(big - far * .8);
    if (kind === 'pinched') bad.push(small - Math.sign(small - cart) * .8);
    return { good, bad };
  }
  // The best place to stand: well inside a green ring, well away from red, and not where the next drop is a toss-up.
  function stand({ good, bad }, from, need) {
    let best;
    for (const { x: ring, size } of good) for (let x = -2.38; x <= 2.38; x += .02) {
      const inner = .68 - Math.abs(x - ring), outer = Math.min(1, ...bad.map(b => Math.abs(x - b) - .55));
      const room = Math.min(inner, outer);
      if (room < .12) continue;
      const near = Math.abs(x), unsure = near > .18 && near < .42 || near > .72 && near < .98;
      const score = Math.min(size, need) * 1.2 + Math.min(room, .38) * 4 - (unsure ? .8 : 0) - Math.abs(x - from) * .12;
      if (!best || score > best.score) best = { x, score, size };
    }
    return best;
  }

  function pilot(run) {
    const held = new Set();
    return async keys => {
      for (const key of [...held].reverse()) if (!keys.includes(key)) { held.delete(key); await cdpKeyEdge(run, key, false); }
      for (const key of keys) if (!held.has(key)) { live(run); held.add(key); await cdpKeyEdge(run, key, true); }
    };
  }

  // How long to hold a key to travel a distance and stop there. Delay shifts the press and the release alike, so it cancels out.
  function holdFor(distance, speed) {
    let t = distance / speed;
    for (let i = 0; i < 6; i++) t = distance / speed + .0284 * (1 - Math.exp(-11 * t));
    return t * 1000;
  }

  async function weights(run) {
    const press = pilot(run);
    const drops = [], trail = [];
    let shown, shownAt, next = .4, index = 0, target, last, loaded = 0, gained = Date.now(), began = Date.now();
    try {
      while (Date.now() - began < 50000) {
        live(run);
        const hud = await page(run, 'game_hud', { radar: true });
        const text = words(hud), now = Date.now(), p = place(hud);
        if (/tests passed|Sneak to the photo/.test(text)) return 'cleared';
        if (!/Catch 15T of weights/.test(text)) return 'stuck';
        if (!inside(p)) return 'stuck';
        // The countdown is the game's own clock, so a slow computer cannot throw the timing off.
        const clock = text.match(/\b0:(\d\d\.\d)\b/)?.[1];
        if (clock && clock !== shown) { shown = clock; shownAt = now; }
        const t = shown ? 45 - Number(shown) + Math.min(now - shownAt, 100) / 1000 : 0;
        const count = Number(text.match(/(\d+) \/ 15T/)?.[1] ?? loaded);
        if (count > loaded) gained = now;
        loaded = count;
        // A miss does not change the rhythm, so carry on with the next drop.
        if (now - gained > 9000) return 'stuck';
        trail.push([t, p.x]);
        if (trail.length > 200) trail.shift();
        while (t >= next) {
          const cart = trail.reduce((a, b) => Math.abs(b[0] - next) < Math.abs(a[0] - next) ? b : a)[1];
          drops.push({ ...wave(index++, cart), land: next + 1.45 });
          next += 1.45 - .45 * Math.min(1, loaded / 15);
        }
        while (drops.length && t > drops[0].land + .1) { drops.shift(); target = undefined; }
        if (drops.length && target === undefined) target = stand(drops[0], p.x, 15 - loaded)?.x;
        const still = last && Math.abs(p.x - last.x) < .02;
        last = p;
        const error = target === undefined ? 0 : target - p.x;
        if (still && Math.abs(error) > .1) {
          const quick = Math.abs(error) > 1;
          const pace = quick ? 7.92 : 4.32;
          await press([...(quick ? ['Shift'] : []), error > 0 ? 'D' : 'A']);
          await delay(holdFor(Math.abs(error), pace));
          await press([]);
          await delay(110);
          last = undefined;
          continue;
        }
        run.releaseTrace?.({ t, x: p.x, target, loaded, drops: drops.length });
        await delay(8);
      }
      return 'stuck';
    } finally { await press([]).catch(() => {}); }
  }

  // Up to relay 1, left to relay 2, then around the front of the plug to relay 3 without crossing the cable.
  const path = [[0, -1.5], [0, -4.25], [-1.35, -3], [-1.35, -.55], [1.4, -.55], [1.5, -2.9]];
  async function cable(run) {
    const press = pilot(run);
    let at = 0, began = Date.now(), moved = Date.now(), last, before, lag = 30;
    try {
      while (Date.now() - began < 30000) {
        live(run);
        const hud = await page(run, 'game_hud', { radar: true });
        const text = words(hud), p = place(hud);
        if (/tests passed|Review the model|Remove the CEO/.test(text)) return 'cleared';
        if (!/yellow plug to grab|Pull the cable to relay/.test(text) || !inside(p)) return 'stuck';
        if (/yellow plug to grab/.test(text)) at = 0;
        else if (at === 0) at = 1;
        const relay = Number(text.match(/to relay (\d)/)?.[1] || 0);
        if (relay === 2 && at < 2) at = 2;
        if (relay === 3 && at < 3) at = 3;
        // Steer from where the player will be when the keys arrive.
        if (lag > 60) {
          // A slow computer: one measured push at a time.
          if (Math.hypot(path[at][0] - p.x, path[at][1] - p.z) < .3 && at > 0 && at < path.length - 1 && !(at === 1 && relay < 2) && !(at === 2 && relay < 3)) at++;
          const [ax, az] = [path[at][0] - p.x, path[at][1] - p.z];
          const both = Math.abs(ax) > .3 && Math.abs(az) > .3;
          const size = both ? Math.min(Math.abs(ax), Math.abs(az)) * Math.SQRT2 : Math.max(Math.abs(ax), Math.abs(az));
          if (size > .08) {
            const push = [];
            if (both || Math.abs(az) >= Math.abs(ax)) push.push(az < 0 ? 'W' : 'S');
            if (both || Math.abs(ax) > Math.abs(az)) push.push(ax < 0 ? 'A' : 'D');
            await press(push);
            await delay(holdFor(size, 4.32));
            await press([]);
          }
          await delay(130);
          continue;
        }
        const now = Date.now(), gap = before ? Math.min(now - before.now, 200) : 16;
        lag += (gap - lag) * .2;
        const ahead = before && gap > 0 ? (.05 + lag * .001) * 1000 / gap : 0;
        const [vx, vz] = before ? [(p.x - before.x) * ahead, (p.z - before.z) * ahead] : [0, 0];
        before = { x: p.x, z: p.z, now };
        p.x += vx; p.z += vz;
        const near = Math.hypot(path[at][0] - p.x, path[at][1] - p.z) < .28;
        // Relays 1 and 2 only count once the screen says so.
        if (near && at < path.length - 1 && !(at === 1 && relay < 2) && !(at === 2 && relay < 3) && at > 0) at++;
        const [dx, dz] = [path[at][0] - p.x, path[at][1] - p.z];
        const far = Math.max(Math.abs(dx), Math.abs(dz));
        const keys = [];
        if (Math.abs(dz) > .1 && Math.abs(dz) > far * .4) keys.push(dz < 0 ? 'W' : 'S');
        if (Math.abs(dx) > .1 && Math.abs(dx) > far * .4) keys.push(dx < 0 ? 'A' : 'D');
        await press(keys);
        if (!last || Math.hypot(p.x - last.x, p.z - last.z) > .05) { last = p; moved = Date.now(); }
        if (Date.now() - moved > 2500) return 'stuck';
        await delay(8);
      }
      return 'stuck';
    } finally { await press([]).catch(() => {}); }
  }
  return { wave, stand, weights, cable, place, inside };
})();

// Return Offer mission 1. The game turns the camera along the road by itself while you run straight,
// so the quickest line is to keep running and only step in when something is really in the way.
// The straight line from the taxi to Priya crosses the grass, which is shorter than following the road.
const laptopRoute = [[-2006, -5434], [-1887.5, -5393.5], [-1848.5, -5374], [-1845, -5373.7], [-1814, -5376.9], [-1809.5, -5374.5]];
// The quickest clean way back, found by trying thousands of paths: it stays clear of the scanner and all three carts.
const laptopFast = [[-2008.8,-5434.4],[-2000,-5431.8],[-1991.2,-5429.5],[-1982.6,-5426.2],[-1973.9,-5423.2],[-1965.7,-5418.7],[-1955.9,-5419.5],[-1947.1,-5416.8],[-1938.4,-5414],[-1929.5,-5411.8],[-1921.3,-5407.4],[-1912.7,-5404.2],[-1904,-5401.3],[-1895.5,-5398],[-1887,-5394.6],[-1878.3,-5391.6],[-1870.8,-5384.9],[-1862.9,-5379.5],[-1853.8,-5377.9],[-1845.8,-5373],[-1836.4,-5372.3],[-1826.3,-5373.8],[-1813,-5377.2],[-1808,-5371]];
// Runs that line with instant mouse turns. Off the line, slowed or stuck, the careful runner takes over for good.
function laptopLine(here, m, slowed) {
  if (m.offLine || slowed || m.blocked >= 2) { m.offLine = true; return; }
  let at = m.at || 1;
  const along = i => {
    const [ax, az] = laptopFast[i - 1], [bx, bz] = laptopFast[i], len = Math.hypot(bx - ax, bz - az);
    return { len, t: ((here.x - ax) * (bx - ax) + (here.z - az) * (bz - az)) / len, off: Math.abs((here.x - ax) * (bz - az) - (here.z - az) * (bx - ax)) / len };
  };
  while (at < laptopFast.length - 1 && along(at).t > along(at).len - 2.2) at++;
  m.at = at;
  if (along(at).off > 3.2) { m.offLine = true; return; }
  const [x, z] = laptopFast[at], e = Math.atan2(x - here.x, here.z - z) - here.yaw, turn = Math.atan2(Math.sin(e), Math.cos(e));
  m.running = true;
  return { keys: ['Shift', 'W'], look: Math.abs(turn) > .015 ? [turn / .0032, 0] : undefined };
}
// How far to turn to run along a route, looking a few metres ahead.
function headingTo(here, route, m, beside = false, reach = 5) {
  let best;
  for (let i = Math.max(1, m.leg || 1); i < route.length; i++) {
    const [ax, az] = route[i - 1], [bx, bz] = route[i], len = Math.hypot(bx - ax, bz - az);
    const t = Math.max(0, Math.min(1, ((here.x - ax) * (bx - ax) + (here.z - az) * (bz - az)) / (len * len)));
    const d = Math.hypot(ax + (bx - ax) * t - here.x, az + (bz - az) * t - here.z);
    if (!best || d < best.d - .01) best = { d, i, t, len };
  }
  m.leg = best.i;
  const turnTo = heading => Math.atan2(Math.sin(heading - here.yaw), Math.cos(heading - here.yaw));
  if (beside) return turnTo(Math.atan2(route[best.i][0] - route[best.i - 1][0], route[best.i - 1][1] - route[best.i][1]));
  let { i, t, len } = best, left = reach + t * len;
  while (i < route.length - 1 && left > len) {
    left -= len;
    i++;
    len = Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1]);
  }
  const q = Math.min(1, left / len);
  const x = route[i - 1][0] + (route[i][0] - route[i - 1][0]) * q, z = route[i - 1][1] + (route[i][1] - route[i - 1][1]) * q;
  return turnTo(Math.atan2(x - here.x, here.z - z));
}
// Sprints along a route, turning the camera and leaning sideways to stay on it.
function runAlong(here, route, m, now, reach = 5) {
  const since = m.seen ? now - m.seen.now : 0;
  const rate = since > 0 && since < 300 ? Math.atan2(Math.sin(here.yaw - m.seen.yaw), Math.cos(here.yaw - m.seen.yaw)) / since : 0;
  m.rate = since ? (m.rate || 0) * .5 + rate * .5 : 0;
  m.seen = { yaw: here.yaw, now };
  // Caught on something: slide along it, first one way and then the other.
  if (!m.spot || Math.hypot(here.x - m.spot.x, here.z - m.spot.z) > .8) m.spot = { x: here.x, z: here.z, now };
  if (now - m.spot.now > 650 && !(now < m.slide)) {
    m.slideKey = m.slideKey === 'A' ? 'D' : 'A';
    m.slide = now + (m.slides = Math.min(4, (m.slides || 0) + 1)) * 200;
    m.spot = undefined;
  }
  if (now < m.slide) return ['Shift', m.slideKey];
  const e = headingTo(here, route, m, false, reach) - m.rate * 70, side = Math.abs(e);
  const turn = side > .07 ? [e < 0 ? 'I' : 'O'] : [];
  // Facing away, running backwards or sideways already closes the distance while the camera comes round.
  if (side > 2) return ['Shift', 'S', ...(side < 2.7 ? [e < 0 ? 'A' : 'D'] : []), ...turn];
  if (side > 1.2) return ['Shift', e < 0 ? 'A' : 'D', ...turn];
  return ['Shift', 'W', ...(side > .5 ? [e < 0 ? 'A' : 'D'] : []), ...turn];
}
function runLocalhost(hud, m, now) {
  const lines = hud.hudLines.map(line => line.replace(/\s+/g, ' ').trim());
  const text = lines.join(' ');
  const here = hud.radar;
  if (lines.includes('E')) {
    if (now < (m.quiet || 0)) return { keys: [] };
    m.quiet = now + 350;
    m.stuck = undefined;
    return { tap: 'E' };
  }
  const marker = hud.markers?.[0];
  if (!marker || !here) return { keys: marker ? ['Shift', 'W'] : [] };
  // Progress is measured from the player's own steps. The taxi drives away, so its distance says nothing.
  if (!m.last || now - m.last.now > 250) {
    const step = m.last ? Math.hypot(here.x - m.last.x, here.z - m.last.z) / (now - m.last.now) * 1000 : 9;
    if (m.last && now - m.last.now < 700 && m.running && step < 2.2) m.blocked = (m.blocked || 0) + 1;
    else if (step > 4) m.blocked = 0;
    m.last = { x: here.x, z: here.z, now };
  }
  const planned = /Bring the laptop to Priya/.test(text) && laptopLine(here, m, /SLOWED/.test(text));
  if (planned) return planned;
  const cue = text.match(/(?:RED LANE|PASS BEHIND THE CART) ?\/ ?GO (LEFT|RIGHT)/)?.[1];
  if (cue) {
    m.running = false;
    m.dodge = cue === 'LEFT' ? 'A' : 'D';
    m.blocked = 0;
    m.last = undefined;
    return { keys: ['Shift', 'W', m.dodge] };
  }
  if (/SLOWED/.test(text)) m.last = undefined;
  if (m.blocked >= 2 && !(now < m.around)) {
    m.blocked = 0;
    m.sideways = m.sideways ? m.sideways === 'D' ? 'A' : 'D' : marker.offsetX < 0 ? 'A' : 'D';
    m.around = now + 550;
  }
  if (now < m.around) { m.running = false; return { keys: ['Shift', 'W', m.sideways] }; }
  const off = marker.offsetX, side = Math.abs(off);
  if (/Bring the laptop to Priya/.test(text)) {
    // Allow for the camera still turning while the keys travel.
    const since = m.seen ? now - m.seen.now : 0;
    const rate = since > 0 && since < 300 ? Math.atan2(Math.sin(here.yaw - m.seen.yaw), Math.cos(here.yaw - m.seen.yaw)) / since : 0;
    m.rate = since ? (m.rate || 0) * .5 + rate * .5 : 0;
    m.seen = { yaw: here.yaw, now };
    const e = headingTo(here, laptopRoute, m, /CLEAR OF THE RED LANE/.test(text)) - m.rate * 70;
    m.running = true;
    return { keys: ['Shift', 'W', ...(Math.abs(e) > .6 ? [e < 0 ? 'A' : 'D'] : []), ...(Math.abs(e) > .07 ? [e < 0 ? 'I' : 'O'] : [])] };
  }
  // Chasing the taxi, the game turns the camera by itself.
  const lean = side > (m.lean ? 90 : 230) ? off < 0 ? 'A' : 'D' : undefined;
  m.lean = !!lean;
  const turn = [...(lean ? [lean] : []), ...(side > 560 ? [off < 0 ? 'I' : 'O'] : [])];
  m.running = true;
  return { keys: ['Shift', 'W', ...turn] };
}
