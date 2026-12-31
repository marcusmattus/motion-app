// Motion web app: Stripe paywall, camera purchase, and the in-browser coach.
(function () {
  'use strict';

  var cfg = window.MOTION_CONFIG || {};
  var endpoint = (cfg.checkoutEndpoint || '').trim();
  var isLocal = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  var STORE_KEY = 'motion.pro';

  var $ = function (id) { return document.getElementById(id); };

  // ---------- toast ----------
  var toastTimer;
  function toast(msg) {
    var el = $('toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 6000);
  }

  // ---------- Pro state ----------
  // The browser only remembers a Checkout session id. Whether that session
  // still maps to an active subscription is re-checked with the backend on
  // every load, so a cancelled plan stops unlocking.
  function readPro() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (e) { return null; }
  }
  function writePro(v) {
    try {
      if (v) localStorage.setItem(STORE_KEY, JSON.stringify(v));
      else localStorage.removeItem(STORE_KEY);
    } catch (e) { /* storage unavailable: Pro lasts for this page view only */ }
  }
  var pro = false;
  function setPro(on) {
    pro = on;
    $('lock').hidden = on;
    $('sign-out').hidden = !on;
    $('nav-cta').textContent = on ? 'Pro active' : 'Get Pro';
    $('buy-pro').textContent = on ? 'Pro is active on this browser' : 'Start 7-day free trial';
    $('buy-pro').disabled = on;
    if (!on) stopSet();
  }

  function api(body) {
    return fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok || data.error) throw new Error(data.error || ('Request failed (' + res.status + ')'));
        return data;
      });
    });
  }

  // ---------- checkout ----------
  function startCheckout(product, btn, statusEl) {
    statusEl.textContent = '';
    statusEl.className = 'status';
    if (!endpoint) {
      if (isLocal && product !== 'camera') {
        writePro({ demo: true });
        setPro(true);
        toast('Demo unlock: checkout is not connected, so Pro was unlocked locally.');
      } else {
        statusEl.textContent = 'Checkout is not connected yet. Please check back soon.';
      }
      return;
    }
    var label = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Opening secure checkout…';
    api({ action: 'create_checkout_session', product: product, email: $('email').value.trim() || null })
      .then(function (data) {
        if (!data.url) throw new Error('Checkout did not return a link.');
        location.assign(data.url);
      })
      .catch(function (err) {
        btn.disabled = false;
        btn.textContent = label;
        statusEl.textContent = 'Could not start checkout: ' + err.message;
      });
  }

  function handleReturn() {
    var params = new URLSearchParams(location.search);
    var state = params.get('checkout');
    var sessionId = params.get('session_id');
    if (!state) return Promise.resolve();
    history.replaceState(null, '', location.pathname + location.hash);
    if (state === 'cancelled') { toast('Checkout cancelled. Nothing was charged.'); return Promise.resolve(); }
    if (state !== 'success' || !sessionId || !endpoint) return Promise.resolve();
    return api({ action: 'verify_session', sessionId: sessionId }).then(function (r) {
      if (!r.paid) { toast('We could not confirm that payment. If you were charged, contact support.'); return; }
      if (r.product === 'camera') {
        var s = $('camera-status');
        s.className = 'status ok';
        s.textContent = 'Order confirmed' + (r.email ? ' for ' + r.email : '') + '.';
        toast('Thanks! Your camera order is confirmed.');
        location.hash = '#camera';
      } else {
        writePro({ sessionId: sessionId });
        setPro(true);
        toast('Welcome to Motion Pro. The coach is unlocked.');
        location.hash = '#coach';
      }
    }).catch(function (err) { toast('Could not confirm checkout: ' + err.message); });
  }

  function restorePro() {
    var saved = readPro();
    if (!saved) return;
    if (saved.demo) { if (isLocal && !endpoint) setPro(true); else writePro(null); return; }
    if (!endpoint || !saved.sessionId) return;
    api({ action: 'verify_session', sessionId: saved.sessionId }).then(function (r) {
      if (r.paid && r.active) setPro(true);
      else writePro(null);
    }).catch(function () { /* offline: stay locked rather than guess */ });
  }

  // ---------- pricing UI ----------
  var selected = 'pro_annual';
  function renderPlans() {
    var list = $('plan-list');
    list.textContent = '';
    Object.keys(cfg.plans || {}).forEach(function (id) {
      var p = cfg.plans[id];
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'plan';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(id === selected));
      var left = document.createElement('span');
      var name = document.createElement('b'); name.textContent = p.label;
      var note = document.createElement('small'); note.textContent = p.note;
      left.appendChild(name); left.appendChild(note);
      var amt = document.createElement('span'); amt.className = 'amount'; amt.textContent = p.price;
      var cad = document.createElement('small'); cad.textContent = p.cadence; amt.appendChild(cad);
      if (p.badge) { var bd = document.createElement('span'); bd.className = 'badge'; bd.textContent = p.badge; b.appendChild(bd); }
      b.appendChild(left); b.appendChild(amt);
      b.addEventListener('click', function () { selected = id; renderPlans(); });
      list.appendChild(b);
    });
    var sp = (cfg.plans || {})[selected];
    if (sp) $('pro-note').textContent = 'Free for 7 days, then ' + sp.price + sp.cadence + '. Secure checkout by Stripe.';
  }

  function renderCamera() {
    var c = cfg.camera || {};
    $('camera-name').textContent = c.name || 'Training camera';
    $('camera-tagline').textContent = c.tagline || '';
    $('camera-price').textContent = c.price || 'Price shown at checkout';
    $('camera-price').classList.toggle('price-pending', !c.price);
    var ul = $('camera-points');
    (c.points || []).forEach(function (t) { var li = document.createElement('li'); li.textContent = t; ul.appendChild(li); });
  }

  // ---------- coach ----------
  // Pose tracking runs on this device with MediaPipe; video is never uploaded.
  // Only the model and library files are downloaded.
  var MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
  var MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
  var BONES = [[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28]];
  var EXERCISES = window.MotionReps.EXERCISES;
  var exercise = 'squat', counter = window.MotionReps.createCounter(exercise);
  var running = false, starting = false, stream = null, landmarker = null, raf = 0, lastFrame = -1;

  function renderChips() {
    var wrap = $('chips');
    wrap.textContent = '';
    Object.keys(EXERCISES).forEach(function (id) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'chip'; b.textContent = EXERCISES[id].label;
      b.setAttribute('aria-pressed', String(id === exercise));
      b.addEventListener('click', function () { exercise = id; resetSet(); renderChips(); });
      wrap.appendChild(b);
    });
    $('exercise-label').textContent = EXERCISES[exercise].label;
    $('target').textContent = '/ ' + EXERCISES[exercise].target + ' reps';
  }

  function renderStats() {
    var s = counter.state;
    $('reps').textContent = s.reps;
    $('form').textContent = s.form == null ? '–' : s.form;
    $('phase').textContent = s.phase === 'up' ? 'Up' : 'Down';
    $('depth').textContent = Math.round(s.depth * 100) + '%';
  }

  function draw(lm) {
    var cv = $('overlay'), v = $('cam'), w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    var ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, w, h);
    if (!lm || !v.videoWidth) return;
    // Match the mirrored, object-fit: cover video underneath.
    var k = Math.max(w / v.videoWidth, h / v.videoHeight), dw = v.videoWidth * k, dh = v.videoHeight * k;
    var X = function (p) { return w - ((w - dw) / 2 + p.x * dw); }, Y = function (p) { return (h - dh) / 2 + p.y * dh; };
    ctx.strokeStyle = ctx.fillStyle = '#00FF7F'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    var seen = function (p) { return p.visibility == null || p.visibility >= 0.5; };
    BONES.forEach(function (b) {
      var p = lm[b[0]], q = lm[b[1]];
      if (!seen(p) || !seen(q)) return;
      ctx.beginPath(); ctx.moveTo(X(p), Y(p)); ctx.lineTo(X(q), Y(q)); ctx.stroke();
      [p, q].forEach(function (j) { ctx.beginPath(); ctx.arc(X(j), Y(j), 5, 0, Math.PI * 2); ctx.fill(); });
    });
  }

  function loop() {
    if (!running) return;
    var v = $('cam');
    if (v.readyState >= 2 && v.currentTime !== lastFrame) {
      lastFrame = v.currentTime;
      var now = performance.now();
      var lm = landmarker.detectForVideo(v, now).landmarks[0] || null;
      var s = counter.update(lm, now, v.videoWidth / v.videoHeight);
      draw(lm);
      renderStats();
      $('tracking-note').textContent = s.visible ? (s.cue || 'Tracking') : 'Step back so your whole body is in frame';
      if (s.reps >= EXERCISES[exercise].target) {
        stopSet();
        toast('Set complete: ' + s.reps + ' reps, form ' + s.form + '.');
        return;
      }
    }
    raf = requestAnimationFrame(loop);
  }

  function openCamera() {
    if (stream) return Promise.resolve();
    if (!navigator.mediaDevices) return Promise.reject(new Error('This browser cannot open a camera on this page.'));
    return navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false }).then(function (s) {
      stream = s; $('cam').srcObject = s; return $('cam').play();
    }, function () { throw new Error('Camera access is needed to count reps. Allow it in your browser and try again.'); });
  }
  function closeCamera() {
    if (stream) stream.getTracks().forEach(function (tr) { tr.stop(); });
    stream = null; $('cam').srcObject = null;
  }
  function loadTracker() {
    if (landmarker) return Promise.resolve();
    return import(MP + '/vision_bundle.mjs').then(function (m) {
      return m.FilesetResolver.forVisionTasks(MP + '/wasm').then(function (files) {
        return m.PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL }, runningMode: 'VIDEO', numPoses: 1 });
      });
    }).then(function (l) { landmarker = l; }, function () {
      throw new Error('Could not load pose tracking. Check your connection and try again.');
    });
  }

  function startSet() {
    if (!pro) { location.hash = '#pricing'; return; }
    if (starting) return;
    if (running) { stopSet(); return; }
    if (counter.state.reps >= EXERCISES[exercise].target) resetSet();
    starting = true;
    $('start').disabled = true; $('start').textContent = 'Starting…';
    openCamera().then(loadTracker).then(function () {
      if (!pro) throw new Error('Motion Pro is no longer active.');
      running = true;
      $('live-dot').classList.add('on');
      $('start').textContent = 'Stop';
      loop();
    }).catch(function (err) {
      stopSet();
      $('tracking-note').textContent = 'Not tracking';
      toast(err.message);
    }).then(function () { starting = false; $('start').disabled = false; });
  }
  function stopSet() {
    running = false;
    cancelAnimationFrame(raf);
    closeCamera();
    draw(null);
    $('live-dot').classList.remove('on');
    $('start').textContent = counter.state.reps > 0 ? 'Resume' : 'Start set';
  }
  function resetSet() {
    var was = running;
    counter = window.MotionReps.createCounter(exercise);
    renderStats();
    if (!was) $('start').textContent = 'Start set';
    $('tracking-note').textContent = was ? 'Tracking' : 'Camera off';
  }

  // ---------- wire up ----------
  renderPlans();
  renderCamera();
  renderChips();
  renderStats();

  $('buy-pro').addEventListener('click', function () { startCheckout(selected, $('buy-pro'), $('pro-status')); });
  $('buy-camera').addEventListener('click', function () { startCheckout('camera', $('buy-camera'), $('camera-status')); });
  $('start').addEventListener('click', startSet);
  $('reset').addEventListener('click', resetSet);
  $('sign-out').addEventListener('click', function () { writePro(null); setPro(false); toast('Pro removed from this browser. Your subscription is unchanged.'); });

  // Returning with the Back button can restore a frozen "Opening…" button.
  window.addEventListener('pageshow', function (e) { if (e.persisted) location.reload(); });

  setPro(false);
  handleReturn().then(function () { if (!pro) restorePro(); });
})();
