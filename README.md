# P.N.S.-editor — Prompt Node System

<p align="center">
  <img src="logo.png" alt="P.N.S. — Prompt Node System logo" width="160">
</p>

![Status](https://img.shields.io/badge/status-active-2ea44f?style=for-the-badge)
![Offline](https://img.shields.io/badge/Offline-100%20%25-2ea043?style=for-the-badge)
![License](https://img.shields.io/badge/License-AG--PFL_III-0969da?style=for-the-badge)
![JavaScript](https://img.shields.io/badge/JavaScript-Vanilla-f7df1e?style=for-the-badge&logo=javascript&logoColor=000)
![Dependencies](https://img.shields.io/badge/dependencies-zero%20build-ff9f43?style=for-the-badge)

**Author & Copyright Holder:** Ավետ Գյոնջյան Շավարշի (Avet Shavarshi Gyonjyan)
**Primary Governing Law:** Republic of Armenia

---

## 📖 Overview

**P.N.S.-editor** is an offline visual editor for prompts. You draw a scheme — nodes, links, frames, windows and sticky notes — and the editor assembles it into a structured markdown file (`.pns.md`): a prompt you can hand directly to an LLM agent.

The editor is **fully offline**: one `index.html` (all CSS inline) plus plain `<script src>` files in `js/`. No CDNs, no network requests, no bundlers, no ES modules, no analytics. Your data lives in `localStorage` and in `.pns.md` files.

> 🌐 **Try it live:** [**avet-1007.github.io/P.N.S.-editor**](https://avet-1007.github.io/P.N.S.-editor/) — or simply double-click `index.html` locally. Nothing to install.

---

## ✨ Features

<table>
  <tr>
    <td width="50%" valign="top">

**🧩 Ten tools & ten link types**
Tools `0–9` (select, node, link, group, note, voice, status, read order, check, preview) and typed arrows: `→ ← ↔ = ≈ ≠ ⊂ ⇢ ⊥ ⇒`.

    </td>
    <td width="50%" valign="top">

**🪄 Prompt export**
Copy the whole project, the selection, or a single task as a ready prompt (`Ctrl+E`), or download it as a file.

    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">

**🗣️ Voice dictation**
Speak — the text is transcribed and accumulates across sessions, so no word is lost on engine restart.

    </td>
    <td width="50%" valign="top">

**✅ Scheme validation**
14 classes of problems, jump-to-issue in one click, overall risk score, and a heuristic reviewer.

    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">

**🗂️ `.pns.md` round-trip**
The file is both document and data source — edit it by hand, load it back, the structure survives one-to-one.

    </td>
    <td width="50%" valign="top">

**🧭 Navigation aids**
Minimap, search (`Ctrl+F`), focus mode, auto-layout, snapshots with diff & restore, token counter.

    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">

**📁 Folder sync**
Open a folder — the editor lists every `*.pns.md` and rewrites files in place (Chromium; plain download in Firefox).

    </td>
    <td width="50%" valign="top">

**🌍 Four interface languages**
English (default), Հայերեն, Русский, 中文 — switch from the ⚙️ settings menu; the document format stays canonical Russian.

    </td>
  </tr>
</table>

---

## 🚀 Getting Started

### Run locally

```bash
git clone https://github.com/avet-1007/P.N.S.-editor.git
cd P.N.S.-editor
```

Then **open `index.html` directly** in Chrome / Edge — no server required. Firefox works too (File System Access API is unavailable there, so folder sync falls back to plain downloads).

### Run online

Visit **[avet-1007.github.io/P.N.S.-editor](https://avet-1007.github.io/P.N.S.-editor/)** — GitHub Pages serves the very same `index.html`.

### Self-test

Add **`#selftest`** to the address (`index.html#selftest`) — the built-in test suite runs 50 checks and writes the result to the console.

---

## 📄 File Format

The `.pns.md` file is simultaneously the human-readable document and the machine-readable source:

```markdown
# PNS-DOCUMENT
(instruction header for the AI)

## PROJECT
project description in markdown

## GLOSSARY
- term: definition

## GROUP g1: Frame title
### NODE n1: Title [DONE]
Tags: core, test
node body in markdown

## LINKS
n1 → n2 : "link caption"

<!-- PRIVATE
{ hidden nodes, settings, snapshots — never exported }
-->

<!-- LAYOUT
{ coordinates, sizes, camera, link paths — never exported }
-->
```

- **Round-trip is exact:** save → reload → the structure is preserved one-to-one.
- `PRIVATE` and `LAYOUT` blocks never reach the AI prompt; hidden nodes stay in the file but not in the prompt.
- Full Russian guide: [`GUIDE.ru.md`](./GUIDE.ru.md).

---

## 🧩 Architecture

```text
P.N.S.-editor/
├── index.html        UI layout + all CSS (single file)
├── js/
│   ├── i18n.js       translation core (en / hy / ru / zh)
│   ├── lang/         dictionary fragments per module
│   ├── core.js       namespace, events, geometry, icons, base UI
│   ├── state.js      model, selection, undo/redo, autosave
│   ├── canvas.js     camera, zoom-to-cursor, integer transforms
│   ├── nodes.js      node rendering & measuring
│   ├── links.js      arrow geometry & rendering
│   ├── tools.js      tools 0–9, mouse & hotkeys
│   ├── panel.js      left panel, glossary, snapshots, settings
│   ├── main.js       status bar, dialogs, boot
│   └── …             markdown, pns-format, export, validate,
│                     tokens, layout, voice, minimap, review…
├── README.md         this file
├── GUIDE.ru.md       full Russian user guide
└── LICENSE.md        AG-PFL Edition III
```

- Modules are plain IIFE files sharing `window.PNS`; pure modules (`markdown`, `pns-format`, `export`, `validate`, `tokens`, `layout`, `state`) also work in Node via `module.exports`.
- Icons are inline SVG, fonts are system fonts — zero external resources, zero requests.

---

## 📜 License

Distributed under the **Avet Gyonjyan Personal Freedom License, Edition III (AG-PFL III)** — free for individuals, education and small business; Large Organizations, paid SaaS and closed-source redistribution require prior written consent. See [`LICENSE.md`](./LICENSE.md) for full terms.

SPDX: `LicenseRef-AG-PFL-III`

---

<div align="center">
  <sub>© 2024–2026 <a href="https://github.com/avet-1007">Ավետ Գյոնջյան Շավարշի (Avet Shavarshi Gyonjyan)</a> · Licensed under <a href="./LICENSE.md">AG-PFL Edition III</a></sub>
</div>
