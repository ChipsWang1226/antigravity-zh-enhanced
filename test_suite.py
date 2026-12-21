#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Antigravity 深度融合引擎自动化验证套件与性能基准测试 (test_suite.py)
使用 macOS 自带 JavaScriptCore 运行完整注入脚本，检验：
  1. JS 语法零错误
  2. 核心 27 项混合模式断言与动态正则
  3. 增量词条、标点/省略号/冒号归一化、日期/相对时间、模型名保留
  4. [ EN | 中文 ] WeakMap 无损往返切换 + localStorage / ipcRenderer 双写持久化
  5. 默认 'native' 原版外观、5 套主题秒切、独立字体混搭与模拟跨重启恢复（含旧版 ag.v10.* 键迁移）
  6. TanStack Router 设置弹窗死锁自愈
  7. 10,000 节点 DOM 批处理性能压测 (< 50 ms)
"""

import json
import os
import struct
import subprocess
import sys
import tempfile

import antigravity_patcher

JSC_PATH = "/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc"


def build_test_js(compiled_v10_js: str) -> str:
    harness_head = r"""
const window = globalThis;
window.top = window;
const Node = { TEXT_NODE: 3, ELEMENT_NODE: 1 };
const NodeFilter = {
  SHOW_ELEMENT: 1,
  SHOW_TEXT: 4,
  FILTER_ACCEPT: 1,
  FILTER_REJECT: 2,
  FILTER_SKIP: 3
};
if (typeof console === 'undefined') {
  var console = {
    log: (...a) => print(a.join(' ')),
    error: (...a) => print('ERR: ' + a.join(' ')),
    warn: (...a) => print('WARN: ' + a.join(' '))
  };
}
if (typeof performance === 'undefined') {
  var performance = { now: () => Date.now() };
}

// Persistent mock storage across simulated restarts
const __memLocalStorage = Object.create(null);
const __memDiskStorage = Object.create(null);
function Storage() {}
Storage.prototype.getItem = function (k) {
  return Object.prototype.hasOwnProperty.call(this, k) ? this[k] : null;
};
Storage.prototype.setItem = function (k, v) {
  this[k] = String(v);
};
Storage.prototype.removeItem = function (k) {
  delete this[k];
};
const localStorage = new Storage();
window.localStorage = localStorage;
window.Storage = Storage;

let __metricsSubCalls = [];
let __openEditorCalls = [];
let __openBrowserCalls = [];
let __uiLangIpcCalls = [];
let __taQueryCalls = [];
let __npPredictCalls = [];
let __rehydrateToggleCalls = [];
let __mainWorldExecCount = 0;
let __ipcListeners = Object.create(null);
function __emitIpc(ch, payload) {
  const list = __ipcListeners[ch] || [];
  for (let i = 0; i < list.length; i++) {
    list[i]({}, payload);
  }
}
const __userBundleMock = {
  version: '__EXPECTED_BUILD_ID__',
  enabled: true,
  preset: 'native',
  darkPreset: 'onyx',
  installedLocale: 'zh-CN',
  metricsMode: 'compact',
  contextLimit: 256000,
  contextLimitOverride: 0,
  modules: {
    i18n: true,
    metrics: true,
    tokenAnalytics: true,
    contextMenu: true,
    composerWaxSeal: true,
    deadlockHealer: true,
    zoomShortcuts: true,
    customCss: true,
    customJs: true,
    quotaBar: true,
    nextPrompt: true,
    googleFonts: false,
    coldBootHealer: false,
    cdpAutoRelaunch: false
  },
  themeVars: {},
  darkThemeVars: {},
  rehydrateEnabled: true,
  nextPromptHasApiKey: false,
  nextPromptModel: 'gemini-2.5-flash',
  customCss: '/* __AG_PLUGIN_QUOTA_BAR_START__ */\n.ag-qb-test{opacity:1;}\n/* __AG_PLUGIN_QUOTA_BAR_END__ */\n.ag-user-extra{color:red;}',
  customJs: 'window.__ag_test_main_runs = (window.__ag_test_main_runs || 0) + 1; ctx.onCleanup(function(){ window.__ag_test_main_cleaned = (window.__ag_test_main_cleaned || 0) + 1; });',
  customJsHash: 'hash-v1',
  i18nOverride: { 'Custom Test Word': '测试覆盖词' },
  installedEditors: [{ id: 'cursor', label: 'Cursor', scheme: 'cursor' }],
  customFonts: ['LXGW WenKai'],
  config: { enabled: true, preset: 'native', darkPreset: 'onyx' },
  sqliteAvailable: true
};

const electron_1 = {
  webFrame: {
    executeJavaScript(code) {
      __mainWorldExecCount++;
      try {
        return Promise.resolve(new Function(code)());
      } catch (e) {
        return Promise.reject(e);
      }
    }
  },
  ipcRenderer: {
    sendSync(ch) {
      if (ch === 'storage:get-items-sync') return Object.assign({}, __memDiskStorage);
      if (ch === 'v10:user-config:read-sync') return __userBundleMock;
      return null;
    },
    send(ch, payload) {
      if (ch === 'v10:metrics:subscribe') __metricsSubCalls.push(payload);
      else if (ch === 'v10:open-in-editor') __openEditorCalls.push(payload);
      else if (ch === 'v10:open-in-browser') __openBrowserCalls.push(payload);
      else if (ch === 'v10:ui-lang:set') __uiLangIpcCalls.push(payload);
    },
    on(ch, fn) {
      if (!__ipcListeners[ch]) __ipcListeners[ch] = [];
      __ipcListeners[ch].push(fn);
    },
    removeListener(ch, fn) {
      if (!__ipcListeners[ch]) return;
      __ipcListeners[ch] = __ipcListeners[ch].filter(x => x !== fn);
    },
    invoke(ch, payload) {
      if (ch === 'storage:update-items' && payload && typeof payload === 'object') {
        for (const k of Object.keys(payload)) {
          if (payload[k] === null) delete __memDiskStorage[k];
          else __memDiskStorage[k] = payload[k];
        }
        return Promise.resolve();
      }
      if (ch === 'v10:token-analytics:query') {
        __taQueryCalls.push(payload);
        return Promise.resolve({ ok: true, data: { version: 1, facts: [], dailySummary: [], projects: [], conversations: {} } });
      }
      if (ch === 'v10:next-prompt:predict') {
        __npPredictCalls.push(payload);
        return Promise.resolve({ ok: true, suggestion: '继续运行测试并验证结果', source: 'local', model: 'local' });
      }
      if (ch === 'v10:rehydrate:toggle') {
        __rehydrateToggleCalls.push(Boolean(payload));
        return Promise.resolve({ ok: true, enabled: Boolean(payload) });
      }
      return Promise.resolve();
    }
  }
};

let __replacedUrl = null;
window.location = {
  protocol: 'http:',
  hostname: '127.0.0.1',
  href: 'http://127.0.0.1:54321/?settingsOpen=true&settingsScreen=General',
  search: '?settingsOpen=true&settingsScreen=General',
  origin: 'http://127.0.0.1:54321'
};
window.history = {
  state: {},
  replaceState(_s, _t, nextUrl) {
    __replacedUrl = String(nextUrl);
    window.location.href = __replacedUrl;
    const qIdx = __replacedUrl.indexOf('?');
    window.location.search = qIdx >= 0 ? __replacedUrl.slice(qIdx) : '';
  }
};
if (typeof URL === 'undefined') {
  globalThis.URL = class MockURL {
    constructor(str) {
      const qIdx = str.indexOf('?');
      this.base = qIdx >= 0 ? str.slice(0, qIdx) : str;
      const qs = qIdx >= 0 ? str.slice(qIdx + 1) : '';
      const map = new Map();
      if (qs) {
        for (const part of qs.split('&')) {
          if (!part) continue;
          const eq = part.indexOf('=');
          if (eq >= 0) map.set(decodeURIComponent(part.slice(0, eq)), decodeURIComponent(part.slice(eq + 1)));
          else map.set(decodeURIComponent(part), '');
        }
      }
      this.searchParams = {
        delete: (k) => map.delete(k),
        get: (k) => map.get(k) ?? null,
        has: (k) => map.has(k),
        _map: map
      };
    }
    toString() {
      const pairs = [];
      for (const [k, v] of this.searchParams._map.entries()) {
        pairs.push(encodeURIComponent(k) + '=' + encodeURIComponent(v));
      }
      return pairs.length ? this.base + '?' + pairs.join('&') : this.base;
    }
  };
}

const __selCache = new Map();
function compileSelectorList(sel) {
  let cached = __selCache.get(sel);
  if (cached) return cached;
  const parts = [];
  let cur = '';
  let br = 0, pr = 0, q = '';
  for (let i = 0; i < sel.length; i++) {
    const c = sel[i];
    if (q) {
      cur += c;
      if (c === q && sel[i - 1] !== '\\') q = '';
      continue;
    }
    if (c === '"' || c === "'") { q = c; cur += c; }
    else if (c === '[') { br++; cur += c; }
    else if (c === ']') { if (br > 0) br--; cur += c; }
    else if (c === '(') { pr++; cur += c; }
    else if (c === ')') { if (pr > 0) pr--; cur += c; }
    else if (c === ',' && br === 0 && pr === 0) { if (cur.trim()) parts.push(cur.trim()); cur = ''; }
    else cur += c;
  }
  if (cur.trim()) parts.push(cur.trim());

  // Pre-compile each selector part for fast matching (mimicking native C++ fast-path)
  const compiled = { tags: new Set(), ids: new Set(), classes: new Set(), attrs: [], complex: [] };
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (p.includes(' ') || (p.includes('.') && !p.startsWith('.')) || (p.includes('[') && !p.startsWith('['))) {
      compiled.complex.push(p);
    } else if (p.startsWith('#')) {
      compiled.ids.add(p.slice(1));
    } else if (p.startsWith('.')) {
      compiled.classes.add(p.slice(1));
    } else if (p.startsWith('[') && p.endsWith(']')) {
      const inner = p.slice(1, -1);
      const mEq = inner.match(/^([A-Za-z0-9_-]+)(?:([\^*]?)=["']?([^"']*)["']?)?$/);
      if (mEq) {
        compiled.attrs.push({ attr: mEq[1], op: mEq[2] || (inner.includes('=') ? '=' : ''), val: mEq[3] });
      } else {
        compiled.complex.push(p);
      }
    } else {
      compiled.tags.add(p.toLowerCase());
    }
  }
  __selCache.set(sel, compiled);
  return compiled;
}

function matchSingleSelector(el, sel) {
  if (!el || el.nodeType !== 1 || !sel) return false;
  const s = sel.trim();
  if (!s) return false;
  if (s.includes(' ') && !s.includes('[')) {
    const parts = s.split(/\s+/);
    if (!matchSingleSelector(el, parts[parts.length - 1])) return false;
    let cur = el.parentElement;
    for (let i = parts.length - 2; i >= 0; i--) {
      while (cur && !matchSingleSelector(cur, parts[i])) cur = cur.parentElement;
      if (!cur) return false;
      cur = cur.parentElement;
    }
    return true;
  }
  if (s.startsWith('#')) return el.id === s.slice(1);
  if (s.startsWith('.')) return el.classList.contains(s.slice(1));
  if (/^[a-z0-9]+$/i.test(s)) return el.tagName.toLowerCase() === s.toLowerCase();
  if (s.startsWith('[') && s.endsWith(']')) {
    if (s.includes('][')) {
      const segs = s.match(/\[[^\]]+\]/g);
      return !!(segs && segs.length > 1 && segs.every(seg => matchSingleSelector(el, seg)));
    }
    const inner = s.slice(1, -1);
    const mEq = inner.match(/^([A-Za-z0-9_-]+)(?:([\^*]?)=["']?([^"']*)["']?)?$/);
    if (!mEq) return false;
    const attr = mEq[1];
    const op = mEq[2] || (inner.includes('=') ? '=' : '');
    const val = mEq[3];
    const actual = el.getAttribute(attr);
    if (!op && !inner.includes('=')) return actual !== null;
    if (actual === null) return false;
    if (op === '^') return actual.startsWith(val);
    if (op === '*') return actual.includes(val);
    return actual === val;
  }
  const mTagAttr = s.match(/^([a-z0-9]+)(\[[^\]]+\])$/i);
  if (mTagAttr) return el.tagName.toLowerCase() === mTagAttr[1].toLowerCase() && matchSingleSelector(el, mTagAttr[2]);
  const mTagCls = s.match(/^([a-z0-9]+)\.([A-Za-z0-9_-]+)$/i);
  if (mTagCls) return el.tagName.toLowerCase() === mTagCls[1].toLowerCase() && el.classList.contains(mTagCls[2]);
  return false;
}

function elMatches(el, selectorList) {
  if (!el || el.nodeType !== 1) return false;
  const c = compileSelectorList(selectorList);
  if (c.tags.size > 0 && c.tags.has(el.tagName.toLowerCase())) return true;
  if (el._hasId && c.ids.has(el.id)) return true;
  if (el._hasClasses && c.classes.size > 0) {
    for (const cls of c.classes) {
      if (el.classList.contains(cls)) return true;
    }
  }
  if (el._hasAttrs && c.attrs.length > 0) {
    for (let i = 0; i < c.attrs.length; i++) {
      const rule = c.attrs[i];
      const actual = el.getAttribute(rule.attr);
      if (actual === null) continue;
      if (!rule.op) return true;
      if (rule.op === '^' ? actual.startsWith(rule.val) : rule.op === '*' ? actual.includes(rule.val) : actual === rule.val) {
        return true;
      }
    }
  }
  if (c.complex.length > 0 && (el._hasAttrs || el._hasClasses)) {
    for (let i = 0; i < c.complex.length; i++) {
      if (matchSingleSelector(el, c.complex[i])) return true;
    }
  }
  return false;
}

const __idRegistry = new Map();
const __docListeners = {};
const __winListeners = {};
window.addEventListener = (ev, fn) => {
  if (!__winListeners[ev]) __winListeners[ev] = [];
  __winListeners[ev].push(fn);
};
window.removeEventListener = (ev, fn) => {
  if (!__winListeners[ev]) return;
  __winListeners[ev] = __winListeners[ev].filter(x => x !== fn);
};

function makeEl(tag, text, opts = {}) {
  const attrs = Object.assign({}, opts.attrs || {});
  if (opts.role) attrs.role = opts.role;
  if (opts.id) attrs.id = opts.id;
  const classes = Array.isArray(opts.classes) ? opts.classes.slice() : [];
  const listeners = {};
  const el = {
    nodeType: 1,
    tagName: tag.toUpperCase(),
    _hasAttrs: Object.keys(attrs).length > 0,
    _hasClasses: classes.length > 0,
    _hasId: !!attrs.id,
    isConnected: true,
    disabled: false,
    value: opts.value || '',
    selected: !!opts.selected,
    label: opts.label || '',
    sheet: { disabled: false },
    isContentEditable: !!opts.editable,
    style: {
      length: 0,
      setProperty() {},
      removeProperty() {},
      getPropertyValue() { return ''; }
    },
    classList: {
      contains: c => classes.includes(c),
      add: c => { if (!classes.includes(c)) { classes.push(c); el._hasClasses = true; } },
      remove: c => { const i = classes.indexOf(c); if (i >= 0) classes.splice(i, 1); el._hasClasses = classes.length > 0; }
    },
    parentElement: opts.parent || null,
    get parentNode() { return this.parentElement; },
    childNodes: [],
    get children() { return this.childNodes.filter(c => c.nodeType === 1); },
    get firstElementChild() { return this.children[0] || null; },
    get nextElementSibling() {
      if (!this.parentElement) return null;
      const sibs = this.parentElement.children;
      const idx = sibs.indexOf(this);
      return idx >= 0 && idx + 1 < sibs.length ? sibs[idx + 1] : null;
    },
    get nextSibling() {
      if (!this.parentElement) return null;
      const sibs = this.parentElement.childNodes;
      const idx = sibs.indexOf(this);
      return idx >= 0 && idx + 1 < sibs.length ? sibs[idx + 1] : null;
    },
    focus: () => {
      if (typeof document !== 'undefined') document.activeElement = el;
    },
    dispatchEvent: (ev) => {
      const t = ev && ev.type ? String(ev.type) : '';
      if (t && listeners[t]) {
        for (const fn of listeners[t].slice()) {
          try { fn(ev); } catch (e) {}
        }
      }
      if (ev && ev.bubbles && t && __docListeners[t]) {
        for (const fn of __docListeners[t].slice()) {
          try { fn(ev); } catch (e) {}
        }
      }
      return true;
    },
    get id() { return attrs.id || ''; },
    set id(v) { attrs.id = v; el._hasId = !!v; if (v) __idRegistry.set(v, el); },
    get className() { return classes.join(' '); },
    set className(v) { classes.length = 0; String(v || '').split(/\s+/).filter(Boolean).forEach(x => classes.push(x)); el._hasClasses = classes.length > 0; },
    getAttribute: k => (Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null),
    setAttribute: (k, v) => {
      attrs[k] = String(v);
      el._hasAttrs = true;
      if (k === 'id' && v) { el._hasId = true; __idRegistry.set(String(v), el); }
    },
    hasAttribute: k => Object.prototype.hasOwnProperty.call(attrs, k),
    removeAttribute: k => { delete attrs[k]; el._hasAttrs = Object.keys(attrs).length > 0; },
    getBoundingClientRect: () => ({ width: 800, height: 600, top: 0, left: 0, right: 800, bottom: 600, x: 0, y: 0 }),
    getClientRects: () => [{ width: 800, height: 600, top: 0, left: 0, right: 800, bottom: 600 }],
    matches: sel => elMatches(el, sel),
    contains: n => {
      let cur = n;
      while (cur) {
        if (cur === el) return true;
        cur = cur.parentElement;
      }
      return false;
    },
    closest: sel => {
      let cur = el;
      while (cur) {
        if (elMatches(cur, sel)) return cur;
        cur = cur.parentElement;
      }
      return null;
    },
    querySelectorAll: sel => {
      const res = [];
      const walkAll = n => {
        for (const c of n.childNodes) {
          if (c.nodeType === 1) {
            if (elMatches(c, sel)) res.push(c);
            walkAll(c);
          }
        }
      };
      walkAll(el);
      return res;
    },
    querySelector: sel => el.querySelectorAll(sel)[0] || null,
    appendChild: ch => {
      if (ch.parentElement) {
        const idx = ch.parentElement.childNodes.indexOf(ch);
        if (idx >= 0) ch.parentElement.childNodes.splice(idx, 1);
      }
      ch.parentElement = el;
      el.childNodes.push(ch);
      if (ch.id) __idRegistry.set(ch.id, ch);
      return ch;
    },
    insertBefore: (ch, ref) => {
      if (!ref) return el.appendChild(ch);
      if (ch.parentElement) {
        const oldIdx = ch.parentElement.childNodes.indexOf(ch);
        if (oldIdx >= 0) ch.parentElement.childNodes.splice(oldIdx, 1);
      }
      ch.parentElement = el;
      const idx = el.childNodes.indexOf(ref);
      if (idx >= 0) el.childNodes.splice(idx, 0, ch);
      else el.childNodes.push(ch);
      if (ch.id) __idRegistry.set(ch.id, ch);
      return ch;
    },
    remove: () => {
      if (el.id && __idRegistry.get(el.id) === el) __idRegistry.delete(el.id);
      if (el.parentElement) {
        const idx = el.parentElement.childNodes.indexOf(el);
        if (idx >= 0) el.parentElement.childNodes.splice(idx, 1);
        el.parentElement = null;
      }
    },
    addEventListener: (ev, fn) => {
      if (!listeners[ev]) listeners[ev] = [];
      listeners[ev].push(fn);
    },
    click: () => {
      const ev = { target: el, preventDefault() {}, stopPropagation() {} };
      if (__docListeners.click) {
        for (const fn of __docListeners.click) fn(ev);
      }
      if (listeners.click) {
        for (const fn of listeners.click) fn(ev);
      }
    },
    get textContent() {
      if (this.childNodes.length) return this.childNodes.map(c => c.nodeType === 3 ? c.nodeValue : c.textContent).join(' ');
      return this._text || '';
    },
    set textContent(v) {
      this.childNodes = [{ nodeType: 3, nodeValue: String(v), textContent: String(v), parentElement: this }];
    }
  };
  if (attrs.id) __idRegistry.set(attrs.id, el);
  if (text !== undefined && text !== null) {
    const tn = {
      nodeType: 3,
      _val: String(text),
      get nodeValue() { return this._val; },
      set nodeValue(v) { this._val = String(v); },
      get textContent() { return this._val; },
      set textContent(v) { this._val = String(v); },
      parentElement: el
    };
    el.childNodes.push(tn);
  }
  for (const ch of (opts.children || [])) {
    el.appendChild(ch);
  }
  return el;
}

const headEl = makeEl('head');
const settingsBrowser = makeEl('span', 'Browser');
const settingsKeepInMenu = makeEl('span', 'Keep In Menu Bar');
const settingsScreenReader = makeEl('span', 'Screen Reader Mode');
const settingsEarlyStage = makeEl('p', 'Try out early-stage features before they ship. These may be changed or removed at any time. These features are experimental, and we make no guarantees about performance or functionality.');
const settingsDialog = makeEl('div', null, {
  role: 'dialog',
  classes: ['settings-modal-container'],
  children: [
    makeEl('span', 'General'),
    makeEl('span', 'Appearance'),
    makeEl('span', 'Shortcuts'),
    settingsBrowser,
    settingsKeepInMenu,
    settingsScreenReader,
    settingsEarlyStage,
  ]
});

const addCtxBrowser = makeEl('span', 'Browser');
const addCtxFiles = makeEl('span', 'Files');
const addCtxActions = makeEl('span', 'Actions');
const addCtxPopup = makeEl('div', null, {
  role: 'menu',
  children: [
    makeEl('div', 'Add Context'),
    addCtxFiles,
    makeEl('span', 'Folders'),
    makeEl('span', 'Mentions'),
    addCtxActions,
    addCtxBrowser,
    makeEl('span', 'Drive'),
    makeEl('span', 'Set up'),
  ]
});

const slashCmdPopup = makeEl('div', null, {
  role: 'listbox',
  children: [
    makeEl('div', null, { role: 'option', children: [makeEl('span', 'goal'), makeEl('span', 'Run until the specified goal is completely finished.')] }),
    makeEl('div', null, { role: 'option', children: [makeEl('span', 'deep'), makeEl('span', 'Experimental. Invoke the deep agent to plan, build, verify complex coding tasks.')] }),
    makeEl('div', null, { role: 'option', children: [makeEl('span', 'review'), makeEl('span', 'Experimental. Invoke the review agent to audit code changes, surface bugs, and verify correctness.')] }),
    makeEl('div', null, { role: 'option', children: [makeEl('span', 'teamwork'), makeEl('span', 'Preview the multi-agent teamwork workflow.')] }),
    makeEl('div', null, { role: 'option', children: [makeEl('span', 'compact'), makeEl('span', 'Compact the conversation now (summarize history to free up the context window).')] }),
    makeEl('div', null, { role: 'option', children: [makeEl('span', 'automation'), makeEl('span', 'Interactive guide to design and create a scheduled background automation. Use this skill when the user wants to create an automated or recurring scheduled task (e.g. "summarize my emails every morning", "every Monday send me a to-do list"). Also triggered by the /automation slash command.')] }),
  ]
});

const quotaPopup = makeEl('div', null, {
  role: 'dialog',
  children: [
    makeEl('span', 'Usage'),
    makeEl('span', 'Gemini Models'),
    makeEl('span', 'Weekly limit'),
    makeEl('span', '5h limit'),
    makeEl('span', 'Claude and GPT models'),
    makeEl('span', 'Model Quota'),
    makeEl('span', 'Resets in 2h'),
    makeEl('span', 'Weekly limit, resets in 3d'),
  ]
});

// Also outside popup to verify hardcoded regexes were removed
const outsideResetsIn = makeEl('span', 'Resets in 2h');
const outsideWeeklyReset = makeEl('span', 'Weekly limit, resets in 3d');

