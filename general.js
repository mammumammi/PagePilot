// Help for ordinary websites: following a task to another site, fewer questions for harmless steps,
// ordering lists, notes, quiz review and plain advice when something stops.
// run.free is never set for Return Offer, Learn Devin, Kahoot or workflow replay, which have their own logic.

const privateSite = /(^|\.)(accounts?|login|signin|auth|sso|idp|pay|payments?|checkout|wallet|\w*bank\w*|paypal|stripe|razorpay|paytm|phonepe|adyen|klarna|plaid)\./i;
async function followSite(run, opener, knownTabs = []) {
  if (!run.free || run.controller.signal.aborted) return false;
  if (opener != null && run.tabId === opener) {
    const opened = (await chrome.tabs.query({ windowId: run.windowId })).filter(tab =>
      tab.openerTabId === opener && !knownTabs.includes(tab.id) && !run.tabs.has(tab.id) && /^https?:/.test(tab.pendingUrl || tab.url || ''));
    if (opened.length === 1) {
      run.tabs.add(opened[0].id);
      run.parents.set(opened[0].id, opener);
      run.tabId = opened[0].id;
    }
  }
  let tab = await chrome.tabs.get(run.tabId);
  const address = item => { try { return new URL(item.pendingUrl || item.url); } catch { return null; } };
  let url = address(tab);
  if (!url || !/^https?:$/.test(url.protocol) || url.origin === run.origin) return false;
  // Links often pass through a short redirect. Ask about the place where it settles.
  for (const end = Date.now() + 6000; Date.now() < end && (tab.status !== 'complete' || tab.pendingUrl);) {
    await delay(150);
    live(run);
    tab = await chrome.tabs.get(run.tabId);
  }
  url = address(tab);
  if (!url || url.origin === run.origin) return false;
  if (!/^https?:$/.test(url.protocol) || privateSite.test(url.hostname + '.')) {
    throw new Error(`The task moved to ${url.hostname || 'another page'}, which looks like a sign-in or payment page. Do that part yourself.`);
  }
  if ((run.sites ||= new Set([run.origin])).size >= 8 && !run.sites.has(url.origin)) throw new Error('This task has moved between too many sites.');
  const pattern = url.protocol + '//' + url.hostname + '/*';
  const known = run.sites.has(url.origin) && await chrome.permissions.contains({ origins: [pattern] });
  if (!known) {
    await approve(run, `This task moved to ${url.hostname}. Let PagePilot read that page and continue your task there?`,
      { siteApproval: 'Continue there', siteOrigin: url.origin });
    if (!await chrome.permissions.contains({ origins: [pattern] })) throw new Error(`Chrome did not allow access to ${url.hostname}.`);
  }
  const now = address(await chrome.tabs.get(run.tabId));
  if (now?.origin !== url.origin) throw new Error('The page moved again before you answered.');
  run.sites.add(url.origin);
  run.origin = url.origin;
  run.embedOrigins = [];
  run.quizQueue = run.quizOrder = run.skipReviewOrigin = undefined;
  run.siteApproval = { origin: run.origin, tabId: run.tabId };
  log(run, 'Continuing on ' + url.hostname + '.');
  return true;
}

