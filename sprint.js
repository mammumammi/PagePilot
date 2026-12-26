// Return Offer: quicker play for the missions with fixed crowds and timers. Reads only what the screen shows.
const Sprint = (() => {
  const sides = cue => Object.entries({ UP: 'W', DOWN: 'S', LEFT: 'A', RIGHT: 'D' })
    .filter(([word]) => new RegExp('\\b' + word + '\\b').test(cue)).map(([, key]) => key);
  const cueOf = lines => lines.findLast(l => /(?:LEFT|RIGHT|UP|DOWN)\b.* TO [A-Z]/.test(l)) || '';

  // Mission 12: run between the windows and hold E while there is a line to serve.
  function board(lines, m, now) {
    const text = lines.join(' ');
    const prompt = lines.includes('E') ? lines[lines.indexOf('E') + 1] || '' : '';
    const rush = text.match(/Rush (\d)/)?.[1];
    const go = keys => ({ keys: ['Shift', ...keys] });
    if (/Hire for (?:the longest|one more)/.test(text)) {
      const want = /longest/.test(text) ? 'Support' : 'Refunds';
      m.hiring = want;
      m.sales = false;
      if (prompt === 'Hire for ' + want) return { keys: ['E'] };
      return go(['D']);
    }
    if (/bigger rush is coming/.test(text)) {
      // The clock is stopped here but we can still walk, so be at Support when hiring opens.
      m.between ??= now;
      return now - m.between < 500 ? go(['A']) : { keys: [] };
    }
    if (!rush && !/Send backup/.test(text)) return { keys: [] };
    const serve = prompt.match(/^(Serve|Spend reserve on) (\w+)/);
    if (serve) {
      const id = serve[1] + serve[2];
      // Each line starts with a fresh press; after that E stays down.
      if (m.at !== id) { m.at = id; return { keys: [] }; }
      if (serve[2] === 'Sales') m.sales = true;
      return { keys: ['E'] };
    }
    m.at = undefined;
    // In the second rush, start on the left so the last window is where the next hire is needed.
    if (rush === '2' && !m.sales) return go(['A']);
    // First rush: left window first, then straight along the row.
    if (rush === '1' && !m.sales) return go(['W', 'A']);
    const keys = sides(cueOf(lines));
    if (keys.length) return go(keys);
    return rush === '1' && /GOLD RING/.test(text) ? go(['W']) : { keys: [] };
  }

  // Mission 18: the cloud plan clears every counter at once at the end of each month.
  const months = [
    { lines: [[0, 1], [2.2, 0], [4.6, 2]], last: 5.12 },
    { lines: [[0, 2], [1.2, 0], [2.6, 1], [3.8, 0], [4.3, 2], [5.8, 0], [6.8, 1]], last: 6.82 },
    { lines: [[0, 1], [1.4, 0], [2.4, 2]], last: 2.92 }
  ];
  const names = ['DISPATCH', 'SUPPORT', 'SHIFT'];
  function runway(lines, m, now) {
    const text = lines.join(' ');
    const cue = lines.findLast(l => / TO (?:DISPATCH|SUPPORT|SHIFT)\b|^SERVING /.test(l)) || '';
    const serving = names.indexOf(cue.match(/SERVING (\w+)/)?.[1]);
    if (serving >= 0) m.at = serving;
    const toward = cue.match(/(LEFT|RIGHT) TO/)?.[1];
    if (/Run to Dispatch/.test(text)) return { keys: toward ? ['Shift', toward === 'LEFT' ? 'A' : 'D'] : [] };
    if (/Pick how to cover the quarter/.test(text)) {
      if (!m.picked) { m.picked = now; return { tap: 'D' }; }
      return now - m.picked < 260 ? { keys: [] } : { tap: 'E' };
    }
    const month = Number(text.match(/Month (\d) of 3/)?.[1]);
    if (!month) return { keys: [] };
    if (m.month !== month) Object.assign(m, { month, since: now + (month === 1 ? 900 : 0), burst: false });
    // Crews left over from the sprint are already in line, and the first month then starts a little later.
    if (month === 1 && !m.checked && now - m.since > -860) { m.checked = true; if (serving >= 0 || toward) m.since += 1100; }
    const t = (now - m.since) / 1000, plan = months[month - 1];
    if (t >= plan.last && !m.burst && /Cloud burst/.test(text)) { m.burst = true; return { tap: 'E' }; }
    if (serving >= 0) return { keys: [] };
    if (toward) { m.glide = undefined; return { keys: ['Shift', toward === 'LEFT' ? 'A' : 'D'] }; }
    // Nobody is waiting: get to the next counter before its crew arrives.
    if (now < (m.glide?.until || 0)) return { keys: ['Shift', m.glide.key] };
    const next = plan.lines.find(([at]) => at > t)?.[1] ?? months[month]?.lines[0][1];
    if (m.at === undefined || next === undefined || next === m.at) return { keys: [] };
    m.glide = { key: next > m.at ? 'D' : 'A', until: now + Math.abs(next - m.at) * 4.4 / 7.92 * 1000 + 25 };
    m.at = next;
    return { keys: ['Shift', m.glide.key] };
  }
  // Mission 23. Shot 1: turn ahead of gold on a fixed beat. Shot 2: stand between the copy and the square, first right, then left.
  function keynote(lines, m, now) {
    const text = lines.join(' '), cue = lines.at(-1) || '';
    const shot = text.match(/Shot (\d)\/4/)?.[1];
    if (m.shot !== shot) Object.assign(m, { shot, live: undefined, side: undefined, until: 0, key: undefined });
    if (/Backup rolling/.test(text) || !shot) return [];
    if (shot === '1') {
      const turn = cue.match(/TURN (LEFT|RIGHT)/)?.[1];
      if (/^LIVE/.test(cue)) m.live ??= now;
      if (turn) return [turn === 'LEFT' ? 'A' : 'D'];
      const t = m.live === undefined ? 0 : (now - m.live) / 1000;
      return t > 1.55 && t < 1.85 || t > 3.35 && t < 3.45 ? ['D'] : [];
    }
    if (shot === '2') {
      const side = cue.match(/(?:BLOCK|CUT IT OFF) (LEFT|RIGHT)/)?.[1];
      if (m.side === undefined) Object.assign(m, { side: 'RIGHT', key: 'D', until: now + 190, fast: false });
      else if (side && side !== m.side) Object.assign(m, { side, key: side === 'LEFT' ? 'A' : 'D', until: now + 815, fast: true });
      return now < m.until ? m.fast ? ['Shift', m.key] : [m.key] : [];
    }
    return undefined;
  }
  // Mission 17: stop the duplicate, then sell the second slot to the yacht, which is far quicker than escorting the shift boat.
  function drone(text, m, now) {
    const step = /0 \/ 2 SLOTS/.test(text) ? /Cancel duplicate/.test(text) ? 'cancel' : /Catch the second/.test(text) ? 'catch' :
      /Scan #204/.test(text) ? 'scan' : 'boat' : /1 \/ 2 SLOTS/.test(text) ? 'yacht' : /2 \/ 2 SLOTS/.test(text) ? 'home' : undefined;
    if (!step) return [];
    if (m.step !== step) Object.assign(m, { step, since: now, tapped: false });
    const t = now - m.since;
    // A press only counts when E was up just before it.
    const press = () => { m.tapped = !m.tapped; return m.tapped ? ['E'] : []; };
    if (step === 'boat') return ['A'];
    if (step === 'scan') return [...press(), 'W'];
    if (step === 'cancel') return [...press(), 'D'];
    if (step === 'catch') return ['W'];
    // E is already down on the way in, so the feed starts the moment the drone is steady.
    if (step === 'yacht') return t < 250 ? ['W', 'D', 'E'] : t < 570 ? ['D', 'E'] : t < 2600 ? ['E'] : (t % 1900) < 160 ? ['W', 'D'] : ['E'];
    return t < 745 ? ['S'] : ['S', ...press()];
  }
  // Mission 15: both runs go between the coffee line and the low wall, which is open the whole time.
  const down = [[52, 1], [34, 1], [27, 3], [23.5, 3.35], [16, 3.35], [12, 1.2], [2, 1]].map(p => parkSpot(...p));
  const up = [[4, 3.5], [16, 3.5], [23.5, 3.35], [27, 3], [34, 1], [52, 1]].map(p => parkSpot(...p));
  function pilot(text, hud, m, now) {
    const part = /Walk forward alongside Kim/.test(text) ? 'sign' : /Catch Kim on her/.test(text) ? 'down' : /Sprint to Carmen before/.test(text) ? 'up' : undefined;
    if (!part) return;
    if (m.part !== part) Object.assign(m, { part, partAt: now, leg: undefined, seen: undefined, spot: undefined });
    // One more stride before taking hold, so Kim does not have to catch up first.
    if (part === 'sign') return now - m.partAt < 170 && !m.held ? ['Shift', 'W'] : (m.held = true, ['E', 'W']);
    if (part === 'up' && hud.radar) {
      // Step out to the right first; the barista stands right on the straight line.
      const dx = hud.radar.x - 4937.875, dz = hud.radar.z + 2396.375;
      if ((dx + dz) * Math.SQRT1_2 < 2.75 && (dx - dz) * Math.SQRT1_2 < 16.6 && now - m.partAt < 1200) return ['Shift', 'W', 'D'];
    }
    return hud.radar ? runAlong(hud.radar, part === 'down' ? down : up, m, now, part === 'down' ? 3.2 : 2.2) : undefined;
  }
  // Mission 3: running through a fog bank gives 2.2 seconds at almost one and a half times the speed.
  // Each leg goes through one bank and well clear of the steam.
  const field = (along, side, s = Math.sin(-1.04), c = Math.cos(-1.04)) => [-1336 + s * along + c * side, -4960 - c * along + s * side];
  const legs = [
    [[-3, 0], [6.2, 1.2], [20, -5.6]],
    [[19, -4.6], [28.4, -4.6], [34.5, -1.2], [45, 6.4]],
    [[44, 5.6], [58.4, .9], [70, -4.9]]
  ].map(leg => leg.map(p => field(...p)));
  function racks(text, hud, m, now) {
    const leg = Number(text.match(/Cool the GPU racks\s*·\s*([012]) ?\/ ?3/)?.[1] ?? NaN);
    if (!hud.radar || !(leg >= 0)) return;
    if (m.rack !== leg) Object.assign(m, { rack: leg, leg: undefined, seen: undefined, spot: undefined });
    return runAlong(hud.radar, legs[leg], m, now, 3);
  }
  // Mission 11: a mouse drag moves the aim at once, where the keys creep. The carts swing on a known clock.
  const carts = [{ range: 3.2, center: 0, swing: 0, speed: 1 }, { range: 5.8, center: 2.35, swing: 1.1, speed: .75 }, { range: 8.4, center: 0, swing: -3.25, speed: .92 }];
  function launch(text, m, now) {
    const at = Number(text.match(/([012]) \/ 3 landed/)?.[1] ?? NaN);
    if (!(at >= 0)) return;
    m.opened ??= now - 60;
    if (/IN FLIGHT|DELIVERED/.test(text)) return { keys: [] };
    m.aim ??= { x: 0, range: 1.6 };
    if (m.dragged === at || !/Pull back to reach|Steer the ring|Aim at the green/.test(text)) return;
    m.dragged = at;
    const { range, center, swing, speed } = carts[at];
    const x = center + swing * Math.sin(speed * ((now - m.opened) / 1000 + .3 + .54 + range * .055));
    const move = { look: [(x - m.aim.x) / (7 * .0032), (range - m.aim.range) / (7 * .0029)] };
    m.aim = { x, range };
    return move;
  }
  // Mission 21: swing the beam with the mouse. Left for a while, right until its paddle is up, then left again.
  function room(text, lines, m, now) {
    if (!/SERIES A ROOM.*0:\d+/.test(text)) return;
    const cue = lines.at(-1), swing = to => { const by = to - (m.beam || 0); m.beam = to; m.beamAt = now; return { look: [by / (4.5 * .0032), 0] }; };
    if (!m.beamAt) return swing(-2.35);
    const since = now - m.beamAt, side = m.beam < 0 ? 'LEFT' : 'RIGHT';
    if (since > 400 && !cue.startsWith(side)) { m.byKeys = true; return; }
    if (!m.turns && since > 2000) { m.turns = 1; return swing(2.35); }
    if (m.turns === 1 && /RIGHT\s+BID/.test(cue)) { m.turns = 2; return swing(-2.35); }
    return { keys: [] };
  }
  return { board, runway, keynote, drone, pilot, racks, launch, room };
})();
