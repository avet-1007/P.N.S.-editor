/* tokens.js — приблизительная оценка токенов (чистая функция). */
(function (root) {
  'use strict';
  var PNS = root.PNS = root.PNS || {};

  var CYR = /[\u0400-\u04FF\u0500-\u052F]/g;

  var tokens = PNS.tokens = {
    /* кириллица ≈ 3.2 символа на токен, прочее ≈ 4 */
    estimate: function (text) {
      var s = String(text == null ? '' : text);
      var cyr = (s.match(CYR) || []).length;
      var rest = s.length - cyr;
      return Math.ceil(cyr / 3.2 + rest / 4);
    },
    ctxOptions: [
      { id: '8k', n: 8192 },
      { id: '32k', n: 32768 },
      { id: '128k', n: 131072 },
      { id: '200k', n: 200000 }
    ],
    ctxLimit: function (id) {
      if (id === 'custom') return 0;
      for (var i = 0; i < tokens.ctxOptions.length; i++) {
        if (tokens.ctxOptions[i].id === id) return tokens.ctxOptions[i].n;
      }
      return 131072;
    },
    /* токены одного объекта (заголовок + статус + теги + текст) */
    forObject: function (obj) {
      if (!obj) return 0;
      if (obj.k === 'link') return tokens.estimate(obj.label || '');
      var s = (obj.title || '') + ' ' + (obj.status || '') + ' ' + (obj.tags || []).join(' ') + ' ' + (obj.md || '');
      return tokens.estimate(s);
    },
    /* токены группы/окна вместе с содержимым */
    forGroup: function (project, groupId) {
      var total = 0;
      var g = PNS.geom.find(project, groupId);
      if (g) total += tokens.estimate((g.title || '') + ' ' + (g.md || ''));
      var desc = PNS.geom.descendants(project, groupId);
      desc.forEach(function (o) { total += tokens.forObject(o); });
      return total;
    }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = tokens;
})(typeof window !== 'undefined' ? window : globalThis);