// Words that commit, send, pay, delete or agree to something always get their own question.
const commits = /\b(pay|buy|purchase|check ?out|orders?|reserve|book(?: now)?|subscribe|unsubscribe|donate|tip|bid|send|submit|post|publish|share|tweet|reply|comment|message|invite|follow|unfollow|like|connect|delete|remove|erase|clear|reset|discard|cancel|close account|deactivate|archive|leave|block|report|sign|log ?in|log ?out|register|join|apply|enrol+|accept|agree|allow|authori[sz]e|approve|confirm|consent|terms|newsletter|marketing|yes|ok|okay|finish|complete|transfer|withdraw|deposit|swap|stake|mint|claim|upload|install|download|save|update|start (?:free )?trial|upgrade|eliminar|borrar|comprar|pagar|enviar|publicar|aceptar|excluir|apagar|supprimer|acheter|payer|envoyer|accepter|kaufen|bezahlen|senden|akzeptieren|entfernen)\b|l.schen/i;
const privatePath = /\/(?:check-?out|cart|basket|payments?|billing|account|settings|security|admin|profile|preferences)(?:\/|$)/i;
const searchWords = /^(?:search|find|go|filter|apply filters?|show results)\b/i;
function approvedFreeStep(run, action, element, dropTarget, observation) {
  const grant = run.siteApproval;
  if (!run.free || run.quizOpen || !grant || run.controller.signal.aborted || !run.allowActions || grant.origin !== run.origin ||
      grant.tabId !== run.tabId || new URL(observation.url).origin !== run.origin) return false;
  if (action.name === 'press_key' && !element) return /^(Arrow\w+|Tab|Escape|Home|End|PageUp|PageDown)$/.test(action.key);
  if (!element || element.disabled || element.personal || element.fallbackFrame) return false;
  try { if (new URL(observation.routing[element.frameId].url).origin !== run.origin) return false; } catch { return false; }
  const label = element.label || '';
  if (!label || highRisk.test(label)) return false;
  const search = searchWords.test(label);
  const around = (element.scope || []).filter(([role]) => /dialog/.test(role)).map(([, text]) => text).join(' ');
  if (action.name === 'submit_form') return search;
  if (commits.test(label) && !search || commits.test(around)) return false;
  if (element.href) {
    if (action.name !== 'click' && action.name !== 'hover') return false;
    try { return !commits.test(new URL(element.href).pathname.replace(/[-_/]/g, ' ').slice(0, 200)) || /\b(?:post|comment|order|share|message|report|update)s?\b/i.test(new URL(element.href).pathname) && !/\b(?:delete|remove|log-?out|unsubscribe|cancel|confirm|buy|pay)\b/i.test(new URL(element.href).pathname); }
    catch { return false; }
  }
  if (action.name === 'type') return action.text.length <= 1000 && !/@|\d{7,}|https?:/.test(action.text);
  if (action.name === 'press_key') return /^(Arrow\w+|Tab|Escape|Home|End)$/.test(action.key) || action.key === 'Enter' && /search|find|query/i.test(label);
  if (action.name === 'hover') return true;
  if (privatePath.test(new URL(observation.url).pathname)) return false;
  if (action.name === 'select') return !commits.test(action.value || '');
  if (action.name === 'drag_and_drop') return !!dropTarget && !commits.test(dropTarget.label || '') && !highRisk.test(dropTarget.label || '');
  // A word in a script PagePilot has no list for could mean anything, so ask.
  return ['click', 'check'].includes(action.name) && !/[^\x00-\u024f\s\u2000-\u2bff]/.test(label);
}

const orderUp = /^(?:move )?up\b|^[↑▲⬆]/i, orderDown = /^(?:move )?down\b|^[↓▼⬇]/i;
const plainText = value => String(value || '').toLowerCase().replace(/\s+/g, ' ').trim();
// One reply gives the whole order. The arrows are then pressed one by one, checking the list each time.
function nextOrderStep(run, observation) {
  const order = run.quizOrder;
  if (!order) return;
  const stop = () => { run.quizOrder = undefined; };
  const buttons = observation.elements.filter(el => el.row && (orderUp.test(el.label) || orderDown.test(el.label)))
    .sort((a, b) => a.rect.y - b.rect.y);
  const rows = [...new Set(buttons.map(el => el.row))];
  const now = rows.map(row => order.labels.filter(label => plainText(row).includes(plainText(label))).sort((a, b) => b.length - a.length)[0]);
  if (order.outline !== JSON.stringify(observation.outline) || ++order.moves > 80 || rows.length !== order.labels.length ||
      now.some(label => !label) || new Set(now).size !== now.length) return stop();
  const at = order.labels.findIndex((label, i) => now[i] !== label);
  if (at === -1) {
    stop();
    const next = order.next && observation.elements.filter(el => elementIdentity(el) === elementIdentity(order.next));
    return next?.length === 1 && !next[0].disabled ? { name: 'click', id: next[0].id, outcome: 'content_changed' } : undefined;
  }
  const from = now.indexOf(order.labels[at]);
  const up = buttons.find(el => el.row === rows[from] && orderUp.test(el.label) && !el.disabled);
  const down = buttons.find(el => el.row === rows[from - 1] && orderDown.test(el.label) && !el.disabled);
  const button = up || down;
  if (!button) return stop();
  return { name: 'click', id: button.id, outcome: 'content_changed' };
}

