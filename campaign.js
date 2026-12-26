// Return Offer main missions. One steady loop reads the screen and holds or taps keys; nothing depends on exact step order.
const Campaign = (() => {
  const last = lines => lines.at(-1) || '';
  const has = lines => lines.includes('E');
  // Timed key sequences. Each step waits for its cue on screen.
  const photos = [
    [/0\/3/, 'W', 480], [/Raise camera/, 'E', 100], [/IN FRAME.*Take photo/, 'E', 100],
    [/1\/3.*Yesterday.*Sent twice/, 'D', 1500], [/1\/3/, 'W', 400], [/Raise camera/, 'E', 100], [/IN FRAME.*Take photo/, 'E', 100],
    [/2\/3.*Yesterday/, 'D', 600], [/2\/3/, 'W', 122], [/Raise camera/, 'E', 100], [/IN FRAME.*Take photo/, 'E', 100]
  ];
  function termSheet(text, lines, m, now) {
    const lawyer = text.includes('A lawyer stopped you');
    const part = text.includes('Pick one thing to add') ? 'folder' :
      /Show what you added|Run the (?:Series B|Apex) bid/.test(text) ? 'compare' :
      text.includes('Compare both deals, then meet Mei') ? 'mei' :
      text.includes('Sign one before they both leave') ? 'close' : lawyer ? m.part : undefined;
    if (!part) return;
    // The lawyers walk on their own clock. Leaving a moment later puts both of them on the near side when we pass.
    if (part === 'folder' && !m.part) {
      m.wait ??= now + 900;
      if (now < m.wait) return [];
    }
    if (part !== m.part) Object.assign(m, { part, at: now, bid: undefined, dodge: 0 });
    const t = now - m.at;
    const prompt = lines[lines.indexOf('E') + 1];
    if (has(lines) && { folder: /^Pay the team today$/, compare: /^(?:Show Apex your terms|Ask .+ for more)$/,
      mei: /^Take final papers$/, close: /^Sign Series B$/ }[part].test(prompt)) {
      m.tap = !m.tap;
      return m.tap ? ['E'] : [];
    }
    m.tap = false;
    if (part === 'folder') return t < 850 ? ['W', 'D'] : ['D'];
    if (part === 'mei') return t < 1200 ? ['W', 'A'] : t < 3000 ? ['W', 'D'] : ['W', 'A'];
    if (part === 'compare') {
      const bid = /Run the Apex bid/.test(text) ? 'A' : /Run the Series B bid/.test(text) ? 'D' : undefined;
      if (bid && bid !== m.bid) { m.bid = bid; m.bidAt = t; }
      if (lawyer) return [];
      if (!m.bid) return ['D'];
      const since = t - m.bidAt;
      return since < 290 ? ['Shift', 'W'] : since < 630 ? ['Shift', 'W', m.bid] : ['Shift', m.bid];
    }
    if (lawyer && t >= m.dodge) m.dodge = t + 330;
    return t < 620 ? ['Shift', 'A', 'W'] : t < m.dodge ? ['Shift', 'A', 'S'] : ['Shift', 'A'];
  }
  // Decides the next input for one frame. Returns { keys }, { tap }, { hold: [[key, ms]] }, { table }, { green } or { route }.
  function step(n, hud, m, now) {
    const lines = hud.hudLines.map(l => l.replace(/\s+/g, ' ').trim());
    const text = lines.join(' ');
    const basic = () => {
      if (has(lines)) {
        // The same prompt needs a moment to clear. A new one can be answered at once.
        const prompt = lines[lines.indexOf('E') + 1] || '';
        if (now < (m.quiet || 0) && (prompt === m.asked || now < m.quiet - 230)) return { keys: [] };
        m.quiet = now + 350;
        m.asked = prompt;
        m.nav = undefined;
        return { tap: 'E' };
      }
      m.brisk = true;
      return { keys: SideJobs.follow(hud, m, now) };
    };
    const known = () => {
      const keys = storyKeys(lines, m);
      return keys ? { keys } : basic();
    };
    switch (n) {
      case 1: return runLocalhost(hud, m, now);
      case 2: return /pointer hits green/.test(text) ? { green: true } : basic();
      case 3: {
        const keys = has(lines) ? undefined : Sprint.racks(text, hud, m, now);
        return keys ? { keys } : known();
      }
      case 4: return /Label the subject/.test(text) && has(lines) ? { route: 'choice' } : basic();
      case 5:
        if (/Hold Space to stop/i.test(text)) return { keys: ['Space'] };
        if (/W to drive\. Stop in the green box/i.test(text)) return { keys: ['W'] };
        return basic();
      case 6:
        if (/Catch 15T of weights/.test(text)) return { route: 'catch' };
        if (/Walk to the yellow plug to grab/.test(text)) return { route: 'cable' };
        if (/Pull the cable to relay/.test(text)) return { route: 'cable' };
        if (/Sneak to the photo/.test(text)) {
          // The first look is only a demonstration, and the eye needs about a second to wake. Use most of that time.
          if (/It saw you move/.test(text)) { m.careful = true; return { keys: [] }; }
          if (lines.includes('GO')) { m.slept = true; m.opened = undefined; return { keys: ['W'] }; }
          if (!m.slept) return { keys: ['W'] };
          m.opened ??= now;
          return { keys: !m.careful && now - m.opened < 450 ? ['W'] : [] };
        }
        return known();
      case 7:
        if (/arrows to drive\. Dodge/.test(text)) {
          const at = parseInt(lines.find(l => /^\d+ m$/.test(l)));
          return { keys: !Number.isFinite(at) || /Collision/.test(text) ? [] : ['W', at > 49 ? 'A' : 'D'] };
        }
        if (lines.some(l => /^E (?:Send to Devin|Confirm)$/.test(l))) {
          if (now < (m.quiet || 0)) return { keys: [] };
          m.quiet = now + 350;
          return { tap: 'E' };
        }
        return basic();
      case 8:
        // Toni is still talking. Waiting beside the mic is free; walking about is not.
        if (/Take the guest mic/.test(text) && !has(lines) && hud.markers?.[0]?.dist <= 1) { m.nav = undefined; return { keys: [] }; }
        return known();
      case 9:
        if (lines.includes('SEAT') && (lines.includes('TEST') || lines.includes('LIVE'))) {
          const live = lines.includes('LIVE');
          return { seats: live ? 'WDSASA' : 'DS', tag: live ? 'LIVE' : 'TEST' };
        }
        if (/FOMO ROUND [1-4] \/ 4/.test(text)) return pitchBid({ ...hud, hudLines: lines }) ? { route: 'bid' } : { keys: [] };
        return basic();
      case 10:
        // A short step left puts the first two bots within reach together, so one run pushes both in.
        if (text.includes('0 / 3 muted') && !m.first) { m.first = true; return { hold: [['Shift,W,A', 170], ['Shift,W', 1330]], pause: 0, during: /[01] \/ 3 muted/ }; }
        if (text.includes('1 / 3 muted') && !m.second) { m.second = true; return { hold: [['Shift,S', 1660], ['A', 500], ['Shift,W', 1850]], pause: 60, during: /1 \/ 3 muted/ }; }
        if (text.includes('STEP ASIDE')) { m.right = !m.right; return { hold: [[m.right ? 'D' : 'A', 640]], after: 450 }; }
        if (text.includes('STAND IN THE DOORWAY')) return { hold: [[m.right ? 'A' : 'D', 270]] };
        return /\d \/ 3 muted/.test(text) ? { keys: [] } : basic();
      case 11: return Sprint.launch(text, m, now) || known();
      case 12: return /Rush \d|Send backup|Hire for (?:the longest|one more)|Everyone served/.test(text) ? Sprint.board(lines, m, now) : basic();
      case 14:
        if (/Photograph the causes . 0\/3.*Yesterday/.test(text) && !m.table) { m.table = true; return { table: photos }; }
        return /Photograph the causes/.test(text) ? { keys: [] } : basic();
      case 15: {
        if (/Beat the second dispatch/.test(text)) return { keys: [] };
        const keys = Sprint.pilot(text, hud, m, now);
        return keys ? { keys } : basic();
      }
      case 16: {
        const phones = /Bank 30 days|BANK 30 DAYS|ON THE LINE|earned 30 days|TO RUN|INVOICE \+/.test(text);
        // Moving while Toni finishes adds a three second countdown, so stand still until the game is waiting for us.
        if (/clock starts when you move/.test(text)) {
          m.ready ??= now;
          return { keys: now - m.ready < 90 ? [] : ['Shift', 'D'] };
        }
        // Back to the desk: sprint most of the way, then walk into the ring.
        if (/earned 30 days/.test(text) && !has(lines)) {
          m.back ??= now;
          return { keys: now - m.back < 330 ? ['Shift', 'A'] : ['A'] };
        }
        return phones && !(/Run the support phones/.test(text) && hud.markers?.length) ? known() : basic();
      }
      case 17: return /\d \/ 2 SLOTS/.test(text) ? { keys: Sprint.drone(text, m, now) } : basic();
      case 18: return /Run to Dispatch|Pick how to cover|Month \d of 3/.test(text) ? Sprint.runway(lines, m, now) : known();
      case 20: return /PRIVATE PREVIEW|COPY TRAIL/.test(text) ? { route: 'audit' } : basic();
      case 21: return (!m.byKeys && Sprint.room(text, lines, m, now)) || known();
      case 22: {
        const keys = shuttleKeys({ ...hud, hudLines: lines });
        const turn = text.match(/TURN (LEFT|RIGHT) TO (?:DEV|KIM|TONI)/i)?.[1].toUpperCase();
        if (!turn) m.turnAt = undefined;
        else if (keys?.length) {
          // Already run toward the next person while the camera comes round. The third one is straight behind.
          m.turnAt ??= now;
          const side = turn === 'LEFT' ? 'A' : 'D', back = /2 \/ 3 safe/.test(text), t = now - m.turnAt + (back ? 0 : 800);
          keys.push('Shift', ...(t < 200 ? ['S'] : t < 600 ? ['S', side] : t < 1000 ? [side] : ['W', side]));
        }
        if (keys) return { keys };
        return /ACQUI-HIRE RUMOR/.test(text) && !/Skip intro/.test(text) && /safe/.test(text) ? { keys: [] } : basic();
      }
      case 23: {
        const keys = /Shot \d\/4/.test(text) ? Sprint.keynote(lines, m, now) : undefined;
        return keys ? { keys } : known();
      }
      case 24: {
        const keys = termSheet(text, lines, m, now);
        return keys ? { keys } : lines.includes('TERM SHEET WAR') && !has(lines) && !hud.markers?.length ? { keys: [] } : basic();
      }
      case 25: return text.includes('Dance for Asha') ? { keys: lines.includes('Dance now') ? ['E'] : [] } : basic();
      default: return known();
    }
  }
  return { step };
})();

