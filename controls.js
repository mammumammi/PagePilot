// Local feedback loops: only hold keys while the matching HUD is present.
function storyKeys(lines, memory = {}) {
  const text = lines.join(' ');
  if (/· 3\/25\b/.test(text) && text.includes('Hold to throw breaker')) return ['E'];
  if (/· 25\/25\b/.test(text) && text.includes('Dance for Asha')) {
    return lines.includes('Dance now') ? ['E'] : [];
  }
  if (/· 23\/25\b/.test(text) && text.includes('THE KEYNOTE')) {
    const cue = lines.at(-1);
    if (text.includes('Backup rolling')) return [];
    if (text.includes('Shot 2/4') && text.includes('One backup tape')) return ['Space'];
    if (text.includes('Shot 4/4')) return /LET GO|STAY OFF AIR/.test(cue) ? [] : ['E'];
    if (text.includes('Shot 3/4')) {
      if (cue.includes('STEP BACK')) return ['S'];
      if (cue.includes('CIRCLE')) memory.turn = cue.includes('LEFT') ? 'A' : 'D';
      return [memory.turn || 'D'];
    }
    if (text.includes('Shot 1/4')) return cue.includes('TURN LEFT') ? ['A'] : cue.includes('TURN RIGHT') ? ['D'] : [];
  }
  if (/· 21\/25\b/.test(text) && /SERIES A ROOM.*0:\d+/.test(text)) {
    const cue = lines.at(-1);
    if (cue.includes('NUDGE')) return [cue.includes('LEFT') ? 'A' : 'D'];
    memory.side ||= 'LEFT';
    if (cue.startsWith(memory.side)) {
      memory.since ||= Date.now();
      if (!cue.includes('BID') && Date.now() - memory.since < (memory.charged ? 1780 : 2600)) return [];
      memory.since = 0;
      if (memory.side === 'RIGHT') memory.charged = true;
      memory.side = memory.side === 'LEFT' ? 'RIGHT' : 'LEFT';
    }
    return [memory.side === 'LEFT' ? 'A' : 'D'];
  }
  if (/· 19\/25\b/.test(text) && text.includes('THE SECOND SHIFT') && /0:\d+/.test(text)) {
    if (lines.includes('E')) {
      memory.tap = !memory.tap;
      return memory.tap ? ['E'] : [];
    }
    const cue = lines.at(-1);
    const ways = Object.entries({UP:'W', DOWN:'S', LEFT:'A', RIGHT:'D'})
      .filter(([direction]) => cue.includes(direction)).map(([,key]) => key);
    return ways.length ? ['Shift', ...ways] : [];
  }
  if (/· 18\/25\b/.test(text) && /LEFT TO|RIGHT TO/.test(lines.at(-1) || '')) {
    const cue = lines.at(-1);
    if (cue.includes('TO SUPPORT')) return [];
    return cue.includes('LEFT TO') ? ['A'] : ['D'];
  }
  if (/· 18\/25\b/.test(text) && text.includes('Your hire runs Support')) return [];
  if (/· 18\/25\b/.test(text) && /Run to Dispatch\. Stand there to serve the crew\./.test(text)) return ['A'];
  if (/· 16\/25\b/.test(text) && /THE RENEWAL|Bank 30 days|ON THE LINE|earned 30 days/.test(text)) {
    if (/Bank 30 days/.test(text) && lines.includes('E')) return ['E'];
    if (/earned 30 days/.test(text)) return ['A'];
    return /ON THE LINE/.test(text) ? [] : ['Shift', 'D'];
  }
  if (/· 15\/25\b/.test(text) && text.includes('Walk forward alongside Kim')) return ['E', 'W'];
  if (/· 13\/25\b/.test(text) && text.includes('EVERYTHING IS FINE')) {
    if (/Feed stopped/.test(text)) return lines.includes('E') ? ['E', 'A'] : ['D'];
    // Rolling back at once fits before the first jam, and the game only offers the switch while it does.
    if (/Too late|Jammed|Wait for the next gap|Printing!/.test(text)) return [];
    return lines.includes('E') && /Hold and move left/.test(text) ? ['E', 'A'] : ['D'];
  }
  if (/[012] \/ 3 landed/.test(text)) {
    if (/On target\. Launch!/.test(text)) return ['E'];
    if (/Pull back to reach/.test(text)) return ['S'];
    if (/Too far\. Ease/.test(text)) return ['W'];
    if (/Steer the ring/.test(text) && !memory.aimed) {
      memory.aimed = true;
      memory.aimUntil = Date.now() + 480;
    }
    return Date.now() < memory.aimUntil && /Steer the ring/.test(text) ? ['D'] : [];
  }
  if (/· 8\/25\b/.test(text) && lines.some(l => /^(PRACTICE|ON AIR|GET SET)$/.test(l))) {
    return lines.some(l => l.includes('SWING LEFT')) ? ['A'] :
      lines.some(l => l.includes('SWING RIGHT')) ? ['D'] : [];
  }
  if (/· 6\/25\b/.test(text) && text.includes('Remove the CEO from payroll')) {
    if (!memory.pickedRollback) {
      memory.pickedRollback = true;
      memory.rollbackAt = Date.now();
      return ['D'];
    }
    if (Date.now() - memory.rollbackAt < 700) return [];
    return lines.includes('E') ? ['E'] : [];
  }
  if (/· 6\/25\b/.test(text) && /Sneak to the photo|Photograph the model/.test(text)) {
    if (lines.includes('CHEATING') && lines.includes('E')) return ['E'];
    return lines.includes('GO') ? ['W'] : [];
  }
}

function cablePhase(hud) {
  if (StoryMoves.blocked(hud) || StoryMoves.state(hud).number !== 6) return;
  const text = hud.hudLines.join(' ');
  if (/Relays online|Review the model output|Remove the CEO from payroll/.test(text)) return 'cleared';
  if (/Walk to the yellow plug to grab/.test(text)) return 'plug';
  return text.match(/Pull the cable to relay ([123])\./)?.[1];
}

