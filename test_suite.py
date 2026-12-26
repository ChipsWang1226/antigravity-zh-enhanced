#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Antigravity 深度融合引擎自动化验证套件 (test_suite.py)
使用 macOS 自带 JavaScriptCore 运行完整注入脚本与各模块单测，检验：
  1. JS 语法零错误（含 runtime_template.js / patch_backend.js / Mascot / Effort Slider）
  2. 默认 'native' 原版外观、6 套主题（含宇宙双境）秒切、独立字体混搭与跨端口重启持久化
  3. 官方多语言（含繁体中文）兼容：上下文圆环、猫娘挂件、宠物/氛围排队态、推理等级滑块
  4. 关键回归断言：early_custom 宿主守卫、IDE 代理禁用、跟随系统抽屉保活、自动更新关闭拦截、
     下一句预测审批门控与 turnSig 哈希、remote-metrics 中文与圆环字段、enabled:false 热卸载
  5. TanStack Router 设置弹窗死锁自愈、配额条防退化护盾与 GPL-3.0 开源署名完整性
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

// --- 1. Core Boot & Zero-DOM-i18n Assertions ---
assertEq('Patch installed marker', window.__antigravity_zh_installed, true);
assertEq('Patch version marker', window.__antigravity_zh_patch_version, '__EXPECTED_BUILD_ID__');
assertEq('Official DOM untouched (Settings Browser)', settingsBrowser.childNodes[0].textContent, 'Browser');
assertEq('Official DOM untouched (AddContext Files)', addCtxFiles.childNodes[0].textContent, 'Files');
assertEq('Official DOM untouched (Quota Usage)', quotaPopup.childNodes[0].childNodes[0].textContent, 'Usage');
assertEq('Official DOM untouched (Sandbox Auto)', sandboxPopup.childNodes[3].childNodes[0].textContent, 'Auto');
assertEq('No DOM i18n MutationObserver created', window.__ag_i18n_observer, undefined);
assertEq('No UI language switch setter exposed', window.__ag_set_ui_lang_fn, undefined);
assertEq('Patch self-UI language stays zh-CN', document.documentElement.getAttribute('data-ag-lang'), 'zh-CN');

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

__emitIpc('v10:user-config:updated', Object.assign({}, __userBundleMock, {
  customJs: 'window.__ag_test_main_runs = (window.__ag_test_main_runs || 0) + 10;',
  customJsHash: 'hash-v2'
}));
assertEq('Item #5 Hot-reload cleaned up prior custom.js & re-executed', window.__ag_test_main_cleaned >= 1 && window.__ag_test_main_runs >= 11, true);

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

// --- 4.7 v1.3 Quota Pill Guard CSS & Early-head DCL Recovery ---
assertTrue(
  'v1.3 #ag-ui-widgets bundles #ag-titlebar-quota-pill guard & fill: none !important',
  uiWidgetsStyle.textContent.includes('#ag-titlebar-quota-pill') &&
  uiWidgetsStyle.textContent.includes('__AG_QUOTA_BAR_GUARD_START__') &&
  uiWidgetsStyle.textContent.includes('fill: none !important')
);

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

// --- 7. Simulated Restart Persistence Check (New Ephemeral Port & Fresh Window State) ---
for (const k of Object.keys(localStorage)) delete localStorage[k];
window.__ag_persist_preset_timer = null;
window.__ag_pending_persist_map = null;
window.__ag_runtime_light_preset = null;
window.__ag_runtime_dark_preset = null;
window.__ag_v10_font_prefs = null;
__memDiskStorage['ag.patch.lightPreset'] = 'morandi';
__memDiskStorage['ag.patch.darkPreset'] = 'claude-warm';
__memDiskStorage['ag.patch.fontPrefs'] = JSON.stringify({ ui: 'pingfang', chat: 'songti', input: 'default', code: 'menlo-pingfang', chatSize: '16px' });
__memDiskStorage['ag.patch.nextPromptEnabled'] = 'off';
__runV10BootAgain();
assertEq('Simulated restart restored light preset from IPC', document.documentElement.getAttribute('data-ag-preset'), 'morandi');
assertEq('Simulated restart restored dark preset from IPC', document.documentElement.getAttribute('data-ag-dark-preset'), 'claude-warm');
assertEq('Simulated restart keeps self-UI Chinese', document.documentElement.getAttribute('data-ag-lang'), 'zh-CN');
assertEq('Simulated restart restored nextPromptEnabled=off from IPC', localStorage.getItem('ag-patch-next-prompt'), 'off');
assertEq('Simulated restart disabled nextPrompt predictor', window.__ag_next_prompt_test.readNextPromptEnabled(), false);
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
window.__ag_runtime_light_preset = null;
window.__ag_runtime_dark_preset = null;
window.__ag_v10_font_prefs = null;
__memDiskStorage['ag.v10.lightPreset'] = 'absolutely';
__memDiskStorage['ag.v10.darkPreset'] = 'onyx';
__memDiskStorage['ag.v10.fontPrefs'] = JSON.stringify({ ui: 'pingfang', chat: 'anthropic-pingfang', input: 'default', code: 'default', chatSize: '15px' });
__runV10BootAgain();
assertEq('Legacy migration restored light preset', document.documentElement.getAttribute('data-ag-preset'), 'absolutely');
assertEq('Legacy migration restored dark preset', document.documentElement.getAttribute('data-ag-dark-preset'), 'onyx');
assertEq('Legacy migration restored font prefs into ag-patch-font-prefs', JSON.parse(localStorage.getItem('ag-patch-font-prefs')).chatSize, '15px');
assertTrue('Legacy migration applied PingFang SC + Anthropic Serif + 15px', (document.getElementById('ag-v10-font-override')?.textContent || '').includes('15px'));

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
window.__ag_sync_font_rows_fn();
assertEq('Patch update row label in ZH', updRowMock.querySelector('[data-ag-patch-update-label="1"]').textContent, '整合包增强更新');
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