async function playCampaign(run) {
  const held = new Set();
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
  const read = () => page(run, 'game_hud', { radar: true });
  const words = hud => (hud?.hudLines || []).join(' ').replace(/\s+/g, ' ');
  const number = hud => StoryMoves.state(hud).number;
  const through = run.storyThrough || run.storyMission;
  let mission = 0, memory = {}, retries = 0, pausedAt, quietSince = Date.now(), lastText = '', completed = 0;
  try {
    while (true) {
      live(run);
      const hud = await read();
      const text = words(hud);
      const now = Date.now();
      if (text !== lastText) { lastText = text; quietSince = now; }
      if (now - quietSince > 120000) throw new Error(`Nothing changed on screen for two minutes in mission #${mission || run.storyMission}. Paused.`);
      // The finish screen has a Free roam button, so it can look like the pause menu. Check it first.
      if (/25\/25 · CAMPAIGN COMPLETE/i.test(text)) {
        await sync([]);
        post(run, { type: 'story', number: 25, complete: true });
        log(run, 'Mission #25 complete. The campaign is finished.', 'answer');
        return;
      }
      if (hud?.menuOpen) {
        // The game opens its map when the tab loses focus.
        await sync([]);
        pausedAt ??= now;
        if (now - pausedAt > 1500) {
          await chrome.scripting.executeScript({ target: { tabId: run.tabId, frameIds: [0] },
            func: () => document.querySelector('[data-action=close]')?.click() });
          pausedAt = undefined;
          await delay(600);
        }
        await delay(150);
        continue;
      }
      pausedAt = undefined;
      if (/\bMISSION FAILED\b/.test(text)) {
        await sync([]);
        if (++retries > 3) throw new Error(`Mission #${mission} failed too many times. Paused.`);
        log(run, `Mission #${mission} failed. Retry ${retries} of 3; each failure adds an error.`, 'warning');
        await delay(1500);
        await cdpHoldKeys(run, 'E', 100);
        memory = {};
        await delay(900);
        continue;
      }
      if (/\bMISSION COMPLETE\b/.test(text)) {
        await sync([]);
        if (mission && completed !== mission) {
          completed = mission;
          post(run, { type: 'story', number: mission, complete: true });
          log(run, `Mission #${mission} complete. Confirmed by the game HUD.`, 'answer');
          if (mission >= through) return;
          post(run, { type: 'story_transition', number: mission + 1 });
        }
        await delay(1300);
        await cdpHoldKeys(run, 'Enter', 100);
        // The next mission's clock runs as soon as it opens, so carry on the moment this screen is gone.
        for (const until = Date.now() + 1500; Date.now() < until && /\bMISSION COMPLETE\b/.test(words(await read()));) await delay(30);
        continue;
      }
      const seen = number(hud);
      if (seen && seen !== mission) {
        if (!mission && run.storyAuto) run.storyMission = seen;
        if (!mission && seen !== run.storyMission) throw new Error(`The game is on mission #${seen}. Set Mission # to ${seen} and start again.`);
        if (seen > through) return;
        mission = seen;
        memory = {};
        retries = 0;
        post(run, { type: 'story', number: seen, complete: false });
        log(run, `Playing mission #${seen}.`);
      }
      if (/Follow the route to /.test(text)) {
        await sync([]);
        await cdpHoldKeys(run, 'Enter', 100);
        await delay(3000);
        continue;
      }
      if (!mission) { await delay(150); continue; }
      const move = Campaign.step(mission, hud || { hudLines: [] }, memory, now);
      if (move.keys) {
        await sync(move.keys);
        if (move.look) await mouseLook(run, ...move.look);
      } else {
        await sync([]);
        if (move.tap) await tapKey(run, move.tap);
        else if (move.look) await mouseLook(run, ...move.look);
        else if (move.green) {
          if (await waitForGreen(run, 'E')) await cdpHoldKeys(run, 'E', 100);
          await delay(400);
        } else if (move.hold) {
          for (const [key, ms] of move.hold) {
            if (move.during && !move.during.test(words(await read()))) break;
            await cdpHoldKeys(run, key, ms);
            await delay(move.pause ?? 300);
          }
          await delay(move.after || 0);
        } else if (move.seats) {
          for (const key of move.seats) {
            const lines = (await read())?.hudLines || [];
            if (!lines.includes('SEAT') || !lines.includes(move.tag)) break;
            await tapKey(run, key);
            // The real board remembers moves made while the bots are still sliding.
            await delay(move.tag === 'LIVE' ? 20 : 150);
          }
          await delay(move.tag === 'LIVE' ? 900 : 200);
        } else if (move.table) {
          for (const [cue, key, ms] of move.table) {
            const until = Date.now() + 6000;
            let current = words(await read());
            while (!cue.test(current) && Date.now() < until && !/MISSION (?:FAILED|COMPLETE)/.test(current)) {
              await delay(60);
              current = words(await read());
            }
            if (!cue.test(current)) break;
            if (key === 'E') await tapKey(run, key);
            else await cdpHoldKeys(run, key, ms);
            await delay(key === 'E' ? 60 : 260);
          }
        } else {
          const viewport = await pageViewport(run);
          const job = { ...run, storyMission: mission };
          Object.setPrototypeOf(job, run);
          if (move.route === 'catch') {
            if (memory.vision || await Release.weights(job) === 'stuck') {
              memory.vision = true;
              await WeightCatch.play(job, viewport);
            }
          } else if (move.route === 'cable') {
            if (!Release.inside(Release.place(hud))) await routeStoryCable(job, hud);
            else await Release.cable(job);
          }
          else if (move.route === 'choice') await routeHudChoice(job, { gameHud: hud, viewport });
          else if (move.route === 'bid') await routePitchBids(job, { gameHud: hud, viewport });
          else if (move.route === 'audit') await routeAudit(job);
          await delay(150);
        }
      }
      await delay(25);
    }
  } finally {
    for (const key of [...held].reverse()) await cdpKeyEdge(run, key, false).catch(() => {});
  }
}

