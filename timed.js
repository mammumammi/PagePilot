// One start, one attempt. A completion screen from a different course is not a win.
const TimedRuns = (() => {
  const courses = [
    ['VC COFFEE RUN', /Coffee delivered/i, 'foot'],
    ['E-SCOOTER SLALOM', /Valencia cleared/i, 'foot'],
    ['STEALTH DECK DROP', /Deck dropped/i],
    ['ZERO-DISENGAGEMENT DEMO RUN', /Demo cleared/i, 'zero'],
    ['EMBARCADERO FERRY DASH', /Ferry Dash cleared/i, 'ferry'],
    ['LOMBARD HAIRPIN TIME TRIAL', /Lombard cleared/i, 'lombard'],
    ['TWIN PEAKS SUNSET DRIFT', /Descent cleared/i, 'twin']
  ];
  // Waypoints in minimap metres, sampled more closely through hairpins.
  const routes = {
    // Stay left of the centre traffic lane while passing through the arches.
    ferry: [[5172.83,-3645.98],[5134,-3681],[5087,-3732.8],[5042.4,-3783.7],
      [4986.6,-3850.8],[4930,-3927.1],[4872.4,-4005.1],[4778.2,-4134.4],[4771,-4145]],
    // The middle of the road, between slower traffic on the right and oncoming cars on the left.
    zero: [[120,-4991.7],[53,-4979.7],[-25,-4966.5],[-103,-4954],[-181,-4941.8],[-260,-4929.4],[-350,-4915.1],[-375,-4911]],
    lombard: [[2734,-4675.5],[2741,-4666.5],[2746,-4668],[2754,-4681],[2758,-4683],
      [2769.5,-4671],[2775,-4671.5],[2784,-4687],[2789,-4687],[2798,-4677],
      [2803,-4679],[2816,-4690],[2821,-4688]],
    twin: [[327,508],[340,504],[372,499],[396,491],[410,486],[421,473],[416,453],
      [399,446],[358,463],[342,466],[322,454],[284,411],[269,383],[261,360],
      [254,347],[237,328],[216,312],[202,295],[192,279],[160,239],[150,219],[140,179]]
  };
  function steering(mode) {
    const points = routes[mode];
    const track = [];
    for (let i = 1; i < points.length; i++) {
      const [x,z] = points[i - 1], [a,b] = points[i];
      const count = Math.ceil(Math.hypot(a - x, b - z) * 4);
      for (let j = 0; j < count; j++) track.push([x + (a - x) * j / count, z + (b - z) * j / count]);
    }
    const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
    let index = 0, previous, lastMove = Date.now(), missingReads = 0, backing, recovered = 0;
    return radar => {
      if (!radar) {
        missingReads++;
        if (missingReads <= 48) return [];
        throw new Error('Minimap not visible. Use a larger game window.');
      }
      missingReads = 0;
      const { x, z, yaw, speed } = radar;
      const distance = i => Math.hypot(track[i][0] - x, track[i][1] - z);
      let closest = index;
      for (let i = Math.max(index - 4, 0); i < Math.min(track.length, index + 70); i++) {
        if (distance(i) < distance(closest)) closest = i;
      }
      const now = Date.now();
      if (closest > index) lastMove = now;
      index = closest;
      if (backing) {
        if (now < backing.until) return ['S', backing.key];
        // Pick the course up again at the nearest point.
        backing = previous = undefined;
        lastMove = now;
        let nearest = index;
        for (let i = Math.max(0, index - 160); i < Math.min(track.length, index + 160); i++) if (distance(i) < distance(nearest)) nearest = i;
        index = nearest;
      }
      const far = distance(index);
      if (far > 25) throw new Error('Off course or stuck. Paused.');
      if (now - lastMove > 1500 || far > (recovered ? 16 : 10)) {
        // Bumped or pushed aside: back away and carry on, since giving up counts as an error.
        if (++recovered > 4) throw new Error('Off course or stuck. Paused.');
        const ahead = track[Math.min(track.length - 1, index + 24)];
        const turn = angle(Math.atan2(ahead[0] - x, z - ahead[1]) - yaw);
        if (now - lastMove > 1500) {
          backing = { until: now + 850, key: turn > 0 ? 'A' : 'D' };
          return ['S', backing.key];
        }
      }
      const look = mode === 'lombard' ? 5.1 : Math.max(10, speed * .83);
      let i = index;
      while (i < track.length - 1 && distance(i) < look) i++;
      const [tx,tz] = track[i];
      const rate = previous && now > previous.time ? angle(yaw - previous.yaw) * 1000 / (now - previous.time) : 0;
      previous = { yaw, time: now };
      const error = angle(Math.atan2(tx - x, z - tz) - yaw) - rate * .07;
      const limit = ({ lombard: 1.15, twin: 1.12 }[mode] || 1) * (mode === 'ferry' || mode === 'zero' ? 60 : mode === 'lombard' ? 6.2 : index < 175 ? 20 : index < 240 ? 16 :
        index < 595 ? 12 : index < 740 ? 17 : index < 934 ? 13 : 23);
      const keys = speed < limit ? ['W'] : speed > limit + 1.5 ? ['S'] : [];
      if (Math.abs(error) > (mode === 'ferry' || mode === 'zero' ? .035 : .055)) keys.push(error < 0 ? 'A' : 'D');
      return keys;
    };
  }
  // Lines worked out offline on the game's own car physics: x, z and the fastest safe speed there.
  const races = {
    lombard: { set: { look: 5.935, ahead: 0.3644, damp: 0.02433, brake: 3.238, lag: 1.036, slack: 0.6691, dead: 0.04298 },
      line: [[2734,-4675.5,11.5],[2737.4,-4673.3,10.4],[2738.9,-4669.6,10.6],[2740.1,-4668.9,13.8],[2742.8,-4672.1,15.3],[2745.8,-4675.3,10.6],[2748.8,-4677.2,6.8],[2751.8,-4680.7,7.6],[2755.5,-4682.6,8.4],[2758.6,-4678.7,10.6],[2762.5,-4675.4,11.2],[2767.3,-4672.6,10.7],[2771.0,-4670.9,11.0],[2773.8,-4672.3,8.8],[2774.3,-4677.0,6.5],[2775.1,-4680.2,5.9],[2776.9,-4683.1,6.0],[2780.7,-4686.4,8.2],[2786.6,-4687.7,11.5],[2788.4,-4687.4,14.8],[2790.3,-4683.1,13.2],[2795.6,-4677.4,10.7],[2802.6,-4678.7,11.7],[2807,-4681.4,19.7],[2810.2,-4684.6,55.5],[2816.0,-4688.8,56.7],[2822.9,-4689.2,46.0],[2826.6,-4683.0,63.9],[2826.3,-4682.9,60.0]] },
    twin: { set: { look: 14.17, ahead: 0.8557, damp: 0.04018, brake: 687.1, lag: 0.3821, slack: 4.27, dead: 0.02802 },
      line: [[327,508,23.3],[334.9,499,51.7],[350.6,500,41.0],[370.4,500.4,28.9],[388,495,28.5],[405.2,489.9,25.2],[421.2,475.8,15.7],[420.3,457.3,12.0],[408.2,446.6,12.7],[391.6,447.5,15.2],[376.5,454,20.4],[364.9,461.8,26.5],[349.8,462.9,29.8],[331.7,448.7,29.7],[316.8,438.1,32.4],[302.6,431.6,50.0],[293.4,424.7,56.3],[282.2,411.2,53.9],[272.8,391.9,54.7],[267.5,372.8,53.0],[261.7,355.6,44.1],[250.5,344.1,43.4],[246.5,337.9,47.6],[244.4,332.1,44.3],[228.7,324.4,45.2],[208,307.9,46.9],[201.2,288.6,47.0],[190.2,266.2,46.1],[173,249.7,49.0],[154.6,233.5,58.2],[144,213.1,62.6],[142.6,193.1,48.1],[145.2,181.7,27.8],[140.1,174.9,28.3],[135.2,181.6,38.6]] }
  };
  // Follows a line of [x, z, top speed] points. Brakes in time for the slower ones ahead.
  function racer(line, set) {
    const pts = [];
    for (let i = 1; i < line.length; i++) {
      const [x, z, v] = line[i - 1], [a, b, w] = line[i], n = Math.max(1, Math.ceil(Math.hypot(a - x, b - z) * 2));
      for (let j = 0; j < n; j++) pts.push([x + (a - x) * j / n, z + (b - z) * j / n, v + (w - v) * j / n]);
    }
    pts.push(line.at(-1));
    const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
    let at = 0, last;
    return (car, now) => {
      const far = i => Math.hypot(pts[i][0] - car.x, pts[i][1] - car.z);
      let near = at;
      for (let i = Math.max(0, at - 6); i < Math.min(pts.length, at + 60); i++) if (far(i) < far(near)) near = i;
      at = near;
      const v = car.speed, look = set.look + v * set.ahead;
      let i = at;
      while (i < pts.length - 1 && far(i) < look) i++;
      const rate = last && now > last.now ? angle(car.yaw - last.yaw) * 1000 / (now - last.now) : 0;
      last = { yaw: car.yaw, now };
      const error = angle(Math.atan2(pts[i][0] - car.x, car.z - pts[i][1]) - car.yaw) - rate * set.damp;
      let limit = 99;
      for (let j = at, d = 0; j < pts.length && d < 60; j++, d += .5) limit = Math.min(limit, Math.sqrt(pts[j][2] ** 2 + 2 * set.brake * Math.max(0, d - v * set.lag)));
      const keys = v < limit ? ['W'] : v > limit + set.slack ? ['S'] : [];
      if (Math.abs(error) > set.dead) keys.push(error < 0 ? 'A' : 'D');
      return { keys, off: far(at) };
    };
  }
  function racing(mode) {
    const { line, set } = races[mode], drive = racer(line, set), rescue = steering(mode), trail = [];
    let missing = 0, lost = 0, slow;
    return radar => {
      if (!radar) { if (++missing > 48) throw new Error('Minimap not visible. Use a larger game window.'); return []; }
      missing = 0;
      const now = Date.now();
      // The minimap shows the exact speed up to about 26 m/s. Above that, work it out from the last few positions.
      trail.push({ x: radar.x, z: radar.z, now });
      while (trail.length > 2 && now - trail[1].now > 170) trail.shift();
      const from = trail[0], moved = now > from.now ? Math.hypot(radar.x - from.x, radar.z - from.z) * 1000 / (now - from.now) : 0;
      const speed = radar.speed < 25.5 ? radar.speed : Math.max(25.5, moved);
      // Stuck or well off the line: the careful driver takes over for the rest.
      if (speed > 1.5) slow = undefined; else slow ??= now;
      let careful;
      try { careful = rescue(radar); } catch {}
      const { keys, off } = drive({ ...radar, speed }, now);
      if (off > 11.5 || now - slow > 1300) lost = now;
      // Back near the line and moving: return to the fast driver.
      else if (lost && off < 5 && speed > 4 && now - lost > 700) lost = 0;
      if (!lost) return keys;
      return careful || keys;
    };
  }
  function course(hud) {
    if (StoryMoves.blocked(hud) || StoryMoves.state(hud).number) return;
    const lines = hud.hudLines;
    if (!lines.includes('E') || !lines.includes('Start')) return;
    return courses.find(([title]) => lines.includes(title));
  }
  function sprint(hud) {
    if (hud.markers?.length !== 1) return [];
    const { offsetX } = hud.markers[0];
    const keys = Math.abs(offsetX) < 165 ? ['Shift','W'] : [];
    if (Math.abs(offsetX) > 42) keys.push(offsetX < 0 ? 'I' : 'O');
    return keys;
  }
  return { course, sprint, steering, racing, races, racer };
})();