async function routeStoryCable(run, initialHud) {
  if (cablePhase(initialHud) !== 'plug') return 'stuck';
  let phase = 'plug';
  const legs = [
    [['W'], 1750, ['plug', '1', '2'], '2'],
    [['S', 'A'], 875, ['2', '3']],
    [['S'], 330, ['2', '3'], '3', 250],
    [['S'], 1050, ['3']],
    [['D'], 1050, ['3']],
    [['W'], 1050, ['3', 'cleared'], 'cleared']
  ];
  for (const [keys, duration, allowed, expected, grace = 0] of legs) {
    const held = [];
    try {
      if (!allowed.includes(phase)) return 'stuck';
      live(run);
      for (const key of keys) {
        held.push(key);
        await cdpKeyEdge(run, key, true);
      }
      const end = Date.now() + duration;
      const deadline = end + grace;
      do {
        live(run);
        phase = cablePhase(await page(run, 'game_hud'));
        if (!allowed.includes(phase)) return 'stuck';
        if (phase === 'cleared') return 'cleared';
        if (Date.now() >= end && phase === expected) break;
        if (Date.now() < deadline) await delay(15);
      } while (Date.now() < deadline);
    } finally {
      for (const key of held) await cdpKeyEdge(run, key, false).catch(() => {});
    }
    if (expected && phase !== expected) return 'stuck';
  }
  return 'stuck';
}

function paidPilotPhase(hud) {
  const story = StoryMoves.state(hud);
  if (StoryMoves.blocked(hud) || story.number !== 15) return;
  if (story.complete) return 'paid';
  const text = hud.hudLines.join(' ');
  if (/Beat the second dispatch to Carmen/.test(text)) return 'signed';
  if (!/Sprint to Carmen before #204 ships/.test(text) || hud.markers?.length !== 1 ||
      !Number.isFinite(hud.markers[0].dist)) return;
  return /CLEAR\s*\/\s*CATCH CARMEN/.test(text) ? 'clear' : 'sprint';
}

async function routePaidPilot(run, initialHud) {
  let phase = paidPilotPhase(initialHud);
  const read = async () => {
    live(run);
    return paidPilotPhase(await page(run, 'game_hud'));
  };
  const end = Date.now() + 2000;
  while (phase === 'signed' && Date.now() < end) {
    await delay(25);
    phase = await read();
  }
  if (phase === 'sprint') {
    await cdpHoldKeys(run, 'D,Shift', 475);
    phase = await read();
    if (phase === 'sprint') {
      const held = [];
      try {
        for (const key of ['Shift', 'W']) {
          held.push(key);
          await cdpKeyEdge(run, key, true, 8);
        }
        const deadline = Date.now() + 4500;
        while (phase === 'sprint' && Date.now() < deadline) {
          await delay(45);
          phase = await read();
        }
      } finally {
        for (const key of held.reverse()) await cdpKeyEdge(run, key, false).catch(() => {});
      }
    }
  }
  if (phase === 'clear') {
    await cdpApproachMarker(run, { max_ms: 3500, stop_distance_m: 1, interact_key: 'E' });
    phase = await read();
  }
  return phase === 'paid' ? 'cleared' : 'stuck';
}

function termSheetPhase(hud) {
  if (StoryMoves.blocked(hud)) return;
  const story = StoryMoves.state(hud);
  if (story.complete && (!story.number || story.number === 24)) return 'complete';
  if (story.number !== 24 || !hud.hudLines.includes('TERM SHEET WAR')) return;
  const text = hud.hudLines.join(' ');
  if (text.includes('Pick one thing to add')) return 'folder';
  if (/Show what you added|Run the (?:Series B|Apex) bid/.test(text)) return 'compare';
  if (text.includes('Compare both deals, then meet Mei')) return 'mei';
  if (text.includes('Sign one before they both leave')) return 'close';
  if (text.includes('A lawyer stopped you')) return 'lawyer';
}

async function routeTermSheet(run, hud) {
  const start = termSheetPhase(hud);
  if (!start || start === 'complete') return 'stuck';
  const held = new Set();
  const set = async keys => {
    for (const key of [...held].reverse()) {
      if (keys.includes(key)) continue;
      await cdpKeyEdge(run, key, false);
      held.delete(key);
    }
    for (const key of keys) {
      if (held.has(key)) continue;
      held.add(key);
      await cdpKeyEdge(run, key, true, keys.includes('Shift') ? 8 : 0);
    }
  };
  const next = { folder: 'compare', compare: 'mei', mei: 'close', close: 'complete' }[start];
  const begin = Date.now();
  const budget = { folder: 3000, compare: 18000, mei: 5500, close: 10000 }[start];
  let tapped = false;
  let dodgeUntil = 0;
  let bid;
  let bidStarted;
  let signing = false;
  try {
    while (Date.now() - begin < budget) {
      live(run);
      const phase = termSheetPhase(hud);
      if (phase === next) return 'cleared';
      if (start === 'close' && signing && !StoryMoves.blocked(hud) &&
          StoryMoves.state(hud).number === 24 &&
          !hud.hudLines.includes('TERM SHEET WAR')) {
        if (hud.hudLines.includes('MEI')) return;
        await set([]);
        await delay(100);
        hud = await page(run, 'game_hud');
        continue;
      }
      if (phase !== start && !(phase === 'lawyer' && (start === 'compare' || start === 'close'))) return 'stuck';
      const lines = hud.hudLines;
      const prompt = lines[lines.indexOf('E') + 1];
      const elapsed = Date.now() - begin;
      let keys;
      if (start === 'folder') {
        keys = elapsed < 850 ? ['W', 'D'] : ['D'];
      } else if (start === 'compare') {
        const direction = lines.some(l => l.includes('Run the Apex bid')) ? 'A' :
          lines.some(l => l.includes('Run the Series B bid')) ? 'D' : undefined;
        if (direction && direction !== bid) {
          bid = direction;
          bidStarted = elapsed;
        }
        if (phase === 'lawyer') keys = [];
        else if (!bid) keys = ['D'];
        else if (elapsed - bidStarted < 290) keys = ['Shift', 'W'];
        else if (elapsed - bidStarted < 630) keys = ['Shift', 'W', bid];
        else keys = [bid, 'Shift'];
      } else if (start === 'mei') {
        keys = elapsed < 1200 ? ['W', 'A'] : elapsed < 3000 ? ['W', 'D'] : ['W', 'A'];
      } else {
        if (phase === 'lawyer' && elapsed >= dodgeUntil) dodgeUntil = elapsed + 330;
        keys = elapsed < 620 ? ['Shift', 'A', 'W'] : elapsed < dodgeUntil ? ['Shift', 'A', 'S'] : ['Shift', 'A'];
      }
      const interact = lines.includes('E') && ({
        folder: /^Pay the team today$/,
        compare: /^(?:Show Apex your terms|Ask .+ for more)$/,
        mei: /^Take final papers$/,
        close: /^Sign Series B$/
      }[start]).test(prompt);
      if (interact) {
        if (start === 'close') signing = true;
        await set(tapped ? [] : ['E']);
        tapped = !tapped;
      } else {
        tapped = false;
        await set(keys);
      }
      await delay(55);
      hud = await page(run, 'game_hud');
    }
    return 'stuck';
  } finally {
    for (const key of [...held].reverse()) await cdpKeyEdge(run, key, false).catch(() => {});
  }
}