// Turns the view or the aim by dragging on the game, the way a player does with the mouse.
// One frame is enough for the game to notice a press.
async function tapKey(run, key, ms = 35) {
  live(run);
  await cdpKeyEdge(run, key, true);
  try { await delay(ms); } finally { await cdpKeyEdge(run, key, false); }
}

async function mouseLook(run, dx, dy) {
  const [w, h] = await pageViewport(run);
  // Stay inside the window; split a long drag into several strokes.
  const strokes = Math.max(1, Math.ceil(Math.max(Math.abs(dx) / (w * .8), Math.abs(dy) / (h * .6))));
  const px = dx / strokes, py = dy / strokes;
  const x = w / 2 - px / 2, y = h * .45 - py / 2;
  const send = (type, x, y, buttons) => cdpSend(run, 'Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons, clickCount: type === 'mouseMoved' ? 0 : 1, pointerType: 'mouse' });
  for (let i = 0; i < strokes; i++) {
    live(run);
    await send('mouseMoved', x, y, 0);
    await send('mousePressed', x, y, 1);
    await send('mouseMoved', x + px, y + py, 1);
    await send('mouseReleased', x + px, y + py, 0);
  }
}

async function pageViewport(run) {
  const [result] = await chrome.scripting.executeScript({ target: { tabId: run.tabId, frameIds: [0] }, func: () => [innerWidth, innerHeight] });
  return result.result;
}
