import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const source = readFileSync(new URL('../canvas-hud.js', import.meta.url), 'utf8');

test('radar attaches to late and replacement HUD canvases and rejects stale samples', () => {
  let tick, now = 0;
  class Context {
    canvas = { id: 'hud', isConnected: true };
    globalAlpha = 1;
    getTransform() { return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }; }
    measureText() { return { width: 1 }; }
    fillText() {}
    moveTo() {}
    drawImage() {}
  }
  const document = new EventTarget();
  const scope = { window: {}, document, CanvasRenderingContext2D: Context, CustomEvent,
    requestAnimationFrame(callback) { tick = callback; }, performance: { now: () => now } };
  runInNewContext(source, scope);
  runInNewContext(source, scope);
  const read = () => {
    let sample;
    const receive = event => { sample = JSON.parse(event.detail); };
    document.addEventListener('page-pilot-radar', receive);
    document.dispatchEvent(new Event('page-pilot-radar-request'));
    document.removeEventListener('page-pilot-radar', receive);
    return sample;
  };
  for (const x of [20, 100]) {
    const ctx = new Context();
    ctx.fillText('N', 0, 0);
    ctx.drawImage({}, -(8192+x)/2, -4096, 8192, 8192);
    assert.equal(read(), undefined);
    ctx.moveTo(0, -14);
    assert.equal(read().x, x);
    if (x === 20) { tick(); tick(); tick(); } else now += 300;
    assert.equal(read(), undefined);
  }
});
