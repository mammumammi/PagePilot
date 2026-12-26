const Quest = (() => {
  const binaryLabel = /^(true|false)$/i;
  const answers = q => {
    const drag = q.members.some(m => m.kind === 'drag');
    return q.members.filter(m => !['check', 'next', 'drop'].includes(m.kind) && !(drag && m.kind === 'pin'));
  };
  const chosen = m => m.inline || m.marked || isChosen(m.el);
  const unique = list => list.length === 1 ? list[0] : undefined;
  const control = (q, kind) => unique(q.members.filter(m => m.kind === kind));
  const enabled = m => m && !m.el.disabled;
  const number = q => q.total ? `Quest ${q.index}/${q.total}` : 'Practice question';
  const key = m => JSON.stringify([m.kind, m.group, m.el.tag, m.el.type, m.el.label, m.el.scope]);
  const find = (q, original) => unique(q.members.filter(m => key(m) === key(original)));

  function snapshots(observation) {
    return Object.values(observation.routing).flatMap(frame =>
      frame.quests.map(q => ({ ...q, frameId: frame.frameId })));
  }
  function questStem(text, q) {
    let stem = text.trim();
    const labels = [...new Set(answers(q).map(m => m.el?.label || '').filter(Boolean))]
      .sort((a, b) => b.length - a.length);
    for (;;) {
      const before = stem;
      stem = stem.replace(/[\s._?!…\[\]]+$/, '');
      for (const label of labels) {
        if (stem.toLowerCase().endsWith(label.toLowerCase())) {
          stem = stem.slice(0, -label.length);
          break;
        }
      }
      if (stem === before) break;
    }
    return stem.replace(/\s+/g, ' ').replace(/[\s._?!…\[\]]+$/, '').trim();
  }
  function read(observation, uid) {
    const candidates = snapshots(observation);
    const q = uid ? unique(candidates.filter(candidate => candidate.uid === uid)) : unique(candidates);
    if (!q || q.blocked || (q.index != null && (q.index < 1 || q.index > q.total))) return;
    const elements = new Map(observation.elements.map(el => [el.id, el]));
    q.members = q.members.map(m => ({ ...m, el: elements.get(`${q.frameId}:${m.id}`) }));
    if (q.members.some(m => !m.el || !!m.el.fallbackFrame !== !!q.fallback || m.el.submitter || m.el.href)) return;
    const text = q.text.split(/\b(?:Show Answer|Check Answer|Submit Answer|Found a bug|Next Quest|Try Again)\b/i)[0].trim();
    const selectedInline = unique(q.members.filter(m => m.kind === 'choice' && m.inline && m.el.label));
    if (selectedInline) q.selected = selectedInline.el.label;
    else {
      const inline = text.match(/(True|False)\s*\]?\s*[.?!]\s*(False|True)\s*$/i);
      if (inline && inline[1].toLowerCase() !== inline[2].toLowerCase() && /\[Choice\s+Fill\]/i.test(text)) {
        q.selected = inline[1];
      }
    }
    q.stem = questStem(text, q);
    return q;
  }
  function options(observation) {
    const q = read(observation);
    if (!q || q.selected) return [];
    const pair = answers(q).filter(m => m.kind === 'choice' && binaryLabel.test(m.el.label));
    return pair.length === 2 && pair[0].el.label.toLowerCase() !== pair[1].el.label.toLowerCase()
      ? pair.map(m => m.el) : [];
  }
  function filled(original, before, after) {
    if (!options(before).includes(original)) return false;
    const from = read(before);
    const to = read(after);
    return to?.selected?.toLowerCase() === original.label.toLowerCase() && from.uid === to.uid &&
      from.index === to.index && from.total === to.total && from.stem === to.stem;
  }
  function ready(q) {
    if (!q || q.completed || !control(q, 'check') || (!q.prompt && !q.stem)) return false;
    const fields = answers(q);
    if (q.selected) return enabled(control(q, 'check')) && fields.some(m =>
      m.kind === 'choice' && m.el.label && m.el.label.toLowerCase() !== q.selected.toLowerCase());
    if (!fields.length || fields.some(m => !enabled(m) || !find(q, m))) return false;
    const kinds = new Set(fields.map(m => m.kind));
    if (kinds.size > 1 && kinds.has('choice')) return false;
    if (kinds.has('drag') && (!q.members.some(m => ['drop','pin'].includes(m.kind) && enabled(m)) ||
        fields.some(m => m.kind === 'drag' && !m.el.label))) return false;
    if (fields.some(m => m.kind === 'radio' && (!m.group || !m.el.label ||
        fields.filter(other => other.kind === 'radio' && other.group === m.group).length < 2))) return false;
    if (fields.some(m => m.kind === 'checkbox' && !m.el.label)) return false;
    return !kinds.has('choice') || (fields.length >= 2 && fields.every(m => m.el.label));
  }
  function feedback(from, to) {
    const previous = from.text.split(/(?:check|submit|verify) answers?/i)[0].trim();
    const start = to.text.startsWith(previous) ? previous.length : 0;
    const added = re => (to.text.slice(start).match(re)?.length || 0) > (from.text.slice(start).match(re)?.length || 0);
    if (added(/\b(incorrect|wrong answer|try again|not correct|not quite|failed)\b/gi)) return 'incorrect';
    if (!from.independent && !from.shared && to.total === from.total && ready(to) && (from.total ? to.index === from.index + 1 :
        from.prompt && to.prompt && from.prompt !== to.prompt)) return 'advanced';
    if (to.total != null && (from.index !== to.index || from.total !== to.total)) return;
    const next = enabled(control(to, 'next')) && !enabled(control(from, 'next'));
    const correct = added(/\b(correct|well done|quest completed?|quiz completed?|congratulations|right answer)\b/gi);
    const checkGone = !!control(from, 'check') && !control(to, 'check');
    if (!from.independent && next && (correct || checkGone)) {
      return !from.total || from.index < from.total ? 'next' : 'finished';
    }
    if ((correct || (!from.completed && to.completed)) &&
        (from.independent || !from.total || from.index === from.total)) return 'finished';
  }
  function invalid() {
    throw new Error('The AI did not choose a complete, available answer. Review this question before continuing.');
  }
  function point(x, y) {
    if (![x, y].every(v => Number.isInteger(v) && v > 0 && v < 1000)) invalid();
    return { x, y };
  }
  function makePlan(q, proposal) {
    const fields = answers(q);
    const kind = fields[0].kind;
    const steps = proposal.map(({ id, text, to, x, y }) => {
      const member = fields.find(m => m.el.id === id);
      if (!member || highRisk.test(member.el.label)) invalid();
      const { el } = member;
      switch (member.kind) {
        case 'text':
          if (!text || text.length > 120 || text !== text.trim() || /[\x00-\x1f@]|\s{2}|\d{6}|https?:|password|secret|api key/i.test(text) ||
              (['number', 'range'].includes(el.type) && !Number.isFinite(Number(text)))) invalid();
          return { member, action: { name: 'type', text }, value: text };
        case 'select': {
          const option = unique(el.options.filter(o => o.label === text || o.value === text));
          if (!option || option.disabled || !option.value || highRisk.test(option.label)) invalid();
          return { member, action: { name: 'select', value: text }, value: option.value };
        }
        case 'drag': {
          const drop = q.members.find(m => ['drop', 'pin'].includes(m.kind) && m.el.id === to);
          if (!enabled(drop) || !find(q, drop) || highRisk.test(drop.el.label) || drop.items?.includes(el.label)) invalid();
          const pin = drop.kind === 'pin' ? point(x, y) : undefined;
          return { member, drop, action: { name: 'drag_and_drop', pin } };
        }
        case 'pin':
          return { member, action: { name: 'place_pin', ...point(x, y) } };
        case 'checkbox':
        case 'radio':
          return { member, action: { name: 'check', checked: true } };
        case 'choice':
          return { member, action: { name: 'click' } };
        default: invalid();
      }
    });
    const selected = new Set(steps.map(s => s.member));
    if (!steps.length || selected.size !== steps.length) invalid();
    if (fields.some(m => ['text', 'select', 'drag', 'pin'].includes(m.kind) && !selected.has(m))) invalid();
    if (fields.some(m => m.kind === 'checkbox') && !steps.some(s => s.member.kind === 'checkbox')) invalid();
    for (const group of new Set(fields.filter(m => m.kind === 'radio').map(m => m.group))) {
      if (steps.filter(s => s.member.kind === 'radio' && s.member.group === group).length !== 1) invalid();
    }
    if (kind === 'choice' && steps.length !== 1 &&
        !/\b(select all|choose all|multiple select|multi-select|multiple answers)\b/i.test(q.text)) invalid();
    for (const member of fields) {
      if (['checkbox', 'choice'].includes(member.kind) && chosen(member) && !selected.has(member)) {
        if (member.kind === 'choice') {
          const replacement = member.inline && steps.some(step => step.member.kind === 'choice' && step.member !== member);
          if (!replacement) invalid();
          continue;
        }
        steps.unshift({ member, action: { name: 'check', checked: false } });
      }
    }
    const remaining = [], completed = [];
    for (const step of steps) {
      const { member, action, value } = step;
      const satisfied = action.name === 'check' ? member.el.checked === action.checked :
        action.name === 'click' ? chosen(member) : value !== undefined && member.el.value === value;
      (satisfied ? completed : remaining).push(step);
    }
    return { remaining, completed };
  }
  async function propose(run, observation, q) {
    const fields = answers(q);
    const binary = fields.length === 2 && options(observation).length === 2;
    let media;
    if (q.audioIndices.length) {
      if (!run.allowVision || run.settings.audio !== true) {
        throw new Error('Enable on-demand evidence and short audio samples in Settings for listening questions.');
      }
      const player = observation.videos.find(v => v.frameId === q.frameId && v.kind === 'audio' && v.localIndex === q.audioIndices[0]);
      if (!player || q.audioIndices.length !== 1) throw new Error('Open one listening question with one audio player at a time.');
      const sample = await execute(run, { name: 'analyze_video', index: player.index, audio: true }, observation);
      media = sample.media;
      if (!media.audioTranscript?.trim()) throw new Error(sample.result);
    }
    let image;
    const pins = q.members.filter(m => m.kind === 'pin');
    if (pins.length || q.diagram) {
      if (pins.length > 1) throw new Error('More than one diagram is visible. Review the question manually.');
      if (!run.allowVision) throw new Error('Enable on-demand screenshots to read the diagram or PDF.');
      const { clip, x, y, sx, sy } = observation.routing[q.frameId].layout;
      const rect = pins[0]?.el.rect || { x: x + q.diagram.x * sx, y: y + q.diagram.y * sy,
        width: q.diagram.width * sx, height: q.diagram.height * sy };
      if (rect.x < clip.x || rect.y < clip.y || rect.x + rect.width > clip.x + clip.width ||
          rect.y + rect.height > clip.y + clip.height) throw new Error('Bring the whole diagram or PDF into view before answering.');
      image = await cropScreenshot(run, rect, observation.viewport);
    }
    const members = q.members.filter(m => !['next', 'check'].includes(m.kind));
    const practiceQuestion = { binary, question: q.text, controls: members.map(({ el, kind, range, group, inline, marked }) =>
      ({ id: el.id, label: el.label, scope: el.scope, kind, group, range, options: el.options,
        selected: (inline || marked) || undefined })) };
    const input = binary ? { ...observation, practiceQuestion } : {
      url: observation.url, text: q.text, elements: members.map(m => m.el), frames: [], practiceQuestion
    };
    const response = await plan(run, input, media, image);
    if (binary && response.name === 'click') return makePlan(q, [{ id: response.id }]);
    if (!binary && response.name === 'answer_question') return makePlan(q, response.answers);
    invalid();
  }
  function pinChanged(original, current, { x, y }, unlocked) {
    return current && (unlocked || (current.pin && current.pin !== original.pin) ||
      current.markers.some(([a, b]) => Math.abs(a - x) < 50 && Math.abs(b - y) < 50 &&
        !original.markers.some(([c, d]) => a === c && b === d)));
  }
  function verified(step, before, after, last) {
    const { member, action, drop, value } = step;
    if (before.index !== after.index || before.total !== after.total || !control(after, 'check')) return false;
    const current = find(after, member);
    const unlocked = last && !enabled(control(before, 'check')) && enabled(control(after, 'check'));
    switch (action.name) {
      case 'check': return current?.el.checked === action.checked;
      case 'type':
      case 'select': return current?.el.value === value;
      case 'click': {
        if (after.selected) return after.selected.toLowerCase() === member.el.label.toLowerCase() &&
          (before.stem === after.stem || !before.selected);
        if (current && before.prompt === after.prompt && (chosen(current) || unlocked)) return true;
        return !current && before.prompt && !before.prompt.includes(member.el.label) &&
          after.prompt?.includes(member.el.label) && after.prompt.replace(member.el.label, '').replace(/[\s_.…]/g, '') === before.prompt.replace(/[\s_.…]/g, '');
      }
      case 'drag_and_drop': {
        const target = find(after, drop);
        if (action.pin) return pinChanged(drop, target, action.pin, unlocked);
        return target && (target.items.includes(member.el.label) ||
          (target.contents !== drop.contents && target.contents === member.el.label));
      }
      case 'place_pin':
        return pinChanged(member, current, action, unlocked);
    }
  }
  function advanceReady(q) {
    if (!q || control(q, 'check') || !enabled(control(q, 'next'))) return false;
    return !!(q.completed || q.selected || answers(q).some(chosen));
  }
  function walkthrough(observation) {
    const frame = unique(Object.values(observation.routing).filter(f => f.frameId && f.devin &&
      f.devin.lesson === observation.url && f.url.startsWith('https://learndevin.com/screens/')));
    if (!frame) return;
    const step = frame.devin;
    const target = observation.elements.find(el => el.id === `${frame.frameId}:${step.id}` &&
      el.inViewport && !el.disabled && !el.submitter && (!el.href || step.demoCard) && !el.fallbackFrame);
    return { step, target };
  }

  async function runWalkthrough(run, observation, current) {
    const { tabId } = run;
    const { url, routing } = observation;
    const assertLesson = page => {
      live(run);
      if (run.tabId !== tabId || page.url !== url || page.routing[0].documentId !== routing[0].documentId) {
        throw new Error('The approved Learn Devin lesson changed. Start again to review it.');
      }
      if (Date.now() - run.started >= RUN_TIME_LIMIT) throw new Error('Run time limit reached.');
    };
    const reviewEach = run.allowActions && !run.autopilot && !run.questMode;
    await approve(run, `Allow browser actions in this Learn Devin sandbox from step ${current.step.index} of ${current.step.total}? ${reviewEach ? 'Review each click.' : 'PagePilot can click tutorial Continue, numbered Next and highlighted demo controls.'} This covers the current lesson only. Progress may be recorded. Stop revokes approval.`, { siteApproval: 'Approve walkthrough' });
    run.allowActions = true;
    observation = await observe(run);
    assertLesson(observation);
    const refreshed = walkthrough(observation);
    if (!refreshed || refreshed.step.index !== current.step.index || refreshed.step.total !== current.step.total ||
        refreshed.step.guide !== current.step.guide) throw new Error('The sandbox changed during approval. Start again on the current step.');
    current = refreshed;
    for (run.step ||= 1; run.settings.unlimitedSteps || run.step <= run.settings.maxSteps; run.step++) {
      assertLesson(observation);
      const { step, target } = current;
      const label = `Learn Devin · Step ${step.index} of ${step.total}` +
        (step.part ? ` · Part ${step.part} of ${step.parts}` : '');
      log(run, `${label}\n${step.guide}`);
      if (step.index === step.total) {
        log(run, 'Reached the last sandbox step. Review it and finish the lesson on the site.', 'answer');
        return;
      }
      if (target) {
        if (reviewEach || (!step.routine && !step.highlighted)) await approve(run, `${label}: click “${target.label}” in the sandbox?\n${step.guide}`);
        await checkSpend(run);
        assertLesson(observation);
        await performPageAction(run, { name: 'click', id: target.id, automatic: true, devin: step }, observation, target);
      } else {
        await approve(run, `${label}: complete this step on the site, then choose Resume.\n${step.guide}`, { resume: true });
      }
      // The walkthrough swaps frames, sometimes keeping the same screen for several steps.
      const end = Date.now() + 8000;
      let next;
      do {
        await delay(250);
        assertLesson(observation);
        observation = await observe(run);
        assertLesson(observation);
        next = walkthrough(observation);
        if (!next) continue;
        if (next.step.total !== step.total || next.step.index < step.index || next.step.index > step.index + 1) {
          throw new Error('The sandbox moved to an unexpected step. Review it before restarting.');
        }
        const nextPart = step.part && next.step.index === step.index && (
          (next.step.parts === step.parts && next.step.part === step.part + 1) ||
          (!next.step.part && step.part + 1 === step.parts && next.step.routine));
        if ((next.step.index === step.index + 1 || nextPart) && next.step.guide !== step.guide) break;
        next = undefined;
      } while (Date.now() < end);
      if (!next) throw new Error(`${label}: could not verify the next instruction. No retry was attempted.`);
      current = next;
    }
    log(run, `Step limit reached. Resume at Learn Devin step ${current.step.index} of ${current.step.total}.`, 'answer');
  }
  async function runQuest(run, observation) {
    if (run.walkthroughUrl && run.walkthroughUrl !== observation.url) throw new Error('The requested lesson changed. Start again.');
    if ((run.allowActions || run.walkthroughUrl) && run.origin === 'https://learndevin.com' &&
        devinUrlMeta(observation.url)) {
      return Devin.run(run, observation);
    }
    const initial = snapshots(observation);
    const first = initial[0];
    const independent = first?.independent && initial.every(item => item.independent && item.uid &&
      item.frameId === first.frameId && item.fallbackIndex === first.fallbackIndex);
    const pendingQuestions = independent ? initial.filter(item => !item.completed) : [];
    let q = independent ? pendingQuestions.length && read(observation, pendingQuestions.shift().uid) : read(observation);
    const pendingAdvance = advanceReady(q);
    if (!run.allowActions || (!ready(q) && !pendingAdvance)) {
      if (run.questMode && run.allowActions && !run.walkthroughUrl) return { open: true };
      const external = observation.embeds.find(embed => embed.inViewport && embed.crossOrigin && !embed.accessible && !embed.isPdf);
      if (!external && observation.embeds.some(embed => embed.inViewport && embed.isPdf)) {
        throw new Error('The PDF viewer has no accessible quiz controls. Use a read-only task with on-demand screenshots to inspect the visible page.');
      }
      throw new Error('Open a supported practice question with a Check Answer button. ' +
        (external ? 'Open this third-party embed in its own tab: ' + (external.url || external.origin) + '. ' : 'For a third-party embed, open it in its own tab. ') +
        'Use individual review for unfamiliar controls or form submissions.');
    }
    const { origin, tabId } = run;
    const { frameId } = q;
    const top = observation.routing[0];
    const frame = observation.routing[frameId];
    const assertScope = current => {
      live(run);
      const route = current.routing[frameId];
      if (run.tabId !== tabId || new URL(current.url).origin !== origin || current.routing[0].documentId !== top.documentId ||
          !route || route.documentId !== frame.documentId || (new URL(route.url).origin !== origin && !run.embedOrigins?.includes(new URL(route.url).origin))) {
        throw new Error('The approved quest page changed. Start again to review it.');
      }
    };
    assertScope(observation);
    if (pendingAdvance && (!q.total || q.index >= q.total)) {
      log(run, `The site already confirmed the last answer (${number(q)}).`, 'answer');
      return;
    }
    await checkPrizeQuiz(run, [observation.text, ...observation.frames.map(item => item.text)].join(' '));
    await approve(run, `Allow PagePilot to finish this practice quest${frameId || q.fallback ? ' in an embedded frame' : ''} on ${/^https?:/.test(frame.url) ? new URL(frame.url).origin : origin} for this task? It may select, type, drag or pin answers, check answers and continue. Checking may record progress or use attempts. Stop revokes approval.`, { siteApproval: 'Approve quest' });
    run.quizGrant = { origin, tabId };
    let phase = pendingAdvance ? 'next' : 'choose';
    let remaining = [];
    let completed = [];
    for (run.step = 1; run.settings.unlimitedSteps || run.step <= run.settings.maxSteps; run.step++) {
      assertScope(observation);
      if (phase === 'choose' && !remaining.length) {
        ({ remaining, completed } = await propose(run, observation, q));
        if (!remaining.length) phase = 'check';
      }
      const step = remaining.shift();
      const target = step ? find(q, step.member) : control(q, phase);
      const drop = step?.drop && find(q, step.drop);
      if (!enabled(target) || (step?.drop && !enabled(drop))) throw new Error('No unique quest control is ready. Review the page before continuing.');
      await checkSpend(run);
      if (Date.now() - run.started >= RUN_TIME_LIMIT) throw new Error('Run time limit reached.');
      assertScope(observation);
      log(run, `${number(q)} · ${target.el.label || target.kind}`);
      const action = { ...(step?.action || { name: 'click' }), id: target.el.id, questId: q.uid, questKind: target.kind };
      await performPageAction(run, action, observation, target.el, drop?.el);
      const end = Date.now() + 5000;
      let result, after, next;
      do {
        await delay(200);
        after = await observe(run);
        assertScope(after);
        next = read(after, q.uid);
        if (!next) {
          const replacement = read(after);
          if (replacement?.frameId === frameId &&
              (replacement.index === q.index || (q.index != null && replacement.index === q.index + 1))) next = replacement;
        }
        if (!next) continue;
        if (next.frameId !== frameId) throw new Error('The approved quest frame changed. Start again to review it.');
        if (step) {
          if (q.prompt !== next.prompt && step.action.name !== 'click') throw new Error('The question changed before checking.');
          if (verified(step, q, next, !remaining.length) && (remaining.length || enabled(control(next, 'check'))) &&
              completed.every(prev => verified(prev, q, next, false))) result = 'selected';
        } else {
          result = feedback(q, next);
          if (phase === 'next' && result !== 'advanced') result = undefined;
        }
      } while (!result && Date.now() < end);
      if (!result) throw new Error(`Could not verify “${target.el.label || target.kind}”. Check the page; no second click was attempted.`);
      if (result === 'incorrect') throw new Error('The site marked the answer incorrect. Stopped to avoid using another attempt.');
      if (result === 'finished') {
        if (pendingQuestions.length) {
          const expected = pendingQuestions.shift();
          q = read(after, expected.uid);
          if (!ready(q) || q.text !== expected.text || q.frameId !== frameId || q.fallbackIndex !== expected.fallbackIndex) {
            throw new Error('The next practice question changed. Check it before restarting.');
          }
          observation = after;
          phase = q.selected ? 'check' : 'choose';
          completed = [];
          continue;
        }
        log(run, `The site confirmed the last answer (${number(q)}).`, 'answer');
        return;
      }
      if (step) {
        recordAnswer(run, (q.prompt || q.stem || 'Question').slice(0, 160), step.drop ? `${step.member.el.label} → ${step.drop.el?.label || 'target'}` : ['type', 'select'].includes(step.action.name) ? step.action.text || step.action.value : step.member.el.label);
        completed.push(step);
        phase = remaining.length ? 'choose' : 'check';
      } else {
        completed = [];
        phase = result === 'next' ? 'next' : next.selected ? 'check' : 'choose';
      }
      q = next;
      observation = after;
    }
    log(run, 'Stopped at the ' + run.settings.maxSteps + '-step limit.', 'warning');
  }
  // The strict reader stops rather than guess. Anything it cannot read goes to the general AI loop.
  async function run(task, observation) {
    try { return await runQuest(task, observation); } catch (error) {
      if (!task.questMode || !task.allowActions || task.walkthroughUrl || task.controller.signal.aborted ||
          !/^(?:Could not verify|No unique quest control|The question changed before|The next practice question changed|The AI did not choose)/.test(error.message)) throw error;
      return { open: true, reason: error.message };
    }
  }
  return { options, filled, runQuest: run };
})();
