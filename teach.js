const Teach = (() => {
  const LIMIT = 30;
  let active;
  let saving = false;

  function safeUrl(raw) {
    try {
      const url = new URL(raw);
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
      return (url.origin + url.pathname).slice(0, 450);
    } catch { return null; }
  }
  function notify(port, message) {
    try { port.postMessage(message); } catch { /* Panel closed. */ }
  }
  function add(record, step) {
    if (active !== record) return;
    const last = record.steps.at(-1);
    if (['type', 'select', 'check'].includes(step.action) && (last?.action === step.action || last?.action === 'click') &&
        last.url === step.url && JSON.stringify(last.element) === JSON.stringify(step.element)) {
      record.steps[record.steps.length - 1] = step;
    } else if (step.action === 'navigate' && last?.action === 'navigate' && last.url === step.url) {
      return;
    } else if (record.steps.length < LIMIT) {
      record.steps.push(step);
      notify(record.port, { type: 'record_count', count: record.steps.length, limit: LIMIT });
    } else {
      notify(record.port, { type: 'record_warning', error: 'Recording limit reached. Additional steps are not being saved.' });
    }
  }
  async function watch(record, tab) {
    if (active !== record || !tab.active || tab.windowId !== record.windowId) return false;
    const attempt = ++record.attempt;
    record.tabId = undefined;
    const url = safeUrl(tab.url);
    if (!url || tab.pendingUrl) throw new Error('Switch to a loaded HTTP or HTTPS site.');
    record.watched.add(tab.id);
    const send = () => chrome.tabs.sendMessage(tab.id, {
      channel: 'page-pilot', operation: 'record', token: record.token
    }, { frameId: 0 });
    let response;
    try {
      response = await send();
    } catch (error) {
      if (!error.message.includes('Receiving end does not exist')) throw error;
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['page.js'] });
      if (active !== record || attempt !== record.attempt) return false;
      response = await send();
    }
    if (active !== record || attempt !== record.attempt) return false;
    if (!response || response.error) throw new Error(response?.error || 'Recording bridge did not respond.');
    record.tabId = tab.id;
    if (record.rawUrl !== tab.url || record.lastTab !== tab.id) {
      record.rawUrl = tab.url;
      record.lastTab = tab.id;
      add(record, { action: 'navigate', url });
    }
    if (record.paused) notify(record.port, { type: 'record_count', count: record.steps.length, limit: LIMIT });
    record.paused = false;
    return true;
  }
  function watchLater(tab) {
    if (!active?.ready || !tab.active || tab.windowId !== active.windowId) return;
    const record = active;
    const watching = watch(record, tab);
    const attempt = record.attempt;
    watching.catch(error => {
      if (active !== record || attempt !== record.attempt || record.paused) return;
      record.paused = true;
      notify(record.port, { type: 'record_warning', error: 'Recording paused on this tab. Return to an accessible site or stop and save. ' + error.message });
    });
  }
  chrome.tabs.onActivated.addListener(({ tabId }) => {
    if (active) chrome.tabs.get(tabId).then(watchLater).catch(() => {});
  });
  chrome.tabs.onUpdated.addListener((_tabId, change, tab) => {
    if (active && (change.url || change.status === 'complete')) watchLater(tab);
  });
  chrome.runtime.onMessage.addListener((message, sender) => {
    const record = active;
    if (!record || message.channel !== 'page-pilot-record' || message.token !== record.token ||
        sender.id !== chrome.runtime.id || sender.frameId !== 0 || sender.tab?.id !== record.tabId ||
        !['click', 'type', 'select', 'check', 'press_key', 'submit_form', 'manual_submit'].includes(message.action)) return;
    const url = safeUrl(sender.url);
    if (!url || !message.element) return;
    const { tag, type, label, href, scope } = message.element;
    add(record, {
      action: message.action, url, element: { tag, type, label, href: safeUrl(href) || undefined, scope },
      ...(typeof message.value === 'string' ? { value: message.value.slice(0, 250) } : {}),
      ...(typeof message.value === 'boolean' ? { value: message.value } : {})
    });
  });
  function detach(record) {
    if (active === record) active = undefined;
    for (const tabId of record.watched) {
      chrome.tabs.sendMessage(tabId, { channel: 'page-pilot', operation: 'record', token: record.token, stop: true }, { frameId: 0 })
        .catch(() => {});
    }
  }
  async function start(port, { tabId, name }) {
    const title = typeof name === 'string' ? name.trim().slice(0, 80) : '';
    if (active || saving || !title) {
      notify(port, { type: 'record_status', recording: false, error: active || saving ? 'Another workflow is recording or saving.' : 'Name the workflow first.' });
      return;
    }
    const record = { port, token: crypto.randomUUID(), title, steps: [], watched: new Set(), attempt: 0 };
    active = record;
    try {
      const tab = await chrome.tabs.get(tabId);
      if (!safeUrl(tab.url)) throw new Error('Open a regular website before recording.');
      record.windowId = tab.windowId;
      if (!await watch(record, tab)) throw new Error('Switch back to the active website before recording.');
      const current = await chrome.tabs.get(tabId);
      if (!current.active || current.url !== tab.url || current.pendingUrl) throw new Error('The tab changed; start recording again.');
      if (active === record) {
        record.ready = true;
        notify(port, { type: 'record_status', recording: true });
      }
    } catch (error) {
      detach(record);
      notify(port, { type: 'record_status', recording: false, error: error.message });
    }
  }
  async function stop(port) {
    const record = active;
    if (record?.port !== port) return;
    saving = true;
    detach(record);
    try {
      if (!record.steps.some(step => step.action !== 'navigate') && record.steps.length < 2) {
        throw new Error('No actions recorded. Try a control outside a sign-in form. PagePilot skips forms with a password field, even if it’s blank.');
      }
      const { workflows = [] } = await chrome.storage.local.get('workflows');
      const workflow = { id: crypto.randomUUID(), name: record.title, steps: record.steps };
      await chrome.storage.local.set({ workflows: [...workflows, workflow].slice(-20) });
      notify(port, { type: 'record_status', recording: false, savedId: workflow.id });
    } catch (error) {
      notify(port, { type: 'record_status', recording: false, error: error.message });
    } finally {
      saving = false;
    }
  }
  return {
    start, stop, busy: () => !!active || saving,
    disconnect(port) { if (active?.port === port) detach(active); }
  };
})();