function localhostPhase(hud) {
  if (StoryMoves.blocked(hud)) return;
  const story = StoryMoves.state(hud);
  if (story.complete && hud.hudLines.includes('Second interview secured.')) return 'done';
  if (story.number !== 1) return;
  const lines = hud.hudLines;
  if (lines.includes('E') && lines.includes('Take laptop')) return 'pickup';
  if (lines.includes('E') && lines.includes('Deliver laptop')) return 'deliver';
  if (lines.some(line => /^Bring the laptop to Priya/.test(line))) return 'return';
  if (lines.some(line => /^Find out if you got the job/.test(line))) return 'done';
}

function localhostReturnKeys(hud, memory, now) {
  const hazard = hud.hudLines.join(' ').match(/(?:RED LANE|PASS BEHIND THE CART)\s*\/\s*GO (LEFT|RIGHT)/);
  if (hazard) {
    const dodge = hazard[1] === 'LEFT' ? 'A' : 'D';
    if (now >= (memory.clearAfter ?? 0) || memory.dodge !== dodge) memory.dodgeAt = now;
    memory.clearAfter = now + 350;
    memory.forwardUntil = now + 1850;
    memory.dodge = dodge;
    memory.progressAt = now;
    memory.detourAt = undefined;
    memory.leavingPickup = false;
    return now - memory.dodgeAt < 350 ? ['Shift', dodge] : ['Shift', dodge, 'W'];
  }
  if (now < memory.clearAfter) return ['Shift', memory.dodge];
  const marker = hud.markers?.length === 1 && hud.markers[0];
  if (!marker || !Number.isFinite(marker.dist) || !Number.isFinite(marker.offsetX)) return [];
  if (memory.leavingPickup) {
    memory.pickupAt ??= now;
    if (now - memory.pickupAt < 700) return ['Shift', 'A'];
    if (now - memory.pickupAt < 10000 && marker.dist > 145) return ['Shift', 'W'];
    memory.leavingPickup = false;
  }
  if (marker.dist < (memory.best ?? Infinity)) {
    memory.best = marker.dist;
    memory.progressAt = now;
  }
  if (now < memory.forwardUntil && Math.abs(marker.offsetX) <= 270) return ['Shift', 'W'];
  if (memory.detourAt !== undefined) {
    const elapsed = now - memory.detourAt;
    if (elapsed < 850) return ['Shift', 'D'];
    if (elapsed < 2550) return ['Shift', 'W'];
    memory.detourAt = undefined;
    memory.best = marker.dist;
    memory.progressAt = now;
  }
  if (marker.dist > 5 && Math.abs(marker.offsetX) <= 135 && now - memory.progressAt >= 1300) {
    memory.detourAt = now;
    return ['Shift', 'D'];
  }
  const keys = Math.abs(marker.offsetX) > 65 ? [marker.offsetX < 0 ? 'I' : 'O'] : [];
  if (Math.abs(marker.offsetX) <= 135) keys.push('Shift', 'W');
  return keys;
}

async function routeLocalhost(run, hud) {
  const deadline = Date.now() + 65000;
  const held = new Set();
  const memory = {};
  let interacting;
  const sync = async keys => {
    for (const key of [...held].reverse()) {
      if (keys.includes(key)) continue;
      await cdpKeyEdge(run, key, false);
      held.delete(key);
    }
    for (const key of keys) {
      if (held.has(key)) continue;
      held.add(key);
      await cdpKeyEdge(run, key, true, keys.includes('Shift') ? 8 : 0);
    }
  };
  try {
    while (Date.now() < deadline) {
      live(run);
      const phase = localhostPhase(hud);
      if (phase === 'done') return;
      if (phase === 'pickup' || phase === 'deliver') {
        await sync([]);
        if (interacting !== phase) {
          interacting = phase;
          memory.interactUntil = Date.now() + 2000;
          memory.leavingPickup = phase === 'pickup';
          await cdpHoldKeys(run, 'E', 80);
        }
      } else if (phase === 'return') {
        interacting = undefined;
        await sync(localhostReturnKeys(hud, memory, Date.now()));
      } else if (!interacting || hud?.menuOpen || /MISSION FAILED|\+\d+\s+ERROR/i.test(hud?.hudLines?.join(' ') || '')) {
        return 'stuck';
      }
      if (interacting && Date.now() >= memory.interactUntil) return 'stuck';
      await delay(45);
      hud = await page(run, 'game_hud');
    }
    return 'stuck';
  } finally {
    for (const key of [...held].reverse()) await cdpKeyEdge(run, key, false).catch(() => {});
  }
}

