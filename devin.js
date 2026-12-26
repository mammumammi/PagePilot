const devinCourses = [
  { slug: 'devin-foundations', title: 'Devin Foundations', lessons: [
    { slug: 'r-what-is-devin', type: 'Video', title: 'What is Devin?' },
    { slug: 'r-where-devin-fits', type: 'Video', title: 'Where Devin Fits in Your Workflow' },
    { slug: 'r-from-driving-to-delegating', type: 'Video', title: 'From Driving to Delegating' },
    { slug: 'r-two-mental-models', type: 'Video', title: 'Two Mental Models: Local vs. Cloud' },
    { slug: 'r-when-cloud-wins', type: 'Video', title: 'When to Reach for a Cloud Agent' },
    { slug: 'r-agents-as-workforce', type: 'Video', title: 'Agents as Workforce' },
    { slug: 'r-what-changes-for-your-team', type: 'Video', title: 'What Changes for Your Team' },
    { slug: 'knowledge-check', type: 'Knowledge Check', title: 'Knowledge Check' },
  ] },
  { slug: 'cloud-101', title: 'Cloud 101', lessons: [
    { slug: 'r-welcome', type: 'Reading', title: 'Welcome to Cloud 101' },
    { slug: 'r-deepwiki', type: 'Reading', title: 'Understand your codebase with DeepWiki' },
    { slug: 'r-ask', type: 'Reading', title: 'Ask Devin: get answers before you delegate' },
    { slug: 'r-first-session', type: 'Reading', title: 'Delegating your first session' },
    { slug: 'r-devin-review', type: 'Reading', title: 'Devin Review: an independent reviewer on every PR' },
    { slug: 's-devin-loop', type: 'Interactive', title: 'The Devin loop' },
    { slug: 'knowledge-check', type: 'Knowledge Check', title: 'Knowledge Check' },
  ] },
  { slug: 'cloud-102', title: 'Cloud 102', lessons: [
    { slug: 'v-context-management', type: 'Reading', title: 'Welcome to context management' },
    { slug: 'r-rules', type: 'Reading', title: "Rules: what's always true here" },
    { slug: 'r-skills-rules', type: 'Reading', title: 'Skills: how we do things here' },
    { slug: 'r-playbooks', type: 'Reading', title: 'Playbooks (and why we recommend skills)' },
    { slug: 'r-plugins', type: 'Reading', title: 'Plugins: how skills are managed' },
    { slug: 'r-when-to-use-which', type: 'Reading', title: 'When to use which' },
    { slug: 's-context-management', type: 'Interactive', title: 'Context management in practice' },
    { slug: 'r-how-to-prompt', type: 'Reading', title: 'How to prompt' },
    { slug: 'knowledge-check', type: 'Knowledge Check', title: 'Knowledge Check' },
  ] },
  { slug: 'cloud-103', title: 'Cloud 103', lessons: [
    { slug: 'r-what-an-acu-buys', type: 'Reading', title: 'What an Agent Compute Unit buys' },
    { slug: 'r-one-task-one-session', type: 'Reading', title: 'One task, one session' },
    { slug: 'r-where-your-usage-lives', type: 'Reading', title: 'Where your usage lives' },
    { slug: 'r-choosing-a-mode', type: 'Reading', title: 'Choosing a mode' },
    { slug: 'r-reading-session-insights', type: 'Reading', title: 'Reading Session Insights' },
    { slug: 's-session-post-mortem', type: 'Interactive', title: 'The session post-mortem' },
    { slug: 'knowledge-check', type: 'Knowledge Check', title: 'Knowledge Check' },
  ] },
  { slug: 'devin-for-admins', title: 'Devin for Admins', lessons: [
    { slug: 'r-admin-mental-model', type: 'Reading', title: 'The admin mental model' },
    { slug: 'r-users-roles-sso', type: 'Reading', title: 'Users, roles & SSO' },
    { slug: 'r-connections-integrations', type: 'Reading', title: 'Connections & integrations' },
    { slug: 's-admin-setup', type: 'Interactive', title: 'Provision a new team' },
    { slug: 'r-environments-at-scale', type: 'Reading', title: 'Environments at scale: blueprints, builds & rollout' },
    { slug: 'r-secrets-security', type: 'Reading', title: 'Secrets & security posture' },
    { slug: 'r-acu-cost-governance', type: 'Reading', title: 'ACU & cost governance' },
    { slug: 'r-context-at-scale', type: 'Reading', title: 'Context at scale: governing rules, skills & plugins' },
    { slug: 'r-analytics-roi-rollout', type: 'Reading', title: 'Analytics, ROI & rollout' },
    { slug: 's-admin-governance', type: 'Interactive', title: 'Make it work, keep it governed' },
    { slug: 'knowledge-check', type: 'Knowledge Check', title: 'Knowledge Check' },
  ] },
];