const sandboxPopup = makeEl('div', null, {
  role: 'menu',
  children: [
    makeEl('div', 'Local Permissions'),
    makeEl('span', 'Turbo'),
    makeEl('span', 'Run all commands without restrictions.'),
    makeEl('span', 'Auto'),
    makeEl('span', 'Automatically decide if commands run.'),
    makeEl('span', 'Auto (Preview)'),
  ]
});

const breadcrumbProject = makeEl('a', null, {
  attrs: { 'data-testid': 'breadcrumb-segment', 'aria-label': 'Project: Settings', href: '/p/settings' },
  children: [makeEl('span', 'Settings')]
});

const settingsTriggerBtn = makeEl('button', 'Settings', { attrs: { 'data-testid': 'settings-button' } });

const sidebar = makeEl('aside', null, {
  children: [
    makeEl('span', 'New Conversation'),
    makeEl('span', 'Automations'),
    makeEl('span', 'Customizations'),
    makeEl('span', 'Demo Workspace'),
    makeEl('span', 'Sample App v2.1'),
    makeEl('span', 'How To Add Skill'),
    makeEl('span', 'Greeting And Hello'),
    makeEl('span', 'Documents'),
    makeEl('span', 'Downloads'),
    makeEl('button', 'Open IDE'),
    breadcrumbProject,
    settingsTriggerBtn,
  ]
});

const dynamicArea = makeEl('div', null, {
  children: [
    makeEl('span', 'Show 8 breakdowns'),
    makeEl('span', 'Hide 1 breakdown'),
    makeEl('span', '+3 attachments'),
    makeEl('span', '(Steps 1–5)'),
    makeEl('span', 'Agent finished: build_app'),
    makeEl('p', 'Configure agent execution,\n  queued message delivery, and permissions.'),
  ]
});

const v10ExtraArea = makeEl('div', null, {
  children: [
    makeEl('span', 'Ask /btw'),
    makeEl('span', 'Fork in Current Workspace'),
    makeEl('span', 'Live chat'),
    makeEl('span', 'Workspace + Worktree'),
    makeEl('span', 'Swarm Worker'),
    makeEl('span', 'Google Drive'),
    makeEl('span', 'General:'),
    makeEl('span', '5m ago'),
    makeEl('span', 'Updated May 1, 10:30 AM'),
    makeEl('span', 'Thought for 12s'),
    makeEl('span', 'Orchestrator (Neon)'),
    makeEl('span', 'Gemini 3.8 Flash (Medium)'),
    makeEl('button', null, { attrs: { 'aria-label': 'Select model, current: Orchestrator (Neon)' } }),
    makeEl('span', 'Loading…'),
    makeEl('span', 'Loading...'),
    makeEl('span', 'Adding…'),
    makeEl('span', 'Checking availability...'),
    makeEl('span', 'Build on Google\u2019s developer platforms, including Android, Chrome, Gemini, and Google Cloud.'),
    makeEl('span', 'Custom Test Word'),
    makeEl('span', 'Fork'),
    makeEl('span', 'Fork in Current Folder'),
    makeEl('span', 'Fork in New Git Worktree'),
  ]
});

const quotaBarWidget = makeEl('div', null, {
  id: 'ag-sidebar-quota-wrap',
  attrs: { 'data-ag-quota-ui': '1' },
  children: [makeEl('span', 'Weekly'), makeEl('span', 'Custom Test Word')]
});

const codeBlock = makeEl('code', 'Settings');
const inputEl = makeEl('textarea', 'General', { attrs: { placeholder: 'Ask anything, @ to mention, / for actions' } });

const bodyEl = makeEl('body', null, {
  children: [
    settingsDialog, addCtxPopup, slashCmdPopup, quotaPopup, outsideResetsIn, outsideWeeklyReset,
    sandboxPopup, sidebar, dynamicArea, v10ExtraArea, quotaBarWidget, codeBlock, inputEl
  ]
});
const root = makeEl('html', null, { children: [headEl, bodyEl] });

const document = {
  readyState: 'complete',
  activeElement: null,
  documentElement: root,
  head: headEl,
  body: bodyEl,
  getElementsByTagName: tag => (tag.toLowerCase() === 'head' ? [headEl] : []),
  getElementById: id => __idRegistry.get(id) || null,
  querySelectorAll: sel => root.querySelectorAll(sel),
  querySelector: sel => root.querySelectorAll(sel)[0] || null,
  createElement: tag => makeEl(tag),
  createElementNS: (_ns, tag) => makeEl(tag),
  createTreeWalker: (twRoot, whatToShow, filter) => {
    const flat = [];
    function collect(node) {
      for (const ch of node.childNodes) {
        if (ch.nodeType === 1) {
          let decision = NodeFilter.FILTER_ACCEPT;
          if (filter && typeof filter.acceptNode === 'function') {
            decision = filter.acceptNode(ch);
          }
          if (decision === NodeFilter.FILTER_REJECT) continue;
          if (decision === NodeFilter.FILTER_ACCEPT && (whatToShow & NodeFilter.SHOW_ELEMENT)) {
            flat.push(ch);
          }
          collect(ch);
        } else if (ch.nodeType === 3 && (whatToShow & NodeFilter.SHOW_TEXT)) {
          let decision = NodeFilter.FILTER_ACCEPT;
          if (filter && typeof filter.acceptNode === 'function') {
            decision = filter.acceptNode(ch);
          }
          if (decision === NodeFilter.FILTER_ACCEPT) flat.push(ch);
        }
      }
    }
    collect(twRoot);
    let idx = -1;
    const walker = {
      currentNode: null,
      nextNode() {
        idx++;
        if (idx < flat.length) {
          walker.currentNode = flat[idx];
          return walker.currentNode;
        }
        return null;
      }
    };
    return walker;
  },
  addEventListener: (ev, fn) => {
    if (!__docListeners[ev]) __docListeners[ev] = [];
    __docListeners[ev].push(fn);
  },
  removeEventListener: (ev, fn) => {
    if (!__docListeners[ev]) return;
    __docListeners[ev] = __docListeners[ev].filter(x => x !== fn);
  },
  dispatchEvent: (ev) => {
    if (!ev || !ev.type) return true;
    const list = (__docListeners[ev.type] || []).slice();
    for (let i = 0; i < list.length; i++) {
      try { list[i](ev); } catch (e) {}
    }
    return true;
  }
};

let __lastI18nObserverCb = null;
class MutationObserver {
  constructor(cb) {
    this.cb = cb;
  }
  observe(target, opts) {
    if (target === bodyEl && opts && opts.characterData) {
      __lastI18nObserverCb = this.cb;
    }
  }
  disconnect() {}
}
const __rafQueue = [];
function requestAnimationFrame(fn) {
  __rafQueue.push(fn);
  return __rafQueue.length;
}
function cancelAnimationFrame() {}
function flushMockRafs() {
  let guard = 0;
  while (__rafQueue.length > 0 && guard < 20) {
    guard++;
    const fn = __rafQueue.shift();
    try { fn(); } catch (e) {}
  }
}
function setTimeout(fn, _ms) { return 1; }
function clearTimeout() {}
function setInterval() { return 1; }
function clearInterval() {}
function CustomEvent(name, init) { this.type = name; this.detail = init && init.detail; }
"""

    harness_tail = r"""
let failures = 0;
function assertEq(name, actual, expected) {
  if (actual !== expected) {
    console.log('FAIL:', name, '| actual:', JSON.stringify(actual), '| expected:', JSON.stringify(expected));
    failures++;
  } else {
    console.log('PASS:', name, '->', JSON.stringify(actual));
  }
}
function assertTrue(name, cond) {
  if (!cond) {
    console.log('FAIL:', name, '| cond=false');
    failures++;
  } else {
    console.log('PASS:', name, '-> true');
  }
}

// --- 1. V9 27 Core Assertions ---
assertEq('Patch installed marker', window.__antigravity_zh_installed, true);
assertEq('Patch version marker', window.__antigravity_zh_patch_version, '__EXPECTED_BUILD_ID__');
assertEq('Settings Browser -> 浏览器', settingsBrowser.childNodes[0].textContent, '浏览器');
assertEq('Settings Keep In Menu Bar', settingsKeepInMenu.childNodes[0].textContent, '常驻顶部菜单栏');
assertEq('Settings Screen Reader Mode', settingsScreenReader.childNodes[0].textContent, '屏幕阅读器模式');
assertTrue('Settings Early-stage features', settingsEarlyStage.childNodes[0].textContent.startsWith('抢先体验'));

assertEq('AddContext Browser translated', addCtxBrowser.childNodes[0].textContent, '浏览器');
assertEq('AddContext Files translated', addCtxFiles.childNodes[0].textContent, '文件');
assertEq('AddContext Actions translated', addCtxActions.childNodes[0].textContent, '快捷指令 (/)');

assertEq('Quota Usage translated', quotaPopup.childNodes[0].childNodes[0].textContent, '用量');
assertEq('Quota Weekly limit translated', quotaPopup.childNodes[2].childNodes[0].textContent, '每周限额');
assertEq('Quota 5h limit translated', quotaPopup.childNodes[3].childNodes[0].textContent, '5 小时限额');
assertEq('Quota Model Quota translated inside popup', quotaPopup.childNodes[5].childNodes[0].textContent, '模型基础配额');
assertEq('Quota Resets in 2h translated inside popup', quotaPopup.childNodes[6].childNodes[0].textContent, '2 小时后重置');
assertEq('Quota Weekly limit resets translated inside popup', quotaPopup.childNodes[7].childNodes[0].textContent, '每周限额，3 天后重置');
assertEq('Outside Resets in 2h translated', outsideResetsIn.childNodes[0].textContent, '2 小时后重置');
assertEq('Outside Weekly limit resets translated', outsideWeeklyReset.childNodes[0].textContent, '每周限额，3 天后重置');

assertEq('Sandbox Turbo stays English', sandboxPopup.childNodes[1].childNodes[0].textContent, 'Turbo');
assertTrue('Sandbox Turbo desc translated', sandboxPopup.childNodes[2].childNodes[0].textContent.includes('直接执行'));
assertEq('Sandbox Auto stays English', sandboxPopup.childNodes[3].childNodes[0].textContent, 'Auto');
assertEq('Sandbox Auto (Preview) stays English', sandboxPopup.childNodes[5].childNodes[0].textContent, 'Auto (Preview)');
assertEq('Open IDE stays English', sidebar.childNodes[9].childNodes[0].textContent, 'Open IDE');
assertEq('User project Demo Workspace untouched', sidebar.childNodes[3].childNodes[0].textContent, 'Demo Workspace');
assertEq('User project Sample App v2.1 untouched', sidebar.childNodes[4].childNodes[0].textContent, 'Sample App v2.1');
assertEq('Breadcrumb project name untouched', breadcrumbProject.childNodes[0].childNodes[0].textContent, 'Settings');
assertEq('macOS Documents untouched', sidebar.childNodes[7].childNodes[0].textContent, 'Documents');
assertEq('macOS Downloads untouched', sidebar.childNodes[8].childNodes[0].textContent, 'Downloads');

assertEq('Show 8 breakdowns', dynamicArea.childNodes[0].childNodes[0].textContent, '展开 8 项明细');
assertEq('Hide 1 breakdown', dynamicArea.childNodes[1].childNodes[0].textContent, '收起 1 项明细');
assertEq('+3 attachments', dynamicArea.childNodes[2].childNodes[0].textContent, '+3 个附件');
assertEq('(Steps 1–5)', dynamicArea.childNodes[3].childNodes[0].textContent, '（第 1–5 步）');
assertTrue('Agent finished: build_app', dynamicArea.childNodes[4].childNodes[0].textContent.includes('build_app') && /[\u4e00-\u9fff]/.test(dynamicArea.childNodes[4].childNodes[0].textContent));
assertTrue('Multi-line whitespace normalization', dynamicArea.childNodes[5].childNodes[0].textContent.includes('配置智能体执行'));

assertEq('Code block untouched', codeBlock.childNodes[0].textContent, 'Settings');
assertEq('Textarea value untouched', inputEl.childNodes[0].textContent, 'General');
assertTrue('Textarea placeholder translated', inputEl.getAttribute('placeholder').includes('输入问题或任务'));

// --- 2. V10 Incremental Entries, Normalization, Model Preservation ---
assertEq('V10 Ask /btw', v10ExtraArea.childNodes[0].childNodes[0].textContent, '支线提问 (/btw)');
assertEq('V10 Fork in Current Workspace', v10ExtraArea.childNodes[1].childNodes[0].textContent, '在当前工作区中 Fork');
assertEq('V10 Live chat (V9 preserved)', v10ExtraArea.childNodes[2].childNodes[0].textContent, '实时对话');
assertEq('V10 Workspace + Worktree (V9 preserved)', v10ExtraArea.childNodes[3].childNodes[0].textContent, '工作区 + 工作树');
assertEq('V10 Swarm Worker', v10ExtraArea.childNodes[4].childNodes[0].textContent, '蜂群协作者');
assertEq('V10 Google Drive stays brand English', v10ExtraArea.childNodes[5].childNodes[0].textContent, 'Google Drive');
assertEq('V10 Colon normalization General:', v10ExtraArea.childNodes[6].childNodes[0].textContent, '通用：');
assertEq('V10 Relative time 5m ago (V9 style)', v10ExtraArea.childNodes[7].childNodes[0].textContent, '5m 前');
assertEq('V10 Updated date untouched (V9 style)', v10ExtraArea.childNodes[8].childNodes[0].textContent, 'Updated May 1, 10:30 AM');
assertEq('V10 Thought for 12s', v10ExtraArea.childNodes[9].childNodes[0].textContent, '思考了 12 秒');
assertEq('V10 Orchestrator (Neon) preserved', v10ExtraArea.childNodes[10].childNodes[0].textContent, 'Orchestrator (Neon)');
assertEq('V10 Gemini 3.8 Flash (Medium) preserved', v10ExtraArea.childNodes[11].childNodes[0].textContent, 'Gemini 3.8 Flash (Medium)');
assertEq('V10 Model aria-label preserves model name', v10ExtraArea.childNodes[12].getAttribute('aria-label'), '模型，当前：Orchestrator (Neon)');
assertEq('V10 Loading…', v10ExtraArea.childNodes[13].childNodes[0].textContent, '正在加载…');
assertEq('V10 Loading...', v10ExtraArea.childNodes[14].childNodes[0].textContent, '正在加载...');
assertEq('V10 Ellipsis swap Adding… -> Adding...', v10ExtraArea.childNodes[15].childNodes[0].textContent, '正在添加...');
assertEq('V10 Ellipsis swap Checking availability... -> …', v10ExtraArea.childNodes[16].childNodes[0].textContent, '正在检查可用性…');
assertEq('V10 Curly apostrophe normalization', v10ExtraArea.childNodes[17].childNodes[0].textContent, '基于 Google 开发者平台构建，包括 Android、Chrome、Gemini 与 Google Cloud。');
assertEq('V10 Fork stays English', v10ExtraArea.childNodes[19].childNodes[0].textContent, 'Fork');
assertEq('V10 Fork in Current Folder', v10ExtraArea.childNodes[20].childNodes[0].textContent, '在当前文件夹中 Fork');
assertEq('V10 Fork in New Git Worktree', v10ExtraArea.childNodes[21].childNodes[0].textContent, '在新的 Git 工作树中 Fork');

// --- 3. [ EN | 中文 ] WeakMap Lossless Round-Trip & Dual Persistence ---
window.__ag_set_ui_lang_fn('en', true);
assertEq('Lang switch EN: data-ag-lang', document.documentElement.getAttribute('data-ag-lang'), 'en');
assertEq('Lang switch EN: localStorage', localStorage.getItem('ag-patch-ui-lang'), 'en');
assertEq('Lang switch EN: ipc disk storage', __memDiskStorage['ag.patch.uiLang'], 'en');
assertEq('Lang switch EN: static text restored', settingsBrowser.childNodes[0].textContent, 'Browser');
assertEq('Lang switch EN: dynamic regex restored', dynamicArea.childNodes[0].childNodes[0].textContent, 'Show 8 breakdowns');
assertEq('Lang switch EN: +3 attachments restored', dynamicArea.childNodes[2].childNodes[0].textContent, '+3 attachments');
assertEq('Lang switch EN: placeholder restored', inputEl.getAttribute('placeholder'), 'Ask anything, @ to mention, / for actions');
assertEq('Lang switch EN: aria-label restored', v10ExtraArea.childNodes[12].getAttribute('aria-label'), 'Select model, current: Orchestrator (Neon)');

window.__ag_set_ui_lang_fn('target', true);
assertEq('Lang switch ZH: data-ag-lang', document.documentElement.getAttribute('data-ag-lang'), 'zh-CN');
assertEq('Lang switch ZH: localStorage', localStorage.getItem('ag-patch-ui-lang'), 'target');
assertEq('Lang switch ZH: static text re-translated', settingsBrowser.childNodes[0].textContent, '浏览器');
assertEq('Lang switch ZH: dynamic regex re-translated', dynamicArea.childNodes[0].childNodes[0].textContent, '展开 8 项明细');
assertTrue('Lang switch ZH: placeholder re-translated', inputEl.getAttribute('placeholder').includes('输入问题或任务'));

// --- 4. Default 'native' Theme & Hot-Switching ---
const customFontsStyle = document.getElementById('ag-custom-fonts');
const fontFacesStyle = document.getElementById('ag-font-faces');
const uiWidgetsStyle = document.getElementById('ag-ui-widgets');
assertEq('Default preset is native', document.documentElement.getAttribute('data-ag-preset'), 'native');
assertEq('Default #ag-custom-fonts disabled', customFontsStyle.disabled, true);
assertEq('Default #ag-font-faces enabled', fontFacesStyle.disabled, false);
assertEq('Default #ag-ui-widgets enabled', uiWidgetsStyle.disabled, false);

window.__ag_set_light_preset_fn('morandi', true);
assertEq('Switch to morandi: data-ag-preset', document.documentElement.getAttribute('data-ag-preset'), 'morandi');
assertEq('Switch to morandi: #ag-custom-fonts enabled', customFontsStyle.disabled, false);
assertEq('Switch to morandi: localStorage', localStorage.getItem('theme-color-flavor'), 'morandi');
assertEq('Switch to morandi: ipc disk', __memDiskStorage['ag.patch.lightPreset'], 'morandi');

window.__ag_set_light_preset_fn('absolutely', true);
assertEq('Switch to absolutely: data-ag-preset', document.documentElement.getAttribute('data-ag-preset'), 'absolutely');
assertEq('Switch to absolutely: #ag-custom-fonts enabled', customFontsStyle.disabled, false);

window.__ag_set_dark_preset_fn('claude-warm', true);
assertEq('Switch dark to claude-warm', document.documentElement.getAttribute('data-ag-dark-preset'), 'claude-warm');
assertEq('Switch dark to claude-warm: ipc disk', __memDiskStorage['ag.patch.darkPreset'], 'claude-warm');

window.__ag_set_dark_preset_fn('onyx', true);
assertEq('Switch dark to onyx', document.documentElement.getAttribute('data-ag-dark-preset'), 'onyx');

window.__ag_set_light_preset_fn('cosmos', true);
window.__ag_set_dark_preset_fn('cosmos', true);
assertEq('Switch to cosmos: data-ag-preset', document.documentElement.getAttribute('data-ag-preset'), 'cosmos');
assertEq('Switch to cosmos: data-ag-dark-preset', document.documentElement.getAttribute('data-ag-dark-preset'), 'cosmos');
assertEq('Switch to cosmos: #ag-custom-fonts enabled', customFontsStyle.disabled, false);
assertEq('Switch to cosmos: localStorage light', localStorage.getItem('theme-color-flavor'), 'cosmos');
assertEq('Switch to cosmos: localStorage dark', localStorage.getItem('theme-dark-flavor'), 'cosmos');
assertTrue(
  'v1.7.1 #ag-ui-widgets includes dual Cosmos button rules',
  uiWidgetsStyle.textContent.includes('data-ag-cosmos-btn="1"') &&
  uiWidgetsStyle.textContent.includes('data-ag-cosmos-dark-btn="1"') &&
  uiWidgetsStyle.textContent.includes('data-ag-active-slot="cosmos-dark"')
);

const mockSysBtn = makeEl('button', null, { attrs: { 'aria-label': 'system' }, children: [makeEl('svg')] });
const mockLightBtn = makeEl('button', null, { attrs: { 'aria-label': 'light' }, children: [makeEl('svg')] });
const mockDarkBtn = makeEl('button', null, { attrs: { 'aria-label': 'dark' }, children: [makeEl('svg')] });
const mockThemeGroup = makeEl('div', null, {
  attrs: { 'data-slot': 'toggle-group' },
  children: [mockSysBtn, mockLightBtn, mockDarkBtn]
});
const origMockGroupMatches = mockThemeGroup.matches;
mockThemeGroup.matches = (sel) => {
  if (sel === '[data-slot="toggle-group"]:not([data-ag-theme-toggle-group="0"])') {
    return mockThemeGroup.getAttribute('data-ag-theme-toggle-group') !== '0';
  }
  if (sel === '[data-slot="toggle-group"]:not([data-ag-theme-toggle-group])') {
    return !mockThemeGroup.hasAttribute('data-ag-theme-toggle-group');
  }
  if (sel === '[data-slot="toggle-group"][data-ag-theme-toggle-group="1"]') {
    return mockThemeGroup.getAttribute('data-ag-theme-toggle-group') === '1';
  }
  return origMockGroupMatches(sel);
};
const mockThemeRow = makeEl('div', null, { children: [makeEl('span', 'Appearance'), mockThemeGroup] });
const mockThemeCard = makeEl('div', null, { classes: ['agy-card'], children: [mockThemeRow] });
bodyEl.appendChild(mockThemeCard);
mockDarkBtn.addEventListener('click', () => {
  bodyEl.classList.add('dark');
  mockDarkBtn.setAttribute('data-pressed', '');
  mockLightBtn.removeAttribute('data-pressed');
  mockSysBtn.removeAttribute('data-pressed');
  window.__ag_sync_preset_fn();
});
mockLightBtn.addEventListener('click', () => {
  bodyEl.classList.remove('dark');
  mockLightBtn.setAttribute('data-pressed', '');
  mockDarkBtn.removeAttribute('data-pressed');
  mockSysBtn.removeAttribute('data-pressed');
  window.__ag_sync_preset_fn();
});
window.__ag_ensure_warm_night_btn_fn(mockThemeGroup, true);
const mockCosLightBtn = mockThemeGroup.querySelector('button[data-ag-cosmos-btn="1"]');
const mockCosDarkBtn = mockThemeGroup.querySelector('button[data-ag-cosmos-dark-btn="1"]');
assertTrue('Dual Cosmos buttons mounted (light & dark)', !!mockCosLightBtn && !!mockCosDarkBtn);
bodyEl.classList.remove('dark');
window.__ag_sync_preset_fn();
assertEq('Cosmos Light highlights cosmos slot', mockThemeGroup.getAttribute('data-ag-active-slot'), 'cosmos');
assertEq('Cosmos Light button aria-pressed=true', mockCosLightBtn.getAttribute('aria-pressed'), 'true');
assertEq('Cosmos Dark button aria-pressed=false in light mode', mockCosDarkBtn.getAttribute('aria-pressed'), 'false');

window.__ag_set_dark_preset_fn('onyx', true);
mockCosDarkBtn.click();
assertEq('Clicking Cosmos Dark switches body to dark mode', bodyEl.classList.contains('dark'), true);
assertEq('Clicking Cosmos Dark sets data-ag-dark-preset=cosmos', document.documentElement.getAttribute('data-ag-dark-preset'), 'cosmos');
assertEq('Cosmos Dark highlights cosmos-dark slot', mockThemeGroup.getAttribute('data-ag-active-slot'), 'cosmos-dark');
assertEq('Cosmos Dark button aria-pressed=true', mockCosDarkBtn.getAttribute('aria-pressed'), 'true');
assertEq('Cosmos Light button aria-pressed=false in dark mode', mockCosLightBtn.getAttribute('aria-pressed'), 'false');

window.__ag_ensure_warm_night_btn_fn(mockThemeGroup, true);
assertEq('forceRemount preserves toggle-group with dual Cosmos buttons', mockThemeGroup.getAttribute('data-ag-theme-toggle-group'), '1');
bodyEl.classList.remove('dark');
mockThemeCard.remove();

