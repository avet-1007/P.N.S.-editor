/* minimap.js — миникарта: обзор всего проекта, переход к месту по клику. */
(function (PNS) {
  'use strict';
  var wrap = null, cv = null, ctx = null;
  var W = 220, H = 150, PAD = 9;
  var dragging = false;
  var tf = { s: 1, ox: 0, oy: 0 };      // текущее преобразование мира → миникарты

  function enabled() {
    var p = PNS.state.project;
    return !p || p.settings.minimap !== false;
  }

  /* границы: все объекты вместе с видимой областью камеры */
  function bounds(p) {
    var vp = PNS.canvas.viewport();
    var minx = vp.x, miny = vp.y, maxx = vp.x + vp.w, maxy = vp.y + vp.h;
    PNS.geom.all(p).forEach(function (o) {
      var r = PNS.geom.fullRect(o);
      minx = Math.min(minx, r.x); miny = Math.min(miny, r.y);
      maxx = Math.max(maxx, r.x + r.w); maxy = Math.max(maxy, r.y + r.h);
    });
    if (maxx - minx < 80) { var cx = (minx + maxx) / 2; minx = cx - 40; maxx = cx + 40; }
    if (maxy - miny < 60) { var cy = (miny + maxy) / 2; miny = cy - 30; maxy = cy + 30; }
    return { x: minx, y: miny, w: maxx - minx, h: maxy - miny };
  }

  function render() {
    if (!wrap) return;
    var on = enabled();
    wrap.classList.toggle('on', on);
    if (!on) return;
    var p = PNS.state.project;
    if (!p) return;

    var b = bounds(p);
    var dpr = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(W * dpr)) {
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    var s = Math.min((W - PAD * 2) / b.w, (H - PAD * 2) / b.h);
    tf.s = s;
    tf.ox = PAD - b.x * s + (W - PAD * 2 - b.w * s) / 2;
    tf.oy = PAD - b.y * s + (H - PAD * 2 - b.h * s) / 2;
    function X(v) { return v * s + tf.ox; }
    function Y(v) { return v * s + tf.oy; }

    // связи — тонкие линии между центрами
    ctx.strokeStyle = 'rgba(154,147,140,.5)';
    ctx.lineWidth = 0.7;
    p.links.forEach(function (l) {
      var A = PNS.geom.find(p, l.from), B = PNS.geom.find(p, l.to);
      if (!A || !B) return;
      var ra = PNS.geom.fullRect(A), rb = PNS.geom.fullRect(B);
      ctx.beginPath();
      ctx.moveTo(X(ra.x + ra.w / 2), Y(ra.y + ra.h / 2));
      ctx.lineTo(X(rb.x + rb.w / 2), Y(rb.y + rb.h / 2));
      ctx.stroke();
    });

    // рамки и окна
    p.groups.forEach(function (g) {
      var r = PNS.geom.fullRect(g);
      if (g.k === 'frame') {
        ctx.strokeStyle = 'rgba(160,154,146,.85)';
        ctx.lineWidth = 1;
        ctx.strokeRect(X(r.x), Y(r.y), Math.max(2, r.w * s), Math.max(2, r.h * s));
      } else {
        ctx.fillStyle = 'rgba(86,81,76,.6)';
        ctx.strokeStyle = 'rgba(160,154,146,.9)';
        ctx.lineWidth = 1;
        ctx.fillRect(X(r.x), Y(r.y), Math.max(3, r.w * s), Math.max(3, r.h * s));
        ctx.strokeRect(X(r.x), Y(r.y), Math.max(3, r.w * s), Math.max(3, r.h * s));
      }
    });

    // ноды
    p.nodes.forEach(function (n) {
      var r = PNS.geom.fullRect(n);
      var sel = PNS.state.isSelected(n.id);
      ctx.fillStyle = sel ? '#d97757' : (n.color || 'rgba(233,229,224,.8)');
      ctx.fillRect(X(r.x), Y(r.y), Math.max(2, r.w * s), Math.max(2, r.h * s));
    });

    // стикеры
    p.notes.forEach(function (n) {
      var r = PNS.geom.fullRect(n);
      ctx.fillStyle = PNS.state.isSelected(n.id) ? '#d97757' : 'rgba(217,164,65,.85)';
      ctx.fillRect(X(r.x), Y(r.y), Math.max(2, r.w * s), Math.max(2, r.h * s));
    });

    // видимая область камеры
    var vp = PNS.canvas.viewport();
    ctx.fillStyle = 'rgba(217,119,87,.1)';
    ctx.strokeStyle = '#d97757';
    ctx.lineWidth = 1.2;
    ctx.fillRect(X(vp.x), Y(vp.y), vp.w * s, vp.h * s);
    ctx.strokeRect(X(vp.x), Y(vp.y), vp.w * s, vp.h * s);
  }

  function jump(e) {
    if (!tf.s) return;
    var rect = wrap.getBoundingClientRect();
    var mx = e.clientX - rect.left, my = e.clientY - rect.top;
    PNS.canvas.centerOn((mx - tf.ox) / tf.s, (my - tf.oy) / tf.s);
  }

  PNS.minimap = {
    init: function () {
      wrap = document.getElementById('minimap');
      cv = wrap.querySelector('canvas');
      ctx = cv.getContext('2d');
      wrap.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        e.stopPropagation();
        dragging = true;
        try { wrap.setPointerCapture(e.pointerId); } catch (err) { /* не критично */ }
        jump(e);
      });
      wrap.addEventListener('pointermove', function (e) { if (dragging) jump(e); });
      wrap.addEventListener('pointerup', function () { dragging = false; });
      wrap.addEventListener('pointercancel', function () { dragging = false; });
      PNS.bus.on('camera', render);
      PNS.bus.on('selection', render);
      render();
    },
    render: render,
    isOpen: function () { return !!wrap && wrap.classList.contains('on'); },
    toggle: function () {
      var p = PNS.state.project;
      PNS.state.mutate(function () { p.settings.minimap = !(p.settings.minimap !== false); }, PNS.T('Minimap'));
      render();
      PNS.toolbar.render();
    }
  };
})(window.PNS);
