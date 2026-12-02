/* selftest.js — самотесты чистых модулей.
   Браузер: открыть index.html#selftest (результат в консоли). Node: node js/selftest.js */
(function (root) {
  'use strict';
  var isNode = typeof window === 'undefined';

  // в Node поднимаем только чистые модули + заглушку localStorage
  if (isNode) {
    root.localStorage = root.localStorage || {
      getItem: function () { return null; },
      setItem: function () {},
      removeItem: function () {}
    };
    ['core', 'state', 'markdown', 'tokens', 'pns-format', 'export', 'validate', 'layout']
      .forEach(function (m) { require('./' + m + '.js'); });
  }

  var PNS = root.PNS;
  var U = PNS.util, G = PNS.geom, FMT = PNS.fmt;

  var total = 0, passed = 0, lines = [];
  function check(name, cond, extra) {
    total++;
    if (cond) { passed++; lines.push('ok   ' + name); }
    else { lines.push('FAIL ' + name + (extra != null ? ' → ' + extra : '')); }
  }
  // стабильная сигнатура объекта (независимо от порядка ключей)
  function sig(o) { return JSON.stringify(o, Object.keys(o).sort()); }

  /* ---------- фикстура: корректный проект (с «дырками» в id) ---------- */
  function cleanProject() {
    var p = PNS.state.newProject();
    p.projectMd = 'Цель: проверить формат.\nИспользовать разделители -- аккуратно.';
    p.glossary = [{ term: 'Узел', def: 'минимальная единица схемы' }];

    var frame = PNS.state.newGroup(p, 'frame', 0, 0, 700, 500, 'Рамка', 'Описание -- рамки');
    p.groups.push(frame);
    var win = PNS.state.newGroup(p, 'window', 40, 60, 300, 160, 'Окно');
    p.groups.push(win);

    var n1 = PNS.state.newNode(p, 80, 100, 240, 140, 'Первый', 'Текст с -- внутри и [[Второй]].');
    p.nodes.push(n1);
    var n2 = PNS.state.newNode(p, 360, 120, 260, 140, 'Второй', 'Готово.\nВторая строка.');
    n2.status = 'ГОТОВО'; n2.tags = ['core', 'тест']; n2.color = '#7aa2c8';
    n2.readOrder = 1; n2.locked = true;
    p.nodes.push(n2);
    var hidden = PNS.state.newNode(p, 1200, 0, 240, 120, 'СкрытыйУзел', 'Не должен попадать в промпт.');
    hidden.inPrompt = false;
    p.nodes.push(hidden);
    var outside = PNS.state.newNode(p, 900, 300, 240, 120, 'Вне рамки', 'Просто текст.');
    p.nodes.push(outside);

    // дырка в id стикеров: создаём первый, потом удаляем его
    var noteA = PNS.state.newNote(p, 940, 640, 200, 110, 'Этот стикер удалят');
    p.notes.push(noteA);
    var note = PNS.state.newNote(p, 1300, 300, 200, 110, 'Стикер с -- знаками');
    note.attachTo = outside.id;
    p.notes.push(note);
    p.notes = p.notes.filter(function (s) { return s.id !== noteA.id; });

    var l1 = PNS.state.newLink(p, n1.id, outside.id, '→');
    l1.label = 'ведёт к: "цели"';
    l1.points = [{ x: 340, y: 170 }, { x: 880, y: 350 }];
    p.links.push(l1);
    var l2 = PNS.state.newLink(p, n1.id, n2.id, '↔');
    p.links.push(l2);
    var l3 = PNS.state.newLink(p, hidden.id, outside.id, '⇢');
    p.links.push(l3);
    p.links = p.links.filter(function (l) { return l.id !== l2.id; });   // дырка в id связей

    p.camera = { x: -40, y: -20, z: 1.25 };
    p.settings.snap = true; p.settings.ctx = '8k'; p.settings.tokLimit = 640;
    p.snapshots = [{ name: 'снимок--1', date: 1700000000000, data: { a: 1 } }];
    return p;
  }

  /* ---------- фикстура: заведомо сломанная схема ---------- */
  function brokenProject() {
    var p = PNS.state.newProject();
    p.projectMd = 'тест';
    p.settings.tokLimit = 40;
    p.glossary = [{ term: 'Термин', def: '' }];                       // emptyTerm

    function nd(x, y, title, md) {
      var n = PNS.state.newNode(p, x, y, 240, 140, title, md);
      p.nodes.push(n);
      return n;
    }
    var a = nd(2000, 0, 'A', 'текст a');
    var b = nd(2600, 0, 'B', 'текст b');
    b.status = 'НЕ ТРОГАТЬ';
    a.status = 'ИДЕЯ';
    var c = nd(2000, 600, 'C', 'текст c');

    p.links.push(PNS.state.newLink(p, a.id, b.id, '='));              // + ≠ → contradiction
    p.links.push(PNS.state.newLink(p, a.id, b.id, '≠'));
    p.links.push(PNS.state.newLink(p, a.id, c.id, '→'));              // цикл a→c→b→a
    p.links.push(PNS.state.newLink(p, c.id, b.id, '→'));
    p.links.push(PNS.state.newLink(p, b.id, a.id, '→'));              // statusConflict
    p.links.push(PNS.state.newLink(p, b.id, c.id, '⇄'.replace('⇄', '⇢'))); // ambiguousLink

    nd(3200, 0, '', 'Смотри [[НетТакого]]');                          // badWiki + noTitle
    nd(4000, 0, '', '');                                              // empty
    nd(4600, 0, 'Без имени', 'Есть текст, но нет названия? нет — название есть'); // (noTitle через f ниже)
    nd(5200, 0, '', 'Только текст, названия нет');                    // noTitle
    nd(5800, 0, 'Дубль', 'первый');
    nd(5800, 400, 'Дубль', 'второй');                                 // duplicateTitle
    nd(4000, 1200, 'Одинокий', 'без связей и вне рамок');             // isolated
    nd(9000, 0, 'Длинный', new Array(120).join('word '));            // longNode

    var hub = nd(7000, 0, 'Хаб', 'много связей');
    for (var i = 1; i <= 8; i++) {                                    // tooManyLinks
      var t = nd(7000 + i * 300, 600, 'Цель' + i, 'цель ' + i);
      p.links.push(PNS.state.newLink(p, hub.id, t.id, '→'));
    }

    // вложенные рамки 4 уровней (глубина 4)
    var sizes = [[0, 0, 1000, 800], [10, 10, 400, 300], [20, 20, 150, 120], [30, 30, 60, 50]];
    sizes.forEach(function (s, idx) {
      p.groups.push(PNS.state.newGroup(p, 'frame', s[0], s[1], s[2], s[3], 'Уровень' + (idx + 1)));
    });

    // связь-сирота
    p.links.push({ k: 'link', id: 'l999', from: 'n998', to: 'n997', type: '→', label: '', points: [] });
    return p;
  }

  /* ---------- тесты ---------- */
  function testRoundtrip() {
    var p = cleanProject();
    var text = FMT.serialize(p);

    check('format: служебные блоки PRIVATE и LAYOUT на месте',
      text.indexOf('<!-- PRIVATE') > 0 && text.indexOf('<!-- LAYOUT') > 0);
    check('format: "--" внутри JSON экранирован (снимок не светится в сыром виде)',
      text.indexOf('снимок--1') < 0, 'найдено сырым');
    check('format: заголовок документа', text.indexOf('# PNS-DOCUMENT') === 0);

    var res = FMT.parse(text);
    check('roundtrip: разбор без ошибок', !res.error, res.error);
    var q = res.project;
    if (!q) return;

    check('roundtrip: количество объектов', q.nodes.length === p.nodes.length &&
      q.groups.length === p.groups.length && q.notes.length === p.notes.length &&
      q.links.length === p.links.length,
      [q.nodes.length, q.groups.length, q.notes.length, q.links.length].join('/'));

    check('roundtrip: видимый текст идентичен', FMT.buildVisible(p) === FMT.buildVisible(q));

    var same = p.nodes.every(function (n) {
      var m = G.find(q, n.id);
      return m && sig(m) === sig(n);
    });
    check('roundtrip: все ноды байт-в-байт', same);

    same = p.groups.every(function (g) {
      var m = G.find(q, g.id);
      return m && sig(m) === sig(g);
    });
    check('roundtrip: все группы байт-в-байт', same);

    same = p.notes.every(function (n) {
      var m = G.find(q, n.id);
      return m && sig(m) === sig(n);
    });
    check('roundtrip: стикеры байт-в-байт (id не съехали)', same);

    same = p.links.every(function (l) {
      var m = null;
      q.links.forEach(function (x) { if (x.id === l.id) m = x; });
      return m && sig(m) === sig(l);
    });
    check('roundtrip: все связи (включая reroute-точки) байт-в-байт', same);

    var hid = G.find(q, p.nodes[2].id);
    check('roundtrip: скрытый нод вернулся из PRIVATE', !!hid && hid.inPrompt === false);
    check('roundtrip: словарь вернулся', q.glossary.length === 1 && q.glossary[0].term === 'Узел');
    check('roundtrip: камера и настройки', U.deepEq(q.camera, p.camera) && U.deepEq(q.settings, p.settings),
      JSON.stringify(q.settings));
    check('roundtrip: снимки (PRIVATE) вернулись', q.snapshots.length === 1 && q.snapshots[0].name === 'снимок--1');
    check('roundtrip: markdown внутри нода не искажён (-- и [[...]])',
      G.find(q, p.nodes[0].id).md === p.nodes[0].md);

    var res2 = FMT.parse(FMT.serialize(q));
    check('roundtrip: повторный цикл стабилен', !res2.error &&
      FMT.buildVisible(res2.project) === FMT.buildVisible(p));
  }

  function testExport() {
    var p = cleanProject();
    var all = PNS.export.all(p);
    check('export: промпт начинается с заголовка документа', all.indexOf('# PNS-DOCUMENT') === 0);
    // в HEADER упоминаются <!-- PRIVATE --> и <!-- LAYOUT --> как текст — ищем маркеры блоков
    check('export: нет блоков PRIVATE и LAYOUT',
      all.indexOf('<!-- PRIVATE' + String.fromCharCode(10)) < 0 &&
      all.indexOf('<!-- LAYOUT' + String.fromCharCode(10)) < 0);
    check('export: скрытый нод не попал', all.indexOf('СкрытыйУзел') < 0);
    var hiddenLink = p.links.filter(function (l) { return l.type === '⇢'; })[0];
    check('export: скрытая связь не попала', all.indexOf(hiddenLink.from + ' ⇢ ' + hiddenLink.to) < 0);
    check('export: видимое содержимое есть', all.indexOf('Первый') > 0 && all.indexOf('## PROJECT') > 0);

    var sel = PNS.export.selection(p, [p.nodes[0].id]);
    check('selection: выделенный нод есть', sel.indexOf('Первый') > 0);
    check('selection: контекст групп подтянулся', sel.indexOf('Окно') > 0 && sel.indexOf('Рамка') > 0);
    check('selection: сосед по связи сам по себе не тянется', sel.indexOf('Вне рамки') < 0);

    var task = PNS.export.task(p, p.nodes[0].id, 'Сделай X', 2);
    check('task: блок ЗАДАЧА с текстом', !!task && task.indexOf('## ЗАДАЧА\nСделай X') > 0);
    check('task: без блоков PRIVATE/LAYOUT', !!task &&
      task.indexOf('<!-- LAYOUT' + String.fromCharCode(10)) < 0 &&
      task.indexOf('<!-- PRIVATE' + String.fromCharCode(10)) < 0);
    check('export: file() отдаёт полный документ', PNS.export.file(p).indexOf('<!-- LAYOUT') > 0);
  }

  function testValidate() {
    var res = PNS.validate.validate(brokenProject());
    var codes = {};
    res.issues.forEach(function (i) { codes[i.code] = 1; });
    var all = ['isolated', 'empty', 'noTitle', 'contradiction', 'cycle', 'tooManyLinks',
      'deepGroup', 'longNode', 'ambiguousLink', 'duplicateTitle', 'badWiki',
      'emptyTerm', 'statusConflict', 'danglingLink'];
    var missing = all.filter(function (c) { return !codes[c]; });
    check('validate: найдены все 14 классов проблем', missing.length === 0, missing.join(','));
    check('validate: итоговый риск высокий', res.risk === 'high', res.risk);
    check('validate: ошибок хотя бы 3', res.errors >= 3, res.errors);

    var clean = PNS.validate.validate(cleanProject());
    check('validate: на корректной схеме нет ошибок (err=0)', clean.errors === 0,
      clean.issues.map(function (i) { return i.code; }).join(','));
  }

  function testTokensMarkdown() {
    check('tokens: кириллица оценивается', PNS.tokens.estimate('Привет, мир') > 0);
    check('tokens: пустая строка = 0', PNS.tokens.estimate('') === 0);
    check('tokens: лимит контекста', PNS.tokens.ctxLimit('8k') === 8192 &&
      PNS.tokens.ctxLimit('128k') === 131072 && PNS.tokens.ctxLimit('чушь') === 131072);
    var p = cleanProject();
    check('tokens: объект > 0', PNS.tokens.forObject(p.nodes[0]) > 0);

    var html = PNS.md.render('**жирный** и <script>alert(1)</script>');
    check('md: экранирует опасный html', html.indexOf('<script>') < 0, html);
    check('md: размечает жирный', html.indexOf('<strong>') >= 0);
    check('md: esc вырезает теги', PNS.md.esc('<b>').indexOf('<b>') < 0);
    check('md: toText возвращает текст', typeof PNS.md.toText('a **b**') === 'string');
  }

  function testLayoutGeomIds() {
    var p = cleanProject();
    var before = p.nodes.map(function (n) { return n.x + ':' + n.y; }).join('|');
    PNS.layout.autolayout(p);
    var after = p.nodes.map(function (n) { return n.x + ':' + n.y; }).join('|');
    check('layout: autolayout даёт конечные координаты',
      p.nodes.every(function (n) { return isFinite(n.x) && isFinite(n.y); }));
    check('layout: autolayout что-то двигает', after !== before);
    check('layout: snapVal по сетке 20', PNS.layout.snapVal(23) === 20 && PNS.layout.snapVal(30) === 40);

    var r = { x: 0, y: 0, w: 10, h: 10 };
    check('geom: center', G.center(r).x === 5 && G.center(r).y === 5);
    check('geom: contains', G.contains(r, 5, 5) && !G.contains(r, 11, 5));
    check('geom: overlap', G.overlap(r, { x: 5, y: 5, w: 3, h: 3 }) && !G.overlap(r, { x: 20, y: 0, w: 1, h: 1 }));
    check('geom: edgePoint на границе', G.edgePoint(r, { x: 100, y: 5 }).x === 10);

    var stub = { nodes: [{ id: 'n7' }, { id: 'n2' }], groups: [], notes: [], links: [] };
    check('ids: следующий id = максимум + 1', PNS.ids.next(stub, 'node') === 'n8');
    check('ids: префиксы по видам', PNS.ids.kindOf('g3') === 'frame' && PNS.ids.kindOf('w1') === 'window' &&
      PNS.ids.kindOf('s5') === 'note' && PNS.ids.kindOf('l2') === 'link');

    var p2 = cleanProject();
    var f = p2.groups[0];
    check('geom: владелец нода внутри рамки', G.ownerOf(p2, p2.nodes[0]) === f.id ||
      G.ownerOf(p2, p2.nodes[0]) === p2.groups[1].id);
    check('geom: вложенность 3 уровней', G.depth(p2, p2.groups[1].id) === 2, G.depth(p2, p2.groups[1].id));
  }

  /* только Node: здесь трогаем PNS.state (в браузере это съело бы автосохранение) */
  function testPasteClipNodeOnly() {
    if (!isNode) return;
    PNS.state.project = cleanProject();
    PNS.state.resetHistory();
    var before = PNS.state.project.nodes.length;
    var data = {
      nodes: [{
        k: 'node', id: 'n100', title: 'Вставка', md: '', x: 10, y: 10, w: 200, h: 100,
        color: '', tags: [], status: '', collapsed: false, locked: false, inPrompt: true, readOrder: null
      }],
      groups: [], notes: [], links: []
    };
    PNS.state.pasteClip(data, 500, 500);
    var pasted = PNS.state.project.nodes[PNS.state.project.nodes.length - 1];
    check('pasteClip: нод добавился', PNS.state.project.nodes.length === before + 1);
    check('pasteClip: id перегенерирован', pasted.id !== 'n100', pasted.id);
    check('pasteClip: координаты перенесены в точку вставки', pasted.x === 500 && pasted.y === 500,
      pasted.x + '/' + pasted.y);
    check('pasteClip: история наросла (можно отменить)', PNS.state.canUndo());
    PNS.state.undo();
    check('pasteClip: undo убирает вставку', PNS.state.project.nodes.length === before);
  }

  function run() {
    total = 0; passed = 0; lines = [];
    try {
      testRoundtrip();
      testExport();
      testValidate();
      testTokensMarkdown();
      testLayoutGeomIds();
      testPasteClipNodeOnly();
    } catch (e) {
      total++;
      lines.push('FAIL исключение: ' + (e && e.stack || e));
    }
    if (root.console) {
      lines.forEach(function (l) {
        if (l.indexOf('FAIL') === 0) console.error('[selftest] ' + l);
        else console.log('[selftest] ' + l);
      });
    }
    return { total: total, passed: passed, failed: total - passed, lines: lines };
  }

  var api = { run: run, fixtures: { clean: cleanProject, broken: brokenProject } };
  PNS.selftest = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