function shuttleKeys(hud) {
  if (StoryMoves.blocked(hud) || StoryMoves.state(hud).number !== 22 ||
      !hud.hudLines.includes('ACQUI-HIRE RUMOR')) return;
  const target = hud.hudLines.join(' ').match(/\b[012] \/ 3 safe\s*·\s*(Dev|Kim|Toni) leaves next\b/i)?.[1];
  if (!target) return;
  const turn = hud.hudLines.join(' ').match(/TURN (LEFT|RIGHT) TO (DEV|KIM|TONI): HOLD [IO]/i);
  if (turn) return turn[2].toLowerCase() === target.toLowerCase() ? [turn[1].toUpperCase() === 'LEFT' ? 'I' : 'O'] : [];
  const marker = hud.markers?.length === 1 && hud.markers[0];
  if (!marker || !Number.isFinite(marker.offsetX) || !Number.isFinite(marker.dist)) return [];
  const keys = Math.abs(marker.offsetX) > 65 ? [marker.offsetX < 0 ? 'I' : 'O'] : [];
  if (Math.abs(marker.offsetX) <= 135) keys.push('Shift', 'W');
  return keys;
}

async function routeShuttles(run, hud) {
  if (StoryMoves.blocked(hud) || StoryMoves.state(hud).number !== 22) return 'stuck';
  if (hud.hudLines.includes('KIM') && hud.hudLines.includes('Skip intro')) {
    await cdpHoldKeys(run, 'E', 100);
    return;
  }
  const held = new Set();
  const deadline = Date.now() + 50000;
  let lastRescue = false;
  try {
    while (Date.now() < deadline) {
      live(run);
      let keys = shuttleKeys(hud);
      if (keys && hud.hudLines.some(line => /^2 \/ 3 safe\b/.test(line))) lastRescue = true;
      if (!keys && lastRescue && !StoryMoves.blocked(hud) &&
          StoryMoves.state(hud).number === 22 && !hud.hudLines.includes('ACQUI-HIRE RUMOR')) {
        if (hud.hudLines.includes('KIM') && !hud.hudLines.includes('Skip intro')) return;
        keys = [];
      }
      if (!keys) {
        return StoryMoves.state(hud).complete ? 'cleared' : 'stuck';
      }
      for (const key of [...held].reverse()) {
        if (keys.includes(key)) continue;
        await cdpKeyEdge(run, key, false);
        held.delete(key);
      }
      for (const key of keys) {
        if (held.has(key)) continue;
        held.add(key);
        await cdpKeyEdge(run, key, true, keys.includes('Shift') ? 8 : 0);
      }
      await delay(55);
      hud = await page(run, 'game_hud');
    }
    return 'stuck';
  } finally {
    for (const key of [...held].reverse()) await cdpKeyEdge(run, key, false).catch(() => {});
  }
}

function kimBooking(hud) {
  if (StoryMoves.blocked(hud) || StoryMoves.state(hud).number) return false;
  return hud.hudLines.includes('Which table did you book for Kim?');
}

async function bookKimTable(run) {
  const end = Date.now() + 5000;
  let moved = false;
  while (Date.now() < end) {
    live(run);
    const hud = await page(run, 'game_hud', { dinner: true });
    if (!kimBooking(hud)) return false;
    const lines = hud.hudLines;
    const row = lines.indexOf('Kim');
    if (!lines.some(l => /^E\s+Tell Kim$/.test(l)) ||
        row < 0 || lines.slice(row + 1, row + 4).join('|') !== 'Today|Lina|Table 6') return false;
    if (hud.dinnerSelection === 'Table 6') {
      await cdpHoldKeys(run, 'E', 100);
      return true;
    }
    if (!moved && ['Table 4', 'Table 8'].includes(hud.dinnerSelection)) {
      await cdpHoldKeys(run, hud.dinnerSelection === 'Table 4' ? 'D' : 'A', 100);
      moved = true;
    }
    await delay(80);
  }
  return false;
}

async function playTableForTwo(run, hud) {
  const end = Date.now() + 110000;
  let booked = false, approached = false, seated = false, asked = false, sent = false, finished = false;
  while (Date.now() < end) {
    live(run);
    if (hud?.menuOpen || StoryMoves.state(hud).number) break;
    const text = (hud?.hudLines || []).join(' ');
    if (/MISSION FAILED|Retry/.test(text)) break;
    if (StoryMoves.state(hud).complete) {
      if (finished && /Second date on Thursday/.test(text)) {
        log(run, 'Table for Two complete. Confirmed by the game HUD.', 'answer');
        return;
      }
      break;
    }
    if (!booked && kimBooking(hud)) {
      if (!await bookKimTable(run)) throw new Error('Could not verify the highlighted table for Kim.');
      booked = true;
    } else if (!approached && /Meet Kim at table 6/.test(text) && hud.markers?.length) {
      await cdpApproachMarker(run, { max_ms: 12000, stop_distance_m: 1, interact_key: 'E' });
      approached = true;
    } else if (!seated && /Sit down/.test(text) && hud.hudLines.includes('E')) {
      await cdpHoldKeys(run, 'E', 100);
      seated = true;
    } else if ((!asked && /Double-click on two/.test(text)) || (asked && !sent && /Send Kim|Golden Boy/.test(text))) {
      await cdpHoldKeys(run, 'D', 100);
      await delay(100);
      await cdpHoldKeys(run, 'E', 100);
      if (asked) sent = true;
      else asked = true;
    } else if (sent && !finished && /Make Kim/.test(text)) {
      await cdpHoldKeys(run, 'E', 100);
      finished = true;
    }
    await delay(100);
    hud = await page(run, 'game_hud');
  }
  throw new Error('Table for Two stopped without a confirmed finish. No automatic retry.');
}

function cashOffer(line) {
  const money = line.match(/^\$([\d,.]+)([kM])(?: cash|\s*[−-]\s*\$([\d,.]+)([kM]) fee)$/i);
  if (!money) {
    // "$5M of vibes", "$3M in exposure" and similar offers contain no cash.
    if (/^\$[\d,.]+[kM]\b/.test(line) && !/cash|fee/i.test(line)) return 0;
    return /\bin exposure$/i.test(line) ? 0 : undefined;
  }
  const amount = (value, unit) => Number(value.replace(/,/g, '')) * (unit.toLowerCase() === 'm' ? 1e6 : 1e3);
  return amount(money[1], money[2]) - (money[3] ? amount(money[3], money[4]) : 0);
}

