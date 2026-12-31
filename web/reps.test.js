// Run: node web/reps.test.js
const assert = require('assert');
const { createCounter } = require('./reps.js');
const lmFor = (deg, vis = 1) => { // both knees bent to `deg`
  const lm = Array.from({ length: 33 }, () => ({ x: 0, y: 0, visibility: vis }));
  const r = (deg * Math.PI) / 180;
  [[23, 25, 27], [24, 26, 28]].forEach(([a, b, c]) => {
    lm[b] = { x: 0.5, y: 0.5, visibility: vis };
    lm[a] = { x: 0.5, y: 0.3, visibility: vis };
    lm[c] = { x: 0.5 + 0.2 * Math.sin(r), y: 0.5 - 0.2 * Math.cos(r), visibility: vis };
  });
  return lm;
};
const run = (low, n, ms, vis) => {
  const c = createCounter('squat'); let t = 0;
  for (let i = 0; i < 10; i++) c.update(lmFor(175, vis), (t += 33), 1);
  for (let k = 0; k < n; k++) { const f = Math.round(ms / 33);
    for (let i = 0; i <= f; i++) c.update(lmFor(175 - (175 - low) * Math.sin((Math.PI * i) / f), vis), (t += 33), 1);
    for (let i = 0; i < 8; i++) c.update(lmFor(175, vis), (t += 33), 1); }
  return c.state;
};
let s = run(85, 5, 2500); assert.equal(s.reps, 5); assert.equal(s.form, 100); assert.equal(s.cue, 'Good rep');
s = run(115, 3, 2500); assert.equal(s.reps, 3); assert(s.form < 90); assert.equal(s.cue, 'Go deeper');
s = run(135, 3, 2500); assert.equal(s.reps, 0); assert.match(s.cue, /Not counted/);
s = run(80, 2, 800); assert.equal(s.reps, 2); assert.equal(s.cue, 'Slow it down');
s = run(85, 3, 2500, 0.1); assert.equal(s.reps, 0); assert.equal(s.visible, false);
const still = createCounter('squat'); for (let i = 0; i < 300; i++) still.update(lmFor(170 + (i % 3)), i * 33, 1);
assert.equal(still.state.reps, 0);
console.log('reps: all checks passed');
