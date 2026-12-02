/* PhysLab – kleine Helfer für die Physik-Szenen (Three.js + 2D-Diagramme) */
(function () {
  var T = window.THREE;

  function fmt(x, d) {
    if (d === undefined) d = 2;
    if (!isFinite(x)) return '–';
    var r = Math.abs(x) < 1e-9 ? 0 : x;
    return r.toLocaleString('de-DE', { maximumFractionDigits: d, minimumFractionDigits: 0 });
  }
  function fmtF(x, d) { // feste Nachkommastellen
    if (!isFinite(x)) return '–';
    var r = Math.abs(x) < 1e-9 ? 0 : x;
    return r.toLocaleString('de-DE', { maximumFractionDigits: d, minimumFractionDigits: d });
  }

  /* ---------- 3D-Bühne ---------- */
  function createStage(el, opt) {
    opt = opt || {};
    var renderer = new T.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.outputEncoding = T.sRGBEncoding;
    renderer.setClearColor(new T.Color(opt.bg || '#e8eef6'));
    el.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.cursor = 'grab';
    renderer.domElement.style.touchAction = 'none';

    var scene = new T.Scene();
    scene.fog = new T.Fog(opt.bg || '#e8eef6', opt.fogNear || 60, opt.fogFar || 160);
    var camera = new T.PerspectiveCamera(opt.fov || 40, 1, 0.05, 500);

    var hemi = new T.HemisphereLight(0xffffff, 0xb8c4d6, 0.75);
    scene.add(hemi);
    var sun = new T.DirectionalLight(0xffffff, 0.85);
    sun.position.set(8, 18, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    var sc = opt.shadowSize || 30;
    sun.shadow.camera.left = -sc; sun.shadow.camera.right = sc;
    sun.shadow.camera.top = sc; sun.shadow.camera.bottom = -sc;
    sun.shadow.camera.near = 0.5; sun.shadow.camera.far = 80;
    sun.shadow.bias = -0.0005;
    scene.add(sun); scene.add(sun.target);

    var target = new T.Vector3().copy(opt.target || new T.Vector3(0, 0, 0));
    var yaw = opt.yaw !== undefined ? opt.yaw : 0.5;
    var pitch = opt.pitch !== undefined ? opt.pitch : 0.35;
    var dist = opt.dist || 14;
    var minD = opt.minDist || 2, maxD = opt.maxDist || 60;
    var follow = null;

    function placeCam() {
      var t = target;
      if (follow) t = follow();
      camera.position.set(
        t.x + dist * Math.cos(pitch) * Math.sin(yaw),
        t.y + dist * Math.sin(pitch),
        t.z + dist * Math.cos(pitch) * Math.cos(yaw)
      );
      camera.lookAt(t);
      sun.position.set(t.x + 8, t.y + 18, t.z + 10);
      sun.target.position.copy(t);
    }

    var drag = null;
    var dom = renderer.domElement;
    function down(e) { drag = { x: e.clientX, y: e.clientY }; dom.style.cursor = 'grabbing'; try { dom.setPointerCapture(e.pointerId); } catch (_) {} }
    function move(e) {
      if (!drag) return;
      yaw -= (e.clientX - drag.x) * 0.008;
      pitch += (e.clientY - drag.y) * 0.006;
      pitch = Math.max(0.05, Math.min(1.35, pitch));
      drag = { x: e.clientX, y: e.clientY };
    }
    function up() { drag = null; dom.style.cursor = 'grab'; }
    function wheel(e) { e.preventDefault(); dist *= e.deltaY > 0 ? 1.08 : 0.93; dist = Math.max(minD, Math.min(maxD, dist)); }
    dom.addEventListener('pointerdown', down);
    dom.addEventListener('pointermove', move);
    dom.addEventListener('pointerup', up);
    dom.addEventListener('pointerleave', up);
    dom.addEventListener('wheel', wheel, { passive: false });

    function resize() {
      var w = el.clientWidth || 600, h = el.clientHeight || 360;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    var ro = new ResizeObserver(resize); ro.observe(el); resize();

    var hooks = [];
    var raf = 0, last = performance.now(), alive = true;
    function frame(now) {
      if (!alive) return;
      var dt = Math.min(0.05, (now - last) / 1000); last = now;
      for (var i = 0; i < hooks.length; i++) hooks[i](dt);
      placeCam();
      renderer.render(scene, camera);
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);

    return {
      T: T, scene: scene, camera: camera, renderer: renderer,
      onFrame: function (fn) { hooks.push(fn); },
      setTarget: function (v) { target.copy(v); },
      setFollow: function (fn) { follow = fn; },
      setView: function (o) { if (o.yaw !== undefined) yaw = o.yaw; if (o.pitch !== undefined) pitch = o.pitch; if (o.dist !== undefined) dist = o.dist; },
      dispose: function () {
        alive = false; cancelAnimationFrame(raf); ro.disconnect();
        dom.removeEventListener('pointerdown', down);
        dom.removeEventListener('pointermove', move);
        dom.removeEventListener('pointerup', up);
        dom.removeEventListener('pointerleave', up);
        dom.removeEventListener('wheel', wheel);
        renderer.dispose();
        if (dom.parentNode) dom.parentNode.removeChild(dom);
      }
    };
  }

  function mat(color, o) {
    o = o || {};
    return new T.MeshStandardMaterial({ color: color, roughness: o.rough !== undefined ? o.rough : 0.6, metalness: o.metal || 0, transparent: !!o.opacity, opacity: o.opacity || 1 });
  }
  function box(w, h, d, color, o) {
    var m = new T.Mesh(new T.BoxGeometry(w, h, d), mat(color, o));
    m.castShadow = true; m.receiveShadow = true; return m;
  }
  function cyl(rt, rb, h, color, o, seg) {
    var m = new T.Mesh(new T.CylinderGeometry(rt, rb, h, seg || 32), mat(color, o));
    m.castShadow = true; m.receiveShadow = true; return m;
  }

  /* Dicker Kraftpfeil: Schaft + Spitze, Länge in Welt-Einheiten */
  function arrow(color, radius) {
    radius = radius || 0.06;
    var g = new T.Group();
    var m = new T.MeshStandardMaterial({ color: color, roughness: 0.4, emissive: color, emissiveIntensity: 0.25 });
    var shaft = new T.Mesh(new T.CylinderGeometry(radius, radius, 1, 16), m);
    var head = new T.Mesh(new T.ConeGeometry(radius * 2.6, 1, 20), m);
    shaft.castShadow = true; head.castShadow = true;
    g.add(shaft); g.add(head);
    var up = new T.Vector3(0, 1, 0);
    g.userData.set = function (from, dir, len) {
      if (len < 0.001) { g.visible = false; return; }
      g.visible = true;
      var hl = Math.min(radius * 6, len * 0.45);
      var sl = Math.max(0.0001, len - hl);
      shaft.scale.set(1, sl, 1); shaft.position.set(0, sl / 2, 0);
      head.scale.set(1, hl, 1); head.position.set(0, sl + hl / 2, 0);
      g.position.copy(from);
      g.quaternion.setFromUnitVectors(up, dir.clone().normalize());
    };
    return g;
  }

  /* Text-Etikett als Sprite */
  function label(text, o) {
    o = o || {};
    var c = document.createElement('canvas');
    var ctx = c.getContext('2d');
    var tex = new T.CanvasTexture(c);
    tex.encoding = T.sRGBEncoding;
    var sp = new T.Sprite(new T.SpriteMaterial({ map: tex, depthTest: o.depthTest !== undefined ? o.depthTest : false, transparent: true }));
    sp.renderOrder = 10;
    var h = o.height || 0.5;
    function draw(t) {
      var fs = 64, pad = 22;
      ctx.font = '600 ' + fs + 'px Inter, system-ui, sans-serif';
      var w = Math.ceil(ctx.measureText(t).width) + pad * 2;
      var h2 = fs + pad * 1.4;
      if (c.width !== w || c.height !== h2) {
        c.width = w; c.height = h2;
        // WebGL2-Texturen haben feste Größe: bei neuer Größe neue Textur anlegen
        if (sp.material.map) { sp.material.map.dispose(); }
        tex = new T.CanvasTexture(c); tex.encoding = T.sRGBEncoding;
        sp.material.map = tex; sp.material.needsUpdate = true;
      }
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.font = '600 ' + fs + 'px Inter, system-ui, sans-serif';
      if (o.bg !== null) {
        ctx.fillStyle = o.bg || 'rgba(255,255,255,0.92)';
        var r = 18; ctx.beginPath();
        ctx.moveTo(r, 0); ctx.arcTo(c.width, 0, c.width, c.height, r); ctx.arcTo(c.width, c.height, 0, c.height, r);
        ctx.arcTo(0, c.height, 0, 0, r); ctx.arcTo(0, 0, c.width, 0, r); ctx.fill();
      }
      ctx.fillStyle = o.color || '#0f172a';
      ctx.textBaseline = 'middle';
      ctx.fillText(t, pad, c.height / 2 + 2);
      tex.needsUpdate = true;
      sp.scale.set(h * c.width / c.height, h, 1);
    }
    draw(text);
    var cur = text;
    sp.userData.setText = function (t) { if (t !== cur) { cur = t; draw(t); } };
    return sp;
  }

  /* ---------- 2D-Diagramm ---------- */
  function niceStep(range, n) {
    var raw = range / n, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
    return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * p;
  }
  function plot(cv, cfg) {
    if (!cv) return null;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var W = cv.clientWidth || 400, H = cv.clientHeight || 220;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    var ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    var L = 52, R = 14, Tp = 14, B = 36;
    var x0 = cfg.xmin, x1 = cfg.xmax, y0 = cfg.ymin, y1 = cfg.ymax;
    if (y1 - y0 < 1e-6) { y1 = y0 + 1; }
    function X(x) { return L + (x - x0) / (x1 - x0) * (W - L - R); }
    function Y(y) { return H - B - (y - y0) / (y1 - y0) * (H - Tp - B); }
    ctx.font = '12px Inter, system-ui, sans-serif';
    ctx.lineWidth = 1;
    var xs = niceStep(x1 - x0, 8), ys = niceStep(y1 - y0, 5);
    ctx.strokeStyle = '#e2e8f0'; ctx.fillStyle = '#475569';
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (var gx = Math.ceil(x0 / xs) * xs; gx <= x1 + 1e-9; gx += xs) {
      ctx.beginPath(); ctx.moveTo(X(gx), Tp); ctx.lineTo(X(gx), H - B); ctx.stroke();
      ctx.fillText(fmt(gx, 2), X(gx), H - B + 6);
    }
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (var gy = Math.ceil(y0 / ys) * ys; gy <= y1 + 1e-9; gy += ys) {
      ctx.beginPath(); ctx.moveTo(L, Y(gy)); ctx.lineTo(W - R, Y(gy)); ctx.stroke();
      ctx.fillText(fmt(gy, 2), L - 6, Y(gy));
    }
    // Achsen
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 1.5;
    var ay = (y0 <= 0 && y1 >= 0) ? Y(0) : H - B;
    ctx.beginPath(); ctx.moveTo(L, ay); ctx.lineTo(W - R, ay); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(X(Math.max(x0, 0)), Tp); ctx.lineTo(X(Math.max(x0, 0)), H - B); ctx.stroke();
    ctx.fillStyle = '#0f172a'; ctx.font = '600 12px Inter, system-ui, sans-serif';
    ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
    ctx.fillText(cfg.xlabel || '', W - R, H - B - 4);
    ctx.save(); ctx.translate(14, Tp + 4); ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'right'; ctx.textBaseline = 'top'; ctx.fillText(cfg.ylabel || '', 0, 0); ctx.restore();

    ctx.save();
    ctx.beginPath(); ctx.rect(L, Tp - 2, W - L - R, H - Tp - B + 4); ctx.clip();
    (cfg.series || []).forEach(function (s) {
      if (!s.pts || s.pts.length === 0) return;
      ctx.strokeStyle = s.color || '#2563eb'; ctx.lineWidth = s.width || 2.5;
      ctx.setLineDash(s.dash || []);
      if (s.points) {
        ctx.fillStyle = s.color;
        s.pts.forEach(function (p) { ctx.beginPath(); ctx.arc(X(p[0]), Y(p[1]), s.r || 4.5, 0, Math.PI * 2); ctx.fill(); });
      } else {
        ctx.beginPath();
        s.pts.forEach(function (p, i) { if (i === 0) ctx.moveTo(X(p[0]), Y(p[1])); else ctx.lineTo(X(p[0]), Y(p[1])); });
        ctx.stroke();
      }
      ctx.setLineDash([]);
    });
    if (cfg.extra) cfg.extra(ctx, X, Y);
    ctx.restore();
    return { X: X, Y: Y };
  }

  window.PhysLab = { fmt: fmt, fmtF: fmtF, createStage: createStage, mat: mat, box: box, cyl: cyl, arrow: arrow, label: label, plot: plot };
})();
