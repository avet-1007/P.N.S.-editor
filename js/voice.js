/* voice.js — голосовой ввод: распознавание речи встроенным движком браузера. */
(function (PNS) {
  'use strict';
  var U = PNS.util, T = PNS.T;

  var pop = null, ta = null, note = null, dot = null;
  var rec = null, listening = false, openFlag = false;
  var wantListen = false;   // пользователь хочет диктовать (не жал «Стоп»)
  var SR = null;

  function build() {
    SR = window.SpeechRecognition || window.webkitSpeechRecognition || null;
    pop = PNS.el('div', 'voice-pop');
    pop.innerHTML =
      '<h4><span class="rec-dot" id="voiceDot" style="display:none"></span> ' + T('Voice input') + '</h4>' +
      '<textarea class="voice-ta" placeholder="' + T('Press «Speak» and dictate your text…') + '"></textarea>' +
      '<div class="p-row" style="margin-top:8px">' +
      '<button class="btn btn-primary" data-va="rec">' + T('Speak') + '</button>' +
      '<button class="btn" data-va="copy">' + T('Copy') + '</button>' +
      '<button class="btn" data-va="node">' + T('To node') + '</button>' +
      '<button class="btn btn-ghost" data-va="close">' + T('Close') + '</button>' +
      '</div>' +
      '<div class="voice-note" id="voiceNote"></div>';
    document.getElementById('hud').appendChild(pop);
    ta = pop.querySelector('.voice-ta');
    note = pop.querySelector('#voiceNote');
    dot = pop.querySelector('#voiceDot');

    // статическая подсказка о доступности распознавания
    noteDefault();

    pop.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-va]');
      if (!b) return;
      var a = b.getAttribute('data-va');
      if (a === 'rec') listening ? stopRec() : startRec();
      else if (a === 'copy') {
        PNS.copyText(ta.value).then(function (ok) {
          PNS.ui.toast(ok ? T('Text copied to clipboard') : T('Failed to copy'), ok ? 'ok' : 'err');
        });
      } else if (a === 'node') insertToNode();
      else if (a === 'close') api.close();
    });
    pop.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.stopPropagation(); api.close(); }
      e.stopPropagation();
    });
  }

  /* подсказка по умолчанию (до старта распознавания) */
  function noteDefault() {
    if (!note) return;
    note.textContent = !SR
      ? T('Speech recognition is unavailable in this browser. You can dictate text in another app and paste it here (Ctrl+V).')
      : T('Dictation uses the browser\'s built-in engine (in Chrome — cloud). The editor itself sends nothing to the network.');
  }

  function setUi() {
    if (!pop) return;
    var btn = pop.querySelector('[data-va="rec"]');
    if (btn) btn.textContent = listening ? T('Stop') : T('Speak');
    if (dot) dot.style.display = listening ? '' : 'none';
  }

  function startRec() {
    if (!SR) { PNS.ui.toast(T('Speech recognition unavailable'), 'err'); return; }
    if (listening) return;
    try {
      rec = new SR();
    } catch (e) {
      PNS.ui.toast(T('Failed to start recognition'), 'err');
      return;
    }
    rec.lang = PNS.i18n.voiceLang();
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
        note.textContent = T('No microphone access — allow it in your browser settings.');
      } else if (e.error === 'network') {
        stalled = true;
        note.textContent = T('The recognition engine is unavailable offline — you can paste the text manually.');
      } else if (e.error === 'no-speech') {
        note.textContent = T('Didn\'t catch any speech — keep talking.');
      } else if (e.error !== 'aborted') {
        note.textContent = T('Recognition error: ') + e.error;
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
      note.textContent = T('Speak — your text will appear in the field.');
    } catch (e) {
      note.textContent = T('Couldn\'t start recording.');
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
    if (!text) { PNS.ui.toast(T('Empty — dictate some text first')); return; }
    var sel = PNS.state.selection;
    var obj = sel.length === 1 ? PNS.geom.find(PNS.state.project, sel[0]) : null;
    if (!obj || obj.k === 'link') { PNS.ui.toast(T('Select a single node — the answer will go into it')); return; }
    PNS.state.mutate(function () {
      obj.md = (obj.md ? String(obj.md).replace(/\s+$/, '') + '\n\n' : '') + text;
    }, T('Voice input'));
    PNS.nodes.renderOne(obj.id);
    PNS.panel.render();
    PNS.ui.toast(T('Added to ') + '«' + (obj.title || obj.id) + '»', 'ok');
  }

  var api = PNS.voice = {
    init: function () {
      SR = window.SpeechRecognition || window.webkitSpeechRecognition || null;
      // смена языка — пересобрать подсказки открытого окна диктовки
      PNS.bus.on('lang', function () {
        if (!pop) return;
        var h = pop.querySelector('h4');
        if (h) h.innerHTML = '<span class="rec-dot" id="voiceDot" style="display:none"></span> ' + T('Voice input');
        dot = pop.querySelector('#voiceDot');
        if (dot) dot.style.display = listening ? '' : 'none';
        if (ta) ta.placeholder = T('Press «Speak» and dictate your text…');
        var btns = pop.querySelectorAll('[data-va]');
        for (var i = 0; i < btns.length; i++) {
          var a = btns[i].getAttribute('data-va');
          if (a === 'rec') btns[i].textContent = listening ? T('Stop') : T('Speak');
          else if (a === 'copy') btns[i].textContent = T('Copy');
          else if (a === 'node') btns[i].textContent = T('To node');
          else if (a === 'close') btns[i].textContent = T('Close');
        }
        if (note && !listening) noteDefault();
      });
    },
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