window.__ag_set_dark_preset_fn('onyx', true);
window.__ag_set_light_preset_fn('native', true);
assertEq('Switch back to native: data-ag-preset', document.documentElement.getAttribute('data-ag-preset'), 'native');
assertEq('Switch back to native: #ag-custom-fonts disabled', customFontsStyle.disabled, true);

// --- 4.5 Items #1, #2, #3, #5, #8 Integration & Hot-Reload ---
const pluginWidgetsStyle = document.getElementById('ag-user-plugin-widgets');
const userThemeCustomStyle = document.getElementById('antigravity-user-custom-style');
assertTrue('Item #8 #ag-user-plugin-widgets exists & stays enabled in native', !!pluginWidgetsStyle && pluginWidgetsStyle.disabled === false && pluginWidgetsStyle.textContent.includes('.ag-qb-test'));
assertTrue('Item #5 #antigravity-user-custom-style exists & follows native toggle', !!userThemeCustomStyle && userThemeCustomStyle.disabled === true && userThemeCustomStyle.textContent.includes('.ag-user-extra'));
assertTrue('Item #2 Token Analytics CSS mounted in #ag-ui-widgets', uiWidgetsStyle.textContent.includes('ag-token-analytics-panel'));
assertTrue('Item #3 Context Menu CSS & runtime active', uiWidgetsStyle.textContent.includes('ag-ctx-card') && uiWidgetsStyle.textContent.includes('ag-custom-context-submenu') && window.__ag_core_context_menu_active === true);
assertEq('Item #5 Custom override translated', v10ExtraArea.childNodes[18].childNodes[0].textContent, '测试覆盖词');
assertEq('Item #5 __ag_lookup_user_override resolves override', window.__ag_lookup_user_override('Custom Test Word'), '测试覆盖词');
const cmSample = [
  { id: 'unpin-project', label: 'Unpin Project' },
  { id: 'pin-project', label: 'Pin Project' },
  { id: 'copy-project-name', label: 'Copy Project Name' },
  { id: 'project-settings', label: 'Project Settings' },
  { id: 'reveal-in-finder', label: 'Reveal in Finder' },
  { id: 'delete-project', label: 'Delete Project' },
  { id: 'override-item', label: 'Custom Test Word' },
  {
    id: 'move-to-project',
    label: 'Move to Project',
    submenu: [
      { id: 'project-new', label: 'New Project...' },
      { id: 'proj-alpha', label: 'Project Alpha' }
    ]
  }
];
const cmZh = window.__ag_translate_context_menu_items(cmSample, '');
assertEq('Native CM Unpin Project', cmZh[0].label, '取消置顶项目');
assertEq('Native CM Pin Project', cmZh[1].label, '置顶项目');
assertEq('Native CM Copy Project Name', cmZh[2].label, '复制项目名称');
assertEq('Native CM Project Settings', cmZh[3].label, '项目设置');
assertEq('Native CM Reveal in Finder', cmZh[4].label, '在访达中显示');
assertEq('Native CM Delete Project', cmZh[5].label, '删除项目');
assertEq('Native CM User override respected', cmZh[6].label, '测试覆盖词');
assertEq('Native CM Move to Project', cmZh[7].label, '移至项目');
assertEq('Native CM New Project...', cmZh[7].submenu[0].label, '新建项目...');
assertEq('Native CM user-named project preserved', cmZh[7].submenu[1].label, 'Project Alpha');
assertEq('Native CM id preserved', cmZh[0].id, 'unpin-project');
window.__ag_set_ui_lang_fn('en', true);
const cmEn = window.__ag_translate_context_menu_items(cmSample, '');
assertEq('Native CM EN mode keeps English', cmEn[0].label, 'Unpin Project');
assertEq('Native CM EN mode keeps Copy Project Name', cmEn[2].label, 'Copy Project Name');
window.__ag_set_ui_lang_fn('target', true);
assertEq('Item #8 QuotaBar DOM untouched by i18n (Weekly)', quotaBarWidget.childNodes[0].childNodes[0].textContent, 'Weekly');
assertEq('Item #8 QuotaBar DOM untouched by i18n (Custom Test Word)', quotaBarWidget.childNodes[1].childNodes[0].textContent, 'Custom Test Word');
assertTrue('Item #5/#8 Main World custom.js executed via webFrame', __mainWorldExecCount >= 1 && window.__ag_test_main_runs >= 1);

const testCid = '11111111-2222-3333-4444-555555555555';
window.__agRequestMetrics(JSON.stringify([testCid]));
assertTrue('Item #1 __agRequestMetrics forwarded to IPC', __metricsSubCalls.some(x => x.includes(testCid)));
__emitIpc('v10:metrics:update', { cascadeId: testCid, hasData: true, dbFound: true, sig: 's1', inlineHtml: '<span>50t/s</span>', tooltipHtml: '<div>ok</div>' });
assertTrue('Item #1 metrics update cached in __ag_metrics_by_id', !!(window.__ag_metrics_by_id && window.__ag_metrics_by_id[testCid] && window.__ag_metrics_by_id[testCid].hasData));

let __taCallbackData = null;
const __origOnTa = window.__ag_on_token_analytics;
window.__ag_on_token_analytics = (reqId, res) => { __taCallbackData = { reqId, res }; if (typeof __origOnTa === 'function') __origOnTa(reqId, res); };
window.__agRequestTokenAnalytics(JSON.stringify({ reqId: 'ta-test-1', maxDays: 30 }));
assertTrue('Item #2 __agRequestTokenAnalytics forwarded to IPC', __taQueryCalls.length >= 1);

window.__agOpenInEditor(JSON.stringify({ id: 'cursor', fileUrl: 'file:///tmp/a.js', line: 10 }));
window.__agOpenInBrowser('file:///tmp/a.html');
assertTrue('Item #3 __agOpenInEditor forwarded to IPC', __openEditorCalls.length === 1 && __openEditorCalls[0].includes('cursor'));
assertTrue('Item #3 __agOpenInBrowser forwarded to IPC', __openBrowserCalls.length === 1 && __openBrowserCalls[0].includes('a.html'));

let __langEvtCount = 0;
document.addEventListener('__ag_v10_lang_changed', () => { __langEvtCount++; });
window.__ag_set_ui_lang_fn('en', true);
window.__ag_set_ui_lang_fn('target', true);
assertTrue('Item #8/#1 uiLang toggle dispatches __ag_v10_lang_changed & notifies backend IPC', __langEvtCount >= 2 && __uiLangIpcCalls.includes('en') && __uiLangIpcCalls.includes('target'));

__emitIpc('v10:user-config:updated', Object.assign({}, __userBundleMock, {
  customJs: 'window.__ag_test_main_runs = (window.__ag_test_main_runs || 0) + 10;',
  customJsHash: 'hash-v2',
  i18nOverride: { 'Custom Test Word': '热更新覆盖词' }
}));
assertEq('Item #5 Hot-reload cleaned up prior custom.js & re-executed', window.__ag_test_main_cleaned >= 1 && window.__ag_test_main_runs >= 11, true);
assertEq('Item #5 Hot-reload updated i18nOverride live', v10ExtraArea.childNodes[18].childNodes[0].textContent, '热更新覆盖词');

// --- 4.6 V10.2 Decoupled Font Studio & Native PingFang SC ---
assertTrue('V10.2 Font picker CSS mounted in permanent #ag-ui-widgets', uiWidgetsStyle.textContent.includes('.ag-font-select') && uiWidgetsStyle.textContent.includes('.ag-font-size-btn'));
const initFontPrefs = window.__ag_get_font_prefs_fn();
assertTrue(
  'V10.2 Initial font prefs are all default and no override style element',
  initFontPrefs.ui === 'default' &&
  initFontPrefs.chat === 'default' &&
  initFontPrefs.input === 'default' &&
  initFontPrefs.code === 'default' &&
  initFontPrefs.chatSize === 'default' &&
  document.getElementById('ag-v10-font-override') === null
);

const pingfangMix = { ui: 'pingfang', chat: 'anthropic-pingfang', input: 'pingfang', code: 'sf-mono-pingfang', chatSize: '17px' };
window.__ag_set_font_prefs_fn(pingfangMix, true);
const fontOverrideEl = document.getElementById('ag-v10-font-override');
assertTrue('V10.2 #ag-v10-font-override created & enabled in native mode', !!fontOverrideEl && fontOverrideEl.disabled === false);
assertTrue(
  'V10.2 PingFang SC + Anthropic Serif + SF Mono + 17px applied in order',
  fontOverrideEl.textContent.includes('PingFang SC') &&
  fontOverrideEl.textContent.includes('Anthropic Serif') &&
  fontOverrideEl.textContent.includes('SF Mono') &&
  fontOverrideEl.textContent.includes('17px') &&
  fontOverrideEl.textContent.indexOf('SF Mono') > fontOverrideEl.textContent.indexOf('Anthropic Serif')
);
const expectedFontJson = JSON.stringify(pingfangMix);
assertEq('Font prefs persisted to localStorage', localStorage.getItem('ag-patch-font-prefs'), expectedFontJson);
assertEq('Font prefs persisted to Electron IPC storage', __memDiskStorage['ag.patch.fontPrefs'], expectedFontJson);

window.__ag_set_light_preset_fn('morandi', true);
assertEq('V10.2 #ag-v10-font-override stays enabled in morandi mode', document.getElementById('ag-v10-font-override').disabled, false);
window.__ag_set_light_preset_fn('native', true);
assertEq('V10.2 #ag-v10-font-override stays enabled back in native mode', document.getElementById('ag-v10-font-override').disabled, false);

const badFontPrefs = window.__ag_set_font_prefs_fn({ ui: "custom:Bad';color:red\n}" }, false);
const badFontCss = document.getElementById('ag-v10-font-override').textContent;
const uiRuleLine = badFontCss.split('\n').find(line => line.includes('--font-sans:')) || '';
assertTrue(
  'V10.2 Custom font XSS sanitized cleanly',
  badFontPrefs.ui === 'custom:Badcolor:red' && !badFontCss.includes("';color:red") && uiRuleLine.includes("'Badcolor:red'")
);

window.__ag_set_font_prefs_fn({ ui: 'custom:LXGW WenKai' }, false);
assertTrue('V10.2 Valid custom font included in override CSS', document.getElementById('ag-v10-font-override').textContent.includes("'LXGW WenKai'"));

const fontUiGuardEl = makeEl('div', null, {
  attrs: { 'data-ag-font-ui': '1' },
  children: [makeEl('span', 'Settings')]
});
bodyEl.appendChild(fontUiGuardEl);
__lastI18nObserverCb([{ type: 'childList', target: bodyEl, addedNodes: [fontUiGuardEl] }]);
flushMockRafs();
assertEq('V10.2 [data-ag-font-ui] excluded from i18n MutationObserver', fontUiGuardEl.childNodes[0].childNodes[0].textContent, 'Settings');
fontUiGuardEl.remove();

const v239Area = makeEl('div', null, {
  children: [
    makeEl('span', 'Agent emotes'),
    makeEl('span', 'Play hover and status emotes on agent avatars'),
    makeEl('span', 'Guided model selection'),
    makeEl('span', 'Saved Gemini API key ending in abcd'),
    makeEl('span', 'Changes take effect after relaunching Antigravity.'),
    makeEl('span', 'Your 5-hour usage limit has been reached. It will refresh on Dec 9, 2026.'),
    makeEl('span', 'Your quota for Gemini 4 Hydrogen (High) has been reached. Switch to another available model to continue.'),
    makeEl('span', 'Waking in 3 hours.'),
    makeEl('span', 'Until Tomorrow, 9:00 AM.'),
    makeEl('span', 'Account this MCP server uses: work@example.com'),
    makeEl('span', 'Agent permissions preset: Request Review'),
    makeEl('span', 'Run commands in sandbox; ask before sensitive operations.'),
    makeEl('span', 'Bookmark thread'),
    makeEl('span', 'Snooze conversation'),
    makeEl('span', 'Original conversation was deleted'),
    makeEl('span', 'Computer is working')
  ]
});
bodyEl.appendChild(v239Area);
__lastI18nObserverCb([{ type: 'childList', target: bodyEl, addedNodes: [v239Area] }]);
flushMockRafs();
assertEq('2.39.0 Agent emotes', v239Area.childNodes[0].childNodes[0].textContent, '智能体表情动作');
assertEq('2.39.0 Play hover and status emotes', v239Area.childNodes[1].childNodes[0].textContent, '在智能体头像上播放悬停与状态表情动作');
assertEq('2.39.0 Guided model selection', v239Area.childNodes[2].childNodes[0].textContent, '引导式模型选择');
assertEq('2.39.0 Saved Gemini API key', v239Area.childNodes[3].childNodes[0].textContent, '已保存尾号为 abcd 的 Gemini API 密钥');
assertEq('2.39.0 Changes take effect after relaunching', v239Area.childNodes[4].childNodes[0].textContent, '更改将在重启 Antigravity 后生效。');
assertEq('2.39.0 5-hour usage limit refresh', v239Area.childNodes[5].childNodes[0].textContent, '已达到您的 5 小时用量上限，将于 Dec 9, 2026 刷新。');
assertEq('2.39.0 Model quota reached preserves model name', v239Area.childNodes[6].childNodes[0].textContent, '您使用 Gemini 4 Hydrogen (High) 的配额已用尽，请切换至其他可用模型以继续。');
assertEq('2.39.0 Waking in 3 hours', v239Area.childNodes[7].childNodes[0].textContent, '将在 3 小时后唤醒。');
assertEq('2.39.0 Until Tomorrow', v239Area.childNodes[8].childNodes[0].textContent, '直到明天 9:00 AM。');
assertEq('2.39.0 Account MCP server uses', v239Area.childNodes[9].childNodes[0].textContent, '此 MCP 服务器使用的账号：work@example.com');
assertEq('2.39.0 Agent permissions preset', v239Area.childNodes[10].childNodes[0].textContent, '智能体权限预设：Request Review');
assertEq('2.39.0 Sandbox Request Review desc', v239Area.childNodes[11].childNodes[0].textContent, '在沙盒中运行命令；敏感操作前会先询问。');
assertEq('2.39.0 Bookmark thread', v239Area.childNodes[12].childNodes[0].textContent, '收藏话题');
assertEq('2.39.0 Snooze conversation', v239Area.childNodes[13].childNodes[0].textContent, '暂缓提醒此对话');
assertEq('2.39.0 Original conversation was deleted', v239Area.childNodes[14].childNodes[0].textContent, '原始对话已被删除');
assertEq('2.39.0 Computer is working', v239Area.childNodes[15].childNodes[0].textContent, '电脑操控运行中');
v239Area.remove();

const v241Area = makeEl('div', null, {
  children: [
    makeEl('span', 'A password or secure field is on screen'),
    makeEl('span', 'Executed notebook cells'),
    makeEl('span', 'Message queued. Sends after agent finishes working. Actions available: Send Now, Edit, Delete.'),
    makeEl('span', 'Workspace Trust is not available'),
    makeEl('span', 'Waiting to confirm a sensitive action'),
    makeEl('span', 'Antigravity needs Accessibility to use your computer.'),
    makeEl('span', 'example.com\u2019s server IP address could not be found.'),
    makeEl('span', 'Couldn\u2019t verify this app with Antigravity. Allow stays disabled \u2014 retry or deny.'),
    makeEl('span', 'Always isn\u2019t offered for Mail: it can reach your messages, files, or the web.'),
    makeEl('span', 'Message pending. 3 messages pending. Sends after the current step.'),
    makeEl('span', 'Agent permissions preset selector, current: Auto'),
    makeEl('span', 'Added MCP server "figma", but it failed to start: timeout')
  ]
});
bodyEl.appendChild(v241Area);
__lastI18nObserverCb([{ type: 'childList', target: bodyEl, addedNodes: [v241Area] }]);
flushMockRafs();
assertEq('2.41.1 Secure field on screen', v241Area.childNodes[0].childNodes[0].textContent, '屏幕上包含密码或安全字段');
assertEq('2.41.1 Executed notebook cells', v241Area.childNodes[1].childNodes[0].textContent, '已执行 Notebook 单元格');
assertEq('2.41.1 Queued message redesign', v241Area.childNodes[2].childNodes[0].textContent, '消息已排队。将在智能体完成工作后发送。可用操作：立即发送、编辑、删除。');
assertEq('2.41.1 Workspace Trust unavailable', v241Area.childNodes[3].childNodes[0].textContent, '工作区信任不可用');
assertEq('2.41.1 Waiting sensitive action', v241Area.childNodes[4].childNodes[0].textContent, '等待确认敏感操作');
assertEq('2.41.1 Computer Use permission dynamic', v241Area.childNodes[5].childNodes[0].textContent, 'Antigravity 需要“Accessibility”权限才能使用您的电脑。');
assertEq('2.41.1 Curly apostrophe dynamic regex (IP)', v241Area.childNodes[6].childNodes[0].textContent, '找不到 example.com 的服务器 IP 地址。');
assertEq('2.41.1 Curly apostrophe dynamic regex (Couldn’t)', v241Area.childNodes[7].childNodes[0].textContent, '无法通过 Antigravity 验证此应用。“允许”选项将保持停用状态，请重试或拒绝。');
assertEq('2.41.1 Curly apostrophe dynamic regex (isn’t)', v241Area.childNodes[8].childNodes[0].textContent, '未针对 Mail 提供“始终允许”选项：该应用可访问您的消息、文件或网页。');
assertEq('2.41.1 Queued pending count dynamic', v241Area.childNodes[9].childNodes[0].textContent, '消息待发送。共有 3 条待发送消息。将在当前步骤完成后发送。');
assertEq('2.41.1 Permissions preset selector dynamic', v241Area.childNodes[10].childNodes[0].textContent, '智能体权限预设选择器，当前：Auto');
assertEq('2.41.1 MCP server failed to start dynamic', v241Area.childNodes[11].childNodes[0].textContent, '已添加 MCP 服务器“figma”，但未能启动：timeout');
v241Area.remove();

const resetFontRes = window.__ag_reset_font_prefs_fn(true);
assertTrue(
  'V10.2 Reset removes #ag-v10-font-override & restores defaults',
  document.getElementById('ag-v10-font-override') === null &&
  resetFontRes.ui === 'default' &&
  resetFontRes.chat === 'default' &&
  resetFontRes.input === 'default' &&
  resetFontRes.code === 'default' &&
  resetFontRes.chatSize === 'default'
);

// --- 4.7 v1.3 Quota Pill Guard CSS & 2.33.0 Slash Command Localization ---
assertTrue(
  'v1.3 #ag-ui-widgets bundles #ag-titlebar-quota-pill guard & fill: none !important',
  uiWidgetsStyle.textContent.includes('#ag-titlebar-quota-pill') &&
  uiWidgetsStyle.textContent.includes('__AG_QUOTA_BAR_GUARD_START__') &&
  uiWidgetsStyle.textContent.includes('fill: none !important')
);
const slashCmdExpect = [
  ['goal', '持续运行任务，直至指定目标完全达成。'],
  ['deep', '规划、构建与验证'],
  ['review', '代码审查智能体'],
  ['teamwork', '团队协作工作流'],
  ['compact', '立即压缩当前对话'],
  ['automation', '交互式向导']
];
for (let i = 0; i < slashCmdExpect.length; i++) {
  const row = slashCmdPopup.childNodes[i];
  const cmdName = row.childNodes[0].childNodes[0].textContent;
  const cmdDesc = row.childNodes[1].childNodes[0].textContent;
  assertEq('v1.3 Slash cmd name preserved: ' + slashCmdExpect[i][0], cmdName, slashCmdExpect[i][0]);
  assertTrue('v1.3 Slash cmd desc translated: ' + slashCmdExpect[i][0], cmdDesc.includes(slashCmdExpect[i][1]));
}
window.__ag_set_ui_lang_fn('en', true);
assertEq(
  'v1.3 Slash /goal desc restored to EN on toggle',
  slashCmdPopup.childNodes[0].childNodes[1].childNodes[0].textContent,
  'Run until the specified goal is completely finished.'
);
window.__ag_set_ui_lang_fn('target', true);
assertEq(
  'v1.3 Slash /goal desc re-translated to ZH on toggle',
  slashCmdPopup.childNodes[0].childNodes[1].childNodes[0].textContent,
  '持续运行任务，直至指定目标完全达成。'
);
assertEq('v1.3 Add Context Browser translated', addCtxBrowser.childNodes[0].textContent, '浏览器');

// Early-head DCL recovery test for detached ag-user-plugin-widgets
document.body = null;
__runV10BootAgain();
const earlyPluginStyle = document.getElementById('ag-user-plugin-widgets');
if (earlyPluginStyle) earlyPluginStyle.remove();
assertEq('v1.3 Pre-DCL detached plugin style is temporarily null', document.getElementById('ag-user-plugin-widgets'), null);
document.body = bodyEl;
for (const fn of (__winListeners.DOMContentLoaded || []).slice()) {
  try { fn(); } catch (e) {}
}
const recoveredPluginStyle = document.getElementById('ag-user-plugin-widgets');
assertTrue(
  'v1.3 DCL handler recovers detached #ag-user-plugin-widgets & keeps enabled',
  !!recoveredPluginStyle && recoveredPluginStyle.parentElement === headEl && recoveredPluginStyle.disabled === false
);
window.__ag_set_ui_lang_fn('target', true);

// --- 4.8 v1.5 Feature #6 (Token Analytics API Cost Estimation) ---
assertTrue(
  'v1.5 #ag-ui-widgets includes Token Analytics Cost Bar & Ghost Bar CSS',
  uiWidgetsStyle.textContent.includes('.ag-ta-cost-bar') &&
  uiWidgetsStyle.textContent.includes('.ag-ta-row-cost') &&
  uiWidgetsStyle.textContent.includes('.ag-np-ghost')
);
const taApi = window.__ag_ta_test;
assertTrue('v1.5 window.__ag_ta_test exposed', !!taApi && typeof taApi.taComputeViewModel === 'function');
const carbonNov = taApi.taResolveModelPricing('Gemini 4 Carbon', '2026-11-30');
const carbonDec = taApi.taResolveModelPricing('Gemini 4 Carbon', '2026-12-01');
assertEq('v1.5 Carbon Nov 2026 inPerM', carbonNov.inPerM, 2.0);
assertEq('v1.5 Carbon Dec 2026 inPerM', carbonDec.inPerM, 1.5);
assertEq('v1.5 Hydrogen Orchestrator uses Hydrogen tier (before Orchestrator)', taApi.taResolveModelPricing('Gemini 4 Hydrogen (Orchestrator)').inPerM, 0.15);
assertEq('v1.5 Neon Orchestrator uses Neon tier', taApi.taResolveModelPricing('Orchestrator (Neon)').inPerM, 0.3);
const flashEst = taApi.taEstimateFactCost({
  model: 'Gemini 3.8 Flash',
  date: '2026-12-01',
  inTok: 1000000,
  cacheRead: 2000000,
  outTok: 500000
});
assertTrue('v1.5 Gemini 3.8 Flash costUsd ≈ $1.61', Math.abs(flashEst.costUsd - 1.61) < 1e-6);
assertTrue('v1.5 Gemini 3.8 Flash cacheSavedUsd ≈ $0.54', Math.abs(flashEst.cacheSavedUsd - 0.54) < 1e-6);
assertEq('v1.5 Currency USD format', taApi.taFormatCurrency(1, 'USD'), '$1.00');
assertEq('v1.5 Currency CNY format (1 USD = ¥7.25)', taApi.taFormatCurrency(1, 'CNY'), '¥7.25');