function pitchBid(hud) {
  if (StoryMoves.blocked(hud) || StoryMoves.state(hud).number !== 9) return;
  const lines = hud.hudLines;
  const round = Number(lines.find(l => /^FOMO ROUND\b/.test(l))?.match(/([1-4]) \/ 4$/)?.[1]);
  const goal = lines.indexOf('Take the most cash after fees.');
  if (!round || goal < 0 || !lines.includes('E') || !lines.some(l => /^Take offer\b/.test(l))) return;
  const offers = lines.slice(goal + 1, goal + 3).map(cashOffer);
  if (offers.length !== 2 || !offers.every(Number.isFinite)) return;
  return { round, best: Number(offers[1] > offers[0]), labels: lines.slice(goal + 1, goal + 3) };
}

function highlightedOffer(data, width, height) {
  const counts = [0, 0];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 4;
    if (Math.abs(data[i] - 137) <= 12 && Math.abs(data[i + 1] - 245) <= 12 &&
        Math.abs(data[i + 2] - 199) <= 12) counts[Number(x >= width / 2)]++;
  }
  const side = Number(counts[1] > counts[0]);
  if (counts[side] > width * height * .08 && counts[1 - side] < counts[side] * .2) return side;
}

async function hudChoiceSelection(run, viewport, labels) {
  if (labels) {
    const selected = (await page(run, 'game_hud', { choices: labels }))?.choiceSelection;
    if (selected === 0 || selected === 1) return selected;
  }
  const [width, height] = viewport || [];
  if (!(width > 0 && height > 0)) return;
  const shot = await cdpSend(run, 'Page.captureScreenshot', { format: 'png',
    clip: { x: width * .27, y: height * .80, width: width * .46, height: height * .08, scale: Math.min(1, 480 / width) } });
  if (!shot?.data) return;
  const bitmap = await createImageBitmap(await (await fetch('data:image/png;base64,' + shot.data)).blob());
  try {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0);
    return highlightedOffer(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
  } finally {
    bitmap.close();
  }
}

async function routePitchBids(run, { gameHud: hud, viewport }) {
  const initial = pitchBid(hud);
  if (!initial) return 'stuck';
  let accepted = initial.round - 1;
  let switched = false;
  const end = Date.now() + 18000;
  while (Date.now() < end) {
    live(run);
    if (StoryMoves.blocked(hud)) return 'stuck';
    const story = StoryMoves.state(hud);
    if (story.complete && (!story.number || story.number === 9)) return 'cleared';
    if (story.number !== 9) return 'stuck';
    if (accepted === 4 && hud.hudLines.some(line => /^(?:Compare the final terms\.|Choose how much to raise)/.test(line))) return;
    const bid = pitchBid(hud);
    if (bid?.round === accepted + 1) {
      const selected = await hudChoiceSelection(run, viewport, bid.labels);
      if (selected === bid.best) {
        await tapKey(run, 'E');
        accepted = bid.round;
        switched = false;
      } else if (selected !== undefined && !switched) {
        await tapKey(run, 'D');
        switched = true;
      }
    }
    await delay(45);
    hud = await page(run, 'game_hud');
  }
  return 'stuck';
}

async function routeHudChoice(run, { gameHud: hud, viewport }) {
  const mission = run.storyMission;
  const choice = h => {
    if (StoryMoves.blocked(h) || StoryMoves.state(h).number !== mission) return;
    const lines = h.hudLines;
    if (!lines.includes('E')) return;
    if (mission === 4 && lines.includes('Sea lion') && lines.includes('Venture capitalist') && lines.includes('Take photo')) {
      const photo = lines.find(l => /^Label the subject/.test(l))?.match(/([123])\s*\/\s*3$/)?.[1];
      if (photo) return Number(photo === '2');
    }
    if (mission === 18 && lines.includes('Quarter hire · helper at Support') && lines.includes('Flex cloud · 3 bursts') &&
        lines.includes('Open the counters')) return 0;
  };
  const target = choice(hud);
  if (target === undefined) return 'stuck';
  let switched = false;
  const end = Date.now() + 6000;
  do {
    live(run);
    if (choice(hud) !== target) return 'stuck';
    const selected = await hudChoiceSelection(run, viewport, mission === 4 ? ['Sea lion', 'Venture capitalist'] :
      ['Quarter hire · helper at Support', 'Flex cloud · 3 bursts']);
    if (selected === target) {
      if (mission === 18 && choice(await page(run, 'game_hud')) !== target) return 'stuck';
      await tapKey(run, 'E');
      return;
    }
    if (selected !== undefined && !switched) {
      await tapKey(run, target ? 'D' : 'A');
      switched = true;
    }
    await delay(45);
    hud = await page(run, 'game_hud');
  } while (Date.now() < end);
  return 'stuck';
}