const devinCourseNotes = {
  'devin-foundations': [
    'A cloud agent (Devin Cloud) runs asynchronously in its own sandboxed cloud VM with shell, editor, browser, and network—ideal when you want to hand off a well-scoped task, walk away, and come back to a tested PR.',
    'In the Plan–Act–Verify loop, Plan scopes and investigates the work before code is written, producing a reviewable plan or prompt.',
    'Biggest adoption failure mode: treating cloud agents like a chat/autocomplete tool or handing vague, unscoped work without clear verification.',
    'Sharpest delegation filter: can you define what "done" looks like so a reviewer (or test suite) can verify the output cheaply?',
    'For tasks mixing human judgment with mechanical work: use agent research -> human decision -> agent implementation -> human review.',
    'What separates an intelligent agent from a cron job or CI script is the reasoning loop that observes outcomes, adapts to failures, and chooses next actions toward a goal.'
  ].join(' '),
  'cloud-101': [
    'Before delegating, ask DeepWiki / Ask Devin about the codebase first; it is fast and cites sources.',
    'Ask Devin only sees the indexed repository snapshot; attach external files (PDF bug reports, screenshots, logs) directly to a Devin Session, which has a live VM and attachment access.',
    'Simple delegation test: could a strong engineer who has never seen the codebase complete it from your prompt, and can the output be verified cheaply?',
    'A strong session prompt includes context, step-by-step expectations, success/verification criteria, and pointers to relevant files—without micromanaging every line.',
    'Devin Review is trustworthy even on Devin-authored PRs because Review is a separate system from sessions and evaluates the PR independently.',
    'Treat Devin Review security findings as blocking; fix before merging.'
  ].join(' '),
  'cloud-102': [
    'Rules (e.g. AGENTS.md) capture invariants that are ALWAYS true on every session, such as "Use pnpm, not npm" or "Never edit generated files".',
    'Skills (replacing legacy Playbooks) capture repeatable multi-step procedures loaded when relevant, such as bumping a dependency or running an integration test harness.',
    'If Devin never triggers a Skill that has good steps, the Skill description (trigger condition) is too vague.',
    'Cross-repo organization-wide procedures belong in an Organization Plugin so all repositories and teammates share one maintained version.',
    'Good context management reduces ACU consumption because Devin avoids wasting turns rediscovering conventions, hitting preventable errors, and redoing work.'
  ].join(' '),
  'cloud-103': [
    'ACUs (Agent Compute Units) are consumed while Devin works AND while the VM stays awake waiting for your reply before auto-sleep; once a session sleeps, ACU consumption stops until woken.',
    'Idle sessions auto-sleep after a short inactivity window and stop consuming ACUs; sending a message wakes them.',
    'XL session size flags an oversized/expensive session that stretched too far instead of being split.',
    'For independent changes, split into separate focused sessions and run them in parallel ("one task, one session").',
    'If a mid-session correction effectively re-scopes the whole ticket, kill the session and relaunch with a clean brief.',
    'Fast or Lite mode fits small, well-scoped changes you can verify cheaply. Never use Ultra to compensate for a vague prompt—fix the brief first.',
    'Every user can inspect individual session ACU cost on the Sessions / My analytics views. High ACU with very few user messages points to a task that was too large or vague for one session.'
  ].join(' '),
  'devin-for-admins': [
    'Hierarchy: Enterprise -> Organization -> Member. Repositories are granted to Organizations so members of that org get access.',
    'With SSO login-based provisioning (without SCIM), removing a user in the IdP only blocks future SSO logins; existing sessions or API keys remain active until revoked or SCIM deprovisions them.',
    'Blueprint hierarchy (highest-tier rule): Enterprise > Organization > Repository. Company-wide package-registry config belongs in an Enterprise blueprint, rolled out in Testing mode first to verify builds before enabling by default.',
    'When an ACU budget reaches its monthly cap, new sessions are blocked until the cap is raised or the next cycle resets.',
    'Guardrail action warn_user lets a message through while flagging it visibly to the user (log_only is silent; block stops it).',
    'Shared CI tokens belong in Organization-level (or Enterprise-level) secrets, never personal secrets.',
    'Day-one team onboarding order: Create org & map IdP group -> grant repos -> configure environment -> add secrets -> set budgets & guardrails -> run a verification session.',
    'Shallow answers right after granting a repo usually mean repository indexing has not completed yet.',
    'When Session Insights repeatedly flags an org skill as misleading, update or disable that skill in its Plugin.'
  ].join(' ')
};