const mockTaPayload = {
  nowSec: Math.floor(Date.now() / 1000),
  facts: [
    {
      cid: 'ta-c1',
      date: new Date().toISOString().slice(0, 10),
      model: 'Gemini 3.8 Flash',
      pool: 'Gemini',
      scenario: 'interactive',
      calls: 2,
      inTok: 1000000,
      cacheRead: 2000000,
      outTok: 500000,
      thinkTok: 0,
      respTok: 500000,
      total: 3500000,
      weighted: 2000000,
      billable: 1500000
    }
  ],
  conversations: {
    'ta-c1': {
      id: 'ta-c1',
      rootId: 'ta-c1',
      title: 'Cost Test Conv',
      projectKey: 'proj1',
      projectName: 'DemoProj',
      source: 'local',
      lastTs: Math.floor(Date.now() / 1000)
    }
  }
};
const taVm = taApi.taComputeViewModel(mockTaPayload, taApi.taCreateDefaultState());
assertTrue('v1.5 ViewModel kpi.costUsd ≈ 1.61', Math.abs(taVm.kpi.costUsd - 1.61) < 1e-6);
assertTrue('v1.5 ViewModel kpi.cacheSavedUsd ≈ 0.54', Math.abs(taVm.kpi.cacheSavedUsd - 0.54) < 1e-6);
assertTrue('v1.5 ViewModel models[0].costUsd ≈ 1.61', Math.abs(taVm.models[0].costUsd - 1.61) < 1e-6);
assertTrue('v1.5 ViewModel projectsSummary[0].costUsd ≈ 1.61', Math.abs(taVm.projectsSummary[0].costUsd - 1.61) < 1e-6);
assertTrue('v1.6 ViewModel main/sub single mainRatio === 1', Math.abs(taVm.kpi.mainRatio - 1) < 1e-9 && taVm.kpi.subRatio === 0);

const mockTaSubPayload = {
  nowSec: Math.floor(Date.now() / 1000),
  facts: [
    ...mockTaPayload.facts,
    {
      cid: 'ta-c2',
      date: new Date().toISOString().slice(0, 10),
      model: 'Gemini 3.8 Flash',
      pool: 'Gemini',
      scenario: 'subagent',
      calls: 1,
      inTok: 500000,
      cacheRead: 0,
      outTok: 500000,
      thinkTok: 0,
      respTok: 500000,
      total: 1000000,
      weighted: 1000000,
      billable: 1000000
    }
  ],
  conversations: {
    ...mockTaPayload.conversations,
    'ta-c2': {
      id: 'ta-c2',
      rootId: 'ta-c1',
      isSubagent: true,
      title: 'Subagent Conv',
      projectKey: 'proj1',
      projectName: 'DemoProj',
      source: 'local',
      lastTs: Math.floor(Date.now() / 1000)
    }
  }
};
const taSubVm = taApi.taComputeViewModel(mockTaSubPayload, taApi.taCreateDefaultState());
assertEq('v1.6 ViewModel mainVal === 2000000', taSubVm.kpi.mainVal, 2000000);
assertEq('v1.6 ViewModel subVal === 1000000', taSubVm.kpi.subVal, 1000000);
assertTrue('v1.6 ViewModel mainRatio ≈ 2/3', Math.abs(taSubVm.kpi.mainRatio - 2 / 3) < 1e-6);
assertTrue('v1.6 ViewModel subRatio ≈ 1/3', Math.abs(taSubVm.kpi.subRatio - 1 / 3) < 1e-6);

// --- 4.9 v1.5 Feature #12 (Next-Prompt Ghost Bar + 8 Safety Gates + Smart Enhancements Settings) ---
const npApi = window.__ag_next_prompt_test;
assertTrue('v1.5 window.__ag_next_prompt_test exposed', !!npApi && typeof npApi.renderNpGhostBar === 'function');
const npEditor = makeEl('div', '', { attrs: { contenteditable: 'true' } });
npEditor.textContent = '';
const npFooter = makeEl('div', null, { classes: ['agy-composer-footer'], children: [makeEl('div', 'L'), makeEl('div', 'R')] });
const npBox = makeEl('div', null, {
  id: 'antigravity.agentSidePanelInputBox',
  children: [npEditor, npFooter]
});
bodyEl.appendChild(npBox);
npEditor.focus();

assertEq('v1.5 Gate open on empty composer', npApi.checkNpSafetyGates(npBox, testCid).ok, true);
npEditor.textContent = 'existing draft';
assertEq('v1.5 Gate blocks non-empty draft', npApi.checkNpSafetyGates(npBox, testCid).reason, 'non-empty-draft');
npEditor.textContent = '';

const cancelBtn = makeEl('button', 'Stop', { attrs: { 'data-testid': 'input-cancel-button' } });
npBox.appendChild(cancelBtn);
assertEq('v1.5 Gate blocks while generating', npApi.checkNpSafetyGates(npBox, testCid).reason, 'running');
cancelBtn.remove();

const convView = makeEl('div', null, {
  attrs: { 'data-testid': 'conversation-view' },
  children: [makeEl('button', 'Approve', { attrs: { 'data-testid': 'tool-approval-btn' } })]
});
bodyEl.appendChild(convView);
assertEq('v1.5 Gate blocks pending approval', npApi.checkNpSafetyGates(npBox, testCid).reason, 'approval-pending');
convView.remove();

const openListbox = makeEl('div', null, { role: 'listbox' });
npBox.appendChild(openListbox);
assertEq('v1.5 Gate blocks open mention/slash menu', npApi.checkNpSafetyGates(npBox, testCid).reason, 'menu-open');
openListbox.remove();

const ghostEl = npApi.renderNpGhostBar(npBox, testCid, 'turn-1', '继续运行 test_suite 验证结果', 'local');
assertTrue('v1.5 Ghost bar mounted inside composer before .agy-composer-footer', !!ghostEl && ghostEl.parentElement === npBox && npBox.childNodes.indexOf(ghostEl) < npBox.childNodes.indexOf(npFooter));
assertTrue('v1.5 Ghost bar carries i18n exemption attributes', ghostEl.getAttribute('data-ag-next-prompt-ui') === '1' && ghostEl.getAttribute('data-ag-enhance-ui') === '1');
assertEq('v1.5 Ghost bar badge shows 本地', ghostEl.querySelector('[data-ag-np-badge="1"]').textContent, '本地');

const enGhostEl = npApi.renderNpGhostBar(npBox, testCid, 'turn-en', 'Settings', 'gemini-api');
assertEq('v1.5 Ghost bar Gemini badge', enGhostEl.querySelector('[data-ag-np-badge="1"]').textContent, 'Gemini');
assertEq('v1.5 Ghost bar immune to i18n (text Settings preserved)', enGhostEl.querySelector('[data-ag-np-text="1"]').textContent, 'Settings');

let tabPrevented = false;
document.dispatchEvent({
  type: 'keydown',
  key: 'Tab',
  target: npEditor,
  preventDefault() { tabPrevented = true; },
  stopPropagation() {}
});
assertTrue('v1.5 Tab prevents default & inserts suggestion without submitting', tabPrevented && npEditor.textContent === 'Settings' && npApi.npState.visible === false);
assertEq('v1.5 Tab fill records turn dismissal', npApi.npDismissedByCid.get(testCid), 'turn-en');

npEditor.textContent = '';
npApi.renderNpGhostBar(npBox, testCid, 'turn-2', '帮我排查报错', 'local');
assertEq('v1.5 Ghost bar visible before Esc', npApi.npState.visible, true);
document.dispatchEvent({ type: 'keydown', key: 'Escape', target: npEditor, preventDefault() {}, stopPropagation() {} });
assertEq('v1.5 Esc dismisses ghost bar', npApi.npState.visible, false);
assertEq('v1.5 Esc records dismissed turn-2', npApi.npDismissedByCid.get(testCid), 'turn-2');

// Mock Smart Enhancements Appearance card sync test + toggle persistence
const enhSectionMock = makeEl('div', null, {
  attrs: { 'data-ag-enhance-section': '1', 'data-ag-enhance-ui': '1' },
  children: [
    makeEl('span', 'Init', { attrs: { 'data-ag-enhance-section-title': '1' } }),
    makeEl('span', 'InitSub', { attrs: { 'data-ag-enhance-section-sub': '1' } })
  ]
});
const rehRowMock = makeEl('div', null, {
  attrs: { 'data-ag-rehydrate-row': '1', 'data-ag-enhance-ui': '1' },
  children: [
    makeEl('span', 'R', { attrs: { 'data-ag-rehydrate-label': '1' } }),
    makeEl('span', 'RS', { attrs: { 'data-ag-rehydrate-sub': '1' } }),
    makeEl('button', 'On', { attrs: { 'data-ag-rehydrate-val': 'on' } }),
    makeEl('button', 'Off', { attrs: { 'data-ag-rehydrate-val': 'off' } })
  ]
});
const npRowMock = makeEl('div', null, {
  attrs: { 'data-ag-next-prompt-row': '1', 'data-ag-enhance-ui': '1' },
  children: [
    makeEl('span', 'N', { attrs: { 'data-ag-np-label': '1' } }),
    makeEl('span', 'NS', { attrs: { 'data-ag-np-sub': '1' } }),
    makeEl('button', 'On', { attrs: { 'data-ag-np-val': 'on' } }),
    makeEl('button', 'Off', { attrs: { 'data-ag-np-val': 'off' } })
  ]
});
bodyEl.appendChild(enhSectionMock);
bodyEl.appendChild(rehRowMock);
bodyEl.appendChild(npRowMock);
window.__ag_sync_font_rows_fn();
assertEq('v1.5 Smart Enhancements header translated in ZH', enhSectionMock.querySelector('[data-ag-enhance-section-title="1"]').textContent, '智能增强工具');
window.__ag_set_ui_lang_fn('en', false);
window.__ag_sync_font_rows_fn();
assertEq('v1.5 Smart Enhancements header switches to EN', enhSectionMock.querySelector('[data-ag-enhance-section-title="1"]').textContent, 'Smart Enhancements');
window.__ag_set_ui_lang_fn('target', false);
window.__ag_sync_font_rows_fn();

window.__ag_set_next_prompt_enabled(false, true);
assertEq('v1.5 Next-prompt toggle Off saved to localStorage', localStorage.getItem('ag-patch-next-prompt'), 'off');
assertEq('v1.5 Next-prompt toggle Off persisted to Electron IPC storage', __memDiskStorage['ag.patch.nextPromptEnabled'], 'off');
assertEq('v1.5 Gate respects disabled toggle', npApi.checkNpSafetyGates(npBox, testCid).reason, 'disabled');
window.__ag_set_next_prompt_enabled(true, true);
assertEq('v1.5 Next-prompt toggle On restored', localStorage.getItem('ag-patch-next-prompt'), 'on');

enhSectionMock.remove();
rehRowMock.remove();
npRowMock.remove();
if (ghostEl && ghostEl.remove) ghostEl.remove();
npBox.remove();

window.__agPredictNextPrompt(JSON.stringify({ cascadeId: testCid, turnSig: 'async-1', lang: 'zh-CN' })).then((res) => {
  if (!res || !res.ok || res.suggestion !== '继续运行测试并验证结果') {
    throw new Error('v1.5 async __agPredictNextPrompt failed');
  }
  console.log('NEXT_PROMPT_IPC_ASYNC_OK');
});

// --- 5. TanStack Router Deadlock Healer ---
const savedBodyChildren = bodyEl.childNodes.slice();
bodyEl.childNodes = bodyEl.childNodes.filter(c => c !== settingsDialog && c !== quotaPopup);
settingsTriggerBtn.click();
assertTrue('Deadlock healer cleared settingsOpen from URL', __replacedUrl && !__replacedUrl.includes('settingsOpen') && !__replacedUrl.includes('settingsScreen'));
bodyEl.childNodes = savedBodyChildren;

// --- 6. Performance Benchmark (10,000 DOM text nodes via MutationObserver + rAF flush) ---
const benchContainer = makeEl('div');
bodyEl.appendChild(benchContainer);
const sampleTexts = [
  'Hello world this is a regular English sentence in a chat message',
  'const foo = bar(123);',
  'Demo Workspace',
  'Sample App v2.1',
  'Settings',
  'Show 42 breakdowns',
  'Random project readme file name.md',
  'Weekly limit',
  'Agent finished: deploy',
  'https://example.com/foo/bar'
];
const benchNodes = [];
for (let i = 0; i < 1000; i++) {
  for (let j = 0; j < 10; j++) {
    const sp = makeEl('span', sampleTexts[j]);
    benchContainer.appendChild(sp);
    benchNodes.push(sp.childNodes[0]);
  }
}
const t0 = Date.now();
__lastI18nObserverCb([{ type: 'childList', target: benchContainer, addedNodes: benchContainer.childNodes }]);
flushMockRafs();
const dt = Date.now() - t0;
console.log('BENCHMARK: 10,000 text nodes processed in ' + dt + ' ms');
assertTrue('10,000 nodes benchmark < 50 ms (got ' + dt + ' ms)', dt < 50);

// --- 7. Simulated Restart Persistence Check (New Ephemeral Port & Fresh Window State) ---
for (const k of Object.keys(localStorage)) delete localStorage[k];
window.__ag_persist_preset_timer = null;
window.__ag_pending_persist_map = null;
window.__ag_host_ui_lang = null;
window.__ag_runtime_ui_lang = null;
window.__ag_runtime_light_preset = null;
window.__ag_runtime_dark_preset = null;
window.__ag_v10_font_prefs = null;
__memDiskStorage['ag.patch.lightPreset'] = 'morandi';
__memDiskStorage['ag.patch.darkPreset'] = 'claude-warm';
__memDiskStorage['ag.patch.uiLang'] = 'en';
__memDiskStorage['ag.patch.fontPrefs'] = JSON.stringify({ ui: 'pingfang', chat: 'songti', input: 'default', code: 'menlo-pingfang', chatSize: '16px' });
__memDiskStorage['ag.patch.nextPromptEnabled'] = 'off';
__runV10BootAgain();
assertEq('Simulated restart restored light preset from IPC', document.documentElement.getAttribute('data-ag-preset'), 'morandi');
assertEq('Simulated restart restored dark preset from IPC', document.documentElement.getAttribute('data-ag-dark-preset'), 'claude-warm');
assertEq('Simulated restart restored uiLang=en from IPC', document.documentElement.getAttribute('data-ag-lang'), 'en');
assertEq('Simulated restart restored nextPromptEnabled=off from IPC', localStorage.getItem('ag-patch-next-prompt'), 'off');
assertEq('Simulated restart disabled nextPrompt predictor', window.__ag_next_prompt_test.readNextPromptEnabled(), false);
assertEq('Simulated restart kept text in EN', settingsBrowser.childNodes[0].textContent, 'Browser');
const restoredFontStyle = document.getElementById('ag-v10-font-override');
assertTrue(
  'Simulated restart restored font prefs from IPC into #ag-v10-font-override',
  !!restoredFontStyle &&
  restoredFontStyle.disabled === false &&
  restoredFontStyle.textContent.includes('PingFang SC') &&
  restoredFontStyle.textContent.includes('Songti SC') &&
  restoredFontStyle.textContent.includes('Menlo') &&
  restoredFontStyle.textContent.includes('16px')
);

// Legacy ag.v10.* IPC keys fallback migration check
for (const k of Object.keys(localStorage)) delete localStorage[k];
for (const k of Object.keys(__memDiskStorage)) delete __memDiskStorage[k];
window.__ag_persist_preset_timer = null;
window.__ag_pending_persist_map = null;
window.__ag_host_ui_lang = null;
window.__ag_runtime_ui_lang = null;
window.__ag_runtime_light_preset = null;
window.__ag_runtime_dark_preset = null;
window.__ag_v10_font_prefs = null;
__memDiskStorage['ag.v10.lightPreset'] = 'absolutely';
__memDiskStorage['ag.v10.darkPreset'] = 'onyx';
__memDiskStorage['ag.v10.uiLang'] = 'target';
__memDiskStorage['ag.v10.fontPrefs'] = JSON.stringify({ ui: 'pingfang', chat: 'anthropic-pingfang', input: 'default', code: 'default', chatSize: '15px' });
__runV10BootAgain();
assertEq('Legacy migration restored light preset', document.documentElement.getAttribute('data-ag-preset'), 'absolutely');
assertEq('Legacy migration restored dark preset', document.documentElement.getAttribute('data-ag-dark-preset'), 'onyx');
assertEq('Legacy migration restored uiLang=target', document.documentElement.getAttribute('data-ag-lang'), 'zh-CN');
assertEq('Legacy migration restored font prefs into ag-patch-font-prefs', JSON.parse(localStorage.getItem('ag-patch-font-prefs')).chatSize, '15px');
assertTrue('Legacy migration applied PingFang SC + Anthropic Serif + 15px', (document.getElementById('ag-v10-font-override')?.textContent || '').includes('15px'));

// --- 4.9b v1.5.3 Public Default Localization for 2.36/2.37 Upgrade & Status Strings ---
const pubUpgradeBtn = makeEl('button', 'Upgrade');
const pubUpgradePro = makeEl('button', 'Upgrade to AI Pro');
const pubUpgradeUltra = makeEl('button', 'Upgrade to AI Ultra');
const pubUpgradePlus = makeEl('button', 'Upgrade to AI Plus');
const pubProPlan = makeEl('span', 'Pro plan');
const pubNotAvail = makeEl('span', 'Not available on your plan');
const pubSubagentAppr = makeEl('span', 'Subagent needs approval');
const pubYourPlan = makeEl('span', 'Your plan: Google AI Ultra');
const pubContainer = makeEl('div', null, {
  children: [
    pubUpgradeBtn,
    pubUpgradePro,
    pubUpgradeUltra,
    pubUpgradePlus,
    pubProPlan,
    pubNotAvail,
    pubSubagentAppr,
    pubYourPlan
  ]
});
bodyEl.appendChild(pubContainer);
__lastI18nObserverCb([{ type: 'childList', target: bodyEl, addedNodes: [pubContainer] }]);
flushMockRafs();
assertEq('v1.5.3 Public default: Upgrade translated', pubUpgradeBtn.textContent, '升级方案');
assertEq('v1.5.3 Public default: Upgrade to AI Pro translated', pubUpgradePro.textContent, '升级至 AI Pro');
assertEq('v1.5.3 Public default: Upgrade to AI Ultra translated', pubUpgradeUltra.textContent, '升级至 AI Ultra');
assertEq('v1.5.3 Public default: Upgrade to AI Plus translated', pubUpgradePlus.textContent, '升级至 AI Plus');
assertEq('v1.5.3 Public default: Pro plan translated', pubProPlan.textContent, 'Pro 套餐');
assertEq('v1.5.3 Public default: Not available on your plan translated', pubNotAvail.textContent, '当前订阅方案未包含');
assertEq('v1.5.3 Public default: Subagent needs approval translated', pubSubagentAppr.textContent, '子智能体需要审批');
assertEq('v1.5.3 Public default: Your plan regex translated', pubYourPlan.textContent, '当前套餐：Google AI Ultra');

// --- 4.10 v1.5.3 Usage Panel Exempt + Async model-quota-plan-footer E2E Simulation ---
const mkTextNode = (txt) => ({
  nodeType: 3,
  _val: String(txt),
  get nodeValue() { return this._val; },
  set nodeValue(v) { this._val = String(v); },
  get textContent() { return this._val; },
  set textContent(v) { this._val = String(v); },
  get parentNode() { return this.parentElement; }
});

__emitIpc('v10:user-config:updated', Object.assign({}, __userBundleMock, {
  i18nOverride: {
    'Usage': 'Usage',
    'Gemini Models': 'Gemini Models',
    'Weekly limit': 'Weekly limit',
    '5h limit': '5h limit',
    'Claude and GPT models': 'Claude and GPT models',
    '% left': '% left',
    'Upgrade': 'Upgrade',
    'Upgrade to AI Ultra': 'Upgrade to AI Ultra',
    'Upgrade to AI Pro': 'Upgrade to AI Pro',
    _exemptPopups: ['addContext', 'quota'],
    _exemptRegexes: [
      '^Resets\\s+in\\b',
      '^Weekly\\s+limit,\\s*resets\\s+in\\b',
      '^5h\\s+limit,\\s*resets\\s+in\\b',
      '^(?:<?\\d+(?:\\.\\d+)?)?%\\s*left$'
    ]
  }
}));

// Scenario A: Async loading -> append buckets + model-quota-plan-footer into model-quota-panel
const usageHdrA = makeEl('span', 'Usage');
const refreshingA = makeEl('span', 'Refreshing...');
const quotaPanelA = makeEl('div', null, {
  attrs: { 'data-testid': 'model-quota-panel' },
  children: [
    makeEl('div', null, { children: [usageHdrA] }),
    makeEl('div', null, { attrs: { 'data-testid': 'model-quota-refreshing' }, children: [refreshingA] })
  ]
});
const portalA = makeEl('div', null, {
  attrs: { 'data-base-ui-portal': '' },
  children: [
    makeEl('div', null, {
      attrs: { 'data-slot': 'menu-content', role: 'menu' },
      children: [quotaPanelA]
    })
  ]
});
bodyEl.appendChild(portalA);
__lastI18nObserverCb([{ type: 'childList', target: bodyEl, addedNodes: [portalA] }]);
flushMockRafs();
assertEq('v1.5.3 Usage loading header stays EN', usageHdrA.textContent, 'Usage');
assertEq('v1.5.3 Usage loading text stays EN', refreshingA.textContent, 'Refreshing...');

const gemGrpA = makeEl('span', 'Gemini Models');
const weeklyLblA = makeEl('span', 'Weekly limit');
const weeklyResetA = makeEl('span', 'Resets in 6d 6h');
const pctLeftTextA = mkTextNode('% left');
const pctSpanA = makeEl('span', null, { children: [mkTextNode('62'), pctLeftTextA] });
const h5LblA = makeEl('span', '5h limit');
const h5ResetA = makeEl('span', 'Resets in 2h 55m');
const cgGrpA = makeEl('span', 'Claude and GPT models');
const cgResetA = makeEl('span', 'Resets in 21h 27m');
const bucketsDivA = makeEl('div', null, {
  children: [gemGrpA, weeklyLblA, weeklyResetA, pctSpanA, h5LblA, h5ResetA, cgGrpA, cgResetA]
});
const planNameSpanA = makeEl('span', 'Google AI Pro', { attrs: { 'data-testid': 'model-selector-plan-name' } });
const planSubSpanA = makeEl('span', 'Higher limits on AI Ultra', { attrs: { 'data-testid': 'model-selector-plan-subtitle' } });
const upgradeBtnSpanA = makeEl('span', 'Upgrade to AI Ultra');
const footerElA = makeEl('div', null, {
  attrs: { role: 'menuitem', 'data-testid': 'model-quota-plan-footer' },
  children: [planNameSpanA, planSubSpanA, upgradeBtnSpanA]
});
quotaPanelA.appendChild(bucketsDivA);
quotaPanelA.appendChild(footerElA);
__lastI18nObserverCb([{ type: 'childList', target: quotaPanelA, addedNodes: [bucketsDivA, footerElA] }]);
flushMockRafs();

assertEq('v1.5.3 Scenario A: Usage stays EN', usageHdrA.textContent, 'Usage');
assertEq('v1.5.3 Scenario A: Weekly limit stays EN', weeklyLblA.textContent, 'Weekly limit');
assertEq('v1.5.3 Scenario A: Resets in 6d 6h stays EN', weeklyResetA.textContent, 'Resets in 6d 6h');
assertEq('v1.5.3 Scenario A: % left stays EN', pctLeftTextA.nodeValue, '% left');
assertEq('v1.5.3 Scenario A: Resets in 21h 27m stays EN', cgResetA.textContent, 'Resets in 21h 27m');
assertEq('v1.5.3 Scenario A: Google AI Pro stays EN', planNameSpanA.textContent, 'Google AI Pro');
assertEq('v1.5.3 Scenario A: Higher limits on AI Ultra translated', planSubSpanA.textContent, '升级 AI Ultra 获取更高额度');
assertEq('v1.5.3 Scenario A: Upgrade to AI Ultra button stays EN', upgradeBtnSpanA.textContent, 'Upgrade to AI Ultra');

// Scenario B: Cached one-shot mount with footer already inside model-quota-panel
const resetB = makeEl('span', 'Resets in 6d 6h');
const subB = makeEl('span', 'Higher limits on AI Pro');
const btnB = makeEl('span', 'Upgrade');
const portalB = makeEl('div', null, {
  attrs: { 'data-base-ui-portal': '' },
  children: [
    makeEl('div', null, {
      attrs: { 'data-slot': 'menu-content', role: 'menu' },
      children: [
        makeEl('div', null, {
          attrs: { 'data-testid': 'model-quota-panel' },
          children: [
            makeEl('span', 'Usage'),
            makeEl('span', 'Weekly limit'),
            resetB,
            makeEl('div', null, {
              attrs: { role: 'menuitem', 'data-testid': 'model-quota-plan-footer' },
              children: [makeEl('span', 'Google AI Plus'), subB, btnB]
            })
          ]
        })
      ]
    })
  ]
});
bodyEl.appendChild(portalB);
__lastI18nObserverCb([{ type: 'childList', target: bodyEl, addedNodes: [portalB] }]);
flushMockRafs();
assertEq('v1.5.3 Scenario B: Resets in 6d 6h stays EN', resetB.textContent, 'Resets in 6d 6h');
assertEq('v1.5.3 Scenario B: Higher limits on AI Pro translated', subB.textContent, '升级 AI Pro 获取更高额度');
assertEq('v1.5.3 Scenario B: Upgrade button stays EN', btnB.textContent, 'Upgrade');

