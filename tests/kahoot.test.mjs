import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import test from 'node:test';

const code = readFileSync(new URL('../kahoot.js', import.meta.url), 'utf8');
const url = 'https://kahoot.it/solo/03030033';
const origin = new URL(url).origin;

function event() {
  const listeners = new Set();
  return {
    addListener: listener => listeners.add(listener),
    removeListener: listener => listeners.delete(listener),
    emit: (...args) => { for (const listener of listeners) listener(...args); },
  };
}

function harness({ apiKey = 'fixture', initial = {}, modelChoices = [], trustedInput = true, preparedPoint, allowVision, reasoning, dom } = {}) {
  const logs = [], messages = [], input = [], approvals = [], requests = [];
  let injectedNickname;
  const state = structuredClone(initial);
  const connected = event(), updated = event();
  const workerPort = {
    sender: { tab: { id: 1 }, frameId: 0, documentId: 'fixture-doc', url },
    onMessage: event(), onDisconnect: event(),
    disconnect() { this.onDisconnect.emit(); },
    postMessage(message) {
      messages.push(message);
      if (message.type === 'start') start.resolve();
      if (message.type === 'pick') pick.resolve(message);
      if (message.type === 'stop') this.onMessage.emit({ type: 'stopped' });
    },
  };
  const start = Promise.withResolvers();
  const pick = Promise.withResolvers();
  const click = Promise.withResolvers();
  const ctx = {
    controller: new AbortController(), origin, tabId: 1, started: Date.now(), allowVision,
    settings: { apiKey, trustedInput, model: 'fixture', economy: true,
      prices: { fixture: [0, 0, 0], 'economy-fixture': [0, 0, 0] }, maxTokens: 1000 },
    usage: { tokens: 0, calls: 0 },
  };
  const sandbox = createContext({
    URL, AbortController, AbortSignal, crypto, structuredClone, setTimeout, clearTimeout, setInterval, clearInterval,
    HARD_STEP_LIMIT: 100, RUN_TIME_LIMIT: 900000,
    ModelSettings: { usesReasoning: () => reasoning, economyModel: 'economy-fixture' },
    approve: async (_, text) => { approvals.push(text); },
    live: run => run.controller.signal.throwIfAborted(),
    log: (_, text) => logs.push(text),
    checkSpend: async () => {},
    recordUsage: async () => {},
    ensureDebugger: async () => true,
    cdpSend: async (_, command, data) => {
      input.push({ command, ...data });
      if (data.type === 'mouseReleased' || command === 'Input.insertText') click.resolve();
    },
    api: async (_, endpoint, body) => {
      const choice = modelChoices[requests.length];
      requests.push(structuredClone({ endpoint, body }));
      if (choice instanceof Error) throw choice;
      const text = JSON.stringify({ choice });
      return reasoning ? { output: [{ content: [{ text }] }] } : { choices: [{ message: { content: text } }] };
    },
    chrome: {
      runtime: { onConnect: connected },
      tabs: { onUpdated: updated, get: async () => ({ url, active: true }) },
      scripting: {
        executeScript: async ({ func, target, args: [name, , , nickname] }) => {
          if (func.name === 'clickPoint') {
            assert.equal(target.documentIds[0], 'fixture-doc');
            return [{ result: preparedPoint }];
          }
          injectedNickname = nickname;
          if (dom) dom.install(func, [name, ...dom.args.slice(1)]);
          workerPort.name = name;
          connected.emit(workerPort);
          return [{ result: true }];
        },
      },
      storage: { local: {
        get: async () => structuredClone(state),
        set: async snapshot => Object.assign(state, structuredClone(snapshot)),
      } },
    },
  });
  return { Kahoot: runInContext(code + '; Kahoot', sandbox), ctx, state, logs, messages, approvals, requests,
    get nickname() { return injectedNickname; },
    started: start.promise, picked: pick.promise, clicked: click.promise, input, send: workerPort.onMessage.emit };
}

