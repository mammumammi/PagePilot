(() => {
  if (globalThis.pagePilotInstalledV5) return;
  globalThis.pagePilotInstalledV5 = true;
  const native = 'a[href],button,input,textarea,select,summary';
  const selector = native + ',[contenteditable=""],[contenteditable=true],[contenteditable=plaintext-only],[onclick],[tabindex],[draggable=true],[ondragstart],[ondrop],[ondragover],[onmousedown],[onpointerdown],[onmouseenter],[onmouseover],[onpointerenter],[onpointerover],[aria-grabbed],[aria-dropeffect],[data-draggable],[data-dropzone],[data-droppable],.monaco-editor,.cm-editor,.ace_editor,[role]:is([role=button],[role=link],[role=checkbox],[role=radio],[role=option],[role=combobox],[role=listbox],[role=tab],[role=menuitem],[role=menuitemcheckbox],[role=menuitemradio],[role=switch],[role=slider],[role=textbox],[role=spinbutton],[role=searchbox],[role=gridcell],[role=treeitem])';
  const dragCursors = new Set([
    'pointer', 'grab', 'grabbing', 'move', 'crosshair', 'all-scroll',
    'col-resize', 'row-resize', 'ew-resize', 'ns-resize', 'nesw-resize', 'nwse-resize'
  ]);
  const skipSvgChildren = new Set(['path', 'circle', 'rect', 'polygon', 'polyline', 'ellipse', 'line', 'defs', 'clippath', 'mask', 'lineargradient', 'radialgradient', 'stop', 'use']);
  // Extensions may look inside closed components as well as open ones.
  const shadowOf = node => {
    if (!node || node.nodeType !== 1) return null;
    if (node.shadowRoot) return node.shadowRoot;
    try { return globalThis.chrome?.dom?.openOrClosedShadowRoot?.(node) || null; } catch { return null; }
  };
  const docWin = node => node?.ownerDocument?.defaultView || window;
  const pointerOnly = e => {
    const style = docWin(e).getComputedStyle(e);
    const cursor = style.cursor;
    const parentCursor = e.parentElement ? docWin(e).getComputedStyle(e.parentElement).cursor : '';
    return dragCursors.has(cursor) && parentCursor !== cursor;
  };
  let targets = [];
  let frameCandidates = [];
  let frameOffsets = new WeakMap();
  let snapshot = '';
  let videoBusy = false;
  let observedMedia = [];
  let recordToken;
  let pointReview;
  const clean = (value, max = 180) => (value || '').replace(/\s+/g, ' ').trim().slice(0, max);
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const alertSelector = '[role=alert],[aria-live=assertive],[aria-live=polite],[data-playwright-test-label="flash-message"],.flash-container,[data-sonner-toast],.Toastify__toast,.ant-message-notice,.MuiSnackbar-root';
  let recentAlerts = [];
  let alertObserverStarted = false;
  function pushAlert(msg) {
    if (!msg) return;
    const now = Date.now();
    const existing = recentAlerts.find(a => a.text === msg);
    if (existing) existing.at = now;
    else recentAlerts.push({ text: msg, at: now });
    recentAlerts = recentAlerts.filter(a => now - a.at <= 15000).slice(-8);
  }
  function recordVisibleAlerts(root) {
    if (!(root instanceof Element || root instanceof Document)) return;
    const nodes = root instanceof Element && root.matches?.(alertSelector)
      ? [root, ...root.querySelectorAll(alertSelector)]
      : Array.from(root.querySelectorAll?.(alertSelector) || []);
    for (const node of nodes) {
      if (!visible(node)) continue;
      pushAlert(textWithInlineCode(node, 300));
    }
  }
  function ensureAlertObserver() {
    if (alertObserverStarted || typeof MutationObserver === 'undefined' || !document.documentElement) return;
    alertObserverStarted = true;
    const mo = new MutationObserver(mutations => {
      for (const m of mutations) {
        if (m.type === 'childList') {
          for (const node of m.addedNodes) {
            if (node instanceof Element) recordVisibleAlerts(node);
          }
        } else if (m.target instanceof Element) {
          const host = m.target.closest?.(alertSelector);
          if (host) recordVisibleAlerts(host);
        }
      }
    });
    mo.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'style', 'hidden', 'aria-hidden'] });
    document.addEventListener('invalid', ev => {
      const el = ev.target;
      if (el instanceof Element && el.validationMessage) {
        const lbl = name(el) || el.getAttribute('name') || el.localName;
        pushAlert(`Validation (${lbl}): ${clean(el.validationMessage, 160)}`);
      }
    }, { capture: true });
  }
  ensureAlertObserver();
  function walkElements(root, visitor, limit = 25000) {
    let count = 0;
    const visit = current => {
      if (!current || count >= limit) return;
      const children = current.children;
      if (!children) return;
      for (const el of children) {
        if (count >= limit) return;
        count++;
        visitor(el);
        if (shadowOf(el)) visit(shadowOf(el));
        if (skipSvgChildren.has(el.localName) && !el.hasAttribute('onclick') && !el.hasAttribute('tabindex') && !el.hasAttribute('role')) continue;
        visit(el);
      }
    };
    if (root.nodeType === Node.DOCUMENT_NODE) {
      if (root.documentElement) {
        count++;
        visitor(root.documentElement);
        if (shadowOf(root.documentElement)) visit(shadowOf(root.documentElement));
        visit(root.documentElement);
      }
    } else {
      if (shadowOf(root)) visit(shadowOf(root));
      visit(root);
    }
  }
  function queryAllDeep(css, root = document) {
    const matches = [];
    const seen = new Set();
    walkElements(root, el => {
      if (!seen.has(el) && el.matches?.(css)) {
        seen.add(el);
        matches.push(el);
      }
    });
    return matches;
  }
  function getElementByIdDeep(node, id) {
    let root = node.getRootNode?.();
    while (root) {
      const found = root.getElementById?.(id);
      if (found) return found;
      root = root.host?.getRootNode?.();
    }
    return (node.ownerDocument || document).getElementById(id);
  }
  function closestDeep(node, css) {
    let cur = node;
    while (cur) {
      const hit = cur.closest?.(css);
      if (hit) return hit;
      const root = cur.getRootNode?.();
      cur = root?.host;
    }
    return null;
  }
  function containsDeep(ancestor, node) {
    for (let cur = node; cur; ) {
      if (cur === ancestor || ancestor.contains?.(cur)) return true;
      const root = cur.getRootNode?.();
      cur = root?.host;
    }
    return false;
  }
  function hitTestOcclusion(e) {
    const doc = e.ownerDocument || document;
    const view = docWin(e);
    const r = e.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return null;
    const vw = view.innerWidth || innerWidth || 1;
    const vh = view.innerHeight || innerHeight || 1;
    const cx = clamp(r.left + r.width / 2, 0, Math.max(0, vw - 1));
    const cy = clamp(r.top + r.height / 2, 0, Math.max(0, vh - 1));
    const hit = deepElementFromPoint(cx, cy, doc);
    if (!hit || containsDeep(e, hit) || containsDeep(hit, e)) return null;
    return {
      tag: hit.localName,
      id: hit.id || undefined,
      role: hit.getAttribute?.('role') || undefined,
      label: name(hit) || clean(hit.innerText, 80) || undefined,
      rect: docRect(hit)
    };
  }
  function deepElementFromPoint(x, y, doc = document) {
    let el = doc.elementFromPoint(x, y);
    while (shadowOf(el)) {
      const inner = shadowOf(el).elementFromPoint(x, y);
      if (!inner || inner === el) break;
      el = inner;
    }
    return el;
  }
  function docRect(e) {
    const r = e.getBoundingClientRect();
    const offset = frameOffsets.get(e.ownerDocument);
    if (!offset) return { x: r.x, y: r.y, left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
    const x = offset.x + r.x * offset.sx;
    const y = offset.y + r.y * offset.sy;
    const width = r.width * offset.sx;
    const height = r.height * offset.sy;
    return { x, y, left: x, top: y, right: x + width, bottom: y + height, width, height };
  }
  const visible = e => {
    const { width, height } = e.getBoundingClientRect();
    const style = docWin(e).getComputedStyle(e);
    return width > 0 && height > 0 && !closestDeep(e, '[hidden],[inert],[aria-hidden=true]') &&
      style.display !== 'none' && style.visibility === 'visible';
  };
  const sensitive = e => e.matches('input[type=password],input[autocomplete^="cc-"],input[autocomplete="one-time-code"]');
  const labelText = label => {
    const copy = label.cloneNode(true);
    copy.querySelectorAll('input,select,textarea,button').forEach(control => control.remove());
    return copy.textContent;
  };
  const nearbyOptionLabel = e => {
    if (!e.matches('input[type=radio],input[type=checkbox]')) return '';
    const box = e.closest('li,[role=radio],[role=checkbox],td,div');
    if (!box || box.querySelectorAll('input,select,textarea').length !== 1) return '';
    return clean(box.innerText, 160);
  };
  const name = e => clean(e.getAttribute('aria-label') || (e.getAttribute('aria-labelledby') || '').split(/\s+/)
    .filter(Boolean).map(id => getElementByIdDeep(e, id)?.textContent).join(' ') ||
    Array.from(e.labels || [], labelText).join(' ') || (e.isContentEditable ? e.getAttribute('aria-placeholder') || e.id : e.innerText) ||
    e.getAttribute('title') || e.getAttribute('alt') || e.getAttribute('placeholder') ||
    (e.value && e.type === 'submit' ? e.value : '') || nearbyOptionLabel(e) || e.name ||
    (shadowOf(e) ? shadowOf(e).textContent : '') || '');
  function frameBounds(frame) {
    const { x, y, width, height } = frame.getBoundingClientRect();
    if (!visible(frame) || !width || !height || !frame.clientWidth || !frame.clientHeight ||
        (frame.checkVisibility && !frame.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }))) return null;
    const sx = width / (frame.offsetWidth || width);
    const sy = height / (frame.offsetHeight || height);
    return { x: x + frame.clientLeft * sx, y: y + frame.clientTop * sy,
      width: frame.clientWidth * sx, height: frame.clientHeight * sy, sx, sy };
  }
  window.addEventListener('message', ({ data, source }) => {
    if (data?.channel !== 'page-pilot-frame-layout' || typeof data.token !== 'string' || data.token.length !== 36) return;
    const frame = queryAllDeep('iframe,frame,object,embed').find(candidate => {
      try { return candidate.contentWindow === source; } catch { return false; }
    });
    if (frame) chrome.runtime.sendMessage({ channel: 'page-pilot-frame', token: data.token, bounds: frameBounds(frame) }).catch(() => {});
  });
  const disabled = e => e.matches(':disabled') || !!closestDeep(e, '[aria-disabled=true]');
  const ariaState = (e, attribute) => {
    const value = e.getAttribute('aria-' + attribute);
    return value === 'true' ? true : value === 'false' ? false : value ?? undefined;
  };
  const codeEditorRoot = e => e.matches?.('.monaco-editor,.cm-editor,.ace_editor') ? e : e.closest?.('.monaco-editor,.cm-editor,.ace_editor');
  const codeEditorText = (e, max = 1800) => {
    const root = codeEditorRoot(e);
    if (!root) return undefined;
    const view = root.querySelector('.view-lines,.cm-content,.ace_content,.ace_text-layer');
    if (!view) return undefined;
    if (view.classList.contains('view-lines')) {
      const viewLines = Array.from(view.querySelectorAll('.view-line'));
      if (viewLines.length) {
        const topOf = line => {
          const parsed = parseFloat(line.style.top);
          return Number.isFinite(parsed) ? parsed : line.getBoundingClientRect().top;
        };
        return viewLines
          .sort((a, b) => topOf(a) - topOf(b))
          .map(line => (line.innerText || '').replace(/\u00a0/g, ' '))
          .join('\n')
          .trim()
          .slice(0, max);
      }
    }
    return (view.innerText || '').replace(/\u00a0/g, ' ').trim().slice(0, max);
  };
  const scopeOf = e => {
    const scopes = [];
    const contexts = 'tr,dialog,form,fieldset,main,nav,aside,header,footer,[role]:is([role=row],[role=dialog],[role=form],[role=main],[role=navigation],[role=region],[role=complementary])';
    for (let node = e.parentElement || e.getRootNode().host; node && scopes.length < 5;
      node = node.parentElement || node.getRootNode().host) {
      if (!node.matches(contexts)) continue;
      const caption = node.matches('tr,[role=row]') ?
        Array.from(node.querySelectorAll('th,td,[role=cell],[role=rowheader]'), cell => cell.innerText).join(' ') :
        node.querySelector('legend,h1,h2,h3,[role=heading]')?.innerText;
      scopes.push([node.getAttribute('role') || node.localName,
        clean(node.getAttribute('aria-label') || (node.getAttribute('aria-labelledby') || '').split(/\s+/)
          .filter(Boolean).map(id => getElementByIdDeep(node, id)?.textContent).join(' ') || caption || node.id, 120)]);
    }
    return scopes.length ? scopes : undefined;
  };
  // Icon buttons such as "Move up" repeat on every row. Say which row each one belongs to.
  const rowOf = e => {
    if (!e.matches('button,[role=button]') || clean(e.innerText).length > 2) return undefined;
    for (let node = e.parentElement, depth = 0; node && depth < 4 && !node.matches('body,main,form'); node = node.parentElement, depth++) {
      const text = clean(node.innerText, 121);
      if (text.length > 120) return undefined;
      if (/[\p{L}\p{N}]/u.test(text)) return text;
    }
    return undefined;
  };
  const locator = (e, withState = false) => {
    const editor = e.matches?.('.monaco-editor,.cm-editor,.ace_editor');
    const label = editor ? clean(e.getAttribute('aria-label') || e.querySelector('textarea.inputarea,[role=textbox]')?.getAttribute('aria-label') || 'Code editor') : name(e);
    const choice = binaryChoice(e, label);
    return {
      tag: e.localName,
      type: editor ? 'code-editor' : (e.type || e.getAttribute('role') || undefined),
      label,
      href: e.localName === 'a' ? e.href.slice(0, 450) : undefined,
      scope: scopeOf(e),
      question: choice?.question,
      row: editor ? undefined : rowOf(e),
      ...(withState && choice ? { binaryChoice: true, checkEnabled: choice.checkEnabled } : {})
    };
  };
  function binaryChoice(e, label) {
    if (!/^(true|false)$/i.test(label) || !e.matches('button,[role=button]') || e.matches('a,[type=reset]') ||
        (e.form && e.type === 'submit')) return;
    const other = label.toLowerCase() === 'true' ? 'false' : 'true';
    let pair;
    let group = e.parentElement;
    for (let depth = 0; group && depth < 4 && !group.matches('body,html'); depth++, group = group.parentElement) {
      const controls = group.querySelectorAll('button,[role=button]');
      if (controls.length > 12) break;
      const buttons = Array.from(controls).filter(visible);
      const choices = buttons.filter(button => /^(true|false)$/i.test(name(button)));
      if (choices.length > 2) break;
      if (choices.length !== 2 || !choices.some(button => name(button).toLowerCase() === other)) continue;
      pair ||= {};
      const caption = group.querySelector('legend,h1,h2,h3,h4,[role=heading],p');
      if (!pair.question && caption && visible(caption) && !caption.closest('button,[role=button]')) {
        pair.question = clean(caption.innerText, 120);
      }
      const checks = buttons.filter(button => /^check answer$/i.test(name(button)));
      if (checks.length === 1) {
        pair.checkEnabled = !disabled(checks[0]);
        break;
      }
    }
    return pair;
  }
  const privateContext = /\b(?:password|passcode|otp|verification|api key|secret|token|sign in|login|auth|address|phone|email|card|billing|payment|bank|wallet|account|permission|consent|agree|subscribe|purchase|order|transfer|share|publish|send|delete|remove|submit|upload)\b/i;
  function routineAction(e, { label, scope, type }) {
    if (window !== top || !label || sensitive(e) || e.closest('dialog,[role=dialog],[aria-modal=true],[role=alertdialog]') ||
        e.form?.querySelector('input:is([type=password],[type=file],[type=email],[type=tel],[autocomplete^="cc-"],[autocomplete=one-time-code])') ||
        privateContext.test([label, e.name, e.id, e.autocomplete, e.placeholder, ...(scope || []).map(s => s[1])].join(' ').replace(/[-_]/g, ' '))) return;
    if (e.matches('input') && ['text', 'search'].includes(type) &&
        /^(?:search(?: .+)?|filter(?: by .+)?|query|title|task name|description|notes?)$/i.test(label)) return 'type';
    if (e.matches('select') && /^(?:sort(?: by)?|filter(?: by .+)?|category|language|page size|items per page|choice|answer)$/i.test(label)) return 'select';
    if (type === 'radio' && !e.form && e.matches('input')) return 'check';
    if (!e.form && !e.closest('form,a,[role=form]') && e.matches('button,[role=button]') && type !== 'reset' &&
        label === clean(e.innerText) &&
        /^(?:true|false|search|filter|apply filters|next(?: page| question| quest)?|previous(?: page| question)?|show more|load more|expand|collapse|show details|hide details)$/i.test(label)) return 'click';
  }
  // Fields and submit buttons that carry someone's details always need their own review.
  const personalField = 'input:is([type=password],[type=email],[type=tel],[type=file],[autocomplete^="cc-"],[autocomplete=one-time-code])';
  const personalWords = /\b(?:e-?mail|phone|mobile|address|(?:first|last|full|your|user|sur)[\s_-]?name|name|roll (?:no|number)|student id|birth|card|account|password)\b/i;
  const personal = (e, label) => e.matches(personalField) ||
    (e.matches('input:not([type=radio],[type=checkbox],[type=button],[type=submit]),textarea') && personalWords.test([label, e.name, e.placeholder, e.autocomplete].join(' ').slice(0, 300))) ||
    (e.form && e.type === 'submit' && !!e.form.querySelector(personalField));
  const descriptor = e => {
    const identity = locator(e, true);
    const editor = identity.type === 'code-editor';
    return {
      ...identity,
      routineAction: routineAction(e, identity),
      submitter: (e.form && e.type === 'submit') || undefined,
      personal: personal(e, identity.label || '') || undefined,
      disabled: disabled(e) || undefined,
      draggable: e.draggable || e.hasAttribute('aria-grabbed') || e.hasAttribute('data-draggable') || undefined,
      dropzone: e.matches('[ondrop],[ondragover],[aria-dropeffect],[data-dropzone],[data-droppable]') || undefined,
      checked: e.matches('input[type=checkbox],input[type=radio]') ? e.checked : ariaState(e, 'checked'),
      selected: ariaState(e, 'selected'),
      pressed: ariaState(e, 'pressed'),
      choiceMarked: (identity.binaryChoice || identity.type === 'radio') &&
        e.matches('[data-selected=true],[data-state=checked],[data-state=selected],[data-state=on],.selected') || undefined,
      // Many quizzes show the picked answer only through styling.
      picked: (!e.matches('a,input,select,textarea') && e.matches('.selected,.is-selected,.chosen,.picked,[data-selected=true],[data-state=checked],[data-state=selected],[data-state=on]')) || undefined,
      expanded: ariaState(e, 'expanded'),
      activeDescendant: e.getAttribute('aria-activedescendant') || undefined,
      valueNow: e.getAttribute('aria-valuetext') || e.getAttribute('aria-valuenow') || undefined,
      value: editor ? codeEditorText(e) : (e.matches('input,textarea,select') && !sensitive(e) && e.type !== 'file' ? clean(e.value, 120) : undefined),
      options: e.localName === 'select' ? Array.from(e.options).slice(0, 35).map(o => ({
        label: clean(o.label), value: clean(o.value), disabled: o.disabled
      })) : undefined
    };
  };
  function recordEvent(event) {
    if (!recordToken || !event.isTrusted) return;
    const origin = event.composedPath()[0];
    const e = origin instanceof Element && (origin.closest(selector) || (pointerOnly(origin) && origin));
    if (event.type === 'submit') {
      // A native submitter generated its own click, including implicit Enter submissions.
      if (!event.submitter && !origin.querySelector('input[type=password]')) {
        chrome.runtime.sendMessage({ channel: 'page-pilot-record', token: recordToken,
          action: 'manual_submit', element: { tag: 'form', label: 'No submit button — complete manually' } }).catch(() => {});
      }
      return;
    }
    if (!e || sensitive(e) || e.matches('input[type=file],input[type=hidden]') || e.closest('form:has(input[type=password])')) return;
    const { tag, type, label, href, scope } = descriptor(e);
    if (/\b(password|passcode|api.?key|secret|card number|cvv|cvc|verification code|social security)\b/i.test(
      [label, e.id, e.getAttribute('name'), e.getAttribute('autocomplete')].join(' '))) return;
    let action;
    let value;
    if (event.type === 'click') action = e.form && e.type === 'submit' ? 'submit_form' : 'click';
    if (event.type === 'input' && (e.isContentEditable || e.matches('textarea,input:not([type]),input:is([type=text],[type=search],[type=email],[type=url],[type=tel],[type=number],[type=date],[type=time])'))) {
      action = 'type';
      value = (e.isContentEditable ? e.innerText : e.value).slice(0, 250);
    }
    if (event.type === 'change') {
      if (e.localName === 'select') { action = 'select'; value = e.selectedOptions[0]?.label; }
      if (e.matches('input[type=checkbox],input[type=radio]')) { action = 'check'; value = e.checked; }
    }
    if (event.type === 'keydown' && event.key === 'Enter' && !event.repeat && !e.form && !e.isContentEditable) {
      action = 'press_key'; value = 'Enter';
    }
    if (action) chrome.runtime.sendMessage({ channel: 'page-pilot-record', token: recordToken, action,
      element: { tag, type, label, href, scope }, value }).catch(() => {});
  }
  function record(token, stop) {
    if (stop && token !== recordToken) return;
    for (const event of ['click', 'input', 'change', 'keydown', 'submit']) {
      if (stop) document.removeEventListener(event, recordEvent, true);
      else document.addEventListener(event, recordEvent, true);
    }
    recordToken = stop ? undefined : token;
  }
  function observeMedia(doc) {
    const players = [...queryAllDeep('video', doc), ...queryAllDeep('audio', doc).filter(visible)];
    return players.slice(0, 10).map(player => ({
      index: observedMedia.push({ player, src: player.currentSrc }), kind: player.localName,
      label: name(player) || undefined, duration: Number.isFinite(player.duration) ? player.duration : null,
      time: player.currentTime, captions: Array.from(player.textTracks, track => track.language || track.label)
    }));
  }
  function shadowVisibleText(root) {
    const parts = [];
    const walk = node => {
      for (const child of node.childNodes) {
        if (child.nodeType === Node.TEXT_NODE) {
          const t = clean(child.textContent, 500);
          if (t) parts.push(t);
        } else if (child.nodeType === Node.ELEMENT_NODE) {
          if (/^(style|script|noscript|template)$/i.test(child.localName) || !visible(child)) continue;
          if (shadowOf(child)) walk(shadowOf(child));
          walk(child);
        }
      }
    };
    walk(root);
    return clean(parts.join(' '), 3000);
  }
  function textWithInlineCode(root, max = 14500) {
    if (!root) return '';
    if (!root.querySelector?.('code,kbd,samp')) return clean(root.innerText, max);
    const out = [];
    let len = 0;
    const blockTags = new Set(['p', 'div', 'li', 'ul', 'ol', 'section', 'article', 'header', 'footer', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'tr', 'br', 'hr', 'blockquote', 'pre']);
    const visit = node => {
      if (!node || len >= max) return;
      if (node.nodeType === Node.TEXT_NODE) {
        const t = node.textContent;
        if (t) { out.push(t); len += t.length; }
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const tag = node.localName;
      if (/^(style|script|noscript|template)$/i.test(tag)) return;
      if (node.matches?.('.monaco-editor,.cm-editor,.ace_editor') || !visible(node)) return;
      if (/^(code|kbd|samp)$/.test(tag) && !node.closest('pre') && !node.querySelector('p,div,li,pre')) {
        const raw = (node.innerText || node.textContent || '').trim();
        if (raw && raw.length <= 240) {
          const wrapped = '`' + raw + '`';
          out.push(wrapped);
          len += wrapped.length;
          return;
        }
      }
      const isBlock = blockTags.has(tag);
      if (isBlock) out.push(' ');
      if (shadowOf(node)) visit(shadowOf(node));
      for (const child of node.childNodes) visit(child);
      if (isBlock) out.push(' ');
    };
    visit(root);
    return clean(out.join(''), max);
  }
  function extractTextDeep(rootDoc = document, max = 14500, plain = false) {
    const chunks = [];
    const base = plain ? clean(rootDoc.body?.innerText, max) : textWithInlineCode(rootDoc.body, max);
    walkElements(rootDoc.body || rootDoc.documentElement, el => {
      if (!shadowOf(el) || !visible(el)) return;
      const t = shadowVisibleText(shadowOf(el));
      if (t && !base.includes(t)) chunks.push(t);
    }, 6000);
    // Reserve space for open components even when ordinary body text fills the excerpt.
    const shadow = chunks.join('\n').slice(0, Math.min(3000, Math.floor(max / 3)));
    if (!shadow) return base;
    return [shadow, base.slice(0, max - shadow.length - 1)].filter(Boolean).join('\n');
  }
  function embedInfo(e) {
    const type = e.getAttribute('type')?.split(';')[0].trim().toLowerCase() || undefined;
    let url, origin;
    let crossOrigin;
    let pdfPath = false;
    const src = e.getAttribute(e.localName === 'object' ? 'data' : 'src');
    if (src) {
      try {
        const parsed = new URL(src, e.ownerDocument.baseURI);
        pdfPath = /\.pdf$/i.test(parsed.pathname) || /^data:application\/pdf[;,]/i.test(src);
        if (/^https?:$/.test(parsed.protocol)) {
          origin = parsed.origin;
          crossOrigin = origin !== e.ownerDocument.defaultView.origin;
          const path = parsed.pathname;
          const safePath = path.length <= 400 && /^[/A-Za-z0-9._~-]+$/.test(path) &&
            !/(?:token|secret|password|api[_-]?key|signature|session|auth|invite|reset|private)|[A-Za-z0-9_-]{24,}|\d{7,}/i.test(path);
          if (!parsed.username && !parsed.password && safePath) url = origin + path;
        }
      } catch { /* No usable address. */ }
    }
    const isPdf = type === 'application/pdf' || pdfPath;
    return { type, origin, url, crossOrigin: crossOrigin || undefined, ...(isPdf ? {
      isPdf: true, accessible: false, note: 'Chrome’s PDF viewer DOM is unavailable. Enable visual evidence and use view_screenshot or zoom_screenshot.'
    } : crossOrigin ? { accessible: false, note: 'Open this third-party embed in its own tab for interaction.' } : {}) };
  }
  function canvasRadar() {
    let radar;
    const receive = e => { try { radar = JSON.parse(e.detail); } catch { /* ignore invalid data */ } };
    document.addEventListener('page-pilot-radar', receive, { once: true });
    document.dispatchEvent(new Event('page-pilot-radar-request'));
    document.removeEventListener('page-pilot-radar', receive);
    if (radar && [radar.x, radar.z, radar.yaw, radar.speed].every(Number.isFinite)) {
      const { x, z, yaw, speed } = radar;
      return { x, z, yaw, speed };
    }
  }
  function canvasHudText() {
    let items = [];
    const receive = event => { try { items = JSON.parse(event.detail); } catch { items = []; } };
    document.addEventListener('page-pilot-canvas-text', receive, { once: true });
    document.dispatchEvent(new CustomEvent('page-pilot-canvas-request'));
    document.removeEventListener('page-pilot-canvas-text', receive);
    return Array.isArray(items) ? items.filter(i => typeof i?.text === 'string' && Number.isFinite(i.x) && Number.isFinite(i.y)) : [];
  }
  function dinnerSelection() {
    const items = canvasHudText();
    if (!items.some(i => i.text === 'Which table did you book for Kim?')) return;
    const rows = items.filter(i => /^Table [468]$/.test(i.text)).sort((a, b) => a.y - b.y);
    if (rows.length !== 3) return;
    for (const canvas of queryAllDeep('canvas', document)) {
      if (!visible(canvas)) continue;
      const box = canvas.getBoundingClientRect();
      if (!rows.every(({ x, y }) => x > box.left && x < box.right && y > box.top && y + 4 < box.bottom)) continue;
      try {
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;
        const selected = rows.filter(({ x, y }) => {
          const [r, g, b, a] = ctx.getImageData(
            Math.round((x - box.left) * canvas.width / box.width),
            Math.round((y + 4 - box.top) * canvas.height / box.height), 1, 1).data;
          return a >= 250 && g >= 225 && g - r >= 22 && g - b >= 12;
        });
        if (selected.length === 1) return selected[0].text;
      } catch { /* tainted or WebGL canvas */ }
    }
  }
  // Which of these option buttons is highlighted. The buttons move when someone speaks or the window changes size.
  function choiceSelection(labels) {
    const items = canvasHudText().map(i => ({ ...i, text: clean(i.text, 110) }));
    const spots = labels.map(label => items.filter(i => i.text === label).at(-1));
    if (spots.length < 2 || !spots.every(Boolean)) return;
    for (const canvas of queryAllDeep('canvas', document)) {
      if (!visible(canvas)) continue;
      const box = canvas.getBoundingClientRect();
      if (!spots.every(({ x, y }) => x > box.left && x < box.right && y - 20 > box.top && y + 20 < box.bottom)) continue;
      try {
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;
        const lit = spots.map(({ x, y }) => [-15, 15].some(dy => {
          const [r, g, b, a] = ctx.getImageData(Math.round((x - box.left) * canvas.width / box.width),
            Math.round((y + dy - box.top) * canvas.height / box.height), 1, 1).data;
          return a >= 250 && Math.abs(r - 137) <= 12 && Math.abs(g - 245) <= 12 && Math.abs(b - 199) <= 12;
        }));
        if (lit.filter(Boolean).length === 1) return lit.indexOf(true);
      } catch { /* tainted or WebGL canvas */ }
    }
  }
  // Finds a horizontal "stop in the green" timing bar on a 2D canvas by its pixels.
  let gaugeSpot = null;
  function readGaugeRow(canvas, y) {
    const { data } = canvas.getContext('2d').getImageData(0, y, canvas.width, 1);
    let from = -1, to = -1, count = 0;
    const whites = [];
    let white = -1;
    for (let x = 0; x <= canvas.width; x++) {
      const i = x * 4;
      const r = data[i], g = data[i + 1], b = data[i + 2], opaque = data[i + 3] > 200;
      if (opaque && g > 150 && g - r > 80 && g - b > 35) { if (from < 0) from = x; to = x; count++; }
      const isWhite = opaque && r > 225 && g > 225 && b > 215;
      if (isWhite && white < 0) white = x;
      if (!isWhite && white >= 0) { if (x - white >= 3 && x - white <= 24) whites.push((white + x) / 2); white = -1; }
    }
    if (count < 30 || count < (to - from) * 0.75) return null;
    const center = (from + to) / 2, width = to - from;
    const pointer = whites.filter(x => Math.abs(x - center) < width * 5).sort((a, b) => Math.abs(a - center) - Math.abs(b - center))[0];
    return pointer === undefined ? null : { from, to, pointer };
  }
  function timingGauge() {
    if (gaugeSpot?.canvas.isConnected) {
      const hit = readGaugeRow(gaugeSpot.canvas, gaugeSpot.y);
      if (hit) return hit;
    }
    gaugeSpot = null;
    for (const canvas of queryAllDeep('canvas', document)) {
      const box = canvas.getBoundingClientRect();
      if (!visible(canvas) || box.width < 240 || box.height < 180) continue;
      try {
        if (!canvas.getContext('2d')) continue;
        for (let y = canvas.height - 4; y > canvas.height * 0.3; y -= 6) {
          const hit = readGaugeRow(canvas, y);
          if (hit) { gaugeSpot = { canvas, y }; return hit; }
        }
      } catch { /* tainted or WebGL canvas */ }
    }
    return null;
  }
  function collectGameHud(rootDoc = document) {
    const bigCanvas = queryAllDeep('canvas', rootDoc).some(c => {
      if (!visible(c)) return false;
      const r = c.getBoundingClientRect();
      return r.width >= 240 && r.height >= 180;
    });
    if (!bigCanvas) return undefined;
    const vw = innerWidth || 1280;
    const vh = innerHeight || 800;
    const cx = vw / 2;
    const hudLines = [];
    const seenText = new Set();
    const candidates = [];
    walkElements(rootDoc.body || rootDoc.documentElement, el => {
      if (el.localName === 'canvas' || el.localName === 'svg' || !visible(el)) return;
      if (el.children.length > 0 && !el.matches('button,a,[role=button]')) return;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0 || r.right < 0 || r.bottom < 0 || r.left > vw || r.top > vh) return;
      const text = clean(el.innerText || el.getAttribute('aria-label') || '', 110);
      if (!text) return;
      if (!seenText.has(text) && hudLines.length < 70) {
        seenText.add(text);
        hudLines.push(text);
      }
      if (/^(?:Mute|Unmute|Enable sound|Built with|Restart game|Photo Mode|Resume\s*Esc)$/i.test(text)) return;
      if (/\b(?:direct|CAMPAIGN|Side jobs|Timed runs|Encounters|Landmarks|Muni)\b/i.test(text)) return;
      const dm = text.match(/\b(\d+(?:\.\d+)?)\s*(km|m)\b/i);
      const dist = dm ? (dm[2].toLowerCase() === 'km' ? Math.round(parseFloat(dm[1]) * 1000) : parseFloat(dm[1])) : undefined;
      const isControl = !!el.closest('button,a,[role=button]');
      if (dist != null && !isControl && candidates.length < 18) {
        const mx = Math.round(r.left + r.width / 2);
        const my = Math.round(r.top + r.height / 2);
        const offsetX = Math.round(mx - cx);
        const dir = Math.abs(offsetX) <= 60 ? 'ahead' : offsetX < 0 ? 'left' : 'right';
        candidates.push({ text, dist, x: mx, y: my, offsetX, dir });
      }
    }, 8000);
    const menuLabel = line => /^(?:MAP|TRACKER|CAREER|Restart game|Resume\s*Esc|Free roam|Search places)(?:\s+\d+)?$/i.test(line);
    const domMenuOpen = hudLines.some(menuLabel);
    if (!domMenuOpen) {
      for (const { text: raw, x, y } of canvasHudText()) {
        const text = clean(raw, 110);
        if (!text || x < 0 || y < 0 || x > vw || y > vh) continue;
        if (!seenText.has(text) && hudLines.length < 70) {
          seenText.add(text);
          hudLines.push(text);
        }
        const dm = text.match(/^(\d+(?:\.\d+)?)\s*(km|m)$/i);
        if (!dm || candidates.length >= 18) continue;
        const offsetX = Math.round(x - cx);
        candidates.push({ text, dist: dm[2].toLowerCase() === 'km' ? Math.round(parseFloat(dm[1]) * 1000) : parseFloat(dm[1]),
          x: Math.round(x), y: Math.round(y), offsetX, dir: Math.abs(offsetX) <= 60 ? 'ahead' : offsetX < 0 ? 'left' : 'right' });
      }
    }
    const menuOpen = domMenuOpen || hudLines.some(menuLabel);
    const markers = menuOpen ? [] : candidates.slice(0, 12);
    if (!hudLines.length && !markers.length) return undefined;
    return {
      centerX: Math.round(cx),
      ...(menuOpen ? { menuOpen: true } : {}),
      hudLines,
      markers
    };
  }
  function collectEmbeds(rootDoc = document) {
    return queryAllDeep('iframe,frame,object,embed,canvas,svg', rootDoc).filter(e => {
      if (!visible(e)) return false;
      if (e.matches('iframe,frame') && !embedInfo(e).isPdf && (rootDoc === document || !embedInfo(e).crossOrigin)) return false;
      const r = e.getBoundingClientRect();
      if (e.localName === 'svg') {
        if (r.width < 32 && r.height < 32) return false;
        return !!(e.getAttribute('aria-label') || e.querySelector('title,text'));
      }
      return r.width >= 20 && r.height >= 20;
    }).slice(0, 15).map(e => {
      const { x, y, width, height } = docRect(e);
      return {
        tag: e.localName,
        ...embedInfo(e),
        label: clean(e.getAttribute('aria-label') || e.getAttribute('title') || e.querySelector('title')?.textContent || ''),
        text: e.localName === 'svg' ? clean(Array.from(e.querySelectorAll('text,tspan'), t => t.textContent).join(' '), 400) || undefined : undefined,
        rect: { x, y, width, height }
      };
    });
  }
  function findInteractive(rootDoc = document) {
    const candidates = [];
    const demo = location.origin === 'https://learndevin.com' && location.pathname.startsWith('/screens/');
    const seen = new Set();
    walkElements(rootDoc.body || rootDoc.documentElement || rootDoc, node => {
      if (seen.has(node)) return;
      if (node.matches?.('textarea.inputarea,.ace_text-input,.cm-content') && node.closest?.('.monaco-editor,.cm-editor,.ace_editor')) return;
      if ((demo && node.matches?.('div[data-slot=sidebar-menu-button],.cursor-text > div:has([role=textbox])')) ||
          node.matches?.(selector + ',[data-pin-target],[data-hotspot],[data-option],canvas,img[usemap],.draggable,.dropzone,.drop-zone') || (node.isContentEditable && !node.parentElement?.isContentEditable) || node.onclick || pointerOnly(node)) {
        seen.add(node);
        candidates.push(node);
      }
    });
    return candidates.filter(visible);
  }
  const questDocs = new WeakMap();
  const questHeader = /\b(?:quest|question)\s*(\d+)\s*(?:\/|of)\s*(\d+)\b/i;
  const questCheck = /^(?:check|submit|verify) answers?$/i;
  const questNext = /^(?:next(?: quest| question)?|continue)$/i;
  const questBox = '[data-quest],[data-question],.quest,.question,.quiz,#quest,#quiz,fieldset,[role=group]';
  const questButton = 'button,[role=button],input[type=button]';
  const questDrag = '[draggable=true],[ondragstart],[aria-grabbed],[data-draggable],.draggable';
  const questDrop = '[ondrop],[ondragover],[aria-dropeffect],[data-dropzone],[data-droppable],.dropzone,.drop-zone';
  const pinPrompt = /\b(pin|mark|locate|point|map|hotspot|diagram|identify)\b/i;
  function inlineChoice(e) {
    const label = name(e);
    const parent = e.parentElement;
    if (!parent) return false;
    const text = clean(parent.innerText, 500);
    return text.length > label.length + 20 && /[.?!]/.test(text);
  }
  function choiceCluster(e) {
    if (!pointerOnly(e) || !e.parentElement) return false;
    const candidates = Array.from(e.parentElement.children).filter(child => {
      if (!visible(child) || child.querySelector('input,select,textarea,button,a')) return false;
      if (child !== e && !pointerOnly(child)) return false;
      const label = name(child);
      return label && label.length <= 160 &&
        !/^(?:back|continue|next(?: quest| question)?|previous|check answer|submit answer|show hint|show answer|found a bug|report|ask ai)$/i.test(label);
    });
    return candidates.length >= 2 && candidates.includes(e);
  }
  function colorSaturation(value) {
    const rgb = value.match(/[\d.]+/g)?.map(Number) || [];
    if (rgb.length < 3) return 0;
    return (Math.max(rgb[0], rgb[1], rgb[2]) - Math.min(rgb[0], rgb[1], rgb[2])) / 255;
  }
  function markVisualChoices(members, nodes) {
    const groups = new Map();
    members.forEach((member, index) => {
      if (member.kind !== 'choice' || member.inline) return;
      const parent = nodes[index]?.parentElement;
      if (!parent) return;
      if (!groups.has(parent)) groups.set(parent, []);
      groups.get(parent).push([member, nodes[index]]);
    });
    for (const items of groups.values()) {
      if (items.length < 2) continue;
      const tokenCounts = new Map();
      const tokenized = items.map(([member, e]) => {
        const tokens = String(e.className || '').split(/\s+/).filter(token =>
          /(?:^|-)(?:primary|success|accent|correct|checked|selected|active)(?:-|$)/.test(token));
        for (const token of new Set(tokens)) tokenCounts.set(token, (tokenCounts.get(token) || 0) + 1);
        return [member, e, new Set(tokens)];
      });
      for (const [member, e, tokens] of tokenized) {
        if ([...tokens].some(token => tokenCounts.get(token) < items.length)) member.marked = true;
        if (member.marked) continue;
        const style = docWin(e).getComputedStyle(e);
        if (Math.max(colorSaturation(style.borderTopColor), colorSaturation(style.backgroundColor)) > 0.12) {
          member.marked = true;
        }
      }
    }
  }
  function questKind(e, root) {
    if (sensitive(e) || e.matches('[readonly],[type=reset],[type=file]') ||
        closestDeep(e, 'a,nav,dialog,[role=dialog],[role=navigation],[role=link],[aria-modal=true]') ||
        (e.form && (e.type === 'submit' || !root.contains(e.form) && !e.form.contains(root)))) return;
    const label = name(e);
    if (e.matches(questButton) && clean(e.innerText || e.value) === label) {
      if (questCheck.test(label)) return 'check';
      if (questNext.test(label)) return 'next';
    }
    const context = [label, e.id, e.name, e.placeholder, e.autocomplete].join(' ').replace(/[-_]/g, ' ');
    if (privateContext.test(context) || /\b(?:checkout|buy|erase|confirm|accept|authorize|connect|log in|register|claim|redeem|withdraw|donate|save|cancel|reset|skip|hint|show answer|try again|reveal)\b/i.test(context)) return;
    if (e.matches('canvas,img,[data-pin-target]') && pinPrompt.test(root.innerText)) return 'pin';
    if (e.matches(questDrop)) return 'drop';
    if (e.matches(questDrag)) return 'drag';
    if (e.matches('input[type=radio],[role=radio]')) return 'radio';
    if (e.matches('input[type=checkbox],[role=checkbox]')) return 'checkbox';
    if (e.matches('select:not([multiple])') && e.options.length <= 35) return 'select';
    if (e.matches('textarea,input:not([type]),input[type=text],input[type=number],input[type=range]') && !codeEditorRoot(e)) return 'text';
    if (e.matches('[data-hotspot],[role=option],[data-option],[aria-pressed]') ||
        (e.matches(questButton) && clean(e.innerText || e.value) === label) ||
        (pointerOnly(e) && (e.closest('.options,.choices,[role=radiogroup],[role=listbox]') || choiceCluster(e)))) return 'choice';
  }
  function questSnapshot(doc, shown) {
    let state = questDocs.get(doc);
    const checks = shown.filter(e => e.matches(questButton) && questCheck.test(name(e)));
    if (checks.length > 20) return [{ blocked: true }];
    if (!state) questDocs.set(doc, state = { roots: [], info: new WeakMap(), independent: false });
    if (checks.length) {
      const independent = checks.length > 1;
      const roots = checks.map(check => {
        let candidate = check.parentElement;
        let box;
        for (; candidate; candidate = candidate.parentElement) {
          if (independent && checks.some(other => other !== check && candidate.contains(other))) return box;
          if (questHeader.test(candidate.innerText)) break;
          if (!box && (candidate.matches(questBox) || candidate.querySelector('legend,h1,h2,h3,[role=heading],p')) &&
              shown.some(el => el !== check && candidate.contains(el) && !el.contains(check) &&
                !['check', 'next', undefined].includes(questKind(el, candidate)))) box = candidate;
        }
        return candidate || box;
      });
      if (roots.some(root => !root) || new Set(roots).size !== roots.length) return [{ blocked: true }];
      state.independent = independent || (state.independent && roots.some(root => state.roots.includes(root)));
      state.roots = state.independent ?
        [...new Set([...state.roots.filter(root => !checks.some(check => root.contains(check))), ...roots])]
          .filter(root => root.isConnected)
          .sort((a, b) => a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1) : roots;
    }
    return state.roots.filter(root => root.isConnected && visible(root)).map(root => {
      let entry = state.info.get(root);
      if (!entry) state.info.set(root, entry = { uid: crypto.randomUUID() });
      return describeQuest(root, shown, checks, entry, state.independent);
    });
  }
  function questHeaderNode(root) {
    return Array.from(root.querySelectorAll('div,span,p,h1,h2,h3,h4,strong'))
      .filter(el => visible(el) && questHeader.test(clean(el.innerText, 120)))
      .sort((a, b) => clean(a.innerText, 120).length - clean(b.innerText, 120).length)[0];
  }
  function describeQuest(root, shown, checks, entry, independent) {
    let text = clean(root.innerText, 12001);
    let firstHeader = text.match(questHeader);
    if (firstHeader && text.length > 4000) {
      text = clean(text.slice(firstHeader.index), 4001);
      firstHeader = text.match(questHeader);
    }
    const shared = !!firstHeader && questHeader.test(text.slice(firstHeader.index + firstHeader[0].length));
    const header = shared ? null : firstHeader;
    if (text.length > 4000 ||
        root.querySelector('input:is([type=password],[type=file],[type=email],[type=tel],[autocomplete^="cc-"],[autocomplete=one-time-code])') ||
        /\b(?:graded exam|final exam|proctored|password|verification code|one.time code|credit card|sign in|connect wallet)\b/i.test(text)) return { blocked: true };
    const members = [];
    const memberNodes = [];
    const guard = [];
    const radioGroups = [];
    const headerNode = questHeaderNode(root);
    for (const e of shown) {
      if (!root.contains(e) || e === root) continue;
      if (headerNode && e !== headerNode && !headerNode.contains(e) &&
          (e.compareDocumentPosition(headerNode) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
      const kind = questKind(e, root);
      if (!kind) {
        if (checks.includes(e) || e.matches('input,select,textarea,[role=checkbox],[role=radio]')) return { blocked: true };
        continue;
      }
      const id = targets.indexOf(e) + 1;
      if (!id || members.length >= 50) return { blocked: true };
      const marked = e.matches('[data-selected=true],[data-state=checked],[data-state=selected],[data-state=on],.selected,.active,[data-pinned=true]');
      const member = { id, kind, marked };
      if (kind === 'choice') {
        if (!name(e)) continue;
        member.inline = inlineChoice(e) || undefined;
      }
      if (kind === 'radio') {
        const native = e.matches('input[type=radio]');
        const owner = native ? e.form : closestDeep(e, '[role=radiogroup]');
        const groupName = native ? e.name : '';
        if ((native && !groupName) || (!native && (!owner || !root.contains(owner)))) return { blocked: true };
        const group = radioGroups.findIndex(g => g.native === native && g.owner === owner && g.name === groupName);
        if (group === -1) radioGroups.push({ native, owner, name: groupName });
        member.group = group === -1 ? radioGroups.length : group + 1;
        if (native && shown.some(other => other !== e && !root.contains(other) &&
          other.matches('input[type=radio]') && other.name === groupName && other.form === owner &&
          other.getRootNode() === e.getRootNode())) return { blocked: true };
      }
      if (kind === 'drop') {
        member.contents = clean(e.innerText);
        member.items = [...e.querySelectorAll(questDrag)].filter(visible).map(name);
      }
      if (kind === 'pin') {
        member.pin = e.getAttribute('data-pin') || e.getAttribute('data-position');
        const rect = e.getBoundingClientRect();
        member.markers = [...root.querySelectorAll('[data-pin-marker],.pin,.marker')].filter(visible).slice(0, 20).map(marker => {
          const r = marker.getBoundingClientRect();
          return [Math.round(1000 * (r.left + r.width / 2 - rect.left) / rect.width),
            Math.round(1000 * (r.top + r.height / 2 - rect.top) / rect.height)];
        });
      }
      if (kind === 'text' && e.type === 'range') member.range = [e.min || '0', e.max || '100', e.step || '1'];
      members.push(member);
      memberNodes.push(e);
      guard.push(descriptor(e));
    }
    markVisualChoices(members, memberNodes);
    const prompts = [...root.querySelectorAll('legend,p,h1,h2,h3,h4,[role=heading],[data-prompt],.prompt')]
      .filter(el => visible(el) && !el.closest('button,[draggable=true],[data-dropzone],[role=alert],[role=status]') &&
        (!headerNode || el === headerNode || headerNode.contains(el) ||
          !(el.compareDocumentPosition(headerNode) & Node.DOCUMENT_POSITION_FOLLOWING)))
      .map(el => clean(el.innerText, 500)).filter(line => line && !questHeader.test(line));
    const prompt = shared || radioGroups.length > 1 ? prompts.join('\n') : prompts[0];
    const completed = root.matches('[data-correct=true],[data-completed=true],[data-status=correct],[data-status=completed]') ||
      Array.from(root.querySelectorAll('[role=alert],[role=status],[data-feedback]')).some(el =>
        visible(el) && /^(?:correct\b|well done\b|right answer\b|question completed\b)/i.test(clean(el.innerText)));
    const audioIndices = [...root.querySelectorAll('audio')].filter(visible)
      .map(player => observedMedia.findIndex(item => item.player === player && item.src === player.currentSrc) + 1);
    const diagrams = [...root.querySelectorAll('canvas,object,embed,iframe')].filter(el =>
      visible(el) && (el.localName === 'canvas' || embedInfo(el).isPdf) && el.clientWidth >= 32 && el.clientHeight >= 32);
    if (diagrams.length > 1) return { blocked: true };
    const diagram = diagrams.length === 1 ? docRect(diagrams[0]) : undefined;
    const info = { uid: entry.uid, text, prompt, audioIndices, diagram, index: header ? +header[1] : undefined,
      total: header ? +header[2] : undefined, members, independent, shared, completed };
    entry.guard = JSON.stringify([info, guard]);
    return info;
  }
  function verifyQuest(e, action) {
    const doc = e.ownerDocument;
    const state = questDocs.get(doc);
    const entry = state?.roots.map(root => state.info.get(root)).find(item => item?.uid === action.questId);
    const guard = entry?.guard;
    const current = questSnapshot(doc, findInteractive(doc)).find(item => item.uid === action.questId);
    const has = (id, kind) => current?.members?.some(m => m.id === id && m.kind === kind);
    if (!guard || entry.guard !== guard || !current ||
        !has(action.id, action.questKind) || (action.targetId && !has(action.targetId, action.pin ? 'pin' : 'drop')) ||
        (doc !== document && doc.defaultView?.frameElement?.contentDocument !== doc)) {
      throw new Error('The practice question changed. Check it before restarting.');
    }
  }
  function findScrollables(rootDoc = document) {
    const found = [];
    walkElements(rootDoc.body || rootDoc.documentElement, el => {
      if (found.length >= 8 || el === rootDoc.body || el === rootDoc.documentElement) return;
      if (!visible(el)) return;
      const style = docWin(el).getComputedStyle(el);
      const canY = /(auto|scroll|overlay)/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 6;
      const canX = /(auto|scroll|overlay)/.test(style.overflowX) && el.scrollWidth > el.clientWidth + 6;
      if (canY || canX) found.push(el);
    }, 8000);
    return found.sort((a, b) => (b.clientWidth * b.clientHeight) - (a.clientWidth * a.clientHeight));
  }
  function findAnchorForHighlight(hr) {
    const tx = hr.left + 4, ty = hr.top + 4, tw = Math.max(1, hr.width - 8), th = Math.max(1, hr.height - 8);
    const cx = hr.left + hr.width / 2, cy = hr.top + hr.height / 2;
    const isOverlay = el => !!el?.closest?.('.dl-tooltip,.dl-highlight,.dl-backdrop,.dl-confetti');
    let best = null;
    let bestScore = Infinity;
    const consider = el => {
      if (!el || el === document.body || el === document.documentElement || isOverlay(el) || !visible(el)) return;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;
      const err = Math.abs(r.left - tx) + Math.abs(r.top - ty) + Math.abs(r.width - tw) + Math.abs(r.height - th);
      if (err < bestScore) {
        bestScore = err;
        best = el;
      }
    };
    let hit = deepElementFromPoint(cx, cy, document);
    for (let cur = hit; cur && cur !== document.body; cur = cur.parentElement) consider(cur);
    if (bestScore > 18) {
      walkElements(document.body || document.documentElement, consider, 6000);
    }
    if (best && bestScore <= 28) return best;
    if (hit && !isOverlay(hit)) return hit;
    return null;
  }
  function devinStep(candidates = targets, withNode = false) {
    if (window === top || parent !== top || !window.frameElement) return;
    let topOrigin = '', topPath = '', topHref = '';
    try {
      topOrigin = top.location.origin;
      topPath = top.location.pathname;
      topHref = top.location.href;
    } catch { return; }
    if (topOrigin !== 'https://learndevin.com' || !/^\/course\/[^/]+\/lesson\/[^/]+\/?$/.test(topPath)) return;
    if (location.origin !== 'https://learndevin.com' && location.href !== 'about:srcdoc') return;
    const active = [...top.document.querySelectorAll('main .sandbox-stage iframe.sandbox-screen:not(.hidden-frame):not(.leaving)')]
      .filter(f => f.getAttribute('aria-hidden') !== 'true' && !f.inert);
    if (active.length !== 1 || active[0] !== window.frameElement || !frameBounds(active[0])) return;
    const counterText = top.document.querySelector('#walkthrough-step')?.innerText || '';
    const counter = counterText.match(/(\d+)\s+of\s+(\d+)/i);
    if (!counter || +counter[1] < 1 || +counter[1] > +counter[2]) return;
    const index = +counter[1];
    const total = +counter[2];
    const introBtn = document.getElementById('dl-intro-begin');
    if (introBtn && visible(introBtn)) {
      const guide = clean(document.querySelector('.dl-intro-card')?.innerText || introBtn.innerText, 700);
      const id = candidates.indexOf(introBtn) + 1;
      return {
        lesson: topHref, index, total, guide, kind: 'intro',
        id: id || undefined, highlighted: false, routine: true,
        ...(withNode ? { node: introBtn } : {})
      };
    }
    const tips = [...document.querySelectorAll('.dl-tooltip')].filter(visible);
    if (!tips.length) return;
    const tip = tips.at(-1);
    const guide = clean(tip.innerText, 700);
    if (!guide) return;
    if (document.querySelector('.dl-typing-caret')) {
      return { lesson: topHref, index, total, guide, kind: 'typing', routine: true };
    }
    if (tip.querySelector('.dl-countdown')) {
      return { lesson: topHref, index, total, guide, kind: 'auto', routine: true };
    }
    const buttons = [...tip.querySelectorAll('button.dl-tooltip-btn')].filter(visible);
    if (buttons.length === 1 && !disabled(buttons[0])) {
      const node = buttons[0];
      const label = clean(node.innerText);
      const part = label.match(/\(\s*(\d+)\s*\/\s*(\d+)\s*\)/);
      const gotIt = /^got\s+it\b/i.test(label);
      const kind = part ? 'tour' : gotIt ? 'tour_end' : 'continue';
      const id = candidates.indexOf(node) + 1;
      return {
        lesson: topHref, index, total, guide, kind,
        part: part ? +part[1] : undefined, parts: part ? +part[2] : undefined,
        id: id || undefined, highlighted: false, routine: true,
        ...(withNode ? { node } : {})
      };
    }
    const choices = [...document.querySelectorAll('.dl-choices button.dl-choice')].filter(b => visible(b) && !disabled(b));
    if (choices.length >= 1) {
      const node = choices[0];
      const id = candidates.indexOf(node) + 1;
      return {
        lesson: topHref, index, total, guide, kind: 'choice',
        id: id || undefined, highlighted: true, routine: true,
        ...(withNode ? { node } : {})
      };
    }
    const highlights = [...document.querySelectorAll('.dl-highlight')].filter(el => {
      if (!visible(el)) return false;
      const r = el.getBoundingClientRect();
      return r.width > 2 && r.height > 2;
    });
    if (highlights.length >= 1) {
      const hr = highlights.at(-1).getBoundingClientRect();
      const node = findAnchorForHighlight(hr) || highlights.at(-1);
      const id = candidates.indexOf(node) + 1;
      return {
        lesson: topHref, index, total, guide, kind: 'highlight',
        id: id || undefined, highlighted: true, routine: true,
        ...(withNode ? { node } : {})
      };
    }
    const flowPrimary = top.document.querySelector('.flow-bottom-bar button.btn.primary');
    if (index === total && (document.querySelector('.dl-confetti') || flowPrimary)) {
      return { lesson: topHref, index, total, guide, kind: 'end', finished: true, routine: true };
    }
    return { lesson: topHref, index, total, guide, kind: 'pending' };
  }
  function devinPageInfo(ensureTarget) {
    if (window !== top || location.origin !== 'https://learndevin.com') return undefined;
    const path = location.pathname.replace(/\/+$/, '') || '/';
    const authLoading = !!document.querySelector('.avatar.auth-placeholder');
    if (path === '/') {
      const courses = [...document.querySelectorAll('a.module-card[href^="/course/"]')].filter(visible).map(card => {
        const href = card.getAttribute('href') || '';
        const slug = href.match(/^\/course\/([^/?#]+)/)?.[1];
        const badge = card.querySelector('.module-status-badge');
        const status = badge?.classList.contains('done') ? 'done' : badge?.classList.contains('progress') ? 'progress' : 'todo';
        return {
          slug, href, status,
          title: clean(card.querySelector('h3')?.innerText || card.innerText, 120),
          targetId: ensureTarget(card)
        };
      });
      return { kind: 'catalog', authLoading, courses };
    }
    const courseMatch = path.match(/^\/course\/([^/]+)$/);
    if (courseMatch) {
      const courseSlug = courseMatch[1];
      const lessons = [...document.querySelectorAll('a.lesson-row[href*="/lesson/"]')].filter(visible).map(row => {
        const href = row.getAttribute('href') || '';
        const lessonSlug = href.match(/\/lesson\/([^/?#]+)/)?.[1];
        const stateEl = row.querySelector('.lesson-state');
        const state = row.classList.contains('done') || stateEl?.classList.contains('done') ? 'done' :
          stateEl?.classList.contains('progress') ? 'progress' : 'todo';
        return {
          courseSlug, lessonSlug, href, state,
          title: clean(row.querySelector('.lesson-row-title')?.innerText || row.innerText, 140),
          lessonType: clean(row.querySelector('.lesson-type')?.innerText, 40),
          targetId: ensureTarget(row)
        };
      });
      return { kind: 'course', courseSlug, authLoading, lessons };
    }
    const lessonMatch = path.match(/^\/course\/([^/]+)\/lesson\/([^/]+)$/);
    if (lessonMatch) {
      const [, courseSlug, lessonSlug] = lessonMatch;
      const sidebar = [...document.querySelectorAll('aside.lesson-toc a.side-step[href*="/lesson/"]')].filter(visible).map(step => {
        const href = step.getAttribute('href') || '';
        return {
          lessonSlug: href.match(/\/lesson\/([^/?#]+)/)?.[1],
          href,
          title: clean(step.querySelector('.side-step-title')?.innerText || step.innerText, 140),
          done: step.classList.contains('done'),
          active: step.classList.contains('active') || step.getAttribute('aria-current') === 'step',
          targetId: ensureTarget(step)
        };
      });
      const resultsCard = document.querySelector('.quiz-card.quiz-results');
      if (resultsCard && visible(resultsCard)) {
        const scoreText = clean(resultsCard.querySelector('.quiz-score')?.innerText, 40);
        const sm = scoreText.match(/(\d+)\s*\/\s*(\d+)/);
        const correctCount = sm ? +sm[1] : undefined;
        const totalCount = sm ? +sm[2] : undefined;
        const retakeBtn = [...resultsCard.querySelectorAll('.quiz-nav button.btn')].find(b =>
          visible(b) && !disabled(b) && !b.classList.contains('primary') && /retake|retry|try again/i.test(clean(b.innerText)));
        const finishBtn = resultsCard.querySelector('.quiz-nav .btn.primary');
        const passed = totalCount > 0 ? (correctCount / totalCount) >= 0.8 :
          (!!resultsCard.querySelector('.quiz-feedback.correct') && !retakeBtn);
        return {
          kind: 'quiz', courseSlug, lessonSlug, authLoading, sidebar,
          quiz: {
            mode: 'results', scoreText, correctCount, totalCount, passed,
            retakeTargetId: retakeBtn ? ensureTarget(retakeBtn) : undefined,
            finishLabel: finishBtn && visible(finishBtn) ? clean(finishBtn.innerText, 80) : undefined,
            finishTargetId: finishBtn && visible(finishBtn) && !disabled(finishBtn) ? ensureTarget(finishBtn) : undefined
          }
        };
      }
      const quizCard = document.querySelector('.quiz-card');
      if (quizCard && visible(quizCard)) {
        const progressText = clean(quizCard.querySelector('.quiz-progress')?.innerText, 60);
        const pm = progressText.match(/(\d+)\s+of\s+(\d+)/i);
        const prompt = clean(quizCard.querySelector('.quiz-prompt')?.innerText, 900);
        const answeredCorrect = !!quizCard.querySelector('.quiz-feedback.correct');
        const wrongFeedback = !!quizCard.querySelector('.quiz-feedback.wrong');
        const choices = [...quizCard.querySelectorAll('.quiz-options button.quiz-option')].filter(visible).map((btn, idx) => ({
          index: idx,
          label: clean(btn.innerText, 500),
          disabled: disabled(btn),
          correct: btn.classList.contains('correct'),
          wrong: btn.classList.contains('wrong'),
          targetId: ensureTarget(btn)
        }));
        const nextBtn = quizCard.querySelector('.quiz-nav button.btn.primary');
        return {
          kind: 'quiz', courseSlug, lessonSlug, authLoading, sidebar,
          quiz: {
            mode: 'question', progressText,
            index: pm ? +pm[1] : undefined, total: pm ? +pm[2] : undefined,
            prompt, answeredCorrect, wrongFeedback, choices,
            nextLabel: nextBtn && visible(nextBtn) ? clean(nextBtn.innerText, 80) : undefined,
            nextTargetId: nextBtn && visible(nextBtn) && !disabled(nextBtn) ? ensureTarget(nextBtn) : undefined
          }
        };
      }
      if (document.querySelector('.sandbox-stage, .sandbox-loading, .flow-bottom-bar')) {
        const loadingEl = document.querySelector('.sandbox-loading');
        const sandboxLoading = !!(loadingEl && visible(loadingEl));
        const stepCounter = clean(document.querySelector('#walkthrough-step')?.innerText, 80);
        const flowBtns = [...document.querySelectorAll('.flow-bottom-bar button.btn, .flow-bottom-bar a.btn')].filter(visible);
        const flowBtn = flowBtns.find(b => b.classList.contains('primary')) ||
          flowBtns.find(b => !/←|\b(?:prev|previous|back)\b/i.test(clean(b.innerText))) ||
          flowBtns.at(-1);
        return {
          kind: 'sandbox', courseSlug, lessonSlug, authLoading, sandboxLoading, stepCounter, sidebar,
          flowNextLabel: flowBtn && visible(flowBtn) ? clean(flowBtn.innerText, 80) : undefined,
          flowCompleted: !!(flowBtn && flowBtn.classList.contains('primary')),
          flowNextTargetId: flowBtn && visible(flowBtn) && !disabled(flowBtn) ? ensureTarget(flowBtn) : undefined
        };
      }
      const details = document.querySelector('details.lesson-reading');
      const summary = details?.querySelector('summary');
      const navBtn = document.querySelector('.lesson-page-nav button.btn.primary, .lesson-page-nav a.btn.primary');
      const completeLabel = navBtn && visible(navBtn) ? clean(navBtn.innerText, 90) : undefined;
      return {
        kind: 'lesson', courseSlug, lessonSlug, authLoading, sidebar,
        title: clean(document.querySelector('.lesson-head h1, main h1')?.innerText, 160),
        optionalReadingOpen: details ? !!details.open : undefined,
        optionalReadingTargetId: details && summary && visible(summary) ? ensureTarget(summary) : undefined,
        completeLabel,
        alreadyCompleted: completeLabel ? /^completed\b/i.test(completeLabel) : false,
        completeTargetId: navBtn && visible(navBtn) && !disabled(navBtn) ? ensureTarget(navBtn) : undefined
      };
    }
    const completeMatch = path.match(/^\/complete\/([^/]+)$/);
    if (completeMatch) {
      const courseSlug = completeMatch[1];
      const congrats = document.querySelector('.congrats');
      const eyebrow = clean(congrats?.querySelector('.eyebrow')?.innerText, 80);
      const stats = clean(congrats?.querySelector('.congrats-stats')?.innerText, 120);
      const primary = congrats?.querySelector('.hero-cta .btn.primary');
      const primaryHref = primary?.getAttribute('href') || '';
      const retakeLinks = [...document.querySelectorAll('.cert-cta a[href*="/lesson/"]')].filter(visible).map(a => ({
        label: clean(a.innerText, 100),
        href: a.getAttribute('href') || '',
        targetId: ensureTarget(a)
      }));
      return {
        kind: 'complete', courseSlug, authLoading,
        courseComplete: /course complete/i.test(eyebrow),
        stats,
        primaryLabel: primary && visible(primary) ? clean(primary.innerText, 100) : undefined,
        primaryHref: primaryHref || undefined,
        primaryExternal: /^https?:\/\//i.test(primaryHref) && !primaryHref.startsWith('https://learndevin.com'),
        primaryTargetId: primary && visible(primary) && !disabled(primary) ? ensureTarget(primary) : undefined,
        retakeLinks
      };
    }
    const badgeMatch = path.match(/^\/badges\/([^/]+)$/);
    if (badgeMatch) {
      const badgeSlug = badgeMatch[1];
      const courseLinks = [...document.querySelectorAll('.cert-steps a[href^="/course/"]')].filter(visible).map(a => ({
        label: clean(a.innerText, 100),
        href: a.getAttribute('href') || '',
        targetId: ensureTarget(a)
      }));
      return { kind: 'badge', badgeSlug, authLoading, courseLinks };
    }
    return { kind: 'other', authLoading };
  }
  function observe() {
    snapshot = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
    frameOffsets = new WeakMap();
    const shown = findInteractive(document);
    const inViewport = e => {
      const r = docRect(e);
      return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
    };
    const activeModal = queryAllDeep('dialog[open],[role=dialog],[aria-modal=true],[popover]:popover-open')
      .filter(visible).at(-1);
    const inModal = e => !!(activeModal && (activeModal.contains(e) || closestDeep(e, 'dialog[open],[role=dialog],[aria-modal=true],[popover]:popover-open') === activeModal));
    const ordered = activeModal
      ? [
          ...shown.filter(e => inModal(e) && inViewport(e)),
          ...shown.filter(e => inModal(e) && !inViewport(e)),
          ...shown.filter(e => !inModal(e) && inViewport(e)),
          ...shown.filter(e => !inModal(e) && !inViewport(e))
        ]
      : [...shown.filter(inViewport), ...shown.filter(e => !inViewport(e))];
    const guided = devinStep(ordered, true);
    if (guided?.node) {
      const existing = ordered.indexOf(guided.node);
      if (existing > 0) ordered.splice(existing, 1);
      if (existing !== 0) ordered.unshift(guided.node);
    }
    targets = ordered.slice(0, window === top ? 120 : 60);
    const containers = findScrollables(document).slice(0, 6);
    for (const el of containers) if (!targets.includes(el)) targets.push(el);
    const ensureTarget = el => {
      if (!el || !visible(el)) return undefined;
      let idx = targets.indexOf(el);
      if (idx === -1) {
        targets.push(el);
        idx = targets.length - 1;
      }
      return idx + 1;
    };
    const devinPage = devinPageInfo(ensureTarget);
    const elements = targets.map((e, i) => {
      const { x, y, width, height } = docRect(e);
      return { id: i + 1, ...descriptor(e), rect: { x, y, width, height } };
    });
    const rawFrames = queryAllDeep('iframe,frame,object').filter(e => {
      if (!visible(e) || embedInfo(e).isPdf) return false;
      if (e.localName === 'object') {
        const type = (e.getAttribute('type') || '').toLowerCase();
        if (/^(image|video|audio)\//.test(type)) return false;
      }
      return !!frameBounds(e);
    });
    frameCandidates = rawFrames;
    const frameCandidateData = rawFrames.map((e, index) => {
      const bounds = frameBounds(e);
      let sameOrigin = false;
      try { sameOrigin = !!e.contentDocument?.documentElement; } catch { sameOrigin = false; }
      let srcdocText;
      if (!sameOrigin) {
        const rawSrcdoc = e.getAttribute('srcdoc');
        if (rawSrcdoc) {
          try {
            const parsed = new DOMParser().parseFromString(rawSrcdoc, 'text/html');
            parsed.querySelectorAll('script,style,noscript,template').forEach(node => node.remove());
            srcdocText = clean(parsed.body?.textContent || parsed.documentElement?.textContent || '', 1500) || undefined;
          } catch { srcdocText = undefined; }
        }
      }
      return {
        index, tag: e.localName,
        ...embedInfo(e),
        label: clean(e.getAttribute('aria-label') || e.getAttribute('title') || ''),
        rect: { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height },
        sameOrigin,
        srcdocText
      };
    });
    ensureAlertObserver();
    const now = Date.now();
    const scrollables = containers.map(el => ({
      targetId: targets.indexOf(el) + 1,
      tag: el.localName, label: name(el), scrollTop: Math.round(el.scrollTop), scrollHeight: Math.round(el.scrollHeight),
      clientHeight: Math.round(el.clientHeight)
    }));
    const liveAlerts = queryAllDeep(alertSelector)
      .filter(visible)
      .map(el => textWithInlineCode(el, 300))
      .filter(Boolean);
    const invalidAlerts = queryAllDeep('input,select,textarea').filter(el => {
      if (!visible(el) || !el.validationMessage) return false;
      try { return el.matches(':user-invalid'); } catch { return false; }
    }).map(el => `Validation (${name(el) || el.getAttribute('name') || el.localName}): ${clean(el.validationMessage, 160)}`);
    const buffered = recentAlerts.filter(a => now - a.at <= 15000).map(a => a.text);
    recentAlerts = [];
    const alerts = [...new Set([...liveAlerts, ...invalidAlerts, ...buffered])].slice(0, 8);
    observedMedia = [];
    const videos = observeMedia(document);
    const gameHud = collectGameHud(document);
    return {
      snapshot, url: location.href, title: document.title, text: extractTextDeep(document), quest: questSnapshot(document, shown),
      devin: devinStep(targets),
      ...(devinPage ? { devinPage } : {}),
      ...(gameHud ? { gameHud } : {}),
      alerts: alerts.length ? alerts : undefined,
      viewport: [innerWidth, innerHeight],
      scroll: [scrollX, scrollY, document.scrollingElement?.scrollHeight],
      scrollables: scrollables.length ? scrollables : undefined,
      elements, embeds: collectEmbeds(document), frameCandidates: frameCandidateData, totalElements: shown.length,
      outline: queryAllDeep('h1,h2,h3,h4,h5,h6,[role=heading],figure,svg[role=img]')
        .filter(visible).slice(0, 30).map(e => ({
          tag: e.localName, text: clean(e.getAttribute('aria-label') || e.querySelector('title,figcaption')?.textContent || e.innerText)
        })),
      tables: queryAllDeep('table').filter(visible).slice(0, 7).map(table =>
        Array.from(table.rows).slice(0, 14).map(row => Array.from(row.cells).slice(0, 12).map(cell => clean(cell.innerText, 120)))),
      images: queryAllDeep('img').filter(visible).slice(0, 22)
        .map(e => ({ alt: clean(e.alt), src: /^https?:/.test(e.currentSrc) ? e.currentSrc.slice(0, 450) : undefined })),
      videos
    };
  }
  function observeFallback(indices = []) {
    const results = [];
    for (const index of indices) {
      const frameEl = frameCandidates[index];
      if (!frameEl) continue;
      let doc;
      try { doc = frameEl.contentDocument; } catch { doc = null; }
      const bounds = frameBounds(frameEl);
      if (!doc?.documentElement || !bounds) continue;
      frameOffsets.set(doc, bounds);
      const allShown = findInteractive(doc);
      const inSubView = el => {
        const r = el.getBoundingClientRect();
        return r.bottom > 0 && r.top < (doc.defaultView?.innerHeight || bounds.height) &&
          r.right > 0 && r.left < (doc.defaultView?.innerWidth || bounds.width);
      };
      const shown = [...allShown.filter(inSubView), ...allShown.filter(el => !inSubView(el))].slice(0, 50);
      const elements = shown.map(el => {
        targets.push(el);
        const { x, y, width, height } = docRect(el);
        return { id: targets.length, ...descriptor(el), rect: { x, y, width, height } };
      });
      results.push({
        index, videos: observeMedia(doc), quest: questSnapshot(doc, allShown),
        url: doc.URL || frameEl.getAttribute('src') || 'about:blank',
        title: clean(doc.title || frameEl.getAttribute('title') || ''),
        text: extractTextDeep(doc).slice(0, 8000),
        elements,
        embeds: collectEmbeds(doc),
        outline: queryAllDeep('h1,h2,h3,h4,h5,h6,[role=heading],figure,svg[role=img]', doc)
          .filter(visible).slice(0, 20).map(e => ({
            tag: e.localName, text: clean(e.getAttribute('aria-label') || e.querySelector('title,figcaption')?.textContent || e.innerText)
          })),
        tables: queryAllDeep('table', doc).filter(visible).slice(0, 5).map(table =>
          Array.from(table.rows).slice(0, 14).map(row => Array.from(row.cells).slice(0, 12).map(cell => clean(cell.innerText, 120)))),
        images: queryAllDeep('img', doc).filter(visible).slice(0, 15)
          .map(e => ({ alt: clean(e.alt), src: /^https?:/.test(e.currentSrc) ? e.currentSrc.slice(0, 450) : undefined })),
        scroll: [doc.defaultView?.scrollX || 0, doc.defaultView?.scrollY || 0, doc.scrollingElement?.scrollHeight],
        rect: { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height },
        totalElements: shown.length
      });
    }
    return results;
  }

  function canonicalJson(val) {
    if (Array.isArray(val)) return val.map(canonicalJson);
    if (!val || typeof val !== 'object') return val;
    return Object.fromEntries(
      Object.keys(val)
        .filter(k => val[k] !== undefined)
        .sort()
        .map(k => [k, canonicalJson(val[k])])
    );
  }
  function stableDescriptor(d) {
    if (!d || typeof d !== 'object') return d;
    const base = d.type === 'code-editor' ? (() => { const { value, ...rest } = d; return rest; })() : d;
    return canonicalJson(base);
  }
  function target(id, token, expected, questId, isDevin = false) {
    const e = targets[id - 1];
    if (token !== snapshot || !e?.isConnected || !visible(e) ||
        JSON.stringify(stableDescriptor(descriptor(e))) !== JSON.stringify(stableDescriptor(expected))) {
      throw Object.assign(new Error('The element changed after observation.'), { code: 'stale' });
    }
    if (disabled(e)) throw new Error('The element is disabled.');
    if (sensitive(e)) throw new Error('Enter passwords, card details and verification codes manually.');
    if (!isDevin) {
      const identity = JSON.stringify(locator(e));
      const state = questId && questDocs.get(e.ownerDocument);
      const scope = state?.roots?.find(root => state.info.get(root)?.uid === questId);
      if (findInteractive(e.ownerDocument).some(candidate => candidate !== e && (!scope || (scope.contains(candidate) &&
          (!e.matches('input[type=radio]') || e.name === candidate.name && e.form === candidate.form))) &&
          JSON.stringify(locator(candidate)) === identity)) {
        throw new Error('Multiple controls match this locator in the same context.');
      }
    }
    return e;
  }
  function mouseArgs(x, y, buttons = 0, view = window, button = 0, detail = 1) {
    return {
      bubbles: true, composed: true, cancelable: true, view,
      button, buttons, detail, clientX: x, clientY: y, screenX: x, screenY: y
    };
  }
  function pointerArgs(x, y, buttons = 0, view = window, button = 0, detail = 1) {
    return { ...mouseArgs(x, y, buttons, view, button, detail), pointerId: 1, pointerType: 'mouse', isPrimary: true };
  }
  function click(e) {
    const prevFocus = (e.ownerDocument || document).activeElement;
    if (prevFocus && prevFocus !== e && prevFocus.matches?.('input,textarea') &&
        !prevFocus.matches('[role=combobox],[aria-autocomplete],[aria-expanded=true]') &&
        !closestDeep(e, '[role=listbox],[role=menu]')) {
      prevFocus.blur?.();
    }
    if (e.matches(native)) { e.click(); return; }
    const r = docRect(e);
    const view = docWin(e);
    const clientX = (Math.max(0, r.left) + Math.min(innerWidth, r.right)) / 2;
    const clientY = (Math.max(0, r.top) + Math.min(innerHeight, r.bottom)) / 2;
    e.dispatchEvent(new PointerEvent('pointerdown', pointerArgs(clientX, clientY, 1, view)));
    if (e.dispatchEvent(new MouseEvent('mousedown', mouseArgs(clientX, clientY, 1, view)))) {
      e.focus?.({ preventScroll: true });
    }
    e.dispatchEvent(new PointerEvent('pointerup', pointerArgs(clientX, clientY, 0, view)));
    e.dispatchEvent(new MouseEvent('mouseup', mouseArgs(clientX, clientY, 0, view)));
    e.dispatchEvent(new PointerEvent('click', pointerArgs(clientX, clientY, 0, view)));
  }
  function hoverAt(e, x, y) {
    let cx = x;
    let cy = y;
    let el = e;
    if (el) {
      el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
      const r = docRect(el);
      cx = clamp(r.left + r.width / 2, 0, Math.max(0, innerWidth - 1));
      cy = clamp(r.top + r.height / 2, 0, Math.max(0, innerHeight - 1));
    } else {
      cx = clamp(x, 0, Math.max(0, innerWidth - 1));
      cy = clamp(y, 0, Math.max(0, innerHeight - 1));
      el = deepElementFromPoint(cx, cy) || document.body || document.documentElement;
    }
    const view = docWin(el);
    el.dispatchEvent(new PointerEvent('pointerover', pointerArgs(cx, cy, 0, view)));
    el.dispatchEvent(new MouseEvent('mouseover', mouseArgs(cx, cy, 0, view)));
    el.dispatchEvent(new PointerEvent('pointerenter', { ...pointerArgs(cx, cy, 0, view), bubbles: false }));
    el.dispatchEvent(new MouseEvent('mouseenter', { ...mouseArgs(cx, cy, 0, view), bubbles: false }));
    el.dispatchEvent(new PointerEvent('pointermove', pointerArgs(cx, cy, 0, view)));
    el.dispatchEvent(new MouseEvent('mousemove', mouseArgs(cx, cy, 0, view)));
    return 'Dispatched mouse hover; verify tooltips or menu updates in the next observation.';
  }
  function clickAt(x, y, { button = 'left', doubleClick = false } = {}) {
    const cx = clamp(x, 0, Math.max(0, innerWidth - 1));
    const cy = clamp(y, 0, Math.max(0, innerHeight - 1));
    const el = deepElementFromPoint(cx, cy) || document.body || document.documentElement;
    if (el.matches?.('input[type=file]')) throw new Error('Use upload_file with a user-provided attachment.');
    if (sensitive(el)) throw new Error('Enter passwords, card details and verification codes manually.');
    const btn = button === 'right' ? 2 : 0;
    const btns = button === 'right' ? 2 : 1;
    const view = docWin(el);
    const count = doubleClick ? 2 : 1;
    for (let d = 1; d <= count; d++) {
      el.dispatchEvent(new PointerEvent('pointerdown', pointerArgs(cx, cy, btns, view, btn, d)));
      if (el.dispatchEvent(new MouseEvent('mousedown', mouseArgs(cx, cy, btns, view, btn, d)))) {
        el.focus?.({ preventScroll: true });
      }
      el.dispatchEvent(new PointerEvent('pointerup', pointerArgs(cx, cy, 0, view, btn, d)));
      el.dispatchEvent(new MouseEvent('mouseup', mouseArgs(cx, cy, 0, view, btn, d)));
      if (btn === 0) {
        el.dispatchEvent(new MouseEvent('click', mouseArgs(cx, cy, 0, view, 0, d)));
      }
    }
    if (btn === 2) el.dispatchEvent(new MouseEvent('contextmenu', mouseArgs(cx, cy, 0, view, 2, 1)));
    else if (doubleClick) el.dispatchEvent(new MouseEvent('dblclick', mouseArgs(cx, cy, 0, view, 0, 2)));
    return 'Dispatched coordinate ' + (doubleClick ? 'double-click' : button + '-click') + ' on ' + el.localName + '; verify the next observation.';
  }
  function reviewPoint(x, y) {
    const element = deepElementFromPoint(x, y);
    if (!element || sensitive(element) || disabled(element) ||
        element.matches('iframe,frame,object,embed,input[type=file]')) throw new Error('Cannot safely review this point.');
    const token = crypto.randomUUID();
    pointReview = { token, element, x, y, url: location.href, label: name(element) || element.localName };
    return { token, label: pointReview.label, tag: element.localName };
  }
  async function dragAndDrop(source, target, { sourceX, sourceY, targetX, targetY, offsetX, offsetY, pin } = {}) {
    const maxW = Math.max(0, innerWidth - 1);
    const maxH = Math.max(0, innerHeight - 1);
    let startX, startY, sr;
    if (source) {
      source.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
      if (target && target !== source) {
        target.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
      }
      sr = docRect(source);
      if (sr.width <= 0 || sr.height <= 0) throw new Error('Source element is not visible.');
      startX = clamp(sr.left + sr.width / 2, 0, maxW);
      startY = clamp(sr.top + sr.height / 2, 0, maxH);
    } else if (typeof sourceX === 'number' && typeof sourceY === 'number') {
      startX = clamp(sourceX, 0, maxW);
      startY = clamp(sourceY, 0, maxH);
      source = deepElementFromPoint(startX, startY) || document.body || document.documentElement;
      if (sensitive(source)) throw new Error('Enter passwords, card details and verification codes manually.');
      sr = docRect(source);
    } else {
      throw new Error('Provide source_id or source_x/source_y.');
    }

    let endX, endY;
    if (target) {
      const tr = docRect(target);
      if (tr.width <= 0 || tr.height <= 0) throw new Error('Target element is not visible.');
      endX = clamp(tr.left + tr.width * (pin ? pin.x / 1000 : 0.5), 0, maxW);
      endY = clamp(tr.top + tr.height * (pin ? pin.y / 1000 : 0.5), 0, maxH);
      if (pin) {
        const r = target.getBoundingClientRect();
        if (deepElementFromPoint(r.left + r.width * pin.x / 1000, r.top + r.height * pin.y / 1000, target.ownerDocument) !== target) {
          throw new Error('The drop point is covered or outside the diagram.');
        }
      }
    } else if (typeof targetX === 'number' && typeof targetY === 'number') {
      endX = clamp(targetX, 0, maxW);
      endY = clamp(targetY, 0, maxH);
    } else if (typeof offsetX === 'number' || typeof offsetY === 'number') {
      endX = clamp(startX + (offsetX || 0), 0, maxW);
      endY = clamp(startY + (offsetY || 0), 0, maxH);
    } else {
      throw new Error('Provide target_id, target_x/target_y, or offset_x/offset_y.');
    }

    const view = docWin(source);
    const localDoc = source.ownerDocument || document;
    const localOffset = frameOffsets.get(localDoc);
    const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
    const hit = (x, y, fallback, skipEl) => {
      const px = localOffset ? (x - localOffset.x) / (localOffset.sx || 1) : x;
      const py = localOffset ? (y - localOffset.y) / (localOffset.sy || 1) : y;
      const targetDoc = localOffset ? localDoc : document;
      if (skipEl && targetDoc.elementsFromPoint) {
        const stack = targetDoc.elementsFromPoint(px, py);
        const beneath = stack.find(el => el !== skipEl && !skipEl.contains(el));
        if (beneath) return beneath;
      }
      return deepElementFromPoint(px, py, targetDoc) || fallback;
    };
    const rangeBefore = source.matches('input[type=range]') ? source.value : undefined;

    source.dispatchEvent(new PointerEvent('pointerover', pointerArgs(startX, startY, 0, view)));
    source.dispatchEvent(new MouseEvent('mouseover', mouseArgs(startX, startY, 0, view)));
    source.dispatchEvent(new PointerEvent('pointerdown', pointerArgs(startX, startY, 1, view)));
    const allowMouseDown = source.dispatchEvent(new MouseEvent('mousedown', mouseArgs(startX, startY, 1, view)));
    source.focus?.({ preventScroll: true });

    const steps = 10;
    const draggableHost = source.draggable ? source : source.closest('[draggable="true"]');
    let usedHtml5Drop = false;

    if (draggableHost && allowMouseDown) {
      const dataTransfer = new DataTransfer();
      const dragStartOk = draggableHost.dispatchEvent(new DragEvent('dragstart', {
        ...mouseArgs(startX, startY, 1, view), dataTransfer
      }));
      if (dragStartOk) {
        let prevOver = null;
        for (let i = 1; i <= steps; i++) {
          const t = i / steps;
          const cx = startX + (endX - startX) * t;
          const cy = startY + (endY - startY) * t;
          const over = (i === steps && target) ? target : hit(cx, cy, target || source, draggableHost);
          draggableHost.dispatchEvent(new DragEvent('drag', { ...mouseArgs(cx, cy, 1, view), dataTransfer }));
          if (over !== prevOver) {
            prevOver?.dispatchEvent(new DragEvent('dragleave', { ...mouseArgs(cx, cy, 1, view), dataTransfer, relatedTarget: over }));
            over.dispatchEvent(new DragEvent('dragenter', { ...mouseArgs(cx, cy, 1, view), dataTransfer, relatedTarget: prevOver }));
            prevOver = over;
          }
          over.dispatchEvent(new DragEvent('dragover', { ...mouseArgs(cx, cy, 1, view), dataTransfer }));
          if (i < steps) await pause(12);
        }
        const dropEl = target || hit(endX, endY, source, draggableHost);
        const dragOverContinued = dropEl.dispatchEvent(new DragEvent('dragover', { ...mouseArgs(endX, endY, 1, view), dataTransfer }));
        if (!dragOverContinued) {
          dropEl.dispatchEvent(new DragEvent('drop', { ...mouseArgs(endX, endY, 0, view), dataTransfer }));
          usedHtml5Drop = true;
        }
        draggableHost.dispatchEvent(new DragEvent('dragend', { ...mouseArgs(endX, endY, 0, view), dataTransfer }));
      }
    }

    if (!usedHtml5Drop) {
      let prevOver = source;
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const cx = startX + (endX - startX) * t;
        const cy = startY + (endY - startY) * t;
        const over = (i === steps && target) ? target : hit(cx, cy, target || source);
        if (over !== prevOver) {
          prevOver?.dispatchEvent(new PointerEvent('pointerout', { ...pointerArgs(cx, cy, 1, view), relatedTarget: over }));
          prevOver?.dispatchEvent(new MouseEvent('mouseout', { ...mouseArgs(cx, cy, 1, view), relatedTarget: over }));
          over.dispatchEvent(new PointerEvent('pointerover', { ...pointerArgs(cx, cy, 1, view), relatedTarget: prevOver }));
          over.dispatchEvent(new MouseEvent('mouseover', { ...mouseArgs(cx, cy, 1, view), relatedTarget: prevOver }));
          prevOver = over;
        }
        over.dispatchEvent(new PointerEvent('pointermove', pointerArgs(cx, cy, 1, view)));
        over.dispatchEvent(new MouseEvent('mousemove', mouseArgs(cx, cy, 1, view)));
        if (i < steps) await pause(16);
      }
    }

    const upEl = target || hit(endX, endY, source);
    upEl.dispatchEvent(new PointerEvent('pointerup', pointerArgs(endX, endY, 0, view)));
    upEl.dispatchEvent(new MouseEvent('mouseup', mouseArgs(endX, endY, 0, view)));

    if (rangeBefore !== undefined && source.value === rangeBefore && sr.width > 0) {
      const min = source.min === '' ? 0 : Number(source.min);
      const max = source.max === '' ? 100 : Number(source.max);
      const step = source.step && source.step !== 'any' ? Number(source.step) : 1;
      const ratio = clamp((endX - sr.left) / sr.width, 0, 1);
      const raw = min + ratio * (max - min);
      const snapped = step > 0 ? min + Math.round((raw - min) / step) * step : raw;
      setValue(source, String(clamp(snapped, min, max)));
    }
    return usedHtml5Drop
      ? 'Completed HTML5 drag and drop; verify the next observation.'
      : 'Completed mouse drag and drop; verify the next observation.';
  }
  const KEY_MAP = {
    Enter: ['Enter', 13], ' ': ['Space', 32], Escape: ['Escape', 27], Tab: ['Tab', 9],
    Backspace: ['Backspace', 8], Delete: ['Delete', 46],
    Shift: ['ShiftLeft', 16], Control: ['ControlLeft', 17], Alt: ['AltLeft', 18], Meta: ['MetaLeft', 91],
    PageUp: ['PageUp', 33], PageDown: ['PageDown', 34], End: ['End', 35], Home: ['Home', 36],
    ArrowLeft: ['ArrowLeft', 37], ArrowUp: ['ArrowUp', 38], ArrowRight: ['ArrowRight', 39], ArrowDown: ['ArrowDown', 40]
  };
  function normalizeKey(raw) {
    const k = String(raw || '').trim();
    if (/^(?:enter|return)$/i.test(k)) return 'Enter';
    if (/^esc(?:ape)?$/i.test(k)) return 'Escape';
    if (/^space(?:bar)?$/i.test(k) || k === ' ') return ' ';
    if (/^tab$/i.test(k)) return 'Tab';
    if (/^shift$/i.test(k)) return 'Shift';
    if (/^(?:ctrl|control)$/i.test(k)) return 'Control';
    if (/^(?:alt|option)$/i.test(k)) return 'Alt';
    if (/^(?:arrow)?up$/i.test(k)) return 'ArrowUp';
    if (/^(?:arrow)?down$/i.test(k)) return 'ArrowDown';
    if (/^(?:arrow)?left$/i.test(k)) return 'ArrowLeft';
    if (/^(?:arrow)?right$/i.test(k)) return 'ArrowRight';
    return k.length === 1 ? k.toLowerCase() : k;
  }
  function keyDescriptor(key, mods = {}) {
    const [mappedCode, mappedKeyCode] = KEY_MAP[key] || [
      key.length === 1 && /[a-z]/i.test(key) ? 'Key' + key.toUpperCase() : key,
      key.length === 1 ? key.toUpperCase().charCodeAt(0) : 0
    ];
    return {
      key, code: mappedCode, keyCode: mappedKeyCode, which: mappedKeyCode,
      bubbles: true, cancelable: true, composed: true, ...mods
    };
  }
  function keyboard(e, key) {
    const view = docWin(e);
    const fire = type => e.dispatchEvent(new KeyboardEvent(type, { ...keyDescriptor(key), view }));
    const keydown = fire('keydown');
    const keypress = keydown && fire('keypress');
    fire('keyup');
    return keypress;
  }
  function focusGameTarget(explicitTarget) {
    const doc = explicitTarget?.ownerDocument || document;
    const ae = doc.activeElement;
    if (!explicitTarget && ae && ae !== doc.body && ae.matches?.('button,a,summary,[role=button]')) {
      ae.blur?.();
    }
    const canvas = explicitTarget ||
      Array.from(doc.querySelectorAll('canvas')).filter(visible).sort((a, b) => {
        const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
        return (rb.width * rb.height) - (ra.width * ra.height);
      })[0] ||
      doc.activeElement || doc.body || doc.documentElement;
    canvas?.focus?.({ preventScroll: true });
    return canvas;
  }
  async function holdKeysLoop(targetNode, rawKeys, durationMs = 800) {
    const keys = String(rawKeys || '').split(/[+,]/).map(s => normalizeKey(s)).filter(Boolean);
    if (!keys.length) throw new Error('Specify at least one key to hold.');
    const duration = clamp(Number(durationMs) || 800, 100, 4000);
    const view = docWin(targetNode);
    const mods = {
      shiftKey: keys.includes('Shift'),
      ctrlKey: keys.includes('Control'),
      altKey: keys.includes('Alt'),
      metaKey: keys.includes('Meta')
    };
    const emit = (type, key, repeat = false) => {
      const evInit = { ...keyDescriptor(key, mods), view, repeat };
      targetNode.dispatchEvent(new KeyboardEvent(type, evInit));
      if (targetNode !== view && targetNode !== document) {
        view.dispatchEvent(new KeyboardEvent(type, evInit));
      }
    };
    try {
      for (const k of keys) emit('keydown', k, false);
      const started = Date.now();
      while (Date.now() - started < duration) {
        await new Promise(r => setTimeout(r, Math.min(60, Math.max(15, started + duration - Date.now()))));
        for (const k of keys) emit('keydown', k, true);
      }
    } finally {
      for (const k of [...keys].reverse()) emit('keyup', k, false);
    }
    return `Held keys [${keys.join('+')}] for ${duration}ms.`;
  }
  function setValue(e, value) {
    const view = docWin(e);
    const proto = e.localName === 'input' ? view.HTMLInputElement.prototype :
      e.localName === 'textarea' ? view.HTMLTextAreaElement.prototype : view.HTMLSelectElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(e, value);
    e.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertText', data: value }));
    e.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function matchesText(e, text) {
    if (!e.isContentEditable) return e.matches('input,textarea') && e.value === text;
    if (!e.children.length) return e.textContent === text;
    if (!text && e.innerHTML === '<br>') return true;
    return e.innerText === text || e.innerText.replace(/\u00a0/g, ' ') === text;
  }
  async function act(action, token, expected) {
    if (action.name === 'scroll') {
      const dy = action.y ?? 550;
      const dx = action.x ?? 0;
      if (action.id) {
        const container = target(action.id, token, expected);
        const beforeTop = container.scrollTop;
        const beforeLeft = container.scrollLeft;
        container.scrollBy({ top: dy, left: dx, behavior: 'instant' });
        if (container.scrollTop === beforeTop && container.scrollLeft === beforeLeft) {
          return 'Scroll boundary reached on the target container; no further content in that direction.';
        }
        return 'Scrolled the target container.';
      }
      const beforeX = scrollX;
      const beforeY = scrollY;
      window.scrollBy({ top: dy, left: dx, behavior: 'instant' });
      if (scrollX === beforeX && scrollY === beforeY) {
        const container = findScrollables(document)[0];
        if (container) {
          const beforeTop = container.scrollTop;
          const beforeLeft = container.scrollLeft;
          container.scrollBy({ top: dy, left: dx, behavior: 'instant' });
          if (container.scrollTop !== beforeTop || container.scrollLeft !== beforeLeft) {
            return 'Scrolled the embedded scrollable container.';
          }
        }
        return 'Page is not scrollable or already at the scroll boundary; all visible content is already in view.';
      }
      return 'Scrolled the page.';
    }
    if (action.name === 'click_xy') {
      const expected = pointReview;
      pointReview = undefined;
      if (expected?.token !== action.pointReviewToken || !expected || expected.url !== location.href ||
          expected.x !== action.x || expected.y !== action.y ||
          expected.element !== deepElementFromPoint(action.x, action.y) ||
          expected.label !== (name(expected.element) || expected.element.localName) || disabled(expected.element)) {
        throw new Error('The point changed after review.');
      }
      return clickAt(action.x, action.y, { button: action.button, doubleClick: action.double_click });
    }
    if (action.name === 'hover' && !action.id) {
      return hoverAt(null, action.x, action.y);
    }
    if (action.name === 'drag_and_drop' && !action.id) {
      return dragAndDrop(null, null, {
        sourceX: action.sourceX,
        sourceY: action.sourceY,
        targetX: action.targetX,
        targetY: action.targetY,
        offsetX: action.offsetX,
        offsetY: action.offsetY
      });
    }
    if ((action.name === 'press_key' || action.name === 'hold_keys' || action.name === 'approach_marker') && !action.id) {
      const node = focusGameTarget();
      if (action.cdpPrepareOnly) return { cdpReady: true };
      if (action.name === 'approach_marker') throw new Error('approach_marker requires Chrome Debugger enabled in Settings.');
      if (action.name === 'hold_keys') return holdKeysLoop(node, action.keys, action.duration_ms);
      const key = action.key === 'Return' ? 'Enter' : action.key;
      keyboard(node, key);
      return 'Dispatched global key event; check the next observation.';
    }
    const e = target(action.id, token, expected, action.questId, !!action.devin);
    if (action.questId) verifyQuest(e, action);
    e.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    const stickyBlocker = hitTestOcclusion(e);
    if (stickyBlocker) {
      const er = docRect(e);
      const br = stickyBlocker.rect;
      const vw = innerHeight;
      let dy = 0;
      if (br.top <= 160 && br.bottom > er.top) dy = -(br.bottom - er.top + 16);
      else if (br.bottom >= vw - 160 && br.top < er.bottom) dy = er.bottom - br.top + 16;
      if (dy) {
        let scrolled = false;
        for (let p = e.parentElement; p; p = p.parentElement) {
          const st = docWin(p).getComputedStyle(p);
          if (/(auto|scroll)/.test(st.overflowY) && p.scrollHeight > p.clientHeight + 2) {
            p.scrollBy({ top: dy, behavior: 'instant' });
            scrolled = true;
            break;
          }
        }
        if (!scrolled) docWin(e).scrollBy({ top: dy, behavior: 'instant' });
      }
    }
    if (action.cdpPrepareOnly) {
      if (action.name === 'click' && e.matches('input[type=file]')) throw new Error('Use upload_file with a user-provided attachment.');
      if (action.name === 'click' && e.form && e.type === 'submit') throw new Error('Use the reviewed submit form action.');
      if (action.name === 'press_key' || action.name === 'hold_keys') focusGameTarget(e);
      const dropTarget = action.name === 'drag_and_drop' && action.targetId
        ? target(action.targetId, token, action.targetExpected) : null;
      dropTarget?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
      return {
        cdpReady: true,
        rect: docRect(e),
        dropRect: dropTarget ? docRect(dropTarget) : undefined,
        blocker: action.name === 'click' ? hitTestOcclusion(e) : undefined
      };
    }
    if (action.name === 'hover') {
      return hoverAt(e);
    }
    if (action.name === 'place_pin' && action.questId && action.questKind === 'pin') {
      const rect = e.getBoundingClientRect();
      const x = rect.left + rect.width * action.x / 1000;
      const y = rect.top + rect.height * action.y / 1000;
      if (deepElementFromPoint(x, y, e.ownerDocument) !== e) throw new Error('The pin point is covered or outside the diagram.');
      const view = docWin(e);
      e.dispatchEvent(new PointerEvent('pointerdown', pointerArgs(x, y, 1, view)));
      e.dispatchEvent(new MouseEvent('mousedown', mouseArgs(x, y, 1, view)));
      e.dispatchEvent(new PointerEvent('pointerup', pointerArgs(x, y, 0, view)));
      e.dispatchEvent(new MouseEvent('mouseup', mouseArgs(x, y, 0, view)));
      e.dispatchEvent(new MouseEvent('click', mouseArgs(x, y, 0, view)));
      return 'Dispatched a pin placement on the question diagram.';
    }
    if (action.name === 'submit_form') {
      if (!e.form || e.type !== 'submit') throw new Error('Select the intended submit button.');
      if (!e.form.reportValidity()) throw new Error('The form has invalid fields.');
      e.click();
      return 'Submit button activated; verify a receipt or expected outcome before continuing.';
    }
    if (action.name === 'click') {
      if (action.devin) {
        const current = devinStep(targets);
        if (!current || current.id !== action.id || current.index !== action.devin.index ||
            current.total !== action.devin.total || current.kind !== action.devin.kind ||
            current.guide !== action.devin.guide) {
          throw new Error('The Learn Devin step changed before the click. Review the current screen.');
        }
        if (current.kind === 'highlight') {
          const r = e.getBoundingClientRect();
          const cx = r.left + r.width / 2;
          const cy = r.top + r.height / 2;
          const hit = deepElementFromPoint(cx, cy, document);
          const receiver = (hit && !hit.closest('.dl-tooltip,.dl-highlight,.dl-backdrop')) ? hit : e;
          const ev = new MouseEvent('click', {
            bubbles: true, cancelable: true, composed: true, view: window,
            clientX: cx, clientY: cy, button: 0, buttons: 1
          });
          receiver.dispatchEvent(ev);
          return 'Activated highlighted Learn Devin sandbox target.';
        }
        e.click();
        return 'Activated Learn Devin walkthrough control.';
      }
      if (e.matches('input[type=file]')) throw new Error('Use upload_file with a user-provided attachment.');
      if (e.form && e.type === 'submit') throw new Error('Use the reviewed submit form action.');
      const blocker = hitTestOcclusion(e);
      if (blocker && (action.questId || action.automatic)) throw new Error('The automatic click is covered by another element.');
      click(e);
      if (blocker) {
        return 'Dispatched click, though center point was covered by ' + blocker.tag +
          (blocker.role ? '[' + blocker.role + ']' : '') +
          (blocker.label ? ' "' + blocker.label + '"' : '') +
          '; if nothing changed, dismiss that overlay or use click_xy.';
      }
      return 'Dispatched click; check the next observation for the result.';
    }
    if (action.name === 'drag_and_drop') {
      const dropTarget = action.targetId ? target(action.targetId, token, action.targetExpected, action.questId) : null;
      if (action.questId && (!dropTarget || hitTestOcclusion(e) || hitTestOcclusion(dropTarget))) {
        throw new Error('The drag source or drop area is covered.');
      }
      return dragAndDrop(e, dropTarget, {
        pin: action.questId && action.pin,
        targetX: action.targetX,
        targetY: action.targetY,
        offsetX: action.offsetX,
        offsetY: action.offsetY
      });
    }
    if (action.name === 'patch_editor') {
      const editor = codeEditorRoot(e);
      if (!editor || !action.expected || action.expected.length > 4000 || action.text.length > 4000) {
        throw new Error('Select a supported editor and supply a bounded exact patch.');
      }
      const editorToken = crypto.randomUUID();
      editor.setAttribute('data-pp-editor', editorToken);
      return { needsMainWorldEditor: true, editorToken };
    }
    if (action.name === 'type') {
      if (e.matches('[readonly]')) throw new Error('The field is read-only.');
      const editor = codeEditorRoot(e);
      if (editor) {
        if (action.mainWorldBridge) {
          const editorToken = Array.from(crypto.getRandomValues(new Uint32Array(2))).join('-');
          editor.setAttribute('data-pp-editor', editorToken);
          return { needsMainWorldEditor: true, editorToken };
        }
        const cmContent = editor.querySelector('.cm-content[contenteditable]');
        if (cmContent) {
          cmContent.focus();
          const doc = cmContent.ownerDocument || document;
          const sel = docWin(cmContent).getSelection?.();
          let ok = false;
          try {
            if (sel) {
              const range = doc.createRange();
              range.selectNodeContents(cmContent);
              sel.removeAllRanges();
              sel.addRange(range);
              ok = doc.execCommand?.('insertText', false, action.text);
            }
          } catch { ok = false; }
          if (!ok) {
            cmContent.textContent = action.text;
            cmContent.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertText', data: action.text }));
          }
          return 'Updated code editor content.';
        }
        const inputarea = e.matches('textarea.inputarea,.ace_text-input') ? e : editor.querySelector('textarea.inputarea,.ace_text-input');
        if (inputarea) {
          inputarea.focus();
          const view = docWin(inputarea);
          for (const mod of [{ ctrlKey: true }, { metaKey: true }]) {
            inputarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', code: 'KeyA', keyCode: 65, which: 65, ...mod, view, bubbles: true, cancelable: true }));
          }
          let pasted = false;
          try {
            const dt = new DataTransfer();
            dt.setData('text/plain', action.text);
            const ev = new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt });
            inputarea.dispatchEvent(ev);
            pasted = ev.defaultPrevented;
          } catch { pasted = false; }
          if (!pasted) {
            try { (inputarea.ownerDocument || document).execCommand?.('insertText', false, action.text); } catch { /* ignore */ }
            if (codeEditorText(editor) !== clean(action.text, 400)) setValue(inputarea, action.text);
          }
          return 'Entered code in editor; verify editor text in next observation.';
        }
      }
      e.focus();
      if (e.isContentEditable) {
        const doc = e.ownerDocument || document;
        const sel = docWin(e).getSelection?.();
        let handledByPaste = false;
        let inserted = false;
        const selectAllContent = () => {
          if (!sel) return;
          const range = doc.createRange();
          range.selectNodeContents(e);
          sel.removeAllRanges();
          sel.addRange(range);
        };
        try {
          selectAllContent();
          const dt = new DataTransfer();
          dt.setData('text/plain', action.text);
          const ev = new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt });
          e.dispatchEvent(ev);
          handledByPaste = !!ev.defaultPrevented;
          inserted = handledByPaste || matchesText(e, action.text);
        } catch { inserted = false; }
        if (!inserted) {
          try {
            selectAllContent();
            inserted = doc.execCommand?.('insertText', false, action.text);
          } catch { inserted = false; }
        }
        if (!handledByPaste && (!inserted || !matchesText(e, action.text))) {
          e.textContent = action.text;
          e.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertText', data: action.text }));
        }
      } else if (e.matches('input[type=range],input[type=color]') || e.matches('textarea,input:not([type]),input:is([type=text],[type=search],[type=email],[type=url],[type=tel],[type=number],[type=date],[type=time],[type=datetime-local],[type=month],[type=week],[type=color])')) {
        setValue(e, action.text);
      } else throw new Error('Target is not a supported text field.');
      return 'Entered text.';
    }
    if (action.name === 'select') {
      if (e.localName !== 'select') {
        const options = [e, ...e.querySelectorAll('[role=option]')];
        for (const id of (e.getAttribute('aria-controls') || '').split(/\s+/).filter(Boolean)) {
          options.push(...(getElementByIdDeep(e, id)?.querySelectorAll('[role=option]') || []));
        }
        const matchOption = list => list.find(o => o.matches('[role=option],[role=menuitem]') && visible(o) && !disabled(o) &&
          (name(o) === action.value || o.getAttribute('data-value') === action.value));
        const option = matchOption(options);
        if (!option) throw new Error('Open the list first, then choose a visible option.');
        option.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
        click(option);
        return 'Clicked the matching custom option; verify its selected state.';
      }
      const option = Array.from(e.options).find(o => o.value === action.value || o.label === action.value);
      if (!option || option.disabled || option.closest('optgroup[disabled]')) throw new Error('Option not available.');
      setValue(e, option.value);
      return 'Selected option.';
    }
    if (action.name === 'check') {
      if (!e.matches('input[type=checkbox],input[type=radio],[role=checkbox],[role=radio],[role=switch],[role=menuitemcheckbox],[role=menuitemradio]')) {
        throw new Error('Target is not a checkbox, radio button or switch.');
      }
      const state = () => e.matches('input') ? e.checked : ariaState(e, 'checked');
      if (state() !== action.checked) click(e);
      if (state() !== action.checked) throw new Error('Checked state was not yet confirmed. Re-observe before retrying; try Space for keyboard-operated controls.');
      return 'Verified checked state.';
    }
    if (action.name === 'hold_keys') {
      return holdKeysLoop(focusGameTarget(e), action.keys, action.duration_ms);
    }
    if (action.name === 'press_key') {
      e.focus();
      const key = action.key === 'Return' ? 'Enter' : action.key;
      if (key === 'Enter' && e.form) throw new Error('Use the reviewed submit form action.');
      keyboard(e, key);
      return 'Sent synthetic key events; browser shortcuts may not execute.';
    }
    if (action.name === 'upload_file') {
      if (e.localName !== 'input' || e.type !== 'file') throw new Error('Target is not a file field.');
      const { filename, mime, data } = action.file;
      const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0));
      const transfer = new DataTransfer();
      transfer.items.add(new File([bytes], filename, { type: mime }));
      e.files = transfer.files;
      e.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      e.dispatchEvent(new Event('change', { bubbles: true }));
      return 'Attached the file. The site may upload it immediately.';
    }
    throw new Error('Unsupported page action.');
  }

  function seek(video, time) {
    if (!video.seeking && Math.abs(video.currentTime - time) < 0.08) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const finish = (error) => {
        clearTimeout(timer);
        video.removeEventListener('seeked', onSeek);
        error ? reject(error) : resolve();
      };
      const onSeek = () => finish();
      const timer = setTimeout(() => finish(new Error('Video seek timed out.')), 2800);
      video.addEventListener('seeked', onSeek, { once: true });
      try { video.currentTime = time; } catch (error) { finish(error); }
    });
  }
  const dataUrl = blob => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  async function sampleAudio(video) {
    if (!video.captureStream || !globalThis.MediaRecorder) throw new Error('Audio capture is unavailable.');
    const stream = video.captureStream();
    try {
      const audio = new MediaStream(stream.getAudioTracks());
      if (!audio.getAudioTracks().length) throw new Error('No capturable audio track.');
      const recorder = new MediaRecorder(audio);
      const chunks = [];
      await video.play();
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => { if (recorder.state !== 'inactive') recorder.stop(); }, 6500);
        recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
        recorder.onstop = () => { clearTimeout(timer); resolve(); };
        recorder.onerror = () => { clearTimeout(timer); reject(new Error('Audio recording failed.')); };
        try { recorder.start(); } catch (error) { clearTimeout(timer); reject(error); }
      });
      const blob = new Blob(chunks, { type: recorder.mimeType });
      if (!blob.size) throw new Error('The sample contained no audio.');
      return await dataUrl(blob);
    } finally {
      stream.getTracks().forEach(track => track.stop());
      video.pause();
    }
  }
  async function analyzeVideo(index, audio, token) {
    if (videoBusy) throw new Error('A video sample is already running.');
    const original = observedMedia[index - 1];
    const video = original?.player;
    const doc = video?.ownerDocument;
    if (token !== snapshot || (video && (!video.isConnected || video.currentSrc !== original.src ||
        (video.localName === 'audio' && !visible(video)) ||
        (doc !== document && (doc.defaultView?.frameElement?.contentDocument !== doc || !frameBounds(doc.defaultView.frameElement)))))) {
      throw new Error('The media player changed. Refresh the observation.');
    }
    const initial = video ? { time: video.currentTime, paused: video.paused, muted: video.muted } : null;
    const transcriptPanel = document.querySelector('ytd-transcript-renderer, ytd-engagement-panel-section-list-renderer[target-id*="transcript"]');
    const transcript = transcriptPanel && visible(transcriptPanel) ? clean(transcriptPanel.innerText, 13000) : '';
    if (!video && !transcript) throw new Error('No supported audio, video or open transcript found.');
    const audioOnly = video?.localName === 'audio';
    const result = { kind: audioOnly ? 'audio' : 'video', frames: [], captions: audioOnly ? '' : transcript, notes: [] };
    if (!video) return result;
    if (audioOnly && !audio) throw new Error('Enable short audio samples and request audio transcription for this player.');
    const tracks = Array.from(video.textTracks).filter(t => ['captions', 'subtitles'].includes(t.kind));
    const modes = tracks.map(t => t.mode);
    videoBusy = true;
    try {
      for (const track of tracks) if (track.mode === 'disabled') track.mode = 'hidden';
      video.pause();
      const times = audioOnly ? [] : Number.isFinite(video.duration) && video.duration > 1 && video.seekable.length ?
        [initial.time, ...[0.18, 0.48, 0.78].map(f => video.duration * f)] : [initial.time];
      const canvas = document.createElement('canvas');
      for (const time of [...new Set(times.map(t => Math.round(t * 10) / 10))]) {
        try {
          await seek(video, time);
          if (!video.videoWidth) throw new Error('No decoded video frame.');
          canvas.width = Math.min(720, video.videoWidth);
          canvas.height = Math.round(video.videoHeight * canvas.width / video.videoWidth);
          canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
          result.frames.push({ time: video.currentTime, image: canvas.toDataURL('image/jpeg', 0.7) });
        } catch (error) {
          result.notes.push(error.name === 'SecurityError' ? 'Canvas blocked by media origin; use current browser screenshot.' : error.message);
          if (error.name === 'SecurityError') {
            video.scrollIntoView({ block: 'nearest', behavior: 'instant' });
            break;
          }
        }
      }
      const cues = tracks.map(t => Array.from(t.cues || []).slice(0, 500)
        .map(c => '[' + c.startTime.toFixed(1) + 's] ' + clean(c.text, 250)).join('\n')).join('\n');
      result.captions = [result.captions, cues].filter(Boolean).join('\n').slice(0, 16000);
      if (audio) {
        try {
          await seek(video, initial.time);
          result.audio = await sampleAudio(video);
        } catch (error) { result.notes.push('Audio: ' + error.message); }
      }
      return result;
    } finally {
      tracks.forEach((t, i) => { t.mode = modes[i]; });
      video.muted = initial.muted;
      if (Math.abs(video.currentTime - initial.time) > 0.08) {
        try { await seek(video, initial.time); } catch { /* Player may have navigated. */ }
      }
      if (!initial.paused) video.play().catch(() => {});
      videoBusy = false;
    }
  }

  async function collectScrollList(id, token, expected) {
    const scroller = id ? target(id, token, expected) : document.scrollingElement;
    const doc = scroller?.ownerDocument;
    if (!scroller || (id && !findScrollables(doc).includes(scroller))) throw new Error('Choose a scrollable container from the current observation.');
    const x = scroller.scrollLeft;
    const y = scroller.scrollTop;
    const items = new Set();
    const rows = '[role=row],[role=listitem],tr,li,.ag-row,[data-row-index],article';
    let steps = 0;
    let reachedEnd = false;
    try {
      for (let i = 0; i <= 6; i++) {
        if (!scroller.isConnected) throw new Error('The scroll container changed.');
        const clip = id ? scroller.getBoundingClientRect() : { top: 0, bottom: docWin(scroller).innerHeight };
        const add = el => {
          if (items.size >= 100 || !visible(el) ||
              closestDeep(el, '[contenteditable],textarea,select,[role=textbox]') || el.querySelector('textarea,[contenteditable],[role=textbox]')) return;
          const rect = el.getBoundingClientRect();
          if (rect.bottom <= clip.top || rect.top >= clip.bottom) return;
          const item = clean(el.innerText || '', 120);
          if (item) items.add(item);
        };
        const matched = queryAllDeep(rows, scroller);
        if (matched.length) matched.forEach(add);
        else walkElements(scroller, el => {
          if (el.childElementCount === 0 && !el.matches('script,style,input,option') && el.innerText) add(el);
        }, 5000);
        const max = scroller.scrollHeight - scroller.clientHeight;
        reachedEnd = scroller.scrollTop >= max - 1;
        if (reachedEnd || items.size >= 100 || i === 6) break;
        const before = scroller.scrollTop;
        scroller.scrollTo({ top: Math.min(max, before + Math.max(1, scroller.clientHeight * 0.8)), behavior: 'instant' });
        steps++;
        await new Promise(resolve => setTimeout(resolve, 120));
        if (scroller.scrollTop <= before) break;
      }
      return { items: [...items], steps, startedAt: y, reachedEnd, itemLimitReached: items.size === 100 };
    } finally {
      scroller.scrollTo({ top: y, left: x, behavior: 'instant' });
    }
  }
  function deepInspect({ id, query, textOffset = 0, elementOffset = 0, collectScroll } = {}, token, expected) {
    if (collectScroll) return collectScrollList(id, token, expected);
    if (id) {
      const e = target(id, token, expected);
      const doc = e.ownerDocument || document;
      const ae = doc.activeElement;
      const activeElement = ae ? {
        tag: ae.localName,
        id: ae.id || undefined,
        label: name(ae) || undefined,
        isTarget: ae === e || containsDeep(e, ae)
      } : undefined;
      const occludedBy = hitTestOcclusion(e) || undefined;
      const boxModel = {
        scrollWidth: Math.round(e.scrollWidth),
        scrollHeight: Math.round(e.scrollHeight),
        clientWidth: Math.round(e.clientWidth),
        clientHeight: Math.round(e.clientHeight),
        scrollTop: Math.round(e.scrollTop),
        scrollLeft: Math.round(e.scrollLeft)
      };
      const style = docWin(e).getComputedStyle(e);
      const attrs = Object.fromEntries(['role', 'type', 'aria-expanded', 'aria-checked']
        .filter(key => e.hasAttribute(key)).map(key => [key, e.getAttribute(key)]));
      const editor = codeEditorRoot(e);
      if (editor) {
        const code = codeEditorText(editor, 8000) || '';
        const lines = code ? code.split('\n') : [];
        const q = query ? query.toLowerCase() : '';
        const matchingLines = q ? lines.map((line, idx) => ({ line: idx + 1, text: line }))
          .filter(item => item.text.toLowerCase().includes(q)).slice(0, 30) : undefined;
        return {
          ...descriptor(e),
          rect: docRect(e),
          boxModel,
          activeElement,
          occludedBy,
          attributes: attrs,
          lineCount: lines.length,
          code,
          matchingLines
        };
      }
      const childControls = findInteractive(e).slice(0, 20).map(c => ({
        tag: c.localName, type: c.type || c.getAttribute('role') || undefined, label: name(c)
      }));
      const q = query ? query.toLowerCase() : '';
      const queryMatches = [];
      if (q) {
        walkElements(e, el => {
          if (queryMatches.length >= 20 || !visible(el)) return;
          const t = clean(el.innerText || el.getAttribute('aria-label') || '', 200);
          if (t.toLowerCase().includes(q) || (el.id || '').toLowerCase().includes(q)) {
            queryMatches.push({ tag: el.localName, label: name(el), text: t, rect: docRect(el) });
          }
        }, 4000);
      }
      return {
        ...descriptor(e),
        rect: docRect(e),
        boxModel,
        activeElement,
        occludedBy,
        attributes: attrs,
        text: clean(e.innerText || e.textContent, 3000),
        computedStyle: {
          display: style.display, visibility: style.visibility, opacity: style.opacity,
          cursor: style.cursor, pointerEvents: style.pointerEvents, overflowY: style.overflowY, position: style.position
        },
        hasShadowRoot: !!shadowOf(e),
        shadowText: shadowOf(e) ? shadowVisibleText(shadowOf(e)) : undefined,
        childControls,
        queryMatches: q ? queryMatches : undefined
      };
    }
    const fullText = extractTextDeep(document, 80000, true);
    const allShown = findInteractive(document);
    const matches = [];
    if (query) {
      const q = query.toLowerCase();
      const searchDoc = doc => {
        walkElements(doc.body || doc.documentElement, el => {
          if (matches.length >= 25 || !visible(el)) return;
          const text = clean(el.innerText || el.getAttribute('aria-label') || el.getAttribute('title') || '', 240);
          const idAttr = el.id || '';
          const cls = typeof el.className === 'string' ? el.className : '';
          if (text.toLowerCase().includes(q) || idAttr.toLowerCase().includes(q) || cls.toLowerCase().includes(q) ||
              el.localName === q) {
            matches.push({
              tag: el.localName, label: name(el), text, rect: docRect(el),
              interactive: el.matches?.(selector) || pointerOnly(el)
            });
          }
        }, 12000);
      };
      searchDoc(document);
      for (const frameEl of frameCandidates) {
        try {
          if (frameEl.contentDocument?.documentElement && frameOffsets.has(frameEl.contentDocument)) {
            searchDoc(frameEl.contentDocument);
          }
        } catch { /* cross-origin */ }
      }
    }
    const ae = document.activeElement;
    const activeElement = ae ? {
      tag: ae.localName,
      id: ae.id || undefined,
      label: name(ae) || undefined
    } : undefined;
    return {
      url: location.href,
      title: document.title,
      activeElement,
      totalTextLength: fullText.length,
      textChunk: fullText.slice(textOffset, textOffset + 12000),
      totalInteractiveElements: allShown.length,
      extraElements: allShown.slice(elementOffset, elementOffset + 50).map(el => ({
        ...descriptor(el), rect: docRect(el), targetId: targets.indexOf(el) >= 0 ? targets.indexOf(el) + 1 : undefined
      })),
      scrollables: findScrollables(document).slice(0, 6).map(el => ({
        tag: el.localName, label: name(el), scrollTop: Math.round(el.scrollTop),
        scrollHeight: Math.round(el.scrollHeight), clientHeight: Math.round(el.clientHeight),
        targetId: targets.indexOf(el) >= 0 ? targets.indexOf(el) + 1 : undefined
      })),
      embeds: collectEmbeds(document),
      queryMatches: query ? matches : undefined
    };
  }

  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (sender.id !== chrome.runtime.id || message.channel !== 'page-pilot') return;
    Promise.resolve().then(() => {
      if (message.operation === 'observe') return observe();
      if (message.operation === 'timing_gauge') return timingGauge();
    if (message.operation === 'game_hud') {
      const hud = collectGameHud(document);
      if (hud && message.radar) hud.radar = canvasRadar();
      if (hud && Array.isArray(message.choices) && !hud.menuOpen) hud.choiceSelection = choiceSelection(message.choices);
      if (hud && message.dinner && !hud.menuOpen) hud.dinnerSelection = dinnerSelection();
      return hud || null;
    }
      if (message.operation === 'observe_fallback') return observeFallback(message.indices);
      if (message.operation === 'deep_inspect') return deepInspect(message.options, message.snapshot, message.expected);
      if (message.operation === 'field_state') {
        const e = target(message.id, message.snapshot, message.expected);
        if (message.name === 'type') return matchesText(e, message.text);
        if (message.name === 'select' && e.localName === 'select') {
          return [...e.selectedOptions].some(option => option.value === message.value || option.label === message.value);
        }
        return false;
      }
      if (message.operation === 'condition') {
        const { selector: rawCss, text, state } = message.options;
        if (!rawCss) return extractTextDeep(document, 80000, true).toLowerCase().includes((text || '').toLowerCase());
        let baseCss = rawCss.trim();
        let pseudoText = text || '';
        const pseudoMatch = baseCss.match(/^(.*?):(?:has-text|contains)\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)\s*$/i);
        if (pseudoMatch) {
          baseCss = pseudoMatch[1].trim() || '*';
          pseudoText = pseudoText || (pseudoMatch[2] ?? pseudoMatch[3] ?? pseudoMatch[4] ?? '').trim();
        }
        try {
          document.createElement('div').matches(baseCss);
        } catch {
          throw new Error('Invalid CSS selector in match. Use standard CSS selectors or outcome "text" for visible text.');
        }
        let matching = queryAllDeep(baseCss, document).filter(visible);
        if (pseudoText) {
          const needle = pseudoText.toLowerCase();
          matching = matching.filter(el => clean(el.innerText || name(el), 8000).toLowerCase().includes(needle));
        }
        if (state === 'gone') return matching.length === 0;
        if (state === 'enabled') return matching.length >= 1 && matching.some(el => !disabled(el));
        return matching.length > 0;
      }
      if (message.operation === 'review_point') return reviewPoint(message.x, message.y);
      if (message.operation === 'frame_layout') {
        if (window !== parent) parent.postMessage({ channel: 'page-pilot-frame-layout', token: message.token }, '*');
        return true;
      }
      if (message.operation === 'act') return act(message.action, message.snapshot, message.expected);
      if (message.operation === 'video') return analyzeVideo(message.index, message.audio, message.snapshot);
      if (message.operation === 'record') return record(message.token, message.stop);
      throw new Error('Unsupported operation.');
    }).then(value => reply({ value }), error => reply({ error: error.message, code: error.code }));
    return true;
  });
})();