// Appearance Patch Settings Collapsible Drawer & Multi-Section Card Tests
assertEq('Patch drawer defaults to collapsed', window.__ag_read_patch_drawer_open_fn(), false);
const mockDrawerBody = makeEl('div', null, { attrs: { 'data-ag-patch-drawer-body': '1' } });
mockDrawerBody.style.display = 'none';
const mockDrawerToggle = makeEl('button', null, {
  attrs: { 'data-ag-patch-drawer-toggle': '1', 'aria-expanded': 'false' },
  children: [
    makeEl('span', '', { attrs: { 'data-ag-patch-drawer-title': '1' } }),
    makeEl('span', '', { attrs: { 'data-ag-patch-drawer-upd-pill': '1' } }),
  ],
});
const mockQuotaCard = makeEl('div', null, { attrs: { 'data-ag-patch-card': 'quota' } });
const mockQuotaSec = makeEl('div', null, {
  attrs: { 'data-ag-patch-sec': 'quota' },
  children: [
    makeEl('h3', '', { attrs: { 'data-ag-patch-sec-title': 'quota' } }),
    mockQuotaCard,
  ],
});
const mockDrawer = makeEl('div', null, {
  attrs: { 'data-ag-patch-settings-drawer': '1', 'data-expanded': 'false' },
  children: [
    mockDrawerToggle,
    mockDrawerBody,
    makeEl('h3', '', { attrs: { 'data-ag-patch-sec-title': 'theme-lang' } }),
    mockQuotaSec,
  ],
});
document.body.appendChild(mockDrawer);
window.__ag_sync_font_rows_fn();
assertEq('Patch drawer title in ZH', mockDrawer.querySelector('[data-ag-patch-drawer-title="1"]').textContent, '整合包增强设置');
assertEq('Theme & Appearance section title in ZH', mockDrawer.querySelector('[data-ag-patch-sec-title="theme-lang"]').textContent, '主题与外观');
assertEq('Quota section hidden when empty', mockQuotaSec.style.display, 'none');
mockQuotaCard.appendChild(makeEl('div', null, { attrs: { 'data-ag-quota-style-row': '1' } }));
window.__ag_sync_font_rows_fn();
assertEq('Quota section shown when rows mounted', mockQuotaSec.style.display, '');
assertEq('Quota section title in ZH', mockDrawer.querySelector('[data-ag-patch-sec-title="quota"]').textContent, '常驻配额条');
window.__ag_set_patch_drawer_open_fn(true);
assertEq('Patch drawer expands on toggle', mockDrawer.getAttribute('data-expanded'), 'true');
assertEq('Patch drawer aria-expanded=true', mockDrawerToggle.getAttribute('aria-expanded'), 'true');
assertEq('Patch drawer body visible when expanded', mockDrawerBody.style.display, '');
assertEq('Patch drawer open state persisted', window.__ag_read_patch_drawer_open_fn(), true);
window.__ag_set_patch_drawer_open_fn(false);
assertEq('Patch drawer collapses back cleanly', mockDrawer.getAttribute('data-expanded'), 'false');
assertEq('Patch drawer body hidden when collapsed', mockDrawerBody.style.display, 'none');
mockDrawer.remove();

// Optional local early_custom.js (document-start) hook test
window.__ag_early_custom_js_ran = false;
__userBundleMock.earlyCustomJs = 'window.__ag_test_early_ran = (window.__ag_test_early_ran || 0) + 1;';
__runV10BootAgain();
assertEq('Optional early_custom.js executes once in main world at document-start', window.__ag_test_early_ran, 1);
delete __userBundleMock.earlyCustomJs;