function questionDOM(question, labels, image) {
  const nodes = selector => {
    const attrs = new Map();
    return {
    isConnected: true, localName: 'button', closest: () => null, matches: tag => tag === 'button',
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 10, height: 10 }),
    getAttribute: name => name === 'data-functional-selector' ? selector : attrs.get(name) ?? null,
    setAttribute: (name, value) => attrs.set(name, value), removeAttribute: name => attrs.delete(name),
    querySelectorAll: () => [], querySelector: () => null
    };
  };
  let observer, overlay, onClick, outcome, board, now = 0;
  const timers = new Map(), clicks = [];
  const next = { ...nodes('nano-next-button'), contains: () => true, click() { clicks.push('Next'); } };
  const title = { ...nodes('block-title'), innerText: question };
  const buttons = labels.map((innerText, i) => ({ ...nodes('answer-' + i), innerText,
    contains: () => true, compareDocumentPosition: other => buttons.indexOf(other) > i ? 4 : 2, click() { clicks.push(innerText); } }));
  const block = { ...nodes('nano-game-block-2-active'), querySelectorAll(selector) {
    if (selector === 'correct' && outcome && !board) return [nodes('nano-result-banner-correct')];
    if (selector === 'points' && outcome && !board) return [{ ...nodes('points'), innerText: '+ 1000' }];
    if (selector === 'scoreboard' && board) return [{ ...nodes('scoreboard'), querySelectorAll: selector =>
      selector === 'score' ? [{ ...nodes('score'), innerText: '1000' }] : [] }];
    if (selector === 'prompt') return [title];
    if (selector === 'options') return buttons;
    if (selector.startsWith('img')) return [{ currentSrc: image, getAttribute: () => null }];
    return [];
  } };
  const messages = [];
  const port = { onMessage: event(), onDisconnect: event(), postMessage: message => messages.push(message) };
  const seed = Object.fromEntries(['active', 'correct', 'incorrect', 'next', 'scoreboard', 'cover', 'resume', 'join',
    'question', 'choices', 'choiceText', 'countdown', 'points', 'score'].map(key => [key, []]));
  Object.assign(seed, { active: ['active'], question: ['prompt'], choices: ['options'], correct: ['correct'],
    next: ['next'], scoreboard: ['scoreboard'], points: ['points'], score: ['score'] });
  const sandbox = createContext({
    URL, location: new URL(url), performance: { now: () => now },
    chrome: { runtime: { connect: () => port } },
    document: { querySelector: () => null, querySelectorAll: selector => selector === 'active' ? [block] :
      selector === 'next' && outcome ? [next] : [], elementFromPoint: () => block,
      createElement: () => ({ style: {}, setAttribute() {}, remove() { this.removed = true; } }),
      head: { append() {} }, body: { append(el) { overlay = el; } } },
    getComputedStyle: () => ({ visibility: 'visible' }), CSS: { escape: text => text },
    Node: { DOCUMENT_POSITION_FOLLOWING: 4 },
    window: { addEventListener(_, callback) { onClick = callback; }, removeEventListener() { onClick = null; } },
    MutationObserver: class { constructor(callback) { observer = callback; } observe() {} disconnect() {} },
    queueMicrotask: callback => callback(), setInterval() {}, clearInterval() {},
    setTimeout(callback, delay) { const handle = {}; timers.set(handle, { callback, at: now + delay }); return handle; },
    clearTimeout: handle => timers.delete(handle)
  });
  return { args: [null, seed, origin, 'PagePilot12345'], buttons, clicks, messages, port,
    get overlay() { return overlay; },
    trustedAnswer(index) { onClick({ isTrusted: true, target: buttons[index] }); },
    feedback() { outcome = true; observer(); },
    scoreboard() { board = true; observer(); },
    advance(ms) {
      now += ms;
      for (const [handle, { callback, at }] of timers) if (at <= now) { timers.delete(handle); callback(); }
    },
    install(func, args) { runInContext('(' + func.toString() + ')', sandbox)(...args); } };
}

