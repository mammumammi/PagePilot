// The simple front screen: pick a kind of help, type, press Start.
(() => {
  const modes = {
    ask: { hint: 'Reads this page and answers. It never clicks anything.', ask: 'Ask about this page, or leave blank for a summary', actions: false, how: 'review', look: false },
    do: { hint: 'Clicks and types for you. It asks once, and again before paying, sending, deleting or changing website.', ask: 'What should I do here? For example: find a blue jacket under $50', actions: true, how: 'auto', look: false },
    quiz: { hint: 'Does practice quizzes, including embedded ones. It asks before handing in, and may send screenshots to your AI.', ask: 'Leave blank to do this quiz', blank: 'Finish this practice quiz', actions: true, how: 'quest', look: true },
    game: { hint: 'Plays the game in this tab. It may send screenshots to your AI, and Chrome shows a debugging banner.', ask: 'Leave blank to play, or say what to aim for', blank: 'Play this game: read the goal on screen, then make progress towards it.', actions: true, how: 'auto', look: true, keys: true }
  };
  const knownGame = 'https://www.returnoffergame.com';
  const buttons = [...document.querySelectorAll('.modes [data-mode]')];
  let mode = 'ask', picked = {}, site = '', ready = false;

  function apply() {
    const m = modes[mode];
    get('allow-actions').checked = m.actions;
    get('action-mode').value = m.actions && !(m.how === 'auto' && get('careful').checked) ? m.how : 'review';
    get('allow-vision').checked = m.look;
    updateControls();
  }
  function describe() {
    get('mode-hint').textContent = mode === 'do' && get('careful').checked ? 'Clicks and types for you. It asks before every click.' : modes[mode].hint;
  }
  function show(next) {
    mode = next;
    for (const b of buttons) {
      b.setAttribute('aria-checked', String(b.dataset.mode === next));
      b.tabIndex = b.dataset.mode === next ? 0 : -1;
    }
    describe();
    task.placeholder = modes[next].ask;
    if (!running && !recording) apply();
  }
  // A first guess from the address and title. The user's own pick for a site always wins.
  function guess(url, title) {
    const words = (url.hostname + url.pathname + ' ' + title).toLowerCase();
    if (/kahoot|quiz|trivia|flashcard/.test(words)) return 'quiz';
    if (/learndevin/.test(words)) return 'do';
    if (url.origin === knownGame || /\bgames?\b|arcade|itch\.io|poki|chess|2048|wordle|sudoku/.test(words)) return 'game';
    return 'ask';
  }
  async function readSite() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    let url;
    try { url = new URL(tab.url); } catch { /* no address */ }
    const web = !!url && /^https?:$/.test(url.protocol);
    get('site-line').textContent = web ? 'On ' + url.hostname.replace(/^www\./, '') : 'Open a website to begin.';
    get('known-game').hidden = !web || url.origin !== knownGame;
    if (web && url.origin !== site && !running) {
      site = url.origin;
      show(picked[site] || guess(url, tab.title || ''));
      keyState().catch(() => {});
    }
  }
  const refresh = () => readSite().catch(() => {});
  chrome.tabs.onActivated?.addListener(refresh);
  chrome.tabs.onUpdated?.addListener((id, change) => { if (change.url || change.title) refresh(); });

  for (const b of buttons) b.addEventListener('click', () => { if (running) return; picked[site] = b.dataset.mode; show(b.dataset.mode); });
  document.querySelector('.modes').addEventListener('keydown', event => {
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!by) return;
    event.preventDefault();
    const next = buttons[(buttons.findIndex(b => b.dataset.mode === mode) + by + buttons.length) % buttons.length];
    next.click();
    next.focus();
  });

  const aiButtons = [...document.querySelectorAll('[data-ai]')];
  function useAi(ai) {
    if (providerSelect.disabled || providerSelect.value === ai) return;
    providerSelect.value = ai;
    providerSelect.dispatchEvent(new Event('change', { bubbles: true }));
  }
  for (const b of aiButtons) {
    b.addEventListener('click', async () => {
      if (providerSelect.value === b.dataset.ai) return;
      useAi(b.dataset.ai);
      get('settings-status').hidden = true;
      // With a key already saved, switching needs no extra step.
      if ((await readSavedKeys())[b.dataset.ai]) setTimeout(() => { if (providerSelect.value === b.dataset.ai) get('settings-form').requestSubmit(); }, 50);
    });
    b.addEventListener('keydown', event => {
      if (!/^Arrow/.test(event.key)) return;
      event.preventDefault();
      const other = aiButtons.find(item => item !== b);
      other.click();
      other.focus();
    });
  }
  // A key pasted in the wrong box goes to the right one.
  for (const [field, other, ai, wrong] of [['api-key', 'claude-key', 'claude', /^\s*sk-ant-/], ['claude-key', 'api-key', 'openai', /^\s*sk-(?!ant-)/]]) {
    get(field).addEventListener('input', () => {
      if (!wrong.test(get(field).value)) return;
      get(other).value = get(field).value.trim();
      get(field).value = '';
      useAi(ai);
      get('settings-status').textContent = `That is ${ai === 'claude' ? 'a Claude' : 'an OpenAI'} key, so I switched to ${ai === 'claude' ? 'Claude' : 'OpenAI'}.`;
      get('settings-status').hidden = false;
      keyState().then(() => get(other).focus()).catch(() => {});
    });
  }
  for (const b of document.querySelectorAll('[data-remove-key]')) b.addEventListener('click', async () => {
    const ai = b.dataset.removeKey;
    const { apiKeys = {} } = await chrome.storage.local.get('apiKeys');
    await chrome.storage.local.set({ apiKeys: { ...apiKeys, [ai]: '', [ai === 'claude' ? 'customClaude' : 'customOpenai']: false } });
    if (ai === 'openai') await chrome.storage.session.remove('apiKey');
    updateKeyPlaceholders(await readSavedKeys());
    await keyState();
    get('settings-status').textContent = `${ai === 'claude' ? 'Claude' : 'OpenAI'} key removed from this browser.`;
    get('settings-status').hidden = false;
  });
  // Listing models is free, so it is a safe way to see whether a key is accepted.
  globalThis.checkSavedKey = async (ai, status) => {
    const name = ai === 'claude' ? 'Claude' : 'OpenAI';
    await keyState();
    const key = (await readSavedKeys())[ai];
    if (!key) { status.textContent = `Saved, but there is no ${name} key yet. Paste one to use PagePilot.`; return; }
    status.textContent = `Saved. Checking your ${name} key…`;
    try {
      const response = await fetch(ai === 'claude' ? 'https://api.anthropic.com/v1/models' : 'https://api.openai.com/v1/models', {
        headers: ai === 'claude' ? { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' } : { Authorization: 'Bearer ' + key },
        redirect: 'error', signal: AbortSignal.timeout(15000)
      });
      if (response.status === 401) document.querySelector(`[data-key-state=${ai}]`).textContent = 'Key rejected';
      status.textContent = response.ok ? `Saved. Your ${name} key was accepted, and PagePilot now uses ${name}.` :
        response.status === 401 ? `Saved, but ${name} rejected this key. Copy it again, or make a new one.` :
        response.status === 403 ? `Saved. This key is limited, so ${name} would not let me check it. Try a task to see if it works.` :
        response.status === 429 ? `Saved. ${name} is busy or your account is out of credit.` :
        `Saved, but ${name} answered with error ${response.status}. Try again later.`;
    } catch { status.textContent = `Saved, but I could not reach ${name} to check the key. Check your internet.`; }
  };

  // Settings: show only the chosen provider's key box, and say so when no key is saved.
  async function keyState() {
    for (const field of document.querySelectorAll('[data-provider]')) field.hidden = field.dataset.provider !== providerSelect.value;
    const keys = await readSavedKeys();
    get('setup').hidden = !!keys[providerSelect.value] || site === knownGame;
    for (const b of aiButtons) {
      const on = b.dataset.ai === providerSelect.value;
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1;
    }
    for (const ai of ['openai', 'claude']) {
      document.querySelector(`[data-key-state=${ai}]`).textContent = keys[ai] ? 'Key saved ✓' : 'No key yet';
      document.querySelector(`[data-remove-key=${ai}]`).hidden = !keys[ai];
    }
  }
  const openSettings = () => {
    get('settings').hidden = false;
    get('settings').open = true;
    get('settings').scrollIntoView({ block: 'start' });
    get(providerSelect.value === 'claude' ? 'claude-key' : 'api-key').focus({ preventScroll: true });
  };
  get('open-settings').addEventListener('click', () => {
    if (get('settings').hidden) openSettings();
    else get('settings').hidden = true;
  });
  // Other code opens Settings when a key is missing.
  get('settings').addEventListener('toggle', () => { get('settings').hidden = !get('settings').open; });
  get('add-key').addEventListener('click', openSettings);
  providerSelect.addEventListener('change', () => keyState().catch(() => {}));
  chrome.storage.onChanged.addListener(changes => {
    if (changes.apiKeys || changes.settings) keyState().catch(() => {});
    if (changes.careful) { get('careful').checked = !!changes.careful.newValue; if (!running) apply(); describe(); }
  });
  get('careful').addEventListener('change', () => chrome.storage.local.set({ careful: get('careful').checked }));

  // Games need real key presses, which only Chrome's debugger can send.
  async function allowKeys() {
    if (!await debuggerAvailable()) throw new Error('Real key presses are not available. Reload PagePilot at chrome://extensions and try again.');
    const { settings = {} } = await chrome.storage.local.get('settings');
    if (settings.trustedInput !== true) await chrome.storage.local.set({ settings: { ...settings, trustedInput: true } });
    showDebuggerStatus(true, true);
  }
  document.addEventListener('click', event => {
    const start = event.target.closest?.('#start');
    if (!start || start.disabled || ready || activeMissionRun) return;
    const m = modes[mode];
    if (!task.value.trim() && m.blank) task.value = m.blank;
    if (mode === 'do' && !task.value.trim()) {
      event.stopImmediatePropagation();
      event.preventDefault();
      get('mode-hint').textContent = 'Type what you want done first.';
      task.focus();
      return;
    }
    if (!m.keys) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    allowKeys().then(() => { ready = true; start.click(); }).catch(error => log(error.message, 'error')).finally(() => { ready = false; });
  }, true);
  const play = side => allowKeys().then(() => startMissionFromUi(false, true, side, side, true)).catch(error => log(error.message, 'error'));
  get('play-story').addEventListener('click', () => play(false));
  get('play-side').addEventListener('click', () => play(true));

  // Notes the user saves once per topic and picks when they help.
  let topics = {};
  const pick = get('notes-pick');
  const say = text => { get('notes-status').textContent = text; get('notes-status').hidden = !text; };
  function openNotes(name) {
    pick.value = name;
    get('notes-edit').hidden = !name;
    get('notes-name').value = name === '+' ? '' : name;
    get('notes-text').value = topics[name] || '';
    get('notes-delete').hidden = name === '+';
    get('notes-on').textContent = topics[name] ? '· using ' + name : '';
  }
  function listNotes(name = '') {
    pick.replaceChildren(new Option('No notes', ''), ...Object.keys(topics).sort().map(key => new Option(key, key)), new Option('Add new notes…', '+'));
    openNotes(name);
  }
  globalThis.pickedNotes = () => topics[pick.value] || undefined;
  pick.addEventListener('change', () => { say(''); openNotes(pick.value); });
  get('notes-save').addEventListener('click', async () => {
    const name = get('notes-name').value.trim(), text = get('notes-text').value.trim();
    if (!name || name === '+' || !text) return say('Add a topic name and some notes.');
    if (!Object.hasOwn(topics, name) && Object.keys(topics).length >= 30) return say('You can save up to 30 topics. Delete one first.');
    const next = { ...topics };
    if (pick.value !== '+' && pick.value !== name) delete next[pick.value];
    topics = Object.assign(Object.create(null), next, { [name]: text });
    await chrome.storage.local.set({ topicNotes: { ...topics } });
    listNotes(name);
    say('Saved. PagePilot will use these notes.');
  });
  get('notes-delete').addEventListener('click', async () => {
    const name = pick.value;
    delete topics[name];
    await chrome.storage.local.set({ topicNotes: { ...topics } });
    listNotes();
    say('Deleted.');
  });
  chrome.storage.local.get('topicNotes').then(({ topicNotes = {} }) => { topics = Object.assign(Object.create(null), topicNotes); listNotes(); });

  // Show one of Start and Stop, and a single line for the current step.
  document.addEventListener('pilot-running', ({ detail: on }) => {
    get('start').hidden = on;
    get('stop').hidden = !on;
    task.disabled = on;
    for (const b of [...buttons, get('play-story'), get('play-side')]) b.disabled = on;
    get('now').hidden = !on;
    if (on) {
      if (get('now').dataset.run !== 'on') {
        // A fresh task starts with a clean result.
        get('now').dataset.run = 'on';
        get('now').textContent = 'Working…';
        logBox.replaceChildren();
        get('results').hidden = true;
        describe();
      }
    }
    else {
      get('now').dataset.run = '';
      if ([...Object.values(modes).map(m => m.blank), 'Play Return Offer'].includes(task.value)) task.value = '';
      apply();
      refresh();
    }
  });
  new MutationObserver(records => {
    for (const { addedNodes } of records) for (const row of addedNodes) {
      if (!row.classList?.contains('entry')) continue;
      if (row.dataset.kind !== 'info') get('results').hidden = false;
      else get('now').textContent = row.textContent.replace(/^Step \d+ · /, '').slice(0, 120);
    }
  }).observe(logBox, { childList: true });
  get('toggle-steps').addEventListener('click', () => {
    const on = logBox.toggleAttribute('data-steps');
    get('toggle-steps').setAttribute('aria-pressed', String(on));
    get('toggle-steps').textContent = on ? 'Hide steps' : 'Show every step';
  });

  show('ask');
  chrome.storage.local.get('careful').then(({ careful }) => { get('careful').checked = !!careful; apply(); describe(); });
  refresh();
  setTimeout(() => keyState().catch(() => {}), 150);
})();