async function routeStealthFieldTest(run, initialHud) {
  const held = new Set();
  let hud = initialHud, started = false, launched = false, unmuted = false;
  let sent = false, merged = false;
  const end = Date.now() + 45000;
  const drive = async keys => {
    for (const key of held) {
      if (keys.includes(key)) continue;
      await cdpKeyEdge(run, key, false);
      held.delete(key);
    }
    for (const key of keys) {
      if (held.has(key)) continue;
      held.add(key);
      await cdpKeyEdge(run, key, true);
    }
  };
  try {
    while (Date.now() < end) {
      live(run);
      const lines = hud?.hudLines || [];
      const text = lines.join(' ');
      const { number, complete } = StoryMoves.state(hud);
      if (!hud || hud.menuOpen || (number && number !== 7) || /MISSION FAILED|Retry (?:drive|call)/i.test(text)) return 'stuck';
      if (complete || number === 7 && /monthly revenue|Pass for a human/i.test(text)) return 'cleared';
      if (number === 7 && lines.includes('E') && lines.includes('Unmute agent') &&
          text.includes('Respond before Priya hangs up')) {
        started = true;
        await drive([]);
        if (!unmuted) {
          await cdpHoldKeys(run, 'E', 100);
          unmuted = true;
        }
      } else if (number === 7 && /arrows to drive\. Dodge/.test(text)) {
        started = true;
        const distance = Number(lines.find(line => /^\d+ m$/.test(line))?.split(' ')[0]);
        await drive(!Number.isFinite(distance) || /Collision! Rebooting/i.test(text) ? [] :
          ['W', distance > 49 ? 'A' : 'D']);
      } else {
        await drive([]);
        if (number === 7 && lines.includes('meetings / definitely-miles.ts')) {
          if (!sent && lines.some(line => /^E\s+Send to Devin$/.test(line))) {
            await cdpHoldKeys(run, 'E', 100);
            sent = started = true;
          } else if (!merged && lines.includes('Merge and deploy') &&
                     lines.some(line => /^E\s+Confirm$/.test(line))) {
            await cdpHoldKeys(run, 'E', 100);
            merged = started = true;
          } else if (!started) return 'stuck';
        } else if (number === 7 && lines.includes('E') && lines.includes('Start field test')) {
          if (merged) return 'cleared';
          if (!launched) {
            await cdpHoldKeys(run, 'E', 100);
            launched = started = true;
          }
        } else if (number === 7 && text.includes('Listen for a question')) started = true;
        else if (!started) return 'stuck';
      }
      await delay(25);
      hud = await page(run, 'game_hud');
    }
    return 'stuck';
  } finally {
    for (const key of held) await cdpKeyEdge(run, key, false).catch(() => {});
  }
}

async function routeParallaxOffer(run, hud) {
  const end = Date.now() + 30000;
  let signed = false;
  while (Date.now() < end) {
    live(run);
    if (StoryMoves.blocked(hud)) return 'stuck';
    const { number, complete } = StoryMoves.state(hud);
    if (complete) return signed ? 'cleared' : 'stuck';
    if (number !== 5) return 'stuck';
    const lines = hud.hudLines;
    if (lines.includes('Pick up your lab badge.')) return signed ? 'cleared' : 'stuck';
    if (lines.includes('Sign Parallax offer')) {
      if (!signed && lines.includes('E')) {
        await cdpHoldKeys(run, 'E', 100);
        signed = true;
      }
    } else if (!signed && !/Wait for the investor.s verdict|Hear Priya.s offer/i.test(lines.join(' '))) {
      return 'stuck';
    }
    await delay(100);
    hud = await page(run, 'game_hud');
  }
  return 'stuck';
}

async function routeStoryHandoff(run, hud) {
  const id = StoryMoves.match(hud, run.storyMission)?.id;
  if (!['drone-launch', 'workstation-open', 'bell-ring'].includes(id)) return 'stuck';
  const end = Date.now() + 18000;
  while (Date.now() < end) {
    live(run);
    if (StoryMoves.state(hud).number !== run.storyMission || StoryMoves.blocked(hud)) return 'stuck';
    if (StoryMoves.match(hud, run.storyMission)?.id === id) {
      const label = { 'workstation-open': 'Use workstation', 'bell-ring': 'Ring together' }[id];
      if (hud.hudLines.includes('E') && (!label || hud.hudLines.includes(label))) {
        await cdpHoldKeys(run, 'E', 100);
        return;
      }
      if (hud.markers?.length === 1) {
        await cdpApproachMarker(run, { max_ms: Math.min(3500, end - Date.now()), stop_distance_m: 1, wait_for_prompt: true });
      }
    }
    await delay(80);
    hud = await page(run, 'game_hud');
  }
  return 'stuck';
}

async function continueStoryCampaign(run, observation) {
  const next = run.storyMission + 1;
  if (!run.localStory || next > run.storyThrough || next > 25 || !run.storyThrough) return;
  if (run.siteApproval?.tabId !== run.tabId || run.siteApproval.origin !== run.origin) {
    throw new Error('Local replay requires task approval.');
  }
  const text = hud => (hud?.hudLines || []).join(' ');
  const end = Date.now() + 18000;
  let advanced = false, openedMap = false, traveled = false;
  while (Date.now() < end) {
    live(run);
    const hud = observation.gameHud;
    const { number } = StoryMoves.state(hud);
    const lines = hud?.hudLines || [];
    if (/Replay · Campaign score unchanged|MISSION FAILED/i.test(text(hud))) break;
    if (number && number !== next && number !== run.storyMission) break;
    if (!hud?.menuOpen && !advanced && lines.includes('MISSION COMPLETE')) {
      if (!await ensureDebugger(run)) throw new Error('Trusted keyboard input unavailable.');
      await cdpHoldKeys(run, 'Enter', 100);
      advanced = true;
      await delay(500);
    } else if (number === next || openedMap && hud?.menuOpen) {
      if (hud.menuOpen || /Follow the route to /i.test(text(hud))) {
        if (!await ensureDebugger(run)) throw new Error('Trusted input unavailable for fast travel.');
        if (hud.menuOpen && !traveled) {
          const buttons = observation.elements.filter(element => element.frameId === 0 &&
            element.tag === 'button' && element.inViewport && !element.disabled &&
            /^Fast travel\b/i.test(element.label));
          if (buttons.length === 1) {
            const { x, y, width, height } = buttons[0].rect;
            for (const [type, buttons] of [['mousePressed', 1], ['mouseReleased', 0]]) {
              live(run);
              await cdpSend(run, 'Input.dispatchMouseEvent', {
                type, x: x + width / 2, y: y + height / 2, button: 'left', buttons, clickCount: 1
              });
            }
            traveled = true;
          }
        } else if (!hud.menuOpen && !openedMap && !traveled) {
          await cdpHoldKeys(run, 'Escape', 100);
          openedMap = true;
        }
      } else if (!openedMap || traveled) return observation;
    }
    await delay(150);
    observation = await observe(run);
  }
  throw new Error(`Could not verify the visible transition to Mission #${next}. Local replay paused.`);
}

