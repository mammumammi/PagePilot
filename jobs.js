// Return Offer side jobs with characters. Every decision comes from text or pixels the player can see.
// South Park, measured along and across its path.
const parkSpot = (along, across) => [4937.875 + (along + across) * Math.SQRT1_2, -2396.375 + (across - along) * Math.SQRT1_2];
const parkOut = [[6, 5.8], [19.5, 6.4], [26.5, 5.4], [36.5, 2.4], [44, -1.2], [60, -6.6]].map(p => parkSpot(...p));
const parkBack = [[58, -5.6], [44, -1.2], [36.5, 2.4], [26.8, 5.6], [16, 5.7], [7, 5.2]].map(p => parkSpot(...p));

const SideJobs = (() => {
  // Game ID, on-screen titles, result line and total time allowed.
  const characters = {
    attendance: { name: 'Return to Office', titles: ['RETURN TO OFFICE'], done: /Reported attendance/i },
    burrito: { name: 'Contactless', titles: ['CONTACTLESS'], done: /Lunch recovered/i },
    chairs: { name: 'Exit Velocity', titles: ['EXIT VELOCITY'], done: /Home office stipend/i },
    tip: { name: 'Tip of the Cap Table', titles: ['TIP OF THE CAP TABLE'], done: /Lunch expensed/i },
    routine: { name: 'Four Blocks', titles: ['FOUR BLOCKS', 'ORBIT BOULDERING'], done: /V1 sent at Orbit/i },
    exit: { name: 'First Check', titles: ['FIRST CHECK'], done: /\$2,000 exit/i },
    theft: { name: 'Local Changes', titles: ['LOCAL CHANGES'], done: /Work laptop recovered/i }
  };
  const all = [
    ...Object.entries(characters).map(([id, { name }]) => ({ id, name })),
    { id: 'dinner', name: 'Table for Two' },
    { id: 'coffeerun', name: 'VC Coffee Run', timed: true },
    { id: 'scooter-slalom', name: 'E-Scooter Slalom', timed: true },
    { id: 'deck-drop', name: 'Stealth Deck Drop', timed: true },
    { id: 'lombard-trial', name: 'Lombard Hairpin Time Trial', timed: true },
    { id: 'zero-disengagement', name: 'Zero-Disengagement Demo Run', timed: true },
    { id: 'twin-peaks-drift', name: 'Twin Peaks Sunset Drift', timed: true },
    { id: 'ferry-dash', name: 'Embarcadero Ferry Dash', timed: true }
  ];
  // Prompts that only need E. Anything unknown is left alone.
  const prompts = {
    attendance: ['Send to Devin', 'Confirm'],
    burrito: ['Call burrito'],
    chairs: ['Skip briefing'],
    tip: [],
    routine: ['Start chiller', 'Blend breakfast', 'Open wardrobe', 'Wear and grab the bag', 'Get in', 'Skip ride',
      'Exit on the curb side', 'Give Joy her shoes', 'Scan membership', 'Start climbing'],
    exit: ['Hand over agreement', 'Commit', 'Post'],
    theft: ['Take photo', 'Check the car', 'Lock & play sound', 'Open backpack', 'Reconnect']
  };
  const text = hud => (hud?.hudLines || []).join(' ').replace(/\s+/g, ' ');
  function prompted(lines, label) {
    return lines.includes('E ' + label) || lines.includes('E') && lines.includes(label);
  }
  function identify(hud) {
    if (!hud || hud.menuOpen || StoryMoves.state(hud).number) return;
    const lines = hud.hudLines;
    // These jobs open on a screen that hides the title.
    if (lines.includes('workplace / attendance.ts')) return 'attendance';
    if (lines.includes('South Park Book Swap')) return 'exit';
    return Object.keys(characters).find(id => characters[id].titles.some(title => lines.includes(title)));
  }
  // Walk to the single distance marker. Sidestep, wider each time, when it stops getting closer.
  function follow(hud, memory, now, sprintFrom = 0) {
    const marker = hud.markers?.find(m => Number.isFinite(m.dist) && Number.isFinite(m.offsetX));
    if (!marker) return [];
    const nav = memory.nav ||= {};
    if (nav.best === undefined || marker.dist < nav.best || marker.dist > nav.best + 25) {
      nav.best = marker.dist;
      nav.at = now;
    }
    if (nav.detour !== undefined) {
      const elapsed = now - nav.detour, side = 500 + 400 * (nav.tries - 1);
      if (elapsed < side) return [nav.tries % 2 ? 'D' : 'A'];
      if (elapsed < side + 900) return ['W'];
      nav.detour = undefined;
      nav.best = marker.dist;
      nav.at = now;
    }
    if (Math.abs(marker.offsetX) <= 135 && now - nav.at > 1800) {
      nav.detour = now;
      nav.tries = Math.min(6, (nav.tries || 0) + 1);
      return [];
    }
    const keys = [];
    if (Math.abs(marker.offsetX) > 65) keys.push(marker.offsetX < 0 ? 'I' : 'O');
    if (Math.abs(marker.offsetX) <= 135) {
      if (marker.dist >= sprintFrom) keys.push('Shift');
      keys.push('W');
    }
    // Far from the target, keep running while the camera comes round instead of turning on the spot.
    else if (marker.dist >= Math.max(4, sprintFrom) && memory.brisk) {
      keys.push('Shift', marker.offsetX < 0 ? 'A' : 'D');
      if (Math.abs(marker.offsetX) < 520) keys.push('W');
    }
    return keys;
  }
  // The five rows of office gear alternate sides, so weave just past the middle and straighten for the ramp.
  const rows = [30, 63, 97, 132, 167];
  function chair(radar, memory, now) {
    if (!radar || !memory.origin) return [];
    const { x, z, yaw } = radar;
    const dx = x - memory.origin.x, dz = z - memory.origin.z;
    const at = dx * Math.sin(yaw) - dz * Math.cos(yaw);
    const side = -1.74 + dx * Math.cos(yaw) + dz * Math.sin(yaw);
    const last = memory.chair;
    const drift = last && now > last.now ? (side - last.side) * 1000 / (now - last.now) : 0;
    memory.chair = { side, now, drift: last ? (last.drift + drift) / 2 : 0 };
    const row = rows.findIndex(r => at < r + 1.4);
    const target = row < 0 ? 0 : row % 2 ? -1.1 : 1.1;
    const error = target - (side + memory.chair.drift * .14);
    return Math.abs(error) < .16 ? [] : [error > 0 ? 'D' : 'A'];
  }
  // The checkout button swings like a pendulum. Press as it crosses the middle, when it is green.
  const swings = [2.16, 2.92, 3.68];
  function checkout(lines, memory, now) {
    const line = lines.map(l => l.match(/^(?:E )?(?:No tip|Yes, I.m sure|Decline equity) · ([123]) \/ 3$/)?.[1]).find(Boolean);
    if (!line || !lines.some(l => l === 'E' || l.startsWith('E '))) { memory.stage = undefined; return; }
    if (memory.stage !== line) {
      memory.stage = line;
      memory.seen = now;
      memory.pressed = undefined;
    }
    if (memory.pressed !== undefined && now - memory.pressed < 700) return;
    const middle = Math.PI / 2 / swings[line - 1] * 1000;
    const elapsed = now - memory.seen + 35;
    const cycle = Math.max(0, Math.round((elapsed / middle - 1) / 2));
    if (Math.abs(elapsed - middle * (1 + 2 * cycle)) > 65) return;
    memory.pressed = now;
    return true;
  }
  // Returns { keys } to hold, { tap } to press in order, { reach } for the climbing gauge, or { fail }.
  function step(id, hud, memory, now) {
    const lines = hud.hudLines.map(l => l.replace(/\s+/g, ' ').trim());
    const all = lines.join(' ');
    if (/\bMISSION FAILED\b/.test(all)) return { fail: true };
    if (lines.some(l => /^(?:E )?Retry (?:mission|chase)$/.test(l))) return { fail: true };
    const quiet = now < (memory.quietUntil || 0);
    // First Check: a clear line through South Park, past the wall, the benches and the people.
    if (id === 'exit' && hud.radar && /Run through the pages|Bring all three pages back/.test(all) && !prompted(lines, 'Hand over agreement')) {
      const back = /Bring all/.test(all);
      if (memory.back !== back) Object.assign(memory, { back, leg: undefined, seen: undefined, spot: undefined });
      return { keys: runAlong(hud.radar, back ? parkBack : parkOut, memory, now) };
    }
    const tap = (keys, wait = 350) => {
      if (quiet) return { keys: [] };
      memory.quietUntil = now + wait;
      memory.nav = undefined;
      return { tap: keys };
    };
    if (id === 'attendance' && lines.includes('VERIFIED')) return tap(['E'], 500);
    if (id === 'burrito') {
      if (lines.includes('STOP THE CART')) return { keys: ['E'] };
      if (lines.includes('FREEZE')) {
        // The warning comes well before the scan, and only the scan can see us. Run on, then stop in time.
        memory.warned ??= now;
        memory.nav = undefined;
        return { keys: now - memory.warned < 420 ? ['Shift', 'W'] : [] };
      }
      memory.warned = undefined;
      if (/\bSPRINT\b|SPOTTED \/ RUN/.test(all)) return { keys: follow(hud, memory, now) };
    }
    if (id === 'chairs') {
      if (prompted(lines, 'Push off')) {
        if (!hud.radar) return { keys: [] };
        memory.origin = { x: hud.radar.x, z: hud.radar.z };
        memory.chair = undefined;
        return tap(['E']);
      }
      if (/\d+ MPH\b|PERFORMANCE REVIEW/.test(all)) return { keys: chair(hud.radar, memory, now) };
    }
    if (id === 'tip') return checkout(lines, memory, now) ? { tap: ['E'] } : { keys: [] };
    if (id === 'routine' && prompted(lines, 'Reach')) return { reach: true };
    // The agreement is in the third stack; the list starts on the second.
    if (id === 'exit' && prompted(lines, 'Check bookmark')) return tap(['D', 'E'], 1500);
    // PROD is the first laptop; the list starts on the second.
    if (id === 'theft' && prompted(lines, 'Pick up laptop')) return tap(['A', 'E'], 1500);
    if (prompts[id].some(label => prompted(lines, label))) return tap(['E']);
    if (quiet) return { keys: [] };
    if (id === 'theft' && /Follow the signal to your backpack/.test(all)) {
      // The camera already faces the signal. Its distance is on the card, not over the target.
      const dist = Number(all.match(/PROD (\d+) m\b/)?.[1] ?? NaN);
      if (!Number.isFinite(dist)) return { keys: ['W'] };
      return { keys: follow({ markers: [{ dist, offsetX: 0 }] }, memory, now, 5) };
    }
    memory.brisk = id === 'routine';
    return { keys: follow(hud, memory, now, id === 'routine' ? 5 : 0) };
  }
  function finished(id, hud) {
    const lines = text(hud);
    return /\bMISSION COMPLETE\b/.test(lines) && characters[id].done.test(lines);
  }
  return { all, characters, identify, step, finished, follow, chair, checkout, text };
})();

