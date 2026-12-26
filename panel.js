const get = id => document.getElementById(id);
const task = get('task');
const logBox = get('log');
const debugBox = get('debug-log');
const debugCount = get('debug-count');
const dialog = get('prompt');
const providerSelect = get('provider');
const model = get('model');
const customModel = get('custom-model');
const reasoningEffort = get('reasoning-effort');
const workflow = get('workflow');
model.append(...ModelSettings.options.map(([value, label, use]) => new Option(use ? `${label} · ${use}` : label, value)));
const files = get('attachments');
let port;
let running = false;
let recording = false;
let recordReady = false;
let recordPaused = false;
let pending;
let recognition;
let editVersion = 0;
let startToken;
let dispatched = false;
let debugLines = [];
let lastRun;
let lastAnswer;
let runAnswer;
let lastRunError;
let lastRunAborted;
let activeMissionRun;
let autoQueueOrigin;
let autoQueueRemaining = 0;
let autoQueueTimer;
let missionState = { number: 1, note: '', preset: 'all_quests', auto: false, queueCount: 10, completed: [] };
let savedModel;
let savedProvider = 'openai';
let savedEconomy;
let savedLimits;
let spend;
let lastModelByProvider = {
  openai: ModelSettings.defaultModel,
  claude: ModelSettings.defaultClaudeModel
};

const DEFAULT_LOCAL_KEYS = {
  openai: '',
  claude: ''
};
const cleanApiKey = value => {
  const s = String(value ?? '').trim();
  return !s || s === 'undefined' || s === 'null' ? '' : s;
};
async function readSavedKeys() {
  let fileKeys = {};
  try {
    const res = await fetch(chrome.runtime.getURL('keys.local.json'));
    if (res.ok) fileKeys = await res.json();
  } catch { /* optional keys.local.json absent */ }
  const [{ apiKeys = {} }, { apiKey: sessionKey }] = await Promise.all([
    chrome.storage.local.get('apiKeys'),
    chrome.storage.session.get('apiKey')
  ]);
  const localOpenai = cleanApiKey(fileKeys.openai) || cleanApiKey(DEFAULT_LOCAL_KEYS.openai);
  const localClaude = cleanApiKey(fileKeys.claude) || cleanApiKey(DEFAULT_LOCAL_KEYS.claude);
  const storedOpenai = cleanApiKey(apiKeys.customOpenai ? apiKeys.openai : '') || (!localOpenai ? (cleanApiKey(apiKeys.openai) || cleanApiKey(sessionKey)) : '');
  const storedClaude = cleanApiKey(apiKeys.customClaude ? apiKeys.claude : '') || (!localClaude ? cleanApiKey(apiKeys.claude) : '');
  return {
    openai: storedOpenai || localOpenai,
    claude: storedClaude || localClaude,
    source: {
      openai: storedOpenai ? 'storage' : localOpenai ? 'local' : '',
      claude: storedClaude ? 'storage' : localClaude ? 'local' : ''
    }
  };
}
function updateKeyPlaceholders(keys) {
  get('api-key').placeholder = keys.openai
    ? (keys.source?.openai === 'local' ? 'Loaded from keys.local.json ✓ (enter key to override)' : 'Saved locally ✓ (enter new key to replace)')
    : 'Enter OpenAI key (sk-…)';
  get('claude-key').placeholder = keys.claude
    ? (keys.source?.claude === 'local' ? 'Loaded from keys.local.json ✓ (enter key to override)' : 'Saved locally ✓ (enter new key to replace)')
    : 'Enter Claude key (sk-ant-…)';
}
get('notes').addEventListener('input', () => { editVersion++; });

function appendDebug(text) {
  const time = new Date().toLocaleTimeString([], { hour12: false });
  debugLines.push(`[${time}] ${text}`);
  if (debugLines.length > 250) debugLines = debugLines.slice(-250);
  debugBox.textContent = debugLines.join('\n');
  debugCount.textContent = String(debugLines.length);
  debugBox.scrollTop = debugBox.scrollHeight;
}
get('clear-debug').addEventListener('click', () => {
  debugLines = [];
  debugBox.textContent = 'No debug entries yet.';
  debugCount.textContent = '0';
});
get('copy-debug').addEventListener('click', async () => {
  if (!debugLines.length) return;
  try {
    await navigator.clipboard.writeText(debugLines.join('\n'));
    get('copy-debug').textContent = 'Copied';
    setTimeout(() => { get('copy-debug').textContent = 'Copy log'; }, 1200);
  } catch { /* clipboard unavailable */ }
});