// Verify no DOM i18n, no lang switcher row, and self-UI stays Chinese even with stale localStorage EN
__memLocalStorage['ag-patch-ui-lang'] = 'en';
const noI18nProbe = makeEl('button', 'Settings');
document.body.appendChild(noI18nProbe);
const noI18nSecTitle = makeEl('h3', '', { attrs: { 'data-ag-patch-sec-title': 'theme-lang' } });
const noI18nUpdLbl = makeEl('span', '', { attrs: { 'data-ag-patch-update-label': '1' } });
const noI18nUpdRow = makeEl('div', null, { attrs: { 'data-ag-patch-update-row': '1' }, children: [noI18nUpdLbl] });
const noI18nDrawer = makeEl('div', null, {
  attrs: { 'data-ag-patch-settings-drawer': '1', 'data-expanded': 'true' },
  children: [noI18nSecTitle, noI18nUpdRow],
});
document.body.appendChild(noI18nDrawer);
__runV10BootAgain();
assertEq('No DOM i18n: official DOM text untouched', noI18nProbe.childNodes[0].textContent, 'Settings');
assertEq('No DOM i18n: MutationObserver absent', window.__ag_i18n_observer, undefined);
assertEq('No DOM i18n: context menu translator absent', window.__ag_translate_context_menu_items, undefined);
assertEq('No DOM i18n: self-UI stays Chinese', document.documentElement.getAttribute('data-ag-lang'), 'zh-CN');
window.__ag_sync_font_rows_fn();
assertEq('No DOM i18n: section title is 主题与外观', noI18nSecTitle.textContent, '主题与外观');
assertEq('No DOM i18n: update label is 整合包增强更新', noI18nUpdLbl.textContent, '整合包增强更新');
noI18nProbe.remove();
noI18nDrawer.remove();

// Dynamic hot-disable -> hot-reenable round-trip test via v10:user-config:updated
const __mockComposerBox = makeEl('div', null, { attrs: { class: 'surface-composer', 'data-ag-has-tray': '1' } });
const __mockTrayChild = makeEl('div', null, { attrs: { 'data-ag-composer-tray': '1' } });
__mockComposerBox.appendChild(__mockTrayChild);
document.body.appendChild(__mockComposerBox);
assertEq('Pre-hot-disable composer tray listeners bound', window.__ag_composer_tray_listeners_bound, true);
const __preHotPreset = document.documentElement.getAttribute('data-ag-preset');
const __preHotCustomDisabled = document.getElementById('ag-custom-fonts').disabled;
__emitIpc('v10:user-config:updated', Object.assign({}, __userBundleMock, { enabled: false }));
assertEq('Hot-disable sets __ag_runtime_disabled_hot', window.__ag_runtime_disabled_hot, true);
assertEq('Hot-disable unbinds composer tray listeners', window.__ag_composer_tray_listeners_bound, false);
assertEq('Hot-disable clears data-ag-has-tray', __mockComposerBox.getAttribute('data-ag-has-tray'), null);
assertEq('Hot-disable clears data-ag-composer-tray', __mockTrayChild.getAttribute('data-ag-composer-tray'), null);
assertEq('Hot-disable removes #ag-ui-widgets', document.getElementById('ag-ui-widgets'), null);
assertEq('Hot-disable removes #ag-font-faces', document.getElementById('ag-font-faces'), null);
assertEq('Hot-disable removes #ag-custom-fonts', document.getElementById('ag-custom-fonts'), null);
assertEq('Hot-disable removes #ag-user-plugin-widgets', document.getElementById('ag-user-plugin-widgets'), null);
assertEq('Hot-disable clears data-ag-lang', document.documentElement.getAttribute('data-ag-lang'), null);
assertEq('Hot-disable clears data-ag-wax-seal', document.documentElement.getAttribute('data-ag-wax-seal'), null);
assertEq('Hot-disable clears data-ag-preset', document.documentElement.getAttribute('data-ag-preset'), null);
assertEq('Hot-disable keeps v10:user-config:updated listener alive', Array.isArray(__ipcListeners['v10:user-config:updated']) ? __ipcListeners['v10:user-config:updated'].length : (typeof __ipcListeners['v10:user-config:updated'] === 'function' ? 1 : 0), 1);