// Scenario C: EN/ZH full-body TreeWalker toggle
window.__ag_set_ui_lang_fn('en', true);
assertEq('v1.5.3 Scenario C: EN toggle restores Higher limits on AI Ultra', planSubSpanA.textContent, 'Higher limits on AI Ultra');
window.__ag_set_ui_lang_fn('target', true);
assertEq('v1.5.3 Scenario C: ZH toggle keeps Usage EN', usageHdrA.textContent, 'Usage');
assertEq('v1.5.3 Scenario C: ZH toggle keeps Weekly limit EN', weeklyLblA.textContent, 'Weekly limit');
assertEq('v1.5.3 Scenario C: ZH toggle keeps Resets in 6d 6h EN', weeklyResetA.textContent, 'Resets in 6d 6h');
assertEq('v1.5.3 Scenario C: ZH toggle keeps % left EN', pctLeftTextA.nodeValue, '% left');
assertEq('v1.5.3 Scenario C: ZH toggle keeps Upgrade to AI Ultra EN', upgradeBtnSpanA.textContent, 'Upgrade to AI Ultra');
assertEq('v1.5.3 Scenario C: ZH toggle keeps Google AI Pro EN', planNameSpanA.textContent, 'Google AI Pro');
assertEq('v1.5.3 Scenario C: ZH toggle translates Higher limits on AI Ultra', planSubSpanA.textContent, '升级 AI Ultra 获取更高额度');

// --- 4.10b Antigravity 2.38.0 UI Strings + Combined Context Window & Quota Popover ---
const ctxTitleEl = makeEl('div', 'Context Window');
const ctxPctNumNode = mkTextNode('42');
const ctxPctUnitNode = mkTextNode('% used');
const ctxPctSpan = makeEl('span', null, { children: [ctxPctNumNode, ctxPctUnitNode] });
const ctxTokUsedNode = mkTextNode('42K');
const ctxTokOfNode = mkTextNode(' of');
const ctxTokSpNode = mkTextNode(' ');
const ctxTokMaxNode = mkTextNode('100K');
const ctxTokUnitNode = mkTextNode(' tokens');
const ctxTokSpan = makeEl('span', null, {
  children: [ctxTokUsedNode, ctxTokOfNode, ctxTokSpNode, ctxTokMaxNode, ctxTokUnitNode]
});
const ctxInstrEl = makeEl('span', 'Instructions and tools');
const ctxConvEl = makeEl('span', 'Conversation');
const ctxFreeEl = makeEl('span', 'Free');
const ctxQuotaHdrEl = makeEl('span', 'Usage');
const ctxQuotaWeeklyEl = makeEl('span', 'Weekly limit');
const ctxQuotaResetEl = makeEl('span', 'Resets in 6d 6h');
const ctxBtnInd = makeEl('button', null, { attrs: { 'data-testid': 'context-usage-indicator', 'aria-label': 'Context window 42% full' } });
const ctxComboDialog = makeEl('div', null, {
  attrs: { role: 'dialog' },
  children: [
    makeEl('div', null, {
      attrs: { 'data-testid': 'context-usage-panel' },
      children: [ctxTitleEl, ctxPctSpan, ctxTokSpan, ctxInstrEl, ctxConvEl, ctxFreeEl]
    }),
    makeEl('div', null, {
      attrs: { 'data-testid': 'model-quota-panel' },
      children: [ctxQuotaHdrEl, ctxQuotaWeeklyEl, ctxQuotaResetEl]
    })
  ]
});
const v238RunsIn = makeEl('span', 'Runs in');
const v238SameConv = makeEl('span', 'Same conversation each run');
const v238NewConv = makeEl('span', 'New conversation each run');
const v238InSameConv = makeEl('span', 'in the same conversation');
const v238HideName = makeEl('span', 'Hide name and email');
const v238Hidden = makeEl('span', 'Hidden');
const v238HideSnow = makeEl('span', 'Hide snow');
const v238SendImmDesc = makeEl('span', 'Send after the current tool call.');
const v238RateCall = makeEl('span', 'Rate call');
const v238GoodVoice = makeEl('button', null, { attrs: { 'aria-label': 'Good voice call' } });
const v238ShowMore = makeEl('button', 'Show 200 more (350 remaining)');
const v238Cookies = makeEl('span', '5 cookies');
const v238UseReset = makeEl('button', 'Use reset');
const v238PermPreset = makeEl('span', 'Permission preset');
const v238MktDisabled = makeEl('span', 'The plugin marketplace is disabled by your organization.');
const v238EnvSubtitle = makeEl('div', 'Configure global network secrets and environment variables for your cloud environments.');
const v238EnvNetSec = makeEl('h3', 'Network secrets');
const v238EnvAddSec = makeEl('button', '+ Add secret');
const v238EnvSecDesc = makeEl('div', 'Never exposed inside your environment. Injected by the proxy only on requests to allowed hosts.');
const v238EnvSecEmpty = makeEl('div', 'No global network secrets saved yet.');
const v238EnvVars = makeEl('h3', 'Environment variables');
const v238EnvAddVar = makeEl('button', '+ Add variable');
const v238EnvVarDesc = makeEl('div', 'Available directly inside your environment. Code running in your environment can read these values.');
const v238EnvVarEmpty = makeEl('div', 'No global environment variables saved yet.');
const v238EnvKeyLabel = makeEl('label', 'Key');
const v238EnvModal = makeEl('div', null, { attrs: { 'data-testid': 'credential-modal' }, children: [v238EnvKeyLabel] });
const v238ApiKeys = makeEl('h3', 'API Keys');
const v238BankedResets = makeEl('h3', 'Banked Resets');
const v238Container = makeEl('div', null, {
  children: [
    ctxBtnInd, ctxComboDialog, v238RunsIn, v238SameConv, v238NewConv, v238InSameConv,
    v238HideName, v238Hidden, v238HideSnow, v238SendImmDesc, v238RateCall,
    v238GoodVoice, v238ShowMore, v238Cookies, v238UseReset, v238PermPreset, v238MktDisabled,
    v238EnvSubtitle, v238EnvNetSec, v238EnvAddSec, v238EnvSecDesc, v238EnvSecEmpty,
    v238EnvVars, v238EnvAddVar, v238EnvVarDesc, v238EnvVarEmpty, v238EnvModal,
    v238ApiKeys, v238BankedResets
  ]
});
bodyEl.appendChild(v238Container);
__lastI18nObserverCb([{ type: 'childList', target: bodyEl, addedNodes: [v238Container] }]);
flushMockRafs();
assertEq('2.38.0 Context indicator aria-label', ctxBtnInd.getAttribute('aria-label'), '上下文窗口已使用 42%');
assertEq('2.38.0 Context Window title inside shared popover', ctxTitleEl.textContent, '上下文窗口');
assertEq('2.38.0 Context % used split node', ctxPctSpan.childNodes.map(n => n.nodeValue).join(''), '42% 已用');
assertEq('2.38.0 Context tokens split nodes', ctxTokSpan.childNodes.map(n => n.nodeValue).join(''), '42K / 100K Token');
assertEq('2.38.0 Context Instructions and tools', ctxInstrEl.textContent, '指令与工具');
assertEq('2.38.0 Context Conversation (not 会话与输入快捷键)', ctxConvEl.textContent, '对话内容');
assertEq('2.38.0 Context Free (context-only)', ctxFreeEl.textContent, '剩余可用');
assertEq('2.38.0 Shared popover Quota Usage stays EN', ctxQuotaHdrEl.textContent, 'Usage');
assertEq('2.38.0 Shared popover Quota Weekly limit stays EN', ctxQuotaWeeklyEl.textContent, 'Weekly limit');
assertEq('2.38.0 Shared popover Quota Resets stays EN', ctxQuotaResetEl.textContent, 'Resets in 6d 6h');
assertEq('2.38.0 Automations Runs in', v238RunsIn.textContent, '运行于');
assertEq('2.38.0 Automations Same conversation each run', v238SameConv.textContent, '每次在同一对话中运行');
assertEq('2.38.0 Automations New conversation each run', v238NewConv.textContent, '每次新建对话运行');
assertEq('2.38.0 Automations in the same conversation', v238InSameConv.textContent, '在同一对话中');
assertEq('2.38.0 Settings Hide name and email', v238HideName.textContent, '隐藏姓名和邮箱');
assertEq('2.38.0 Settings Hidden', v238Hidden.textContent, '已隐藏');
assertEq('2.38.0 Snow Hide snow', v238HideSnow.textContent, '隐藏雪花');
assertEq('2.38.0 Queued Send after current tool call', v238SendImmDesc.textContent, '在当前工具调用结束后发送。');
assertEq('2.38.0 Live Voice Rate call', v238RateCall.textContent, '通话评分');
assertEq('2.38.0 Live Voice Good voice call aria-label', v238GoodVoice.getAttribute('aria-label'), '通话体验良好');
assertEq('2.38.0 Review Show 200 more (350 remaining)', v238ShowMore.textContent, '再显示 200 项（剩余 350 项）');
assertEq('2.38.0 Browser 5 cookies', v238Cookies.textContent, '5 个 Cookie');
assertEq('2.38.0 Quota Use reset', v238UseReset.textContent, '使用重置额度');
assertEq('2.38.0 Permissions Permission preset', v238PermPreset.textContent, '权限预设');
assertEq('2.38.0 Marketplace disabled by org', v238MktDisabled.textContent, '插件市场已被您的组织禁用。');
assertEq('2.38.0 Environments subtitle', v238EnvSubtitle.textContent, '为您的云端环境配置全局网络密钥和环境变量。');
assertEq('2.38.0 Environments Network secrets', v238EnvNetSec.textContent, '网络密钥');
assertEq('2.38.0 Environments + Add secret', v238EnvAddSec.textContent, '+ 添加密钥');
assertEq('2.38.0 Environments secret desc', v238EnvSecDesc.textContent, '绝不会暴露在您的环境中，仅在向允许的主机发起请求时由代理注入。');
assertEq('2.38.0 Environments secret empty', v238EnvSecEmpty.textContent, '尚未保存任何全局网络密钥。');
assertEq('2.38.0 Environments Environment variables', v238EnvVars.textContent, '环境变量');
assertEq('2.38.0 Environments + Add variable', v238EnvAddVar.textContent, '+ 添加变量');
assertEq('2.38.0 Environments var desc', v238EnvVarDesc.textContent, '在您的环境中直接可用，环境中运行的代码可以读取这些值。');
assertEq('2.38.0 Environments var empty', v238EnvVarEmpty.textContent, '尚未保存任何全局环境变量。');
assertEq('2.38.0 Environments modal Key', v238EnvKeyLabel.textContent, '变量名');
assertEq('2.38.0 Models API Keys', v238ApiKeys.textContent, 'API 密钥');
assertEq('2.38.0 Models Banked Resets', v238BankedResets.textContent, '备用重置次数');

// Toast Notification (isMarkdown: true) with [data-markdown-root] + split icon text nodes
const toastStyleEl = makeEl('style', '.markdown-alert { color: red; }');
const toastTitleP = makeEl('p', 'Conversation Archived');
const toastTitleMd = makeEl('div', null, { attrs: { 'data-markdown-root': '' }, children: [toastStyleEl, toastTitleP] });
const toastTuneIcon = makeEl('svg', null, { attrs: { 'aria-label': 'tune' } });
const toastBodyP = makeEl('p', null, {
  children: [mkTextNode('View archived in the sidebar ('), toastTuneIcon, mkTextNode(' Customize Sidebar).')]
});
const toastBodyMd = makeEl('div', null, { attrs: { 'data-markdown-root': '' }, children: [toastBodyP] });
const toastFilterIcon = makeEl('svg', null, { attrs: { 'aria-label': 'filter_list' } });
const toastBodyFilterP = makeEl('p', null, {
  children: [mkTextNode('View archived in the sidebar ('), toastFilterIcon, mkTextNode(' menu).')]
});
const toastBodyFilterMd = makeEl('div', null, { attrs: { 'data-markdown-root': '' }, children: [toastBodyFilterP] });
const toastInnerCode = makeEl('code', 'Conversation Archived');
const toastPushP = makeEl('p', null, {
  children: [mkTextNode('The branch was pushed. '), makeEl('a', 'Open a pull request', { attrs: { href: 'https://github.com/org/repo/pull/1' } })]
});
const toastPushMd = makeEl('div', null, { attrs: { 'data-markdown-root': '' }, children: [toastPushP, toastInnerCode] });
const toastUndoBtn = makeEl('button', 'Undo', { attrs: { 'data-testid': 'toast-notification-action' } });
const toastBox = makeEl('div', null, {
  attrs: { 'data-testid': 'toast-notification' },
  children: [toastTitleMd, toastBodyMd, toastBodyFilterMd, toastPushMd, toastUndoBtn]
});
const chatMarkdownP = makeEl('p', 'Conversation Archived');
const chatMarkdownMd = makeEl('div', null, { attrs: { 'data-markdown-root': '' }, children: [chatMarkdownP] });
const outsideMenuTail = makeEl('span', 'menu).');
const toastTestWrap = makeEl('div', null, { children: [toastBox, chatMarkdownMd, outsideMenuTail] });
bodyEl.appendChild(toastTestWrap);
__lastI18nObserverCb([{ type: 'childList', target: bodyEl, addedNodes: [toastTestWrap] }]);
flushMockRafs();
assertEq('Toast markdown title translated', toastTitleP.textContent, '对话已归档');
assertEq('Toast markdown style untouched', toastStyleEl.textContent, '.markdown-alert { color: red; }');
assertEq('Toast markdown body customize sidebar', toastBodyP.childNodes.filter(n => n.nodeType === 3).map(n => n.nodeValue).join(''), '在侧边栏查看已归档内容（ 自定义侧边栏）。');
assertEq('Toast markdown body filter menu', toastBodyFilterP.childNodes.filter(n => n.nodeType === 3).map(n => n.nodeValue).join(''), '在侧边栏查看已归档内容（ 菜单）。');
assertEq('Toast markdown inner code untouched', toastInnerCode.textContent, 'Conversation Archived');
assertEq('Toast markdown push body & link', toastPushP.childNodes[0].nodeValue + toastPushP.childNodes[1].textContent, '分支已推送。 打开拉取请求');
assertEq('Toast action Undo translated', toastUndoBtn.textContent, '撤销');
assertEq('Chat markdown Conversation Archived stays EN', chatMarkdownP.textContent, 'Conversation Archived');
assertEq('Outside toast menu). stays EN', outsideMenuTail.textContent, 'menu).');

// --- 4.11 Native Integrated Addons (Mascot, Effort Slider, Inline Diff, Omni) Settings & Persistence ---
assertTrue('Native addons APIs exposed', typeof window.__agReadAddonPrefs === 'function' && typeof window.__agSetAddonPrefs === 'function' && typeof window.__agReadInlineDiff === 'function' && typeof window.__agOmniRpc === 'function' && typeof window.__agOpenOmniFile === 'function');
const defAddons = window.__agReadAddonPrefs();
assertEq('Default mascot is crab (classic 2 pets)', defAddons.mascot, 'crab');
assertEq('Default mascotDrag is default', defAddons.mascotDrag, 'default');
assertEq('Default ambient is off in public build', defAddons.ambient, 'off');
assertEq('Default ambientLastOn is snow', defAddons.ambientLastOn, 'snow');
assertEq('Default ambientScope is column', defAddons.ambientScope, 'column');
assertEq('Default effortSlider is true', defAddons.effortSlider, true);
assertEq('Default inlineDiff is true', defAddons.inlineDiff, true);
assertEq('Default omniViewer is true', defAddons.omniViewer, true);
assertEq('Default nekoAssistant is true', defAddons.nekoAssistant, true);
assertEq('Default contextRingEnhance is true', defAddons.contextRingEnhance, true);
assertEq('Default splashEnabled is true', defAddons.splashEnabled, true);
assertEq('Default splashSound is true', defAddons.splashSound, true);
assertEq('Default cosmosMotion is balanced', defAddons.cosmosMotion, 'balanced');
assertEq('Default cosmosCodeRain is true', defAddons.cosmosCodeRain, true);
assertEq('Default data-ag-ctx-ring-enhance attr is 1', document.documentElement.getAttribute('data-ag-ctx-ring-enhance'), '1');

const addonMocks = ['mascot', 'nekoAssistant', 'contextRingEnhance', 'ambient', 'splashEnabled', 'effortSlider', 'inlineDiff', 'omniViewer'].map((k) => {
  const ch = [
    makeEl('span', 'L', { attrs: { 'data-ag-addon-label': '1' } }),
    makeEl('span', 'S', { attrs: { 'data-ag-addon-sub': '1' } }),
    makeEl('button', 'On', { attrs: { 'data-ag-addon-val': 'on' } }),
    makeEl('button', 'Off', { attrs: { 'data-ag-addon-val': 'off' } })
  ];
  if (k === 'mascot') ch.push(makeEl('button', 'Custom', { attrs: { 'data-ag-mascot-custom-btn': '1' } }));
  if (k === 'nekoAssistant') ch.push(makeEl('button', 'NekoSet', { attrs: { 'data-ag-neko-settings-btn': '1' } }));
  if (k === 'splashEnabled') {
    ch.push(makeEl('button', 'Prev', { attrs: { 'data-ag-splash-replay-btn': '1' } }));
    ch.push(makeEl('button', 'Snd', { attrs: { 'data-ag-splash-sound-btn': '1' } }));
  }
  if (k === 'ambient') {
    const sel = makeEl('select', null, {
      attrs: { 'data-ag-ambient-select': '1' },
      children: ['snow', 'stardust', 'sakura', 'autumn'].map((v) => makeEl('option', v, { value: v }))
    });
    sel.options = sel.children;
    ch.push(sel);
  }
  const row = makeEl('div', null, { attrs: { 'data-ag-addon-row': k, 'data-ag-enhance-ui': '1' }, children: ch });
  bodyEl.appendChild(row);
  return row;
});
const subrowMocks = [
  makeEl('div', null, {
    attrs: { 'data-ag-addon-subrow': 'mascotDrag', 'data-ag-enhance-ui': '1' },
    children: [
      makeEl('span', 'L', { attrs: { 'data-ag-addon-subrow-label': '1' } }),
      makeEl('span', 'S', { attrs: { 'data-ag-addon-subrow-sub': '1' } }),
      makeEl('button', 'D', { attrs: { 'data-ag-subrow-val': 'default' } }),
      makeEl('button', 'W', { attrs: { 'data-ag-subrow-val': 'window' } })
    ]
  }),
  makeEl('div', null, {
    attrs: { 'data-ag-addon-subrow': 'ambientScope', 'data-ag-enhance-ui': '1' },
    children: [
      makeEl('span', 'L', { attrs: { 'data-ag-addon-subrow-label': '1' } }),
      makeEl('span', 'S', { attrs: { 'data-ag-addon-subrow-sub': '1' } }),
      makeEl('button', 'C', { attrs: { 'data-ag-subrow-val': 'column' } }),
      makeEl('button', 'O', { attrs: { 'data-ag-subrow-val': 'official' } }),
      makeEl('button', 'F', { attrs: { 'data-ag-subrow-val': 'fullscreen' } })
    ]
  }),
  makeEl('div', null, {
    attrs: { 'data-ag-addon-subrow': 'cosmosMotion', 'data-ag-enhance-ui': '1' },
    children: [
      makeEl('span', 'L', { attrs: { 'data-ag-addon-subrow-label': '1' } }),
      makeEl('span', 'S', { attrs: { 'data-ag-addon-subrow-sub': '1' } }),
      makeEl('button', 'R', { attrs: { 'data-ag-cosmos-rain-btn': '1' } }),
      makeEl('button', 'S', { attrs: { 'data-ag-subrow-val': 'static' } }),
      makeEl('button', 'B', { attrs: { 'data-ag-subrow-val': 'balanced' } }),
      makeEl('button', 'I', { attrs: { 'data-ag-subrow-val': 'immersive' } })
    ]
  })
];
subrowMocks.forEach((el) => bodyEl.appendChild(el));
window.__ag_set_ui_lang_fn('target', false);
window.__ag_sync_font_rows_fn();
assertEq('Mascot row label in ZH', addonMocks[0].querySelector('[data-ag-addon-label="1"]').textContent, '桌面像素宠物（Dual Mascot）');
assertEq('Neko row label in ZH', addonMocks[1].querySelector('[data-ag-addon-label="1"]').textContent, 'Gemini 猫娘（功能看板娘）');
assertEq('ContextRingEnhance row label in ZH', addonMocks[2].querySelector('[data-ag-addon-label="1"]').textContent, '上下文圆环弹窗增强');
assertEq('MascotDrag subrow label in ZH', subrowMocks[0].querySelector('[data-ag-addon-subrow-label="1"]').textContent, '宠物可拖动区域');
assertEq('AmbientScope subrow label in ZH', subrowMocks[1].querySelector('[data-ag-addon-subrow-label="1"]').textContent, '特效飘落范围');
assertEq('CosmosMotion subrow label in ZH', subrowMocks[2].querySelector('[data-ag-addon-subrow-label="1"]').textContent, '宇宙双境动态画质');
assertEq('Ambient row label in ZH', addonMocks[3].querySelector('[data-ag-addon-label="1"]').textContent, '桌面氛围特效（Ambient Effects）');
assertEq('Splash row label in ZH', addonMocks[4].querySelector('[data-ag-addon-label="1"]').textContent, '开屏粒子动效（冷启动）');
assertEq('Effort row label in ZH', addonMocks[5].querySelector('[data-ag-addon-label="1"]').textContent, '推理等级滑块（Codex / Claude）');
assertEq('InlineDiff row label in ZH', addonMocks[6].querySelector('[data-ag-addon-label="1"]').textContent, '对话内联 Diff 预览');
assertEq('Omni row label in ZH', addonMocks[7].querySelector('[data-ag-addon-label="1"]').textContent, 'Omni 侧边栏与路径预览');
window.__ag_set_ui_lang_fn('en', false);
window.__ag_sync_font_rows_fn();
assertEq('Mascot row label in EN', addonMocks[0].querySelector('[data-ag-addon-label="1"]').textContent, 'Desktop Pixel Pets');
assertEq('Neko row label in EN', addonMocks[1].querySelector('[data-ag-addon-label="1"]').textContent, 'Gemini Neko Assistant');
assertEq('ContextRingEnhance row label in EN', addonMocks[2].querySelector('[data-ag-addon-label="1"]').textContent, 'Context Ring Popup Enhance');
assertEq('MascotDrag subrow label in EN', subrowMocks[0].querySelector('[data-ag-addon-subrow-label="1"]').textContent, 'Pet Drag Area');
assertEq('AmbientScope subrow label in EN', subrowMocks[1].querySelector('[data-ag-addon-subrow-label="1"]').textContent, 'Ambient Effect Area');
assertEq('CosmosMotion subrow label in EN', subrowMocks[2].querySelector('[data-ag-addon-subrow-label="1"]').textContent, 'Cosmo Dual Motion & Code Rain');
assertEq('Ambient row label in EN', addonMocks[3].querySelector('[data-ag-addon-label="1"]').textContent, 'Ambient Seasonal Effects');
assertEq('Splash row label in EN', addonMocks[4].querySelector('[data-ag-addon-label="1"]').textContent, 'Cold-Boot Particle Splash');
assertEq('Effort row label in EN', addonMocks[5].querySelector('[data-ag-addon-label="1"]').textContent, 'Reasoning Effort Slider (Codex / Claude)');
assertEq('InlineDiff row label in EN', addonMocks[6].querySelector('[data-ag-addon-label="1"]').textContent, 'Inline Diff Preview');
assertEq('Omni row label in EN', addonMocks[7].querySelector('[data-ag-addon-label="1"]').textContent, 'Omni Side-Pane & Path Preview');
window.__ag_set_ui_lang_fn('target', false);