// One key at a time for mission 20. The day counter is read back, so frame rate no longer matters.
function auditStep(hud, memory) {
  if (StoryMoves.blocked(hud) || StoryMoves.state(hud).number !== 20) return;
  const lines = hud.hudLines;
  const text = lines.join(' ').replace(/\s+/g, ' ');
  if (/PRIVATE PREVIEW.*H-204/.test(text)) {
    const moves = ['W', 'W', 'Space', 'A', 'A', 'Space', 'S', 'S'];
    memory.masks ??= 0;
    if (/5\/5 MASKED · 4\/4 PROOF VISIBLE/.test(text)) return { key: 'E', ms: 90, wait: 900 };
    if (memory.masks < moves.length) return { key: moves[memory.masks++], ms: 90, wait: 150 };
    return; // Never project an incomplete receipt. That costs an error.
  }
  if (!/COPY TRAIL.*H-204/.test(text)) return;
  if (lines.includes('E') && lines.includes('Stamp expiry')) return { key: 'E', ms: 90, wait: 900 };
  const day = Number(text.match(/\bDAY (\d+)\b/)?.[1] ?? NaN);
  const goal = /Scrub to day 30/.test(text) ? 30 : /first day/.test(text) ? 18 : undefined;
  if (!Number.isFinite(day) || goal === undefined || day === goal) return { wait: 60 };
  const gap = Math.abs(goal - day);
  return { key: goal > day ? 'D' : 'A', ms: gap > 3 ? Math.min(600, gap * 45) : 40, wait: 60 };
}