// Keep a short list of what was answered, for reading afterwards.
const movesOn = /^\W*(?:next|back|previous|continue|check|submit|finish|start|play|done|move|up|down|skip)\b/i;
function recordAnswer(run, question, answer) {
  if (!answer) return;
  const log = run.quizLog ||= [];
  const last = log.at(-1);
  if (last?.question === question) { if (!last.answers.includes(answer)) last.answers.push(answer); }
  else if (log.length < 60) log.push({ question, answers: [answer] });
}
function recordQuizStep(run, observation, element, action) {
  if (!run.quizOpen || !element || !['click', 'check', 'type', 'select'].includes(action.name) || element.href || movesOn.test(element.label || '')) return;
  const heads = [...observation.outline, ...observation.frames.flatMap(frame => frame.outline || [])].map(item => item.text).filter(Boolean);
  const own = element.scope?.map(([, text]) => text).find(text => text);
  const field = ['type', 'select'].includes(action.name);
  const question = field && /\?|_{2,}/.test(element.label || '') ? element.label :
    (['radio', 'checkbox'].includes(element.type) && own) || heads.filter(text => /\?/.test(text)).at(-1) || own || heads.at(-1) || 'Question';
  recordAnswer(run, question.slice(0, 160), (field ? action.text || action.value : element.label).slice(0, 120));
}
function showQuizReview(run) {
  if (!run.quizLog?.length || run.reviewed) return;
  run.reviewed = true;
  log(run, 'Answers given\n' + run.quizLog.map((item, i) => `${i + 1}. ${item.question}\n   → ${item.answers.join(', ')}`).join('\n'), 'answer');
}

// Pages whose question is drawn as a picture have almost no controls to read.
function drawnPage(run, observation) {
  if (!(run.quizOpen || run.free) || !run.allowVision || observation.gameHud?.hudLines?.length) return false;
  const [w, h] = observation.viewport;
  return observation.elements.some(el => el.tag === 'canvas' && el.inViewport && el.rect.width * el.rect.height > w * h * 0.15) &&
    observation.elements.filter(el => el.tag !== 'canvas' && !el.href && el.inViewport).length <= 4;
}
const shotKey = url => { let h = 0; for (let i = 0; i < url.length; i += 7) h = (h * 31 + url.charCodeAt(i)) | 0; return h + ':' + url.length; };

function whatToDo(message) {
  const advice = [
    [/API key is missing|Add your .* API key|HTTP 401/i, 'Open Settings, paste your AI key again and press Save.'],
    [/HTTP 429/i, 'Your AI account is out of credit or too busy. Check its billing page, or wait a minute and press Start again.'],
    [/HTTP 40[034]/i, 'Your AI account may not have this model. Check your key in Settings, or switch between OpenAI and Claude.'],
    [/dollar budget|Token budget|Run budget|Run time limit/i, 'Raise “Most it may spend” in Settings, or give it a smaller task.'],
    [/Review declined or expired/i, 'Press Start again and answer the question within 2 minutes.'],
    [/approved origin|moved again|Chrome did not allow/i, 'Open the page you want, then press Start again and allow the site.'],
    [/sign-in or payment page/i, 'When you are back on a normal page, press Start again.'],
    [/Receiving end does not exist|message port|Cannot access|No tab with id|Extension context/i, 'Refresh the page, then press Start again.'],
    [/no verified progress|repeated attempts|could not (?:confirm|verify)/i, 'Look at the page. If it is ready for the next step, press Start again to carry on from there.'],
    [/Trusted (?:input|keyboard)|debugg/i, 'Close other tools that control Chrome, reload PagePilot at chrome://extensions and try again.'],
    [/Failed to fetch|NetworkError|TimeoutError|timed out/i, 'Check your internet connection and press Start again.']
  ].find(([pattern]) => pattern.test(message))?.[1];
  return advice ? `${message}\nWhat to do: ${advice}` : message;
}
