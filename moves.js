// Mission routes use game cues and a small input allowlist, not screen coordinates.
const StoryMoves = (() => {
  const origin = 'https://www.returnoffergame.com';
  const storageKey = 'returnOfferMovesV2';
  const routesKey = 'returnOfferRoutesV2';
  const press = { name: 'press_key', key: 'E', outcome: 'visual' };
  const approach = { name: 'approach_marker', max_ms: 12000, stop_distance_m: 1, outcome: 'visual' };
  const chase = { ...approach, interact_key: 'E' };
  const control = { name: 'follow_story_hud', outcome: 'visual' };
  const rules = [
    [1, 'trunk', /Catch the robotaxi\..*Open trunk/i, press, /Pass the human verification/i],
    [1, 'taxi', /Catch the robotaxi\./i, chase, /Open trunk|Pass the human verification/i],
    [1, 'dance', /Dance to prove you.re human/i, press, /Verifying humanity|Recover the demo laptop/i],
    [1, 'laptop', /\bE Take laptop/i, control, /Find out if you got the job|Second interview secured/i],
    [1, 'deliver', /Deliver laptop/i, press, /Find out if you got the job|Second interview secured/i],
    [1, 'return', /Bring the laptop to Priya/i, control, /Find out if you got the job|Second interview secured/i],
    [2, 'chase', /Sprint after the whiteboard/i, chase, /Grab the whiteboard|Flip when the pointer/i],
    [2, 'green', /Flip when the pointer hits green.*Invert tree/i, press, /Optimizing time complexity|Hear the hiring decision/i],
    [3, 'incident', /Take the incident call.*Skip intro/i, press, /Cool the GPU racks/],
    ...[0, 1, 2].flatMap(i => [
      [3, `rack${i + 1}`, new RegExp(`Cool the GPU racks\\s*·\\s*${i}\\s*/\\s*3.*Hold to throw breaker`),
        control, i === 2 ? /Check in with the team/ : new RegExp(`Cool the GPU racks\\s*·\\s*${i + 1}\\s*/\\s*3`)],
      [3, `rack${i + 1}-approach`, new RegExp(`Cool the GPU racks\\s*·\\s*${i}\\s*/\\s*3`), approach,
        /Hold to throw breaker/]
    ]),
    [4, 'photo-label', /Label the subject.*Sea lion.*Venture capitalist.*\bE Take photo/i, control,
      /Reach photo spot|Check the evaluation results/],
    [4, 'photo', /Reach photo spot [123] of 3/i, chase, /Label the subject/i],
    [5, 'intro', /Meet the safety team.*Skip intro/i, press, /Get behind the wheel/i],
    [5, 'demo', /Start the driverless demo.*Get behind the wheel/i, press, /W to drive/i],
    [5, 'brake', /W to drive\. Stop in the green box|Hold Space to stop/i, approach, /Yield to the other autonomous vehicle|Wait for the investor.s verdict/i],
    [5, 'offer-handoff', /Wait for the investor.s verdict|Hear Priya.s offer/i, control, /Pick up your lab badge|MISSION COMPLETE/],
    [5, 'signup', /Sign Parallax offer/, press, /Pick up your lab badge/],
    [6, 'weights', /Catch 15T of weights/, control, /Sneak to the photo|Photograph the model/],
    [6, 'stealth', /Sneak to the photo|Photograph the model/, control, /yellow plug|tests passed.*2 \/ 3|2 \/ 3 tests passed/],
    [6, 'cable', /Walk to the yellow plug to grab/, control, /Relays online|Review the model output|Remove the CEO from payroll/],
    [6, 'ceo-choice', /Remove the CEO from payroll/, control, /MISSION COMPLETE|Review the model output/],
    [7, 'resign', /\bE Resign from Parallax/, press, /Name the company/],
    [7, 'incorporate', /\bE File incorporation papers/, press, /Tour the office|Collect the production laptop/],
    [7, 'pickup', /Collect the production laptop/, chase, /Carry the laptop to the robot/],
    [7, 'connect', /Carry the laptop to the robot/, chase, /Connect your work account/],
    [7, 'deploy', /meetings \/ definitely-miles\.ts.*(?:E\s+Send to Devin|Merge and deploy.*E\s+Confirm)/, control, /Start field test|arrows to drive/],
    [7, 'field-start', /\bE Start field test/, control, /monthly revenue|Pass for a human|MISSION COMPLETE/],
    [7, 'field-drive', /arrows to drive\. Dodge|Listen for a question/, control, /monthly revenue|Pass for a human|MISSION COMPLETE/],
    [7, 'field-call', /Respond before Priya hangs up.*\bE Unmute agent/, control, /monthly revenue|Pass for a human|MISSION COMPLETE/],
    [8, 'mic-approach', /Take the guest mic/, chase, /GET SET|PRACTICE|ON AIR/],
    [8, 'microphone', /(?:GET SET|PRACTICE|ON AIR)(?:[^\d]{0,24})\d \/ 7/, control, /PLAYBACK|Send the cut/],
    [9, 'pitch-prompt', /Pitch OOO Labs to Mei.*Start one-minute pitch/, control, /TEST Warm-up: seat both bots/],
    [9, 'pitch-approach', /Pitch OOO Labs to Mei/, approach, /Start one-minute pitch/],
    [9, 'warmup', /TEST Warm-up: seat both bots.*Press D or/, control, /Both seated|LIVE Seat both bots/],
    [9, 'meeting', /LIVE Seat both bots.*Clock starts when you move/, control, /SOLD Seat both bots/],
    [9, 'start-bidding', /Take the most cash after fees.*Start the bidding/, press, /FOMO ROUND 1 \/ 4/],
    [9, 'pitch-offers', /FOMO ROUND [1-4] \/ 4.*Take offer/, control, /Compare the final terms|Choose how much to raise/],
    [9, 'pitch-sign', /Choose how much to raise.*Sign term sheet/, control, /MISSION COMPLETE/],
    [10, 'herd', /Walk behind the bots to herd them.*0 \/ 3 muted/, control, /All quiet|Rollback complete/],
    [10, 'dodge', /Last bot charges 3 times/, control, /All quiet|Rollback complete/],
    [11, 'launcher', /[012] \/ 3 landed/, control, /3 \/ 3 landed|Beta live|ALL INVITES DELIVERED|MISSION COMPLETE/],
    [12, 'rush', /Rush 1\/3.*3 customers waiting.*GOLD RING/, control, /41\/41 served/],
    [13, 'rollback', /EVERYTHING IS FINE.*Stop the feed first.*0:\d+/, control, /MISSION COMPLETE|Service restored/],
    [14, 'photos', /THE MORNING AFTER.*Photograph the causes · 0\/3.*Yesterday/, control, /Photograph the causes · 3\/3|Customer timeline reconstructed/],
    [15, 'slip', /Catch Carmen for the dispatch slip/, chase, /Catch Kim on her walking meeting/],
    [15, 'intercept', /Catch Kim on her walking meeting/, approach, /Walk forward alongside Kim/],
    [15, 'signature', /Walk forward alongside Kim.*Hold to match stride/, control, /Beat the second dispatch|Sprint to Carmen/],
    [15, 'pilot-dispatch', /Beat the second dispatch to Carmen|Sprint to Carmen before #204 ships/, control, /INVOICE #204.*\bPAID\b/],
    [16, 'phones-approach', /Run the support phones/, chase, /TO RUN|ON THE LINE|THE RENEWAL/],
    [16, 'phones', /Run to a crew.s phone.*TO RUN|Answer a ringing phone/, control, /30-day bridge agreed/],
    [17, 'drone-launch', /Pilot Mei.s drone/, control, /Fly over two boats/],
    [17, 'boats', /0 \/ 2 SLOTS.*Fly over two boats/, control, /Both fixes shipped|backlog.s gone/],
    [18, 'staff-tutorial', /Run to Dispatch\. Stand there to serve the crew\./, control, /Pick how to cover the quarter/],
    [18, 'staff-hire', /Pick how to cover the quarter.*Quarter hire.*\bE Open the counters/, control, /Your hire runs Support/],
    [18, 'staff', /Your hire runs Support|crews served|RIGHT TO|LEFT TO/, control, /Quarter hire .*crews served|MISSION COMPLETE/],
    [19, 'pager', /THE SECOND SHIFT.*(?:Unplug an amber post|[12]\/3 live · Unplug).*0:\d+/, control, /On-call handoff accepted/],
    [20, 'workstation-open', /Mask the private fields on H-204|Use workstation/, control, /Prove access without sharing/],
    [20, 'audit', /PRIVATE PREVIEW.*H-204|COPY TRAIL.*H-204/, control, /Watch the corrected purge run|Enterprise readiness verified|MISSION COMPLETE/],
    [21, 'projector-approach', /Aim the projector/, chase, /Start projector|A\/D or stick to aim/],
    [21, 'projector', /Start projector/, press, /A\/D or stick to aim/],
    [21, 'bids', /A\/D or stick to aim.*BOTH PADDLES UP AT ONCE/, control, /Series A term sheet signed/],
    [22, 'shuttle-intro', /\bKIM\b.*Skip intro/, control, /Run to whoever leaves next/],
    [22, 'shuttles', /ACQUI-HIRE RUMOR.*[012] \/ 3 safe.*leaves next/, control, /Core team retained/],
    [23, 'keynote-approach', /Direct four live shots/, chase, /Direct the broadcast|Shot 1\/4/],
    [23, 'broadcast', /Direct the broadcast/, press, /Shot 1\/4/],
    [23, 'keynote', /THE KEYNOTE.*Shot 1\/4.*One backup tape/, control, /Flagship keynote shipped/],
    [24, 'terms-folder', /Pick one thing to add/, control, /Show what you added/],
    [24, 'terms-compare', /Show what you added|Run the (?:Series B|Apex) bid/, control, /Compare both deals, then meet Mei/],
    [24, 'terms-mei', /Compare both deals, then meet Mei/, control, /Sign one before they both leave/],
    [24, 'terms-close', /Sign one before they both leave/, control, /MISSION COMPLETE/],
    [25, 'flag', /Sprint to the cab and flag it down/, chase, /Dance for Asha/],
    [25, 'rhythm', /Dance for Asha.*Human check/, control, /Recover the demo laptop/],
    [25, 'recover', /Recover the demo laptop/, chase, /Give the laptop to the new intern/],
    [25, 'asha', /Give the laptop to the new intern/, chase, /Meet Asha at the bell/],
    [25, 'bell-ring', /Meet Asha at the bell/, control, /CAMPAIGN COMPLETE/]
  ];
  const text = hud => (hud?.hudLines || []).join(' ');
  const campaignComplete = hud => hud?.hudLines?.some(l => /^25\/25\s*·\s*CAMPAIGN COMPLETE$/i.test(l));
  // These full-screen panels hide the "ACT · n/25" header, so recognise them by their own text.
  function panel(lines) {
    if (/\b[0-3] \/ 3 landed\b.*\b[0-3] \/ 3 misses\b/.test(lines)) return { number: 11, cue: 'Controlled Launch · Carts' };
    if (/01 \/ 02 PRIVATE PREVIEW HANDOFF RECEIPT H-204/.test(lines)) return { number: 20, cue: 'Show Your Work · Mask receipt' };
    if (/02 \/ 02 ACCESS PROOF SENT COPY TRAIL H-204/.test(lines)) return { number: 20, cue: 'Show Your Work · Copy trail' };
  }
  function blocked(hud) {
    return !hud?.hudLines?.length || hud.menuOpen || /(?:\+\d+\s+errors?\b|\b(?:failed|missed|retry|try again|resume from|wrong answer|incorrect|collision|jammed|caught you|too early|too late)\b)/i.test(text(hud));
  }
  function state(hud) {
    const lines = text(hud);
    if (!blocked(hud) && hud.hudLines.includes('INVOICE #204') && hud.hudLines.includes('PAID')) {
      return { number: 15, complete: true };
    }
    const number = Number(lines.match(/\bACT\s+[IVX]+\s*·\s*(\d+)\/25\b/i)?.[1]) ||
      (/\b(TEST Warm-up: seat both bots|(?:LIVE|SOLD) Seat both bots).*SEAT/.test(lines) ? 9 : panel(lines)?.number || 0);
    const complete = campaignComplete(hud) || !blocked(hud) && hud.hudLines.some(l => /^MISSION COMPLETE[! ]*$/i.test(l));
    return { number, complete: Boolean(complete) };
  }
  function match(hud, mission) {
    const lines = text(hud);
    if (!mission || state(hud).number !== mission || blocked(hud) || state(hud).complete) return;
    const rule = rules.find(([n,, cue]) => n === mission && cue.test(lines));
    if (!rule) return;
    const [, id,, action, success] = rule;
    if (action.name === 'approach_marker' && (hud.markers?.length !== 1 || !Number.isFinite(hud.markers[0].dist))) return;
    if (['drone-launch', 'workstation-open', 'bell-ring'].includes(id) && !hud.hudLines.includes('E') &&
        (hud.markers?.length !== 1 || !Number.isFinite(hud.markers[0].dist))) return;
    if (action.name === 'press_key' && !hud.hudLines.includes('E')) return;
    return { id, mission, action: { ...action }, success, start: cue(hud) };
  }
  function passed(move, hud) {
    if (!move?.start) return false;
    if (move.mission === 25 && move.success.test('CAMPAIGN COMPLETE') && campaignComplete(hud)) return true;
    if (blocked(hud)) return false;
    const { number, complete } = state(hud);
    if (number !== move.mission && !(complete && !number)) return false;
    const next = cue(hud);
    if (!next || next === move.start || (move.expected && next !== move.expected)) return false;
    if (complete) return !/\b[1-9]\d*\s+errors?\b/i.test(text(hud)) && move.success.test(text(hud));
    if (move.mission === 17 || move.mission === 8 || move.id === 'deploy' || move.start.startsWith('Stealth Mode · Devin')) {
      return move.success.test(text(hud));
    }
    const lines = hud.hudLines;
    const act = lines.findIndex(l => /^ACT\s+[IVX]+\s*·/i.test(l));
    const objectiveLines = lines.slice(act + 2, act + 4);
    if (act >= 0 && /^[A-Z]{2,}$/.test(objectiveLines[0])) return false;
    const objective = act < 0 ? next : objectiveLines.join(' ');
    if (move.id === 'shuttle-intro' || move.start === 'Acqui-Hire Rumor · Skip intro') {
      return /Run to whoever leaves next/.test(objective);
    }
    if (move.mission === 9 && move.start.includes('E: Start the bidding') &&
        move.success.test(lines[act + 1] || '')) return true;
    if (move.mission === 9 && /FOMO ROUND [1-4] \/ 4/.test(move.start) && move.success.test(objective)) return true;
    if (act >= 0 && lines[act + 1] !== move.start.split(' · ')[2]) return false;
    return move.success.test(objective) || move.success.test(next);
  }
  function cue(hud) {
    if (campaignComplete(hud)) return 'CAMPAIGN COMPLETE';
    if (blocked(hud)) return;
    if (state(hud).complete) return /CAMPAIGN COMPLETE/.test(text(hud)) ? 'CAMPAIGN COMPLETE' : 'MISSION COMPLETE';
    if (state(hud).number === 17 && /0 \/ 2 SLOTS.*Fly over two boats/.test(text(hud))) return 'Not a Feature · Bay trial';
    if (state(hud).number === 17 && /Both fixes shipped|backlog.s gone/.test(text(hud))) return 'Not a Feature · Fixes shipped';
    if (state(hud).number === 7 && hud.hudLines.includes('meetings / definitely-miles.ts')) {
      if (hud.hudLines.some(line => /^E\s+Send to Devin$/.test(line))) return 'Stealth Mode · Devin prompt';
      if (hud.hudLines.some(line => /^E\s+Confirm$/.test(line))) return 'Stealth Mode · Devin response';
    }
    if (state(hud).number === 22 && /\bKIM\b.*Skip intro/.test(text(hud))) return 'Acqui-Hire Rumor · Skip intro';
    if (state(hud).number === 9 && hud.hudLines.includes('SEAT')) {
      return text(hud).match(/(?:TEST Warm-up: seat both bots|(?:LIVE|SOLD) Seat both bots)/)?.[0];
    }
    const lines = hud.hudLines;
    const i = lines.findIndex(l => /^ACT\s+[IVX]+\s*·\s*\d+\/25$/i.test(l));
    if (i < 0) return panel(text(hud))?.cue;
    if (!lines[i + 2] || /^(ASHA|MILES|KIM|TONI|DEV|PRIYA|MEI|CASEY|ROBOTAXI|PARALLAX)$/i.test(lines[i + 1])) return;
    const goal = lines[i + 2];
    if (!/[a-z]/i.test(goal) || /^(?:N|Tab|Esc|E)$/i.test(goal)) return;
    const pieces = lines.slice(i, i + 3);
    const prompt = lines.indexOf('E', i + 3);
    if (prompt !== -1 && lines[prompt + 1]) pieces.push('E: ' + lines[prompt + 1]);
    if (hud.markers?.length) {
      const dist = hud.markers[0].dist;
      pieces.push(/green box/i.test(goal) ? `Stop at ${dist} m` : 'Waypoint');
    }
    return pieces.join(' · ').slice(0, 320);
  }
  function safeAction(action) {
    if (action?.name === control.name) return { ...control };
    if (action?.name === 'press_key' && /^(?:E|F|Space|Enter|[1-4])$/i.test(action.key)) {
      return { name: 'press_key', key: action.key, outcome: 'visual' };
    }
    if (action?.name === 'approach_marker' && !action.query &&
        (!action.interact_key || /^[EF]$/i.test(action.interact_key)) &&
        (!action.turn_left_key || action.turn_left_key === 'I') && (!action.turn_right_key || action.turn_right_key === 'O')) {
      return { ...approach, max_ms: Math.min(12000, Math.max(1000, Number(action.max_ms) || 5500)),
        stop_distance_m: Math.min(25, Math.max(1, Number(action.stop_distance_m) || 3)),
        ...(action.interact_key ? { interact_key: action.interact_key } : {}) };
    }
  }
  function enabled(run) {
    return run.origin === origin && run.storyMission && run.storyMoves && run.allowActions && run.settings.trustedInput &&
      !run.replayWorkflow && !run.devinInfo && !run.kahootInfo;
  }
  function legacyRoute(move, step) {
    const input = step?.input;
    if (move.id === 'workstation-open') {
      return ['approach_marker', 'press_key'].includes(input?.name) || /E: Use workstation/.test(step?.expected || '');
    }
    if (['drone-launch', 'bell-ring'].includes(move.id)) return input?.name === 'approach_marker';
    if (move.mission === 2) return move.id === 'chase' && input?.name === 'approach_marker';
    if (move.mission === 1) return move.id === 'laptop' && input?.name === 'press_key' && input.key === 'E' ||
      move.id === 'return' && input?.name === 'approach_marker' && input.interact_key === 'E';
    return move.mission === 7 && move.id.startsWith('field-') && step &&
      (input?.name !== control.name || /arrows to drive|Listen for a question|Respond before Priya hangs up/.test(step.expected));
  }
  async function learn(run, before, action, after) {
    if (!enabled(run) || state(before).number !== run.storyMission) return;
    const rule = match(before, run.storyMission);
    if (!rule || !passed(rule, after) || rule.action.name !== action.name ||
        rule.action.key !== action.key || rule.action.interact_key !== action.interact_key) return;
    const target = cue(before), expected = cue(after), input = safeAction(action);
    if (!target || !expected || !input || target === expected || state(after).number !== run.storyMission && !state(after).complete) return;
    if (input.name === 'approach_marker' && before.markers?.length !== 1) return;
    if (input.name === 'press_key' && !before.hudLines.includes(input.key)) return;
    const data = (await chrome.storage.local.get(routesKey))[routesKey] || {};
    const route = data[run.storyMission] ||= [];
    const existing = route.find(step => step.target === target);
    if (legacyRoute(rule, existing)) {
      Object.assign(existing, { input, expected, wins: 1, paused: false });
    } else if (existing) {
      if (existing.expected === expected && JSON.stringify(safeAction(existing.input)) === JSON.stringify(input)) existing.wins++;
      else existing.paused = true;
    } else if (route.length < 80) {
      route.push({ target, input, expected, wins: 1 });
    }
    await chrome.storage.local.set({ [routesKey]: data });
  }
  async function select(run, hud) {
    if (!enabled(run) || state(hud).number !== run.storyMission) return;
    const move = match(hud, run.storyMission);
    if (!move || !move.start || run.disabledMoves?.has(move.id)) return;
    const target = cue(hud);
    const route = (await chrome.storage.local.get(routesKey))[routesKey]?.[run.storyMission] || [];
    const index = route.findIndex(step => step.target === target);
    if (index >= 0 && !legacyRoute(move, route[index])) {
      const step = route[index];
      const action = safeAction(step.input);
      if (!action || step.paused || !step.expected || !target || run.disabledMoves?.has(target) ||
          move.action.name !== action.name || move.action.key !== action.key ||
          move.action.interact_key !== action.interact_key) return;
      if (action.name === 'approach_marker' && hud.markers?.length !== 1) return;
      if (action.name === 'press_key' && !hud.hudLines.includes(action.key)) return;
      return { ...move, id: `Mission ${run.storyMission} step ${index + 1}`, target, action, expected: step.expected, replay: true };
    }
    const saved = (await chrome.storage.local.get(storageKey))[storageKey]?.[move.id];
    if (saved?.paused && !legacyRoute(move, route[index])) return;
    move.replay = false;
    return move;
  }
  async function record(run, move, ok, before, after) {
    if (!enabled(run) || move.mission !== run.storyMission || !before ||
        !move.start || cue(before) !== move.start) return;
    ok = ok && passed(move, after);
    if (ok && before && after) await learn(run, before, move.action, after);
    if (move.target) {
      if (!ok) {
        (run.disabledMoves ||= new Set()).add(move.target);
        const data = (await chrome.storage.local.get(routesKey))[routesKey] || {};
        const step = data[run.storyMission]?.find(s => s.target === move.target);
        if (step) {
          step.paused = true;
          await chrome.storage.local.set({ [routesKey]: data });
        }
      }
      return;
    }
    if (!ok) (run.disabledMoves ||= new Set()).add(move.id);
    const data = (await chrome.storage.local.get(storageKey))[storageKey] || {};
    const prev = data[move.id];
    data[move.id] = {
      wins: (prev?.wins || 0) + Number(ok),
      misses: (prev?.misses || 0) + Number(!ok),
      paused: !ok
    };
    await chrome.storage.local.set({ [storageKey]: data });
  }
  return { select, record, passed, match, state, origin, learn, cue, blocked };
})();