async function playCharacterJob(run, id, retries = 0) {
  const { name } = SideJobs.characters[id];
  const held = new Set();
  let memory = {}, missing = 0;
  const sync = async keys => {
    for (const key of [...held].reverse()) {
      if (keys.includes(key)) continue;
      await cdpKeyEdge(run, key, false);
      held.delete(key);
    }
    for (const key of keys) {
      if (held.has(key)) continue;
      live(run);
      held.add(key);
      await cdpKeyEdge(run, key, true, keys.includes('Shift') ? 8 : 0);
    }
  };
  log(run, `Playing ${name} locally.`);
  const deadline = Date.now() + 300000;
  try {
    while (Date.now() < deadline) {
      live(run);
      const hud = await page(run, 'game_hud', { radar: true });
      if (hud?.menuOpen) throw new Error(`${name} paused because the map opened. Press Resume in the game and start again.`);
      if (!hud) {
        // Cutscenes can hide the HUD for a moment.
        await sync([]);
        if (++missing > 300) break;
        await delay(50);
        continue;
      }
      missing = 0;
      if (SideJobs.finished(id, hud)) {
        await sync([]);
        log(run, `${name} complete. Confirmed by the game HUD.`, 'answer');
        return;
      }
      if (StoryMoves.state(hud).number) break;
      const move = SideJobs.step(id, hud, memory, Date.now());
      if (move.fail) {
        await sync([]);
        if (retries-- <= 0) throw new Error(`${name} failed. Press E in the game to retry, then start again.`);
        log(run, `${name} failed. Retrying; each failure adds an error.`, 'warning');
        await delay(1500);
        await tapKey(run, 'E');
        memory = {};
        await delay(900);
      } else if (move.tap) {
        await sync([]);
        for (const [i, key] of move.tap.entries()) {
          if (i) await delay(160);
          await tapKey(run, key);
        }
      } else if (move.reach) {
        await sync([]);
        if (await waitForGreen(run, 'E')) {
          await cdpKeyEdge(run, 'E', true);
          await cdpKeyEdge(run, 'E', false);
          await delay(450);
        }
      } else await sync(move.keys);
      await delay(25);
    }
    throw new Error(`${name} stopped without a confirmed finish.`);
  } finally {
    for (const key of [...held].reverse()) await cdpKeyEdge(run, key, false).catch(() => {});
  }
}

