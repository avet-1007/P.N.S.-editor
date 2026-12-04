/* markdown.js — собственный безопасный мини-рендерер markdown (чистый, работает и в Node). */
(function (root) {
  'use strict';
  var PNS = root.PNS = root.PNS || {};
  // чистый модуль: в Node PNS.T может отсутствовать — тогда ключ возвращается как есть
  var T = PNS.T || function (s) { return s; };

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function escRe(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  var WORD = '[A-Za-zА-Яа-яЁё0-9_]';

  /* подсветка терминов словаря в обычном тексте (не в коде) */
  function highlightTerms(run, termRe) {
    var safe = esc(run);
    if (!termRe) return safe;
    termRe.lastIndex = 0;
    return safe.replace(termRe, function (m) {
      return '<span class="term" title="' + T('glossary term') + '">' + m + '</span>';
    });
  }

  function makeTermRe(terms) {
    if (!terms || !terms.length) return null;
    var list = terms.filter(function (t) { return t && t.term && t.term.length >= 3; })
      .sort(function (a, b) { return b.term.length - a.term.length; })
      .map(function (t) { return escRe(t.term); });
    if (!list.length) return null;
    try {
      return new RegExp('(?<!' + WORD + ')(' + list.join('|') + ')(?!' + WORD + ')', 'gi');
    } catch (e) { return null; }
  }

  /* инлайн-разбор: экранирование + жирный/курсив/код/ссылки/[[ссылки]] */
  function inline(src, opts) {
    opts = opts || {};
    var out = '', i = 0, plain = '';
    function flush() {
      if (plain) { out += highlightTerms(plain, opts.termRe); plain = ''; }
    }
    var s = String(src);
    while (i < s.length) {
      var rest = s.slice(i), m;
      if (rest.charAt(0) === '\\' && i + 1 < s.length) { plain += s.charAt(i + 1); i += 2; continue; }
      if ((m = rest.match(/^`([^`]+)`/))) { flush(); out += '<code>' + esc(m[1]) + '</code>'; i += m[0].length; continue; }
      if ((m = rest.match(/^\*\*([^*]+)\*\*/))) { flush(); out += '<strong>' + inline(m[1], opts) + '</strong>'; i += m[0].length; continue; }
      if ((m = rest.match(/^__([^_]+)__/))) { flush(); out += '<strong>' + inline(m[1], opts) + '</strong>'; i += m[0].length; continue; }
      if ((m = rest.match(/^\*([^*\s][^*]*)\*/))) { flush(); out += '<em>' + inline(m[1], opts) + '</em>'; i += m[0].length; continue; }
      if ((m = rest.match(/^_([^_\s][^_]*)_/))) { flush(); out += '<em>' + inline(m[1], opts) + '</em>'; i += m[0].length; continue; }
      if ((m = rest.match(/^~~([^~]+)~~/))) { flush(); out += '<del>' + inline(m[1], opts) + '</del>'; i += m[0].length; continue; }
      if ((m = rest.match(/^\[\[([^\]\n]+)\]\]/))) {
        flush();
        var title = m[1].trim();
        var exists = opts.wiki ? !!opts.wiki(title) : true;
        out += '<span class="wl' + (exists ? '' : ' miss') + '" data-wiki="' + esc(title) + '">' + esc(title) + '</span>';
        i += m[0].length; continue;
      }
      if ((m = rest.match(/^\[([^\]]+)\]\(([^)\s]+)\)/))) {
        flush();
        var url = m[2];
        if (/^(https?:|mailto:)/i.test(url)) {
          out += '<a href="' + esc(url) + '" target="_blank" rel="noreferrer noopener">' + inline(m[1], opts) + '</a>';
        } else {
          plain += m[0]; // небезопасный адрес — оставляем как текст
        }
        i += m[0].length; continue;
      }
      plain += s.charAt(i); i++;
    }
    flush();
    return out;
  }

  /* блочный разбор */
  function render(text, opts) {
    opts = opts || {};
    if (opts.terms !== undefined) opts.termRe = makeTermRe(opts.terms);
    var src = String(text == null ? '' : text);
    if (!src.trim()) return '';
    var lines = src.replace(/\r\n?/g, '\n').split('\n');
    var out = [], i = 0;

    function isBlank(l) { return !l || !l.trim(); }

    while (i < lines.length) {
      var line = lines[i];

      // пустая строка
      if (isBlank(line)) { i++; continue; }

      // ограждённый код
      var fence = line.match(/^\s*```\s*(\S*)\s*$/);
      if (fence) {
        var buf = [];
        i++;
        while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) { buf.push(lines[i]); i++; }
        i++; // закрывающая
        out.push('<pre><code>' + esc(buf.join('\n')) + '</code></pre>');
        continue;
      }

      // заголовок
      var h = line.match(/^(#{1,6})\s+(.*)$/);
      if (h) {
        var lvl = h[1].length;
        out.push('<h' + lvl + '>' + inline(h[2], opts) + '</h' + lvl + '>');
        i++; continue;
      }

      // горизонтальная линия
      if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) { out.push('<hr>'); i++; continue; }

      // цитаты
      if (/^\s*>\s?/.test(line)) {
        var q = [];
        while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
          q.push(lines[i].replace(/^\s*>\s?/, ''));
          i++;
        }
        out.push('<blockquote>' + inline(q.join(' '), opts) + '</blockquote>');
        continue;
      }

      // списки
      var li = line.match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
      if (li) {
        var ordered = /\d/.test(li[2]);
        var items = [];
        while (i < lines.length) {
          var m2 = lines[i].match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
          if (!m2) break;
          items.push(m2[3]);
          i++;
          // продолжение пункта (с отступом)
          while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !/^\s*([-*+]|\d+[.)])\s/.test(lines[i])) {
            items[items.length - 1] += ' ' + lines[i].trim();
            i++;
          }
        }
        var tag = ordered ? 'ol' : 'ul';
        var html = '<' + tag + '>';
        items.forEach(function (t) { html += '<li>' + inline(t, opts) + '</li>'; });
        html += '</' + tag + '>';
        out.push(html);
        continue;
      }

      // абзац — до пустой строки или начала блока
      var para = [];
      while (i < lines.length && !isBlank(lines[i]) &&
        !/^\s*```/.test(lines[i]) && !/^(#{1,6})\s+/.test(lines[i]) &&
        !/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(lines[i]) &&
        !/^\s*>\s?/.test(lines[i]) && !/^\s*([-*+]|\d+[.)])\s+/.test(lines[i])) {
        para.push(lines[i].trim());
        i++;
      }
      if (para.length) out.push('<p>' + para.map(function (t) { return inline(t, opts); }).join('<br>') + '</p>');
      else i++;
    }
    return out.join('\n');
  }

  /* грубое превращение в чистый текст (для подсказок и поиска) */
  function toText(text) {
    return String(text || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/[#>*_~`\-]+/g, ' ')
      .replace(/\[\[([^\]]+)\]\]/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/\s+/g, ' ')
      .trim();
  }

  PNS.md = { render: render, inline: inline, toText: toText, esc: esc };

  if (typeof module !== 'undefined' && module.exports) module.exports = PNS.md;
})(typeof window !== 'undefined' ? window : globalThis);