test('ignores a saved answer, shows the AI pick for 450 ms, and pauses 900 ms before each Next', async () => {
    const image = 'https://images-cdn.kahoot.it/one.png';
    const key = JSON.stringify(['what is printed?', ['A', 'B'], [image]]);
    const dom = questionDOM('What is printed?', ['B', 'A'], image);
    const setup = harness({ dom, initial: { kahootAnswerBank: { [key]: { answerText: 'B' } } } });
    const run = setup.Kahoot.run(setup.ctx);
    await setup.started;
    try {
      dom.port.onMessage.emit(setup.messages[0]);
      assert.equal(setup.messages[0].bank, undefined);
      const request = dom.messages.find(message => message.type === 'question');
      assert.ok(request);
      assert.deepEqual(dom.clicks, []);
      dom.port.onMessage.emit({ type: 'analyzing', id: request.id, imageSent: true });
      assert.match(dom.overlay.textContent, /analyzing question\.\.\. \+ code image/);
      assert.equal(dom.overlay.style.pointerEvents, 'none');
      dom.port.onMessage.emit({ type: 'pick', id: request.id, index: 1, model: 'fixture', imageSent: true });
      assert.equal(dom.overlay.textContent, 'PagePilot AI (fixture) → "A"');
      assert.equal(dom.buttons[1].getAttribute('data-pagepilot-kahoot-picked'), '');
      dom.advance(449);
      assert.equal(dom.messages.some(message => message.type === 'trustedClick'), false);
      dom.advance(1);
      assert.equal(dom.messages.find(message => message.type === 'trustedClick')?.answerText, 'A');
      assert.deepEqual(dom.clicks, []);
      dom.trustedAnswer(1);
      assert.equal(dom.messages.find(message => message.type === 'clicked')?.source, 'ai');
      dom.feedback();
      assert.match(dom.overlay.textContent, /Correct · \+ 1000/);
      dom.advance(899);
      assert.equal(dom.messages.filter(message => message.type === 'trustedClick').length, 1);
      dom.advance(1);
      assert.equal(dom.messages.filter(message => message.type === 'trustedClick' && message.next).length, 1);
      dom.scoreboard();
      assert.match(dom.overlay.textContent, /Correct · Score: 1000/);
      dom.advance(899);
      assert.equal(dom.messages.filter(message => message.type === 'trustedClick' && message.next).length, 1);
      dom.advance(1);
      assert.equal(dom.messages.filter(message => message.type === 'trustedClick' && message.next).length, 2);
    } finally {
      setup.ctx.controller.abort();
      await run;
    }
});

test('Stop removes the overlay and highlight and cancels a pending answer click', async () => {
  const dom = questionDOM('Prompt', ['A', 'B']);
  const setup = harness({ dom });
  const run = setup.Kahoot.run(setup.ctx);
  await setup.started;
  try {
    dom.port.onMessage.emit(setup.messages[0]);
    const { id } = dom.messages.find(message => message.type === 'question');
    dom.port.onMessage.emit({ type: 'pick', id, index: 0, model: 'fixture' });
    dom.port.onMessage.emit({ type: 'stop' });
    dom.advance(1000);
    assert.deepEqual(dom.clicks, []);
    assert.equal(dom.messages.some(message => message.type === 'trustedClick'), false);
    assert.equal(dom.buttons[0].getAttribute('data-pagepilot-kahoot-picked'), null);
    assert.equal(dom.overlay.removed, true);
  } finally {
    setup.ctx.controller.abort();
    await run;
  }
});

test('without an OpenAI key the runner stops before approval, injection, or input', async () => {
  const setup = harness({ apiKey: null, initial: { kahootAnswerBank: { prompt: { answerText: 'A' } } } });
  await assert.rejects(setup.Kahoot.run(setup.ctx), /Add an OpenAI API key/);
  assert.deepEqual(setup.approvals, []);
  assert.deepEqual(setup.messages, []);
  assert.deepEqual(setup.input, []);
});

test('with trusted input off the runner stops rather than falling back to DOM clicks', async () => {
  const setup = harness({ trustedInput: false });
  await assert.rejects(setup.Kahoot.run(setup.ctx), /Enable “Use Chrome Debugger”/);
  assert.deepEqual(setup.messages, []);
  assert.deepEqual(setup.input, []);
});