function devinUrlMeta(url) {
  if (!url) return;
  let page;
  try { page = new URL(url); } catch { return; }
  if (page.origin !== 'https://learndevin.com' || page.username || page.password) return;
  const path = page.pathname.replace(/\/+$/, '') || '/';
  if (path === '/') return { type: 'Catalog', path };
  const courseMatch = path.match(/^\/course\/([^/]+)(?:\/lesson\/([^/]+))?$/);
  if (courseMatch) {
    const [, courseSlug, lessonSlug] = courseMatch;
    const course = devinCourses.find(item => item.slug === courseSlug);
    if (!lessonSlug) return { type: 'Course', courseSlug, course, path };
    const lesson = course?.lessons.find(item => item.slug === lessonSlug);
    const inferredType = lesson?.type ||
      (lessonSlug === 'knowledge-check' ? 'Knowledge Check' :
        lessonSlug.startsWith('s-') ? 'Interactive' : 'Reading');
    return { type: inferredType, courseSlug, lessonSlug, course, lesson, path };
  }
  const completeMatch = path.match(/^\/complete\/([^/]+)$/);
  if (completeMatch) {
    const courseSlug = completeMatch[1];
    return { type: 'Complete', courseSlug, course: devinCourses.find(item => item.slug === courseSlug), path };
  }
  const badgeMatch = path.match(/^\/badges\/([^/]+)$/);
  if (badgeMatch) return { type: 'Badge', badgeSlug: badgeMatch[1], path };
}

function devinTargetCourseFromTask(task) {
  const lower = (task || '').toLowerCase();
  if (/\b(?:devin\s+)?foundations\b/.test(lower)) return 'devin-foundations';
  if (/\bcloud[\s-]*101\b|\b101\b/.test(lower)) return 'cloud-101';
  if (/\bcloud[\s-]*102\b|\b102\b/.test(lower)) return 'cloud-102';
  if (/\bcloud[\s-]*103\b|\b103\b/.test(lower)) return 'cloud-103';
  if (/\b(?:devin\s+for\s+)?admins?\b/.test(lower)) return 'devin-for-admins';
}

