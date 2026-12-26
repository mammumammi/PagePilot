const Frames = (() => {
  const pending = new Map();

  function send(tabId, frame, operation, fields = {}) {
    return chrome.tabs.sendMessage(tabId, { channel: 'page-pilot', operation, ...fields },
      frame.documentId ? { documentId: frame.documentId } : { frameId: frame.frameId });
  }
  chrome.runtime.onMessage.addListener((message, sender) => {
    if (message.channel !== 'page-pilot-frame' || sender.id !== chrome.runtime.id) return;
    const ticket = pending.get(message.token);
    if (!ticket || ticket.tabId !== sender.tab?.id || ticket.parentFrameId !== sender.frameId) return;
    ticket.finish(message.bounds);
  });
  function measure(tabId, frame) {
    return new Promise(resolve => {
      const token = crypto.randomUUID();
      let done = false;
      const finish = bounds => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        pending.delete(token);
        resolve(bounds);
      };
      const timer = setTimeout(() => finish(null), 500);
      pending.set(token, { tabId, parentFrameId: frame.parentFrameId, finish });
      send(tabId, frame, 'frame_layout', { token }).catch(async error => {
        if (done || !error?.message?.includes('Receiving end does not exist')) {
          finish(null);
          return;
        }
        try {
          const target = frame.documentId ? { tabId, documentIds: [frame.documentId] } : { tabId, frameIds: [frame.frameId] };
          await chrome.scripting.executeScript({ target, files: ['page.js'] });
          if (!done) await send(tabId, frame, 'frame_layout', { token });
        } catch {
          finish(null);
        }
      });
    });
  }
  function intersects(a, b) {
    const left = Math.max(a.x, b.x);
    const top = Math.max(a.y, b.y);
    return {
      x: left, y: top,
      width: Math.max(0, Math.min(a.x + a.width, b.x + b.width) - left),
      height: Math.max(0, Math.min(a.y + a.height, b.y + b.height) - top)
    };
  }
  const nonempty = rect => rect.width > 0 && rect.height > 0;
  function project(parent, rect) {
    return { x: parent.x + rect.x * parent.sx, y: parent.y + rect.y * parent.sy,
      width: rect.width * parent.sx, height: rect.height * parent.sy };
  }
  function rounded(rect) {
    return Object.fromEntries(Object.entries(rect).map(([key, value]) => [key, Math.round(value)]));
  }
  async function observe(tabId, root, origin, embedOrigins = []) {
    const all = await chrome.webNavigation.getAllFrames({ tabId }) || [];
    const main = all.find(frame => frame.frameId === 0);
    if (!main || main.url !== root.url) throw new Error('The top frame changed while observing.');
    const children = all.filter(frame => frame.frameId !== 0 && frame.documentLifecycle === 'active' && !frame.errorOccurred);
    const sameOriginFrame = frame => {
      if (frame.url === 'about:srcdoc' && frame.parentFrameId === 0) return true;
      try { const from = new URL(frame.url).origin; return from === origin || embedOrigins.includes(from); } catch { return false; }
    };
    const enrolled = children.filter(sameOriginFrame);
    await Promise.allSettled(enrolled.map(frame => chrome.scripting.executeScript({
      target: { tabId, documentIds: [frame.documentId] }, files: ['page.js']
    })));
    const measurements = new Map(await Promise.all(enrolled.map(async frame => [frame.frameId, await measure(tabId, frame)])));
    const viewport = { x: 0, y: 0, width: root.viewport[0], height: root.viewport[1] };
    const layouts = new Map([[0, { ...viewport, clip: viewport, sx: 1, sy: 1, depth: 0 }]]);
    const frameMap = new Map(all.map(frame => [frame.frameId, frame]));
    function layout(id) {
      if (layouts.has(id)) return layouts.get(id);
      const bounds = measurements.get(id);
      if (!bounds) return null;
      const parent = layout(frameMap.get(id)?.parentFrameId);
      if (!parent) return null;
      const rect = project(parent, bounds);
      const result = {
        ...rect, clip: intersects(parent.clip, rect),
        sx: parent.sx * bounds.sx, sy: parent.sy * bounds.sy, depth: parent.depth + 1
      };
      layouts.set(id, result);
      return result;
    }
    const visible = children.filter(frame => {
      const area = layout(frame.frameId);
      return !!(area && nonempty(area.clip) && sameOriginFrame(frame));
    }).slice(0, 6);
    const details = await Promise.all(visible.map(async frame => {
      try {
        const response = await send(tabId, frame, 'observe');
        return response?.value && { frame, data: response.value, layout: layout(frame.frameId) };
      } catch { return null; }
    }));

    const routing = {};
    const elements = [];
    const embeds = [];
    const videos = [];
    const frames = [];
    const received = [{ frame: main, data: root, layout: layouts.get(0) }, ...details.filter(Boolean)];
    for (const { frame, data, layout: area } of received) {
      const { frameId, parentFrameId, documentId } = frame;
      routing[frameId] = {
        frameId, documentId, snapshot: data.snapshot, url: data.url,
        quests: data.quest || [], devin: data.devin,
        layout: { x: area.x, y: area.y, sx: area.sx, sy: area.sy, clip: area.clip, depth: area.depth }
      };
      for (const { rect, id, ...element } of data.elements) {
        const projected = project(area, rect);
        elements.push({ id: frameId + ':' + id, frameId, ...element, rect: rounded(projected),
          inViewport: nonempty(intersects(area.clip, projected)) });
      }
      for (const { rect, ...embed } of data.embeds || []) {
        const projected = project(area, rect);
        embeds.push({ frameId, ...embed, rect: rounded(projected),
          inViewport: nonempty(intersects(area.clip, projected)) });
      }
      for (const { index, ...video } of data.videos) {
        videos.push({ index: videos.length + 1, frameId, localIndex: index, ...video });
      }
      const scrollables = data.scrollables?.map(item => ({ ...item, targetId: frameId + ':' + item.targetId }));
      if (frameId === 0) {
        root.scrollables = scrollables;
        if (root.devinPage) {
          const qualify = v => {
            if (Array.isArray(v)) return v.map(qualify);
            if (!v || typeof v !== 'object') return v;
            return Object.fromEntries(Object.entries(v).map(([k, val]) => [
              k,
              k.endsWith('TargetId') && typeof val === 'number' ? `0:${val}` :
                k === 'targetId' && typeof val === 'number' ? `0:${val}` : qualify(val)
            ]));
          };
          root.devinPage = qualify(root.devinPage);
        }
      }
      else frames.push({
        scrollables,
        frameId, parentFrameId, url: data.url, title: data.title, text: data.text.slice(0, 8000),
        outline: data.outline.slice(0, 12), tables: data.tables.slice(0, 3), images: data.images.slice(0, 10),
        rect: rounded({ x: area.x, y: area.y, width: area.width, height: area.height }),
        inViewport: nonempty(area.clip), scroll: data.scroll, totalElements: data.totalElements
      });
    }
    for (const { frame, data, layout: area } of received) {
      const candidates = data.frameCandidates || [];
      if (!candidates.length) continue;
      const childrenOfParent = received.filter(item => item.frame.parentFrameId === frame.frameId);
      const unmatched = candidates.filter(candidate => {
        const projected = project(area, candidate.rect);
        return !childrenOfParent.some(child =>
          Math.abs(child.layout.x - projected.x) <= 8 &&
          Math.abs(child.layout.y - projected.y) <= 8 &&
          Math.abs(child.layout.width - projected.width) <= 12 &&
          Math.abs(child.layout.height - projected.height) <= 12
        );
      });
      if (!unmatched.length) continue;
      const sameOriginIndices = unmatched.filter(c => c.sameOrigin).slice(0, 4).map(c => c.index);
      const recovered = new Set();
      if (sameOriginIndices.length) {
        try {
          const resp = await send(tabId, frame, 'observe_fallback', { indices: sameOriginIndices });
          for (const sub of resp?.value || []) {
            recovered.add(sub.index);
            for (const quest of sub.quest || []) routing[frame.frameId].quests.push({ ...quest, fallback: true, fallbackIndex: sub.index });
            const subProjected = project(area, sub.rect);
            const subClip = intersects(area.clip, subProjected);
            if (nonempty(subClip)) {
              for (const { index, ...video } of sub.videos) {
                videos.push({ index: videos.length + 1, frameId: frame.frameId, localIndex: index, ...video });
              }
            }
            for (const { rect, id, ...element } of sub.elements) {
              const projected = project(area, rect);
              elements.push({ id: frame.frameId + ':' + id, frameId: frame.frameId, ...element, fallbackFrame: true, rect: rounded(projected),
                inViewport: nonempty(intersects(subClip, projected)) });
            }
            for (const { rect, ...embed } of sub.embeds || []) {
              const projected = project(area, rect);
              embeds.push({ frameId: frame.frameId, ...embed, rect: rounded(projected),
                inViewport: nonempty(intersects(subClip, projected)) });
            }
            frames.push({
              frameId: frame.frameId, parentFrameId: frame.frameId, url: sub.url, title: sub.title,
              text: sub.text, outline: sub.outline, tables: sub.tables, images: sub.images,
              rect: rounded(subProjected), inViewport: nonempty(subClip), scroll: sub.scroll,
              totalElements: sub.totalElements, sameOriginFallback: true
            });
          }
        } catch { /* Fall through to unreachable embed reporting. */ }
      }
      for (const candidate of unmatched) {
        if (recovered.has(candidate.index)) continue;
        const projected = project(area, candidate.rect);
        embeds.push({
          frameId: frame.frameId, tag: candidate.tag, label: candidate.label,
          origin: candidate.origin, url: candidate.url, crossOrigin: candidate.crossOrigin, note: candidate.note,
          accessible: false, rect: rounded(projected),
          inViewport: nonempty(intersects(area.clip, projected))
        });
      }
    }
    const { snapshot, frameCandidates: _ignored, quest: _quest, ...page } = root;
    return { ...page, elements, embeds, videos, frames, routing, visibleFrameCount: visible.length };
  }
  function frameAtPoint(routing, x, y) {
    let best = routing[0];
    for (const candidate of Object.values(routing)) {
      const clip = candidate?.layout?.clip;
      if (!clip) continue;
      if (x >= clip.x && x <= clip.x + clip.width && y >= clip.y && y <= clip.y + clip.height) {
        if (!best || (candidate.layout.depth ?? 0) >= (best.layout?.depth ?? 0)) best = candidate;
      }
    }
    return best;
  }
  async function isVisible(tabId, target) {
    const frames = await chrome.webNavigation.getAllFrames({ tabId }) || [];
    const byId = new Map(frames.map(frame => [frame.frameId, frame]));
    let current = byId.get(target.frameId);
    if (!current || current.documentId !== target.documentId) return false;
    const chain = [];
    while (current.frameId !== 0) {
      chain.push(current);
      current = byId.get(current.parentFrameId);
      if (!current) return false;
    }
    return (await Promise.all(chain.map(frame => measure(tabId, frame)))).every(Boolean);
  }
  return { observe, send, isVisible, frameAtPoint };
})();