window.__agSetAddonPrefs({ mascot: 'r:k1,c1+m', mascotDrag: 'window', nekoAssistant: false, contextRingEnhance: false, ambient: 'sakura', ambientScope: 'official', splashEnabled: false, splashSound: false, cosmosMotion: 'immersive', cosmosCodeRain: false, effortSlider: false, inlineDiff: false, omniViewer: false });
assertEq('data-ag-ctx-ring-enhance attr toggles to 0 when disabled', document.documentElement.getAttribute('data-ag-ctx-ring-enhance'), '0');
const savedAddonRaw = __memDiskStorage['ag.patch.addons'];
assertTrue('Addon prefs persisted to Electron IPC disk storage', !!savedAddonRaw && JSON.parse(savedAddonRaw).mascot === 'r:k1,c1+m' && JSON.parse(savedAddonRaw).mascotDrag === 'window' && JSON.parse(savedAddonRaw).nekoAssistant === false && JSON.parse(savedAddonRaw).contextRingEnhance === false && JSON.parse(savedAddonRaw).ambient === 'sakura' && JSON.parse(savedAddonRaw).ambientScope === 'official' && JSON.parse(savedAddonRaw).effortSlider === false);

// Simulated restart wipes localStorage and verifies ag.patch.addons restores from Electron IPC disk storage
for (const k of Object.keys(localStorage)) delete localStorage[k];
__runV10BootAgain();
const restoredAddons = window.__agReadAddonPrefs();
assertEq('Simulated restart restored mascot custom roster', restoredAddons.mascot, 'r:k1,c1+m');
assertEq('Simulated restart restored mascotDrag=window', restoredAddons.mascotDrag, 'window');
assertEq('Simulated restart restored nekoAssistant=false', restoredAddons.nekoAssistant, false);
assertEq('Simulated restart restored contextRingEnhance=false', restoredAddons.contextRingEnhance, false);
assertEq('Simulated restart restored data-ag-ctx-ring-enhance=0', document.documentElement.getAttribute('data-ag-ctx-ring-enhance'), '0');
assertEq('Simulated restart restored ambient=sakura', restoredAddons.ambient, 'sakura');
assertEq('Simulated restart restored ambientScope=official', restoredAddons.ambientScope, 'official');
assertEq('Simulated restart restored splashEnabled=false', restoredAddons.splashEnabled, false);
assertEq('Simulated restart restored splashSound=false', restoredAddons.splashSound, false);
assertEq('Simulated restart restored cosmosMotion=immersive', restoredAddons.cosmosMotion, 'immersive');
assertEq('Simulated restart restored cosmosCodeRain=false', restoredAddons.cosmosCodeRain, false);
assertEq('Simulated restart restored effortSlider=false', restoredAddons.effortSlider, false);
assertEq('Simulated restart restored inlineDiff=false', restoredAddons.inlineDiff, false);
assertEq('Simulated restart restored omniViewer=false', restoredAddons.omniViewer, false);

// Simulate private config defaultAmbient=snow via userConfig hot-update when ambient has never been set
for (const k of Object.keys(localStorage)) delete localStorage[k];
delete __memDiskStorage['ag.patch.addons'];
__runV10BootAgain();
assertEq('Fresh public boot still has ambient=off', window.__agReadAddonPrefs().ambient, 'off');
if (typeof __ipcListeners['v10:user-config:updated'] === 'function') {
  __ipcListeners['v10:user-config:updated'](null, { defaultAmbient: 'snow' });
} else if (typeof __ipcListeners['v10:user-config:updated']?.[0] === 'function') {
  __ipcListeners['v10:user-config:updated'][0](null, { defaultAmbient: 'snow' });
}
assertEq('Private config defaultAmbient=snow activates snow when unset', window.__agReadAddonPrefs().ambient, 'snow');
if (typeof __ipcListeners['v10:user-config:updated'] === 'function') {
  __ipcListeners['v10:user-config:updated'](null, { defaultAmbient: 'off' });
} else if (typeof __ipcListeners['v10:user-config:updated']?.[0] === 'function') {
  __ipcListeners['v10:user-config:updated'][0](null, { defaultAmbient: 'off' });
}
addonMocks.forEach((el) => el.remove());
subrowMocks.forEach((el) => el.remove());

// --- 4.12 In-App Patch Update Window Preferences, UI Sync & IPC Restart Persistence ---
assertTrue('Patch update prefs APIs exposed', typeof window.__agReadPatchUpdatePrefs === 'function' && typeof window.__agSetPatchUpdatePrefs === 'function');
const defUpd = window.__agReadPatchUpdatePrefs();
assertEq('Default patch update autoCheck is true', defUpd.autoCheck, true);
assertEq('Default patch update ignoredVersion is empty', defUpd.ignoredVersion, '');

const updRowMock = makeEl('div', null, {
  attrs: { 'data-ag-patch-update-row': '1', 'data-ag-enhance-ui': '1' },
  children: [
    makeEl('span', 'U', { attrs: { 'data-ag-patch-update-label': '1' } }),
    makeEl('span', '', { attrs: { 'data-ag-patch-update-pill': '1' } }),
    makeEl('span', 'US', { attrs: { 'data-ag-patch-update-sub': '1' } }),
    makeEl('button', 'Skip', { attrs: { 'data-ag-patch-update-skip': '1' } }),
    makeEl('button', 'Check', { attrs: { 'data-ag-patch-update-btn': '1' } }),
    makeEl('button', 'On', { attrs: { 'data-ag-patch-update-val': 'on' } }),
    makeEl('button', 'Off', { attrs: { 'data-ag-patch-update-val': 'off' } })
  ]
});
bodyEl.appendChild(updRowMock);
window.__ag_v10_last_patch_update = null;
window.__ag_set_ui_lang_fn('target', false);
window.__ag_sync_font_rows_fn();
assertEq('Patch update row label in ZH', updRowMock.querySelector('[data-ag-patch-update-label="1"]').textContent, '汉化增强补丁更新');
assertEq('Patch update check btn when idle (ZH)', updRowMock.querySelector('[data-ag-patch-update-btn="1"]').textContent, '检查更新');
assertEq('Patch update row hasUpdate=false when idle', updRowMock.getAttribute('data-has-update'), 'false');

document.dispatchEvent({
  type: '__ag_v10_patch_update_status',
  detail: JSON.stringify({ ok: true, hasUpdate: true, latestVersion: '1.7.0', latestDisplay: 'v1.7.0' })
});
assertTrue('Patch update sub reflects v1.7.0 in ZH', updRowMock.querySelector('[data-ag-patch-update-sub="1"]').textContent.includes('发现新版本 v1.7.0'));
assertEq('Patch update pill reflects 新版 v1.7.0', updRowMock.querySelector('[data-ag-patch-update-pill="1"]').textContent, '新版 v1.7.0');
assertEq('Patch update row marks data-has-update=true', updRowMock.getAttribute('data-has-update'), 'true');
assertEq('Patch update button switches to 立即更新…', updRowMock.querySelector('[data-ag-patch-update-btn="1"]').textContent, '立即更新…');

window.__ag_set_ui_lang_fn('en', false);
window.__ag_sync_font_rows_fn();
assertEq('Patch update row label in EN', updRowMock.querySelector('[data-ag-patch-update-label="1"]').textContent, 'Patch Updates');
assertEq('Patch update pill reflects New v1.7.0 in EN', updRowMock.querySelector('[data-ag-patch-update-pill="1"]').textContent, 'New v1.7.0');
assertEq('Patch update button switches to Update Now… in EN', updRowMock.querySelector('[data-ag-patch-update-btn="1"]').textContent, 'Update Now…');
window.__ag_set_ui_lang_fn('target', false);

const uiW = document.getElementById('ag-ui-widgets')?.textContent || '';
assertTrue(
  '5-theme adaptive update palette tokens in #ag-ui-widgets',
  uiW.includes('--ag-upd-accent: #2563EB') &&
  uiW.includes('--ag-upd-accent: #C86D51') &&
  uiW.includes('--ag-upd-accent: #D97757') &&
  uiW.includes('--ag-upd-accent: #76A7B5') &&
  uiW.includes('--ag-upd-accent: #E28566')
);

window.__agSetPatchUpdatePrefs({ autoCheck: false, ignoredVersion: '1.6.1' });
const savedUpdRaw = __memDiskStorage['ag.patch.updatePrefs'];
assertTrue('Patch update prefs persisted to IPC disk storage', !!savedUpdRaw && JSON.parse(savedUpdRaw).autoCheck === false && JSON.parse(savedUpdRaw).ignoredVersion === '1.6.1');
for (const k of Object.keys(localStorage)) delete localStorage[k];
__runV10BootAgain();
const restoredUpd = window.__agReadPatchUpdatePrefs();
assertEq('Simulated restart restored autoCheck=false', restoredUpd.autoCheck, false);
assertEq('Simulated restart restored ignoredVersion=1.6.1', restoredUpd.ignoredVersion, '1.6.1');
window.__ag_v10_last_patch_update = null;
__emitIpc('v10:user-config:updated', Object.assign({}, __userBundleMock, {
  modules: Object.assign({}, __userBundleMock.modules || {}, { patchUpdateCheck: false })
}));
assertEq('patchUpdateCheck=false hides settings update row for private overlay', updRowMock.style.display, 'none');
__emitIpc('v10:user-config:updated', Object.assign({}, __userBundleMock, {
  modules: Object.assign({}, __userBundleMock.modules || {}, { patchUpdateCheck: true })
}));
assertEq('patchUpdateCheck=true restores settings update row visibility', updRowMock.style.display, '');
updRowMock.remove();

if (failures > 0) {
  console.log('TOTAL FAILURES:', failures);
  throw new Error('Patch Test suite failed with ' + failures + ' failures');
} else {
  console.log('ALL PATCH SUITE ASSERTIONS PASSED 100%! (__EXPECTED_DISPLAY__)');
}
"""

    harness_head = harness_head.replace("__EXPECTED_BUILD_ID__", antigravity_patcher.PATCH_BUILD_ID)
    harness_tail = (
        harness_tail
        .replace("__EXPECTED_BUILD_ID__", antigravity_patcher.PATCH_BUILD_ID)
        .replace("__EXPECTED_DISPLAY__", antigravity_patcher.PATCH_DISPLAY)
    )

    # Wrap compiled patch script so we can also invoke it a second time for simulated restart check!
    wrapped_v10 = (
        "function __runV10BootAgain() {\n"
        + compiled_v10_js
        + "\n}\n__runV10BootAgain();\n"
    )
    return harness_head + "\n" + wrapped_v10 + "\n" + harness_tail


def main():
    if not os.path.exists(JSC_PATH):
        print(f"❌ 找不到 JavaScriptCore: {JSC_PATH}")
        sys.exit(1)

    qb_js_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "upstream_ghang", "quota-bar.js")
    with open(qb_js_path, "r", encoding="utf-8") as f:
        qb_raw_js = f.read()
    hardened_qb_js = antigravity_patcher.harden_quota_bar_js(qb_raw_js)
    for needle in (
        "svg.setAttribute('fill', 'none')",
        "track.setAttribute('fill', 'none')",
        "arc.setAttribute('fill', 'none')",
        "POST_TURN_DELAY_MS = 1000",
        "data-ag-quota-refresh-row",
        "data-ag-quota-refresh-group",
        "restartPollTimer",
        "pendingForceRefresh",
    ):
        assert needle in hardened_qb_js, f"harden_quota_bar_js 缺少 {needle}"

    qb_css_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "upstream_ghang", "quota-bar.css")
    with open(qb_css_path, "r", encoding="utf-8") as f:
        qb_raw_css = f.read()
    assert '[data-ag-quota-refresh-group="1"]' in qb_raw_css, "quota-bar.css 缺少 [data-ag-quota-refresh-group=\"1\"]"

    qb_logic_start = qb_raw_js.find("/* QUOTA_BAR_LOGIC_START */")
    qb_logic_end = qb_raw_js.find("/* QUOTA_BAR_LOGIC_END */")
    assert qb_logic_start != -1 and qb_logic_end > qb_logic_start, "quota-bar.js 缺少 QUOTA_BAR_LOGIC 起止标记"
    qb_logic_js = qb_raw_js[qb_logic_start:qb_logic_end]
    qb_test_harness = (
        f"new Function('ctx', {json.dumps(hardened_qb_js)});\nprint('QB_HARDEN_SYNTAX_OK');\n"
        + qb_logic_js
        + """
if (normalizeQuotaBarRefreshSecValue(undefined) !== 30) throw new Error('default refreshSec should be 30');
if (normalizeQuotaBarRefreshSecValue('25s') !== 25) throw new Error('25s should parse to 25');
if (normalizeQuotaBarRefreshSecValue(3) !== 10) throw new Error('min clamp should be 10');
if (normalizeQuotaBarRefreshSecValue(999) !== 300) throw new Error('max clamp should be 300');

const encoded5 = encodePrefsCookieValue({ style: 'compact', click: 'popover', reset5h: false, refreshSec: 25 }, 1700000000);
const parsed5 = parsePrefsCookieString('ag_qb_prefs=' + encoded5);
if (!parsed5 || parsed5.refreshSec !== 25 || parsed5.style !== 'compact' || parsed5.updatedAt !== 1700000000) {
  throw new Error('5-field cookie roundtrip failed: ' + JSON.stringify(parsed5));
}
const parsedLegacy4 = parsePrefsCookieString('ag_qb_prefs=ring|refresh|1|1700000000');
if (!parsedLegacy4 || parsedLegacy4.style !== 'ring' || parsedLegacy4.click !== 'refresh' || parsedLegacy4.reset5h !== true || parsedLegacy4.refreshSec !== undefined) {
  throw new Error('legacy 4-field cookie backward compat failed');
}
const parsedLegacy3 = parsePrefsCookieString('ag_qb_prefs=bar|settings|0');
if (!parsedLegacy3 || parsedLegacy3.style !== 'bar' || parsedLegacy3.click !== 'settings' || parsedLegacy3.reset5h !== false) {
  throw new Error('legacy 3-field cookie backward compat failed');
}

const merged1 = mergeStoredPrefs(
  { style: 'compact', click: 'popover', reset5h: false, refreshSec: 20, updatedAt: 100 },
  { style: 'compact', click: 'popover', reset5h: false, refreshSec: 30, updatedAt: 100 },
  { refreshSec: 30 }
);
if (merged1.prefs.refreshSec !== 20 || merged1.needsCookieBackfill !== true) {
  throw new Error('mergeStoredPrefs should detect refreshSec mismatch for cookie backfill');
}
const merged2 = mergeStoredPrefs(
  { style: 'compact', click: 'popover', reset5h: false, updatedAt: 100 },
  null,
  { refreshSec: 25 }
);
if (merged2.prefs.refreshSec !== 25) {
  throw new Error('mergeStoredPrefs should fallback missing refreshSec to default');
}

const sigEnd = detectTurnFinishedSignal(
  { wasCancelBtnVisible: true, lastMetricsSig: 'sig1' },
  { hasCancelBtn: false, metricsSig: 'sig1' }
);
if (!sigEnd.triggered || !sigEnd.turnEnded) throw new Error('turnEnded must be true when cancel button disappears');

const sigMid = detectTurnFinishedSignal(
  { wasCancelBtnVisible: true, lastMetricsSig: 'sig1' },
  { hasCancelBtn: true, metricsSig: 'sig2' }
);
if (!sigMid.triggered || sigMid.turnEnded) throw new Error('metrics change mid-turn should have triggered=true, turnEnded=false');

const qbWeeklyGroups = [{ displayName: 'Gemini', buckets: [{ window: 'weekly', remainingFraction: 0.8 }, { window: '5h', remainingFraction: 0.9 }] }];
const qb5hOnlyGroups = [{ displayName: 'Gemini', buckets: [{ window: '5h', remainingFraction: 0.9 }] }];
if (!hasWeeklyQuotaBucket(qbWeeklyGroups) || hasWeeklyQuotaBucket(qb5hOnlyGroups)) {
  throw new Error('hasWeeklyQuotaBucket check failed');
}
if (!shouldPreserveWeeklyQuota(qbWeeklyGroups, qb5hOnlyGroups)) {
  throw new Error('shouldPreserveWeeklyQuota should prevent 5h-only downgrade');
}
if (shouldPreserveWeeklyQuota(qbWeeklyGroups, qbWeeklyGroups)) {
  throw new Error('shouldPreserveWeeklyQuota should allow complete weekly+5h update');
}
if (!isQuotaRateLimitError({ code: 429, message: 'Too Many Requests' }) || isQuotaRateLimitError(new Error('network timeout'))) {
  throw new Error('isQuotaRateLimitError classification failed');
}
if (computeQuotaBackoffMs(true, 1) !== 600000 || computeQuotaBackoffMs(false, 1) !== 30000 || computeQuotaBackoffMs(false, 5) !== 300000) {
  throw new Error('computeQuotaBackoffMs check failed');
}

print('QB_REFRESH_LOGIC_OK');
"""
    )
    with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as tf_qb:
        tf_qb.write(qb_test_harness)
        tmp_qb_path = tf_qb.name
    try:
        res_qb = subprocess.run([JSC_PATH, tmp_qb_path], capture_output=True, text=True)
        print(res_qb.stdout.strip())
        if res_qb.returncode != 0 or "QB_HARDEN_SYNTAX_OK" not in res_qb.stdout or "QB_REFRESH_LOGIC_OK" not in res_qb.stdout:
            print("❌ harden_quota_bar_js / quota-bar 刷新逻辑 JSC 校验失败:", res_qb.stdout, res_qb.stderr)
            sys.exit(1)
    finally:
        os.unlink(tmp_qb_path)

    pb_js_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "assets", "patch_backend.js")
    with open(pb_js_path, "r", encoding="utf-8") as f:
        pb_js = f.read()
    for needle in (
        "setupAdhocMacUpdaterBridge",
        "OFFICIAL_GOOGLE_CODESIGN_REQ",
        "EQHXZ8M8AV",
        "--verify",
        "--deep",
        "--strict",
        "autoInstallOnAppQuit",
        "buildMacPostQuitUpdateScript",
        "resolveAutoRepatchScriptPath",
        "readAutoRepatchEnabled",
        "patch_runtime",
        "--no-sync-mirror",
        "v10:inline-diff:read",
        "v10:omni:rpc",
        "AgOmniPreviewServer",
        "readAgInlineDiff",
        "isAgSensitivePath",
    ):
        assert needle in pb_js, f"assets/patch_backend.js 缺少 {needle}"

    pb_harness = (
        f"new Function({json.dumps(pb_js)});\n"
        + """
const console = { log: (...a) => print(a.join(' ')), error: (...a) => print('ERR: ' + a.join(' ')), warn: (...a) => print('WARN: ' + a.join(' ')) };
const _pbProcess = { platform: 'darwin', execPath: '/Applications/Antigravity.app/Contents/MacOS/Antigravity', pid: 12345, env: {} };
const _pbGlobal = globalThis;
function _pbSetTimeout() { return 1; }
function _pbClearTimeout() {}
function _pbSetInterval() { return 1; }
function _pbClearInterval() {}
function _pbSetImmediate(fn) { fn(); }
function _pbTextDecoder() {}
_pbTextDecoder.prototype.decode = () => '';
const _pbBuffer = { from: () => ({ toString: () => '' }), allocUnsafe: () => ({}), byteLength: (s) => String(s || '').length };
const _pbDialogs = [];
const _pbMemFiles = {
  '/tmp/mockhome/.gemini/config/hooks.json': JSON.stringify({ 'my-custom-lint': { enabled: true } })
};
const _pbReqMap = {
  'node:fs': {
    existsSync: (p) => Object.prototype.hasOwnProperty.call(_pbMemFiles, p),
    mkdirSync: () => {},
    readFileSync: (p) => _pbMemFiles[p] || '',
    writeFileSync: (p, data) => { _pbMemFiles[p] = String(data); },
    renameSync: (a, b) => { _pbMemFiles[b] = _pbMemFiles[a]; delete _pbMemFiles[a]; },
    statSync: () => null
  },
  'node:path': { join: (...a) => a.filter(Boolean).join('/'), resolve: (...a) => a[0], dirname: (p) => p.split('/').slice(0,-1).join('/'), basename: (p) => p.split('/').pop(), extname: () => '' },
  'node:os': { homedir: () => '/tmp/mockhome', tmpdir: () => '/tmp', platform: () => 'darwin' },
  'node:crypto': { createHash: () => ({ update: () => ({ digest: () => 'abc' }) }) },
  'node:perf_hooks': { performance: { now: () => 0 } },
  'node:child_process': { execFile: () => {}, spawn: () => ({ unref: () => {} }), spawnSync: () => ({ status: 0 }) },
  'node:url': { pathToFileURL: (p) => ({ href: 'file://' + p }), fileURLToPath: (u) => u },
  'node:sqlite': {}
};
const _pbReq = (k) => _pbReqMap[k] || {};
const _pbMod = { exports: {} };
const _pbFn = new Function(
  'require', 'module', 'exports', 'process', 'global', 'Buffer',
  'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'TextDecoder',
  """
        + json.dumps(pb_js)
        + """
);
_pbFn(_pbReq, _pbMod, _pbMod.exports, _pbProcess, _pbGlobal, _pbBuffer, _pbSetTimeout, _pbClearTimeout, _pbSetInterval, _pbClearInterval, _pbSetImmediate, _pbTextDecoder);
const _pbTest = _pbMod.exports._test;
if (!_pbTest || typeof _pbTest.buildMacPostQuitUpdateScript !== 'function' || typeof _pbTest.setupAdhocMacUpdaterBridge !== 'function') {
  throw new Error('patch_backend._test exports missing');
}
if (!_pbTest.OFFICIAL_GOOGLE_CODESIGN_REQ.includes('EQHXZ8M8AV')) {
  throw new Error('OFFICIAL_GOOGLE_CODESIGN_REQ missing EQHXZ8M8AV');
}
const _pbHandlers = {};
let _pbClosedCount = 0;
const _pbUpdater = {
  autoInstallOnAppQuit: true,
  on(ev, cb) { _pbHandlers[ev] = cb; },
  closeServerIfExists() { _pbClosedCount++; },
  quitAndInstall() { throw new Error('original quitAndInstall should be replaced'); }
};
const _pbMockElectron = {
  app: { isPackaged: true, getName: () => 'Antigravity', quit() {} },
  dialog: { showMessageBox(opts) { _pbDialogs.push(opts); return Promise.resolve({}); } },
  BrowserWindow: { getFocusedWindow: () => null }
};
if (_pbTest.setupAdhocMacUpdaterBridge(_pbMockElectron, _pbUpdater) !== true) {
  throw new Error('setupAdhocMacUpdaterBridge should return true on first init');
}
if (_pbTest.setupAdhocMacUpdaterBridge(_pbMockElectron, _pbUpdater) !== false) {
  throw new Error('setupAdhocMacUpdaterBridge should be idempotent');
}
_pbUpdater.autoInstallOnAppQuit = true;
if (_pbUpdater.autoInstallOnAppQuit !== false) {
  throw new Error('autoInstallOnAppQuit must stay locked to false');
}
_pbHandlers['update-downloaded']({ version: '2.36.0', downloadedFile: '/tmp/nonexistent-update.zip' });
if (_pbClosedCount !== 1) {
  throw new Error('closeServerIfExists should run on update-downloaded');
}
_pbUpdater.quitAndInstall();
if (_pbDialogs.length !== 1 || _pbDialogs[0].type !== 'error') {
  throw new Error('missing zip should display error dialog cleanly');
}
if (_pbTest.readAutoRepatchEnabled() !== true) {
  throw new Error('readAutoRepatchEnabled should default to true');
}
if (_pbTest.resolveAutoRepatchScriptPath() !== '') {
  throw new Error('resolveAutoRepatchScriptPath should return empty when runtime mirror is absent');
}
_pbMemFiles['/tmp/mockhome/.gemini/antigravity/patch_runtime/antigravity_patcher.py'] = '#!/usr/bin/env python3';
_pbMemFiles['/tmp/mockhome/.gemini/antigravity/patch_runtime/version.json'] = '{}';
_pbMemFiles['/tmp/mockhome/.gemini/antigravity/patch_runtime/assets/patch_backend.js'] = '// ok';
if (_pbTest.resolveAutoRepatchScriptPath() !== _pbTest.RUNTIME_PATCHER_PATH) {
  throw new Error('resolveAutoRepatchScriptPath should return RUNTIME_PATCHER_PATH when mirror exists');
}
_pbMemFiles['/tmp/mockhome/.gemini/antigravity/patch_user/config.json'] = JSON.stringify({ autoRepatchOnUpdate: false });
if (_pbTest.readAutoRepatchEnabled() !== false || _pbTest.resolveAutoRepatchScriptPath() !== '') {
  throw new Error('autoRepatchOnUpdate=false must disable auto-repatch');
}
_pbMemFiles['/tmp/mockhome/.gemini/antigravity/patch_user/config.json'] = JSON.stringify({ modules: { autoRepatchOnUpdate: false } });
if (_pbTest.readAutoRepatchEnabled() !== false) {
  throw new Error('modules.autoRepatchOnUpdate=false must disable auto-repatch');
}
_pbMemFiles['/tmp/mockhome/.gemini/antigravity/patch_user/config.json'] = JSON.stringify({ autoRepatchOnUpdate: true });
if (_pbTest.readAutoRepatchEnabled() !== true || _pbTest.resolveAutoRepatchScriptPath() !== _pbTest.RUNTIME_PATCHER_PATH) {
  throw new Error('autoRepatchOnUpdate=true should re-enable auto-repatch');
}
print('MAC_UPDATER_LOCK_OK');