// Plays whichever supported job is already open in the game.
async function playSideJob(run, retries = 0, wait = 12000) {
  const end = Date.now() + wait;
  do {
    live(run);
    const hud = await page(run, 'game_hud', { radar: true });
    if (hud && !hud.menuOpen) {
      if (TimedRuns.course(hud) || kimBooking(hud)) return playTimedRun(run);
      const id = SideJobs.identify(hud);
      if (id) return playCharacterJob(run, id, retries);
    }
    await delay(120);
  } while (Date.now() < end);
  throw new Error('No supported side job is open. Fast travel to one on the map, then try again.');
}

// Runs in the page. Uses the game's own map, like a player clicking through it.
function mapJob(id, action) {
  const visible = e => e && e.checkVisibility({ visibilityProperty: true, opacityProperty: true });
  const finish = document.querySelector('#finish');
  if (visible(finish)) {
    [...finish.querySelectorAll('button')].filter(visible).find(b => b.textContent.trim() === 'Free roam')?.click();
    return 'closed';
  }
  const search = document.querySelector('#search');
  if (!visible(search)) return 'closed';
  const row = [...document.querySelectorAll('#stops button')].find(b => b.dataset.id === id);
  if (!row) return 'missing';
  if (row.closest('details')?.dataset.section === 'done') return 'finished';
  if (action === 'select') {
    row.click();
    return 'selected';
  }
  const travel = document.querySelector('[data-action=travel]');
  if (!visible(travel) || travel.disabled) return 'unavailable';
  travel.click();
  return 'travelling';
}

