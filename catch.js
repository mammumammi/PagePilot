// Mission 6 falling weights, played from rendered pixels only. No game state is read or changed.
const WeightCatch = (() => {
  const top = .68, height = .32, width = 480;
  const isGreen = (r, g, b) => g > 130 && g - r > 22 && g - b > 4 && b > r;
  const isRed = (r, g, b) => r > 150 && r - g > 60 && r - b > 50;
  function cartCenter(data, w, h) {
    const dark = (x, from, to) => {
      let count = 0;
      for (let y = Math.floor(h * from); y < Math.floor(h * to); y++) {
        const i = (w * y + x) * 4;
        if (Math.max(data[i], data[i + 1], data[i + 2]) < 56) count++;
      }
      return count >= Math.max(1, h * .02);
    };
    // The cart's lettering sits inside a dark plate; green pixels alone also match ring edges.
    const plates = [];
    let plate;
    for (let x = Math.floor(w * .18); x < Math.floor(w * .97); x++) {
      if (!dark(x, .19, .24) || !dark(x, .32, .37)) continue;
      if (!plate || x - plate.right > w * .012) plates.push(plate = { left: x, right: x });
      plate.right = x;
    }
    let center = null, best = Math.max(3, w * h * .0002);
    for (const { left, right } of plates) {
      if (right - left < h * .48 || right - left > h * .94) continue;
      let letters = 0;
      for (let y = Math.floor(h * .23); y < Math.floor(h * .32); y++) {
        for (let x = left; x <= right; x++) {
          const i = (w * y + x) * 4;
          const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
          if (g > 75 && g - r > 14 && g - b > 4 && b - r > 4) letters++;
        }
      }
      if (letters <= best) continue;
      best = letters;
      center = (left + right) / (2 * w);
    }
    return center;
  }
  // Groups matching pixels into blobs, bridging small gaps where the cart hides part of a ring.
  function blobs(data, w, h, test, y0, y1) {
    const columns = new Array(w).fill(0);
    const low = new Array(w).fill(h), high = new Array(w).fill(0);
    for (let y = Math.floor(h * y0); y < Math.floor(h * y1); y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (!test(data[i], data[i + 1], data[i + 2])) continue;
      columns[x]++; low[x] = Math.min(low[x], y); high[x] = Math.max(high[x], y);
    }
    const found = [];
    let item;
    for (let x = 0; x < w; x++) {
      if (!columns[x]) continue;
      if (!item || x - item.right > w * .012) found.push(item = { left: x, right: x, n: 0, y0: h, y1: 0 });
      item.right = x; item.n += columns[x];
      item.y0 = Math.min(item.y0, low[x]); item.y1 = Math.max(item.y1, high[x]);
    }
    return found.map(b => ({ x: (b.left + b.right) / 2 / w, width: (b.right - b.left) / w, n: b.n,
      y0: b.y0 / h, y1: b.y1 / h }));
  }
  // A red ring drawn over a green one (or the reverse) cuts it in two. Rejoin halves no wider than a whole ring.
  function join(parts, others) {
    const out = [];
    const whole = Math.max(0, ...others.map(b => b.width)) * 1.35;
    for (const part of parts) {
      const last = out.at(-1);
      if (last) {
        const left = last.x - last.width / 2, right = part.x + part.width / 2;
        const crossed = others.some(b => b.x + b.width / 2 > last.x + last.width / 2 - .01 && b.x - b.width / 2 < part.x - part.width / 2 + .01);
        if (crossed && right - left <= whole) {
          Object.assign(last, { x: (left + right) / 2, width: right - left, n: last.n + part.n });
          continue;
        }
      }
      out.push({ ...part });
    }
    return out;
  }
  function see(data, w, h) {
    const cart = cartCenter(data, w, h);
    const parts = test => blobs(data, w, h, test, .4, .99).filter(b => b.width > .01 && b.x > .2);
    const ring = b => b.width > .035 && b.width < .3;
    const green = parts(isGreen), red = parts(isRed);
    return { cart, good: join(green, red).filter(ring), bad: join(red, green).filter(ring) };
  }
  async function capture(run, viewport) {
    const [w, h] = viewport;
    const shot = await cdpSend(run, 'Page.captureScreenshot', { format: 'jpeg', quality: 70, optimizeForSpeed: true,
      clip: { x: 0, y: h * top, width: w, height: h * height, scale: width / w } });
    const bitmap = await createImageBitmap(await (await fetch(`data:image/jpeg;base64,${shot.data}`)).blob());
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    return { ...see(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height), jpeg: shot.data };
  }
  // Keep one target until its ring lands. Among rings on screen, take the closest one clear of a red ring.
  function steer(view, memory, now) {
    if (view.cart === null) return [];
    const speed = memory.cart === undefined ? 0 : (view.cart - memory.cart) * 1000 / Math.max(now - memory.time, 1);
    memory.cart = view.cart; memory.time = now;
    const bad = view.bad.map(b => ({ x: b.x, seen: now }));
    for (const b of memory.bad || []) {
      if (now - b.seen <= 200 && !view.bad.some(r => Math.abs(r.x - b.x) < .05)) bad.push(b);
    }
    memory.bad = bad;
    const safeAt = x => !bad.some(b => Math.abs(b.x - x) < .05);
    const safe = view.good.filter(g => safeAt(g.x));
    const width = g => g.width ?? .12;
    let target = memory.target;
    const matching = target && safe.reduce((nearest, g) => Math.abs(g.x - target.x) <
      Math.min(.055, nearest ? Math.abs(nearest.x - target.x) : Infinity) ? g : nearest, undefined);
    if (target && safeAt(target.x) && matching) {
      target = { x: width(matching) >= .105 ? target.x + (matching.x - target.x) * .45 : target.x, seen: now };
    } else if (!target || !safeAt(target.x) || now - target.seen > 160 || safe.some(g => width(g) >= .105)) {
      const cost = g => Math.abs(g.x - view.cart) + (width(g) < .105 ? .12 : 0) +
        (bad.some(b => (b.x - view.cart) * (b.x - g.x) < 0) ? .12 : 0);
      const candidate = safe.sort((a, b) => cost(a) - cost(b))[0];
      target = candidate && { x: candidate.x, seen: now };
    }
    memory.target = target;
    const ahead = view.cart + Math.max(-.5, Math.min(.5, speed)) * .07;
    if (target) return Math.abs(target.x - ahead) < .02 ? [] : [target.x > ahead ? 'D' : 'A'];
    const danger = bad.find(b => Math.abs(b.x - ahead) < .055);
    return danger ? [danger.x > ahead ? 'A' : 'D'] : [];
  }
  const active = hud => /Catch 15T of weights/.test((hud?.hudLines || []).join(' '));
  const loaded = hud => Number((hud?.hudLines || []).join(' ').match(/(\d+) \/ 15T/)?.[1] ?? NaN);
  // Returns 'cleared' when the HUD moves on, or 'stuck' so the caller can ask the AI for help.
  async function play(run, viewport, trace) {
    const memory = {}, end = Date.now() + 50000;
    let held, best = 0, lastGain = Date.now(), started = false;
    const hold = async key => {
      if (held === key) return;
      if (held) await cdpKeyEdge(run, held, false);
      held = key;
      if (key) await cdpKeyEdge(run, key, true);
    };
    try {
      while (Date.now() < end) {
        live(run);
        const hud = await page(run, 'game_hud');
        const text = (hud?.hudLines || []).join(' ');
        if (hud?.menuOpen || /MISSION FAILED/.test(text)) return 'stuck';
        if (!active(hud)) {
          if (!started) return 'stuck';
          return /tests passed|Sneak to the photo/.test(text) ? 'cleared' : 'stuck';
        }
        started = true;
        const n = loaded(hud);
        if (n > best) { best = n; lastGain = Date.now(); }
        if (Date.now() - lastGain > 9000) return 'stuck';
        const view = await capture(run, viewport);
        const keys = steer(view, memory, Date.now());
        await hold(keys[0]);
        trace?.({ n, feedback: text.match(/NaN! It knocked off your top weight|That was a NaN|Missed/)?.[0], keys, ...view });
      }
      return 'stuck';
    } finally { if (held) await cdpKeyEdge(run, held, false).catch(() => {}); }
  }
  return { blobs, join, see, capture, steer, play, active };
})();