// v1.5 Feature #5 & #12 Backend Helper Tests
const redOut = _pbTest.redactPredictionText('Bearer abcdefghijklmno123 AIzaSyDummyKey12345678901234 sk-proj-abcdef123456 user@example.com');
if (redOut.includes('abcdef') || redOut.includes('AIza') || redOut.includes('sk-proj') || redOut.includes('user@example.com')) {
  throw new Error('redactPredictionText leaked secret/email: ' + redOut);
}
const chk = _pbTest.parseTaskChecklistMd('- [x] Done step\\n- [/] Current step\\n- [ ] Pending item');
if (chk.completed[0] !== 'Done step' || chk.inProgress[0] !== 'Current step' || chk.pending[0] !== 'Pending item') {
  throw new Error('parseTaskChecklistMd failed');
}
if (_pbTest.sanitizeNextPromptSuggestion('NO_SUGGESTION', chk) !== '') throw new Error('NO_SUGGESTION must abtain');
if (_pbTest.sanitizeNextPromptSuggestion('继续。', chk) !== '') throw new Error('filler must be rejected');
if (_pbTest.sanitizeNextPromptSuggestion('Done step', chk) !== '') throw new Error('completed [x] must be deduped');
if (_pbTest.sanitizeNextPromptSuggestion('1. `Run pytest`', chk) !== 'Run pytest') throw new Error('sanitize strip failed');

const sPending = _pbTest.predictNextPromptLocal({
  lastUserText: '帮我检查问题',
  lastAssistantText: '已完成诊断',
  lastTurnStatus: 'DONE',
  recentToolError: '',
  isBackgroundTurn: false,
  taskChecklist: { completed: [], inProgress: [], pending: ['Update README.md'] },
  language: 'zh-CN'
});
if (sPending !== '继续完成：Update README.md') throw new Error('local pending suggestion mismatch: ' + sPending);

const sZhOffer = _pbTest.predictNextPromptLocal({
  lastUserText: '写好了吗',
  lastAssistantText: '改好了，需要我帮你运行全量测试吗？',
  lastTurnStatus: 'DONE',
  recentToolError: '',
  isBackgroundTurn: false,
  taskChecklist: { completed: [], inProgress: [], pending: [] },
  language: 'zh-CN'
});
if (sZhOffer !== '好的，帮我运行全量测试') throw new Error('local zh offer mismatch: ' + sZhOffer);

const sEnOffer = _pbTest.predictNextPromptLocal({
  lastUserText: 'Are changes done?',
  lastAssistantText: 'All edited. Would you like me to run the test suite?',
  lastTurnStatus: 'DONE',
  recentToolError: '',
  isBackgroundTurn: false,
  taskChecklist: { completed: [], inProgress: [], pending: [] },
  language: 'en'
});
if (sEnOffer !== 'Yes, please run the test suite') throw new Error('local en offer mismatch: ' + sEnOffer);

const sChoice = _pbTest.predictNextPromptLocal({
  lastUserText: '怎么改',
  lastAssistantText: '你更倾向方案 A 还是方案 B？',
  lastTurnStatus: 'DONE',
  recentToolError: '',
  isBackgroundTurn: false,
  taskChecklist: { completed: [], inProgress: [], pending: ['ignored when choice open'] },
  language: 'zh-CN'
});
if (sChoice !== '') throw new Error('open A/B choice must abstain, got: ' + sChoice);

const tOff = _pbTest.setRehydrateHookEnabled(false);
const hooksJsonAfterOff = JSON.parse(_pbMemFiles['/tmp/mockhome/.gemini/config/hooks.json']);
if (!tOff.ok || hooksJsonAfterOff['ag-post-compact-rehydrate'].enabled !== false || !hooksJsonAfterOff['my-custom-lint']?.enabled) {
  throw new Error('setRehydrateHookEnabled(false) failed');
}
const tOn = _pbTest.setRehydrateHookEnabled(true);
const hooksJsonAfterOn = JSON.parse(_pbMemFiles['/tmp/mockhome/.gemini/config/hooks.json']);
if (!tOn.ok || hooksJsonAfterOn['ag-post-compact-rehydrate'].enabled !== true) {
  throw new Error('setRehydrateHookEnabled(true) failed');
}
print('NEXT_PROMPT_BACKEND_OK');

// Native Inline Diff & Omni Security / Parser Backend Tests
if (!_pbTest.isAgSensitivePath('/Users/test/.env')) throw new Error('isAgSensitivePath must block .env');
if (!_pbTest.isAgSensitivePath('/Users/test/.ssh/id_rsa')) throw new Error('isAgSensitivePath must block .ssh');
if (!_pbTest.isAgSensitivePath('/etc/passwd')) throw new Error('isAgSensitivePath must block /etc/passwd');
if (_pbTest.isAgSensitivePath('/Users/test/project/README.md')) throw new Error('isAgSensitivePath false positive on README.md');
const parsedDiff = _pbTest.parseAgUnifiedDiff('@@ -1,2 +1,2 @@\\n-old line\\n+new line\\n ctx line\\n');
if (!parsedDiff || parsedDiff.additions !== 1 || parsedDiff.deletions !== 1 || parsedDiff.lines.length !== 4) {
  throw new Error('parseAgUnifiedDiff failed: ' + JSON.stringify(parsedDiff));
}
if (typeof _pbTest.AgOmniPreviewServer !== 'function' || typeof _pbTest.readAgInlineDiff !== 'function' || typeof _pbTest.resolveAgLocalPath !== 'function') {
  throw new Error('Native inline-diff / omni backend exports missing');
}
// Neko Assistant & Context Deep Observer Backend Tests
if (typeof _pbTest.nekoNormalizePrefs !== 'function' || typeof _pbTest.nekoClassifyWaitingStep !== 'function' || typeof _pbTest.nekoAnalyzeTranscript !== 'function') {
  throw new Error('Neko / Context Observer backend exports missing');
}
const np = _pbTest.nekoNormalizePrefs({ size: 999, skin: 'heterochromia', bubbleAutoHideSec: 15, customDialogues: ['hi', 'hi', ''] });
if (np.size !== 180 || np.skin !== 'heterochromia' || np.bubbleAutoHideSec !== 15 || np.customDialogues.length !== 1) {
  throw new Error('nekoNormalizePrefs failed: ' + JSON.stringify(np));
}
if (_pbTest.nekoClassifyWaitingStep({ step: { case: 'askQuestion' } }).kind !== 'question' || _pbTest.nekoClassifyWaitingStep({ step: { case: 'runCommand' } }).kind !== 'command') {
  throw new Error('nekoClassifyWaitingStep classification failed');
}
const skRes = _pbTest.nekoExtractSkillFromPath('/Users/test/.agents/skills/my-skill/SKILL.md');
if (!skRes || skRes.skillName !== 'my-skill' || skRes.relFile !== 'SKILL.md') {
  throw new Error('nekoExtractSkillFromPath failed: ' + JSON.stringify(skRes));
}
_pbMemFiles['/tmp/mockhome/.gemini/antigravity/brain/11111111-2222-3333-4444-555555555555/.system_generated/logs/transcript.jsonl'] = [
  JSON.stringify({ step_index: 0, type: 'USER_INPUT', content: '<USER_REQUEST>hello</USER_REQUEST>' }),
  JSON.stringify({ step_index: 1, type: 'PLANNER_RESPONSE', input_tokens: 1000, cache_read_tokens: 4000, output_tokens: 200, tool_calls: [{ name: 'read_file', args: { Path: '/Users/test/app/src/index.ts' } }] }),
  JSON.stringify({ step_index: 2, type: 'GENERIC', content: 'console.log(1);' })
].join('\\n');
const trRes = _pbTest.nekoAnalyzeTranscript('11111111-2222-3333-4444-555555555555');
if (!trRes.exists || trRes.rounds !== 1 || trRes.steps !== 3 || trRes.contextTokens !== 5000 || trRes.cacheHitPct !== 80 || trRes.topFiles.length !== 1) {
  throw new Error('nekoAnalyzeTranscript failed: ' + JSON.stringify(trRes));
}
print('NATIVE_ADDONS_BACKEND_OK');

// In-App GitHub Patch Self-Updater Backend Tests
if (_pbTest.comparePatchSemver('v1.6.0', '1.6') !== 0) {
  throw new Error('v1.6.0 vs 1.6 must compare equal (no false update prompt)');
}
if (_pbTest.comparePatchSemver('v1.6.1', '1.6') !== 1 || _pbTest.comparePatchSemver('v1.7', 'v1.6.9') !== 1) {
  throw new Error('newer patch/minor versions must compare > 0');
}
if (_pbTest.comparePatchSemver('20261202-v1.5.3', '20261204-v1.6') !== -1) {
  throw new Error('older buildId must compare < 0');
}
if (!_pbTest.isAllowedPatchDownloadUrl('https://codeload.github.com/ChipsWang1226/antigravity-zh-enhanced/zip/refs/tags/v1.6.1')) {
  throw new Error('official codeload zip URL must be allowed');
}
if (_pbTest.isAllowedPatchDownloadUrl('http://codeload.github.com/ChipsWang1226/antigravity-zh-enhanced/zip/refs/tags/v1.6.1')) {
  throw new Error('non-https download URL must be blocked');
}
if (_pbTest.isAllowedPatchDownloadUrl('https://github.com/other/repo/archive/v1.6.1.zip')) {
  throw new Error('third-party github repo URL must be blocked');
}
const cands16 = _pbTest.extractTagArchiveCandidates('1.6', '');
if (!cands16.some((u) => u.endsWith('/refs/tags/v1.6.0'))) {
  throw new Error('extractTagArchiveCandidates should include v1.6.0 fallback for 2-digit version');
}
const relEqual = _pbTest.normalizePatchReleaseInfo({ tag_name: 'v1.6.0', body: 'Same' }, null, '1.6', '20261204-v1.6');
if (relEqual.hasUpdate !== false) {
  throw new Error('normalizePatchReleaseInfo must report hasUpdate=false when tag is v1.6.0 and current is 1.6');
}
const relNew = _pbTest.normalizePatchReleaseInfo({ tag_name: 'v1.6.1', body: '**New feature**', html_url: 'https://github.com/ChipsWang1226/antigravity-zh-enhanced/releases/tag/v1.6.1' }, null, '1.6', '20261204-v1.6');
if (!relNew.hasUpdate || relNew.latestTag !== 'v1.6.1' || !relNew.downloadUrl.includes('/refs/tags/v1.6.1')) {
  throw new Error('normalizePatchReleaseInfo failed for v1.6.1');
}
const relRawFallback = _pbTest.normalizePatchReleaseInfo(null, { version: '1.7', display: 'v1.7', history: [{ version: 'v1.7', summary: 'Major update' }] }, '1.6', '20261204-v1.6');
if (!relRawFallback.hasUpdate || relRawFallback.latestTag !== 'v1.7.0' || relRawFallback.notes !== 'Major update') {
  throw new Error('normalizePatchReleaseInfo raw fallback failed: ' + JSON.stringify(relRawFallback));
}
const atomMock = '<feed><entry><id>tag:github.com,2008:Repository/1/v1.6.1</id><updated>2026-12-04T09:00:00Z</updated><link href="https://github.com/ChipsWang1226/antigravity-zh-enhanced/releases/tag/v1.6.1"/><title>v1.6.1</title><content type="html">&lt;h2&gt;Updates&lt;/h2&gt;&lt;ul&gt;&lt;li&gt;Added &lt;b&gt;Auto Updater&lt;/b&gt;&lt;/li&gt;&lt;/ul&gt;</content></entry></feed>';
const parsedAtom = _pbTest.parseGithubReleaseAtom(atomMock);
if (!parsedAtom || parsedAtom.tag_name !== 'v1.6.1' || !parsedAtom.body.includes('Auto Updater')) {
  throw new Error('parseGithubReleaseAtom failed: ' + JSON.stringify(parsedAtom));
}
print('PATCH_SELF_UPDATER_BACKEND_OK');

print('__PATCH_SH_START__');
print(_pbTest.buildPatchSelfUpdateShellScript());
print('__PATCH_SH_END__');

print('__SH_START__');
print(_pbTest.buildMacPostQuitUpdateScript());
print('__SH_END__');
"""
    )
    with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as tf_pb:
        tf_pb.write(pb_harness)
        tmp_pb_path = tf_pb.name
    try:
        res_pb = subprocess.run([JSC_PATH, tmp_pb_path], capture_output=True, text=True)
        if res_pb.returncode != 0 or "MAC_UPDATER_LOCK_OK" not in res_pb.stdout or "NEXT_PROMPT_BACKEND_OK" not in res_pb.stdout or "NATIVE_ADDONS_BACKEND_OK" not in res_pb.stdout or "PATCH_SELF_UPDATER_BACKEND_OK" not in res_pb.stdout:
            print("❌ patch_backend.js macOS 更新桥接 / v1.5 后端 JSC 校验失败:\n", res_pb.stdout, "\n", res_pb.stderr)
            sys.exit(1)
        print("MAC_UPDATER_LOCK_OK")
        print("NEXT_PROMPT_BACKEND_OK")
        print("NATIVE_ADDONS_BACKEND_OK")
        print("PATCH_SELF_UPDATER_BACKEND_OK")
        psh_start = res_pb.stdout.find("__PATCH_SH_START__\n")
        psh_end = res_pb.stdout.find("\n__PATCH_SH_END__")
        assert psh_start != -1 and psh_end != -1, "无法提取 buildPatchSelfUpdateShellScript 输出"
        psh_script = res_pb.stdout[psh_start + len("__PATCH_SH_START__\n"):psh_end]
        with tempfile.NamedTemporaryFile("w", suffix=".sh", delete=False, encoding="utf-8") as tf_psh:
            tf_psh.write(psh_script)
            tmp_psh_path = tf_psh.name
        try:
            res_psh = subprocess.run(["/bin/sh", "-n", tmp_psh_path], capture_output=True, text=True)
            assert res_psh.returncode == 0, f"self_update.sh /bin/sh -n 语法校验失败: {res_psh.stderr}"
            for req_psh in ('antigravity_patcher.py" install --app-path "$TARGET"', 'open -n "$TARGET"'):
                assert req_psh in psh_script, f"self_update.sh 缺少关键逻辑: {req_psh}"
            print("PATCH_SELF_UPDATE_SCRIPT_OK")
        finally:
            os.unlink(tmp_psh_path)
        sh_start = res_pb.stdout.find("__SH_START__\n")
        sh_end = res_pb.stdout.find("\n__SH_END__")
        if sh_start == -1 or sh_end == -1:
            print("❌ 无法提取 buildMacPostQuitUpdateScript 输出")
            sys.exit(1)
        sh_script = res_pb.stdout[sh_start + len("__SH_START__\n"):sh_end]
        with tempfile.NamedTemporaryFile("w", suffix=".sh", delete=False, encoding="utf-8") as tf_sh:
            tf_sh.write(sh_script)
            tmp_sh_path = tf_sh.name
        try:
            res_sh = subprocess.run(["/bin/sh", "-n", tmp_sh_path], capture_output=True, text=True)
            if res_sh.returncode != 0:
                print("❌ apply_update.sh /bin/sh -n 语法校验失败:\n", res_sh.stderr)
                sys.exit(1)
            for req_sh in (
                '--app-path "$TARGET"',
                '--no-sync-mirror',
                'app.asar.bak',
                '/usr/bin/codesign -v "$TARGET"',
            ):
                assert req_sh in sh_script, f"apply_update.sh 缺少关键逻辑: {req_sh}"
            print("MAC_UPDATER_SCRIPT_SYNTAX_OK")
        finally:
            os.unlink(tmp_sh_path)

        # End-to-End apply_update.sh Auto-Repatch & Rollback Verification (isolated temp dir)
        with tempfile.TemporaryDirectory(prefix="ag_repatch_e2e_") as e2e_dir:
            sh_path = os.path.join(e2e_dir, "apply_update.sh")
            with open(sh_path, "w", encoding="utf-8") as sf:
                sf.write(sh_script)
            os.chmod(sh_path, 0o700)

            fake_bin = os.path.join(e2e_dir, "bin")
            os.makedirs(fake_bin, exist_ok=True)
            open_record = os.path.join(e2e_dir, "open_record.txt")
            fake_open = os.path.join(fake_bin, "open")
            with open(fake_open, "w", encoding="utf-8") as of:
                of.write(
                    "#!/bin/sh\n"
                    "if [ \"$1\" = \"-n\" ]; then shift; fi\n"
                    "T=\"$1\"\n"
                    "ASAR_CONTENT=\"$(cat \"$T/Contents/Resources/app.asar\" 2>/dev/null)\"\n"
                    f"printf '%s|%s\\n' \"$T\" \"$ASAR_CONTENT\" >> \"{open_record}\"\n"
                    "exit 0\n"
                )
            os.chmod(fake_open, 0o755)
            e2e_env = os.environ.copy()
            e2e_env["PATH"] = f"{fake_bin}:{e2e_env.get('PATH', '/usr/bin:/bin')}"

            # Wait for a short-lived PID to exit cleanly
            p_dead = subprocess.Popen(["/bin/sh", "-c", "exit 0"])
            p_dead.wait()
            dead_pid = str(p_dead.pid)

            # Scenario A: auto-repatch succeeds before open
            target_a = os.path.join(e2e_dir, "A_Target.app")
            staged_a = os.path.join(e2e_dir, "A_Staged.app")
            stage_dir_a = os.path.join(e2e_dir, "A_StageDir")
            os.makedirs(os.path.join(target_a, "Contents", "Resources"), exist_ok=True)
            os.makedirs(os.path.join(staged_a, "Contents", "Resources"), exist_ok=True)
            os.makedirs(stage_dir_a, exist_ok=True)
            with open(os.path.join(target_a, "Contents", "Resources", "app.asar"), "w", encoding="utf-8") as f:
                f.write("OLD_APP")
            with open(os.path.join(staged_a, "Contents", "Info.plist"), "w", encoding="utf-8") as f:
                f.write("<plist/>")
            with open(os.path.join(staged_a, "Contents", "Resources", "app.asar"), "w", encoding="utf-8") as f:
                f.write("OFFICIAL_NEW_V2")

            repatch_ok_py = os.path.join(e2e_dir, "repatch_ok.py")
            with open(repatch_ok_py, "w", encoding="utf-8") as rf:
                rf.write(
                    "import os, sys\n"
                    "assert sys.argv[1] == 'install' and sys.argv[2] == '--app-path' and '--no-sync-mirror' in sys.argv, sys.argv\n"
                    "asar = os.path.join(sys.argv[3], 'Contents', 'Resources', 'app.asar')\n"
                    "assert open(asar, encoding='utf-8').read() == 'OFFICIAL_NEW_V2'\n"
                    "with open(asar, 'w', encoding='utf-8') as f:\n"
                    "    f.write('PATCHED_V2')\n"
                )
            log_a = os.path.join(e2e_dir, "logs", "repatch_a.log")
            res_a = subprocess.run(
                ["/bin/sh", sh_path, dead_pid, target_a, staged_a, stage_dir_a, "", repatch_ok_py, log_a, sys.executable],
                env=e2e_env,
                capture_output=True,
                text=True,
                timeout=30,
            )
            assert res_a.returncode == 0, f"Scenario A 失败: {res_a.stderr}"
            assert open(os.path.join(target_a, "Contents", "Resources", "app.asar"), encoding="utf-8").read() == "PATCHED_V2"
            assert f"{target_a}|PATCHED_V2" in open(open_record, encoding="utf-8").read()
            assert "Auto-repatch exit=0" in open(log_a, encoding="utf-8").read()

            # Scenario B: auto-repatch fails -> rolls back app.asar.bak to official app.asar and still opens app
            target_b = os.path.join(e2e_dir, "B_Target.app")
            staged_b = os.path.join(e2e_dir, "B_Staged.app")
            stage_dir_b = os.path.join(e2e_dir, "B_StageDir")
            os.makedirs(os.path.join(target_b, "Contents", "Resources"), exist_ok=True)
            os.makedirs(os.path.join(staged_b, "Contents", "Resources"), exist_ok=True)
            os.makedirs(stage_dir_b, exist_ok=True)
            with open(os.path.join(target_b, "Contents", "Resources", "app.asar"), "w", encoding="utf-8") as f:
                f.write("OLD_APP")
            with open(os.path.join(staged_b, "Contents", "Info.plist"), "w", encoding="utf-8") as f:
                f.write("<plist/>")
            with open(os.path.join(staged_b, "Contents", "Resources", "app.asar"), "w", encoding="utf-8") as f:
                f.write("OFFICIAL_NEW_V2")

            repatch_fail_py = os.path.join(e2e_dir, "repatch_fail.py")
            with open(repatch_fail_py, "w", encoding="utf-8") as rf:
                rf.write(
                    "import os, shutil, sys\n"
                    "res_dir = os.path.join(sys.argv[3], 'Contents', 'Resources')\n"
                    "asar = os.path.join(res_dir, 'app.asar')\n"
                    "shutil.copy2(asar, os.path.join(res_dir, 'app.asar.bak'))\n"
                    "with open(asar, 'w', encoding='utf-8') as f:\n"
                    "    f.write('CORRUPT_PARTIAL')\n"
                    "sys.exit(1)\n"
                )
            log_b = os.path.join(e2e_dir, "logs", "repatch_b.log")
            res_b = subprocess.run(
                ["/bin/sh", sh_path, dead_pid, target_b, staged_b, stage_dir_b, "", repatch_fail_py, log_b, sys.executable],
                env=e2e_env,
                capture_output=True,
                text=True,
                timeout=30,
            )
            assert res_b.returncode == 0, f"Scenario B 不应阻塞启动: {res_b.stderr}"
            assert open(os.path.join(target_b, "Contents", "Resources", "app.asar"), encoding="utf-8").read() == "OFFICIAL_NEW_V2"
            assert not os.path.exists(os.path.join(target_b, "Contents", "Resources", "app.asar.bak"))
            assert f"{target_b}|OFFICIAL_NEW_V2" in open(open_record, encoding="utf-8").read()
            assert "Auto-repatch exit=1" in open(log_b, encoding="utf-8").read()

            # Scenario C: antigravity_patcher.py transactional protection (anchor mismatch leaves app.asar untouched & no .bak)
            tx_app = os.path.join(e2e_dir, "TX_Target.app")
            tx_src = os.path.join(e2e_dir, "tx_src")
            os.makedirs(os.path.join(tx_app, "Contents", "Resources"), exist_ok=True)
            os.makedirs(os.path.join(tx_src, "dist"), exist_ok=True)
            with open(os.path.join(tx_src, "dist", "preload.js"), "w", encoding="utf-8") as f:
                f.write("console.log('clean');\n")
            with open(os.path.join(tx_src, "dist", "main.js"), "w", encoding="utf-8") as f:
                f.write("console.log('missing anchor');\n")
            tx_header = {
                "files": {
                    "dist": {
                        "files": {
                            "preload.js": {"size": 0, "offset": "0"},
                            "main.js": {"size": 0, "offset": "0"},
                        }
                    }
                }
            }
            with open(os.path.join(tx_src, "__asar_header__.json"), "w", encoding="utf-8") as hf:
                json.dump(tx_header, hf)
            tx_asar = os.path.join(tx_app, "Contents", "Resources", "app.asar")
            antigravity_patcher.pack_asar(tx_src, tx_asar)
            orig_tx_sha = antigravity_patcher.sha256_file(tx_asar)
            patcher_py = os.path.join(os.path.dirname(os.path.abspath(__file__)), "antigravity_patcher.py")
            tx_env = os.environ.copy()
            tx_env["HOME"] = e2e_dir
            res_tx = subprocess.run(
                [sys.executable, patcher_py, "install", "--app-path", tx_app, "--no-sync-mirror"],
                env=tx_env,
                capture_output=True,
                text=True,
                timeout=30,
            )
            assert res_tx.returncode != 0, "锚点缺失应返回非 0 退出码"
            assert antigravity_patcher.sha256_file(tx_asar) == orig_tx_sha, "失败时不应改写原 app.asar"
            assert not os.path.exists(tx_asar + ".bak"), "预打包失败时不应残留 app.asar.bak"

        print("AUTO_REPATCH_E2E_OK")
    finally:
        os.unlink(tmp_pb_path)

    # ASAR 4-byte Pickle header alignment regression test (all remainders 0..3)
    pkg_text = '{"name":"test","main":"dist/main.js"}'
    main_text = '"use strict";\nconsole.log("ok");\n'
    with tempfile.TemporaryDirectory() as tmp_asar_dir:
        seen_rems = set()
        for k in range(4):
            src_dir = os.path.join(tmp_asar_dir, f"src_{k}")
            out_dir = os.path.join(tmp_asar_dir, f"out_{k}")
            os.makedirs(os.path.join(src_dir, "dist"), exist_ok=True)
            extra_name = f"file_{'x' * k}.js"
            with open(os.path.join(src_dir, "package.json"), "w", encoding="utf-8") as f:
                f.write(pkg_text)
            with open(os.path.join(src_dir, "dist", "main.js"), "w", encoding="utf-8") as f:
                f.write(main_text)
            with open(os.path.join(src_dir, extra_name), "w", encoding="utf-8") as f:
                f.write("/* pad */\n")
            header_obj = {
                "files": {
                    "package.json": {"size": 0, "offset": "0"},
                    extra_name: {"size": 0, "offset": "0"},
                    "dist": {"files": {"main.js": {"size": 0, "offset": "0"}}},
                }
            }
            with open(os.path.join(src_dir, "__asar_header__.json"), "w", encoding="utf-8") as hf:
                json.dump(header_obj, hf)
            asar_path = os.path.join(tmp_asar_dir, f"app_{k}.asar")
            antigravity_patcher.pack_asar(src_dir, asar_path)
            with open(asar_path, "rb") as af:
                a, s1, s2, hlen = struct.unpack("<IIII", af.read(16))
                aligned = (hlen + 3) & ~3
                assert a == 4, f"ASAR magic/version mismatch: {a}"
                assert s1 == aligned + 8, f"s1 mismatch: {s1} != {aligned + 8}"
                assert s2 == aligned + 4, f"s2 mismatch: {s2} != {aligned + 4}"
                af.seek(16 + hlen)
                pad_bytes = af.read(aligned - hlen)
                assert pad_bytes == b"\x00" * (aligned - hlen), f"Padding bytes non-zero: {pad_bytes!r}"
                seen_rems.add(hlen % 4)
            assert antigravity_patcher.read_asar_entry(asar_path, ("package.json",)) == pkg_text
            assert antigravity_patcher.read_asar_entry(asar_path, ("dist", "main.js")) == main_text
            antigravity_patcher.unpack_asar(asar_path, out_dir)
            with open(os.path.join(out_dir, "package.json"), "r", encoding="utf-8") as f:
                assert f.read() == pkg_text
            with open(os.path.join(out_dir, "dist", "main.js"), "r", encoding="utf-8") as f:
                assert f.read() == main_text
        assert seen_rems == {0, 1, 2, 3}, f"未覆盖全部分组余数: {seen_rems}"
    print("ASAR_ALIGNMENT_OK")

    # Feature #5: Post-Compaction Context Rehydration Hook Subprocess Verification
    rehydrate_script = os.path.join(os.path.dirname(os.path.abspath(__file__)), "assets", "rehydrate_after_compact.py")
    assert os.path.isfile(rehydrate_script), f"缺少 {rehydrate_script}"
    with tempfile.TemporaryDirectory() as tmp_rh_dir:
        conv_dir = os.path.join(tmp_rh_dir, "conv1")
        logs_dir = os.path.join(conv_dir, ".system_generated", "logs")
        os.makedirs(logs_dir, exist_ok=True)
        t_path = os.path.join(logs_dir, "transcript.jsonl")
        f_path = os.path.join(logs_dir, "transcript_full.jsonl")
        task_path = os.path.join(conv_dir, "task.md")
        with open(task_path, "w", encoding="utf-8") as f:
            f.write("- [x] Done task\n- [/] Active AIzaSySecretKey1234567890123456\n- [ ] Verify hook\n\n```python\nprint(1)\n")

        def run_rh(payload_dict):
            r = subprocess.run(
                ["/usr/bin/python3", "-B", rehydrate_script],
                input=json.dumps(payload_dict),
                capture_output=True,
                text=True,
                timeout=10,
            )
            assert r.returncode == 0, f"rehydrate_after_compact 失败: {r.stderr}"
            return json.loads(r.stdout.strip())

        base_lines = [
            json.dumps({"step_index": 0, "type": "USER_INPUT", "content": "<USER_REQUEST>Build v1.5 Bearer secret_tok_987654321</USER_REQUEST>"}),
            json.dumps({
                "step_index": 1,
                "type": "PLANNER_RESPONSE",
                "content": "Editing files\n```python\nprint(1)",
                "tool_calls": [
                    {"name": "default_api:edit_file", "args": {"Path": "/tmp/app.py"}},
                    {"name": "default_api:read_file", "args": {"Path": "/tmp/.env"}},
                ],
            }),
        ]
        with open(t_path, "w", encoding="utf-8") as f:
            f.write("\n".join(base_lines) + "\n")
        with open(f_path, "w", encoding="utf-8") as f:
            f.write("\n".join(base_lines) + "\n")

        out_no_cp = run_rh({"conversationId": "conv1", "transcriptPath": t_path})
        assert out_no_cp == {}, f"无 CHECKPOINT 时应返回 {{}}，实得 {out_no_cp}"

        cp_line = json.dumps({"step_index": 2, "type": "CHECKPOINT", "created_at": "2026-12-01T22:00:00Z"})
        post_line = json.dumps({"step_index": 3, "type": "USER_INPUT", "content": "<USER_REQUEST>After compact</USER_REQUEST>"})
        with open(t_path, "a", encoding="utf-8") as f:
            f.write(cp_line + "\n" + post_line + "\n")
        with open(f_path, "a", encoding="utf-8") as f:
            f.write(cp_line + "\n" + post_line + "\n")

        out_cp = run_rh({"conversationId": "conv1", "transcriptPath": t_path})
        injected = out_cp.get("injectSteps", [{}])[0].get("systemMessage", {}).get("systemMessage", "")
        assert "[Post-Compaction Context Rehydration | cp=2:" in injected, f"缺少 rehydration header: {out_cp}"
        assert "/tmp/app.py" in injected and "/tmp/.env" not in injected, "文件路径过滤失败"
        assert "secret_tok_987654321" not in injected and "AIzaSySecretKey" not in injected, "敏感凭据脱敏失败"
        assert injected.rstrip().endswith("```"), "未闭合代码块补全失败"

        out_dup = run_rh({"conversationId": "conv1", "transcriptPath": t_path})
        assert out_dup == {}, f"同一 CHECKPOINT 重复运行应去重返回 {{}}，实得 {out_dup}"

        # Cold-start guard check (cp=2, max_step=25 -> gap > 16)
        cold_dir = os.path.join(tmp_rh_dir, "coldconv", ".system_generated", "logs")
        os.makedirs(cold_dir, exist_ok=True)
        cold_t = os.path.join(cold_dir, "transcript.jsonl")
        with open(cold_t, "w", encoding="utf-8") as f:
            f.write(json.dumps({"step_index": 2, "type": "CHECKPOINT", "created_at": "2026-12-01T10:00:00Z"}) + "\n")
            f.write(json.dumps({"step_index": 25, "type": "USER_INPUT", "content": "<USER_REQUEST>Much later</USER_REQUEST>"}) + "\n")
        out_cold = run_rh({"conversationId": "coldconv", "transcriptPath": cold_t})
        assert out_cold == {}, f"冷启动旧 CHECKPOINT 守卫应返回 {{}}，实得 {out_cold}"
    print("REHYDRATE_HOOK_TEST_OK")

    backend_js_path = os.path.join(os.path.dirname(__file__), "assets", "patch_backend.js")
    with open(backend_js_path, "r", encoding="utf-8") as f:
        backend_src = f.read()
    norm_idx = backend_src.find("function normalizeOverrideDict(rawObj)")
    assert norm_idx != -1, "patch_backend.js 缺少 normalizeOverrideDict"
    norm_end = backend_src.find("\n}\n", norm_idx)
    assert norm_end != -1, "无法定位 normalizeOverrideDict 结束边界"
    norm_fn_src = backend_src[norm_idx : norm_end + 3]
    norm_probe = norm_fn_src + """
