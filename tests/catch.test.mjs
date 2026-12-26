import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const W = vm.runInNewContext(fs.readFileSync(new URL('../catch.js', import.meta.url), 'utf8') + ';WeightCatch');
test('a green ring cut by a red ring counts once, and separate rings stay separate', () => {
  const green = [{x:.265,width:.079,n:9},{x:.357,width:.048,n:9},{x:.504,width:.142,n:9}];
  const joined = W.join(green, [{x:.371,width:.125,n:9}]);
  assert.equal(joined.length, 2);
  assert.ok(Math.abs(joined[0].x - .303) < .005);
});
test('tracks the cart plate rather than green ring pixels in the same image rows', () => {
  const w = 480, h = 77, data = new Uint8ClampedArray(w * h * 4).fill(90);
  const fill = (left, right, top, bottom, color) => {
    for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) {
      data.set(color, (w * y + x) * 4);
    }
  };
  assert.equal(W.see(data, w, h).cart, null);
  fill(220, 230, 17, 42, [90, 190, 145]);
  fill(310, 362, 14, 29, [12, 20, 23]);
  assert.equal(W.see(data, w, h).cart, null);
  fill(319, 351, 19, 23, [45, 115, 100]);
  assert.equal(W.see(data, w, h).cart, 335.5 / 480);
});
test('steers to a safe ring, stops under it, and dodges a red ring', () => {
  assert.equal(W.steer({cart:.5,good:[{x:.64}],bad:[]}, {}, 0)[0], 'D');
  assert.equal(W.steer({cart:.5,good:[{x:.51}],bad:[]}, {}, 0).length, 0);
  assert.equal(W.steer({cart:.5,good:[],bad:[{x:.53}]}, {}, 0)[0], 'A');
  assert.equal(W.steer({cart:null,good:[],bad:[]}, {}, 0).length, 0);
});
test('holds the original center through a split or briefly obscured ring', () => {
  const memory = {};
  const wide = { x: .5, width: .15 }, split = { x: .545, width: .05 }, next = { x: .65, width: .15 };
  assert.deepEqual([...W.steer({ cart: .5, good: [wide], bad: [] }, memory, 0)], []);
  assert.deepEqual([...W.steer({ cart: .5, good: [split, next], bad: [] }, memory, 100)], []);
  assert.deepEqual([...W.steer({ cart: .5, good: [], bad: [] }, memory, 200)], []);
  assert.deepEqual([...W.steer({ cart: .5, good: [next], bad: [] }, memory, 300)], ['D']);
});
test('does not steer across a briefly obscured red ring when a safe path is available', () => {
  const memory = {};
  const good = [{ x: .39, width: .15 }, { x: .59, width: .15 }];
  assert.deepEqual([...W.steer({ cart: .52, good: [], bad: [{ x: .55 }] }, memory, 0)], ['A']);
  assert.deepEqual([...W.steer({ cart: .52, good, bad: [] }, memory, 100)], ['A']);
  assert.deepEqual([...W.steer({ cart: .52, good, bad: [] }, {}, 300)], ['D']);
});