__emitIpc('v10:user-config:updated', Object.assign({}, __userBundleMock, { enabled: true }));
assertEq('Hot-reenable clears __ag_runtime_disabled_hot', window.__ag_runtime_disabled_hot, false);
assertEq('Hot-reenable rebinds composer tray listeners cleanly', window.__ag_composer_tray_listeners_bound, true);
__mockComposerBox.remove();
assertEq('Hot-reenable restores patch version', window.__ag_patch_version, '__EXPECTED_BUILD_ID__');
assertEq('Hot-reenable recreates #ag-ui-widgets', !!document.getElementById('ag-ui-widgets'), true);
assertEq('Hot-reenable keeps #ag-ui-widgets enabled in native mode', document.getElementById('ag-ui-widgets').disabled, false);
assertEq('Hot-reenable recreates #ag-font-faces', !!document.getElementById('ag-font-faces'), true);
assertEq('Hot-reenable recreates #ag-custom-fonts', !!document.getElementById('ag-custom-fonts'), true);
assertEq('Hot-reenable recreates #ag-user-plugin-widgets', !!document.getElementById('ag-user-plugin-widgets'), true);
assertEq('Hot-reenable restores exact preset', document.documentElement.getAttribute('data-ag-preset'), __preHotPreset);
assertEq('Hot-reenable restores #ag-custom-fonts disabled state', document.getElementById('ag-custom-fonts').disabled, __preHotCustomDisabled);
assertEq('Hot-reenable restores data-ag-lang', document.documentElement.getAttribute('data-ag-lang'), 'zh-CN');
assertEq('Hot-reenable restores data-ag-wax-seal', document.documentElement.getAttribute('data-ag-wax-seal'), 'on');
assertEq('Hot-reenable restores data-ag-os', !!document.documentElement.getAttribute('data-ag-os'), true);
assertEq('Hot-reenable keeps exactly 1 config IPC listener', Array.isArray(__ipcListeners['v10:user-config:updated']) ? __ipcListeners['v10:user-config:updated'].length : (typeof __ipcListeners['v10:user-config:updated'] === 'function' ? 1 : 0), 1);
// Also explicitly verify native preset hot-reenable keeps #ag-custom-fonts disabled & #ag-ui-widgets enabled
window.__agSetLightPreset('native');
__memLocalStorage['theme-color-flavor'] = 'native';
__emitIpc('v10:user-config:updated', Object.assign({}, __userBundleMock, { enabled: false }));
__emitIpc('v10:user-config:updated', Object.assign({}, __userBundleMock, { enabled: true }));
assertEq('Hot-reenable (native) data-ag-preset=native', document.documentElement.getAttribute('data-ag-preset'), 'native');
assertEq('Hot-reenable (native) disables #ag-custom-fonts', document.getElementById('ag-custom-fonts').disabled, true);
assertEq('Hot-reenable (native) keeps #ag-ui-widgets enabled', document.getElementById('ag-ui-widgets').disabled, false);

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
if (!_pbTest.isAllowedPatchDownloadUrl('https://codeload.github.com/ChipsWang1226/antigravity-theme-suite/zip/refs/tags/v1.8.01')) {
  throw new Error('New repo codeload zip URL should be allowed');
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

    # Verify zh-TW compatibility fixes in mw / plugins / runtime_template / quota-bar
    repo_root = os.path.dirname(os.path.abspath(__file__))
    ring_src = open(os.path.join(repo_root, "src", "runtime", "mw", "07_context_ring.js"), "r", encoding="utf-8").read()
    assert "用量|配額|配额" in ring_src, "07_context_ring.js 必须匹配繁/简中文 Usage 标题"
    neko_src = open(os.path.join(repo_root, "src", "runtime", "mw", "06_neko_widget.js"), "r", encoding="utf-8").read()
    assert "繼續|核准|允許" in neko_src and "拒絕|略過|確認" in neko_src, "06_neko_widget.js 必须兼容繁中确认按钮"
    mascot_suf_src = open(os.path.join(repo_root, "src", "plugins", "mascot_suffix.js"), "r", encoding="utf-8").read()
    ambient_src = open(os.path.join(repo_root, "src", "runtime", "mw", "05_ambient_effects.js"), "r", encoding="utf-8").read()
    assert "佇列" in mascot_suf_src and "佇列" in ambient_src, "宠物与氛围特效排队检测必须兼容繁中「佇列」"
    assert "淺色|深色|跟随系统|跟隨系統|系統" in antigravity_patcher.harden_quota_bar_js(qb_raw_js), "quota-bar.js 必须兼容繁中主题按钮组"
    print("ZHTW_COMPAT_CHECKS_OK")

    # GPL-3.0 License, Attribution Notices & Mascot/Effort Slider Plugin Builders Check
    license_txt = open(os.path.join(repo_root, "LICENSE"), "r", encoding="utf-8").read()
    assert "GNU GENERAL PUBLIC LICENSE" in license_txt and "Version 3" in license_txt, "LICENSE 必须为 GNU GPL-3.0"
    notice_txt = open(os.path.join(repo_root, "NOTICE"), "r", encoding="utf-8").read()
    tpn_txt = open(os.path.join(repo_root, "THIRD_PARTY_NOTICES.md"), "r", encoding="utf-8").read()
    for req_attr in (
        "RMvdesi/obsidian-prism",
        "LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider",
        "yunjuanyunshu114-byte/antigravity-observer",
        "rimesekai/antigravity-file-preview",
        "gggGalvin/cosmo-dual",
    ):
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
    assert "body.ces-ag-has-panel [role='menu']:has([data-testid='orchestrator-picker-effort'])" in effort_js, (
        "effort slider CSS 必须限定在 body.ces-ag-has-panel 下，防止屏蔽设置页模型子菜单且避免 body:has 全局重算"
    )
    assert "if (!findAntigravityPanel(d)) return null;" in effort_js, (
        "findOrchestratorSubmenu 必须在无 model-selector-panel 时跳过设置页下拉菜单"
    )
    # Bug #2 & #7 regression assertions (Effort Slider IDE proxy disabled + zh-TW View Usage & effort parsing)
    assert "window.__agCodexSliderAllowIdeProxy = false;" in effort_js, "effort slider 必须默认禁用 IDE 反向代理桥接"
    assert "w.__agCodexSliderAllowIdeProxy === true" in effort_js, "resolveHostBridge 必须门控 IDE 代理分支"
    assert "檢視用量" in effort_js and "查看用量" in effort_js and "特高" in effort_js and "最高" in effort_js, (
        "effort slider 必须兼容繁/简中用量悬停防误触与思考档位反解析"
    )
    # Bug #1 regression assertion (early_custom host guard)
    assert "const isLikelyAgyHost = () => {" in rt_tpl_txt and "if (!isLikelyAgyHost()) return;" in rt_tpl_txt, (
        "runOptionalUserEarlyCustomJs 必须过滤非宿主 frame"
    )
    # Bug #3 regression assertion (Follow System live group binding inside drawer)
    assert "__ag_live_theme_group" in rt_tpl_txt and "data-ag-patch-settings-drawer" in rt_tpl_txt, (
        "跟随系统开关必须在重挂载时更新 live group 并兼容抽屉祖先回退"
    )
    # Bug #4 regression assertions (autoCheckPatchUpdates + app_storage autoCheck gating)
    assert "autoCheckPatchUpdates: userCfg.autoCheckPatchUpdates !== false" in backend_js_txt, (
        "readUserBundle 必须读取 autoCheckPatchUpdates 配置"
    )
    assert "readPatchUpdateAutoCheckPref" in backend_js_txt, (
        "主进程启动检查更新必须尊重 app_storage.json 中的 autoCheck 开关"
    )
    assert "updPrefs.autoCheck !== false && lastUpdInfo" in rt_tpl_txt, (
        "渲染层 updHasNew 计算必须受 updPrefs.autoCheck !== false 门控"
    )
    assert "if (updPrefs && updPrefs.autoCheck === false) return;" in rt_tpl_txt, (
        "v10:patch-update:available IPC 处理必须拦截关闭自动检查后的后台推送"
    )
    # Bug #5 regression assertions (2.41+ approval cards + non-colliding turnSig hash)
    for req_np_sel in (
        '[data-testid="inline-permission-card"]',
        '[data-testid="interaction-takeover-card"]',
        '[data-testid^="inline-permission-scope-"]',
        '[data-testid^="inline-card-option-"]',
        "computeNpSnippetHash",
        "m.sig",
    ):
        assert req_np_sel in rt_tpl_txt, f"next_prompt_ghost.js 缺少审批门控或 turnSig 修复: {req_np_sel}"
    # Bug #6 regression assertions (remote-metrics.js keeps Chinese on i18n:false + ringTooltipHtml & contextFraction)
    rm_txt = open(os.path.join(repo_root, "upstream_ghang", "remote-metrics.js"), "r", encoding="utf-8").read()
    assert "ctx?.modules?.i18n === false" not in rm_txt, "remote-metrics.js 不得因 i18n:false 强制切英文"
    assert "ringTooltipHtml" in rm_txt and "contextFraction" in rm_txt, (
        "remote-metrics.js 必须输出 ringTooltipHtml 与 contextFraction"
    )
    # Bug #8 regression assertions (cosmos buttons cleanup + enabled:false hot-update teardown & re-enable)
    assert "button[data-ag-cosmos-btn], button[data-ag-cosmos-dark-btn]" in rt_tpl_txt, (
        "禁用清理分支必须移除 cosmos 主题按钮"
    )
    assert "if (nextBundle.enabled === false)" in rt_tpl_txt and "__ag_runtime_disabled_hot = true;" in rt_tpl_txt, (
        "onUserConfigUpdatedIpc 必须处理 enabled:false 热更新卸载"
    )
    assert "performHotDisable" in rt_tpl_txt and "performHotReenable" in rt_tpl_txt and "__ag_config_ipc_cleanup_fn" in rt_tpl_txt, (
        "热禁用必须保留配置监听并支持改回 enabled:true 时热恢复"
    )
    assert "'ag-user-plugin-widgets'" in rt_tpl_txt.split("performHotDisable")[1][:9000], (
        "热禁用分支必须移除 #ag-user-plugin-widgets 样式表"
    )
    # Audit round 2 assertions (effort slider testid/i18n/orch/perf, runtime mirror file-preview, quota-bar SVG fallback, branding)
    eff_raw_js = open(os.path.join(repo_root, "upstream_effort_slider", "client.js"), "r", encoding="utf-8").read()
    eff_built = antigravity_patcher.build_effort_slider_plugin_js(eff_raw_js)
    assert 'data-testid="model-selector-view-usage"' in eff_built and "resolveEffortDisplayForDom" in eff_built, (
        "effort slider 必须优先使用 model-selector-view-usage 并统一通过 resolveEffortDisplayForDom 保留非英文官方档位显示"
    )
    assert "keepLocalOrchHead" in eff_built and "orchRowDispLabel" in eff_built and "wantSubRowTxt" in eff_built, (
        "effort slider 必须覆盖 Orchestrator 触发按钮、主行与子菜单规划器行的本地化显示"
    )
    assert "dragMoveRafId" in eff_built and "lastDragVisualIdx" in eff_built and "claudeCtxCache" in eff_built and "getClaudeRowCache" in eff_built, (
        "effort slider 必须包含 rAF 拖动合帧、拖动期跳过 Fiber 遍历与 Claude 点阵缓存/限帧优化"
    )
    assert "body:has(.ces-ag-panel-enhanced)" not in eff_built and ":has([data-testid='model-selector-effort-group'])" not in eff_built, (
        "effort slider 不得保留高开销全局 body:has / menuitem:has 选择器"
    )
    assert "clip-path:" not in eff_built and "ces-reveal-mask" in eff_built and "ces-reveal-inner" in eff_built, (
        "effort slider 必须使用纯 GPU translate3d 揭露遮罩，移除每帧 clip-path"
    )
    assert "data-ces-dragging" in eff_built and "data-ces-has-effort-group" in eff_built, (
        "effort slider 必须支持拖动期禁用 CSS 过渡与菜单项直接标记"
    )
    assert "ces-track-glow" in eff_built and "var(--ces-energy, 0)" not in eff_built, (
        "effort slider 必须使用独立 .ces-track-glow 合成层驱动外发光，不再依赖未定义的 --ces-energy"
    )
    assert "__ag_bind_runtime_bridges_fn" not in rt_tpl_txt, (
        "runtime_template.js 不得残留未使用的死变量 __ag_bind_runtime_bridges_fn"
    )
    # Dynamic JSC geometry, glow & 3-tier gradient regression check on non-280px track widths
    eff_geom_probe = (
        "function mkCls() {\n"
        "  var s = new Set();\n"
        "  return { add: function(c){s.add(c);}, remove: function(c){s.delete(c);}, contains: function(c){return s.has(c);} };\n"
        "}\n"
        "var trackW = 210;\n"
        "var roCb = null;\n"
        "var allByCls = {};\n"
        "function mkEl(tag) {\n"
        "  var el = {\n"
        "    tagName: String(tag || 'div').toUpperCase(),\n"
        "    attrs: {},\n"
        "    children: [],\n"
        "    style: { setProperty: function(k,v){ this[k]=v; }, removeProperty: function(k){ delete this[k]; } },\n"
        "    classList: mkCls(),\n"
        "    textContent: '',\n"
        "    _cls: '',\n"
        "    setAttribute: function(k,v){ this.attrs[k]=String(v); },\n"
        "    getAttribute: function(k){ return Object.prototype.hasOwnProperty.call(this.attrs,k) ? this.attrs[k] : null; },\n"
        "    hasAttribute: function(k){ return Object.prototype.hasOwnProperty.call(this.attrs,k); },\n"
        "    removeAttribute: function(k){ delete this.attrs[k]; },\n"
        "    appendChild: function(c){ if (c) { c.parentNode = this; this.children.push(c); } return c; },\n"
        "    insertBefore: function(c){ return this.appendChild(c); },\n"
        "    removeChild: function(c){ var i=this.children.indexOf(c); if(i>=0) this.children.splice(i,1); return c; },\n"
        "    addEventListener: function(){},\n"
        "    removeEventListener: function(){},\n"
        "    querySelector: function(){ return null; },\n"
        "    querySelectorAll: function(){ return []; },\n"
        "    closest: function(){ return null; },\n"
        "    contains: function(x){ return x === this || this.children.some(function(c){ return c.contains && c.contains(x); }); },\n"
        "    getBoundingClientRect: function(){ return { left: 0, top: 0, width: el._cls.indexOf('ces-track')>=0 ? trackW : 280, height: 28 }; },\n"
        "    getContext: function(){ return null; }\n"
        "  };\n"
        "  Object.defineProperty(el, 'className', {\n"
        "    get: function(){ return el._cls; },\n"
        "    set: function(v){ el._cls = String(v || ''); String(v || '').split(/\\s+/).forEach(function(c){ if(c){ el.classList.add(c); allByCls[c] = el; } }); }\n"
        "  });\n"
        "  return el;\n"
        "}\n"
        "var body = mkEl('body');\n"
        "var head = mkEl('head');\n"
        "var document = {\n"
        "  body: body, head: head, documentElement: mkEl('html'), readyState: 'complete',\n"
        "  createElement: mkEl, getElementById: function(){ return null; },\n"
        "  querySelector: function(){ return null; }, querySelectorAll: function(){ return []; },\n"
        "  addEventListener: function(){}, removeEventListener: function(){}\n"
        "};\n"
        "function FakeRO(cb){ roCb = cb; }\n"
        "FakeRO.prototype.observe = function(){};\n"
        "FakeRO.prototype.disconnect = function(){};\n"
        "var window = {\n"
        "  document: document, top: null, location: { protocol: 'http:', hostname: '127.0.0.1' },\n"
        "  ResizeObserver: FakeRO, navigator: { language: 'en-US' },\n"
        "  performance: { now: function(){ return 1000; } },\n"
        "  requestAnimationFrame: function(){ return 1; }, cancelAnimationFrame: function(){},\n"
        "  getComputedStyle: function(){ return { backgroundColor: 'rgb(24,24,26)', color: 'rgb(255,255,255)' }; },\n"
        "  addEventListener: function(){}, removeEventListener: function(){},\n"
        "  matchMedia: function(){ return { matches: false, addEventListener: function(){}, removeEventListener: function(){} }; },\n"
        "  localStorage: { getItem: function(){ return null; }, setItem: function(){}, removeItem: function(){} }\n"
        "};\n"
        "window.top = window; window.window = window; document.defaultView = window;\n"
        "var self = window, globalThis = window, navigator = window.navigator, localStorage = window.localStorage;\n"
        "var fn = new Function('ctx', " + json.dumps(eff_built) + ");\n"
        "fn({ config: { enabled: true }, getAddonPrefs: function(){ return { effortSlider: true }; }, onCleanup: function(){} });\n"
        "var api = window.AntigravityCodexEffortSlider;\n"
        "if (!api || !api.mountCodexEffortSlider) throw new Error('missing api');\n"
        "function runMount(initW, isClaude, levels, curEffort) {\n"
        "  trackW = initW; roCb = null; allByCls = {};\n"
        "  var cont = mkEl('div');\n"
        "  var m = api.mountCodexEffortSlider({\n"
        "    container: cont, document: document, window: window,\n"
        "    seat: {\n"
        "      getSnapshot: function(){\n"
        "        return { baseName: isClaude ? 'Claude Test' : 'Gemini Test', isClaude: isClaude, theme: isClaude ? 'claude' : 'codex',\n"
        "          effortLevels: levels, currentEffort: curEffort, locked: false };\n"
        "      },\n"
        "      subscribe: function(){ return function(){}; }, commit: function(){}\n"
        "    }\n"
        "  });\n"
        "  return { m: m, ro: roCb, mask: allByCls['ces-reveal-mask'], inner: allByCls['ces-reveal-inner'],\n"
        "    knob: allByCls['ces-knob-carrier'], fill: allByCls['ces-fill'], glow: allByCls['ces-track-glow'] };\n"
        "}\n"
        "// 1) Narrow 210px track on initial mount (usableW = 182): High must be 182.00px, NOT 252.00px!\n"
        "var r1 = runMount(210, false, ['Low', 'Medium', 'High'], 'High');\n"
        "if (r1.knob.style.transform !== 'translate3d(182.00px, 0, 0)') throw new Error('init 210 High knob=' + r1.knob.style.transform);\n"
        "if (r1.mask.style.transform !== 'translate3d(-14.00px, 0, 0)') throw new Error('init 210 High mask=' + r1.mask.style.transform);\n"
        "if (!(parseFloat(r1.glow.style.opacity) > 0.5)) throw new Error('High glow opacity=' + r1.glow.style.opacity);\n"
        "if (r1.fill.style.background.indexOf('100%, #4c1d95 100%') >= 0) throw new Error('3-tier codex collapsed tail: ' + r1.fill.style.background);\n"
        "// 2) Deferred layout (0px -> ResizeObserver 340px, usableW = 312) on hasOffFirst=['Off','Low','High'] at Low (p=0.5, energy=0)\n"
        "var r2 = runMount(0, true, ['Off', 'Low', 'High'], 'Low');\n"
        "if (r2.fill.style.background.indexOf('#71717a 50%') < 0 || r2.fill.style.background.indexOf('100%, #704ea2 100%') >= 0) {\n"
        "  throw new Error('hasOffFirst claude bg=' + r2.fill.style.background);\n"
        "}\n"
        "if (r2.glow.style.opacity !== '0') throw new Error('energy=0 glow should be 0, got ' + r2.glow.style.opacity);\n"
        "trackW = 340;\n"
        "r2.ro([{ contentRect: { width: 340, height: 28 } }]);\n"
        "if (r2.knob.style.transform !== 'translate3d(156.00px, 0, 0)') throw new Error('RO 340 Low knob=' + r2.knob.style.transform);\n"
        "if (r2.mask.style.transform !== 'translate3d(-170.00px, 0, 0)') throw new Error('RO 340 Low mask=' + r2.mask.style.transform);\n"
        "if (r2.inner.style.transform !== 'translate3d(170.00px, 0, 0)') throw new Error('RO 340 Low inner=' + r2.inner.style.transform);\n"
        "// 3) In-place switch from Claude Medium (p=0.5) to Codex Medium (p=0.5) on 280px track must keep starsStage aligned at -140.00px\n"
        "var curIsClaude = true; var subCb3 = null; trackW = 280; allByCls = {};\n"
        "var m3 = api.mountCodexEffortSlider({\n"
        "  container: mkEl('div'), document: document, window: window,\n"
        "  seat: {\n"
        "    getSnapshot: function(){ return { baseName: curIsClaude ? 'Claude Sonnet' : 'Gemini Carbon', isClaude: curIsClaude, theme: curIsClaude ? 'claude' : 'codex', effortLevels: ['Low','Medium','High'], currentEffort: 'Medium', locked: false }; },\n"
        "    subscribe: function(cb){ subCb3 = cb; return function(){}; }, commit: function(){}\n"
        "  }\n"
        "});\n"
        "var starsStage3 = allByCls['ces-stars__stage'];\n"
        "curIsClaude = false; subCb3();\n"
        "if (starsStage3.style.transform !== 'translate3d(-140.00px, 0, 0)') throw new Error('Claude->Codex same-p starsStage=' + starsStage3.style.transform);\n"
        "m3.unmount();\n"
        "r1.m.unmount(); r2.m.unmount();\n"
        "print('EFFORT_GEOM_GLOW_GRADIENT_OK');\n"
    )
    res_geom = subprocess.run([JSC_PATH, "-e", eff_geom_probe], capture_output=True, text=True)
    assert res_geom.returncode == 0 and "EFFORT_GEOM_GLOW_GRADIENT_OK" in res_geom.stdout, (
        f"滑块非 280px 几何/光晕/3档渐变回归测试失败: {res_geom.stdout}\n{res_geom.stderr}"
    )
    print("EFFORT_GEOM_GLOW_GRADIENT_OK")
    assert "매우 높음" in eff_built and "사용량" in eff_built and "使用量を表示" in eff_built, (
        "effort slider 必须支持繁/简/日/韩多语言档位与用量文案"
    )
    # Dynamic JSC check of resolveEffortDisplayForDom CJK disambiguation (zh-TW/ja/ko/en)
    m_start = eff_built.index("  var AG_LOCAL_EFFORT_MAPS = {")
    m_end = eff_built.index("  function parseModelLabel(label) {")
    norm_start = eff_built.index("  function normalizeEffortKey(")
    norm_end = eff_built.index("\n  }", norm_start) + 4
    eff_loc_probe = (
        "var window = { __agCodexSliderLastCjkLocale: '' };\n"
        "var navigator = { language: 'en-US' };\n"
        "var chrome = { i18n: { getUILanguage: function(){ return 'zh-TW'; } } };\n"
        + eff_built[norm_start:norm_end] + "\n"
        + eff_built[m_start:m_end] + "\n"
        "if (resolveEffortDisplayForDom('xhigh', 'Extra High', '高', null) !== '特高') throw new Error('zh-TW 高->xhigh failed');\n"
        "if (resolveEffortDisplayForDom('max', 'Max', '高', null) !== '最高') throw new Error('zh-TW 高->max failed');\n"
        "chrome.i18n.getUILanguage = function(){ return 'ja'; };\n"
        "if (resolveEffortDisplayForDom('xhigh', 'Extra High', '高', null) !== '超高') throw new Error('ja 高->xhigh failed');\n"
        "if (resolveEffortDisplayForDom('max', 'Max', '高', null) !== '最大') throw new Error('ja 高->max failed');\n"
        "if (resolveEffortDisplayForDom('xhigh', 'Extra High', '높음', null) !== '매우 높음') throw new Error('ko failed');\n"
        "if (resolveEffortDisplayForDom('xhigh', 'Extra High', 'High', null) !== 'Extra High') throw new Error('en ASCII retain failed');\n"
        "chrome.i18n.getUILanguage = function(){ return ''; };\n"
        "resolveEffortDisplayForDom('xhigh', 'Extra High', '特高', null);\n"
        "if (resolveEffortDisplayForDom('max', 'Max', '高', null) !== '最高') throw new Error('cached zh-TW hint failed');\n"
        "print('EFFORT_LOCALE_DISAMBIG_OK');\n"
    )
    res_loc = subprocess.run([JSC_PATH, "-e", eff_loc_probe], capture_output=True, text=True)
    assert res_loc.returncode == 0 and "EFFORT_LOCALE_DISAMBIG_OK" in res_loc.stdout, f"{res_loc.stdout}\n{res_loc.stderr}"
    print("EFFORT_LOCALE_DISAMBIG_OK")
    patcher_src = open(os.path.join(repo_root, "antigravity_patcher.py"), "r", encoding="utf-8").read()
    assert 'os.path.join("upstream_file_preview", rel_fp)' in patcher_src, (
        "sync_runtime_mirror 必须镜像 upstream_file_preview/"
    )
    assert "pathDs[0].startsWith('M263.85-140')" in qb_raw_js, (
        "quota-bar findAppearanceThemeGroup 必须提供语言无关的 SVG 路径兜底"
    )
    upd_ui_src = open(os.path.join(repo_root, "src", "runtime", "mw", "04_patch_updater_ui.js"), "r", encoding="utf-8").read()
    assert "Antigravity 整合包增强更新" in upd_ui_src and "Antigravity 汉化增强补丁更新" not in upd_ui_src, (
        "更新弹窗标题必须统一为新品牌文案"
    )
    assert json.dumps("Antigravity 整合包增强更新")[1:-1] in rt_tpl_txt, (
        "runtime_template.js 中编译后的更新弹窗标题必须同步更新"
    )
    assert "已安装 Antigravity 中文增强补丁" not in patcher_src and "未安装汉化补丁" not in patcher_src, (
        "antigravity_patcher.py status() 不得残留旧汉化品牌文案"
    )
    # Bug #9 regression assertions (patchDrawerOpen cross-port IPC persistence)
    assert "ag.patch.drawerOpen" in rt_tpl_txt and "__agSetPatchDrawerOpen" in rt_tpl_txt, (
        "整合包抽屉展开状态必须接入 V10_STORAGE_KEYS 跨端口持久化"
    )
    # Bug #10 regression assertion (neko zh-TW project placeholder filtering)
    assert "選擇專案|切換專案|專案" in neko_src, "06_neko_widget.js 必须过滤繁中项目占位文案"
    # Active button contrast polish assertion
    assert "var(--onyx-raised, var(--card, #ffffff))" in theme_css_txt, (
        "font_picker.css 选中态按钮必须使用 --onyx-raised 提升浅色/暖色主题对比度"
    )
    print("BUGFIX_1_TO_10_ASSERTIONS_OK")
    print("MASCOT_EFFORT_SYNTAX_OK")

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