// Mission 20 with the mouse, the way a player would drag it: each mask in one stroke, and the timeline straight to a day.
async function dragAudit(run) {
  const words = h => (h?.hudLines || []).join(' ').replace(/\s+/g, ' ');
  const wait = async (cue, ms) => {
    for (const end = Date.now() + ms; Date.now() < end; await delay(8)) {
      const hud = await page(run, 'game_hud');
      if (StoryMoves.blocked(hud) || StoryMoves.state(hud).number !== 20) return false;
      if (cue.test(words(hud))) return true;
    }
    return false;
  };
  const [w, h] = await pageViewport(run);
  // Where the game draws the receipt for this window size.
  const portrait = h >= w, margin = Math.max(w * .08, 66);
  const zoom = Math.min((w - (portrait ? 20 : margin + 12)) / 552, (portrait ? Math.max(h * .5, h - 122) : h * .9) / 584);
  const left = portrait ? (w - 552 * zoom) / 2 : w - margin - 552 * zoom, top = (h - 584 * zoom) / 2;
  const at = (x, y) => [left + x * zoom, top + y * zoom];
  const send = (type, [x, y], buttons) => {
    live(run);
    return cdpSend(run, 'Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons, clickCount: type === 'mouseMoved' ? 0 : 1, pointerType: 'mouse' });
  };
  const drag = async (from, to) => {
    await send('mousePressed', from, 1);
    if (to) await send('mouseMoved', to, 1);
    await delay(20);
    await send('mouseReleased', to || from, 0);
    await delay(35);
  };
  const tap = async () => { await cdpKeyEdge(run, 'E', true); await delay(25); await cdpKeyEdge(run, 'E', false); };
  const cell = (x, y) => at(24 + 168 * x, 143 + 90 * y), day = d => at(36 + 16 * d, 250);
  await drag(cell(.5, 2.5), cell(.5, .5));
  await drag(cell(2.5, 1.5), cell(.5, 1.5));
  await drag(cell(2.5, .5), cell(2.5, 2.5));
  if (!await wait(/5\/5 MASKED · 4\/4 PROOF VISIBLE/, 900)) return;
  await tap();
  if (!await wait(/Scrub to day 30/, 900)) return;
  // Just inside the right edge; the game rounds to the nearest day.
  await drag(day(29.7));
  if (!await wait(/first day/, 900)) return;
  await drag(day(18));
  if (!await wait(/Stamp expiry/, 900)) return;
  await tap();
  await delay(300);
}

async function routeAudit(run) {
  const first = (await page(run, 'game_hud'))?.hudLines?.join(' ') || '';
  if (!run.auditDragged && /PRIVATE PREVIEW/.test(first)) {
    run.auditDragged = true;
    await dragAudit(run);
  }
  const memory = {};
  const end = Date.now() + 45000;
  let started = false;
  while (Date.now() < end) {
    live(run);
    const step = auditStep(await page(run, 'game_hud'), memory);
    if (!step) return started ? undefined : 'stuck';
    started = true;
    if (step.key && step.ms < 100) {
      // cdpHoldKeys rounds up to 100 ms, which can skip a day on the slider.
      try {
        await cdpKeyEdge(run, step.key, true);
        await delay(step.ms);
      } finally { await cdpKeyEdge(run, step.key, false); }
    } else if (step.key) await cdpHoldKeys(run, step.key, step.ms);
    await delay(step.wait);
  }
  return 'stuck';
}

async function followStoryHud(run, observation) {
  if (run.storyMission === 5) return routeParallaxOffer(run, observation ? observation.gameHud : await page(run, 'game_hud'));
  if (observation && ['drone-launch', 'workstation-open', 'bell-ring'].includes(
    StoryMoves.match(observation.gameHud, run.storyMission)?.id)) return routeStoryHandoff(run, observation.gameHud);
  if (run.storyMission === 1 && observation) return routeLocalhost(run, observation.gameHud);
  if (run.storyMission === 7) return routeStealthFieldTest(run, observation ? observation.gameHud : await page(run, 'game_hud'));
  if (observation && (run.storyMission === 4 || run.storyMission === 18 &&
      observation.gameHud?.hudLines.includes('Open the counters'))) return routeHudChoice(run, observation);
  if (run.storyMission === 9 && observation?.gameHud?.hudLines.some(line => /^FOMO ROUND\b/.test(line))) {
    return routePitchBids(run, observation);
  }
  if (run.storyMission === 9 && observation?.gameHud?.hudLines.some(line =>
    /^(?:Start one-minute pitch|Sign term sheet)$/.test(line))) {
    if (StoryMoves.blocked(observation.gameHud) || !observation.gameHud.hudLines.includes('E')) return 'stuck';
    await cdpHoldKeys(run, 'E', 100);
    return;
  }
  if (run.storyMission === 20) return routeAudit(run);
  if (run.storyMission === 22 && observation) return routeShuttles(run, observation.gameHud);
  if (run.storyMission === 24 && observation) return routeTermSheet(run, observation.gameHud);
  if (run.storyMission === 6 && observation) {
    const { gameHud, viewport } = observation;
    if (WeightCatch.active(gameHud)) return WeightCatch.play(run, viewport);
    if (cablePhase(gameHud) === 'plug') return routeStoryCable(run, gameHud);
  }
  if (run.storyMission === 15 && observation && /^(?:signed|sprint|clear)$/.test(paidPilotPhase(observation.gameHud))) {
    return routePaidPilot(run, observation.gameHud);
  }
  const end = Date.now() + 45000;
  const held = new Set();
  const memory = {};
  if ([12, 14, 17].includes(run.storyMission)) {
    const rush = [
      [/GOLD RING/, 'W', 950], [/Serve Support/, 'E', 750],
      [/RIGHT TO REFUNDS/, 'D', 900], [/Serve Refunds/, 'E', 750],
      [/LEFT TO SALES/, 'A', 1900], [/Serve Sales/, 'E', 750],
      [/Hire for Sales/, 'D', 1020], [/Hire for Support/, 'E', 100],
      [/Rush 2/, 'D', 1000], [/Serve Refunds/, 'E', 1400],
      [/LEFT TO SALES/, 'A', 1960], [/Serve Sales/, 'E', 1420],
      [/Hire for Sales/, 'D', 1910], [/Hire for Refunds/, 'E', 100],
      [/Rush 3/, 'A', 1950], [/Serve Sales/, 'E', 3210],
      [/RIGHT TO SUPPORT/, 'D', 1040], [/Spend reserve on Support/, 'E', 340]
    ];
    const photos = [
      [/0\/3/, 'W', 480], [/Raise camera/, 'E', 100], [/IN FRAME.*Take photo/, 'E', 100],
      [/1\/3.*Yesterday.*Sent twice/, 'D', 1500], [/1\/3/, 'W', 400],
      [/Raise camera/, 'E', 100], [/IN FRAME.*Take photo/, 'E', 100],
      [/2\/3.*Yesterday/, 'D', 600], [/2\/3/, 'W', 122],
      [/Raise camera/, 'E', 100], [/IN FRAME.*Take photo/, 'E', 100]
    ];
    const boats = [
      [/Fly over two boats/, 'A', 1000], [/Scan #204/, 'E', 100],
      [/Catch the second/, 'W', 950], [/Cancel duplicate/, 'E', 100],
      [/Duplicate stopped/, 'D', 2010], [/1 \/ 2 SLOTS/, 'S', 1090],
      [/Hold Test and fly forward/, 'E,W', 2640], [/2 \/ 2 SLOTS/, 'A', 1010],
      [/2 \/ 2 SLOTS/, 'S', 1170], [/Ship sprint/, 'E', 100]
    ];
    for (const [cue, key, ms] of ({12: rush, 14: photos, 17: boats})[run.storyMission]) {
      const until = Math.min(end, Date.now() + 5200);
      while (true) {
        live(run);
        const hud = await page(run, 'game_hud');
        if (Date.now() >= until || StoryMoves.blocked(hud) || StoryMoves.state(hud).number !== run.storyMission) return;
        if (cue.test(hud.hudLines.join(' '))) break;
        await delay(85);
      }
      await cdpHoldKeys(run, key, ms);
      await delay(350);
    }
    return;
  }
  try {
    while (Date.now() < end) {
      live(run);
      const hud = await page(run, 'game_hud');
      if (StoryMoves.blocked(hud)) break;
      const text = hud.hudLines.join(' ');
      if (StoryMoves.state(hud).number !== run.storyMission || /MISSION FAILED|Retry/.test(text)) break;
      if (run.storyMission === 9) {
        const warmup = text.includes('Warm-up: seat both bots');
        const sequence = warmup ? 'DS' : 'WDSASA';
        for (const key of sequence) {
          const current = await page(run, 'game_hud');
          if (!current || current.menuOpen || !current.hudLines.includes(warmup ? 'TEST' : 'LIVE') ||
              !current.hudLines.includes('SEAT')) break;
          await cdpHoldKeys(run, key, 100);
          await delay(200);
        }
        break;
      }
      if (run.storyMission === 10) {
        if (text.includes('0 / 3 muted') && !memory.first) {
          memory.first = true;
          await cdpHoldKeys(run, 'W', 3100);
        } else if (text.includes('1 / 3 muted') && !memory.second) {
          memory.second = true;
          for (const [k, ms] of [['S', 3000], ['A', 500], ['W', 3300]]) {
            const current = await page(run, 'game_hud');
            if (current?.menuOpen || !current?.hudLines.some(l => l.includes('1 / 3 muted'))) break;
            await cdpHoldKeys(run, k, ms);
            await delay(300);
          }
        } else if (text.includes('STEP ASIDE')) {
          await cdpHoldKeys(run, memory.right ? 'A' : 'D', 640);
          memory.right = !memory.right;
          await delay(450);
        } else if (text.includes('STAND IN THE DOORWAY')) {
          await cdpHoldKeys(run, memory.right ? 'A' : 'D', 270);
        } else if (text.includes('2 / 3 muted')) await delay(35);
        else break;
        continue;
      }
      const keys = storyKeys(hud.hudLines, memory);
      if (!keys) break;
      for (const k of held) {
        if (keys.includes(k)) continue;
        await cdpKeyEdge(run, k, false);
        held.delete(k);
      }
      for (const k of keys) {
        if (held.has(k)) continue;
        held.add(k);
        await cdpKeyEdge(run, k, true);
      }
      await delay(25);
    }
  } finally {
    for (const k of held) await cdpKeyEdge(run, k, false).catch(() => {});
  }
}
