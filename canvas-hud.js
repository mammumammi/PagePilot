// Runs in the page's MAIN world. Records text drawn on visible 2D canvases so page.js can read game HUDs.
(() => {
  if (window.__pagePilotCanvasHud) return;
  Object.defineProperty(window, '__pagePilotCanvasHud', { value: true });
  const boards = new Map();
  let radar;
  // The minimap texture is translated by the player's position and rotated by the camera.
  const observed = new WeakSet();
  function watchMinimap(ctx) {
    if (observed.has(ctx)) return;
    observed.add(ctx);
    const { drawImage, moveTo } = ctx;
    let map;
    ctx.drawImage = function (...args) {
      const [, x, z, w, h] = args;
      if (args.length === 5 && w > 4000 && w === h) {
        const m = this.getTransform();
        map = { x: -x * 16384 / w - 8192, z: -z * 16384 / w - 8192,
          yaw: -Math.atan2(m.b, m.a), speed: (.56 - w / 16384) * 105, frame };
      }
      return drawImage.apply(this, args);
    };
    ctx.moveTo = function (x, y) {
      if (map?.frame === frame && x === 0 && y === -14) {
        const m = this.getTransform();
        radar = { ...map, yaw: map.yaw + Math.atan2(m.b, m.a), time: performance.now() };
        map = undefined;
      }
      return moveTo.apply(this, arguments);
    };
  }
  document.addEventListener('page-pilot-radar-request', () => {
    if (radar && frame - radar.frame < 3 && performance.now() - radar.time < 250) {
      document.dispatchEvent(new CustomEvent('page-pilot-radar', { detail: JSON.stringify(radar) }));
    }
  });
  let frame = 0;
  const tick = () => { frame++; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);

  const record = (ctx, value, x, y) => {
    const canvas = ctx.canvas;
    if (!canvas?.isConnected || ctx.globalAlpha < 0.15) return;
    if (canvas.id === 'hud') watchMinimap(ctx);
    const text = String(value).trim();
    if (!text) return;
    let board = boards.get(canvas);
    if (!board || board.frame !== frame) boards.set(canvas, board = { frame, items: [] });
    if (board.items.length >= 160) return;
    const m = ctx.getTransform();
    const width = ctx.measureText(text).width;
    const shift = ctx.textAlign === 'center' ? 0 : ['right', 'end'].includes(ctx.textAlign) ? -width / 2 : width / 2;
    const cx = x + shift;
    board.items.push({ text: text.slice(0, 160), x: m.a * cx + m.c * y + m.e, y: m.b * cx + m.d * y + m.f });
  };
  for (const method of ['fillText', 'strokeText']) {
    const original = CanvasRenderingContext2D.prototype[method];
    CanvasRenderingContext2D.prototype[method] = function (...args) {
      if (method === 'fillText') { try { record(this, args[0], args[1], args[2]); } catch { /* never break the page */ } }
      return original.apply(this, args);
    };
  }
  document.addEventListener('page-pilot-canvas-request', () => {
    const items = [];
    for (const [canvas, board] of boards) {
      if (!canvas.isConnected) { boards.delete(canvas); continue; }
      if (frame - board.frame > 30) continue;
      const r = canvas.getBoundingClientRect();
      if (r.width < 240 || r.height < 180 || getComputedStyle(canvas).visibility === 'hidden') continue;
      for (const item of board.items) {
        items.push({ text: item.text, x: r.left + item.x * r.width / canvas.width, y: r.top + item.y * r.height / canvas.height });
      }
    }
    document.dispatchEvent(new CustomEvent('page-pilot-canvas-text', { detail: JSON.stringify(items) }));
  });
})();
