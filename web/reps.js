// Rep counting from real pose landmarks. Pure logic: no DOM, no camera.
// Input is the 33-point BlazePose landmark list MediaPipe returns.
(function (root) {
  'use strict';

  // Joint triplets (angle is measured at the middle joint), left then right.
  var KNEE = [[23, 25, 27], [24, 26, 28]];
  var ELBOW = [[11, 13, 15], [12, 14, 16]];

  // bend: full-range bent angle. straight: locked-out angle. A rep is one
  // straight -> bent -> straight cycle.
  var EXERCISES = {
    squat: { label: 'Squat', target: 10, joints: KNEE, pick: 'avg', bend: 100, straight: 158, shallow: 'Go deeper' },
    pushup: { label: 'Push-up', target: 12, joints: ELBOW, pick: 'avg', bend: 100, straight: 152, shallow: 'Lower your chest further' },
    lunge: { label: 'Lunge', target: 10, joints: KNEE, pick: 'min', bend: 105, straight: 155, shallow: 'Drop your back knee lower' },
    press: { label: 'Overhead press', target: 8, joints: ELBOW, pick: 'avg', bend: 95, straight: 155, shallow: 'Bring the weight down to your shoulders' },
  };
  var MIN_VIS = 0.5;       // ignore joints the model is unsure about
  var PARTIAL = 25;        // degrees short of `bend` that still counts as a rep
  var FAST_MS = 900;       // quicker than this is rushed

  function angle(a, b, c) {
    var abx = a.x - b.x, aby = a.y - b.y, cbx = c.x - b.x, cby = c.y - b.y;
    var m = Math.hypot(abx, aby) * Math.hypot(cbx, cby);
    if (!m) return 180;
    return Math.acos(Math.max(-1, Math.min(1, (abx * cbx + aby * cby) / m))) * 180 / Math.PI;
  }

  // aspect = video width / height. Landmarks are normalised per axis, so x must
  // be scaled back or angles are distorted on non-square video.
  function jointAngle(ex, lm, aspect) {
    var vals = [];
    ex.joints.forEach(function (t) {
      var p = t.map(function (i) { return lm[i]; });
      if (p.every(function (q) { return q && (q.visibility == null || q.visibility >= MIN_VIS); })) {
        p = p.map(function (q) { return { x: q.x * aspect, y: q.y }; });
        vals.push(angle(p[0], p[1], p[2]));
      }
    });
    if (!vals.length) return null;
    if (ex.pick === 'min') return Math.min.apply(null, vals);
    return vals.reduce(function (s, v) { return s + v; }, 0) / vals.length;
  }

  function createCounter(id) {
    var ex = EXERCISES[id];
    var s = { reps: 0, phase: 'up', depth: 0, form: null, cue: '', visible: false };
    var smooth = null, armed = false, lowest = 180, startedAt = 0, scores = [];

    function update(lm, now, aspect) {
      var raw = lm ? jointAngle(ex, lm, aspect || 1) : null;
      s.visible = raw != null;
      if (raw == null) return s;
      smooth = smooth == null ? raw : smooth + (raw - smooth) * 0.5;
      s.depth = Math.max(0, Math.min(1, (ex.straight - smooth) / (ex.straight - ex.bend)));

      if (!armed) { armed = smooth > ex.straight; return s; } // start from a locked-out position
      if (s.phase === 'up') {
        if (smooth < ex.straight - 15) { s.phase = 'down'; lowest = smooth; startedAt = now; }
      } else {
        lowest = Math.min(lowest, smooth);
        if (smooth > ex.straight) {
          s.phase = 'up';
          if (lowest <= ex.bend + PARTIAL) {
            var short = Math.max(0, lowest - ex.bend);
            var fast = now - startedAt < FAST_MS;
            scores.push(Math.max(0, Math.round(100 - short * 2 - (fast ? 15 : 0))));
            s.reps += 1;
            s.form = Math.round(scores.reduce(function (a, b) { return a + b; }, 0) / scores.length);
            s.cue = short > 5 ? ex.shallow : fast ? 'Slow it down' : 'Good rep';
          } else {
            s.cue = 'Not counted. ' + ex.shallow;
          }
        }
      }
      return s;
    }
    return { state: s, update: update };
  }

  var api = { EXERCISES: EXERCISES, createCounter: createCounter, angle: angle };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MotionReps = api;
})(this);