const res = normalizeOverrideDict({
  _comment: "strip me",
  _exemptPopups: ["addContext", "quota"],
  _exemptRegexes: ["^Resets\\\\s+in\\\\b", "^(?:<?\\\\d+(?:\\\\.\\\\d+)?)?%\\\\s*left$"],
  "% left": "% left",
});
if (res._comment !== undefined) throw new Error("_comment not stripped");
if (JSON.stringify(res._exemptPopups) !== JSON.stringify(["addContext", "quota"])) throw new Error("_exemptPopups lost");
if (res._exemptRegexes.length !== 2) throw new Error("_exemptRegexes lost");
if (res["% left"] !== "% left") throw new Error("static override lost");
print("OVERRIDE_EXEMPT_BRIDGE_OK");
"""
    norm_res = subprocess.run([JSC_PATH, "-e", norm_probe], capture_output=True, text=True)
    assert norm_res.returncode == 0 and "OVERRIDE_EXEMPT_BRIDGE_OK" in norm_res.stdout, (
        f"normalizeOverrideDict 回归校验失败: {norm_res.stdout} {norm_res.stderr}"
    )
    print("OVERRIDE_EXEMPT_BRIDGE_OK")

    # GPL-3.0 License, Attribution Notices & Mascot/Effort Slider Plugin Builders Check
    repo_root = os.path.dirname(os.path.abspath(__file__))
    license_txt = open(os.path.join(repo_root, "LICENSE"), "r", encoding="utf-8").read()
    assert "GNU GENERAL PUBLIC LICENSE" in license_txt and "Version 3" in license_txt, "LICENSE 必须为 GNU GPL-3.0"
    notice_txt = open(os.path.join(repo_root, "NOTICE"), "r", encoding="utf-8").read()
    tpn_txt = open(os.path.join(repo_root, "THIRD_PARTY_NOTICES.md"), "r", encoding="utf-8").read()
    for req_attr in ("RMvdesi/obsidian-prism", "LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider", "yunjuanyunshu114-byte/antigravity-observer"):
        assert req_attr in notice_txt and req_attr in tpn_txt, f"NOTICE / THIRD_PARTY_NOTICES.md 缺少署名: {req_attr}"
    for req_neko_file in (
        os.path.join(repo_root, "upstream_neko", "LICENSE"),
        os.path.join(repo_root, "upstream_neko", "assets", "frames", "idle.webp"),
        os.path.join(repo_root, "upstream_neko", "assets", "skins", "heterochromia", "idle.webp"),
        os.path.join(repo_root, "upstream_neko", "assets", "sounds", "review_alert.wav"),
    ):
        assert os.path.isfile(req_neko_file), f"缺少 upstream_neko 资源文件: {req_neko_file}"

    rt_tpl_txt = open(os.path.join(repo_root, "assets", "runtime_template.js"), "r", encoding="utf-8").read()
    theme_css_txt = open(os.path.join(repo_root, "assets", "theme.css"), "r", encoding="utf-8").read()
    backend_js_txt = open(os.path.join(repo_root, "assets", "patch_backend.js"), "r", encoding="utf-8").read()
    for req_rt in ("isContextRingEnhanced", "showMetricsTooltipForPill", "initContextRingEnhancer", "ag-ctx-ring-converged-box"):
        assert req_rt in rt_tpl_txt, f"assets/runtime_template.js 缺少上下文圆环收敛逻辑: {req_rt}"
    for req_css in (
        ":is(#ag-live-metrics-tooltip, #ag-ctx-ring-metrics) .ag-tt-",
        'html[data-ag-ctx-ring-enhance="1"] :is(#ag-live-metrics-pill, .ag-live-metrics-pill) .ag-ctx-ring',
        "#ag-ctx-ring-converged-box #ag-ctx-ring-metrics .ag-tt-ring-split-track",
    ):
        assert req_css in theme_css_txt, f"assets/theme.css 缺少极简胶囊/圆环弹窗样式: {req_css}"
    for req_be in ("ringTooltipHtml", "本轮与会话", "缓存命中", "ag-tt-ring-split-track"):
        assert req_be in backend_js_txt, f"assets/patch_backend.js 缺少方案 C ringTooltipHtml 字段或结构: {req_be}"

    mw_marker = "const nativeCode = \""
    mw_pos = rt_tpl_txt.index(mw_marker) + len("const nativeCode = ")
    mw_end = rt_tpl_txt.index(";\n", mw_pos)
    native_mw_js = json.loads(rt_tpl_txt[mw_pos:mw_end])
    ring_js = native_mw_js[native_mw_js.index("function initContextRingEnhancer()"):]
    assert "payload.ringTooltipHtml || payload.tooltipHtml" in ring_js, "initContextRingEnhancer 未优先使用 ringTooltipHtml"
    assert "'✦ Deep Breakdown'" not in ring_js and "'✦ 深度拆解'" not in ring_js, "initContextRingEnhancer 仍残留 ✦ 图标"
    for legacy_emoji in ("🛠 ", "📚 ", "🏋 ", "📄 "):
        assert legacy_emoji not in ring_js, f"initContextRingEnhancer 深度拆解卡片仍残留 Emoji: {legacy_emoji}"
    pill_fn_start = rt_tpl_txt.index("  function isContextRingEnhanced() {")
    pill_fn_end = rt_tpl_txt.index("\n  function createPillElement()", pill_fn_start)
    pill_tt_snippet = rt_tpl_txt[pill_fn_start:pill_fn_end]
    with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as tf_mw:
        tf_mw.write(
            f"new Function({json.dumps(native_mw_js)});\n"
            "var ttAttrs = { 'data-visible': '1' };\n"
            "var ttMock = { innerHTML: '', style: {}, offsetWidth: 400, offsetHeight: 220,\n"
            "  getAttribute: function(k){ return ttAttrs[k] || ''; },\n"
            "  setAttribute: function(k,v){ ttAttrs[k] = String(v); }\n"
            "};\n"
            "var docAttr = { 'data-ag-ctx-ring-enhance': '1' };\n"
            "var window = { innerWidth: 1200, innerHeight: 800, __ag_active_tooltip_pill: 'old' };\n"
            "var document = { documentElement: { getAttribute: function(k){ return docAttr[k] || null; } },\n"
            "  getElementById: function(id){ return id === 'ag-live-metrics-tooltip' ? ttMock : null; }\n"
            "};\n"
            "var pillTooltipMap = new WeakMap();\n"
            "function isWeakMapInstance(v){ return v instanceof WeakMap; }\n"
            "function ensureMetricsTooltip(){ return ttMock; }\n"
            "var pill = { isConnected: true, getBoundingClientRect: function(){ return { left: 20, top: 600 }; } };\n"
            "pillTooltipMap.set(pill, '<div class=\"ag-tt-hdr\">Test</div>');\n"
            + pill_tt_snippet + "\n"
            "showMetricsTooltipForPill(pill);\n"
            "if (ttAttrs['data-visible'] !== '0' || window.__ag_active_tooltip_pill !== null) throw new Error('Tooltip not suppressed when enhanced');\n"
            "docAttr['data-ag-ctx-ring-enhance'] = '0';\n"
            "showMetricsTooltipForPill(pill);\n"
            "if (ttAttrs['data-visible'] !== '1' || window.__ag_active_tooltip_pill !== pill) throw new Error('Tooltip not restored when disabled');\n"
            "print('CTX_RING_CONVERGE_JSC_OK');\n"
        )
        tmp_mw_path = tf_mw.name
    try:
        res_mw = subprocess.run([JSC_PATH, tmp_mw_path], capture_output=True, text=True)
        assert res_mw.returncode == 0 and "CTX_RING_CONVERGE_JSC_OK" in res_mw.stdout, (
            f"上下文圆环弹窗/悬浮卡抑制 JSC 测试失败: {res_mw.stdout} {res_mw.stderr}"
        )
    finally:
        os.unlink(tmp_mw_path)
    print("CTX_RING_CONVERGE_JSC_OK")

    hop_src = open(os.path.join(repo_root, "upstream_prism", "mascot-hop-transition.js"), "r", encoding="utf-8").read()
    rig_src = open(os.path.join(repo_root, "upstream_prism", "dual-mascot-rig.js"), "r", encoding="utf-8").read()
    mascot_js = antigravity_patcher.build_mascot_plugin_js(hop_src, rig_src)
    assert "data-ag-theme-mode" in mascot_js and "__ag_v10_addon_prefs_sync" in mascot_js, "build_mascot_plugin_js 缺少主题适配或设置同步"
    for req_drag in ("let freeDrag = !!options.freeDrag;", "data-ag-free-flight", "bopts.freeReturn", "freeDrag: fd", "findMascotHost"):
        assert req_drag in mascot_js, f"build_mascot_plugin_js 缺少全屏拖动/回弹锚点: {req_drag}"

    effort_src = open(os.path.join(repo_root, "upstream_effort_slider", "client.js"), "r", encoding="utf-8").read()
    effort_js = antigravity_patcher.build_effort_slider_plugin_js(effort_src)
    for req_perf in ("animSnapCache", "if (opts.seat) {", "contain: layout style;", "__agCodexEffortSliderDisableAutoBoot = true"):
        assert req_perf in effort_js, f"build_effort_slider_plugin_js 缺少性能优化/守护标记: {req_perf}"
    assert "box-shadow: 0 0 5px rgba(216, 180, 254, 0.95);" not in effort_js, "build_effort_slider_plugin_js 未移除星光点 blur box-shadow"

    with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as tf_plg:
        tf_plg.write(
            f"new Function('ctx', {json.dumps(mascot_js)});\n"
            f"new Function('ctx', {json.dumps(effort_js)});\n"
            "print('MASCOT_EFFORT_SYNTAX_OK');\n"
        )
        tmp_plg_path = tf_plg.name
    try:
        res_plg = subprocess.run([JSC_PATH, tmp_plg_path], capture_output=True, text=True)
        assert res_plg.returncode == 0 and "MASCOT_EFFORT_SYNTAX_OK" in res_plg.stdout, (
            f"Mascot / Effort Slider 插件 JSC 语法校验失败: {res_plg.stdout} {res_plg.stderr}"
        )
    finally:
        os.unlink(tmp_plg_path)
    print("MASCOT_EFFORT_SYNTAX_OK")

    with tempfile.TemporaryDirectory(prefix="ag_native_patch_test_") as tmp_native_dir:
        os.makedirs(os.path.join(tmp_native_dir, "dist", "computer"), exist_ok=True)
        os.makedirs(os.path.join(tmp_native_dir, "dist", "remote"), exist_ok=True)
        with open(os.path.join(tmp_native_dir, "dist", "tray.js"), "w", encoding="utf-8") as f:
            f.write(
                "function formatRunningAgentsLabel(count) {\n"
                "    return ((count > 0 ? `${count}` : 'No') +\n"
                "        ' agent' +\n"
                "        (count === 1 ? '' : 's') +\n"
                "        ' running');\n"
                "}\n"
            )
        with open(os.path.join(tmp_native_dir, "dist", "updater.js"), "w", encoding="utf-8") as f:
            f.write(
                'MenuUpdateStep["CheckForUpdates"] = "Check for Updates";\n'
                'MenuUpdateStep["CheckingForUpdates"] = "Checking for Updates...";\n'
                'MenuUpdateStep["DownloadingUpdate"] = "Downloading Update...";\n'
                'MenuUpdateStep["RestartToUpdate"] = "Restart to Update";\n'
                "title: 'Check for Updates',\nmessage: 'No updates available',\nbuttons: ['OK'],\n"
            )
        with open(os.path.join(tmp_native_dir, "dist", "preload.js"), "w", encoding="utf-8") as f:
            f.write("const api = { showContextMenu: (items) => electron_1.ipcRenderer.invoke('window:show-context-menu', items), };\n")
        with open(os.path.join(tmp_native_dir, "dist", "deviceChooser.js"), "w", encoding="utf-8") as f:
            f.write(
                "const KIND_NOUNS = { hid: 'HID device', usb: 'USB device', serial: 'serial port', };\n"
                "title: 'Connect a device',\n"
                "message: `${origin} wants to connect to a ${KIND_NOUNS[kind]}`,\n"
                "? 'Select a device:'\n: 'No compatible devices found.',\n"
                "buttons: [...snapshot.map(({ label }) => label), 'Cancel'],\n"
            )
        with open(os.path.join(tmp_native_dir, "dist", "webauthn.js"), "w", encoding="utf-8") as f:
            f.write(
                "title: 'Choose a Passkey',\n"
                "message: `Sign in to ${rpLabel}`,\n"
                "detail: 'Select a passkey account to continue:',\n"
                "buttons: [...accountLabels, 'Cancel'],\n"
            )
        with open(os.path.join(tmp_native_dir, "dist", "remote", "sshPrompts.js"), "w", encoding="utf-8") as f:
            f.write("buttons: confirm ? ['Yes', 'No'] : ['Cancel'],\n")
        patched_cnt = antigravity_patcher.patch_native_electron_files(tmp_native_dir)
        assert patched_cnt == 22, f"patch_native_electron_files 期望替换 22 处，实际 {patched_cnt}"
        assert "个智能体运行中" in open(os.path.join(tmp_native_dir, "dist", "tray.js"), encoding="utf-8").read()
        assert 'MenuUpdateStep["RestartToUpdate"] = "重启以更新"' in open(os.path.join(tmp_native_dir, "dist", "updater.js"), encoding="utf-8").read()
        assert "__ag_translate_context_menu_items(items" in open(os.path.join(tmp_native_dir, "dist", "preload.js"), encoding="utf-8").read()
        assert "title: '连接设备'," in open(os.path.join(tmp_native_dir, "dist", "deviceChooser.js"), encoding="utf-8").read()
        assert "title: '选择通行密钥 (Passkey)'," in open(os.path.join(tmp_native_dir, "dist", "webauthn.js"), encoding="utf-8").read()
        assert "buttons: confirm ? ['是', '否'] : ['取消']," in open(os.path.join(tmp_native_dir, "dist", "remote", "sshPrompts.js"), encoding="utf-8").read()
    print("NATIVE_ELECTRON_PATCH_TEST_OK")

    compiled_js = antigravity_patcher.generate_injection_script()
    full_test_js = build_test_js(compiled_js)

    with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as tf:
        tf.write(full_test_js)
        tmp_path = tf.name

    try:
        res = subprocess.run([JSC_PATH, tmp_path], capture_output=True, text=True)
        print(res.stdout)
        if res.stderr:
            print("STDERR:", res.stderr)
        sys.exit(res.returncode)
    finally:
        os.unlink(tmp_path)


if __name__ == "__main__":
    main()