test('an empty media placeholder does not block an AI request for a text question', async () => {
  const dom = questionDOM('What was Rust named after?', ['A', 'B']);
  const setup = harness({ dom, apiKey: 'fixture' });
  const run = setup.Kahoot.run(setup.ctx);
  await setup.started;
  try {
    dom.port.onMessage.emit(setup.messages[0]);
    const request = dom.messages.find(message => message.type === 'question');
    assert.equal(request?.question, 'What was Rust named after?');
    assert.equal(request.media.length, 0);
  } finally {
    setup.ctx.controller.abort();
    await run;
  }
});

test('routes only Kahoot HTTPS solo assignments', () => {
  const { Kahoot } = harness();
  assert.equal(Kahoot.isKahootSoloUrl(url), true);
  assert.equal(Kahoot.kahootTaskInfo(url, ' Play ').needsApiKey, true);
  assert.equal(Kahoot.kahootTaskInfo(url, ' Play ').task, 'Play');
  for (const other of ['https://kahoot.it/', 'https://kahoot.it/solo/', 'http://kahoot.it/solo/x',
    'https://kahoot.it.example/solo/x', 'https://user@kahoot.it/solo/x', 'not a URL']) {
    assert.equal(Kahoot.isKahootSoloUrl(other), false);
  }
});

test('reuses the saved profile and flushes confirmed answers and timings on Stop', async () => {
  const selector = 'span[data-functional-selector="custom-heading"]';
  const setup = harness({ initial: { kahootSiteProfiles: { [origin]: { question: { [selector]: { selector, hitCount: 3 } } } } } });
  const run = setup.Kahoot.run(setup.ctx);
  await setup.started;
  assert.equal(setup.messages[0].profile.question[selector].hitCount, 3);
  setup.send({ type: 'learn', updates: [{ category: 'question', selector, hitCount: 4 }] });
  setup.send({ type: 'clicked', id: 1, source: 'ai', question: 'Prompt', answerText: 'Option', llmToClickMs: 1 });
  setup.send({ type: 'feedback', id: 1, key: 'prompt', result: 'correct', clickToFeedbackMs: 6,
    answer: { question: 'Prompt', answerText: 'Option', answerSelector: 'button[data-functional-selector="answer-0"]' } });
  setup.ctx.controller.abort();
  await run;
  assert.equal(setup.messages.at(-1).type, 'stop');
  assert.equal(setup.state.kahootSiteProfiles[origin].question[selector].hitCount, 4);
  assert.equal(setup.state.kahootAnswerBank.prompt.answerText, 'Option');
  assert.equal(setup.state.kahootTelemetry.questions[0].clickToFeedbackMs, 6);
  assert.match(setup.logs.at(-1), /1 answered, 1 correct/);
});

test('reports no answers when the quiz ends before any question', async () => {
  const setup = harness();
  const run = setup.Kahoot.run(setup.ctx);
  await setup.started;
  setup.send({ type: 'finished', reason: 'No question shown.' });
  await run;
  assert.equal(setup.state.kahootTelemetry.questions.length, 0);
  assert.match(setup.logs.at(-1), /No question shown\. 0 answered, 0 correct/);
});

test('two invalid OpenAI choices stop without clicking or teaching the answer bank', async () => {
  const setup = harness({ apiKey: 'fixture', modelChoices: [99, 99] });
  const run = setup.Kahoot.run(setup.ctx);
  await setup.started;
  setup.send({ type: 'question', id: 7, question: 'Unknown', choices: ['A', 'B'] });
  await run;
  assert.equal(setup.requests.length, 2);
  assert.ok(!setup.messages.some(message => message.type === 'pick'));
  assert.equal(Object.keys(setup.state.kahootAnswerBank).length, 0);
  assert.ok(setup.logs.some(text => text.includes('Model did not select a valid choice.')));
  assert.match(setup.logs.at(-1), /no choice was clicked/);
});

