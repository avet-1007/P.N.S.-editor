/* voice.js — голосовой ввод: распознавание речи встроенным движком браузера. */
(function (PNS) {
  'use strict';
  var U = PNS.util;

  var pop = null, ta = null, note = null, dot = null;
  var rec = null, listening = false, openFlag = false;
  var wantListen = false;   // пользователь хочет диктовать (не жал «Стоп»)
  var SR = null;

  function build() {
    SR = window.SpeechRecognition || window.webkitSpeechRecognition || null;
    pop = PNS.el('div', 'voice-pop');
    pop.innerHTML =
      '<h4><span class="rec-dot" id="voiceDot" style="display:none"></span> Голосовой ввод</h4>' +
      '<textarea class="voice-ta" placeholder="Нажмите «Говорить» и произнесите текст…"></textarea>' +
      '<div class="p-row" style="margin-top:8px">' +
      '<button class="btn btn-primary" data-va="rec">Говорить</button>' +
      '<button class="btn" data-va="copy">Скопировать</button>' +
      '<button class="btn" data-va="node">В нод</button>' +
      '<button class="btn btn-ghost" data-va="close">Закрыть</button>' +
      '</div>' +
      '<div class="voice-note" id="voiceNote"></div>';
    document.getElementById('hud').appendChild(pop);
    ta = pop.querySelector('.voice-ta');
    note = pop.querySelector('#voiceNote');
    dot = pop.querySelector('#voiceDot');

    if (!SR) {
      note.textContent = 'Распознавание речи недоступно в этом браузере. Текст можно диктовать в другом приложении и вставить сюда (Ctrl+V).';
    } else {
      note.textContent = 'Диктация использует штатный движок браузера (в Chrome — облачный). Редактор сам по себе ничего в сеть не отправляет.';
    }

    pop.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-va]');
      if (!b) return;
      var a = b.getAttribute('data-va');
      if (a === 'rec') listening ? stopRec() : startRec();
      else if (a === 'copy') {
        PNS.copyText(ta.value).then(function (ok) {
          PNS.ui.toast(ok ? 'Текст скопирован в буфер' : 'Не удалось скопировать', ok ? 'ok' : 'err');
        });
      } else if (a === 'node') insertToNode();
      else if (a === 'close') api.close();
    });
    pop.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.stopPropagation(); api.close(); }
      e.stopPropagation();
    });
  }

  function setUi() {
    if (!pop) return;
    var btn = pop.querySelector('[data-va="rec"]');
    if (btn) btn.textContent = listening ? 'Стоп' : 'Говорить';
    if (dot) dot.style.display = listening ? '' : 'none';
  }

  function startRec() {
    if (!SR) { PNS.ui.toast('Распознавание речи недоступно', 'err'); return; }
    if (listening) return;
    try {
      rec = new SR();
    } catch (e) {
      PNS.ui.toast('Не удалось запустить распознавание', 'err');
      return;
    }
    rec.lang = 'ru-RU';
    rec.interimResults = true;
    rec.continuous = true;
    var base = ta.value ? ta.value.replace(/\s+$/, '') + ' ' : '';
    var stalled = false;      // фатальная ошибка — перезапуск не поможет
    var accum = '';           // финальный текст ПРЕДЫДУЩИХ сессий — не теряется никогда
    var sessionFin = '';      // финалы текущей сессии
    wantListen = true;
    /* Текст = база + всё, что уже зафиксировано, + финалы текущей сессии
       + хвостовой кусок. Каждый раз пересобирается из ВСЕХ пришедших
       результатов — ни одно слово не выбрасывается, а при автоперезапуске
       движка (после паузы) прошлые сессии не затираются, а дописываются. */
    function compose(e) {
      var fin = '', inter = '';
      for (var i = 0; i < e.results.length; i++) {
        var r = e.results[i];
        if (r.isFinal) fin += r[0].transcript + ' ';
        else inter = r[0].transcript;      // хвостовой промежуточный кусок
      }
      sessionFin = fin;
      var v = base + accum + fin + inter;
      if (ta.value !== v) ta.value = v;
      ta.scrollTop = ta.scrollHeight;
    }
    rec.onresult = compose;
    rec.onerror = function (e) {
      listening = false;
      setUi();
      if (e.error === 'not-allowed') {
        stalled = true;
        note.textContent = 'Нет доступа к микрофону — разрешите его в настройках браузера.';
      } else if (e.error === 'network') {
        stalled = true;
        note.textContent = 'Движок распознавания недоступен офлайн — текст можно вставить вручную.';
      } else if (e.error === 'no-speech') {
        note.textContent = 'Не расслышал речи — продолжайте говорить.';
      } else if (e.error !== 'aborted') {
        note.textContent = 'Ошибка распознавания: ' + e.error;
      }
    };
    rec.onend = function () {
      // закрепляем текст завершившейся сессии — при перезапуске он не исчезнет
      accum += sessionFin;
      sessionFin = '';
      var v = base + accum;
      if (ta.value !== v) ta.value = v;
      ta.scrollTop = ta.scrollHeight;
      // движок останавливается после паузы — перезапускаемся, чтобы не потерять слова
      if (wantListen && !stalled) {
        listening = false;
        setTimeout(function () {
          if (!wantListen || stalled) return;
          try {
            rec.start();
            listening = true;
            setUi();
          } catch (e2) { /* сессия ещё жива */ }
        }, 250);
        return;
      }
      listening = false;
      setUi();
    };
    try {
      rec.start();
      listening = true;
      setUi();
      note.textContent = 'Говорите — текст появится в поле.';
    } catch (e) {
      note.textContent = 'Не удалось начать запись.';
    }
  }

  function stopRec() {
    wantListen = false;
    if (!rec) return;
    try { rec.stop(); } catch (e) { /* уже остановлено */ }
    listening = false;
    setUi();
  }

  function insertToNode() {
    var text = String(ta.value || '').trim();
    if (!text) { PNS.ui.toast('Пусто — сначала надиктуйте текст'); return; }
    var sel = PNS.state.selection;
    var obj = sel.length === 1 ? PNS.geom.find(PNS.state.project, sel[0]) : null;
    if (!obj || obj.k === 'link') { PNS.ui.toast('Выберите один нод — ответ уйдёт в него'); return; }
    PNS.state.mutate(function () {
      obj.md = (obj.md ? String(obj.md).replace(/\s+$/, '') + '\n\n' : '') + text;
    }, 'Голосовой ввод');
    PNS.nodes.renderOne(obj.id);
    PNS.panel.render();
    PNS.ui.toast('Добавлено в «' + (obj.title || obj.id) + '»', 'ok');
  }

  var api = PNS.voice = {
    init: function () { SR = window.SpeechRecognition || window.webkitSpeechRecognition || null; },
    isOpen: function () { return openFlag; },
    open: function () {
      if (!pop) build();
      openFlag = true;
      pop.classList.add('on');
      setTimeout(function () { ta.focus(); }, 40);
    },
    close: function () {
      if (!pop) return;
      stopRec();
      openFlag = false;
      pop.classList.remove('on');
    },
    toggle: function () { openFlag ? api.close() : api.open(); }
  };
})(window.PNS);
