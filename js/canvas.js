/* canvas.js — камера, сетка, зум, панорама, вписать всё. */
(function (PNS) {
  'use strict';
  var U = PNS.util;
  var ZMIN = 0.15, ZMAX = 2.5;

  var canvasEl, worldEl;
  var cam = { x: 0, y: 0, z: 1 };

  function apply() {
    // Сдвиг слоя — только в целых пикселях: дробный сдвиг растровит текст
    // в мыло, особенно заметно на большом приближении.
    var tx = Math.round(cam.x), ty = Math.round(cam.y);
    worldEl.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + cam.z + ')';
    // сетка: мелкая каждые 20, крупная каждые 100 (5 клеток)
    var minor = 20 * cam.z, major = 100 * cam.z;
    var showMinor = minor >= 9;
    var minorC = 'rgba(255,255,255,.05)', majorC = 'rgba(255,255,255,.085)';
    var img = [];
    var size = [];
    if (showMinor) {
      img.push('linear-gradient(to right,' + minorC + ' 1px,transparent 1px)',
               'linear-gradient(to bottom,' + minorC + ' 1px,transparent 1px)');
      size.push(minor + 'px ' + minor + 'px', minor + 'px ' + minor + 'px');
    }
    img.push('linear-gradient(to right,' + majorC + ' 1px,transparent 1px)',
             'linear-gradient(to bottom,' + majorC + ' 1px,transparent 1px)');
    size.push(major + 'px ' + major + 'px', major + 'px ' + major + 'px');
    canvasEl.style.backgroundImage = img.join(',');
    canvasEl.style.backgroundSize = size.join(',');
    canvasEl.style.backgroundPosition = tx + 'px ' + ty + 'px';
  }

  var api = PNS.canvas = {
    init: function () {
      canvasEl = document.getElementById('canvas');
      worldEl = document.getElementById('world');
      var p = PNS.state.project;
      cam = p.camera || { x: 0, y: 0, z: 1 };
      apply();

      // зум колесом к позиции курсора
      canvasEl.addEventListener('wheel', function (e) {
        e.preventDefault();
        var r = canvasEl.getBoundingClientRect();
        var sx = e.clientX - r.left, sy = e.clientY - r.top;
        var delta = e.deltaY;
        var factor = Math.pow(1.0016, -delta * (e.deltaMode === 1 ? 16 : 1));
        api.setZoom(cam.z * factor, sx, sy);
      }, { passive: false });
    },

    // координаты мира ↔ экрана (относительно холста)
    toWorld: function (clientX, clientY) {
      var r = canvasEl.getBoundingClientRect();
      return { x: (clientX - r.left - Math.round(cam.x)) / cam.z, y: (clientY - r.top - Math.round(cam.y)) / cam.z };
    },
    toScreen: function (x, y) {
      return { x: x * cam.z + Math.round(cam.x), y: y * cam.z + Math.round(cam.y) };
    },
    rect: function () { return canvasEl.getBoundingClientRect(); },
    size: function () { return { w: canvasEl.clientWidth, h: canvasEl.clientHeight }; },

    setZoom: function (z, sx, sy) {
      z = U.clamp(z, ZMIN, ZMAX);
      if (sx == null) { sx = canvasEl.clientWidth / 2; sy = canvasEl.clientHeight / 2; }
      var wx = (sx - cam.x) / cam.z, wy = (sy - cam.y) / cam.z;
      cam.z = z;
      cam.x = sx - wx * z;
      cam.y = sy - wy * z;
      api.render();
      PNS.state.saveQuiet();
      PNS.bus.emit('camera');
    },
    panBy: function (dx, dy) {
      cam.x += dx; cam.y += dy;
      api.render();
      PNS.state.saveQuiet();
      PNS.bus.emit('camera');
    },
    // центр мира в центре экрана
    centerOn: function (x, y, animate) {
      var s = api.size();
      cam.x = s.w / 2 - x * cam.z;
      cam.y = s.h / 2 - y * cam.z;
      api.render();
      PNS.state.saveQuiet();
      PNS.bus.emit('camera');
    },
    // плавный переход камеры к объекту
    flyTo: function (x, y, z) {
      var s = api.size();
      var tz = z || cam.z;
      var tx = s.w / 2 - x * tz, ty = s.h / 2 - y * tz;
      var x0 = cam.x, y0 = cam.y, z0 = cam.z, t0 = performance.now();
      function step(t) {
        var k = U.clamp((t - t0) / 320, 0, 1);
        var e = 1 - Math.pow(1 - k, 3);
        cam.x = x0 + (tx - x0) * e;
        cam.y = y0 + (ty - y0) * e;
        cam.z = z0 + (tz - z0) * e;
        api.render();
        if (k < 1) requestAnimationFrame(step);
        else { PNS.state.saveQuiet(); PNS.bus.emit('camera'); }
      }
      requestAnimationFrame(step);
    },
    fitAll: function () {
      var p = PNS.state.project;
      var objs = PNS.geom.all(p);
      if (!objs.length) { cam = { x: 0, y: 0, z: 1 }; api.render(); PNS.state.saveQuiet(); return; }
      var minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
      objs.forEach(function (o) {
        var r = PNS.geom.fullRect(o);
        minx = Math.min(minx, r.x); miny = Math.min(miny, r.y);
        maxx = Math.max(maxx, r.x + r.w); maxy = Math.max(maxy, r.y + r.h);
      });
      var pad = 70;
      var s = api.size();
      var w = maxx - minx + pad * 2, h = maxy - miny + pad * 2;
      var z = U.clamp(Math.min(s.w / w, s.h / h), ZMIN, 1.4);
      cam.z = z;
      cam.x = (s.w - (maxx - minx) * z) / 2 - minx * z;
      cam.y = (s.h - (maxy - miny) * z) / 2 - miny * z;
      api.render();
      PNS.state.saveQuiet();
      PNS.bus.emit('camera');
    },
    zoom100: function () {
      var s = api.size();
      api.setZoom(1, s.w / 2, s.h / 2);
    },
    zoomBy: function (f) { api.setZoom(cam.z * f); },

    render: function () {
      if (!worldEl) return;
      apply();
    },
    camera: function () { return cam; },
    setCamera: function (c) {
      cam = { x: c.x || 0, y: c.y || 0, z: U.clamp(c.z || 1, ZMIN, ZMAX) };
      api.render();
    },
    // мировая область, видимая на экране
    viewport: function () {
      var s = api.size();
      return {
        x: -cam.x / cam.z, y: -cam.y / cam.z,
        w: s.w / cam.z, h: s.h / cam.z
      };
    }
  };
})(window.PNS);
