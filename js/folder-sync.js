/* folder-sync.js — синхронизация с папкой: открыть/сохранить .pns.md через File System Access API.
   Если браузер API не поддерживает (Firefox) — запасной путь: обычное открытие и скачивание файла. */
(function (PNS) {
  'use strict';
  var U = PNS.util;

  var dirHandle = null, fileHandle = null, fileName = null;
  var cachedFiles = [];

  function dirSupported() { return typeof window.showDirectoryPicker === 'function'; }
  function saveSupported() { return typeof window.showSaveFilePicker === 'function'; }

  function eachEntry(iter, acc) {
    return iter.next().then(function (r) {
      if (r.done) return acc;
      acc.push(r.value);
      return eachEntry(iter, acc);
    });
  }

  function listFiles() {
    if (!dirHandle) return Promise.resolve([]);
    var acc = [];
    try {
      return eachEntry(dirHandle.values(), acc).then(function (all) {
        cachedFiles = all.filter(function (e) {
          return e.kind === 'file' && /\.pns\.md$/i.test(e.name);
        });
        return cachedFiles;
      });
    } catch (e) {
      return Promise.resolve([]);
    }
  }

  function showWarnings(res) {
    if (res.warnings && res.warnings.length) {
      var msg = res.warnings.slice(0, 3).join(' ');
      PNS.ui.toast(msg + (res.warnings.length > 3 ? '…' : ''), 'err', 4200);
    }
  }

  function openHandle(handle) {
    return handle.getFile().then(function (file) {
      return file.text();
    }).then(function (text) {
      var res = PNS.fmt.parse(text);
      if (res.error) { PNS.ui.toast(res.error, 'err'); return false; }
      fileHandle = handle;
      fileName = handle.name;
      PNS.state.setProject(res.project);
      showWarnings(res);
      PNS.ui.toast('Открыт файл ' + handle.name, 'ok');
      return true;
    }).catch(function (e) {
      PNS.ui.toast('Не удалось прочитать файл: ' + (e && e.message || e), 'err');
      return false;
    });
  }

  function write(text) {
    if (!fileHandle) return Promise.resolve(false);
    return fileHandle.createWritable().then(function (w) {
      return w.write(text).then(function () { return w.close(); });
    }).then(function () {
      PNS.ui.toast('Сохранено в ' + fileName, 'ok');
      return true;
    }).catch(function (e) {
      PNS.ui.toast('Ошибка записи: ' + (e && e.message || e), 'err');
      return false;
    });
  }

  function showFileList(files) {
    var body = '<div class="hint" style="margin-bottom:8px">Папка: ' +
      U.esc(dirHandle ? dirHandle.name : '—') + ' · файлов .pns.md: ' + files.length + '</div>';
    if (!files.length) {
      body += '<div class="hint">В папке пока нет файлов .pns.md — сохраните текущий проект, чтобы создать первый.</div>';
    }
    files.forEach(function (f, i) {
      body += '<div class="backlink" data-fi="' + i + '">' + U.esc(f.name) + '</div>';
    });
    var m = PNS.ui.modal({
      title: 'Файлы папки',
      body: body,
      buttons: [
        { label: 'Сохранить сюда', kind: 'primary', onClick: function (a) { a.close(); saveToDirectory(); } },
        { label: 'Закрыть' }
      ]
    });
    m.body.addEventListener('click', function (e) {
      var it = e.target.closest && e.target.closest('[data-fi]');
      if (!it) return;
      var f = files[+it.getAttribute('data-fi')];
      m.close();
      openHandle(f);
    });
  }

  function openDirectory() {
    if (!dirSupported()) { PNS.ui.toast('Папка недоступна в этом браузере — используйте «Открыть файл»', 'err'); return; }
    window.showDirectoryPicker({ mode: 'readwrite' }).then(function (h) {
      dirHandle = h;
      return listFiles();
    }).then(function (files) {
      showFileList(files);
    }).catch(function (e) {
      if (e && (e.name === 'AbortError' || e.name === 'NotAllowedError')) return;
      PNS.ui.toast('Не удалось открыть папку: ' + (e && e.message || e), 'err');
    });
  }

  function saveToDirectory() {
    var text = PNS.export.file(PNS.state.project);
    if (fileHandle) { write(text); return; }
    if (!saveSupported()) { PNS.main.download(text, fileName || 'project.pns.md'); return; }
    window.showSaveFilePicker({
      suggestedName: fileName || 'project.pns.md',
      types: [{ description: 'PNS-документ', accept: { 'text/markdown': ['.md'] } }]
    }).then(function (h) {
      fileHandle = h;
      fileName = h.name;
      return write(text);
    }).catch(function (e) {
      if (e && (e.name === 'AbortError' || e.name === 'NotAllowedError')) return;
      PNS.ui.toast('Не удалось сохранить: ' + (e && e.message || e), 'err');
    });
  }

  function closeDir() {
    dirHandle = null;
    fileHandle = null;
    fileName = null;
    cachedFiles = [];
    PNS.ui.toast('Папка отсоединена');
  }

  PNS.folder = {
    init: function () { /* обработчики вешаются по мере использования */ },
    supported: function () { return dirSupported(); },
    canWrite: function () { return !!fileHandle; },
    fileName: function () { return fileName; },
    dirName: function () { return dirHandle ? dirHandle.name : null; },

    /* запись текущего проекта в открытый файл */
    writeCurrent: function () { return write(PNS.export.file(PNS.state.project)); },

    /* «Сохранить как…»: выбор файла с диска либо скачивание */
    pickSave: function (text, name) {
      if (!saveSupported()) { PNS.main.download(text, name); return Promise.resolve(false); }
      return window.showSaveFilePicker({
        suggestedName: name,
        types: [{ description: 'PNS-документ', accept: { 'text/markdown': ['.md'] } }]
      }).then(function (h) {
        fileHandle = h;
        fileName = h.name;
        return write(text);
      }).catch(function (e) {
        if (e && (e.name === 'AbortError' || e.name === 'NotAllowedError')) return false;
        PNS.ui.toast('Не удалось сохранить: ' + (e && e.message || e), 'err');
        return false;
      });
    },

    /* пункт меню тулбара «Папка» */
    menu: function (x, y) {
      var items = [];
      if (dirSupported()) {
        items.push({
          label: dirHandle ? 'Сменить папку…' : 'Открыть папку…', ic: 'folder',
          onClick: openDirectory
        });
        items.push({ label: 'Сохранить файл в папку…', ic: 'save', onClick: saveToDirectory });
        if (cachedFiles.length || dirHandle) {
          items.push({ label: 'Файлы папки…', ic: 'doc', onClick: function () {
            listFiles().then(showFileList);
          } });
        }
        if (dirHandle) items.push({ label: 'Закрыть папку', ic: 'close', onClick: closeDir });
        items.push({ sep: true });
        items.push({ header: dirHandle ? 'Папка: ' + dirHandle.name : 'Папка не выбрана' });
      } else {
        items.push({ header: 'Папка: недоступно в этом браузере' });
        items.push({ label: 'Открыть файл…', ic: 'open', onClick: function () { PNS.main.openFile(); } });
        items.push({ label: 'Сохранить как…', ic: 'save', onClick: function () { PNS.main.saveFileAs(); } });
      }
      PNS.ui.menu(x, y, items);
    }
  };
})(window.PNS);