async function playTimedRun(run) {
  const read = () => page(run, 'game_hud', { radar: true });
  const end = Date.now() + 4000;
  let hud, course;
  do {
    await delay(100);
    hud = await read();
    if (kimBooking(hud)) return playTableForTwo(run, hud);
    course = TimedRuns.course(hud);
  } while (!course && Date.now() < end);
  if (!course) throw new Error('Fast travel to a timed run. Leave it at E · Start, then try again.');
  const [title, success, mode] = course;
  const steer = mode && mode !== 'foot' ? TimedRuns.races[mode] ? TimedRuns.racing(mode) : TimedRuns.steering(mode) : null;
  log(run, `Playing ${title} locally.`);
  const held = new Set();
  const sync = async keys => {
    for (const key of held) {
      if (keys.includes(key)) continue;
      await cdpKeyEdge(run, key, false);
      held.delete(key);
    }
    for (const key of keys) {
      if (held.has(key)) continue;
      live(run);
      held.add(key);
      await cdpKeyEdge(run, key, true);
    }
  };
  // On the straight courses a late reply must not leave a steering key down.
  const straight = mode === 'zero' || mode === 'ferry';
  let release;
  const guard = () => {
    clearTimeout(release);
    if (!straight || !(held.has('A') || held.has('D'))) return;
    release = setTimeout(() => {
      for (const key of ['A', 'D']) if (held.delete(key)) cdpKeyEdge(run, key, false).catch(() => {});
    }, 130);
  };
  let delivered = false, started = false;
  // The clock starts with the first move, so begin by moving rather than with a separate press.
  await sync(mode === 'foot' ? ['Shift', 'W'] : ['W']);
  const deadline = Date.now() + 42000;
  try {
    while (Date.now() < deadline) {
      hud = await read();
      if (StoryMoves.blocked(hud)) break;
      const text = hud.hudLines.join(' ');
      if (StoryMoves.state(hud).complete) {
        if (started && success.test(text)) {
          log(run, `${title} complete. Confirmed by the game HUD.`, 'answer');
          return;
        }
        break;
      }
      if (!hud.hudLines.includes(title) || StoryMoves.state(hud).number) break;
      if (!hud.hudLines.includes('Start')) started = true;
      if (!started) {
        if (deadline - Date.now() < 40500) break;
      } else if (mode === 'foot') {
        if (!delivered && hud.hudLines.includes('E') && /Hand off/i.test(text)) {
          await sync([]);
          delivered = true;
          await cdpHoldKeys(run, 'E', 100);
        } else await sync(delivered ? [] : TimedRuns.sprint(hud));
      } else await sync(steer ? steer(hud.radar) : ['W']);
      guard();
      await delay(steer ? 8 : 25);
    }
    throw new Error(`${title} stopped without a confirmed finish. No automatic retry.`);
  } finally {
    clearTimeout(release);
    for (const key of held) await cdpKeyEdge(run, key, false).catch(() => {});
  }
}
