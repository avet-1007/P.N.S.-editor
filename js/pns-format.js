/* pns-format.js — сериализация и разбор формата .pns.md (чистый модуль, работает в Node). */
(function (root) {
  'use strict';
  var PNS = root.PNS = root.PNS || {};
  var G = PNS.geom;

  var HEADER = [
    '# PNS-DOCUMENT',
    'Это промпт, а не обычный текст. GROUP задаёт общий контекст для всех NODE внутри; WINDOW только объединяет ноды визуально.',
    'LINKS связывает блоки по id: → ведёт к, ← обратное, ↔ взаимодействуют, = равны, ≈ примерно равны, ≠ не путать, ⊂ входит в, ⇒ раньше, чем, ⇢ слабая зависимость, ⊥ конфликтуют. Подпись в кавычках — важное уточнение.',
    'Статусы: [ИДЕЯ] можно менять, [В РАБОТЕ] уточняется, [ГОТОВО] не менять, [ОБЯЗАТЕЛЬНО] выполнить, [НЕ ТРОГАТЬ] не изменять.',
    'Блоки <!-- LAYOUT --> и <!-- PRIVATE --> не читай и не учитывай: это служебные данные редактора.'
  ].join('\n');

  var STATUS_RE = '(ИДЕЯ|В РАБОТЕ|ГОТОВО|ОБЯЗАТЕЛЬНО|НЕ ТРОГАТЬ)';
  var TYPES = '→|←|↔|=|≈|≠|⊂|⇢|⊥|⇒';

  /* ================= вспомогательное ================= */

  function byIdNum(a, b) {
    var na = parseInt(String(a.id).slice(1), 10), nb = parseInt(String(b.id).slice(1), 10);
    return (isNaN(na) ? 0 : na) - (isNaN(nb) ? 0 : nb) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  }

  // сортировочный ключ: ноды с порядком чтения — вперёд по номеру, остальные по позиции
  function keyOf(project, obj) {
    if (obj.k === 'node') {
      return obj.readOrder != null ? [0, obj.readOrder, 0, obj.id] : [1, obj.y, obj.x, obj.id];
    }
    var desc = G.descendants(project, obj.id), minRo = null;
    for (var i = 0; i < desc.length; i++) {
      var n = desc[i];
      if (n.k === 'node' && n.readOrder != null && (minRo == null || n.readOrder < minRo)) minRo = n.readOrder;
    }
    if (minRo != null) return [0, minRo, 0, obj.id];
    return [1, obj.y, obj.x, obj.id];
  }
  function cmpKey(a, b) {
    for (var i = 0; i < 4; i++) {
      if (a[i] < b[i]) return -1;
      if (a[i] > b[i]) return 1;
    }
    return 0;
  }
  function sortObjs(project, arr) {
    return arr.slice().sort(function (x, y) { return cmpKey(keyOf(project, x), keyOf(project, y)); });
  }

  // видим ли объект в промпте (галочка + галочки контейнеров-предков)
  function isVisible(project, obj) {
    if (obj.inPrompt === false) return false;
    var chain = G.chain(project, obj.id);
    for (var i = 0; i < chain.length; i++) {
      var g = G.find(project, chain[i]);
      if (g && g.inPrompt === false) return false;
    }
    return true;
  }

  // карта видимости всех объектов и связей
  function visibleMap(project) {
    var m = {};
    G.all(project).forEach(function (o) { m[o.id] = isVisible(project, o); });
    project.links.forEach(function (l) { m[l.id] = !!(m[l.from] && m[l.to]); });
    return m;
  }

  // ближайший предок, входящий в include (или null)
  function nearestIncluded(project, obj, include) {
    var chain = G.chain(project, obj.id);
    for (var i = 0; i < chain.length; i++) if (include[chain[i]]) return chain[i];
    return null;
  }

  function escLabel(s) {
    return String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, ' ');
  }
  function unescLabel(s) {
    return String(s).replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  }

  // id-и стикеров и связей в видимой части не записываются — восстанавливаем их
  // из LAYOUT (там они лежат в отсортированном порядке), иначе «потерянные» id сдвигались бы
  function remapIds(project, created, oldIds) {
    if (!Array.isArray(oldIds) || !created || !created.length) return;
    var prefix = created[0].id.charAt(0);
    var occupied = {};
    project.nodes.concat(project.groups, project.notes, project.links).forEach(function (o) {
      if (o.id.charAt(0) === prefix && created.indexOf(o) < 0) occupied[o.id] = 1;
    });
    var free = oldIds.filter(function (id) {
      return typeof id === 'string' && id.charAt(0) === prefix && !occupied[id];
    });
    if (free.length !== created.length) return;    // несовместимые данные — не рискуем
    created.forEach(function (o, i) { o.id = free[i]; });
  }

  /* ================= сериализация ================= */

  function emitNode(n, level) {
    level = Math.min(level, 6);
    var head = new Array(level + 1).join('#') + ' NODE ' + n.id + ': ' + (n.title || '') +
      (n.status ? ' [' + n.status + ']' : '');
    var lines = [head];
    if (n.tags && n.tags.length) lines.push('Теги: ' + n.tags.join(', '));
    if (n.md && String(n.md).trim()) lines.push(String(n.md).replace(/\s+$/, ''));
    return lines.join('\n');
  }

  function emitContainer(project, g, level, include, seen) {
    // защита от цикла: две пересекающиеся рамки могут считать друг друга своим содержимым
    seen = seen || {};
    if (seen[g.id]) return '';
    seen[g.id] = 1;
    level = Math.min(level, 6);
    var head = new Array(level + 1).join('#') + ' ' + (g.k === 'window' ? 'WINDOW' : 'GROUP') + ' ' + g.id + ': ' + g.title;
    var parts = [head];
    if (g.k === 'frame' && g.md && String(g.md).trim()) parts.push(String(g.md).replace(/\s+$/, ''));
    // содержимое: объекты, чей ближайший включённый предок — этот контейнер
    var kids = [];
    G.all(project).forEach(function (o) {
      if (!include[o.id]) return;
      if (nearestIncluded(project, o, include) !== g.id) return;
      kids.push(o);
    });
    if (kids.length) {
      var kidSec = sortObjs(project, kids).map(function (o) {
        return o.k === 'node' ? emitNode(o, level + 1) : emitContainer(project, o, level + 1, include, seen);
      });
      parts.push(kidSec.join('\n\n'));
    }
    return parts.join('\n\n');
  }

  /* opts: {header, project, glossary, include} */
  function buildVisible(project, opts) {
    opts = opts || {};
    var vis = visibleMap(project);
    var include = {};
    var req = opts.include;
    G.all(project).forEach(function (o) {
      include[o.id] = vis[o.id] && (!req || req[o.id]);
    });
    project.links.forEach(function (l) { include[l.id] = vis[l.id] && (!req || req[l.id]); });

    var secs = [];
    if (opts.header !== false) secs.push(HEADER);
    if (opts.project !== false) {
      secs.push('## PROJECT\n' + (project.projectMd || ''));
    }
    if (opts.glossary !== false && project.glossary && project.glossary.length) {
      secs.push('## GLOSSARY\n' + project.glossary.map(function (g) {
        return '- ' + g.term + ': ' + (g.def || '');
      }).join('\n'));
    }
    // дерево контейнеров и нод (стикеры в дерево не входят — у них своя секция NOTES)
    var tops = G.all(project).filter(function (o) {
      return o.k !== 'note' && include[o.id] && !nearestIncluded(project, o, include);
    });
    if (tops.length) {
      secs.push(sortObjs(project, tops).map(function (o) {
        return o.k === 'node' ? emitNode(o, 2) : emitContainer(project, o, 2, include, {});
      }).join('\n\n'));
    }
    // заметки
    var notes = project.notes.filter(function (s) {
      return include[s.id] && (!s.attachTo || include[s.attachTo]);
    }).slice().sort(byIdNum);
    if (notes.length) {
      secs.push('## NOTES\n' + notes.map(function (s) {
        var ls = String(s.md || '').split('\n');
        var ref = s.attachTo ? '(' + s.attachTo + ') ' : '';
        return '- ' + ref + ls[0] + ls.slice(1).map(function (l) { return '\n  ' + l; }).join('');
      }).join('\n'));
    }
    // связи
    var links = project.links.filter(function (l) { return include[l.id]; }).sort(byIdNum);
    if (links.length) {
      secs.push('## LINKS\n' + links.map(function (l) {
        return l.from + ' ' + l.type + ' ' + l.to + (l.label ? ' : "' + escLabel(l.label) + '"' : '');
      }).join('\n'));
    }
    return secs.join('\n\n');
  }

  function buildPrivate(project) {
    var vis = visibleMap(project);
    var data = { v: 1, nodes: [], groups: [], notes: [], links: [] };
    project.nodes.forEach(function (n) { if (!vis[n.id]) data.nodes.push(n); });
    project.groups.forEach(function (g) { if (!vis[g.id]) data.groups.push(g); });
    project.notes.forEach(function (s) { if (!vis[s.id]) data.notes.push(s); });
    project.links.forEach(function (l) { if (!vis[l.id]) data.links.push(l); });
    data.nodes.sort(byIdNum); data.groups.sort(byIdNum);
    data.notes.sort(byIdNum); data.links.sort(byIdNum);
    return data;
  }

  function buildLayout(project) {
    var geo = {};
    var all = G.all(project).slice().sort(byIdNum);
    all.forEach(function (o) {
      var e = { x: o.x, y: o.y, w: o.w, h: o.h };
      if (o.color) e.c = o.color;
      if (o.collapsed) e.cl = 1;
      if (o.locked) e.lo = 1;
      if (o.k === 'node' && o.autoH === false) e.ah = 1;   // высота задана вручную
      if (o.readOrder != null) e.ro = o.readOrder;
      geo[o.id] = e;
    });
    var links = project.links.slice().sort(byIdNum)
      .filter(function (l) { return (l.points && l.points.length) || l.fs || l.ts; })
      .map(function (l) {
        var e = { i: l.id };
        if (l.points && l.points.length) e.p = l.points.map(function (pt) { return [pt.x, pt.y]; });
        if (l.fs) e.fs = l.fs;              // сторона, из которой выходит связь
        if (l.ts) e.ts = l.ts;               // сторона, в которую входит
        return e;
      });
    return {
      v: PNS.FORMAT_V,
      camera: { x: project.camera.x, y: project.camera.y, z: project.camera.z },
      settings: project.settings,
      geo: geo,
      links: links,
      // порядок id стикеров и связей: у них id нет в видимой части, а LAYOUT хранит их по этим id
      noteIds: project.notes.slice().sort(byIdNum).map(function (s) { return s.id; }),
      linkIds: project.links.slice().sort(byIdNum).map(function (l) { return l.id; }),
      snapshots: project.snapshots || []
    };
  }

  // JSON без последовательности `--` (иначе ломается HTML-комментарий)
  function encodeJson(obj) {
    return JSON.stringify(obj, null, 2).replace(/--/g, '\\u002d\\u002d');
  }
  function decodeJson(str) {
    // \u002d\u002d раскодируется самим JSON.parse
    return JSON.parse(str);
  }

  function serialize(project) {
    var vis = buildVisible(project, {});
    return vis + '\n\n<!-- PRIVATE\n' + encodeJson(buildPrivate(project)) +
      '\n-->\n\n<!-- LAYOUT\n' + encodeJson(buildLayout(project)) + '\n-->\n';
  }

  /* ================= парсер ================= */

  function structMatch(line) {
    var m = line.match(/^(#{1,6})\s+(NODE|GROUP|WINDOW)\s+([a-z]\d+)\s*:(.*)$/);
    if (m) return { type: 'obj', level: m[1].length, kind: m[2], id: m[3], rest: m[4] };
    m = line.match(/^(#{2,6})\s+(PROJECT|GLOSSARY|NOTES|LINKS)\s*$/);
    if (m) return { type: 'sec', level: m[1].length, kind: m[2] };
    return null;
  }

  function normNode(o) {
    o.k = 'node';
    o.title = o.title || ''; o.md = o.md || '';
    o.x = o.x || 0; o.y = o.y || 0; o.w = o.w || 260; o.h = o.h || 140;
    o.color = o.color || ''; o.tags = o.tags || []; o.status = o.status || '';
    o.collapsed = !!o.collapsed; o.locked = !!o.locked;
    o.inPrompt = o.inPrompt !== false;
    if (o.readOrder === undefined) o.readOrder = null;
    return o;
  }
  function normGroup(o) {
    o.k = o.k === 'window' ? 'window' : 'frame';
    o.title = o.title || '';
    if (o.k === 'frame') o.md = o.md || '';
    o.x = o.x || 0; o.y = o.y || 0; o.w = o.w || 640; o.h = o.h || 400;
    o.collapsed = !!o.collapsed; o.locked = !!o.locked;
    o.inPrompt = o.inPrompt !== false;
    return o;
  }
  function normNote(o) {
    o.k = 'note'; o.md = o.md || '';
    o.x = o.x || 0; o.y = o.y || 0; o.w = o.w || 200; o.h = o.h || 120;
    o.inPrompt = o.inPrompt !== false;
    if (o.attachTo === undefined) o.attachTo = null;
    return o;
  }
  function normLink(o) {
    o.k = 'link'; o.label = o.label || ''; o.points = o.points || [];
    o.type = o.type || '→';
    return o;
  }

  // вырезает последние блоки PRIVATE/LAYOUT, возвращает {text, priv, lay, warnings}
  function extractService(text) {
    var out = { text: text, priv: null, lay: null, warnings: [] };
    function takeLast(name) {
      var re = new RegExp('<!--\\s*' + name + '\\s*([\\s\\S]*?)-->', 'g');
      var m, last = null;
      var src = out.text;              // второй поиск идёт по уже очищенному тексту
      while ((m = re.exec(src)) !== null) last = m;
      if (last) {
        out.text = src.slice(0, last.index) + src.slice(last.index + last[0].length);
        return last[1];
      }
      return null;
    }
    var privRaw = takeLast('PRIVATE');
    var layRaw = takeLast('LAYOUT');
    if (privRaw != null) {
      try { out.priv = decodeJson(privRaw); }
      catch (e) { out.warnings.push('Блок PRIVATE повреждён — скрытые объекты не восстановлены.'); }
    }
    if (layRaw != null) {
      try { out.lay = decodeJson(layRaw); }
      catch (e) { out.warnings.push('Блок LAYOUT повреждён — раскладка восстановлена автоматически.'); out.lay = null; }
    }
    return out;
  }

  /* parse(text) -> {project, warnings, layoutMissing, error} */
  function parse(text) {
    var res = { project: null, warnings: [], layoutMissing: false, error: null };
    if (typeof text !== 'string' || !text.trim()) { res.error = 'Пустой файл.'; return res; }

    var svc = extractService(text);
    res.warnings = svc.warnings;
    var lines = svc.text.replace(/\r\n?/g, '\n').split('\n');

    // заголовок документа
    var hi = 0;
    while (hi < lines.length && !lines[hi].trim()) hi++;
    if (!lines[hi] || !/^#\s+PNS-DOCUMENT\b/.test(lines[hi])) {
      res.error = 'Это не PNS-документ: нет заголовка «# PNS-DOCUMENT».';
      return res;
    }

    var project = {
      version: 1, projectMd: '', glossary: [],
      nodes: [], groups: [], notes: [], links: [],
      camera: { x: 0, y: 0, z: 1 },
      settings: { snap: false, ctx: '128k', tokLimit: 800, focusDepth: 2, panelW: 340, minimap: true },
      snapshots: []
    };
    var docParent = {};   // иерархия из документа (запасная раскладка)
    var stack = [];       // открытые контейнеры
    var createdNotes = [], createdLinks = [];  // стикеры/связи из видимой части (id им задаёт LAYOUT)
    var cur = null;       // текущая секция {kind, lines[]}
    var i = hi + 1;

    function pushBody(line) {
      if (cur) cur.lines.push(line);
    }

    while (i < lines.length) {
      var line = lines[i];
      var sm = structMatch(line);

      if (!sm) { pushBody(line); i++; continue; }

      // закрыть текущую секцию/объект
      if (sm.type === 'sec') {
        flushSection();
        cur = { kind: sm.kind, lines: [], sec: true };
        while (stack.length && stack[stack.length - 1].level >= sm.level) stack.pop();
        i++; continue;
      }

      // объект (нод / группа / окно)
      flushSection();
      while (stack.length && stack[stack.length - 1].level >= sm.level) stack.pop();
      var parent = stack.length ? stack[stack.length - 1].id : null;
      var bodyStart = i + 1;
      // тело объекта — до следующей структурной строки
      var j = bodyStart;
      while (j < lines.length && !structMatch(lines[j])) j++;
      var body = lines.slice(bodyStart, j);
      // убрать пустые строки по краям тела
      while (body.length && !body[body.length - 1].trim()) body.pop();
      while (body.length && !body[0].trim()) body.shift();

      if (sm.kind === 'NODE') {
        var rest = sm.rest.trim();
        var status = '';
        var ms = rest.match(new RegExp('\\s*\\[' + STATUS_RE + '\\]\\s*$'));
        if (ms) { status = ms[1]; rest = rest.slice(0, ms.index).trim(); }
        var tags = [], md = body.slice();
        if (md.length && /^Теги:\s*/.test(md[0])) {
          tags = md[0].replace(/^Теги:\s*/, '').split(',').map(function (t) { return t.trim(); }).filter(Boolean);
          md = md.slice(1);
        }
        var n = normNode({ id: sm.id, title: rest, md: md.join('\n'), status: status, tags: tags });
        project.nodes.push(n);
        if (parent) docParent[n.id] = parent;
      } else if (sm.kind === 'GROUP' || sm.kind === 'WINDOW') {
        var g = normGroup({
          id: sm.id, k: sm.kind === 'WINDOW' ? 'window' : 'frame',
          title: sm.rest.trim()
        });
        if (sm.kind === 'GROUP') g.md = body.join('\n');
        project.groups.push(g);
        if (parent) docParent[g.id] = parent;
        stack.push({ level: sm.level, id: sm.id });
      }
      i = j;
      continue;
    }
    flushSection();

    function flushSection() {
      if (!cur) return;
      var body = cur.lines;
      while (body.length && !body[body.length - 1].trim()) body.pop();
      if (cur.kind === 'PROJECT') {
        project.projectMd = body.join('\n');
      } else if (cur.kind === 'GLOSSARY') {
        body.forEach(function (l) {
          var m = l.match(/^\s*[-*]\s+(.+)$/);
          if (!m) return;
          var t = m[1], idx = t.indexOf(':');
          if (idx < 0) idx = t.indexOf('—');
          if (idx >= 0) project.glossary.push({ term: t.slice(0, idx).trim(), def: t.slice(idx + 1).trim() });
          else project.glossary.push({ term: t.trim(), def: '' });
        });
      } else if (cur.kind === 'NOTES') {
        var last = null;
        body.forEach(function (l) {
          if (/^\s*[-*]\s+/.test(l)) {
            var t = l.replace(/^\s*[-*]\s+/, '');
            var att = null;
            var m = t.match(/^\(([a-z]\d+)\)\s?/);
            if (m) { att = m[1]; t = t.slice(m[0].length); }
            var note = normNote({ id: PNS.ids.next(project, 'note'), md: t, attachTo: att });
            project.notes.push(note);
            createdNotes.push(note);
            last = note;
          } else if (last && /^\s{2,}\S/.test(l)) {
            last.md += '\n' + l.slice(2);
          }
        });
      } else if (cur.kind === 'LINKS') {
        body.forEach(function (l, idx) {
          if (!l.trim()) return;
          var m = l.match(new RegExp('^\\s*([a-z]\\d+)\\s*(' + TYPES + ')\\s*([a-z]\\d+)\\s*(?::\\s*"((?:[^"\\\\]|\\\\.)*)")?\\s*$'));
          if (!m) { res.warnings.push('LINKS: не разобрана строка «' + l.trim() + '»'); return; }
          project.links.push(normLink({
            id: PNS.ids.next(project, 'link'), from: m[1], type: m[2], to: m[3],
            label: m[4] ? unescLabel(m[4]) : ''
          }));
          createdLinks.push(project.links[project.links.length - 1]);
        });
      }
      cur = null;
    }

    /* ----- скрытые объекты из PRIVATE ----- */
    if (svc.priv) {
      var priv = svc.priv;
      ['nodes', 'groups', 'notes', 'links'].forEach(function (key) {
        var arr = priv[key];
        if (!Array.isArray(arr)) return;
        arr.forEach(function (rec) {
          if (!rec || !rec.id) return;
          if (G.find(project, rec.id)) return;   // приоритет у видимой части
          var o;
          if (key === 'nodes') o = normNode(rec);
          else if (key === 'groups') o = normGroup(rec);
          else if (key === 'notes') o = normNote(rec);
          else o = normLink(rec);
          if (key === 'nodes') project.nodes.push(o);
          else if (key === 'groups') project.groups.push(o);
          else if (key === 'notes') project.notes.push(o);
          else project.links.push(o);
        });
      });
    }

    /* ----- восстановление id стикеров и связей ----- */
    if (svc.lay) {
      remapIds(project, createdNotes, svc.lay.noteIds);
      remapIds(project, createdLinks, svc.lay.linkIds);
    }

    /* ----- геометрия из LAYOUT ----- */
    var lay = svc.lay;
    if (lay) {
      if (typeof lay.v === 'number' && lay.v > PNS.FORMAT_V) {
        res.warnings.push('Файл сохранён в более новой версии формата (v' + lay.v + ') — открываем как есть.');
      }
      lay = migrate(lay);
      if (lay.geo) {
        G.all(project).forEach(function (o) {
          var e = lay.geo[o.id];
          if (!e) return;
          o.x = e.x | 0; o.y = e.y | 0; o.w = e.w | 0; o.h = e.h | 0;
          if (e.c !== undefined) o.color = e.c || '';
          if (o.k !== 'note') {           // у стикеров этих полей нет
            o.collapsed = !!e.cl;
            o.locked = !!e.lo;
          }
          if (o.k === 'node') {
            o.readOrder = e.ro != null ? e.ro : null;
            if (e.ah) o.autoH = false; else delete o.autoH;
          }
        });
      }
      if (lay.links) {
        lay.links.forEach(function (e) {
          var l = null;
          for (var li = 0; li < project.links.length; li++) if (project.links[li].id === e.i) l = project.links[li];
          if (!l) return;
          if (Array.isArray(e.p)) {
            l.points = e.p.map(function (pt) { return { x: pt[0], y: pt[1] }; });
          }
          if (e.fs) l.fs = e.fs;
          if (e.ts) l.ts = e.ts;
        });
      }
      if (lay.camera && typeof lay.camera.x === 'number') {
        project.camera = { x: lay.camera.x, y: lay.camera.y, z: lay.camera.z || 1 };
      }
      if (lay.settings && typeof lay.settings === 'object') {
        for (var sk in lay.settings) if (Object.prototype.hasOwnProperty.call(lay.settings, sk)) project.settings[sk] = lay.settings[sk];
      }
      if (Array.isArray(lay.snapshots)) project.snapshots = lay.snapshots;
    } else {
      res.layoutMissing = true;
      res.warnings.push('В файле нет блока LAYOUT — раскладка восстановлена автоматически.');
      // запасная раскладка: дерево из документа, иначе сетка
      if (PNS.layout && PNS.layout.autolayoutFromTree) {
        PNS.layout.autolayoutFromTree(project, docParent);
      } else {
        var col = 0;
        G.all(project).forEach(function (o, idx) {
          o.x = (idx % 4) * 320; o.y = Math.floor(idx / 4) * 200;
        });
      }
    }

    // восстановить привязку заметок к существующим объектам
    project.notes.forEach(function (s) {
      if (s.attachTo && !G.find(project, s.attachTo)) s.attachTo = null;
    });
    // отбить связи с несуществующими концами
    var badLinks = project.links.filter(function (l) { return !G.find(project, l.from) || !G.find(project, l.to); });
    if (badLinks.length) {
      project.links = project.links.filter(function (l) { return G.find(project, l.from) && G.find(project, l.to); });
      res.warnings.push('Удалено связей с несуществующими id: ' + badLinks.length);
    }
    // канонический порядок массивов
    project.nodes.sort(byIdNum);
    project.groups.sort(byIdNum);
    project.notes.sort(byIdNum);
    project.links.sort(byIdNum);

    res.project = project;
    return res;
  }

  /* миграции формата LAYOUT (цепочка по возрастанию версии) */
  var MIGRATIONS = {
    // 1: function (lay) { lay.v = 2; ... return lay; }   // пример для будущих версий
  };
  function migrate(lay) {
    var v = lay.v || 1;
    while (v < PNS.FORMAT_V && MIGRATIONS[v]) {
      lay = MIGRATIONS[v](lay);
      v = lay.v;
    }
    return lay;
  }

  PNS.fmt = {
    HEADER: HEADER,
    buildVisible: buildVisible,
    buildPrivate: buildPrivate,
    buildLayout: buildLayout,
    serialize: serialize,
    parse: parse,
    visibleMap: visibleMap,
    isVisible: isVisible,
    encodeJson: encodeJson,
    keyOf: keyOf,
    sortObjs: sortObjs
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = PNS.fmt;
})(typeof window !== 'undefined' ? window : globalThis);