function log(text, kind = 'info') {
  logBox.querySelector('.empty')?.remove();
  const row = document.createElement(kind === 'answer' ? 'div' : 'p');
  row.className = 'entry';
  row.dataset.kind = kind;
  if (kind === 'answer') {
    renderMarkdown(row, text);
    runAnswer = lastAnswer = text;
    get('export-answer').disabled = false;
  }
  else {
    row.textContent = text;
    if (kind === 'error') lastRunError = text;
    if (text === 'Stopped.' || /^Stopped at the \d+-step limit/i.test(text) || /^The browser worker disconnected/i.test(text)) {
      lastRunAborted = true;
    }
  }
  logBox.append(row);
  while (logBox.children.length > 180) logBox.firstElementChild.remove();
  logBox.scrollTop = logBox.scrollHeight;
}
function setRunning(state) {
  running = state;
  if (state) {
    runAnswer = undefined;
    lastRunError = undefined;
    lastRunAborted = false;
  }
  if (!state) {
    const finishedMission = activeMissionRun;
    const hadError = !!lastRunError;
    const wasAborted = !!lastRunAborted;
    const wasDispatched = dispatched;
    const story = finishedMission?.preset === 'current' && finishedMission.origin === 'https://www.returnoffergame.com';
    if (finishedMission?.localOnly && finishedMission.preset === 'timed_run') {
      autoQueueRemaining = 0;
      get('mission-hud').textContent = lastRunError || runAnswer || 'Side job stopped.';
    } else if (story && !finishedMission.cleared && !hadError && !wasAborted) {
      autoQueueRemaining = 0;
      get('mission-hud').textContent = `Mission #${finishedMission.number} not confirmed complete. Queue paused.`;
    } else if (finishedMission && wasDispatched && !hadError && !wasAborted && runAnswer) {
      const doneSummary = runAnswer.replace(/\s+/g, ' ').trim().slice(0, 140);
      missionState.completed = [
        ...(missionState.completed || []),
        { number: finishedMission.number, label: finishedMission.note || finishedMission.preset, summary: doneSummary }
      ].slice(-40);
      saveMissionState().catch(() => {});
      renderMissionState();
      get('mission-hud').textContent = `Mission #${finishedMission.number} finished: ${doneSummary}`;
      const allCleared = /\b(?:all\s+(?:missions|quests|objectives)\s+(?:completed|finished|cleared)|no\s+(?:remaining|incomplete)\s+(?:missions|side\s+jobs|quests))\b/i.test(runAnswer);
      if (autoQueueRemaining > 0 && !allCleared && !(story && finishedMission.number >= 25)) {
        autoQueueRemaining--;
        const next = Math.min(99, finishedMission.number + 1);
        get('mission-num').value = next;
        get('mission-note').value = '';
        saveMissionState().then(renderMissionState).catch(() => {});
        get('mission-hud').textContent = `Mission #${finishedMission.number} done. Starting #${next} (${autoQueueRemaining} queued left)…`;
        clearTimeout(autoQueueTimer);
        autoQueueTimer = setTimeout(() => startMissionFromUi(true), story ? 5000 : 1200);
      } else {
        autoQueueRemaining = 0;
      }
    } else if (finishedMission && (hadError || wasAborted)) {
      autoQueueRemaining = 0;
      get('mission-hud').textContent = `Mission #${finishedMission.number} stopped: ${(lastRunError || 'Stopped before completion.').slice(0, 140)}`;
    } else {
      autoQueueRemaining = 0;
    }
    activeMissionRun = undefined;
    startToken = undefined;
    dispatched = false;
    pending = undefined;
    dialog.hidden = true;
    get('action-mode').value = 'review';
  }
  updateControls();
  document.dispatchEvent(new CustomEvent('pilot-running', { detail: state }));
}
function updateControls() {
  const recordLabel = !recordReady ? 'Please wait…' : recordPaused ? 'Paused' : 'Recording';
  get('status').textContent = recording ? recordLabel : pending ? 'Needs input' : running ? 'Running' : 'Ready';
  get('status').dataset.running = running || recording;
  const replay = get('replay-workflow').checked;
  const mode = get('action-mode');
  get('action-options').hidden = !get('allow-actions').checked;
  mode.querySelector('[value=quest]').disabled = replay;
  if (!get('allow-actions').checked || (replay && mode.value === 'quest')) mode.value = 'review';
  get('action-hint').textContent = {
    review: 'Review each click or edit. Scrolling needs no approval.',
    auto: 'Approve once for this site and task. PagePilot can fill routine fields, choose options and move through pages. Sensitive or unfamiliar actions still need review.',
    quest: 'Approve once for one or more practice questions. PagePilot checks and continues. Enable media evidence for diagrams, visible PDFs and listening questions; also allow short audio samples in Settings for listening. Open third-party quizzes in their own tab. Stop cancels approval.'
  }[mode.value];
  mode.disabled = running || recording;
  get('allow-actions').disabled = running || recording;
  get('replay-workflow').disabled = running || recording;
  get('stop').textContent = 'Stop';
  const retired = ModelSettings.isRetired(chosenModel());
  const unsaved = savedModel !== chosenModel() || savedProvider !== providerSelect.value || savedEconomy !== get('economy').checked || limitsChanged();
  const notice = get('run-model-status');
  notice.textContent = replay ? '' : retired ? ModelSettings.retiredMessage :
    unsaved && savedModel ? 'Press Save in Settings first.' :
    savedLimits && spentToday() >= savedLimits.dailyUsd ? 'Daily limit reached. Try again after the daily reset.' :
    '';
  notice.hidden = !notice.textContent;
  const blocked = running || recording || (!replay && !activeMissionRun?.localOnly && (!savedModel || retired || unsaved || spentToday() >= savedLimits?.dailyUsd));
  get('local-story').disabled = running || recording;
  get('local-timed').disabled = running || recording;
  get('local-all-jobs').disabled = running || recording;
  get('starter-moves').disabled = running || recording;
  get('forget-moves').disabled = running || recording;
  get('story-moves').disabled = running || recording;
  get('story-vision').disabled = running || recording;
  get('start').disabled = blocked;
  get('run-mission').disabled = running || recording || !savedModel || retired || unsaved || spentToday() >= savedLimits?.dailyUsd;
  get('next-mission').disabled = get('run-mission').disabled;
  get('scan-mission').disabled = running || recording;
  get('game-preset').disabled = running || recording;
  get('run-again').disabled = running || recording || !lastRun;
  get('stop').disabled = !running;
  get('record').disabled = running || recording;
  get('stop-record').disabled = !recordReady;
  get('workflow-name').disabled = recording;
  workflow.disabled = running || recording;
  get('delete-workflow').disabled = running || recording || !workflow.value;
  get('save-workflow').disabled = running || recording || !workflow.value;
  providerSelect.disabled = running || recording;
  if (get('unlimited-steps').checked && !get('max-steps').validity.valid) get('max-steps').value = savedLimits.maxSteps;
  get('max-steps').disabled = get('unlimited-steps').checked;
}
async function loadWorkflows(selected = workflow.value) {
  const { workflows = [] } = await chrome.storage.local.get('workflows');
  workflow.replaceChildren(new Option('None', ''), ...workflows.map(({ name, id, steps }) => new Option(name + ' (' + steps.length + ' steps)', id)));
  workflow.value = workflows.some(item => item.id === selected) ? selected : '';
  updateControls();
  await loadWorkflowEditor();
}
let draft;
async function loadWorkflowEditor() {
  const { workflows = [] } = await chrome.storage.local.get('workflows');
  draft = workflows.find(item => item.id === workflow.value);
  get('schedule-minutes').value = draft?.scheduleMinutes || 0;
  const key = 'workflow-result:' + draft?.id;
  get('schedule-status').textContent = (await chrome.storage.local.get(key))[key] || '';
  renderWorkflowSteps();
}
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.spend) {
    spend = changes.spend.newValue;
    updateBudget();
  }
  if (area === 'local' && changes.settings) {
    const norm = ModelSettings.normalize(changes.settings.newValue);
    savedModel = norm.model;
    savedProvider = norm.provider || 'openai';
    savedEconomy = changes.settings.newValue?.economy !== false;
    savedLimits = limitsFrom(changes.settings.newValue);
    updateBudget();
  }
  if (area === 'local' && draft && changes['workflow-result:' + draft.id]) {
    get('schedule-status').textContent = changes['workflow-result:' + draft.id].newValue || '';
  }
});
function renderWorkflowSteps() {
  const rows = (draft?.steps || []).map((step, index) => {
    const row = document.createElement('li');
    const title = document.createElement('strong');
    title.textContent = step.action + ' · ' + (step.element?.label || step.url || '');
    row.append(title);
    const field = (label, value, update, options) => {
      const wrapper = document.createElement('label');
      const input = document.createElement(options ? 'select' : 'input');
      if (options) input.replaceChildren(...options.map(([val, name]) => new Option(name, val)));
      else input.maxLength = 450;
      input.value = value ?? '';
      input.addEventListener('input', () => update(input.value));
      wrapper.append(label + ' ', input);
      row.append(wrapper);
    };
    if (step.action === 'navigate') field('Destination', step.url, value => { step.url = value; });
    if (['type', 'select', 'check', 'press_key'].includes(step.action)) {
      field('Value', step.value, value => { step.value = step.action === 'check' ? value === 'true' : value; },
        step.action === 'check' ? [['false', 'Unchecked'], ['true', 'Checked']] : null);
    }
    if (['type', 'select', 'check'].includes(step.action)) {
      field('Parameter', step.parameter, value => { step.parameter = value.trim(); });
    }
    field('Expected check', step.outcome, value => { step.outcome = value; },
      ['', 'text', 'visible', 'gone', 'enabled', 'url', 'url_changed', 'field_state', 'tab_changed']
        .map(value => [value, value || 'Default (field or navigation)']));
    field('Match (text, selector or URL)', step.match, value => { step.match = value; });
    const button = (caption, update, disabled = false) => {
      const control = document.createElement('button');
      control.type = 'button';
      control.textContent = caption;
      control.disabled = disabled;
      control.addEventListener('click', () => { update(); renderWorkflowSteps(); });
      row.append(control);
    };
    const move = offset => {
      [draft.steps[index], draft.steps[index + offset]] = [draft.steps[index + offset], draft.steps[index]];
    };
    button('Up', () => move(-1), index === 0);
    button('Down', () => move(1), index === draft.steps.length - 1);
    button('Remove', () => draft.steps.splice(index, 1));
    return row;
  });
  get('workflow-steps').replaceChildren(...rows);
}
get('save-workflow').addEventListener('click', async () => {
  if (!draft || running || recording) return;
  try {
    if (!draft.steps.length) throw new Error('Keep at least one step or delete the workflow.');
    if (draft.steps.some(step => step.parameter && !/^[\w-]{1,40}$/.test(step.parameter))) throw new Error('Use letters, digits, underscores or hyphens in parameter names.');
    const minutes = Number(get('schedule-minutes').value);
    if (!Number.isInteger(minutes) || minutes < 0 || minutes > 10080) throw new Error('Choose an interval from 0 to 10080 minutes.');
    const saved = { ...structuredClone(draft), scheduleMinutes: minutes };
    if (minutes) {
      const { url, checks } = scheduledChecks(saved);
      for (const { outcome, match } of checks) {
        if (['visible', 'gone', 'enabled'].includes(outcome)) document.querySelector(match);
      }
      await grantSite({ url: url.href });
    }
    const { workflows = [] } = await chrome.storage.local.get('workflows');
    if (!workflows.some(item => item.id === saved.id)) throw new Error('Workflow no longer exists.');
    await chrome.storage.local.set({ workflows: workflows.map(item => item.id === saved.id ? saved : item) });
    await chrome.alarms.clear('workflow:' + saved.id);
    if (minutes) await chrome.alarms.create('workflow:' + saved.id, { periodInMinutes: minutes });
    await loadWorkflows(saved.id);
    get('schedule-status').textContent = minutes ? 'Saved read-only schedule.' : 'Saved workflow.';
  } catch (error) {
    get('schedule-status').textContent = error.message;
    log(error.message, 'error');
  }
});
function connect() {
  const connection = chrome.runtime.connect({ name: 'page-pilot-panel' });
  connection.onMessage.addListener(message => {
    if (connection !== port) return;
    if ((message.type === 'status' && !message.running) || (message.type === 'record_status' && !message.recording)) {
      port = undefined;
      connection.disconnect();
    }
    if (message.type === 'status') setRunning(message.running);
    if (message.type === 'story_transition' && activeMissionRun?.through) {
      activeMissionRun.number = message.number;
      activeMissionRun.seen = activeMissionRun.cleared = false;
      get('mission-hud').textContent = `Running #${message.number} through #${activeMissionRun.through} locally…`;
    }
    if (message.type === 'story' && activeMissionRun?.preset === 'current') {
      if (activeMissionRun.auto && !message.complete) activeMissionRun.number = message.number;
      if (message.number === activeMissionRun.number) activeMissionRun.seen = true;
      if (activeMissionRun.seen && (message.complete || message.number === activeMissionRun.number + 1)) {
        activeMissionRun.cleared = true;
      }
    }
    if (message.type === 'log') log(message.text, message.kind);
    if (message.type === 'source') {
      const url = new URL(message.url);
      if (lastAnswer && /^https?:$/.test(url.protocol) && !url.username && !url.password) {
        lastAnswer += '\n\nObserved page: ' + url.href;
        const row = logBox.lastElementChild;
        const link = document.createElement('a');
        link.href = url.href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = url.host + url.pathname;
        row.append(document.createElement('br'), 'Observed page: ', link);
      }
    }
    if (message.type === 'debug') appendDebug(message.text);
    if (message.type === 'usage') {
      get('usage').textContent = `Estimated cost: ${money(message.usd)} this task · ${money(message.dailyUsd)} today`;
      appendDebug(`${message.calls} calls · ${message.tokens} tokens · ${message.cached} cached input`);
    }
    if (message.type === 'memory_saved' && !editVersion) get('notes').value = message.notes.join('\n');
    if (message.type === 'record_count') {
      recordPaused = false;
      updateControls();
      get('record-status').textContent = 'Recording · ' + message.count + ' / ' + message.limit + ' steps';
    }
    if (message.type === 'record_warning') {
      recordPaused = true;
      updateControls();
      get('record-status').textContent = message.error;
      log(message.error, 'warning');
    }
    if (message.type === 'record_status') {
      recording = message.recording;
      recordReady = recording;
      recordPaused = false;
      updateControls();
      if (!recording) {
        get('record-status').textContent = message.error || 'Workflow saved.';
        if (message.savedId) loadWorkflows(message.savedId).catch(error => log(error.message, 'error'));
      }
    }
    if (message.type !== 'prompt') return;
    if (message.siteApproval === 'Approve this task' && !message.resume &&
        activeMissionRun?.fromQueue && autoQueueOrigin && activeMissionRun.origin === autoQueueOrigin) {
      pending = message;
      respond(true);
      return;
    }
    pending = message;
    const question = message.promptType === 'answer';
    get('status').textContent = 'Needs input';
    get('prompt-title').textContent = message.siteApproval === 'Start the quiz' ? 'Start this quiz?' : message.siteOrigin ? 'Go to another website?' : message.siteApproval ? 'Let PagePilot work on this site?' : message.resume ? 'Manual step' : question ? 'PagePilot has a question' : 'Review action';
    get('prompt-text').textContent = message.text;
    get('reply').hidden = !question;
    get('reply-label').hidden = !question;
    get('reply').value = '';
    get('proceed').textContent = message.siteApproval || (message.resume ? 'Resume' : question ? 'Reply' : 'Approve');
    get('skip-review').hidden = question || !message.allowSkip;
    get('skip-review').textContent = 'Yes, and don’t ask again';
    get('decline').textContent = question ? 'Skip' : 'Decline';
    dialog.hidden = false;
    (question ? get('reply') : get('decline')).focus();
  });
  connection.onDisconnect.addListener(() => {
    if (port !== connection) return;
    port = undefined;
    if (running) log('The browser worker disconnected. Start again to continue.', 'warning');
    if (recording) get('record-status').textContent = 'Recording interrupted; start again.';
    recording = false;
    recordReady = false;
    setRunning(false);
  });
  return connection;
}
function respond(value) {
  if (!pending) return;
  port?.postMessage({ type: 'prompt_response', id: pending.id, value });
  pending = undefined;
  dialog.hidden = true;
  setRunning(true);
}
dialog.addEventListener('submit', event => {
  event.preventDefault();
  if (pending?.siteApproval === 'Approve this task' && activeMissionRun?.origin && autoQueueRemaining > 0) {
    autoQueueOrigin = activeMissionRun.origin;
  }
  // Moving to another site needs Chrome's own permission, which must be asked for on this click.
  const site = pending?.siteOrigin && new URL(pending.siteOrigin);
  if (site) {
    const id = pending.id;
    chrome.permissions.request({ origins: [site.protocol + '//' + site.hostname + '/*'] }).catch(() => false)
      .then(allowed => { if (pending?.id === id) respond(allowed); });
    return;
  }
  respond(pending?.promptType === 'answer' ? get('reply').value : true);
});
get('skip-review').addEventListener('click', () => respond('skip_site'));
get('decline').addEventListener('click', () => respond(false));
get('stop').addEventListener('click', () => {
  autoQueueRemaining = 0;
  clearTimeout(autoQueueTimer);
  if (!dispatched) { setRunning(false); return; }
  port?.postMessage({ type: 'stop' });
  get('stop').disabled = true;
  get('status').textContent = 'Stopping…';
});
setInterval(() => { if (running || recording) port?.postMessage({ type: 'heartbeat' }); }, 18000);
workflow.addEventListener('change', () => {
  updateControls();
  loadWorkflowEditor().catch(error => log(error.message, 'error'));
});
async function grantSite(tab) {
  if (!tab || !/^https?:/.test(tab.url || '')) throw new Error('Switch to a website with an HTTP or HTTPS address and try again.');
  const site = new URL(tab.url);
  const origins = [site.protocol + '//' + site.hostname + '/*'];
  if (!await chrome.permissions.request({ origins })) throw new Error('Site access was not granted.');
}
// Large embeds (quizzes, forms, games) can live on another site. Ask Chrome for those too, by name.
const privateEmbed = /(^|\.)(accounts?|login|signin|auth|sso|pay|payments?|checkout|ads?|adservice|doubleclick|googlesyndication|google-analytics|googletagmanager|stripe|paypal|razorpay|braintree\w*|adyen|klarna|plaid|recaptcha|hcaptcha|arkoselabs|challenges)\./i;
const declinedEmbeds = new Set();
async function grantEmbeds(tab) {
  try {
    const [{ result: found = [] } = {}] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () =>
      [...document.querySelectorAll('iframe')].filter(frame => {
        const box = frame.getBoundingClientRect();
        return box.width >= 240 && box.height >= 150 && frame.checkVisibility?.() !== false;
      }).map(frame => frame.src).slice(0, 20) });
    const own = new URL(tab.url).origin;
    const sites = [...new Set(found.flatMap(src => {
      try {
        const url = new URL(src);
        return /^https?:$/.test(url.protocol) && url.origin !== own && !url.username && !privateEmbed.test(url.hostname + '.') &&
          !/recaptcha|captcha|\/(?:login|signin|checkout|oauth)/i.test(url.pathname) ? [url.origin] : [];
      } catch { return []; }
    }))].slice(0, 4);
    const pattern = site => { const url = new URL(site); return url.protocol + '//' + url.hostname + '/*'; };
    const missing = [];
    for (const site of sites) if (!await chrome.permissions.contains({ origins: [pattern(site)] }) && !declinedEmbeds.has(site)) missing.push(site);
    if (missing.length) {
      const names = missing.map(site => new URL(site).hostname).join(', ');
      try {
        if (!await chrome.permissions.request({ origins: missing.map(pattern) })) {
          missing.forEach(site => declinedEmbeds.add(site));
          log(`Skipping the embedded content from ${names}.`, 'warning');
        }
      } catch {
        // Chrome needs a fresh click for a second question.
        if (get('action-mode').value === 'quest') throw Object.assign(new Error(`This quiz comes from ${names}. Press Start once more and allow that site.`), { ask: true });
        log(`Part of this page comes from ${names}. To include it, press Stop, then Start again.`, 'warning');
      }
    }
    const allowed = [];
    for (const site of sites) if (await chrome.permissions.contains({ origins: [pattern(site)] })) allowed.push(site);
    return allowed;
  } catch (error) {
    if (error.ask) throw error;
    return [];
  }
}
get('record').addEventListener('click', async () => {
  const name = get('workflow-name').value.trim();
  if (!name) { get('record-status').textContent = 'Name the workflow first.'; get('workflow-name').focus(); return; }
  recording = true;
  updateControls();
  get('record-status').textContent = 'Starting recording…';
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    await grantSite(tab);
    port = connect();
    port.postMessage({ type: 'record_start', name, tabId: tab.id });
  } catch (error) {
    recording = false;
    updateControls();
    get('record-status').textContent = error.message;
  }
});
get('stop-record').addEventListener('click', () => {
  if (!port) return;
  port.postMessage({ type: 'record_stop' });
  recordReady = false;
  updateControls();
});
get('delete-workflow').addEventListener('click', async () => {
  try {
    const selected = workflow.value;
    const { workflows = [] } = await chrome.storage.local.get('workflows');
    await chrome.storage.local.set({ workflows: workflows.filter(item => item.id !== selected) });
    await chrome.alarms.clear('workflow:' + selected);
    await chrome.storage.local.remove('workflow-result:' + selected);
    await loadWorkflows('');
    get('record-status').textContent = 'Workflow deleted.';
  } catch (error) { get('record-status').textContent = error.message; }
});