for (const reasoning of [false, true]) {
  test(`sends the Kahoot question image and uses an AI pick after a retry (${reasoning ? 'Responses' : 'Chat'})`, async () => {
    const setup = harness({ apiKey: 'fixture', modelChoices: [new Error('temporary error'), 1], allowVision: true, reasoning });
    const run = setup.Kahoot.run(setup.ctx);
    await setup.started;
    const image = 'https://images-cdn.kahoot.it/example.png?width=600';
    setup.send({ type: 'question', id: 7, question: 'What is printed?', choices: ['A', 'B'], media: [image] });
    const picked = await setup.picked;
    assert.equal(picked.index, 1);
    assert.equal(picked.model, 'fixture');
    assert.equal(picked.imageSent, true);
    assert.equal(setup.requests.length, 2);
    for (const { endpoint, body } of setup.requests) {
      assert.equal(endpoint, reasoning ? 'responses' : 'chat/completions');
      const parts = reasoning ? body.input[0].content : body.messages[1].content;
      assert.match(parts[0].text, /What is printed/);
      assert.equal(body.model, 'fixture');
      assert.deepEqual(JSON.parse(parts[0].text).choices, [{ index: 0, text: 'A' }, { index: 1, text: 'B' }]);
      assert.deepEqual(parts[1], reasoning ? { type: 'input_image', image_url: image, detail: 'high' } :
        { type: 'image_url', image_url: { url: image, detail: 'high' } });
    }
    setup.ctx.controller.abort();
    await run;
  });
}

test('does not send question media without vision permission', async () => {
  const setup = harness({ apiKey: 'fixture' });
  const run = setup.Kahoot.run(setup.ctx);
  await setup.started;
  setup.send({ type: 'question', id: 7, question: 'What is printed?', choices: ['A', 'B'],
    media: ['https://images-cdn.kahoot.it/example.png'] });
  await run;
  assert.equal(setup.requests.length, 0);
  assert.match(setup.logs.at(-1), /Enable “Allow on-demand screenshots and media evidence”/);
});

test('opted-in trusted input validates the control in the current document before dispatch', async () => {
  const setup = harness({ trustedInput: true, preparedPoint: { x: 20, y: 40 } });
  const run = setup.Kahoot.run(setup.ctx);
  await setup.started;
  assert.equal(setup.messages[0].trustedInput, true);
  setup.send({ type: 'trustedClick', blockSelector: '[data-functional-selector="nano-game-block-2-active"]',
    targetSelector: '[data-functional-selector="answer-0"]' });
  await setup.clicked;
  setup.ctx.controller.abort();
  await run;
  assert.deepEqual(setup.input.map(event => event.type), ['mouseMoved', 'mousePressed', 'mouseReleased']);
  assert.ok(setup.input.every(event => event.x === 20 && event.y === 40));
});

test('a covered or stale trusted answer target stops without dispatching any input', async () => {
  const setup = harness({ trustedInput: true, preparedPoint: null });
  const run = setup.Kahoot.run(setup.ctx);
  await setup.started;
  setup.send({ type: 'trustedClick', blockSelector: '[data-functional-selector="nano-game-block-2-active"]',
    targetSelector: '[data-functional-selector="answer-0"]' });
  await run;
  assert.equal(setup.input.length, 0);
  assert.match(setup.logs.at(-1), /click target changed or is covered/);
});

test('trusted nickname entry uses the same generated nickname disclosed at approval', async () => {
  const setup = harness({ trustedInput: true, preparedPoint: { x: 20, y: 40 } });
  const run = setup.Kahoot.run(setup.ctx);
  await setup.started;
  assert.match(setup.nickname, /^PagePilot\d{5}$/);
  assert.ok(setup.approvals[0].includes(setup.nickname));
  setup.send({ type: 'trustedClick', blockSelector: '[data-functional-selector="nano-segment-1-active"]',
    targetSelector: '#nickname', nickname: true });
  await setup.clicked;
  setup.ctx.controller.abort();
  await run;
  assert.deepEqual(setup.input, [{ command: 'Input.insertText', text: setup.nickname }]);
});