function devinTaskInfo(url, task) {
  const meta = devinUrlMeta(url);
  const raw = (task || '').trim();
  if (!meta || !raw) return;
  if (/\b(?:read[\s-]?only|don['’]?t\s+(?:click|act|submit|complete|answer|automate|do)|do\s+not\s+(?:click|act|submit|complete|answer|automate|do)|without\s+(?:clicking|acting|completing|submitting))\b/i.test(raw)) {
    return;
  }
  const actionVerb = /\b(?:complete|complt|complte|cmplt|xomplt|finish|fnsh|automate|solve|pass|mark\s+complete|work\s+through|go\s+through|walk\s+through|click\s+through|continue|resume|start|run|do\s+(?:this|it|the|all)|answer\s+(?:the|all|this|every|quiz|questions?|knowledge)|take\s+(?:the\s+)?(?:quiz|knowledge\s+check|course|lesson))\b/i;
  const pureQuestion = /^(?:explain|describe|summari[sz]e|what\b|why\b|how\s+(?:does|do\s+i|is|are)|give\s+(?:me\s+)?(?:a\s+)?hint|hint\b)/i;
  if (pureQuestion.test(raw) && !/\b(?:complete|complt|complte|xomplt|finish|automate|solve)\b/i.test(raw)) {
    return;
  }
  if (!actionVerb.test(raw)) return;

  const targetCourse = devinTargetCourseFromTask(raw);
  let scope = 'lesson';
  if (/\b(?:all\s+(?:\d+\s+)?courses|every\s+course|all\s+of\s+devin\s+university|entire\s+site|everything|all\s+42\s+lessons)\b/i.test(raw) ||
      (meta.type === 'Catalog' && !targetCourse && /\b(?:all|courses)\b/i.test(raw))) {
    scope = 'all_courses';
  } else if (/\b(?:this\s+course|the\s+course|whole\s+course|full\s+course|entire\s+course|all\s+lessons|every\s+lesson|remaining\s+lessons)\b/i.test(raw) ||
      targetCourse || ['Catalog', 'Course', 'Complete', 'Badge'].includes(meta.type)) {
    scope = 'course';
  }
  if (/\bonly\s+this\s+(?:lesson|step|quiz|walkthrough|sandbox)\b/i.test(raw) &&
      !['Catalog', 'Course', 'Complete', 'Badge'].includes(meta.type)) {
    scope = 'lesson';
  }
  const needsApiKey = meta.type === 'Knowledge Check' || scope !== 'lesson';
  return { ...meta, scope, targetCourse, needsApiKey };
}

function devinTaskType(url, task) {
  return devinTaskInfo(url, task)?.type;
}

const Devin = (() => {
  function canHandle(run) {
    return !!(run?.devinInfo || (run?.origin === 'https://learndevin.com' && devinTaskInfo(run.devinUrl || '', run.task)));
  }

  function findWalkthrough(observation) {
    const frames = Object.values(observation.routing || {}).filter(f =>
      f.frameId && f.devin && f.devin.lesson === observation.url);
    if (frames.length !== 1) return;
    const frame = frames[0];
    const step = frame.devin;
    const target = step.id ? observation.elements.find(el =>
      el.id === `${frame.frameId}:${step.id}` && !el.disabled && !el.fallbackFrame) : undefined;
    return { step, target, frameId: frame.frameId };
  }

  async function waitHydrated(run, observation) {
    const end = Date.now() + 3000;
    while (observation.devinPage?.authLoading && Date.now() < end) {
      await delay(250);
      live(run);
      observation = await observe(run);
    }
    return observation;
  }

  async function clickTopElement(run, observation, targetId, description) {
    const element = observation.elements.find(el => el.id === targetId && !el.disabled);
    if (!element) throw new Error(`Could not find active Learn Devin control (${description}).`);
    await checkSpend(run);
    if (Date.now() - run.started >= RUN_TIME_LIMIT) throw new Error('Run time limit reached.');
    log(run, `Learn Devin · ${description}`);
    try {
      await performPageAction(run, { name: 'click', id: element.id, automatic: true }, observation, element);
    } catch (err) {
      if (err?.code !== 'stale') throw err;
      const fresh = await observe(run);
      if (fresh.url !== observation.url) return;
      const retryEl = fresh.elements.find(el => el.frameId === 0 && !el.disabled && el.tag === element.tag && el.label === element.label);
      if (!retryEl) throw err;
      await performPageAction(run, { name: 'click', id: retryEl.id, automatic: true }, fresh, retryEl);
    }
  }

  async function waitUrlOrStateChange(run, beforeUrl, predicate, timeoutMs = 8000) {
    const end = Date.now() + timeoutMs;
    let latest;
    while (Date.now() < end) {
      await delay(250);
      live(run);
      await settle(run).catch(() => {});
      latest = await observe(run);
      if (latest.url !== beforeUrl || (predicate && predicate(latest))) {
        return await waitHydrated(run, latest);
      }
    }
    return latest || await observe(run);
  }

  async function runInteractiveLesson(run, observation) {
    const lessonUrl = observation.url;
    const docId = observation.routing[0]?.documentId;
    const assertSameLesson = page => {
      live(run);
      if (page.url !== lessonUrl || page.routing[0]?.documentId !== docId) {
        throw new Error('The Learn Devin sandbox lesson navigated unexpectedly.');
      }
      if (Date.now() - run.started >= RUN_TIME_LIMIT) throw new Error('Run time limit reached.');
    };

    let current = findWalkthrough(observation);
    const loadEnd = Date.now() + 8000;
    while ((!current || current.step.kind === 'pending') && Date.now() < loadEnd) {
      await delay(300);
      live(run);
      observation = await observe(run);
      assertSameLesson(observation);
      current = findWalkthrough(observation);
    }
    if (!current) {
      if (observation.devinPage?.flowCompleted && observation.devinPage?.flowNextTargetId) {
        await clickTopElement(run, observation, observation.devinPage.flowNextTargetId,
          observation.devinPage.flowNextLabel || 'Continue to next lesson');
        return await waitUrlOrStateChange(run, lessonUrl, null, 8000);
      }
      throw new Error('Could not locate an active Learn Devin sandbox step. Make sure the sandbox is visible.');
    }

    const reviewEach = run.actionMode === 'review' && run.explicitReviewEach === true;
    let lastLoggedKey = '';
    for (let guard = 0; guard < 180; guard++) {
      assertSameLesson(observation);
      const { step, target } = current;
      const stepKey = `${step.index}/${step.total}:${step.kind}:${step.part || 0}:${step.guide.slice(0, 80)}`;
      if (stepKey !== lastLoggedKey) {
        lastLoggedKey = stepKey;
        const partNote = step.part ? ` · Tour ${step.part}/${step.parts}` : '';
        log(run, `Learn Devin · Step ${step.index} of ${step.total}${partNote}\n${step.guide}`);
      }

      if (step.kind === 'end' || (step.index === step.total && step.finished)) {
        observation = await observe(run);
        const nextBtnId = observation.devinPage?.flowNextTargetId;
        if (nextBtnId) {
          await clickTopElement(run, observation, nextBtnId,
            observation.devinPage.flowNextLabel || 'Finish interactive lesson');
          return await waitUrlOrStateChange(run, lessonUrl, null, 8000);
        }
        return observation;
      }

      if (step.kind === 'auto' || step.kind === 'typing' || step.kind === 'pending') {
        const waitEnd = Date.now() + 9000;
        let advanced = null;
        while (Date.now() < waitEnd) {
          await delay(250);
          observation = await observe(run);
          assertSameLesson(observation);
          const candidate = findWalkthrough(observation);
          if (!candidate) continue;
          if (candidate.step.index > step.index ||
              candidate.step.kind !== step.kind ||
              candidate.step.guide !== step.guide) {
            advanced = candidate;
            break;
          }
        }
        if (!advanced) throw new Error(`Sandbox timed out waiting on step ${step.index} of ${step.total}.`);
        current = advanced;
        continue;
      }

      if (!target) {
        await delay(300);
        observation = await observe(run);
        const retry = findWalkthrough(observation);
        if (retry?.target || (retry && retry.step.kind !== step.kind)) {
          current = retry;
          continue;
        }
        await approve(run, `Step ${step.index} of ${step.total}: complete this step on the site, then click Resume.\n\n${step.guide}`, { resume: true });
        observation = await observe(run);
        current = findWalkthrough(observation);
        if (!current) throw new Error('Sandbox state unavailable after resume.');
        continue;
      }

      if (reviewEach) {
        await approve(run, `Step ${step.index} of ${step.total}: click “${target.label || target.tag}” in the sandbox?\n\n${step.guide}`);
      }
      await checkSpend(run);
      await performPageAction(run, { name: 'click', id: target.id, automatic: true, devin: step }, observation, target);

      const waitEnd = Date.now() + 10000;
      let next = null;
      while (Date.now() < waitEnd) {
        await delay(220);
        observation = await observe(run);
        if (observation.url !== lessonUrl) return await waitHydrated(run, observation);
        assertSameLesson(observation);
        const candidate = findWalkthrough(observation);
        if (!candidate) {
          if (observation.devinPage?.flowCompleted) {
            next = { step: { index: step.total, total: step.total, kind: 'end', finished: true, guide: 'Walkthrough complete.' } };
            break;
          }
          continue;
        }
        if (candidate.step.kind === 'typing') {
          continue;
        }
        const progressed =
          candidate.step.index > step.index ||
          candidate.step.kind === 'end' ||
          (candidate.step.index === step.index && (
            candidate.step.guide !== step.guide ||
            candidate.step.part !== step.part ||
            candidate.step.kind !== step.kind ||
            (candidate.target && candidate.target.label !== target.label) ||
            (candidate.target && candidate.target.rect?.x !== target.rect?.x) ||
            (candidate.target && candidate.target.rect?.y !== target.rect?.y)
          ));
        if (progressed) {
          next = candidate;
          break;
        }
      }
      if (!next) throw new Error(`Step ${step.index} of ${step.total}: could not verify walkthrough transition.`);
      current = next;
    }
    throw new Error('Interactive walkthrough exceeded safety step cap.');
  }

  async function chooseQuizAnswer(run, courseSlug, quiz, enabledChoices) {
    if (!run.settings.apiKey) {
      throw new Error('Save your OpenAI API key in Settings to answer Learn Devin Knowledge Checks.');
    }
    const preferred = run.settings.model;
    if (ModelSettings.isRetired(preferred)) throw new Error(ModelSettings.retiredMessage);
    const model = run.settings.economy ? ModelSettings.economyModel : preferred;
    const rates = run.settings.prices[model];
    if (!Array.isArray(rates)) throw new Error('Add estimated prices for ' + model + ' in Settings before using it.');
    await checkSpend(run);
    if (run.usage.tokens >= run.settings.maxTokens || run.usage.calls >= HARD_STEP_LIMIT ||
        Date.now() - run.started >= RUN_TIME_LIMIT) {
      throw new Error('Run budget reached before answering Knowledge Check question.');
    }

    const course = devinCourses.find(c => c.slug === courseSlug);
    const notes = devinCourseNotes[courseSlug] || '';
    const systemPrompt = [
      'You are answering a Devin University multiple-choice Knowledge Check question.',
      'Select the single best answer based strictly on official Devin / Cognition concepts from the course.',
      'Respond with JSON only: {"choice": <0-based integer index into enabledChoices>}.'
    ].join(' ');
    const userPayload = JSON.stringify({
      course: course?.title || courseSlug,
      courseKeyConcepts: notes,
      question: quiz.prompt,
      enabledChoices: enabledChoices.map((c, idx) => ({ index: idx, text: c.label }))
    });

    run.usage.calls++;
    let rawText = '';
    if (ModelSettings.usesReasoning(model)) {
      const response = await api(run, 'responses', {
        model, max_output_tokens: 400, store: false,
        reasoning: { effort: run.settings.reasoningEffort || 'low' },
        instructions: systemPrompt,
        input: [{ role: 'user', content: [{ type: 'input_text', text: userPayload }] }]
      });
      await recordUsage(run, response, rates);
      rawText = (response.output || [])
        .flatMap(item => item.content || [])
        .map(part => part.text || '')
        .join(' ')
        .trim();
    } else {
      const response = await api(run, 'chat/completions', {
        model, max_completion_tokens: 200,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPayload }
        ]
      });
      await recordUsage(run, response, rates);
      rawText = response.choices?.[0]?.message?.content?.trim() || '';
    }
    debugLog(run, `Quiz AI response (${model}): ${rawText.slice(0, 120)}; tokens=${run.usage.tokens}/${run.settings.maxTokens}`);
    let parsed;
    try {
      const match = rawText.match(/\{[\s\S]*\}/);
      parsed = JSON.parse(match ? match[0] : rawText);
    } catch {
      const num = rawText.match(/\b(\d+)\b/);
      parsed = num ? { choice: Number(num[1]) } : null;
    }
    const idx = Number(parsed?.choice);
    if (!Number.isInteger(idx) || idx < 0 || idx >= enabledChoices.length) {
      return enabledChoices[0];
    }
    return enabledChoices[idx];
  }

  async function runKnowledgeCheck(run, observation) {
    const quizUrl = observation.url;
    const courseSlug = observation.devinPage?.courseSlug || devinUrlMeta(quizUrl)?.courseSlug || '';
    const correctMemory = new Map();
    let retakes = 0;

    for (let guard = 0; guard < 80; guard++) {
      live(run);
      observation = await waitHydrated(run, observation);
      if (observation.url !== quizUrl) return observation;
      const dp = observation.devinPage;
      const quiz = dp?.quiz;
      if (!quiz) {
        await delay(300);
        observation = await observe(run);
        if (!observation.devinPage?.quiz) return observation;
        continue;
      }

      if (quiz.mode === 'results') {
        // Allow signed-in /api/quizzes/attempts response to settle so retake/pass UI is final.
        await delay(600);
        observation = await observe(run);
        const finalQuiz = observation.devinPage?.quiz || quiz;
        if (!finalQuiz.passed && finalQuiz.retakeTargetId && retakes < 2) {
          retakes++;
          log(run, `Knowledge Check score ${finalQuiz.scoreText || ''}; retaking with verified answers…`);
          await clickTopElement(run, observation, finalQuiz.retakeTargetId, 'Retake quiz');
          observation = await waitUrlOrStateChange(run, quizUrl, p => p.devinPage?.quiz?.mode === 'question', 6000);
          continue;
        }
        log(run, `Knowledge Check completed (${finalQuiz.scoreText || 'passed'}).`);
        if (finalQuiz.finishTargetId) {
          await clickTopElement(run, observation, finalQuiz.finishTargetId, finalQuiz.finishLabel || 'Finish course');
          observation = await waitUrlOrStateChange(run, quizUrl, null, 8000);
        }
        return observation;
      }

      if (quiz.answeredCorrect) {
        const rightChoice = quiz.choices?.find(c => c.correct);
        if (rightChoice && quiz.prompt) correctMemory.set(quiz.prompt, rightChoice.label);
        if (quiz.nextTargetId) {
          const prevProgress = quiz.progressText;
          await clickTopElement(run, observation, quiz.nextTargetId, quiz.nextLabel || 'Next question');
          observation = await waitUrlOrStateChange(
            run,
            quizUrl,
            p => p.devinPage?.quiz?.mode === 'results' || p.devinPage?.quiz?.progressText !== prevProgress,
            6000
          );
          continue;
        }
      }

      const enabledChoices = (quiz.choices || []).filter(c => !c.disabled && c.targetId);
      if (!enabledChoices.length) {
        await delay(300);
        observation = await observe(run);
        continue;
      }

      let chosen;
      const remembered = quiz.prompt && correctMemory.get(quiz.prompt);
      if (remembered) {
        chosen = enabledChoices.find(c => c.label === remembered);
      }
      if (!chosen && enabledChoices.length === 1) {
        chosen = enabledChoices[0];
      }
      if (!chosen) {
        chosen = await chooseQuizAnswer(run, courseSlug, quiz, enabledChoices);
      }

      const qLabel = quiz.progressText || 'Question';
      await clickTopElement(run, observation, chosen.targetId, `${qLabel} · “${chosen.label.slice(0, 70)}”`);

      const checkEnd = Date.now() + 5000;
      while (Date.now() < checkEnd) {
        await delay(200);
        observation = await observe(run);
        const afterQuiz = observation.devinPage?.quiz;
        if (!afterQuiz || afterQuiz.mode === 'results' || afterQuiz.answeredCorrect) break;
        const updatedChoice = afterQuiz.choices?.find(c => c.index === chosen.index);
        if (updatedChoice?.disabled || updatedChoice?.wrong) break;
      }
      const verifiedQuiz = observation.devinPage?.quiz;
      if (verifiedQuiz?.answeredCorrect) {
        const rightChoice = verifiedQuiz.choices?.find(c => c.correct) || chosen;
        if (quiz.prompt) correctMemory.set(quiz.prompt, rightChoice.label);
      }
    }
    throw new Error('Knowledge Check exceeded step limit.');
  }

  async function run(run, observation) {
    const info = run.devinInfo || devinTaskInfo(observation.url, run.task) || {
      ...(devinUrlMeta(observation.url) || {}),
      scope: 'lesson'
    };
    let scope = info.scope || 'lesson';
    let targetCourse = info.targetCourse;

    if (!run.siteApproval) {
      const scopeDesc = scope === 'all_courses' ? 'all unfinished Devin University courses' :
        scope === 'course' ? 'this Devin University course' : 'this Learn Devin task';
      await approve(
        run,
        `Allow PagePilot to automate ${scopeDesc} on https://learndevin.com in this tab? Progress and quiz completions may be saved to your account. Stop revokes approval.`,
        { siteApproval: 'Approve Learn Devin task' }
      );
      run.allowActions = true;
      run.siteApproval = { origin: 'https://learndevin.com', tabId: run.tabId };
      observation = await observe(run);
    }

    observation = await waitHydrated(run, observation);
    let completedItems = 0;

    for (let navStep = 0; navStep < 90; navStep++) {
      live(run);
      if (Date.now() - run.started >= RUN_TIME_LIMIT) throw new Error('Run time limit reached.');
      observation = await waitHydrated(run, observation);
      const dp = observation.devinPage;
      const meta = devinUrlMeta(observation.url);
      if (!dp || !meta) {
        throw new Error('Left Learn Devin course pages; stopping automation.');
      }
      debugLog(run, `Learn Devin [${dp.kind}] url=${new URL(observation.url).pathname} scope=${scope}`);

      if (dp.kind === 'catalog') {
        const chosenCourse = targetCourse
          ? dp.courses?.find(c => c.slug === targetCourse)
          : (dp.courses?.find(c => c.status === 'progress') || dp.courses?.find(c => c.status !== 'done'));
        if (!chosenCourse) {
          log(run, 'All 5 Devin University courses are completed!', 'answer');
          return;
        }
        if (targetCourse && chosenCourse.status === 'done' && scope !== 'all_courses') {
          log(run, `${chosenCourse.title} is already marked Completed.`, 'answer');
          return;
        }
        const beforeUrl = observation.url;
        await clickTopElement(run, observation, chosenCourse.targetId, `Open course: ${chosenCourse.title}`);
        observation = await waitUrlOrStateChange(run, beforeUrl, null, 8000);
        continue;
      }

      if (dp.kind === 'badge') {
        const nextCourse = dp.courseLinks?.[0];
        if (!nextCourse?.targetId) {
          log(run, 'All prerequisite courses on this badge page are complete. Take any timed certification exam directly on the site.', 'answer');
          return;
        }
        const beforeUrl = observation.url;
        await clickTopElement(run, observation, nextCourse.targetId, `Open course: ${nextCourse.label}`);
        observation = await waitUrlOrStateChange(run, beforeUrl, null, 8000);
        continue;
      }

      if (dp.kind === 'course') {
        const nextLesson = dp.lessons?.find(l => l.state === 'progress') || dp.lessons?.find(l => l.state !== 'done');
        if (!nextLesson) {
          const courseTitle = meta.course?.title || dp.courseSlug;
          if (scope === 'all_courses') {
            targetCourse = undefined;
            await chrome.tabs.update(run.tabId, { url: 'https://learndevin.com/' });
            observation = await waitUrlOrStateChange(run, observation.url, null, 8000);
            continue;
          }
          log(run, `All lessons in ${courseTitle} are already completed!`, 'answer');
          return;
        }
        const beforeUrl = observation.url;
        await clickTopElement(run, observation, nextLesson.targetId, `Start lesson: ${nextLesson.title}`);
        observation = await waitUrlOrStateChange(run, beforeUrl, null, 8000);
        continue;
      }

      if (dp.kind === 'lesson') {
        // When completing a full course, skip already-completed lessons if an unfinished sidebar lesson exists.
        if (scope !== 'lesson' && dp.alreadyCompleted) {
          const unfinishedSide = dp.sidebar?.find(s => !s.done && !s.active && s.targetId);
          if (unfinishedSide) {
            const beforeUrl = observation.url;
            await clickTopElement(run, observation, unfinishedSide.targetId, `Jump to unfinished lesson: ${unfinishedSide.title}`);
            observation = await waitUrlOrStateChange(run, beforeUrl, null, 8000);
            continue;
          }
        }
        if (dp.optionalReadingOpen === false && dp.optionalReadingTargetId) {
          await clickTopElement(run, observation, dp.optionalReadingTargetId, 'Expand optional reading');
          await delay(250);
          observation = await observe(run);
        }
        const completeId = observation.devinPage?.completeTargetId;
        if (!completeId) throw new Error('Could not find the lesson completion button on this page.');
        const lessonTitle = observation.devinPage?.title || meta.lesson?.title || dp.lessonSlug;
        const beforeUrl = observation.url;
        await clickTopElement(run, observation, completeId, observation.devinPage.completeLabel || 'Mark complete & continue');
        completedItems++;
        observation = await waitUrlOrStateChange(run, beforeUrl, null, 8000);
        if (scope === 'lesson') {
          log(run, `Completed lesson “${lessonTitle}”.`, 'answer');
          return;
        }
        continue;
      }

      if (dp.kind === 'sandbox') {
        const lessonTitle = meta.lesson?.title || dp.lessonSlug;
        if (scope !== 'lesson' && dp.flowCompleted) {
          const unfinishedSide = dp.sidebar?.find(s => !s.done && !s.active && s.targetId);
          if (unfinishedSide) {
            const beforeUrl = observation.url;
            await clickTopElement(run, observation, unfinishedSide.targetId, `Jump to unfinished lesson: ${unfinishedSide.title}`);
            observation = await waitUrlOrStateChange(run, beforeUrl, null, 8000);
            continue;
          }
        }
        observation = await runInteractiveLesson(run, observation);
        completedItems++;
        if (scope === 'lesson') {
          log(run, `Completed interactive walkthrough “${lessonTitle}”.`, 'answer');
          return;
        }
        continue;
      }

      if (dp.kind === 'quiz') {
        observation = await runKnowledgeCheck(run, observation);
        completedItems++;
        if (scope === 'lesson') {
          const courseTitle = meta.course?.title || dp.courseSlug;
          log(run, `Passed the ${courseTitle} Knowledge Check!`, 'answer');
          return;
        }
        continue;
      }

      if (dp.kind === 'complete') {
        await delay(500);
        observation = await observe(run);
        const completePage = observation.devinPage || dp;
        const courseTitle = meta.course?.title || completePage.courseSlug;
        if (completePage.retakeLinks?.length && scope !== 'lesson') {
          const retake = completePage.retakeLinks[0];
          if (retake.targetId) {
            const beforeUrl = observation.url;
            await clickTopElement(run, observation, retake.targetId, retake.label || 'Retake quiz to pass');
            observation = await waitUrlOrStateChange(run, beforeUrl, null, 8000);
            continue;
          }
        }
        if (completePage.primaryHref?.startsWith(`/course/${completePage.courseSlug}/lesson/`) && completePage.primaryTargetId && scope !== 'lesson') {
          const beforeUrl = observation.url;
          await clickTopElement(run, observation, completePage.primaryTargetId, completePage.primaryLabel || 'Continue unfinished lesson');
          observation = await waitUrlOrStateChange(run, beforeUrl, null, 8000);
          continue;
        }
        if (scope === 'all_courses') {
          targetCourse = undefined;
          await chrome.tabs.update(run.tabId, { url: 'https://learndevin.com/' });
          observation = await waitUrlOrStateChange(run, observation.url, null, 8000);
          continue;
        }
        log(run, `Completed ${courseTitle}! ${completePage.stats ? '(' + completePage.stats + ')' : ''}`.trim(), 'answer');
        return;
      }

      throw new Error(`Unsupported Learn Devin page state (${dp.kind}).`);
    }
    log(run, `Completed ${completedItems} Learn Devin item(s); reached navigation limit.`, 'answer');
  }

  return { canHandle, findWalkthrough, run };
})();