function fileData(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ filename: file.name, mime: file.type, data: reader.result.split(',')[1] });
    reader.onerror = () => reject(new Error('Could not read ' + file.name + '.'));
    reader.readAsDataURL(file);
  });
}
files.addEventListener('change', () => {
  get('files-label').textContent = files.files.length ? Array.from(files.files, file => file.name).join(', ') : 'Optional · up to 5 MB total';
});
async function checkReplayStart(tab, workflowId) {
  const { workflows = [] } = await chrome.storage.local.get('workflows');
  const first = workflows.find(item => item.id === workflowId)?.steps[0];
  if (!first) throw new Error('Select a saved workflow to replay.');
  if (!task.value.trim() || !get('allow-actions').checked) {
    throw new Error('Enter a task and enable “Allow browser actions with review” to replay.');
  }
  const current = new URL(tab.url);
  const recorded = new URL(first.url);
  if (recorded.origin !== current.origin || (first.action !== 'navigate' && recorded.pathname !== current.pathname)) {
    throw new Error(`Workflow paused: open ${recorded.origin + recorded.pathname} before replaying.`);
  }
}
get('start').addEventListener('click', async () => {
  if (get('start').disabled) return;
  const workflowId = workflow.value;
  const replayWorkflow = get('replay-workflow').checked;
  if (get('action-mode').value !== 'review' && !task.value.trim()) {
    log('Enter a task, for example “Finish this practice quest”, before starting automation.', 'warning');
    task.focus();
    return;
  }
  setRunning(true);
  const token = startToken = Symbol();
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const kahootSolo = !replayWorkflow && Kahoot.isKahootSoloUrl(tab?.url);
    if (replayWorkflow) await checkReplayStart(tab, workflowId);
    const attachments = Array.from(files.files);
    if (attachments.length > 5 || attachments.reduce((sum, file) => sum + file.size, 0) > 5 * 1024 * 1024) {
      throw new Error('Choose at most five attachments, with a combined size of 5 MB or less.');
    }
    const keys = activeMissionRun?.localOnly ? {} : await readSavedKeys();
    if (startToken !== token) return;
    const requestedTask = task.value;
    const devinInfo = !replayWorkflow && devinTaskInfo(tab.url, requestedTask);
    const localDevin = !!(devinInfo && !devinInfo.needsApiKey);
    const activeProvider = providerSelect.value;
    const activeKey = activeProvider === 'claude' ? keys.claude : keys.openai;
    if (!activeKey && !replayWorkflow && !activeMissionRun?.localOnly && (kahootSolo || !localDevin)) {
      get('settings').open = true;
      get(activeProvider === 'claude' ? 'claude-key' : 'api-key').focus();
      throw new Error(`Save your ${activeProvider === 'claude' ? 'Claude' : 'OpenAI'} API key in Settings before starting.`);
    }
    await grantSite(tab);
    if (startToken !== token) return;
    const embedOrigins = activeMissionRun || replayWorkflow || localDevin || kahootSolo ? [] : await grantEmbeds(tab);
    if (startToken !== token) return;
    const data = await Promise.all(attachments.map(fileData));
    if (startToken !== token) return;
    port = connect();
    get('usage').textContent = kahootSolo ? 'Kahoot Solo · AI answers every question' :
      localDevin ? 'Local Learn Devin automation · no AI cost' : replayWorkflow ? 'Local replay · no AI cost' : '';
    port.postMessage({ type: 'start', tabId: tab.id, task: requestedTask, attachments: data, workflowId,
      embedOrigins, notes: activeMissionRun ? undefined : globalThis.pickedNotes?.(), allowActions: get('allow-actions').checked, allowVision: get('allow-vision').checked,
      actionMode: get('action-mode').value, devinUrl: devinInfo ? tab.url : undefined,
      allowMemory: get('allow-memory').checked, replayWorkflow,
      missionMode: !!activeMissionRun,
      storyMission: activeMissionRun?.preset === 'current' ? activeMissionRun.number : undefined,
      storyThrough: activeMissionRun?.through,
      storyMoves: activeMissionRun?.preset === 'current' && (get('story-moves').checked || !!activeMissionRun.auto),
      storyAuto: !!activeMissionRun?.auto,
      localStory: !!activeMissionRun?.localOnly,
      timedRun: activeMissionRun?.localOnly && activeMissionRun.preset === 'timed_run',
      sideQueue: !!activeMissionRun?.sideQueue,
      workflowInputs: get('workflow-inputs').value ? get('workflow-inputs').value.split('\n') : [] });
    lastRun = { task: requestedTask, workflowId, replayWorkflow };
    dispatched = true;
  } catch (error) {
    if (startToken !== token) return;
    log(error.message, 'error');
    setRunning(false);
  }
});
get('run-again').addEventListener('click', () => {
  if (!lastRun || running || recording) return;
  task.value = lastRun.task;
  workflow.value = lastRun.workflowId;
  loadWorkflowEditor().catch(error => log(error.message, 'error'));
  files.value = '';
  get('files-label').textContent = 'Optional · up to 5 MB total';
  get('allow-actions').checked = false;
  get('allow-vision').checked = false;
  get('allow-memory').checked = false;
  get('replay-workflow').checked = lastRun.replayWorkflow;
  updateControls();
  get('workflow-inputs').value = '';
  log('Previous task restored. Review permissions and click Start.');
  task.focus();
});
get('export-answer').addEventListener('click', () => {
  if (!lastAnswer) return;
  const link = document.createElement('a');
  const url = URL.createObjectURL(new Blob([lastAnswer], { type: 'text/markdown' }));
  link.href = url;
  link.download = 'pagepilot-answer.md';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

const chosenModel = () => model.value === 'custom' ? customModel.value.trim() : model.value;
function updateModelFields() {
  customModel.hidden = model.value !== 'custom';
  const cur = chosenModel();
  if (model.value !== 'custom') {
    providerSelect.value = ModelSettings.providerFor(cur);
    lastModelByProvider[providerSelect.value] = cur;
  }
  const retired = ModelSettings.isRetired(cur);
  get('model-warning').hidden = !retired;
  const [, label, , guide] = ModelSettings.options.find(([id]) => id === model.value);
  get('model-guide').hidden = retired;
  get('model-guide').textContent = guide || '';
  const selected = model.value === 'custom' ? 'your custom model' : label;
  const econId = ModelSettings.economyModelFor(providerSelect.value);
  const econLabel = providerSelect.value === 'claude' ? 'Claude Haiku 5.5' : 'GPT-4.1 mini';
  get('economy-guide').hidden = retired;
  get('economy-guide').textContent = cur === econId ?
    `You’ve already chosen ${econLabel}. This setting won’t change the model.` :
    get('economy').checked ? `For screenshots, recovery and retries, PagePilot uses ${selected}. Turn Economy off to use it for every step.` :
      `PagePilot uses ${selected} for every AI step.`;
  reasoningEffort.hidden = get('reasoning-label').hidden = providerSelect.value === 'claude' || !ModelSettings.usesReasoning(cur);
  updateControls();
}
providerSelect.addEventListener('change', async () => {
  const targetProvider = providerSelect.value;
  if (ModelSettings.providerFor(chosenModel()) !== targetProvider) {
    const nextModel = lastModelByProvider[targetProvider] ||
      (targetProvider === 'claude' ? ModelSettings.defaultClaudeModel : ModelSettings.defaultModel);
    model.value = [...model.options].some(o => o.value === nextModel && o.value !== 'custom') ? nextModel : 'custom';
    if (model.value === 'custom') customModel.value = nextModel;
  }
  updateModelFields();
  try {
    const { settings = {} } = await chrome.storage.local.get('settings');
    const prices = ModelSettings.editablePrices(settings.prices);
    savedProvider = targetProvider;
    savedModel = chosenModel();
    await chrome.storage.local.set({ settings: {
      ...ModelSettings.normalize(settings),
      audio: get('audio').checked, gridOverlay: get('grid-overlay').checked,
      trustedInput: debuggerToggle.checked, economy: get('economy').checked,
      prices, ...currentLimits(), provider: savedProvider, model: savedModel
    } });
    updateControls();
  } catch { /* wait for manual Save settings */ }
});
model.addEventListener('change', updateModelFields);
customModel.addEventListener('input', updateModelFields);
get('allow-actions').addEventListener('change', updateControls);
get('action-mode').addEventListener('change', updateControls);
get('replay-workflow').addEventListener('change', updateControls);
get('economy').addEventListener('change', updateModelFields);
function limitsFrom(settings = {}) {
  return {
    runUsd: settings.runUsd ?? 1, dailyUsd: settings.dailyUsd ?? 5,
    maxSteps: settings.maxSteps ?? 24, maxTokens: settings.maxTokens ?? 50000,
    unlimitedSteps: !!settings.unlimitedSteps
  };
}
function currentLimits() {
  return {
    runUsd: get('run-usd').valueAsNumber, dailyUsd: get('daily-usd').valueAsNumber,
    maxSteps: get('max-steps').valueAsNumber, maxTokens: get('max-tokens').valueAsNumber,
    unlimitedSteps: get('unlimited-steps').checked
  };
}
function limitsChanged() {
  const values = currentLimits();
  return savedLimits && Object.keys(savedLimits).some(key => values[key] !== savedLimits[key]);
}
function spentToday() {
  return spend?.day === new Date().toISOString().slice(0, 10) ? spend.usd : 0;
}
const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 4 });
const money = value => value > 0 && value < 0.0001 ? '<$0.0001' : dollars.format(value);
function updateBudget() {
  const { runUsd, dailyUsd } = currentLimits();
  const used = spentToday();
  const valid = get('daily-usd').validity.valid && get('run-usd').validity.valid;
  const left = Math.max(0, dailyUsd - used);
  const reset = new Date();
  reset.setUTCHours(24, 0, 0, 0);
  for (const option of get('budget-options').children) {
    option.setAttribute('aria-pressed', String(runUsd === Number(option.dataset.task) && dailyUsd === Number(option.dataset.day)));
  }
  const preview = limitsChanged();
  get('budget-left').textContent = valid ? `${preview ? 'Preview: ' : ''}${money(left)} left today` : 'Enter at least $0.01 in whole cents.';
  get('budget-progress').value = valid ? Math.min(1, used / dailyUsd) : 0;
  get('budget-spent').textContent = `${money(used)} spent · Resets at ${reset.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' })}`;
  get('budget-note').textContent = !valid ? '' : !left ? 'Daily limit reached. AI tasks pause until the reset.' :
    runUsd > left ? `Only ${money(left)} remains for your next task.` : '';
  updateControls();
}
get('open-budget').addEventListener('click', () => {
  get('settings').open = true;
  get('budget-heading').focus({ preventScroll: true });
  get('budget-heading').scrollIntoView();
});
get('budget-options').addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  get('run-usd').value = button.dataset.task;
  get('daily-usd').value = button.dataset.day;
  get('settings-status').hidden = true;
  updateBudget();
});
get('settings-form').addEventListener('input', () => {
  get('settings-status').hidden = true;
  updateBudget();
});
get('advanced').addEventListener('invalid', () => { get('advanced').open = true; }, true);
function scheduleBudgetReset() {
  const reset = new Date();
  reset.setUTCHours(24, 0, 0, 0);
  setTimeout(() => { updateBudget(); scheduleBudgetReset(); }, reset - Date.now() + 100);
}
const debuggerToggle = get('trusted-input');
async function debuggerAvailable() {
  try {
    return !!chrome.debugger?.attach && await chrome.permissions.contains({ permissions: ['debugger'] });
  } catch {
    return false;
  }
}
function showDebuggerStatus(available, enabled) {
  debuggerToggle.disabled = !available;
  debuggerToggle.checked = available && enabled;
  get('debugger-status').textContent = !available
    ? 'Chrome Debugger is unavailable. Reload the updated extension at chrome://extensions and review its permissions. Your browser policy may restrict debugging.'
    : enabled
      ? 'Enabled. To click, also check “Allow browser actions with review” for this run. Cancel on Chrome’s debugging banner stops the run.'
      : 'Off. Chrome grants debugger permission at installation, but PagePilot uses it only if you enable it and save.';
}
debuggerToggle.addEventListener('change', () => {
  get('settings-status').hidden = true;
  get('debugger-status').textContent = debuggerToggle.checked
    ? 'Save settings to enable debugging on future runs. Chrome shows a banner while attached. Action and visual permissions still apply.'
    : 'Save settings to turn off debugging and stop any run using it.';
});
get('settings-form').addEventListener('submit', async event => {
  event.preventDefault();
  const name = chosenModel();
  const status = get('settings-status');
  status.hidden = false;
  status.textContent = '';
  try {
    if (!name) throw new Error('Enter a custom model ID.');
    let prices;
    const provider = providerSelect.value;
    try {
      prices = JSON.parse(get('prices').value);
      ModelSettings.requirePrices({ model: name, provider, economy: get('economy').checked, prices });
    } catch (error) {
      get('advanced').open = true;
      throw new Error(error instanceof SyntaxError ? 'Check the price format under Advanced.' : error.message);
    }
    const hasDebugger = await debuggerAvailable();
    const trustedInput = debuggerToggle.checked;
    if (trustedInput && !hasDebugger) {
      showDebuggerStatus(false, false);
      throw new Error('Chrome Debugger is unavailable.');
    }
    savedProvider = provider;
    savedModel = name;
    await chrome.storage.local.set({ settings: {
      provider, model: name, reasoningEffort: reasoningEffort.value, audio: get('audio').checked,
      gridOverlay: get('grid-overlay').checked, trustedInput,
      economy: get('economy').checked, prices, ...currentLimits()
    } });
    const existingKeys = await readSavedKeys();
    const typedOpenai = get('api-key').value.trim();
    const typedClaude = get('claude-key').value.trim();
    const customOpenai = !!typedOpenai || existingKeys.source?.openai === 'storage';
    const customClaude = !!typedClaude || existingKeys.source?.claude === 'storage';
    const openaiKey = typedOpenai || existingKeys.openai;
    const claudeKey = typedClaude || existingKeys.claude;
    await chrome.storage.local.set({
      apiKeys: {
        openai: customOpenai ? openaiKey : '',
        claude: customClaude ? claudeKey : '',
        customOpenai,
        customClaude
      }
    });
    get('api-key').value = '';
    get('claude-key').value = '';
    updateKeyPlaceholders(await readSavedKeys());
    showDebuggerStatus(hasDebugger, trustedInput);
    status.textContent = 'Settings saved locally.';
    await globalThis.checkSavedKey?.(provider, status);
    } catch (error) {
    status.textContent = 'Settings not saved: ' + error.message;
    log(status.textContent, 'error');
  }
});
get('test-keys').addEventListener('click', async () => {
  const status = get('key-test-status');
  status.hidden = false;
  status.textContent = 'Testing OpenAI and Claude keys…';
  try {
    const saved = await readSavedKeys();
    const openaiKey = get('api-key').value.trim() || saved.openai;
    const claudeKey = get('claude-key').value.trim() || saved.claude;
    const results = [];
    if (!openaiKey) results.push('OpenAI: missing');
    else {
      const r = await fetch('https://api.openai.com/v1/models', { headers: { Authorization: 'Bearer ' + openaiKey } });
      if (r.ok) results.push('OpenAI: OK ✓');
      else {
        const d = await r.json().catch(() => ({}));
        results.push(`OpenAI: HTTP ${r.status} (${d?.error?.message || 'failed'})`);
      }
    }
    if (!claudeKey) results.push('Claude: missing');
    else {
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'x-api-key': claudeKey,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          model: ModelSettings.economyClaudeModel,
          max_tokens: 1,
          messages: [{ role: 'user', content: 'hi' }]
        })
      });
      if (r.ok) results.push('Claude: OK ✓');
      else {
        const d = await r.json().catch(() => ({}));
        results.push(`Claude: HTTP ${r.status} (${d?.error?.message || 'failed'})`);
      }
    }
    status.textContent = results.join(' · ');
  } catch (error) {
    status.textContent = 'Key test error: ' + error.message;
  }
});
get('clear-key').addEventListener('click', async () => {
  try {
    await Promise.all([chrome.storage.local.remove('apiKeys'), chrome.storage.session.remove('apiKey')]);
    get('api-key').value = '';
    get('claude-key').value = '';
    const active = await readSavedKeys();
    updateKeyPlaceholders(active);
    log(active.openai || active.claude
      ? 'Custom storage keys cleared; keys.local.json fallback remains active.'
      : 'Saved API keys cleared from extension storage.');
  } catch (error) { log(error.message, 'error'); }
});
get('memory-form').addEventListener('submit', async event => {
  event.preventDefault();
  try {
    await chrome.storage.local.set({ memory: {
      personal: get('personal').value.trim(), instructions: get('instructions').value.trim(),
      notes: get('notes').value.split('\n').map(x => x.trim().slice(0, 1000)).filter(Boolean).slice(-20)
    } });
    editVersion = 0;
    log('Memory saved locally.');
  } catch (error) { log(error.message, 'error'); }
});
async function load() {
  const { settings: saved, memory = {}, spend: storedSpend } = await chrome.storage.local.get(['settings', 'memory', 'spend']);
  spend = storedSpend;
  savedLimits = limitsFrom(saved);
  const settings = ModelSettings.normalize(saved);
  savedModel = settings.model;
  savedProvider = settings.provider || ModelSettings.providerFor(settings.model);
  savedEconomy = settings.economy !== false;
  providerSelect.value = savedProvider;
  model.value = [...model.options].some(option => option.value === settings.model && option.value !== 'custom') ?
    settings.model : 'custom';
  customModel.value = model.value === 'custom' ? settings.model : '';
  reasoningEffort.value = settings.reasoningEffort;
  get('grid-overlay').checked = settings.gridOverlay !== false;
  showDebuggerStatus(await debuggerAvailable(), settings.trustedInput === true);
  get('audio').checked = !!settings.audio;
  get('max-steps').value = savedLimits.maxSteps;
  get('max-tokens').value = savedLimits.maxTokens;
  get('run-usd').value = savedLimits.runUsd;
  get('daily-usd').value = savedLimits.dailyUsd;
  get('prices').value = JSON.stringify(ModelSettings.editablePrices(settings.prices), null, 2);
  get('economy').checked = settings.economy !== false;
  get('unlimited-steps').checked = !!settings.unlimitedSteps;
  updateModelFields();
  updateBudget();
  scheduleBudgetReset();
  get('personal').value = memory.personal || '';
  get('instructions').value = memory.instructions || '';
  get('notes').value = (memory.notes || []).join('\n');
  const keys = await readSavedKeys();
  updateKeyPlaceholders(keys);
  await loadMissionState();
  await loadWorkflows();
}
async function showMoveStats() {
  const { returnOfferMovesV2 = {}, returnOfferRoutesV2 = {}, storyMovesEnabled = true } =
    await chrome.storage.local.get(['returnOfferMovesV2', 'returnOfferRoutesV2', 'storyMovesEnabled']);
  const list = get('story-steps');
  list.replaceChildren();
  for (const [mission, route] of Object.entries(returnOfferRoutesV2)) {
    route.forEach(({ target, input, expected, wins, paused }, i) => {
      const item = document.createElement('li');
      const action = input.name === 'follow_story_hud' ? 'Follow mission prompts locally' : input.name === 'approach_marker' ?
        (/green box/i.test(target) ? 'Drive W, brake on Space prompt' : 'Follow marker' + (input.interact_key ? ` + ${input.interact_key}` : '')) :
        `Press ${input.key}`;
      item.textContent = `#${mission}.${i + 1} ${target} → ${action} → ${expected} (${wins} confirmed${paused ? ', paused' : ''})`;
      list.append(item);
    });
  }
  get('story-moves').checked = storyMovesEnabled;
  const entries = Object.entries(returnOfferMovesV2);
  get('move-stats').textContent = entries.length ? entries.map(([id, m]) =>
    `${id}: ${m.wins} confirmed, ${m.misses} missed${m.paused ? ' (paused)' : ''}`).join(' · ') :
    'Local only. A move is saved when its expected objective appears. Missed moves pause.';
}
get('story-moves').addEventListener('change', () => chrome.storage.local.set({ storyMovesEnabled: get('story-moves').checked }));
get('starter-moves').addEventListener('click', async () => {
  try {
    const starter = await (await fetch(chrome.runtime.getURL('starter-routes.json'))).json();
    const { returnOfferRoutesV2 = {}, returnOfferMovesV2 = {} } =
      await chrome.storage.local.get(['returnOfferRoutesV2', 'returnOfferMovesV2']);
    if (running || recording) return;
    let added = 0;
    for (const [number, route] of Object.entries(starter)) {
      if (returnOfferRoutesV2[number]?.length) continue;
      const steps = route.filter(step => !returnOfferMovesV2[step.rule]?.paused);
      returnOfferRoutesV2[number] = steps;
      added += steps.length;
    }
    await chrome.storage.local.set({ returnOfferRoutesV2 });
    get('mission-hud').textContent = `Added ${added} steps. Existing routes and paused steps kept.`;
  } catch (error) {
    get('mission-hud').textContent = `Could not add tested steps: ${error.message}`;
  }
});
get('forget-moves').addEventListener('click', async () => {
  await chrome.storage.local.remove(['returnOfferMovesV2', 'returnOfferRoutesV2']);
  await showMoveStats();
});
chrome.storage.onChanged.addListener(changes => {
  if (changes.returnOfferMovesV2 || changes.returnOfferRoutesV2 || changes.storyMovesEnabled) showMoveStats();
});
showMoveStats();
function buildMissionPrompt(num, preset, note) {
  const focus = note ? ` Current objective/note: "${note}".` : '';
  const controls = `Focus ONLY on this single quest/mission (#${num}).${focus} Use DOM gameHud telemetry first to save tokens. When a distance marker appears in gameHud.markers, call approach_marker (local 140ms steering + sprint loop, 0 extra API tokens) instead of repeated hold_keys; use Map (M) / Tracker, Fast travel (Enter) or Set GPS (G) when far, and interact with E/F/Tab. Stop cleanly with done as soon as THIS single mission/side quest completes/advances, reports all objectives complete, or hits a high-speed timed race needing manual control.`;
  return {
    all_quests: `Quest #${num} (All Missions & Side Quests): Inspect the active HUD, Map (M), and Tracker across all categories in priority order: Main Missions first, then Side jobs, Encounters, Timed runs, Muni, and Landmarks. Pick the next incomplete mission or side quest (do not repeat finished ones), Fast travel or navigate to it, and complete THAT single quest. ${controls}`,
    current: `Mission #${num} (Main Mission): Play and complete only the active Main Mission objective on screen. In the green box driving test use approach_marker with max_ms 12000 for each stop: it brakes automatically. This is not a race. ${controls}`,
    side_job: `Side Quest #${num} (Side Jobs): Open Map (M) or Tracker, expand/open Side jobs, select an incomplete Side job, Fast travel (Enter) or move to it, and complete it. ${controls}`,
    encounter: `Side Quest #${num} (Encounters): Open Map (M) or Tracker, expand/open Encounters, select a nearby/incomplete Encounter, Fast travel (Enter) or move to it, and interact/complete it. ${controls}`,
    timed_run: `Side Quest #${num} (Timed Runs): Open Map (M) or Tracker, select an incomplete Timed run, Fast travel (Enter) to its start, trigger it, and drive/run toward the target (if sub-second steering is needed, stop cleanly with done at the starting line or mid-run so the user can steer). ${controls}`,
    muni: `Side Quest #${num} (Muni Transit): Open Map (M) or Tracker, open Muni objectives, Fast travel (Enter) or move to the Muni station/objective, complete it, and stop with done. ${controls}`,
    landmark: `Side Quest #${num} (Landmarks): Open Map (M) or Tracker, open Landmarks, pick an unvisited Landmark, Fast travel (Enter) or move to it, collect/discover it, and stop with done. ${controls}`,
    rides_career: `Career / Rides #${num}: Open Tab / Rides / Garage / Career menu or check active earnings/upgrade tasks, complete one ride/upgrade/career step, and stop with done. ${controls}`,
    fast_travel: `Mission #${num}: Open Map (M) or Tracker, locate the active mission or chosen side quest${note ? ` ("${note}")` : ''}, use Fast travel (Enter) or Set GPS (G), then Resume (Esc) and call done.`,
    approach: `Mission #${num}: Look at the on-screen waypoint marker/distance${note ? ` for "${note}"` : ''}. Hold W or W,Shift, adjust camera with I/O or drag, and press E/F to trigger or advance this objective. Call done once triggered or completed.`
  }[preset] || `Mission #${num}: ${controls}`;
}
function renderMissionState() {
  const num = Math.max(1, Number(missionState.number) || 1);
  get('mission-num').value = num;
  get('mission-badge').textContent = `Mission ${num}`;
  get('mission-preset').value = missionState.preset || 'all_quests';
  get('mission-note').value = missionState.note || '';
  get('mission-auto').checked = !!missionState.auto;
  get('mission-queue-count').value = Math.max(1, Math.min(50, Number(missionState.queueCount) || 10));
  const list = missionState.completed || [];
  get('mission-log').hidden = !list.length;
  get('mission-log-actions').hidden = !list.length;
  get('mission-log').replaceChildren(...list.map(item => {
    const li = document.createElement('li');
    li.textContent = `#${item.number} (${item.label}): ${item.summary}`;
    return li;
  }));
}
async function loadMissionState() {
  const { missionState: saved } = await chrome.storage.local.get('missionState');
  if (saved && typeof saved === 'object') {
    missionState = { number: 1, note: '', preset: 'all_quests', auto: false, queueCount: 10, completed: [], ...saved };
  }
  renderMissionState();
}
async function saveMissionState() {
  missionState.number = Math.max(1, Math.min(99, Number(get('mission-num').value) || 1));
  missionState.preset = get('mission-preset').value || 'all_quests';
  missionState.note = get('mission-note').value.trim().slice(0, 200);
  missionState.auto = get('mission-auto').checked;
  missionState.queueCount = Math.max(1, Math.min(50, Number(get('mission-queue-count').value) || 10));
  await chrome.storage.local.set({ missionState });
}
async function scanMissionHud() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    await grantSite(tab);
    const [res] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        const lines = (document.body?.innerText || '').split(/\n+/).map(s => s.trim()).filter(Boolean);
        const categories = [];
        for (let i = 0; i < lines.length; i++) {
          if (/^(Missions|Side jobs|Timed runs|Encounters|Muni|Landmarks)$/i.test(lines[i])) {
            const count = /^\d+$/.test(lines[i + 1] || '') ? ` (${lines[i + 1]})` : '';
            categories.push(lines[i] + count);
          }
        }
        const visibleButtons = [...document.querySelectorAll('button, [role=button]')].filter(el => {
          const r = el.getBoundingClientRect();
          const st = getComputedStyle(el);
          return r.width > 0 && r.height > 0 && st.visibility === 'visible' && st.opacity !== '0';
        }).map(el => (el.innerText || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 12);
        return { title: document.title, lines: lines.slice(0, 20), categories, visibleButtons };
      }
    });
    const info = res?.result || {};
    const actLine = (info.lines || []).find(l => /ACT\s+[IVX]+|MISSION|LOCALHOST|\d+\s*\/\s*\d+/i.test(l));
    const summaryLines = (info.lines || []).filter(l => !/^Built with$/i.test(l)).slice(0, 6);
    if (actLine && !get('mission-note').value.trim()) {
      get('mission-note').value = actLine.slice(0, 120);
      await saveMissionState();
    }
    const cats = info.categories?.length ? ` · Categories: ${info.categories.join(', ')}` : '';
    get('mission-hud').textContent = summaryLines.length
      ? `HUD: ${summaryLines.join(' · ')}${cats}`
      : `Visible controls: ${(info.visibleButtons || []).join(' | ') || '3D canvas active'}${cats}`;
    renderMissionState();
  } catch (error) {
    get('mission-hud').textContent = 'Scan HUD failed: ' + error.message;
  }
}
async function startMissionFromUi(fromQueue = false, localOnly = false, timed = false, sideQueue = false, auto = false) {
  if (get(localOnly ? 'local-story' : 'run-mission').disabled) return;
  clearTimeout(autoQueueTimer);
  const num = auto ? 1 : Math.max(1, Math.min(99, Number(get('mission-num').value) || 1));
  const preset = timed ? 'timed_run' : localOnly ? 'current' : get('mission-preset').value || 'all_quests';
  const note = get('mission-note').value.trim();
  let tabOrigin = '';
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.url) tabOrigin = new URL(tab.url).origin;
  } catch { /* resolved in start */ }
  if (localOnly && (tabOrigin !== 'https://www.returnoffergame.com' || (!timed && !auto && !get('story-moves').checked))) {
    get('mission-hud').textContent = 'Open Return Offer and enable matching moves first.';
    return;
  }
  if (!fromQueue) {
    const queueCount = Math.max(1, Math.min(50, Number(get('mission-queue-count').value) || 10));
    autoQueueRemaining = !localOnly && get('mission-auto').checked ? Math.max(0, queueCount - 1) : 0;
    autoQueueOrigin = undefined;
  }
  saveMissionState().catch(() => {});
  get('replay-workflow').checked = false;
  get('allow-actions').checked = true;
  get('action-mode').value = 'auto';
  get('allow-vision').checked = !localOnly && (tabOrigin !== 'https://www.returnoffergame.com' || get('story-vision').checked);
  task.value = localOnly ? 'Play Return Offer' : buildMissionPrompt(num, preset, note);
  const through = auto && !timed ? 25 : localOnly && !timed && get('mission-auto').checked ?
    Math.min(25, num + Math.max(1, Math.min(50, Number(get('mission-queue-count').value) || 10)) - 1) : undefined;
  activeMissionRun = { number: num, preset, note, fromQueue, origin: tabOrigin, localOnly, through, sideQueue, auto };
  updateControls();
  const budgetTip = !localOnly && (savedLimits?.maxTokens || 50000) < 100000 ? ' (Tip: click "Game settings (250k)" if runs stop at 50k tokens)' : '';
  get('mission-hud').textContent = sideQueue ? 'Playing all side jobs…' : timed ? 'Checking side job…' :
    `Running #${num} (${preset})${autoQueueRemaining > 0 ? ` · ${autoQueueRemaining} more queued after this` : ''}…${budgetTip}`;
  get('start').click();
}
get('mission-num').addEventListener('change', () => { saveMissionState().then(renderMissionState).catch(() => {}); });
get('mission-preset').addEventListener('change', () => { saveMissionState().catch(() => {}); });
get('mission-note').addEventListener('change', () => { saveMissionState().catch(() => {}); });
get('mission-auto').addEventListener('change', () => { saveMissionState().catch(() => {}); });
get('mission-queue-count').addEventListener('change', () => { saveMissionState().catch(() => {}); });
get('scan-mission').addEventListener('click', scanMissionHud);
get('run-mission').addEventListener('click', () => startMissionFromUi(false));
get('local-story').addEventListener('click', () => startMissionFromUi(false, true));
get('local-timed').addEventListener('click', () => startMissionFromUi(false, true, true));
get('local-all-jobs').addEventListener('click', () => startMissionFromUi(false, true, true, true));
get('next-mission').addEventListener('click', () => {
  if (get('next-mission').disabled) return;
  const next = Math.min(99, (Number(get('mission-num').value) || 1) + 1);
  get('mission-num').value = next;
  get('mission-note').value = '';
  saveMissionState().then(renderMissionState).catch(() => {});
  startMissionFromUi(false);
});
get('mission-reset').addEventListener('click', async () => {
  autoQueueRemaining = 0;
  clearTimeout(autoQueueTimer);
  missionState = { number: 1, note: '', preset: 'all_quests', auto: get('mission-auto').checked, queueCount: Number(get('mission-queue-count').value) || 10, completed: [] };
  await saveMissionState();
  renderMissionState();
  get('mission-hud').textContent = 'Mission tracker reset to Mission 1.';
});
get('game-preset').addEventListener('click', async () => {
  try {
    const hasDebugger = await debuggerAvailable();
    get('unlimited-steps').checked = true;
    get('max-tokens').value = 250000;
    get('economy').checked = false;
    if (hasDebugger) debuggerToggle.checked = true;
    updateModelFields();
    updateBudget();
    const { settings = {} } = await chrome.storage.local.get('settings');
    const name = chosenModel();
    const provider = providerSelect.value;
    const prices = ModelSettings.editablePrices(settings.prices);
    savedProvider = provider;
    savedModel = name;
    savedEconomy = false;
    await chrome.storage.local.set({
      settings: {
        ...ModelSettings.normalize(settings),
        provider,
        model: name,
        reasoningEffort: reasoningEffort.value,
        audio: get('audio').checked,
        gridOverlay: get('grid-overlay').checked,
        trustedInput: hasDebugger,
        economy: false,
        prices,
        ...currentLimits(),
        unlimitedSteps: true,
        maxTokens: 250000
      }
    });
    savedLimits = currentLimits();
    showDebuggerStatus(hasDebugger, hasDebugger);
    updateControls();
    get('mission-hud').textContent = `Applied Game settings: 250k tokens, unlimited steps, Economy off${hasDebugger ? ', Chrome Debugger on' : ''}.`;
    log('Applied Game settings preset locally.');
  } catch (error) {
    get('mission-hud').textContent = 'Game settings error: ' + error.message;
  }
});
load().catch(error => log(error.message, 'error'));

get('voice').addEventListener('click', () => {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) { log('Speech recognition is not available in this Chrome build.', 'warning'); return; }
  if (recognition) { recognition.stop(); return; }
  const session = new SpeechRecognition();
  recognition = session;
  session.lang = navigator.language;
  session.onstart = () => { get('voice').textContent = 'Listening…'; };
  session.onresult = event => {
    task.value = [task.value.trim(), event.results[0][0].transcript].filter(Boolean).join(' ').slice(0, 5000);
  };
  session.onerror = event => log(event.error === 'not-allowed' ?
    'Enable microphone access from the link in Settings, then try Dictate again.' :
    'Speech recognition: ' + event.error, 'warning');
  session.onend = () => { get('voice').textContent = 'Dictate'; recognition = undefined; };
  try { session.start(); } catch (error) { recognition = undefined; log(error.message, 'warning'); }
});