async function travelToJob(run, job) {
  const ask = async action => {
    live(run);
    const [result] = await chrome.scripting.executeScript({
      target: { tabId: run.tabId, frameIds: [0] }, func: mapJob, args: [job.id, action]
    });
    return result?.result;
  };
  let state = await ask('select');
  for (let i = 0; state === 'closed' && i < 8; i++) {
    if (i % 4 === 0) await cdpHoldKeys(run, 'M', 100);
    await delay(500);
    state = await ask('select');
  }
  if (state !== 'selected') return state;
  await delay(350);
  return ask('travel');
}

async function playAllSideJobs(run) {
  const results = [];
  for (const job of SideJobs.all) {
    live(run);
    let note = '';
    for (let attempt = 1; attempt <= 3; attempt++) {
      const state = await travelToJob(run, job);
      if (state === 'finished') { note = 'already finished'; break; }
      if (state !== 'travelling') { note = 'not available on the map (' + state + ')'; break; }
      await delay(2500);
      try {
        await playSideJob(run, 2, job.timed ? 9000 : 90000);
        note = 'done';
        break;
      } catch (error) {
        live(run);
        // A timed run that already counted has no "E · Start" screen.
        if (job.timed && /No supported side job/.test(error.message)) { note = 'not at its start screen; it may already be counted'; break; }
        note = 'stopped: ' + error.message;
        log(run, `${job.name}: attempt ${attempt} of 3 did not finish. ${error.message}`, 'warning');
      }
    }
    results.push(`${job.name}: ${note}`);
    log(run, `${job.name}: ${note}`);
    await delay(6000);
  }
  const done = results.filter(r => /: (?:done|already)/.test(r)).length;
  log(run, `Side jobs finished or already counted: ${done} of ${results.length}. Check "side jobs" under Career for the official count.\n` + results.join('\n'), 'answer');
}
