'use strict';
/**
 * Antigravity v1.8.10 本地无 CDP 主进程后端引擎 (assets/patch_backend.js)
 * 运行于 Antigravity 自带 Electron 44.9.1 (Node 24.22.0 + 原生 node:sqlite) 主进程内部。
 * 零外部 Node 依赖、零 CDP 端口、零后台守护进程，随软件同生共灭。
 */

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const http = require('node:http');
const https = require('node:https');
const { performance } = require('node:perf_hooks');
const { execFile, spawn, spawnSync } = require('node:child_process');
const { pathToFileURL, fileURLToPath } = require('node:url');

let DatabaseSync = null;
try {
  const sqliteMod = require('node:sqlite');
  if (sqliteMod && typeof sqliteMod.DatabaseSync === 'function') {
    DatabaseSync = sqliteMod.DatabaseSync;
  }
} catch (e) {
  DatabaseSync = null;
}

const GEMINI_DIR = path.join(os.homedir(), '.gemini', 'antigravity');
const USER_DIR = path.join(GEMINI_DIR, 'patch_user');
const CACHE_DIR = path.join(GEMINI_DIR, 'patch_cache');
const RUNTIME_DIR = path.join(GEMINI_DIR, 'patch_runtime');
const RUNTIME_PATCHER_PATH = path.join(RUNTIME_DIR, 'antigravity_patcher.py');
const AUTO_REPATCH_LOG_PATH = path.join(CACHE_DIR, 'auto-repatch.log');
const BASE_VERSION = '20261226-v1.8.10';
const SAFE_MODE = false;
const RUN_ONCE = false;
let daemonExiting = false;

let metricsConfigEpoch = 0;
const metricsCache = new Map();
const lastBestEffortPayloadCache = new Map();
const incrementalMetricsMap = new Map();
const tokenAnalyticsDbCache = new Map();
const tokenAnalyticsSummariesCache = new Map();
let lastTokenAnalyticsAccessMs = 0;
let tokenAnalyticsDiskLoaded = false;
let tokenAnalyticsPersistTimer = null;
let tokenAnalyticsWarmupTimer = null;
let tokenAnalyticsBgAbort = false;
let tokenAnalyticsFgAbortSeq = 0;
let inFlightBgWarmupPromise = null;
let tokenAnalyticsLastJsonCache = { dataRef: null, jsonStr: '' };
let inFlightTokenAnalyticsPromise = null;
let inFlightTokenAnalyticsKey = '';
const MAX_METRICS_CACHE_SIZE = 30;

const wslDirsCache = new Map();
let cachedRegWslDistros = { distros: [], probedAt: 0, promise: null };
let cachedRunningWslDistros = { ok: false, distros: new Set(), probedAt: 0, promise: null };
let wslUncBackoffUntil = 0;

function markUncSlowIfExceeded() {
  return false;
}
function ensureWin32WslProbesWarmAsync() {
  return Promise.resolve({ ok: true });
}
function resolveWin32WslConversationsDirs() {
  return [];
}
function resolveRunningWslDistros() {
  return cachedRunningWslDistros;
}
function resolveWslDistrosFromRegistry() {
  return [];
}
function sleepSync(ms) {
  const n = Number(ms) || 0;
  if (n <= 0) return;
  try {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, n);
  } catch {}
}
function atomicWriteTextFileSync(tmpPath, targetPath, content) {
  fs.writeFileSync(tmpPath, content, 'utf8');
  fs.renameSync(tmpPath, targetPath);
}

const LOCAL_ENDPOINT = {
  channel: 'stable',
  portFile: path.join(os.homedir(), 'Library', 'Application Support', 'Antigravity', 'DevToolsActivePort'),
  geminiSubDir: '.gemini/antigravity',
  explicitConvDir: false,
  conversationsDir: path.join(GEMINI_DIR, 'conversations')
};

function readJsonSafe(filePath, fallback = {}) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function readTextSafe(filePath, fallback = '') {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return fs.readFileSync(filePath, 'utf8');
  } catch {
    return fallback;
  }
}

function getFileMtimeSig(filePath) {
  try {
    const st = fs.statSync(filePath, { throwIfNoEntry: false });
    return st ? `${st.mtimeMs}:${st.size}` : '0:0';
  } catch {
    return '0:0';
  }
}


function setMetricsCache(dbPath, entry) {
  if (metricsCache.has(dbPath)) metricsCache.delete(dbPath);
  metricsCache.set(dbPath, entry);
  if (metricsCache.size > MAX_METRICS_CACHE_SIZE) {
    const oldestKey = metricsCache.keys().next().value;
    if (oldestKey) {
      metricsCache.delete(oldestKey);
      incrementalMetricsMap.delete(oldestKey);
    }
  }
}

function setIncrementalMetrics(dbPath, state) {
  if (incrementalMetricsMap.has(dbPath)) incrementalMetricsMap.delete(dbPath);
  incrementalMetricsMap.set(dbPath, state);
  if (incrementalMetricsMap.size > MAX_METRICS_CACHE_SIZE) {
    const oldestKey = incrementalMetricsMap.keys().next().value;
    if (oldestKey) incrementalMetricsMap.delete(oldestKey);
  }
}

let activeConfig = {
  enabled: true,
  channel: 'auto',
  preset: 'morandi',
  darkPreset: 'onyx',
  installedLocale: 'zh-CN',
  metricsMode: 'compact',
  contextLimit: 256000,
  contextLimitOverride: 0,
  modules: {
    metrics: true,
    tokenAnalytics: true,
    composerWaxSeal: true,
    contextMenu: true,
    deadlockHealer: true,
    coldBootHealer: true,
    zoomShortcuts: true,
    cdpAutoRelaunch: true,
    customCss: true,
    customJs: true
  },
  themeVars: {},
  darkThemeVars: {},
  allowedOrigins: [
    'http://127.0.0.1',
    'https://127.0.0.1',
    'http://localhost',
    'https://localhost',
    'vscode-file://',
    'plugin://swarm--'
  ],
  endpoints: []
};



const BROWSER_PREVIEW_EXT_WHITELIST_RE = /^\.(html?|pdf|svg)$/i;
const EXTERNAL_EDITOR_PROBE_TTL_MS = 300000;
const EXTERNAL_EDITORS_CACHE_FILE = path.join(CACHE_DIR, 'external-editors.json');
let lastOpenExternalActionAt = 0;
let externalEditorsRefreshPromise = null;
let cachedExternalEditors = {
  probedAt: 0,
  platform: '',
  sig: '',
  publicList: [],
  byId: new Map()
};

const EXTERNAL_EDITOR_SPECS = [
  {
    id: 'vscode',
    label: 'VS Code',
    scheme: 'vscode',
    family: 'vscode',
    winExeNames: ['Code.exe'],
    winRelPaths: ['Microsoft VS Code\\Code.exe'],
    winRegCheck: true,
    macApps: ['/Applications/Visual Studio Code.app', '~/Applications/Visual Studio Code.app'],
    macCliRel: 'Contents/Resources/app/bin/code',
    linuxBins: ['code']
  },
  {
    id: 'vscode-insiders',
    label: 'VS Code Insiders',
    scheme: 'vscode-insiders',
    family: 'vscode',
    winExeNames: ['Code - Insiders.exe'],
    winRelPaths: ['Microsoft VS Code Insiders\\Code - Insiders.exe'],
    winRegCheck: true,
    macApps: ['/Applications/Visual Studio Code - Insiders.app', '~/Applications/Visual Studio Code - Insiders.app'],
    macCliRel: 'Contents/Resources/app/bin/code-insiders',
    linuxBins: ['code-insiders']
  },
  {
    id: 'cursor',
    label: 'Cursor',
    scheme: 'cursor',
    family: 'vscode',
    winExeNames: ['Cursor.exe'],
    winRelPaths: ['cursor\\Cursor.exe', 'Cursor\\Cursor.exe'],
    winRegCheck: true,
    macApps: ['/Applications/Cursor.app', '~/Applications/Cursor.app'],
    macCliRel: 'Contents/Resources/app/bin/cursor',
    linuxBins: ['cursor']
  },
  {
    id: 'windsurf',
    label: 'Windsurf',
    scheme: 'windsurf',
    family: 'vscode',
    winExeNames: ['Windsurf.exe'],
    winRelPaths: ['Windsurf\\Windsurf.exe'],
    winRegCheck: true,
    macApps: ['/Applications/Windsurf.app', '~/Applications/Windsurf.app'],
    macCliRel: 'Contents/Resources/app/bin/windsurf',
    linuxBins: ['windsurf']
  },
  {
    id: 'zed',
    label: 'Zed',
    scheme: 'zed',
    family: 'zed',
    winExeNames: ['Zed.exe', 'zed.exe'],
    winRelPaths: ['Zed\\Zed.exe', 'Zed\\bin\\zed.exe'],
    winRegCheck: true,
    macApps: ['/Applications/Zed.app', '~/Applications/Zed.app'],
    macCliRel: 'Contents/MacOS/cli',
    linuxBins: ['zed', 'zeditor']
  },
  {
    id: 'idea',
    label: 'IntelliJ IDEA',
    scheme: 'jetbrains',
    family: 'jetbrains',
    winExeNames: ['idea64.exe', 'idea.exe'],
    winCmdNames: ['idea.cmd', 'idea64.cmd'],
    winRelPaths: [],
    macApps: [
      '/Applications/IntelliJ IDEA.app',
      '/Applications/IntelliJ IDEA CE.app',
      '~/Applications/IntelliJ IDEA.app',
      '~/Applications/IntelliJ IDEA CE.app'
    ],
    macCliRel: 'Contents/MacOS/idea',
    linuxBins: ['idea', 'idea.sh', 'intellij-idea-ultimate', 'intellij-idea-community']
  },
  {
    id: 'pycharm',
    label: 'PyCharm',
    scheme: 'jetbrains',
    family: 'jetbrains',
    winExeNames: ['pycharm64.exe', 'pycharm.exe'],
    winCmdNames: ['pycharm.cmd', 'pycharm64.cmd'],
    winRelPaths: [],
    macApps: [
      '/Applications/PyCharm.app',
      '/Applications/PyCharm CE.app',
      '~/Applications/PyCharm.app',
      '~/Applications/PyCharm CE.app'
    ],
    macCliRel: 'Contents/MacOS/pycharm',
    linuxBins: ['pycharm', 'pycharm.sh', 'pycharm-professional', 'pycharm-community']
  },
  {
    id: 'webstorm',
    label: 'WebStorm',
    scheme: 'jetbrains',
    family: 'jetbrains',
    winExeNames: ['webstorm64.exe', 'webstorm.exe'],
    winCmdNames: ['webstorm.cmd', 'webstorm64.cmd'],
    winRelPaths: [],
    macApps: ['/Applications/WebStorm.app', '~/Applications/WebStorm.app'],
    macCliRel: 'Contents/MacOS/webstorm',
    linuxBins: ['webstorm', 'webstorm.sh']
  },
  {
    id: 'goland',
    label: 'GoLand',
    scheme: 'jetbrains',
    family: 'jetbrains',
    winExeNames: ['goland64.exe', 'goland.exe'],
    winCmdNames: ['goland.cmd', 'goland64.cmd'],
    winRelPaths: [],
    macApps: ['/Applications/GoLand.app', '~/Applications/GoLand.app'],
    macCliRel: 'Contents/MacOS/goland',
    linuxBins: ['goland', 'goland.sh']
  },
  {
    id: 'clion',
    label: 'CLion',
    scheme: 'jetbrains',
    family: 'jetbrains',
    winExeNames: ['clion64.exe', 'clion.exe'],
    winCmdNames: ['clion.cmd', 'clion64.cmd'],
    winRelPaths: [],
    macApps: ['/Applications/CLion.app', '~/Applications/CLion.app'],
    macCliRel: 'Contents/MacOS/clion',
    linuxBins: ['clion', 'clion.sh']
  },
  {
    id: 'rustrover',
    label: 'RustRover',
    scheme: 'jetbrains',
    family: 'jetbrains',
    winExeNames: ['rustrover64.exe', 'rustrover.exe'],
    winCmdNames: ['rustrover.cmd', 'rustrover64.cmd'],
    winRelPaths: [],
    macApps: ['/Applications/RustRover.app', '~/Applications/RustRover.app'],
    macCliRel: 'Contents/MacOS/rustrover',
    linuxBins: ['rustrover', 'rustrover.sh']
  },
  {
    id: 'sublimetext',
    label: 'Sublime Text',
    scheme: '',
    family: 'sublime',
    winExeNames: ['subl.exe', 'sublime_text.exe'],
    winRelPaths: [
      'Sublime Text\\subl.exe',
      'Sublime Text\\sublime_text.exe',
      'Sublime Text 3\\sublime_text.exe'
    ],
    winRegCheck: false,
    macApps: ['/Applications/Sublime Text.app', '~/Applications/Sublime Text.app'],
    macCliRel: 'Contents/SharedSupport/bin/subl',
    linuxBins: ['subl', 'sublime_text']
  }
];
const EXTERNAL_EDITOR_SPEC_MAP = new Map(EXTERNAL_EDITOR_SPECS.map((s) => [s.id, s]));

function isExistingRegularFile(filePath) {
  try {
    return Boolean(filePath && fs.statSync(filePath, { throwIfNoEntry: false })?.isFile());
  } catch {
    return false;
  }
}

function isValidEditorEntryOnDisk(spec, execPath, isMacApp = false) {
  if (!spec || typeof execPath !== 'string' || !execPath || /[\0\r\n]/.test(execPath) || !path.isAbsolute(execPath)) {
    return false;
  }
  if (process.platform === 'win32') {
    return /\.exe$/i.test(execPath) && isExistingRegularFile(execPath);
  }
  if (process.platform === 'darwin' && isMacApp) {
    try {
      return fs.existsSync(execPath);
    } catch {
      return false;
    }
  }
  return isExistingRegularFile(execPath);
}

function extractExeFromWinCmdWrapper(cmdPath, allowedExeNames = []) {
  try {
    if (!isExistingRegularFile(cmdPath)) return '';
    const raw = fs.readFileSync(cmdPath, 'utf8');
    const matches = raw.match(/"([^"\r\n]+\.exe)"/gi) || [];
    for (const m of matches) {
      const exe = m.slice(1, -1).trim();
      if (!exe) continue;
      if (allowedExeNames.length > 0) {
        const base = path.win32.basename(exe).toLowerCase();
        if (!allowedExeNames.some((n) => n.toLowerCase() === base)) continue;
      }
      if (isExistingRegularFile(exe)) return exe;
    }
  } catch {}
  return '';
}

function parseWin32ProtocolCommandStdout(stdout) {
  const m = String(stdout || '').match(/REG_SZ\s+(?:"([^"\r\n]+\.exe)"|([^\r\n"]*?\.exe))(?:\s|$)/i);
  const candidate = m && (m[1] || m[2]) ? (m[1] || m[2]).trim() : '';
  return candidate && isExistingRegularFile(candidate) ? candidate : '';
}

function probeWin32ProtocolExeSync(scheme) {
  if (process.platform !== 'win32' || !/^[a-z][a-z0-9+.-]*$/i.test(scheme)) return '';
  try {
    // HKCR 已由系统自动合并 HKCU\Software\Classes 与 HKLM\Software\Classes，单次查询即可替代双重 hive 子进程
    const r = spawnSync('reg', ['query', `HKCR\\${scheme}\\shell\\open\\command`, '/ve'], {
      encoding: 'utf8',
      windowsHide: true,
      timeout: 900
    });
    if (r.status === 0 && r.stdout) {
      return parseWin32ProtocolCommandStdout(r.stdout);
    }
  } catch {}
  return '';
}

function probeWin32ProtocolExeAsync(scheme) {
  if (process.platform !== 'win32' || !/^[a-z][a-z0-9+.-]*$/i.test(scheme)) return Promise.resolve('');
  return new Promise((resolve) => {
    try {
      execFile(
        'reg',
        ['query', `HKCR\\${scheme}\\shell\\open\\command`, '/ve'],
        { encoding: 'utf8', windowsHide: true, timeout: 900 },
        (err, stdout) => {
          resolve(!err && stdout ? parseWin32ProtocolCommandStdout(stdout) : '');
        }
      );
    } catch {
      resolve('');
    }
  });
}

function applyExternalEditorsEntries(entries, probedAt = Date.now()) {
  const byId = new Map();
  const publicList = [];
  const rawById = new Map();
  for (const item of Array.isArray(entries) ? entries : []) {
    if (item && item.id) rawById.set(item.id, item);
  }
  for (const spec of EXTERNAL_EDITOR_SPECS) {
    const item = rawById.get(spec.id);
    if (!item || !item.execPath) continue;
    const entry = {
      id: spec.id,
      label: spec.label,
      scheme: spec.scheme,
      family: spec.family,
      execPath: item.execPath,
      isMacApp: Boolean(item.isMacApp)
    };
    byId.set(spec.id, entry);
    publicList.push({ id: spec.id, label: spec.label, scheme: spec.scheme });
  }
  cachedExternalEditors = {
    probedAt,
    platform: process.platform,
    sig: publicList.map((e) => e.id).join(','),
    publicList,
    byId
  };
  return cachedExternalEditors;
}

function loadExternalEditorsDiskCache(now = Date.now()) {
  const parsed = readJsonSafe(EXTERNAL_EDITORS_CACHE_FILE, null);
  if (
    !parsed ||
    parsed.version !== 1 ||
    parsed.platform !== process.platform ||
    !Number.isFinite(parsed.probedAt) ||
    now - parsed.probedAt < 0 ||
    now - parsed.probedAt >= EXTERNAL_EDITOR_PROBE_TTL_MS ||
    !Array.isArray(parsed.entries)
  ) {
    return null;
  }
  const rawMap = new Map();
  for (const item of parsed.entries) {
    if (item && typeof item.id === 'string') rawMap.set(item.id, item);
  }
  const validEntries = [];
  for (const spec of EXTERNAL_EDITOR_SPECS) {
    const item = rawMap.get(spec.id);
    if (!item) continue;
    const isMacApp = Boolean(item.isMacApp);
    if (!isValidEditorEntryOnDisk(spec, item.execPath, isMacApp)) continue;
    validEntries.push({
      id: spec.id,
      label: spec.label,
      scheme: spec.scheme,
      family: spec.family,
      execPath: item.execPath,
      isMacApp
    });
  }
  return applyExternalEditorsEntries(validEntries, parsed.probedAt);
}

function saveExternalEditorsDiskCache(state) {
  if (!state || !state.platform) return;
  const tmpPath = `${EXTERNAL_EDITORS_CACHE_FILE}.tmp-${process.pid}`;
  try {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    const payload = {
      version: 1,
      platform: state.platform,
      probedAt: state.probedAt,
      entries: Array.from(state.byId.values()).map((e) => ({
        id: e.id,
        execPath: e.execPath,
        isMacApp: Boolean(e.isMacApp)
      }))
    };
    atomicWriteTextFileSync(tmpPath, EXTERNAL_EDITORS_CACHE_FILE, `${JSON.stringify(payload, null, 2)}\n`);
  } catch {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {}
  }
}

function pruneMissingCachedExternalEditors() {
  if (cachedExternalEditors.platform !== process.platform || cachedExternalEditors.probedAt <= 0) {
    return cachedExternalEditors;
  }
  let changed = false;
  const kept = [];
  for (const [id, entry] of cachedExternalEditors.byId.entries()) {
    const spec = EXTERNAL_EDITOR_SPEC_MAP.get(id);
    if (isValidEditorEntryOnDisk(spec, entry.execPath, entry.isMacApp)) {
      kept.push(entry);
    } else {
      changed = true;
    }
  }
  if (!changed) return cachedExternalEditors;
  const next = applyExternalEditorsEntries(kept, cachedExternalEditors.probedAt);
  saveExternalEditorsDiskCache(next);
  return next;
}

function scanExternalEditorsFilesystem() {
  const home = os.homedir();
  const pathDirs = String(process.env.PATH || '')
    .split(path.delimiter)
    .map((s) => s.trim().replace(/^"+|"+$/g, ''))
    .filter(Boolean);
  const fsResolvedById = new Map();
  const pendingWinRegSpecs = [];

  if (process.platform === 'win32') {
    const localAppData = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
    const progFiles = process.env.ProgramFiles || 'C:\\Program Files';
    const progFilesX86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
    const jbToolboxScripts = path.join(localAppData, 'JetBrains', 'Toolbox', 'scripts');

    const winSearchRoots = [localAppData, path.join(localAppData, 'Programs'), progFiles, progFilesX86];
    const extraJbDirs = [];
    for (const parent of [
      path.join(progFiles, 'JetBrains'),
      path.join(localAppData, 'Programs'),
      path.join(localAppData, 'JetBrains')
    ]) {
      try {
        if (!fs.existsSync(parent)) continue;
        for (const entry of fs.readdirSync(parent, { withFileTypes: true })) {
          if (!entry.isDirectory()) continue;
          extraJbDirs.push(path.join(parent, entry.name, 'bin'));
        }
      } catch {}
    }

    const searchDirs = Array.from(new Set([...pathDirs, jbToolboxScripts, ...extraJbDirs]));
    const dirEntriesCache = new Map();
    const getDirEntriesMap = (dirPath) => {
      if (dirEntriesCache.has(dirPath)) return dirEntriesCache.get(dirPath);
      const fileMap = new Map();
      try {
        for (const name of fs.readdirSync(dirPath)) {
          const low = name.toLowerCase();
          if (!fileMap.has(low)) fileMap.set(low, name);
        }
      } catch {}
      dirEntriesCache.set(dirPath, fileMap);
      return fileMap;
    };

    for (const spec of EXTERNAL_EDITOR_SPECS) {
      let resolvedExe = '';

      for (const dir of searchDirs) {
        const dirMap = getDirEntriesMap(dir);
        for (const exeName of spec.winExeNames || []) {
          const hitDirect = dirMap.get(exeName.toLowerCase());
          if (hitDirect) {
            const direct = path.join(dir, hitDirect);
            if (isExistingRegularFile(direct)) {
              resolvedExe = direct;
              break;
            }
          }
          const parentDir = path.dirname(dir);
          if (parentDir && parentDir !== dir) {
            const hitParent = getDirEntriesMap(parentDir).get(exeName.toLowerCase());
            if (hitParent) {
              const parentExe = path.join(parentDir, hitParent);
              if (isExistingRegularFile(parentExe)) {
                resolvedExe = parentExe;
                break;
              }
            }
          }
        }
        if (resolvedExe) break;

        for (const cmdName of spec.winCmdNames || []) {
          const hitCmd = dirMap.get(cmdName.toLowerCase());
          if (!hitCmd) continue;
          const cmdPath = path.join(dir, hitCmd);
          const extracted = extractExeFromWinCmdWrapper(cmdPath, spec.winExeNames || []);
          if (extracted) {
            resolvedExe = extracted;
            break;
          }
        }
        if (resolvedExe) break;
      }

      if (!resolvedExe && Array.isArray(spec.winRelPaths)) {
        for (const rootDir of winSearchRoots) {
          for (const rel of spec.winRelPaths) {
            const cand = path.join(rootDir, rel);
            if (isExistingRegularFile(cand)) {
              resolvedExe = cand;
              break;
            }
          }
          if (resolvedExe) break;
        }
      }

      if (resolvedExe) {
        fsResolvedById.set(spec.id, { execPath: resolvedExe, isMacApp: false });
      } else if (spec.winRegCheck && spec.scheme) {
        pendingWinRegSpecs.push(spec);
      }
    }
  } else if (process.platform === 'darwin') {
    for (const spec of EXTERNAL_EDITOR_SPECS) {
      let resolvedPath = '';
      let isMacApp = false;
      for (const rawApp of spec.macApps || []) {
        const appPath = rawApp.startsWith('~/') ? path.join(home, rawApp.slice(2)) : rawApp;
        if (!fs.existsSync(appPath)) continue;
        if (spec.macCliRel) {
          const cliPath = path.join(appPath, spec.macCliRel);
          if (isExistingRegularFile(cliPath)) {
            resolvedPath = cliPath;
            isMacApp = false;
            break;
          }
        }
        resolvedPath = appPath;
        isMacApp = true;
        break;
      }
      if (resolvedPath) {
        fsResolvedById.set(spec.id, { execPath: resolvedPath, isMacApp });
      }
    }
  } else {
    const linuxSearchDirs = Array.from(
      new Set([...pathDirs, '/usr/local/bin', '/usr/bin', '/snap/bin', path.join(home, '.local', 'bin')])
    );
    for (const spec of EXTERNAL_EDITOR_SPECS) {
      let resolvedBin = '';
      for (const dir of linuxSearchDirs) {
        for (const binName of spec.linuxBins || []) {
          const cand = path.join(dir, binName);
          if (isExistingRegularFile(cand)) {
            resolvedBin = cand;
            break;
          }
        }
        if (resolvedBin) break;
      }
      if (resolvedBin) {
        fsResolvedById.set(spec.id, { execPath: resolvedBin, isMacApp: false });
      }
    }
  }

  return { fsResolvedById, pendingWinRegSpecs };
}

function buildEntriesFromResolvedMaps(fsResolvedById, regResolvedById) {
  const entries = [];
  for (const spec of EXTERNAL_EDITOR_SPECS) {
    const hit = fsResolvedById.get(spec.id) || regResolvedById?.get(spec.id);
    if (!hit || !hit.execPath) continue;
    entries.push({
      id: spec.id,
      label: spec.label,
      scheme: spec.scheme,
      family: spec.family,
      execPath: hit.execPath,
      isMacApp: Boolean(hit.isMacApp)
    });
  }
  return entries;
}

function detectInstalledExternalEditors(opts = {}) {
  const force = Boolean(opts && opts.force);
  const now = Date.now();
  if (
    !force &&
    cachedExternalEditors.platform === process.platform &&
    cachedExternalEditors.probedAt > 0 &&
    now - cachedExternalEditors.probedAt < EXTERNAL_EDITOR_PROBE_TTL_MS
  ) {
    return pruneMissingCachedExternalEditors();
  }
  if (!force) {
    const diskHit = loadExternalEditorsDiskCache(now);
    if (diskHit) return diskHit;
  }

  const { fsResolvedById, pendingWinRegSpecs } = scanExternalEditorsFilesystem();
  const regResolvedById = new Map();
  for (const spec of pendingWinRegSpecs) {
    const regExe = probeWin32ProtocolExeSync(spec.scheme);
    if (regExe) {
      regResolvedById.set(spec.id, { execPath: regExe, isMacApp: false });
    }
  }
  const next = applyExternalEditorsEntries(buildEntriesFromResolvedMaps(fsResolvedById, regResolvedById), Date.now());
  saveExternalEditorsDiskCache(next);
  return next;
}

async function refreshInstalledExternalEditorsAsync(opts = {}) {
  const force = Boolean(opts && opts.force);
  if (externalEditorsRefreshPromise) {
    return externalEditorsRefreshPromise;
  }
  const now = Date.now();
  if (
    !force &&
    cachedExternalEditors.platform === process.platform &&
    cachedExternalEditors.probedAt > 0 &&
    now - cachedExternalEditors.probedAt < EXTERNAL_EDITOR_PROBE_TTL_MS
  ) {
    return pruneMissingCachedExternalEditors();
  }
  if (!force) {
    const diskHit = loadExternalEditorsDiskCache(now);
    if (diskHit) return diskHit;
  }

  const p = (async () => {
    const { fsResolvedById, pendingWinRegSpecs } = scanExternalEditorsFilesystem();
    const regResolvedById = new Map();
    if (pendingWinRegSpecs.length > 0) {
      const regHits = await Promise.all(
        pendingWinRegSpecs.map(async (spec) => [spec.id, await probeWin32ProtocolExeAsync(spec.scheme)])
      );
      for (const [id, regExe] of regHits) {
        if (regExe) {
          regResolvedById.set(id, { execPath: regExe, isMacApp: false });
        }
      }
    }
    const next = applyExternalEditorsEntries(buildEntriesFromResolvedMaps(fsResolvedById, regResolvedById), Date.now());
    saveExternalEditorsDiskCache(next);
    return next;
  })();

  externalEditorsRefreshPromise = p;
  try {
    return await p;
  } finally {
    if (externalEditorsRefreshPromise === p) {
      externalEditorsRefreshPromise = null;
    }
  }
}

function getExternalEditorsBundleState() {
  const now = Date.now();
  if (cachedExternalEditors.probedAt === 0 || cachedExternalEditors.platform !== process.platform) {
    if (!loadExternalEditorsDiskCache(now)) {
      detectInstalledExternalEditors({ force: true });
    }
  } else {
    pruneMissingCachedExternalEditors();
    if (!RUN_ONCE && now - cachedExternalEditors.probedAt >= EXTERNAL_EDITOR_PROBE_TTL_MS) {
      void refreshInstalledExternalEditorsAsync({ force: true });
    }
  }
  return cachedExternalEditors;
}


// ============================================================================
// 4. SQLite + Protobuf 实时会话指标解析器（读取 ~/.gemini/antigravity/conversations/<id>.db）
// ============================================================================

function parseProtoAll(buf, tolerant = false) {
  const fields = [];
  if (!buf || typeof buf.length !== 'number' || buf.length === 0) return fields;
  let i = 0;
  const n = buf.length;
  while (i < n) {
    let tag = 0;
    let shift = 0;
    while (i < n) {
      const b = buf[i++];
      tag |= (b & 0x7f) << shift;
      if (!(b & 0x80)) break;
      shift += 7;
      if (shift > 35) return fields;
    }
    const fn = tag >>> 3;
    const wt = tag & 7;
    if (fn <= 0 || fn > 10000) break;
    if (wt === 0) {
      let val = 0;
      let m = 1;
      while (i < n) {
        const b = buf[i++];
        val += (b & 0x7f) * m;
        if (!(b & 0x80)) break;
        m *= 128;
        if (m > 2 ** 64) return fields;
      }
      fields.push({ f: fn, w: 0, v: val });
    } else if (wt === 2) {
      let len = 0;
      let s = 0;
      while (i < n) {
        const b = buf[i++];
        len |= (b & 0x7f) << s;
        if (!(b & 0x80)) break;
        s += 7;
        if (s > 35) return fields;
      }
      if (len < 0 || i + len > n) {
        if (tolerant && i < n) {
          fields.push({ f: fn, w: 2, buf: buf.subarray(i), partial: true });
        }
        break;
      }
      fields.push({ f: fn, w: 2, buf: buf.subarray(i, i + len) });
      i += len;
    } else if (wt === 1) {
      if (i + 8 > n) break;
      fields.push({ f: fn, w: 1, buf: buf.subarray(i, i + 8) });
      i += 8;
    } else if (wt === 5) {
      if (i + 4 > n) break;
      fields.push({ f: fn, w: 5, buf: buf.subarray(i, i + 4) });
      i += 4;
    } else {
      break;
    }
  }
  return fields;
}

function parseProto(buf) {
  const out = new Map();
  for (const fld of parseProtoAll(buf, false)) {
    out.set(fld.f, fld.w === 0 ? fld.v : fld.buf);
  }
  return out;
}

function fmtTok(n) {
  if (!n || n <= 0) return '0';
  if (n >= 1000000) return (n / 1000000).toFixed(2) + 'M';
  if (n >= 10000) return Math.round(n / 1000) + 'k';
  if (n >= 1000) return (n / 1000).toFixed(1) + 'k';
  return String(n);
}

function fmtNum(n) {
  return (n || 0).toLocaleString('en-US');
}

const resolvedCascadeDbCache = new Map();
const negativeCascadeWslCache = new Map(); // cacheKey -> expireAtMs
const lastKnownDbStateCache = new Map(); // dbPath -> { dbPath, rawSig, sig }
const UUID_RE = /^[0-9a-f-]{36}$/i;
const DB_FILE_RE = /^([0-9a-f-]{36})\.db$/i;
const textDecoder = new TextDecoder('utf-8', { fatal: false });
const MAX_CHILD_METRICS_CACHE_SIZE = 4096;
const MAX_NO_META_PENDING_IDS = 64;
const LINEAGE_TICK_MAX_OPENS = 45;
const LINEAGE_TICK_MAX_OPENS_UNC = 8;
const LINEAGE_TICK_MAX_MS = 60;
const NO_META_RESCAN_LOCAL_MS = 2500;
const NO_META_RESCAN_UNC_MS = 15000;
const childMetricsCache = new Map(); // dbPath -> { sig, hasData, calls, totalIn, totalCache, totalOut, totalThink, totalResp }
const lineageStateByDir = new Map(); // conversationsDir -> dirState
let zhTitleStatus = { state: 'ok', label: '', detail: '', cmd: '' };

function escapeHtmlSafe(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function setZhTitleStatus(nextState, label = '', detail = '', cmd = '') {
  if (
    zhTitleStatus.state === nextState &&
    zhTitleStatus.label === label &&
    zhTitleStatus.detail === detail &&
    zhTitleStatus.cmd === cmd
  ) {
    return;
  }
  zhTitleStatus = { state: nextState, label, detail, cmd };
  metricsCache.clear();
  lastBestEffortPayloadCache.clear();
  metricsConfigEpoch += 1;
}

function setChildMetricsCache(dbPath, entry) {
  if (childMetricsCache.has(dbPath)) childMetricsCache.delete(dbPath);
  childMetricsCache.set(dbPath, entry);
  if (childMetricsCache.size > MAX_CHILD_METRICS_CACHE_SIZE) {
    const oldestKey = childMetricsCache.keys().next().value;
    if (oldestKey !== undefined) childMetricsCache.delete(oldestKey);
  }
}

function isUncPath(p) {
  if (!p || process.platform !== 'win32') return false;
  return (
    p.startsWith('\\\\wsl.localhost\\') ||
    p.startsWith('\\\\wsl$\\') ||
    p.startsWith('\\\\?\\UNC\\') ||
    p.startsWith('\\\\') ||
    p.startsWith('//wsl')
  );
}

function setBoundedMap(map, key, val, maxEntries = 64) {
  if (map.has(key)) map.delete(key);
  map.set(key, val);
  if (map.size > maxEntries) {
    const oldestKey = map.keys().next().value;
    if (oldestKey !== undefined) map.delete(oldestKey);
  }
}

function readUtf8(val) {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (val instanceof Uint8Array) return textDecoder.decode(val);
  return '';
}

function getSqliteFileSig(dbPath, { trackUnc = false, uncBudgetMs = 400 } = {}) {
  try {
    const unc = trackUnc && isUncPath(dbPath);
    if (unc && Date.now() < wslUncBackoffUntil) return null;
    const t0 = Date.now();
    const st = fs.statSync(dbPath, { throwIfNoEntry: false });
    markUncSlowIfExceeded(unc, t0, uncBudgetMs);
    if (!st) return null;
    let wst = null;
    if (!unc || Date.now() >= wslUncBackoffUntil) {
      wst = fs.statSync(`${dbPath}-wal`, { throwIfNoEntry: false });
      markUncSlowIfExceeded(unc, t0, uncBudgetMs);
    }
    const baseSig = `${st.mtimeMs}:${st.size}`;
    const walSig = wst ? `${wst.mtimeMs}:${wst.size}` : '0:0';
    return {
      dbPath,
      baseSig,
      walSize: wst ? wst.size || 0 : 0,
      mtimeMs: Math.max(st.mtimeMs || 0, wst ? wst.mtimeMs || 0 : 0),
      sig: `${baseSig}|${walSig}`
    };
  } catch {
    return null;
  }
}

function getDbStatByPath(dbPath) {
  return getSqliteFileSig(dbPath, { trackUnc: false });
}

function resolveConversationDbPath(cascadeId, endpointOrDir) {
  if (!cascadeId || !endpointOrDir) return '';
  if (Array.isArray(endpointOrDir)) {
    const dirs = endpointOrDir.filter(Boolean);
    for (let i = 0; i < dirs.length; i++) {
      const candidate = path.join(dirs[i], `${cascadeId}.db`);
      if (fs.existsSync(candidate)) return candidate;
    }
    return dirs.length > 0 ? path.join(dirs[0], `${cascadeId}.db`) : '';
  }
  if (typeof endpointOrDir === 'string') {
    return path.join(endpointOrDir, `${cascadeId}.db`);
  }

  const primaryDir = endpointOrDir.conversationsDir || '';
  const cacheKey = `${endpointOrDir.channel || 'default'}|${primaryDir}|${cascadeId}`;
  const cachedPath = resolvedCascadeDbCache.get(cacheKey);
  if (cachedPath) {
    const cachedUnc = isUncPath(cachedPath);
    if (cachedUnc && Date.now() < wslUncBackoffUntil) {
      return cachedPath;
    }
    const tCheck = Date.now();
    const exists = fs.existsSync(cachedPath);
    markUncSlowIfExceeded(cachedUnc, tCheck);
    if (exists) {
      return cachedPath;
    }
    resolvedCascadeDbCache.delete(cacheKey);
  }

  const remember = (foundPath) => {
    negativeCascadeWslCache.delete(cacheKey);
    if (resolvedCascadeDbCache.size >= 64) {
      const oldestKey = resolvedCascadeDbCache.keys().next().value;
      if (oldestKey !== undefined) resolvedCascadeDbCache.delete(oldestKey);
    }
    resolvedCascadeDbCache.set(cacheKey, foundPath);
    return foundPath;
  };

  if (primaryDir) {
    const primaryCandidate = path.join(primaryDir, `${cascadeId}.db`);
    if (fs.existsSync(primaryCandidate)) {
      return remember(primaryCandidate);
    }
  }

  const now = Date.now();
  if (
    process.platform === 'win32' &&
    !endpointOrDir.explicitConvDir &&
    endpointOrDir.portFile &&
    now >= wslUncBackoffUntil &&
    (negativeCascadeWslCache.get(cacheKey) || 0) <= now
  ) {
    const t0 = Date.now();
    const wslDirs = resolveWin32WslConversationsDirs(
      endpointOrDir.portFile,
      endpointOrDir.geminiSubDir || '.gemini/antigravity'
    );
    for (let i = 0; i < wslDirs.length; i++) {
      const wslCandidate = path.join(wslDirs[i], `${cascadeId}.db`);
      if (fs.existsSync(wslCandidate)) {
        return remember(wslCandidate);
      }
      if (markUncSlowIfExceeded(true, t0)) break;
    }
    markUncSlowIfExceeded(true, t0);
    const probesStillCold = !RUN_ONCE && cachedRunningWslDistros.probedAt === 0;
    if (!probesStillCold) {
      if (negativeCascadeWslCache.size >= 128) {
        negativeCascadeWslCache.clear();
      }
      negativeCascadeWslCache.set(cacheKey, Date.now() + 10000);
    }
  }

  return primaryDir ? path.join(primaryDir, `${cascadeId}.db`) : '';
}

function getDbState(cascadeId, endpointOrDir) {
  try {
    const dbPath = resolveConversationDbPath(cascadeId, endpointOrDir);
    if (!dbPath) return null;
    const unc = isUncPath(dbPath);
    if (unc && Date.now() < wslUncBackoffUntil) {
      const prev = lastKnownDbStateCache.get(dbPath);
      return prev ? { ...prev, uncDeferred: true } : { dbPath, rawSig: 'unc_deferred', sig: `${dbPath}#unc_deferred`, uncDeferred: true };
    }
    const info = getSqliteFileSig(dbPath, { trackUnc: true });
    if (!info) {
      if (!unc || Date.now() >= wslUncBackoffUntil) {
        lastKnownDbStateCache.delete(dbPath);
      }
      return null;
    }
    const stateObj = {
      dbPath,
      rawSig: info.sig,
      sig: `${dbPath}#${info.sig}`
    };
    setBoundedMap(lastKnownDbStateCache, dbPath, stateObj, 64);
    return stateObj;
  } catch {
    return null;
  }
}

function getDbSignature(cascadeId, endpointOrDir) {
  return getDbState(cascadeId, endpointOrDir)?.sig || null;
}

let wslSqliteTmpSeq = 0;
let sqliteUriSupported = null;
let wslOrphanTmpSwept = false;
const wslSqliteStagingCache = new Map(); // dbPath -> { tmpBase, baseSig, lastUsedMs }
const MAX_WSL_STAGING_ENTRIES = 6;

function sweepOrphanWslStagingFilesOnce() {
  if (wslOrphanTmpSwept || process.platform !== 'win32') return;
  wslOrphanTmpSwept = true;
  try {
    const tmpDir = os.tmpdir();
    const now = Date.now();
    for (const name of fs.readdirSync(tmpDir)) {
      if (!name.startsWith('ag-wsl-sqlite-') || name.startsWith(`ag-wsl-sqlite-${process.pid}-`)) continue;
      const full = path.join(tmpDir, name);
      try {
        const st = fs.statSync(full, { throwIfNoEntry: false });
        if (st && now - (st.mtimeMs || 0) > 7200000) {
          fs.rmSync(full, { force: true });
        }
      } catch {}
    }
  } catch {}
}

function removeWslStagingEntry(dbPath) {
  const ent = wslSqliteStagingCache.get(dbPath);
  if (!ent) return;
  wslSqliteStagingCache.delete(dbPath);
  for (const suffix of ['', '-wal', '-shm']) {
    try {
      fs.rmSync(`${ent.tmpBase}${suffix}`, { force: true });
    } catch {}
  }
}

function cleanupWslSqliteStagingCache() {
  for (const key of [...wslSqliteStagingCache.keys()]) {
    removeWslStagingEntry(key);
  }
}

function canUseSqliteFileUri() {
  if (sqliteUriSupported !== null) return sqliteUriSupported;
  if (!DatabaseSync) return false;
  let probeDb = null;
  try {
    // Node >= 22.15 / 24 启用 SQLITE_OPEN_URI 时 file::memory: 零磁盘 I/O 秒开；Node 22.13~22.14 未启用时立即失败且 readOnly 绝不落盘建文件
    probeDb = new DatabaseSync('file::memory:', { readOnly: true });
    sqliteUriSupported = true;
  } catch {
    sqliteUriSupported = false;
  } finally {
    try {
      probeDb?.close();
    } catch {}
  }
  return sqliteUriSupported;
}

function buildSqliteImmutableUncUri(uncDbPath) {
  let normalized = String(uncDbPath || '').replace(/\\/g, '/');
  if (normalized.startsWith('//?/UNC/')) {
    normalized = '//' + normalized.slice(8);
  }
  const encoded = normalized
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  return `file://${encoded}?immutable=1`;
}

function withReadOnlyDb(dbPath, timeoutMs, fn, { bypassStagingLru = false } = {}) {
  if (!isUncPath(dbPath)) {
    const db = new DatabaseSync(dbPath, { readOnly: true, timeout: timeoutMs });
    try {
      return fn(db);
    } finally {
      try {
        db.close();
      } catch {}
    }
  }

  const walPath = `${dbPath}-wal`;
  let baseSig = '';
  let hasActiveWal = false;
  try {
    const st = fs.statSync(dbPath, { throwIfNoEntry: false });
    if (st) baseSig = `${st.mtimeMs}:${st.size}`;
    const wst = fs.statSync(walPath, { throwIfNoEntry: false });
    hasActiveWal = Boolean(wst && wst.size > 0);
  } catch {}

  if (!hasActiveWal && canUseSqliteFileUri()) {
    let immDb = null;
    try {
      immDb = new DatabaseSync(buildSqliteImmutableUncUri(dbPath), { readOnly: true, timeout: timeoutMs });
      const out = fn(immDb);
      immDb.close();
      immDb = null;
      return out;
    } catch (immErr) {
      try {
        immDb?.close();
      } catch {}
      const msg = String(immErr?.message || '');
      if (/no such table/i.test(msg)) {
        throw immErr;
      }
    }
  }

  // 活跃 WAL 流式会话主库副本按 baseSig 缓存复用（O(1) LRU）：主库未发生 checkpoint 时每拍仅拷贝轻量 -wal，消除每 2.5s 跨 P9 拷贝数十 MB 主库；
  // 批量 Token 统计传 bypassStagingLru=true，可复用已有副本但绝不挤占实时胶囊专用的 6 个缓存槽位。
  sweepOrphanWslStagingFilesOnce();
  let staged = baseSig ? wslSqliteStagingCache.get(dbPath) : null;
  let tmpBase = '';
  let reuseStaged = false;
  let stagedInCache = false;
  const shouldStageInLru = Boolean(baseSig && !bypassStagingLru && hasActiveWal);
  if (staged && staged.baseSig === baseSig && fs.existsSync(staged.tmpBase)) {
    tmpBase = staged.tmpBase;
    staged.lastUsedMs = Date.now();
    wslSqliteStagingCache.delete(dbPath);
    wslSqliteStagingCache.set(dbPath, staged);
    reuseStaged = true;
    stagedInCache = true;
  } else if (!shouldStageInLru) {
    if (!bypassStagingLru && staged) removeWslStagingEntry(dbPath);
    wslSqliteTmpSeq = (wslSqliteTmpSeq + 1) % 1000000;
    tmpBase = path.join(os.tmpdir(), `ag-wsl-sqlite-${process.pid}-${wslSqliteTmpSeq}.db`);
  } else {
    if (staged) removeWslStagingEntry(dbPath);
    while (wslSqliteStagingCache.size >= MAX_WSL_STAGING_ENTRIES) {
      const oldestKey = wslSqliteStagingCache.keys().next().value;
      if (!oldestKey) break;
      removeWslStagingEntry(oldestKey);
    }
    wslSqliteTmpSeq = (wslSqliteTmpSeq + 1) % 1000000;
    tmpBase = path.join(os.tmpdir(), `ag-wsl-sqlite-${process.pid}-${wslSqliteTmpSeq}.db`);
  }

  let tmpDb = null;
  let copySucceeded = reuseStaged;
  try {
    for (const suffix of ['-wal', '-shm']) {
      try {
        fs.rmSync(`${tmpBase}${suffix}`, { force: true });
      } catch {}
    }
    if (!reuseStaged) {
      fs.copyFileSync(dbPath, tmpBase);
      copySucceeded = true;
      if (shouldStageInLru) {
        wslSqliteStagingCache.set(dbPath, { tmpBase, baseSig, lastUsedMs: Date.now() });
        stagedInCache = true;
      }
    }
    if (hasActiveWal) {
      try {
        fs.copyFileSync(walPath, `${tmpBase}-wal`);
        if (reuseStaged) {
          const postSt = fs.statSync(dbPath, { throwIfNoEntry: false });
          const postSig = postSt ? `${postSt.mtimeMs}:${postSt.size}` : '';
          if (postSig && postSig !== baseSig) {
            // 拷贝 -wal 瞬间恰好发生 SQLite checkpoint，重拷最新主库保证主库与 WAL 一致
            fs.copyFileSync(dbPath, tmpBase);
            baseSig = postSig;
            wslSqliteStagingCache.set(dbPath, { tmpBase, baseSig, lastUsedMs: Date.now() });
            stagedInCache = true;
          }
        }
      } catch (walErr) {
        if (walErr?.code === 'ENOENT') {
          // 拷贝瞬间 -wal 已被 checkpoint 回收，重拷最新主库即可获得完整数据
          fs.copyFileSync(dbPath, tmpBase);
          const postSt = fs.statSync(dbPath, { throwIfNoEntry: false });
          baseSig = postSt ? `${postSt.mtimeMs}:${postSt.size}` : '';
          if (baseSig && reuseStaged) {
            wslSqliteStagingCache.set(dbPath, { tmpBase, baseSig, lastUsedMs: Date.now() });
            stagedInCache = true;
          } else if (stagedInCache) {
            wslSqliteStagingCache.delete(dbPath);
            stagedInCache = false;
          }
        } else {
          throw walErr;
        }
      }
    }
    tmpDb = new DatabaseSync(tmpBase, { readOnly: true, timeout: timeoutMs });
    let fnOpened = true;
    try {
      return fn(tmpDb);
    } catch (fnErr) {
      if (stagedInCache && /malformed|not a database|disk i\/o/i.test(String(fnErr?.message || ''))) {
        removeWslStagingEntry(dbPath);
        stagedInCache = false;
        copySucceeded = false;
      }
      fnOpened = false;
      throw fnErr;
    } finally {
      void fnOpened;
    }
  } catch (err) {
    if (stagedInCache && !tmpDb) {
      removeWslStagingEntry(dbPath);
      stagedInCache = false;
    }
    if (!tmpDb) {
      copySucceeded = false;
    }
    throw err;
  } finally {
    try {
      tmpDb?.close();
    } catch {}
    // 每次关闭后必删 -wal 与 -shm 以防下一拍 WAL 索引错位；若未纳入 baseSig 复用则一并删主库
    const suffixesToClean = copySucceeded && baseSig && stagedInCache ? ['-wal', '-shm'] : ['', '-wal', '-shm'];
    for (const suffix of suffixesToClean) {
      try {
        fs.rmSync(`${tmpBase}${suffix}`, { force: true });
      } catch {}
    }
  }
}

function readTrajectoryLineage(dbPath) {
  try {
    return withReadOnlyDb(
      dbPath,
      20,
      (db) => {
        const row = db.prepare('SELECT data FROM trajectory_metadata_blob LIMIT 1').get();
        if (!row || !row.data) {
          return { ok: true, hasMeta: false, parentId: '', rootId: '' };
        }
        const meta = parseProto(row.data);
        const parentId = readUtf8(meta.get(5)).trim();
        const rootId = readUtf8(meta.get(6)).trim();
        return { ok: true, hasMeta: true, parentId, rootId };
      },
      { bypassStagingLru: true }
    );
  } catch (err) {
    const msg = String(err?.message || '');
    if (/no such table/i.test(msg)) {
      return { ok: true, hasMeta: false, parentId: '', rootId: '' };
    }
    if (isUncPath(dbPath) && /locked|busy|malformed|disk i\/o|ebusy|eacces|enoent/i.test(msg)) {
      return { ok: false, error: err };
    }
    if (!/locked|busy/i.test(msg)) {
      return { ok: true, hasMeta: false, permanentInvalid: true, parentId: '', rootId: '' };
    }
    return { ok: false, error: err };
  }
}

function addAdjacencyEdge(map, key, childId) {
  if (!key || !childId || key === childId) return;
  let set = map.get(key);
  if (!set) {
    set = new Set();
    map.set(key, set);
  }
  set.add(childId);
}

function removeAdjacencyEdge(map, key, childId) {
  if (!key) return;
  const set = map.get(key);
  if (!set) return;
  set.delete(childId);
  if (set.size === 0) map.delete(key);
}

function setNodeLineage(dirState, uuid, node) {
  const prev = dirState.nodes.get(uuid);
  if (prev) {
    if (prev.parentId && prev.parentId !== node.parentId) {
      removeAdjacencyEdge(dirState.byParent, prev.parentId, uuid);
    }
    if (prev.rootId && prev.rootId !== node.rootId) {
      removeAdjacencyEdge(dirState.byRoot, prev.rootId, uuid);
    }
  }
  dirState.nodes.set(uuid, node);
  if (node.parentId) addAdjacencyEdge(dirState.byParent, node.parentId, uuid);
  if (node.rootId) addAdjacencyEdge(dirState.byRoot, node.rootId, uuid);
}

function deleteNodeLineage(dirState, uuid) {
  const prev = dirState.nodes.get(uuid);
  if (prev) {
    removeAdjacencyEdge(dirState.byParent, prev.parentId, uuid);
    removeAdjacencyEdge(dirState.byRoot, prev.rootId, uuid);
    dirState.nodes.delete(uuid);
  }
  dirState.noMetaPending.delete(uuid);
}

function rememberNoMetaPending(dirState, uuid, statSig) {
  if (dirState.noMetaPending.has(uuid)) dirState.noMetaPending.delete(uuid);
  dirState.noMetaPending.set(uuid, statSig);
  while (dirState.noMetaPending.size > MAX_NO_META_PENDING_IDS) {
    const oldest = dirState.noMetaPending.keys().next().value;
    if (oldest === undefined) break;
    dirState.noMetaPending.delete(oldest);
  }
}

function refreshLineageIndex(conversationsDir) {
  if (!conversationsDir || !DatabaseSync) {
    return { dirState: null, isDraining: false, backoffSkipped: false };
  }
  let dirState = lineageStateByDir.get(conversationsDir);
  if (!dirState) {
    dirState = {
      dirMtimeMs: -1,
      scanningDirMtimeMs: -1,
      dirScanEntries: null,
      dirScanIndex: 0,
      dirSeenIds: null,
      dirScanEnqueued: false,
      lastPendingScanAt: 0,
      unindexedQueue: [],
      unindexedSet: new Set(),
      noMetaPending: new Map(),
      nodes: new Map(),
      byParent: new Map(),
      byRoot: new Map()
    };
    lineageStateByDir.set(conversationsDir, dirState);
  }

  const unc = isUncPath(conversationsDir);
  const nowMs = Date.now();
  if (unc && nowMs < wslUncBackoffUntil) {
    return {
      dirState,
      isDraining: Boolean(dirState.dirScanEntries || dirState.unindexedQueue.length > 0),
      backoffSkipped: true
    };
  }

  const tDirStat = Date.now();
  const dirSt = fs.statSync(conversationsDir, { throwIfNoEntry: false });
  if (markUncSlowIfExceeded(unc, tDirStat, 1200)) {
    return {
      dirState,
      isDraining: Boolean(dirState.dirScanEntries || dirState.unindexedQueue.length > 0),
      backoffSkipped: true
    };
  }
  if (!dirSt || !dirSt.isDirectory()) {
    return { dirState, isDraining: false, backoffSkipped: false };
  }

  const dirChanged = dirSt.mtimeMs !== dirState.dirMtimeMs && dirSt.mtimeMs !== dirState.scanningDirMtimeMs;
  let backoffSkipped = false;
  let sliceDeferred = false;

  if (dirChanged) {
    let entries;
    const tReaddir = Date.now();
    try {
      entries = fs.readdirSync(conversationsDir);
    } catch {
      if (markUncSlowIfExceeded(unc, tReaddir, 1500)) {
        backoffSkipped = true;
      }
      return {
        dirState,
        isDraining: Boolean(dirState.dirScanEntries || dirState.unindexedQueue.length > 0),
        backoffSkipped
      };
    }
    if (markUncSlowIfExceeded(unc, tReaddir, 1500)) {
      return {
        dirState,
        isDraining: Boolean(dirState.dirScanEntries || dirState.unindexedQueue.length > 0),
        backoffSkipped: true
      };
    }
    dirState.scanningDirMtimeMs = dirSt.mtimeMs;
    dirState.dirScanEntries = entries;
    dirState.dirScanIndex = 0;
    dirState.dirSeenIds = new Set();
    dirState.dirScanEnqueued = false;
  }

  if (Array.isArray(dirState.dirScanEntries)) {
    const entries = dirState.dirScanEntries;
    const seenIds = dirState.dirSeenIds || (dirState.dirSeenIds = new Set());
    const tStatSliceStart = Date.now();
    const statSliceBudgetMs = unc ? 120 : 400;
    let statsInSlice = 0;

    while (dirState.dirScanIndex < entries.length) {
      if (unc && Date.now() < wslUncBackoffUntil) {
        backoffSkipped = true;
        break;
      }
      if (statsInSlice > 0 && Date.now() - tStatSliceStart >= statSliceBudgetMs) {
        sliceDeferred = true;
        break;
      }
      const entryName = entries[dirState.dirScanIndex++];
      const m = entryName.match(DB_FILE_RE);
      if (!m) continue;
      const uuid = m[1];
      seenIds.add(uuid);
      const existingNode = dirState.nodes.get(uuid);
      if (existingNode?.hasMeta === true) continue;
      if (existingNode && !dirState.noMetaPending.has(uuid)) continue;
      if (dirState.unindexedSet.has(uuid)) continue;

      const dbPath = path.join(conversationsDir, entryName);
      const tFileStat = Date.now();
      const statInfo = getDbStatByPath(dbPath);
      statsInSlice += 1;
      if (markUncSlowIfExceeded(unc, tFileStat, 800)) {
        backoffSkipped = true;
        break;
      }
      if (!statInfo) continue;

      if (existingNode && existingNode.statSig === statInfo.sig) continue;
      if (dirState.noMetaPending.has(uuid) && dirState.noMetaPending.get(uuid) === statInfo.sig) {
        continue;
      }
      dirState.unindexedQueue.push({ uuid, dbPath, mtimeMs: statInfo.mtimeMs, statSig: statInfo.sig });
      dirState.unindexedSet.add(uuid);
      dirState.dirScanEnqueued = true;
    }

    if (!backoffSkipped && !sliceDeferred && dirState.dirScanIndex >= entries.length) {
      for (const existingId of Array.from(dirState.nodes.keys())) {
        if (!seenIds.has(existingId)) {
          deleteNodeLineage(dirState, existingId);
        }
      }
      if (dirState.unindexedQueue.length > 0) {
        const nextQueue = [];
        for (let i = 0; i < dirState.unindexedQueue.length; i++) {
          const item = dirState.unindexedQueue[i];
          if (seenIds.has(item.uuid)) {
            nextQueue.push(item);
          } else {
            dirState.unindexedSet.delete(item.uuid);
          }
        }
        if (dirState.dirScanEnqueued || nextQueue.length !== dirState.unindexedQueue.length) {
          nextQueue.sort((a, b) => b.mtimeMs - a.mtimeMs);
        }
        dirState.unindexedQueue = nextQueue;
      }
      dirState.dirScanEntries = null;
      dirState.dirScanIndex = 0;
      dirState.dirSeenIds = null;
      dirState.dirScanEnqueued = false;
    } else if (dirState.dirScanEnqueued && dirState.unindexedQueue.length > 1) {
      dirState.unindexedQueue.sort((a, b) => b.mtimeMs - a.mtimeMs);
      dirState.dirScanEnqueued = false;
    }
  } else if (dirState.unindexedQueue.length === 0) {
    const pendingRescanMs = unc ? NO_META_RESCAN_UNC_MS : NO_META_RESCAN_LOCAL_MS;
    if (dirState.noMetaPending.size > 0 && nowMs - dirState.lastPendingScanAt >= pendingRescanMs) {
      dirState.lastPendingScanAt = nowMs;
      const newlyChanged = [];
      const tPendingSlice = Date.now();
      let pendingStats = 0;
      for (const [uuid, prevSig] of Array.from(dirState.noMetaPending.entries())) {
        if (unc && Date.now() < wslUncBackoffUntil) {
          backoffSkipped = true;
          break;
        }
        if (unc && pendingStats > 0 && Date.now() - tPendingSlice >= 120) {
          sliceDeferred = true;
          break;
        }
        if (dirState.nodes.get(uuid)?.hasMeta) {
          dirState.noMetaPending.delete(uuid);
          continue;
        }
        const dbPath = path.join(conversationsDir, `${uuid}.db`);
        const tFileStat = Date.now();
        const statInfo = getDbStatByPath(dbPath);
        pendingStats += 1;
        if (markUncSlowIfExceeded(unc, tFileStat, 800)) {
          backoffSkipped = true;
          break;
        }
        if (!statInfo) {
          dirState.noMetaPending.delete(uuid);
          continue;
        }
        if (statInfo.sig !== prevSig && !dirState.unindexedSet.has(uuid)) {
          newlyChanged.push({ uuid, dbPath, mtimeMs: statInfo.mtimeMs, statSig: statInfo.sig });
          dirState.unindexedSet.add(uuid);
        } else if (statInfo.sig === prevSig && nowMs - statInfo.mtimeMs >= 300000) {
          // 超过 5 分钟仍未写入 trajectory_metadata 的历史空库移出高频轮询队列（后续若产生新 -wal 仍由 dirChanged 自动捕获）
          dirState.noMetaPending.delete(uuid);
        }
      }
      if (newlyChanged.length > 0) {
        newlyChanged.sort((a, b) => b.mtimeMs - a.mtimeMs);
        dirState.unindexedQueue.push(...newlyChanged);
      }
    }
  }

  if (dirState.unindexedQueue.length === 0) {
    if (!backoffSkipped && !dirState.dirScanEntries && dirState.scanningDirMtimeMs >= 0) {
      dirState.dirMtimeMs = dirState.scanningDirMtimeMs;
    }
    return { dirState, isDraining: Boolean(dirState.dirScanEntries), backoffSkipped };
  }

  if (backoffSkipped || (unc && Date.now() < wslUncBackoffUntil)) {
    return {
      dirState,
      isDraining: Boolean(dirState.dirScanEntries || dirState.unindexedQueue.length > 0),
      backoffSkipped: true
    };
  }

  if (unc && Date.now() - nowMs >= 140) {
    return {
      dirState,
      isDraining: true,
      backoffSkipped: false
    };
  }

  const tPerfStart = performance.now();
  const maxTickOpens = unc ? 4 : LINEAGE_TICK_MAX_OPENS;
  const maxTickSliceMs = unc ? 160 : LINEAGE_TICK_MAX_MS;
  let opens = 0;
  let qIdx = 0;
  const busyRetry = [];

  while (qIdx < dirState.unindexedQueue.length) {
    if (opens > 0 && (opens >= maxTickOpens || performance.now() - tPerfStart >= maxTickSliceMs)) {
      break;
    }
    if (unc && Date.now() < wslUncBackoffUntil) {
      backoffSkipped = true;
      break;
    }
    const item = dirState.unindexedQueue[qIdx++];
    dirState.unindexedSet.delete(item.uuid);
    opens += 1;
    const tOpen = Date.now();
    const res = readTrajectoryLineage(item.dbPath);
    if (markUncSlowIfExceeded(unc, tOpen, 1500)) {
      backoffSkipped = true;
    }
    if (res.ok) {
      if (res.hasMeta) {
        dirState.noMetaPending.delete(item.uuid);
        setNodeLineage(dirState, item.uuid, {
          hasMeta: true,
          parentId: res.parentId,
          rootId: res.rootId,
          statSig: item.statSig
        });
      } else {
        setNodeLineage(dirState, item.uuid, {
          hasMeta: false,
          parentId: '',
          rootId: '',
          statSig: item.statSig
        });
        if (!res.permanentInvalid && Date.now() - item.mtimeMs < 300000) {
          rememberNoMetaPending(dirState, item.uuid, item.statSig);
          dirState.lastPendingScanAt = Date.now();
        } else {
          dirState.noMetaPending.delete(item.uuid);
        }
      }
    } else {
      busyRetry.push(item);
      dirState.unindexedSet.add(item.uuid);
    }
    if (backoffSkipped) break;
  }

  if (qIdx > 0 || busyRetry.length > 0) {
    const remaining = dirState.unindexedQueue.slice(qIdx);
    if (busyRetry.length > 0) {
      remaining.push(...busyRetry);
    }
    dirState.unindexedQueue = remaining;
  }

  if (!dirState.dirScanEntries && dirState.unindexedQueue.length === 0 && !backoffSkipped && dirState.scanningDirMtimeMs >= 0) {
    dirState.dirMtimeMs = dirState.scanningDirMtimeMs;
  }

  return {
    dirState,
    isDraining: Boolean(dirState.dirScanEntries || dirState.unindexedQueue.length > 0),
    backoffSkipped
  };
}

function findDescendantIds(cascadeId, dirState) {
  if (!dirState) return [];
  const visited = new Set([cascadeId]);
  const queue = [];

  const selfNode = dirState.nodes.get(cascadeId);
  if (!selfNode || !selfNode.parentId) {
    const rootSet = dirState.byRoot.get(cascadeId);
    if (rootSet) {
      for (const id of rootSet) {
        if (id === cascadeId || visited.has(id)) continue;
        visited.add(id);
        queue.push(id);
      }
    }
  }

  const directSet = dirState.byParent.get(cascadeId);
  if (directSet) {
    for (const id of directSet) {
      if (id === cascadeId || visited.has(id)) continue;
      visited.add(id);
      queue.push(id);
    }
  }

  let qi = 0;
  while (qi < queue.length) {
    const curId = queue[qi++];
    const nextSet = dirState.byParent.get(curId);
    if (!nextSet) continue;
    for (const id of nextSet) {
      if (id === cascadeId || visited.has(id)) continue;
      visited.add(id);
      queue.push(id);
    }
  }

  queue.sort();
  return queue;
}

function getCompositeChildSnapshot(cascadeId, conversationsDir, parentSig = '') {
  if (!cascadeId || !UUID_RE.test(cascadeId) || !conversationsDir) {
    return {
      conversationsDir: '',
      descendantIds: [],
      childSigs: new Map(),
      isDraining: false,
      partialStale: false,
      sig: parentSig
    };
  }

  const { dirState, isDraining, backoffSkipped } = refreshLineageIndex(conversationsDir);
  const descendantIds = findDescendantIds(cascadeId, dirState);
  const childSigs = new Map();
  const childSigParts = [];
  let partialStale = Boolean(backoffSkipped);
  const unc = isUncPath(conversationsDir);
  const t0 = Date.now();

  if (unc && Date.now() < wslUncBackoffUntil) {
    partialStale = true;
    for (let i = 0; i < descendantIds.length; i++) {
      const cid = descendantIds[i];
      const prev = childMetricsCache.get(path.join(conversationsDir, `${cid}.db`))?.sig || '';
      childSigs.set(cid, prev || 'unc_deferred');
      childSigParts.push(`${cid}=${prev || '0:0|0:0'}`);
    }
  } else {
    let childStatCount = 0;
    for (let i = 0; i < descendantIds.length; i++) {
      const cid = descendantIds[i];
      if (unc && (Date.now() < wslUncBackoffUntil || (childStatCount > 0 && Date.now() - t0 >= 160))) {
        partialStale = true;
        const prev = childMetricsCache.get(path.join(conversationsDir, `${cid}.db`))?.sig || '';
        childSigs.set(cid, prev || 'unc_deferred');
        childSigParts.push(`${cid}=${prev || '0:0|0:0'}`);
        continue;
      }
      const tChildStat = Date.now();
      const statInfo = getDbStatByPath(path.join(conversationsDir, `${cid}.db`));
      childStatCount += 1;
      if (markUncSlowIfExceeded(unc, tChildStat, 800)) {
        partialStale = true;
      }
      childSigs.set(cid, statInfo ? statInfo.sig : 'missing');
      childSigParts.push(`${cid}=${statInfo ? statInfo.sig : '0:0|0:0'}`);
    }
  }

  const uncBackoffActive = Boolean(unc && Date.now() < wslUncBackoffUntil);
  return {
    conversationsDir,
    descendantIds,
    childSigs,
    isDraining: Boolean(isDraining),
    partialStale,
    uncBackoffActive,
    sig: `${parentSig}|children:${childSigParts.join(',')}${isDraining ? '|draining' : ''}${partialStale ? '|stale' : ''}`
  };
}

function loadChildScalarMetrics(childId, conversationsDir, knownStatSig = null, allowUncachedOpen = true) {
  if (knownStatSig === 'missing') return { exists: false };
  const dbPath = path.join(conversationsDir, `${childId}.db`);
  const cached = childMetricsCache.get(dbPath);
  if (knownStatSig === 'unc_deferred') {
    return { exists: true, deferred: true, staleMetrics: cached || null };
  }
  if (!knownStatSig && !allowUncachedOpen) {
    return cached ? { exists: true, deferred: true, staleMetrics: cached } : { exists: true, deferred: true, staleMetrics: null };
  }
  const sig = knownStatSig || getDbStatByPath(dbPath)?.sig || '';
  if (!sig) return { exists: false };

  if (cached && cached.sig === sig) {
    setChildMetricsCache(dbPath, cached);
    return { exists: true, fromCache: true, metrics: cached };
  }
  if (!allowUncachedOpen) {
    return { exists: true, deferred: true, staleMetrics: cached || null };
  }

  try {
    return withReadOnlyDb(dbPath, 20, (db) => {
      const rows = db.prepare('SELECT idx, data FROM gen_metadata ORDER BY idx ASC').all();
      let calls = 0;
      let totalIn = 0;
      let totalCache = 0;
      let totalOut = 0;
      let totalThink = 0;
      let totalResp = 0;
      for (let i = 0; i < rows.length; i++) {
        const p = parseGenMetadataRow(rows[i]);
        if (p.ctx > 0 || p.outTok > 0) {
          calls += 1;
          totalIn += p.inTok;
          totalCache += p.cacheRead;
          totalOut += p.outTok;
          totalThink += p.thinkTok;
          totalResp += p.respTok;
        }
      }
      const entry = {
        sig,
        hasData: calls > 0,
        calls,
        totalIn,
        totalCache,
        totalOut,
        totalThink,
        totalResp
      };
      setChildMetricsCache(dbPath, entry);
      return { exists: true, fromCache: false, metrics: entry };
    });
  } catch (err) {
    const msg = String(err?.message || '');
    if (
      /locked|busy/i.test(msg) ||
      (isUncPath(dbPath) && /malformed|disk i\/o|ebusy|eacces|enoent/i.test(msg))
    ) {
      return { exists: true, fromCache: false, transientError: true, staleMetrics: cached || null };
    }
    const emptyEntry = {
      sig,
      hasData: false,
      calls: 0,
      totalIn: 0,
      totalCache: 0,
      totalOut: 0,
      totalThink: 0,
      totalResp: 0
    };
    setChildMetricsCache(dbPath, emptyEntry);
    return { exists: true, fromCache: false, metrics: emptyEntry };
  }
}

function parseGenMetadataRow(r) {
  const top = parseProto(r.data);
  const chatRaw = top.get(1);
  const chat = chatRaw instanceof Uint8Array ? parseProto(chatRaw) : new Map();
  const usageRaw = chat.get(4);
  const usage = usageRaw instanceof Uint8Array ? parseProto(usageRaw) : new Map();
  const chatStartRaw = chat.get(9);
  const chatStart = chatStartRaw instanceof Uint8Array ? parseProto(chatStartRaw) : new Map();
  const ctxWinRaw = chatStart.get(10);
  const ctxWin = ctxWinRaw instanceof Uint8Array ? parseProto(ctxWinRaw) : new Map();
  const estCtx = ctxWin.get(1) || 0;
  const maxCtx = ctxWin.get(4) || 0;
  const ttftRaw = chat.get(11);
  const ttftMap = ttftRaw instanceof Uint8Array ? parseProto(ttftRaw) : new Map();
  const streamRaw = chat.get(12);
  const streamMap = streamRaw instanceof Uint8Array ? parseProto(streamRaw) : new Map();

  const inTok = usage.get(2) || 0;
  const outTok = usage.get(3) || 0;
  const cacheRead = usage.get(5) || 0;
  const apiProvider = usage.get(6) || 0;
  const thinkTok = usage.get(9) || 0;
  const respTok = usage.get(10) || 0;
  const slugRaw = chat.get(19);
  const slug = slugRaw instanceof Uint8Array ? textDecoder.decode(slugRaw) : '';
  const thinkUnreported =
    !usage.has(9) &&
    thinkTok === 0 &&
    (apiProvider === 26 || apiProvider === 31 || apiProvider === 32 || /^(?:claude|gpt)-/i.test(slug));
  const ttft = (ttftMap.get(1) || 0) + (ttftMap.get(2) || 0) / 1e9;
  const stream = (streamMap.get(1) || 0) + (streamMap.get(2) || 0) / 1e9;

  return {
    idx: r.idx,
    inTok,
    outTok,
    cacheRead,
    ctx: inTok + cacheRead,
    estCtx,
    maxCtx,
    thinkTok,
    respTok,
    thinkUnreported,
    ttft,
    stream,
    totDur: ttft + stream
  };
}

function formatContextCeiling(tokens) {
  if (tokens >= 1000000) {
    return `${Number((tokens / 1000000).toFixed(1))}M`;
  }
  return `${Math.round(tokens / 1000)}k`;
}

function parseConversationMetrics(cascadeId, endpointOrDir, precomputedState = null, precomputedChildSnap = null) {
  if (!DatabaseSync) return null;
  if (!cascadeId || !UUID_RE.test(cascadeId)) return null;
  const state = precomputedState || getDbState(cascadeId, endpointOrDir);
  if (!state || !state.dbPath || !state.sig) return { cascadeId, hasData: false, dbFound: false };
  const { dbPath, sig } = state;
  const conversationsDir = path.dirname(dbPath);
  const childSnap =
    precomputedChildSnap || getCompositeChildSnapshot(cascadeId, conversationsDir, state.rawSig || sig);
  const isEnMetrics = false;
  const compositeSig = `${childSnap?.sig || sig}|${isEnMetrics ? 'en' : 'zh'}`;

  const cached = metricsCache.get(dbPath);
  if (cached && cached.sig === compositeSig && !childSnap?.isDraining && !childSnap?.partialStale) {
    return cached.payload;
  }

  const uncParent = isUncPath(dbPath);
  if (uncParent && Date.now() < wslUncBackoffUntil) {
    const bestEffort = cached?.payload || lastBestEffortPayloadCache.get(dbPath) || null;
    if (bestEffort) {
      return {
        ...bestEffort,
        partialStale: true,
        uncBackoffActive: true
      };
    }
    return {
      cascadeId,
      transientError: true,
      uncBackoffActive: true,
      cachedPayload: null
    };
  }

  const tParentWallStart = Date.now();
  try {
    const parentDbRes = withReadOnlyDb(dbPath, 200, (db) => {
      const metaStat = db.prepare('SELECT COUNT(*) AS cnt, COALESCE(MAX(idx), -1) AS maxIdx FROM gen_metadata').get();
      const rowCount = metaStat?.cnt ?? 0;
      const maxIdx = metaStat?.maxIdx ?? -1;
      if (rowCount === 0 || maxIdx < 0) {
        return { empty: true };
      }

      // 利用 idx_steps_step_type 覆盖索引直接在 SQLite C 引擎内完成聚合计数，0 数组分配
      // 注意：gen_metadata.idx 与 steps.idx 属于两套独立递增坐标系，绝不可混用！
      const userStat = db
        .prepare('SELECT COUNT(*) AS cnt, COALESCE(MAX(idx), -1) AS lastIdx FROM steps WHERE step_type = 14')
        .get();
      const rawUserLastIdx = userStat?.lastIdx ?? -1;
      const rawUserStepsCount = userStat?.cnt ?? 0;
      let lastTurnStepIdx = rawUserLastIdx;
      let effectiveTurnsCount = rawUserStepsCount;
      let isSubagentWakeTurns = false;
      if (rawUserStepsCount === 0) {
        // 子 Agent 与 Swarm Worker 会话不含 step_type=14，改按外部消息唤醒边界切分轮次（合并连发 [Message] 并排除自身后台 /task- 与系统广播）
        isSubagentWakeTurns = true;
        const wakeStat = db
          .prepare(
            `SELECT COUNT(*) AS cnt, COALESCE(MAX(s.idx), -1) AS lastIdx
             FROM steps s
             WHERE s.step_type = 101
               AND instr(substr(s.step_payload, 1, 1024), CAST('[Message]' AS BLOB)) > 0
               AND instr(substr(s.step_payload, 1, 1024), CAST('/task-' AS BLOB)) = 0
               AND instr(substr(s.step_payload, 1, 1024), CAST('sender=system' AS BLOB)) = 0
               AND NOT EXISTS (
                 SELECT 1 FROM steps p
                 WHERE p.idx = s.idx - 1
                   AND p.step_type = 101
                   AND instr(substr(p.step_payload, 1, 1024), CAST('[Message]' AS BLOB)) > 0
               )`
          )
          .get();
        const wakeCnt = wakeStat?.cnt ?? 0;
        lastTurnStepIdx = wakeStat?.lastIdx ?? -1;
        effectiveTurnsCount = wakeCnt > 0 ? wakeCnt : 1;
      }
      const turnStat = db
        .prepare('SELECT COUNT(*) AS cnt FROM steps WHERE step_type = 15 AND idx > ?')
        .get(lastTurnStepIdx);
      const rawTurnSteps = turnStat?.cnt ?? 0;

      let inc = incrementalMetricsMap.get(dbPath);
      if (
        inc &&
        (rowCount < inc.rowCount ||
          maxIdx < inc.maxIdx ||
          effectiveTurnsCount < inc.userStepsCount ||
          lastTurnStepIdx < inc.lastUserStepIdx ||
          isSubagentWakeTurns !== Boolean(inc.isSubagentWakeTurns) ||
          (lastTurnStepIdx !== inc.lastUserStepIdx && effectiveTurnsCount <= inc.userStepsCount))
      ) {
        inc = null;
      }

      if (inc) {
        const startIdx = inc.maxIdx;
        const deltaRows = db.prepare('SELECT idx, data FROM gen_metadata WHERE idx >= ? ORDER BY idx ASC').all(startIdx);
        while (inc.items.length > 0 && inc.items[inc.items.length - 1].idx >= startIdx) {
          const popped = inc.items.pop();
          inc.totalIn -= popped.inTok;
          inc.totalCache -= popped.cacheRead;
          inc.totalOut -= popped.outTok;
          inc.totalThink -= popped.thinkTok;
          inc.totalResp -= popped.respTok;
        }
        while (inc.validItems.length > 0 && inc.validItems[inc.validItems.length - 1].idx >= startIdx) {
          inc.validItems.pop();
        }
        if (inc.items.length + deltaRows.length === rowCount) {
          for (let i = 0; i < deltaRows.length; i++) {
            const p = parseGenMetadataRow(deltaRows[i]);
            inc.items.push(p);
            inc.totalIn += p.inTok;
            inc.totalCache += p.cacheRead;
            inc.totalOut += p.outTok;
            inc.totalThink += p.thinkTok;
            inc.totalResp += p.respTok;
            if (p.ctx > 0 || p.outTok > 0) {
              inc.validItems.push(p);
            }
          }
          inc.rowCount = rowCount;
          inc.maxIdx = maxIdx;
          inc.userStepsCount = effectiveTurnsCount;
          inc.lastUserStepIdx = lastTurnStepIdx;
          inc.isSubagentWakeTurns = isSubagentWakeTurns;
        } else {
          inc = null;
        }
      }

      if (!inc) {
        const rows = db.prepare('SELECT idx, data FROM gen_metadata ORDER BY idx ASC').all();
        const items = [];
        const validItems = [];
        let totalIn = 0;
        let totalCache = 0;
        let totalOut = 0;
        let totalThink = 0;
        let totalResp = 0;
        for (let i = 0; i < rows.length; i++) {
          const p = parseGenMetadataRow(rows[i]);
          items.push(p);
          totalIn += p.inTok;
          totalCache += p.cacheRead;
          totalOut += p.outTok;
          totalThink += p.thinkTok;
          totalResp += p.respTok;
          if (p.ctx > 0 || p.outTok > 0) {
            validItems.push(p);
          }
        }
        inc = {
          rowCount: rows.length,
          maxIdx: rows.length > 0 ? rows[rows.length - 1].idx : -1,
          userStepsCount: effectiveTurnsCount,
          lastUserStepIdx: lastTurnStepIdx,
          isSubagentWakeTurns,
          items,
          validItems,
          totalIn,
          totalCache,
          totalOut,
          totalThink,
          totalResp
        };
      }

      return { empty: false, inc, userStepsCount: effectiveTurnsCount, isSubagentWakeTurns, rawTurnSteps };
    });

    if (parentDbRes.empty) {
      incrementalMetricsMap.delete(dbPath);
      const emptyPayload = {
        cascadeId,
        hasData: false,
        dbFound: true,
        sig: compositeSig,
        isDraining: Boolean(childSnap?.isDraining),
        partialStale: Boolean(childSnap?.partialStale)
      };
      if (!childSnap?.isDraining && !childSnap?.partialStale) {
        setMetricsCache(dbPath, { sig: compositeSig, payload: emptyPayload });
      }
      return emptyPayload;
    }

    const { inc, userStepsCount, isSubagentWakeTurns, rawTurnSteps } = parentDbRes;
    markUncSlowIfExceeded(uncParent, tParentWallStart, 1500);
    setIncrementalMetrics(dbPath, inc);

    const { validItems: valid, totalIn, totalCache, totalOut, totalThink, totalResp } = inc;
    if (valid.length === 0) {
      const emptyPayload = {
        cascadeId,
        hasData: false,
        dbFound: true,
        sig: compositeSig,
        isDraining: Boolean(childSnap?.isDraining),
        partialStale: Boolean(childSnap?.partialStale)
      };
      if (!childSnap?.isDraining && !childSnap?.partialStale) {
        setMetricsCache(dbPath, { sig: compositeSig, payload: emptyPayload });
      }
      return emptyPayload;
    }

    const descendantIds = childSnap?.descendantIds || [];
    const isDraining = Boolean(childSnap?.isDraining);
    let partialStale = Boolean(childSnap?.partialStale);
    let childCount = 0;
    let childCalls = 0;
    let childIn = 0;
    let childCache = 0;
    let childOut = 0;
    let childThink = 0;
    let childResp = 0;
    let childSqlOpens = 0;
    const tChildPerfStart = performance.now();
    const tChildWallStart = Date.now();
    const uncChildren = isUncPath(conversationsDir);

    const maxChildOpens = uncChildren ? LINEAGE_TICK_MAX_OPENS_UNC : LINEAGE_TICK_MAX_OPENS;

    for (let i = 0; i < descendantIds.length; i++) {
      const childId = descendantIds[i];
      if (childId === cascadeId) continue;

      const knownChildSig = childSnap.childSigs?.get(childId) || null;
      const uncSliceExhausted = uncChildren && childSqlOpens > 0 && Date.now() - tChildWallStart >= 180;
      const uncNowBlocked = uncChildren && (Date.now() < wslUncBackoffUntil || uncSliceExhausted);
      const allowUncachedOpen =
        !uncNowBlocked &&
        (childSqlOpens === 0 ||
          (childSqlOpens < maxChildOpens &&
            performance.now() - tChildPerfStart < (uncChildren ? 180 : LINEAGE_TICK_MAX_MS)));
      const tSingleChild = Date.now();
      const childRes = loadChildScalarMetrics(
        childId,
        conversationsDir,
        knownChildSig,
        allowUncachedOpen
      );
      if (!childRes.exists) continue;
      if (!childRes.fromCache && !childRes.deferred) {
        childSqlOpens += 1;
        markUncSlowIfExceeded(uncChildren, tSingleChild, 1500);
      }

      let cm = null;
      if (childRes.deferred || childRes.transientError) {
        partialStale = true;
        if (childRes.staleMetrics && childRes.staleMetrics.hasData) {
          cm = childRes.staleMetrics;
        } else {
          continue;
        }
      } else {
        cm = childRes.metrics;
      }

      if (!cm || !cm.hasData) continue;
      childCount += 1;
      childCalls += cm.calls;
      childIn += cm.totalIn;
      childCache += cm.totalCache;
      childOut += cm.totalOut;
      childThink += cm.totalThink;
      childResp += cm.totalResp;
    }

    // 统计最后一条用户提问之后的模型规划步数，并从有效调用末尾切片汇总，消除按位置对齐的错位风险
    const turnSlice = rawTurnSteps > 0 ? valid.slice(-rawTurnSteps) : [];
    const turnSteps = turnSlice.length;
    let turnIn = 0;
    let turnOut = 0;
    let turnThink = 0;
    let turnResp = 0;
    let turnDur = 0;
    let turnAllThinkUnreported = turnSlice.length > 0;
    for (let i = 0; i < turnSlice.length; i++) {
      turnIn += turnSlice[i].inTok;
      turnOut += turnSlice[i].outTok;
      turnThink += turnSlice[i].thinkTok;
      turnResp += turnSlice[i].respTok;
      turnDur += turnSlice[i].totDur;
      if (!turnSlice[i].thinkUnreported || turnSlice[i].thinkTok > 0) {
        turnAllThinkUnreported = false;
      }
    }
    let sessionAllThinkUnreported = totalThink === 0 && valid.length > 0;
    if (sessionAllThinkUnreported) {
      for (let i = 0; i < valid.length; i++) {
        if (!valid[i].thinkUnreported) {
          sessionAllThinkUnreported = false;
          break;
        }
      }
    }

    const last = valid[valid.length - 1];
    const fallbackContextLimit = activeConfig.contextLimit || 256000;
    const contextLimitTokens =
      activeConfig.contextLimitOverride > 0
        ? activeConfig.contextLimitOverride
        : last.maxCtx > 0
          ? last.maxCtx
          : fallbackContextLimit;
    const limitStr = formatContextCeiling(contextLimitTokens);

    const rawStreamTps = last.stream >= 0.5 ? last.outTok / last.stream : 0;
    const e2eTps = last.totDur > 0 ? last.outTok / last.totDur : 0;
    const streamRatio = last.totDur > 0 ? last.stream / last.totDur : 0;
    const useStream =
      rawStreamTps > 0 &&
      rawStreamTps <= 600 &&
      (streamRatio >= 0.15 || (last.stream >= 2.0 && rawStreamTps <= 250));
    const displayTps = useStream ? rawStreamTps : e2eTps;
    // 统一以真实计费上下文 last.ctx 计算胶囊水位与压缩预警（实证 61 次压缩前夕 last.ctx 落在 92%~100%），消除双数不一致
    const ctxPct = Math.round((last.ctx / contextLimitTokens) * 100);
    const ctxClass = ctxPct >= 90 ? 'ag-ctx-crit' : ctxPct >= 75 ? 'ag-ctx-warn' : 'ag-ctx-ok';
    const lastCacheRate = last.ctx > 0 ? ((last.cacheRead / last.ctx) * 100).toFixed(1) : '0.0';
    const sessionCacheRate = totalIn + totalCache > 0 ? ((totalCache / (totalIn + totalCache)) * 100).toFixed(1) : '0.0';
    const remainCtx = Math.max(0, contextLimitTokens - last.ctx);

    const zhWarnActive =
      !isEnMetrics &&
      process.platform === 'darwin' &&
      (zhTitleStatus.state === 'tcc_blocked' || zhTitleStatus.state === 'stale_inode');
    const zhWarnInlineHtml = zhWarnActive
      ? `<span class="ag-sep">·</span><span class="ag-zh-warn-dot" title="${escapeHtmlSafe(zhTitleStatus.label)}">●</span>`
      : '';
    const subSyncing = isDraining || partialStale;
    const zhCmdEsc = zhWarnActive && zhTitleStatus.cmd ? escapeHtmlSafe(zhTitleStatus.cmd) : '';
    const zhCmdRowHtml = zhCmdEsc
      ? `<div class="ag-tt-warn-cmd-row"><code class="ag-tt-warn-cmd">${zhCmdEsc}</code><button type="button" class="ag-tt-copy-btn" data-ag-copy-cmd="${zhCmdEsc}">复制命令</button></div>`
      : '';
    const zhWarnRowHtml = zhWarnActive
      ? `<div class="ag-tt-warn"><div class="ag-tt-warn-hdr"><span class="ag-tt-warn-lbl">⚠ ${escapeHtmlSafe(zhTitleStatus.label)}</span></div><span class="ag-tt-warn-val">${escapeHtmlSafe(zhTitleStatus.detail)}</span>${zhCmdRowHtml}</div>`
      : '';

    const isFullMetrics = activeConfig.metricsMode === 'full';
    const turnsUnitEn = isSubagentWakeTurns ? (userStepsCount === 1 ? 'wake' : 'wakes') : (userStepsCount === 1 ? 'turn' : 'turns');
    const turnsUnitZh = isSubagentWakeTurns ? '次唤醒' : '轮提问';
    let inlineHtml = '';
    let tooltipHtml = '';
    let ringTooltipHtml = '';

    if (isFullMetrics) {
      const subInlineHtml =
        childCount > 0 ? `<span class="ag-sep">·</span><span class="ag-sub-badge">+${childCount} sub</span>` : '';
      inlineHtml = [
        `<span>${Math.round(displayTps)} tok/s</span>`,
        `<span class="ag-sep">·</span>`,
        `<span>${useStream ? 'TTFT' : 'Hold'} ${last.ttft.toFixed(1)}s</span>`,
        `<span class="ag-sep">·</span>`,
        `<span>Ctx ${fmtTok(last.ctx)}/${limitStr} <span class="${ctxClass}">(${ctxPct}%)</span></span>`,
        `<span class="ag-sep">·</span>`,
        `<span>Out ${fmtTok(last.outTok)}</span>`,
        subInlineHtml,
        zhWarnInlineHtml
      ].join('');

      const turnOutDetailEn = turnAllThinkUnreported
        ? `Out ${fmtNum(turnOut)} (Think+Resp merged)`
        : `Out ${fmtNum(turnOut)} (Think ${fmtNum(turnThink)} + Resp ${fmtNum(turnResp)})`;
      const turnOutDetailZh = turnAllThinkUnreported
        ? `输出 ${fmtNum(turnOut)} (含思考链)`
        : `输出 ${fmtNum(turnOut)} (思考 ${fmtNum(turnThink)} + 响应 ${fmtNum(turnResp)})`;
      const turnRowHtml =
        turnSteps > 1
          ? isEnMetrics
            ? `<div class="ag-tt-row"><span class="ag-tt-lbl">Turn Total (${turnSteps} steps)</span><span class="ag-tt-val">${turnOutDetailEn} | ${turnDur.toFixed(1)}s</span></div>`
            : `<div class="ag-tt-row"><span class="ag-tt-lbl">本轮合计 (${turnSteps}步)</span><span class="ag-tt-val">${turnOutDetailZh} | 耗时 ${turnDur.toFixed(1)}s</span></div>`
          : '';
      const combinedOut = totalOut + childOut;
      const subRowHtml =
        childCount > 0
          ? isEnMetrics
            ? `<div class="ag-tt-row"><span class="ag-tt-lbl">Subagents (${childCount}${subSyncing ? ' · syncing' : ''})</span><span class="ag-tt-val">${childCalls} calls · New ${fmtTok(childIn)} + Cache ${fmtTok(childCache)} · Out ${fmtTok(childOut)}</span></div>`
            : `<div class="ag-tt-row"><span class="ag-tt-lbl">子 Agent (${childCount}${subSyncing ? ' · 同步中' : ''})</span><span class="ag-tt-val">${childCalls} 次 · 新增 ${fmtTok(childIn)} + 缓存 ${fmtTok(childCache)} · 输出 ${fmtTok(childOut)}</span></div>`
          : descendantIds.length > 0 && subSyncing
            ? isEnMetrics
              ? `<div class="ag-tt-row"><span class="ag-tt-lbl">Subagents (syncing)</span><span class="ag-tt-val">Indexing ${descendantIds.length} sub-sessions…</span></div>`
              : `<div class="ag-tt-row"><span class="ag-tt-lbl">子 Agent (同步中)</span><span class="ag-tt-val">正在索引 ${descendantIds.length} 个子会话…</span></div>`
            : '';
      const outputRowHtml =
        childCount > 0
          ? isEnMetrics
            ? `<div class="ag-tt-row"><span class="ag-tt-lbl">Total Output</span><span class="ag-tt-val">Total ${fmtTok(combinedOut)} (Main ${fmtTok(totalOut)} + Sub ${fmtTok(childOut)})</span></div>`
            : `<div class="ag-tt-row"><span class="ag-tt-lbl">累计输出量</span><span class="ag-tt-val">总计 ${fmtTok(combinedOut)} (主 ${fmtTok(totalOut)} + 子 ${fmtTok(childOut)})</span></div>`
          : sessionAllThinkUnreported
            ? isEnMetrics
              ? `<div class="ag-tt-row"><span class="ag-tt-lbl">Total Output</span><span class="ag-tt-val">Total ${fmtTok(totalOut)} (Think+Resp merged)</span></div>`
              : `<div class="ag-tt-row"><span class="ag-tt-lbl">累计输出量</span><span class="ag-tt-val">总计 ${fmtTok(totalOut)} (接口合并计入思考链)</span></div>`
            : isEnMetrics
              ? `<div class="ag-tt-row"><span class="ag-tt-lbl">Total Output</span><span class="ag-tt-val">Total ${fmtTok(totalOut)} (Think ${fmtTok(totalThink)} + Resp ${fmtTok(totalResp)})</span></div>`
              : `<div class="ag-tt-row"><span class="ag-tt-lbl">累计输出量</span><span class="ag-tt-val">总计 ${fmtTok(totalOut)} (思考链 ${fmtTok(totalThink)} + 正文/工具 ${fmtTok(totalResp)})</span></div>`;
      const stepOutValEn = last.thinkUnreported
        ? `${fmtNum(last.outTok)} (Think+Resp merged)`
        : `${fmtNum(last.outTok)} (Think ${fmtNum(last.thinkTok)} + Resp ${fmtNum(last.respTok)})`;
      const stepOutValZh = last.thinkUnreported
        ? `${fmtNum(last.outTok)} (接口合并计入思考链)`
        : `${fmtNum(last.outTok)} (思考链 ${fmtNum(last.thinkTok)} + 正文/工具 ${fmtNum(last.respTok)})`;

      tooltipHtml = isEnMetrics
        ? [
            `<div class="ag-tt-hdr">Latest Call (Gen #${last.idx + 1})</div>`,
            `<div class="ag-tt-row"><span class="ag-tt-lbl">Throughput</span><span class="ag-tt-val">${useStream ? `Stream ${rawStreamTps.toFixed(1)} tok/s | ` : ''}E2E ${e2eTps.toFixed(1)} tok/s</span></div>`,
            `<div class="ag-tt-row"><span class="ag-tt-lbl">Latency</span><span class="ag-tt-val">${useStream ? `TTFT ${last.ttft.toFixed(2)}s | Stream ${last.stream.toFixed(2)}s | Total ${last.totDur.toFixed(2)}s` : `Wait ${last.ttft.toFixed(2)}s | Flush ${last.stream.toFixed(2)}s | Total ${last.totDur.toFixed(2)}s`}</span></div>`,
            `<div class="ag-tt-row"><span class="ag-tt-lbl">Context</span><span class="ag-tt-val">${fmtNum(last.ctx)} (New ${fmtNum(last.inTok)} + Cache ${fmtNum(last.cacheRead)}, ${lastCacheRate}%)</span></div>`,
            `<div class="ag-tt-row"><span class="ag-tt-lbl">Step Output</span><span class="ag-tt-val">${stepOutValEn}</span></div>`,
            turnRowHtml,
            `<div class="ag-tt-hdr ag-tt-sec">Session Total (${userStepsCount} ${turnsUnitEn} / ${valid.length} calls)</div>`,
            `<div class="ag-tt-row"><span class="ag-tt-lbl">Compaction</span><span class="ag-tt-val">${fmtTok(last.ctx)} / ${limitStr} (${ctxPct}%) · ${fmtTok(remainCtx)} left</span></div>`,
            `<div class="ag-tt-row"><span class="ag-tt-lbl">Total Input</span><span class="ag-tt-val">New ${fmtTok(totalIn)} + Cache ${fmtTok(totalCache)} (${sessionCacheRate}% hit)</span></div>`,
            subRowHtml,
            outputRowHtml
          ].join('')
        : [
            `<div class="ag-tt-hdr">本轮最新调用 (Gen #${last.idx + 1})</div>`,
            `<div class="ag-tt-row"><span class="ag-tt-lbl">生成速度</span><span class="ag-tt-val">${useStream ? `流式 ${rawStreamTps.toFixed(1)} tok/s | ` : ''}端到端（含等待） ${e2eTps.toFixed(1)} tok/s</span></div>`,
            `<div class="ag-tt-row"><span class="ag-tt-lbl">响应耗时</span><span class="ag-tt-val">${useStream ? `TTFT ${last.ttft.toFixed(2)}s | 流式 ${last.stream.toFixed(2)}s | 总计 ${last.totDur.toFixed(2)}s` : `等待 ${last.ttft.toFixed(2)}s | 刷出 ${last.stream.toFixed(2)}s | 总计 ${last.totDur.toFixed(2)}s`}</span></div>`,
            `<div class="ag-tt-row"><span class="ag-tt-lbl">当前上下文</span><span class="ag-tt-val">${fmtNum(last.ctx)} (新增 ${fmtNum(last.inTok)} + 缓存 ${fmtNum(last.cacheRead)}, ${lastCacheRate}%)</span></div>`,
            `<div class="ag-tt-row"><span class="ag-tt-lbl">本步输出量</span><span class="ag-tt-val">${stepOutValZh}</span></div>`,
            turnRowHtml,
            `<div class="ag-tt-hdr ag-tt-sec">当前会话累计 (${userStepsCount} ${turnsUnitZh} / ${valid.length} 次有效调用)</div>`,
            `<div class="ag-tt-row"><span class="ag-tt-lbl">压缩水位线</span><span class="ag-tt-val">${fmtTok(last.ctx)} / ${limitStr} (${ctxPct}%) · 距压缩余 ${fmtTok(remainCtx)}</span></div>`,
            `<div class="ag-tt-row"><span class="ag-tt-lbl">累计输入量</span><span class="ag-tt-val">新增 ${fmtTok(totalIn)} + 缓存读取 ${fmtTok(totalCache)} (命中率 ${sessionCacheRate}%)</span></div>`,
            subRowHtml,
            outputRowHtml,
            zhWarnRowHtml
          ].join('');
      ringTooltipHtml = tooltipHtml;
    } else {
      const clampedPct = Math.max(0, Math.min(100, ctxPct));
      const ringVisualPct = last.ctx > 0 && clampedPct < 5 ? 5 : clampedPct;
      const ringCircum = 36.44;
      const ringOffset = (ringCircum * (1 - ringVisualPct / 100)).toFixed(2);
      const ringSvg = `<svg class="ag-ctx-ring ${ctxClass}" width="13" height="13" viewBox="0 0 16 16" aria-hidden="true"><circle class="ag-ctx-ring-track" cx="8" cy="8" r="5.8" fill="none" stroke-width="2.1"/><circle class="ag-ctx-ring-fill" cx="8" cy="8" r="5.8" fill="none" stroke-width="2.1" stroke-linecap="round" stroke-dasharray="${ringCircum}" stroke-dashoffset="${ringOffset}" transform="rotate(-90 8 8)"/></svg>`;

      inlineHtml = [
        ringSvg,
        `<span class="ag-ring-after">${Math.round(displayTps)} tok/s</span>`,
        `<span class="ag-sep">·</span>`,
        `<span>${useStream ? 'TTFT' : 'Hold'} ${last.ttft.toFixed(1)}s</span>`,
        zhWarnInlineHtml
      ].join('');

      const turnDisplayNum = userStepsCount > 0 ? userStepsCount : last.idx + 1;
      const effectiveTurnSteps = turnSteps > 0 ? turnSteps : 1;
      const effectiveTurnDur = turnSteps > 0 ? turnDur : last.totDur;
      const turnDurStr = effectiveTurnDur >= 10 ? `${Math.round(effectiveTurnDur)}s` : `${effectiveTurnDur.toFixed(1)}s`;

      const effectiveTurnIn = turnSteps > 0 ? turnIn : last.inTok;
      const effectiveTurnOut = turnSteps > 0 ? turnOut : last.outTok;
      const effectiveTurnThink = turnSteps > 0 ? turnThink : last.thinkTok;
      const effectiveTurnResp = turnSteps > 0 ? turnResp : last.respTok;
      const effectiveThinkUnreported = turnSteps > 0 ? turnAllThinkUnreported : Boolean(last.thinkUnreported);
      const splitSum = (effectiveTurnThink || 0) + (effectiveTurnResp || 0);
      const thinkRatioPct = splitSum > 0 ? Math.round(((effectiveTurnThink || 0) / splitSum) * 100) : 0;
      const respRatioPct = 100 - thinkRatioPct;

      const resolveCacheTier = (rateVal) =>
        rateVal >= 95 ? 'good' : rateVal >= 90 ? 'fair' : rateVal >= 50 ? 'low' : 'bad';
      const lastCacheTier = resolveCacheTier(Number(lastCacheRate) || 0);
      const sessionCacheTier = resolveCacheTier(Number(sessionCacheRate) || 0);
      const ctxVolTier = last.ctx > 400000 ? 'bad' : last.ctx >= 200000 ? 'fair' : 'good';

      const compactSplitRowEn = effectiveThinkUnreported
        ? `<div class="ag-tt-row ag-tt-row-merged"><span class="ag-tt-lbl">Output</span><span class="ag-tt-val">${fmtTok(effectiveTurnOut)} <span class="ag-tt-lbl">(Think+Resp merged)</span></span></div>`
        : `<div class="ag-tt-row ag-tt-row-merged"><span class="ag-tt-lbl">Output Split</span><span class="ag-tt-split-group"><span class="ag-tt-split-ratio ag-tt-think-lbl">Think ${thinkRatioPct}%</span><span class="ag-tt-split-track"><span class="ag-tt-split-think" style="width:${thinkRatioPct}%"></span><span class="ag-tt-split-resp" style="width:${respRatioPct}%"></span></span><span class="ag-tt-split-ratio ag-tt-resp-lbl">Resp ${respRatioPct}%</span></span></div>`;
      const compactSplitRowZh = effectiveThinkUnreported
        ? `<div class="ag-tt-row ag-tt-row-merged"><span class="ag-tt-lbl">本轮输出</span><span class="ag-tt-val">${fmtTok(effectiveTurnOut)} <span class="ag-tt-lbl">(接口合并计入思考链)</span></span></div>`
        : `<div class="ag-tt-row ag-tt-row-merged"><span class="ag-tt-lbl">输出比例</span><span class="ag-tt-split-group"><span class="ag-tt-split-ratio ag-tt-think-lbl">思考链 ${thinkRatioPct}%</span><span class="ag-tt-split-track"><span class="ag-tt-split-think" style="width:${thinkRatioPct}%"></span><span class="ag-tt-split-resp" style="width:${respRatioPct}%"></span></span><span class="ag-tt-split-ratio ag-tt-resp-lbl">正文/工具 ${respRatioPct}%</span></span></div>`;
      const turnHdrLabelEn = isSubagentWakeTurns ? `Wake #${turnDisplayNum}` : `Turn #${turnDisplayNum}`;
      const turnHdrLabelZh = isSubagentWakeTurns ? `第${turnDisplayNum}次唤醒` : `第${turnDisplayNum}轮`;

      tooltipHtml = isEnMetrics
        ? [
            `<div class="ag-tt-hdr"><span>Current Turn</span><span class="ag-tt-hdr-meta">${turnHdrLabelEn} · ${effectiveTurnSteps} ${effectiveTurnSteps === 1 ? 'step' : 'steps'} · ${turnDurStr}</span></div>`,
            `<div class="ag-tt-row"><span class="ag-tt-lbl">Throughput</span><span class="ag-tt-val">${useStream ? `Stream ${rawStreamTps.toFixed(1)} tok/s | ` : ''}E2E ${e2eTps.toFixed(1)} tok/s</span></div>`,
            `<div class="ag-tt-row"><span class="ag-tt-lbl">Latency</span><span class="ag-tt-val">${useStream ? `TTFT ${last.ttft.toFixed(2)}s | Stream ${last.stream.toFixed(2)}s | Total ${last.totDur.toFixed(2)}s` : `Wait ${last.ttft.toFixed(2)}s | Flush ${last.stream.toFixed(2)}s | Total ${last.totDur.toFixed(2)}s`}</span></div>`,
            `<div class="ag-tt-row ag-tt-row-merged"><span class="ag-tt-lbl">Net Input</span><span class="ag-tt-compact-right"><span class="ag-tt-val">+${fmtTok(effectiveTurnIn)}</span><span class="ag-tt-cache-tag ag-cache-${lastCacheTier}">Cache ${lastCacheRate}%</span></span></div>`,
            compactSplitRowEn,
            `<div class="ag-tt-hdr ag-tt-sec"><span>Session Total</span><span class="ag-tt-hdr-meta">${userStepsCount} ${turnsUnitEn} / ${valid.length} calls</span></div>`,
            `<div class="ag-tt-row ag-tt-row-merged"><span class="ag-tt-bar-group"><span class="ag-tt-ctx-bar"><span class="ag-tt-ctx-fill ${ctxClass}" style="width:${clampedPct}%"></span></span><span class="ag-tt-bar-lbl ag-tt-num-${ctxVolTier}">${fmtTok(last.ctx)}/${limitStr} (${ctxPct}%)</span></span><span class="ag-tt-nowrap"><span class="ag-tt-lbl">Avg Cache </span><span class="ag-tt-val ag-tt-num-${sessionCacheTier}">${sessionCacheRate}%</span></span></div>`
          ].join('')
        : [
            `<div class="ag-tt-hdr"><span>当前轮次</span><span class="ag-tt-hdr-meta">${turnHdrLabelZh} 总${effectiveTurnSteps}步 共耗时${turnDurStr}</span></div>`,
            `<div class="ag-tt-row"><span class="ag-tt-lbl">生成速度</span><span class="ag-tt-val">${useStream ? `流式 ${rawStreamTps.toFixed(1)} tok/s | ` : ''}端到端 ${e2eTps.toFixed(1)} tok/s</span></div>`,
            `<div class="ag-tt-row"><span class="ag-tt-lbl">响应耗时</span><span class="ag-tt-val">${useStream ? `TTFT ${last.ttft.toFixed(2)}s | 流式 ${last.stream.toFixed(2)}s | 总计 ${last.totDur.toFixed(2)}s` : `等待 ${last.ttft.toFixed(2)}s | 刷出 ${last.stream.toFixed(2)}s | 总计 ${last.totDur.toFixed(2)}s`}</span></div>`,
            `<div class="ag-tt-row ag-tt-row-merged"><span class="ag-tt-lbl">本轮净增</span><span class="ag-tt-compact-right"><span class="ag-tt-val">+${fmtTok(effectiveTurnIn)}</span><span class="ag-tt-cache-tag ag-cache-${lastCacheTier}">缓存率 ${lastCacheRate}%</span></span></div>`,
            compactSplitRowZh,
            `<div class="ag-tt-hdr ag-tt-sec"><span>会话总计</span><span class="ag-tt-hdr-meta">${userStepsCount} ${turnsUnitZh} / ${valid.length} 次调用</span></div>`,
            `<div class="ag-tt-row ag-tt-row-merged"><span class="ag-tt-bar-group"><span class="ag-tt-ctx-bar"><span class="ag-tt-ctx-fill ${ctxClass}" style="width:${clampedPct}%"></span></span><span class="ag-tt-bar-lbl ag-tt-num-${ctxVolTier}">${fmtTok(last.ctx)}/${limitStr} (${ctxPct}%)</span></span><span class="ag-tt-nowrap"><span class="ag-tt-lbl">全轮次平均缓存 </span><span class="ag-tt-val ag-tt-num-${sessionCacheTier}">${sessionCacheRate}%</span></span></div>`,
            zhWarnRowHtml
          ].join('');

      const ringSplitRowEn = effectiveThinkUnreported
        ? `<div class="ag-tt-row"><span class="ag-tt-lbl">Output</span><span class="ag-tt-val">${fmtTok(effectiveTurnOut)} <span class="ag-tt-muted-note">(Think+Resp merged)</span></span></div>`
        : `<div class="ag-tt-ring-split-block"><div class="ag-tt-row"><span class="ag-tt-lbl">Output Split</span><span class="ag-tt-val ag-tt-muted-note">Think ${thinkRatioPct}% · Resp ${respRatioPct}%</span></div><div class="ag-tt-ring-split-track"><span class="ag-tt-ring-split-think" style="width:${thinkRatioPct}%"></span><span class="ag-tt-ring-split-resp" style="width:${respRatioPct}%"></span></div></div>`;
      const ringSplitRowZh = effectiveThinkUnreported
        ? `<div class="ag-tt-row"><span class="ag-tt-lbl">本轮输出</span><span class="ag-tt-val">${fmtTok(effectiveTurnOut)} <span class="ag-tt-muted-note">(接口合并计入思考链)</span></span></div>`
        : `<div class="ag-tt-ring-split-block"><div class="ag-tt-row"><span class="ag-tt-lbl">输出比例</span><span class="ag-tt-val ag-tt-muted-note">思考链 ${thinkRatioPct}% · 正文/工具 ${respRatioPct}%</span></div><div class="ag-tt-ring-split-track"><span class="ag-tt-ring-split-think" style="width:${thinkRatioPct}%"></span><span class="ag-tt-ring-split-resp" style="width:${respRatioPct}%"></span></div></div>`;

      ringTooltipHtml = isEnMetrics
        ? [
            `<div class="ag-tt-hdr"><span>Turn & Session</span><span class="ag-tt-hdr-meta">${turnHdrLabelEn} (${effectiveTurnSteps} ${effectiveTurnSteps === 1 ? 'step' : 'steps'} / ${turnDurStr}) · ${valid.length} calls</span></div>`,
            `<div class="ag-tt-row"><span class="ag-tt-lbl">Throughput</span><span class="ag-tt-val">${useStream ? `Stream ${rawStreamTps.toFixed(1)} tok/s · ` : ''}E2E ${e2eTps.toFixed(1)} tok/s</span></div>`,
            `<div class="ag-tt-row"><span class="ag-tt-lbl">Latency</span><span class="ag-tt-val">${useStream ? `TTFT ${last.ttft.toFixed(2)}s · Stream ${last.stream.toFixed(2)}s · Total ${last.totDur.toFixed(2)}s` : `Wait ${last.ttft.toFixed(2)}s · Flush ${last.stream.toFixed(2)}s · Total ${last.totDur.toFixed(2)}s`}</span></div>`,
            `<div class="ag-tt-row"><span class="ag-tt-lbl">Net Input</span><span class="ag-tt-val">+${fmtTok(effectiveTurnIn)}</span></div>`,
            `<div class="ag-tt-row"><span class="ag-tt-lbl">Cache Hit</span><span class="ag-tt-val">Turn <span class="${lastCacheTier === 'bad' ? 'ag-tt-crit-txt' : ''}">${lastCacheRate}%</span><span class="ag-tt-sep"> · </span>Avg <span class="${sessionCacheTier === 'bad' ? 'ag-tt-crit-txt' : ''}">${sessionCacheRate}%</span></span></div>`,
            ringSplitRowEn
          ].join('')
        : [
            `<div class="ag-tt-hdr"><span>本轮与会话</span><span class="ag-tt-hdr-meta">${turnHdrLabelZh} (${effectiveTurnSteps}步 / ${turnDurStr}) · 总 ${valid.length} 次</span></div>`,
            `<div class="ag-tt-row"><span class="ag-tt-lbl">生成速度</span><span class="ag-tt-val">${useStream ? `流式 ${rawStreamTps.toFixed(1)} tok/s · ` : ''}端到端 ${e2eTps.toFixed(1)} tok/s</span></div>`,
            `<div class="ag-tt-row"><span class="ag-tt-lbl">响应耗时</span><span class="ag-tt-val">${useStream ? `TTFT ${last.ttft.toFixed(2)}s · 流式 ${last.stream.toFixed(2)}s · 总计 ${last.totDur.toFixed(2)}s` : `等待 ${last.ttft.toFixed(2)}s · 刷出 ${last.stream.toFixed(2)}s · 总计 ${last.totDur.toFixed(2)}s`}</span></div>`,
            `<div class="ag-tt-row"><span class="ag-tt-lbl">本轮净增</span><span class="ag-tt-val">+${fmtTok(effectiveTurnIn)}</span></div>`,
            `<div class="ag-tt-row"><span class="ag-tt-lbl">缓存命中</span><span class="ag-tt-val">本轮 <span class="${lastCacheTier === 'bad' ? 'ag-tt-crit-txt' : ''}">${lastCacheRate}%</span><span class="ag-tt-sep"> · </span>全轮均 <span class="${sessionCacheTier === 'bad' ? 'ag-tt-crit-txt' : ''}">${sessionCacheRate}%</span></span></div>`,
            ringSplitRowZh,
            zhWarnRowHtml
          ].join('');
    }

    const uncBackoffActive = Boolean(
      childSnap?.uncBackoffActive || (uncParent && Date.now() < wslUncBackoffUntil)
    );
    const payload = {
      cascadeId,
      hasData: true,
      dbFound: true,
      sig: compositeSig,
      isDraining,
      partialStale,
      uncBackoffActive,
      contextFraction: Math.max(0, Math.min(1, Number(ctxPct || 0) / 100)),
      inlineHtml,
      tooltipHtml,
      ringTooltipHtml
    };
    setBoundedMap(lastBestEffortPayloadCache, dbPath, payload, 64);
    if (!isDraining && !partialStale) {
      setMetricsCache(dbPath, { sig: compositeSig, payload });
    }
    return payload;
  } catch {
    // 若遇 SQLITE_BUSY 等瞬态锁竞争，标记 transientError 使得上层不锁死 lastPushedHash，下一轮自动重试
    return {
      cascadeId,
      transientError: true,
      cachedPayload: cached?.payload || null
    };
  }
}

// ============================================================================
// 4.5 SQLite 全量增量 Token 统计分析（系统设置弹窗「Token 统计」Tab）
// ============================================================================

const TA_MEM_FILE_RE = /(?:^|[\\/])MEMORY\.md$|[\\/]\.gemini[\\/]antigravity[\\/]knowledge[\\/]|[\\/]memories[\\/]/i;
const TA_SLUG_LABELS = {
  'gemini-pro-orchestrator': 'Orchestrator (Carbon)',
  'gemini-pro-orchestrator-neon': 'Orchestrator (Neon)',
  'gemini-pro-orchestrator-g1-pro': 'Orchestrator (Argon)',
  'gemini-pro-orchestrator-argon': 'Orchestrator (Argon)',
  'gemini-pro-orchestrator-carbon': 'Orchestrator (Carbon)',
  'gemini-flash-worker-agy': 'Gemini 4 Hydrogen (Orchestrator)',
  'gemini-4-hydrogen': 'Gemini 4 Hydrogen',
  'gemini-4-hydrogen-low': 'Gemini 4 Hydrogen (Low)',
  'gemini-4-hydrogen-medium': 'Gemini 4 Hydrogen (Medium)',
  'gemini-4-hydrogen-high': 'Gemini 4 Hydrogen (High)',
  'gemini-4-hydrogen-xhigh': 'Gemini 4 Hydrogen (Extra High)',
  'gemini-4-hydrogen-sonar': 'Gemini 4 Hydrogen (Sonar)',
  'gemini-4-hydrogen-tiered-high': 'Gemini 4 Hydrogen (High)',
  'gemini-4-hydrogen-tiered-xhigh': 'Gemini 4 Hydrogen (Extra High)',
  'gemini-4-argon': 'Gemini 4 Argon',
  'gemini-4-argon-b': 'Gemini 4 Argon (High)',
  'gemini-4-argon-low': 'Gemini 4 Argon (Low)',
  'gemini-4-argon-medium': 'Gemini 4 Argon (Medium)',
  'gemini-4-argon-high': 'Gemini 4 Argon (High)',
  'gemini-4-argon-trial': 'Gemini 4 Argon',
  'gemini-4-carbon': 'Gemini 4 Carbon',
  'gemini-4-carbon-low': 'Gemini 4 Carbon (Low)',
  'gemini-4-carbon-medium': 'Gemini 4 Carbon (Medium)',
  'gemini-4-carbon-high': 'Gemini 4 Carbon (High)',
  'gemini-4-neon': 'Gemini 4 Neon',
  'gemini-4-neon-low': 'Gemini 4 Neon (Low)',
  'gemini-4-neon-medium': 'Gemini 4 Neon (Medium)',
  'gemini-4-neon-high': 'Gemini 4 Neon (High)',
  'gemini-4-neon-xhigh': 'Gemini 4 Neon (XHigh)',
  'gemini-3.8-flash': 'Gemini 3.8 Flash',
  'gemini-3.8-flash-n': 'Gemini 3.8 Flash',
  'gemini-3.8-flash-low': 'Gemini 3.8 Flash (Low)',
  'gemini-3.8-flash-medium': 'Gemini 3.8 Flash (Medium)',
  'gemini-3.8-flash-high': 'Gemini 3.8 Flash (High)',
  'gemini-3.8-flash-tiered': 'Gemini 3.8 Flash',
  'gemini-3.7-flash': 'Gemini 3.7 Flash',
  'gemini-3.5-flash': 'Gemini 3.5 Flash',
  'gemini-3.5-flash-lite': 'Gemini 3.5 Flash Lite',
  'gemini-3-pro': 'Gemini 3 Pro',
  'gemini-2.5-pro': 'Gemini 2.5 Pro',
  'claude-sonnet-4-6': 'Claude Sonnet 4.6',
  'claude-sonnet-5-5': 'Claude Sonnet 5.5',
  'claude-sonnet-5-5-low': 'Claude Sonnet 5.5 (Low)',
  'claude-sonnet-5-5-medium': 'Claude Sonnet 5.5 (Medium)',
  'claude-sonnet-5-5-high': 'Claude Sonnet 5.5 (High)',
  'claude-opus-4-6': 'Claude Opus 4.6',
  'claude-opus-4-6-thinking': 'Claude Opus 4.6 (Thinking)',
  'claude-opus-5-5': 'Claude Opus 5.5',
  'claude-opus-5-5-low': 'Claude Opus 5.5 (Low)',
  'claude-opus-5-5-medium': 'Claude Opus 5.5 (Medium)',
  'claude-opus-5-5-high': 'Claude Opus 5.5 (High)',
  'claude-opus-5-5-max': 'Claude Opus 5.5 (Max)',
  'gpt-oss-120b-medium': 'GPT-OSS 120B (Medium)',
  'gpt-oss-120b-maas': 'GPT-OSS 120B',
  'gpt-oss-20b-maas': 'GPT-OSS 20B'
};

const TA_CACHE_SCHEMA_REV = 5;
const TA_CACHE_FILE = path.join(CACHE_DIR, 'token-analytics-index.json');
const TA_CACHE_SALT = crypto
  .createHash('sha1')
  .update(
    JSON.stringify({
      v: BASE_VERSION,
      rev: TA_CACHE_SCHEMA_REV,
      slugs: TA_SLUG_LABELS,
      memRe: TA_MEM_FILE_RE.source
    })
  )
  .digest('hex')
  .slice(0, 16);

const taParseProtoAll = parseProtoAll;

function taParsePackedVarints(buf) {
  const out = [];
  if (!buf || typeof buf.length !== 'number') return out;
  let i = 0;
  while (i < buf.length) {
    let v = 0;
    let s = 0;
    while (i < buf.length) {
      const b = buf[i++];
      v |= (b & 0x7f) << s;
      if (!(b & 0x80)) break;
      s += 7;
      if (s > 35) return out;
    }
    out.push(v);
  }
  return out;
}

function taGetField(fields, num) {
  return fields.find((x) => x.f === num);
}

function taGetAllFields(fields, num) {
  return fields.filter((x) => x.f === num);
}

function taFieldToStr(f) {
  return f?.buf ? textDecoder.decode(f.buf) : '';
}

function taInspectToolArgsForMemory(toolName, argsBuf) {
  if (/^memory_/i.test(toolName)) return true;
  if (!argsBuf || argsBuf.length === 0) return false;
  const headSample = textDecoder.decode(argsBuf.length > 4096 ? argsBuf.subarray(0, 4096) : argsBuf);
  if (!/memory|memories|knowledge/i.test(headSample)) return false;
  try {
    const obj = JSON.parse(textDecoder.decode(argsBuf));
    const pathVal = String(
      obj?.Path || obj?.TargetFile || obj?.File || obj?.path || obj?.file_path || obj?.uri || ''
    ).trim();
    return Boolean(pathVal && TA_MEM_FILE_RE.test(pathVal));
  } catch {
    return false;
  }
}

function taInspectStepMetadata(metaBuf, isToolStep) {
  let ts = 0;
  let isExitPlan = false;
  let hasMemoryPath = false;
  if (!metaBuf || !metaBuf.length) return { ts, isExitPlan, hasMemoryPath };
  let toolChecked = !isToolStep;
  for (const fld of taParseProtoAll(metaBuf, true)) {
    if (ts === 0 && fld.w === 2 && fld.buf.length >= 2 && fld.buf.length <= 24) {
      const sub = taParseProtoAll(fld.buf);
      const sec = taGetField(sub, 1)?.v;
      if (sec && sec > 1700000000 && sec < 1900000000) ts = sec;
    } else if (!toolChecked && fld.f === 4 && fld.w === 2 && fld.buf.length >= 8) {
      toolChecked = true;
      let tName = '';
      let tArgsBuf = null;
      for (const tcFld of taParseProtoAll(fld.buf, true)) {
        if (tcFld.f === 2 && tcFld.w === 2 && !tcFld.partial) {
          tName = textDecoder.decode(tcFld.buf);
        } else if (tcFld.f === 3 && tcFld.w === 2) {
          tArgsBuf = tcFld.buf;
        }
      }
      if (tName === 'exit_plan_mode') isExitPlan = true;
      hasMemoryPath = taInspectToolArgsForMemory(tName, tArgsBuf);
    }
    if (ts > 0 && toolChecked) break;
  }
  return { ts, isExitPlan, hasMemoryPath };
}

function taResolveStepLookup(stepTs, fallbackSec) {
  const sorted = [...stepTs.keys()].sort((a, b) => a - b);
  return (stepIdx) => {
    if (stepTs.has(stepIdx)) return stepTs.get(stepIdx);
    let lo = 0;
    let hi = sorted.length - 1;
    let best = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >>> 1;
      if (sorted[mid] <= stepIdx) {
        best = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    if (best >= 0) return stepTs.get(sorted[best]);
    return sorted.length > 0 ? stepTs.get(sorted[0]) : fallbackSec;
  };
}

function taExtractUserStepPlanConfig(payloadBuf) {
  if (!payloadBuf || !payloadBuf.length) return null;
  const top = taParseProtoAll(payloadBuf);
  const u19 = taGetField(top, 19);
  if (!u19?.buf) return null;
  const u19Fields = taParseProtoAll(u19.buf);
  let plannerEnum = 0;
  let execEnum = 0;
  let planFlag = false;
  const mc12 = taGetField(u19Fields, 12);
  if (mc12?.buf) {
    const mc1 = taGetField(taParseProtoAll(mc12.buf), 1);
    if (mc1?.buf) {
      const mcFields = taParseProtoAll(mc1.buf);
      plannerEnum = taGetField(mcFields, 1)?.v || 0;
      const f60 = taGetField(mcFields, 60);
      if (f60?.buf) {
        execEnum = taGetField(taParseProtoAll(f60.buf), 1)?.v || 0;
      }
    }
  }
  const u18 = taGetField(u19Fields, 18);
  if (u18?.buf) {
    const f3 = taGetField(taParseProtoAll(u18.buf), 3);
    if (f3?.buf) {
      const f1 = taGetField(taParseProtoAll(f3.buf), 1);
      if (f1?.buf) {
        planFlag = taParseProtoAll(f1.buf).some((x) => x.f === 6 && x.v === 1);
      }
    }
  }
  return {
    orchestrator: Boolean(execEnum > 0 || planFlag),
    plannerEnum,
    execEnum
  };
}

function taResolvePlanStateLookup(planTimeline) {
  if (!Array.isArray(planTimeline) || planTimeline.length === 0) {
    return () => null;
  }
  return (stepIdx) => {
    let lo = 0;
    let hi = planTimeline.length - 1;
    let best = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >>> 1;
      if (planTimeline[mid].idx <= stepIdx) {
        best = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    return best >= 0 ? planTimeline[best] : null;
  };
}

function taGetDbFileSig(dbPath) {
  return getSqliteFileSig(dbPath, { trackUnc: true, uncBudgetMs: 2000 });
}

function taNormalizeSlashPath(raw) {
  let s = String(raw || '').trim();
  if (!s) return '';
  if (s.startsWith('file://')) {
    s = s.slice(7);
    try {
      s = decodeURIComponent(s);
    } catch {}
  }
  s = s.replace(/\\/g, '/');
  if (/^\/[A-Za-z]:\//.test(s)) {
    s = s.slice(1);
  }
  if (!s.startsWith('//')) {
    s = s.replace(/\/{2,}/g, '/');
  } else {
    s = '//' + s.slice(2).replace(/\/{2,}/g, '/');
  }
  if (s.length > 1 && !/^[A-Za-z]:\/$/.test(s)) {
    s = s.replace(/\/+$/, '');
  }
  return s || '/';
}

const TA_NORMALIZED_OS_TMP = taNormalizeSlashPath(os.tmpdir()).toLowerCase();

function taIsTempPath(p) {
  if (!p) return false;
  const low = p.toLowerCase();
  if (TA_NORMALIZED_OS_TMP && TA_NORMALIZED_OS_TMP.length > 1) {
    if (low === TA_NORMALIZED_OS_TMP || low.startsWith(`${TA_NORMALIZED_OS_TMP}/`)) return true;
  }
  return (
    /^(?:\/private)?\/tmp(?:\/|$)/i.test(low) ||
    /^\/var\/folders(?:\/|$)/i.test(low) ||
    /^[a-z]:\/users\/[^/]+\/appdata\/local\/temp(?:\/|$)/i.test(low) ||
    /^[a-z]:\/windows\/temp(?:\/|$)/i.test(low) ||
    /^\/mnt\/[a-z]\/users\/[^/]+\/appdata\/local\/temp(?:\/|$)/i.test(low)
  );
}

function taParseWorkspaceUrisList(workspaceUris) {
  if (!workspaceUris) return [];
  if (Array.isArray(workspaceUris)) {
    return workspaceUris.map((x) => taNormalizeSlashPath(x)).filter(Boolean);
  }
  const str = String(workspaceUris).trim();
  if (!str) return [];
  if (str.startsWith('[')) {
    try {
      const arr = JSON.parse(str);
      if (Array.isArray(arr)) {
        return arr.map((x) => taNormalizeSlashPath(x)).filter(Boolean);
      }
    } catch {}
  }
  const decoded = taNormalizeSlashPath(str);
  return decoded ? [decoded] : [];
}

function taNormalizeProjectInfo(workspaceUris, projectId = '') {
  const paths = taParseWorkspaceUrisList(workspaceUris);
  const nonTemp = paths.find((p) => !taIsTempPath(p));
  const chosen = nonTemp || paths[0] || '';
  const pid = String(projectId || '').trim();

  if (!chosen || (pid === 'outside-of-project' && !nonTemp)) {
    return {
      key: '__none__',
      name: '未绑定项目',
      rawBasename: '未绑定项目',
      path: '',
      isTemp: false
    };
  }

  if (taIsTempPath(chosen)) {
    return {
      key: '__tmp__',
      name: '临时目录 (/tmp)',
      rawBasename: '临时目录 (/tmp)',
      path: '/tmp',
      isTemp: true
    };
  }

  const parts = chosen.split('/').filter(Boolean);
  const base = parts[parts.length - 1] || chosen;
  const isCaseInsensitive =
    process.platform === 'darwin' ||
    process.platform === 'win32' ||
    /^[a-z]:\//i.test(chosen) ||
    /^\/mnt\/[a-z]\//i.test(chosen);
  return {
    key: isCaseInsensitive ? chosen.toLowerCase() : chosen,
    name: base,
    rawBasename: base,
    path: chosen,
    isTemp: false
  };
}

function taClassifyModelPool({ label = '', slug = '', modelEnum = '', usedClaude = '', apiProvider = 0 } = {}) {
  const combined = `${label} ${slug} ${modelEnum}`.toLowerCase();
  if (combined.includes('argon')) return 'Argon';
  if (combined.includes('claude') || combined.includes('gpt')) return 'Claude';
  if (combined.includes('gemini') || combined.includes('orchestrator')) return 'Gemini';
  if (apiProvider === 26 || apiProvider === 31 || apiProvider === 32) return 'Claude';
  if (String(usedClaude).toLowerCase() === 'true') return 'Claude';
  return 'Gemini';
}

function taNormalizeModelLabel({ label = '', slug = '', modelEnum = '', enumId = 0 } = {}) {
  const trimmedLabel = String(label || '').trim();
  if (trimmedLabel) return trimmedLabel;
  const trimmedSlug = String(slug || '').trim();
  if (trimmedSlug && TA_SLUG_LABELS[trimmedSlug]) return TA_SLUG_LABELS[trimmedSlug];
  if (trimmedSlug) return trimmedSlug;
  if (modelEnum) return String(modelEnum).trim();
  return `model-${enumId || 'unknown'}`;
}

function taFormatOrchestratorModelLabel(label) {
  const trimmed = String(label || '').trim();
  if (!trimmed || /orchestrator/i.test(trimmed)) return trimmed;
  let core = trimmed.replace(/^Gemini\s+4\s+/i, '');
  const parenMatch = core.match(/^(.+?)\s*\(([^()]+)\)$/);
  if (parenMatch) {
    core = `${parenMatch[1].trim()} · ${parenMatch[2].trim()}`;
  }
  return `Orchestrator (${core})`;
}

function taResolveCallScenario(callBaseScenario, isSubagent, source) {
  if (isSubagent) return 'subagent';
  if (callBaseScenario === 'planning' || callBaseScenario === 'memory') return callBaseScenario;
  if (source === 'cli') return 'internal';
  return callBaseScenario || 'internal';
}

function taParseIsoSeconds(val) {
  if (!val) return 0;
  const str = String(val).trim();
  if (!str || str.startsWith('0001-01-01')) return 0;
  const ms = Date.parse(str.includes('T') ? str : str.replace(' ', 'T'));
  if (!Number.isFinite(ms) || ms <= 0) return 0;
  return Math.floor(ms / 1000);
}

function taToLocalDateString(tsSec) {
  const d = new Date(tsSec * 1000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function taReadSummariesIndex(summariesDbPath) {
  const map = new Map();
  if (!summariesDbPath) return map;
  const unc = isUncPath(summariesDbPath);
  const t0 = Date.now();
  if (!fs.existsSync(summariesDbPath)) {
    markUncSlowIfExceeded(unc, t0, 2500);
    return map;
  }
  try {
    withReadOnlyDb(
      summariesDbPath,
      150,
      (db) => {
        const rows = db
          .prepare(
            `SELECT conversation_id, title, workspace_uris, project_id, source, agent_name,
                    parent_conversation_id, nesting_depth, last_modified_time
             FROM conversation_summaries`
          )
          .all();
        for (const r of rows) {
          if (!r?.conversation_id) continue;
          map.set(r.conversation_id, {
            id: r.conversation_id,
            title: String(r.title || '').trim(),
            workspaceUris: String(r.workspace_uris || ''),
            projectId: String(r.project_id || ''),
            source: String(r.source || '') === 'CORTEX_TRAJECTORY_SOURCE_CLI' ? 'cli' : 'desktop',
            agentName: String(r.agent_name || '').trim(),
            parentId: String(r.parent_conversation_id || '').trim(),
            nestingDepth: Number(r.nesting_depth || 0) || 0,
            lastModifiedSec: taParseIsoSeconds(r.last_modified_time)
          });
        }
      },
      { bypassStagingLru: true }
    );
    markUncSlowIfExceeded(unc, t0, 5000);
    return map;
  } catch {
    markUncSlowIfExceeded(unc, t0, 5000);
    return null;
  }
}

function taLoadSummariesCached(summariesDbPath, force) {
  if (!summariesDbPath) return new Map();
  const sigInfo = taGetDbFileSig(summariesDbPath);
  if (!sigInfo) return new Map();
  const cached = tokenAnalyticsSummariesCache.get(summariesDbPath);
  if (force !== 'hard' && cached && cached.sig === sigInfo.sig) {
    return cached.map;
  }
  const fresh = taReadSummariesIndex(summariesDbPath);
  if (fresh) {
    tokenAnalyticsSummariesCache.set(summariesDbPath, { sig: sigInfo.sig, map: fresh });
    return fresh;
  }
  return cached ? cached.map : new Map();
}

function taParseGenMetadataRowToCall(row, { lookupTs, lookupPlanState, stepByIdx, compactionStepIndices, trajParentId, state }) {
  const top = taParseProtoAll(row.data);
  const chatField = taGetField(top, 1);
  if (!chatField?.buf) return null;
  const chat = taParseProtoAll(chatField.buf);
  const usageField = taGetField(chat, 4);
  if (!usageField?.buf) return null;
  const usage = taParseProtoAll(usageField.buf);

  const kv = {};
  for (const entry of taGetAllFields(chat, 20)) {
    const pair = taParseProtoAll(entry.buf);
    const k = taFieldToStr(taGetField(pair, 1));
    if (k) kv[k] = taFieldToStr(taGetField(pair, 2));
  }

  const stepIndicesField = taGetField(top, 2);
  const stepIndices = stepIndicesField?.buf ? taParsePackedVarints(stepIndicesField.buf) : [];
  const refStep = stepIndices.length > 0 ? stepIndices[0] : Number(kv.last_step_index) || 0;
  const ts = lookupTs(refStep);

  let hasStep132 = false;
  let hasStep15 = false;
  let hasLinkedStep = false;
  let hasMemoryStep = false;
  let hasExitPlanStep = false;
  let hasNearbyCompaction = false;
  for (const sIdx of stepIndices) {
    const info = stepByIdx.get(sIdx);
    if (info) {
      hasLinkedStep = true;
      if (info.stepType === 132) hasStep132 = true;
      else if (info.stepType === 15) hasStep15 = true;
      if (info.hasMemoryPath) hasMemoryStep = true;
      if (info.isExitPlan) hasExitPlanStep = true;
    }
    if (
      compactionStepIndices.has(sIdx) ||
      compactionStepIndices.has(sIdx - 1) ||
      compactionStepIndices.has(sIdx + 1)
    ) {
      hasNearbyCompaction = true;
    }
  }
  if (!hasNearbyCompaction && stepIndices.length === 0 && refStep > 0) {
    if (
      compactionStepIndices.has(refStep) ||
      compactionStepIndices.has(refStep - 1) ||
      compactionStepIndices.has(refStep + 1)
    ) {
      hasNearbyCompaction = true;
    }
  }

  const slug = taFieldToStr(taGetField(chat, 19));
  const rawLabel = taFieldToStr(taGetField(chat, 21));
  const enumId = taGetField(usage, 1)?.v || taGetField(chat, 3)?.v || 0;
  const apiProvider = taGetField(usage, 6)?.v || 0;
  const modelEnum = kv.model_enum || '';
  const usedClaude = kv.used_claude || '';
  const baseLabel = taNormalizeModelLabel({ label: rawLabel, slug, modelEnum, enumId });
  const pool = taClassifyModelPool({ label: baseLabel, slug, modelEnum, usedClaude, apiProvider });

  const slugLower = String(slug || '').toLowerCase();
  const labelTrim = String(baseLabel || '').trim();
  const planSt = lookupPlanState(refStep);
  let isOrchestratorPlanning = false;
  if (slugLower.includes('worker')) {
    isOrchestratorPlanning = false;
  } else if (slugLower.includes('orchestrator') || /^orchestrator\b/i.test(labelTrim)) {
    isOrchestratorPlanning = true;
  } else if (hasExitPlanStep) {
    isOrchestratorPlanning = true;
  } else if (planSt?.orchestrator) {
    if (planSt.plannerEnum > 0 && planSt.execEnum > 0 && planSt.plannerEnum !== planSt.execEnum) {
      isOrchestratorPlanning = enumId === planSt.plannerEnum;
    } else {
      isOrchestratorPlanning = Boolean(planSt.inPlanPhase);
    }
  }

  let baseScenario = 'internal';
  if (isOrchestratorPlanning) {
    baseScenario = 'planning';
  } else if (hasNearbyCompaction || hasMemoryStep) {
    baseScenario = 'memory';
  } else if (hasLinkedStep) {
    if (hasStep132) baseScenario = 'tools';
    else if (hasStep15) baseScenario = 'chat';
  }

  const inTok = taGetField(usage, 2)?.v || 0;
  const outTok = taGetField(usage, 3)?.v || 0;
  const cacheRead = taGetField(usage, 5)?.v || 0;
  const thinkTok = taGetField(usage, 9)?.v || 0;
  const respTok = taGetField(usage, 10)?.v || 0;

  const subagentType = String(kv.subagent_type || '').trim();
  const parentCascadeId = String(kv.parent_cascade_id || '').trim();
  const rootCascadeId = String(kv.root_cascade_id || '').trim();
  if (!state.firstParentCascadeId && parentCascadeId) state.firstParentCascadeId = parentCascadeId;
  if (!state.firstRootCascadeId && rootCascadeId) state.firstRootCascadeId = rootCascadeId;
  if (!state.firstSubagentType && subagentType) state.firstSubagentType = subagentType;
  if (inTok === 0 && cacheRead === 0 && outTok === 0) return null;

  const isSubagentCall = Boolean(trajParentId || state.firstParentCascadeId || subagentType);
  const finalModelLabel =
    isOrchestratorPlanning && !isSubagentCall ? taFormatOrchestratorModelLabel(baseLabel) : baseLabel;

  return {
    gIdx: row.idx,
    ts,
    model: finalModelLabel,
    pool,
    inTok,
    cacheRead,
    outTok,
    thinkTok,
    respTok,
    total: inTok + cacheRead + outTok,
    weighted: Math.round(inTok + 0.1 * cacheRead + 6 * outTok),
    billable: inTok + outTok,
    baseScenario,
    subagentType
  };
}

function taIngestStepRow(row, stepTs, stepByIdx, compactionStepIndices, planTimeline, planCursor) {
  const { ts, isExitPlan, hasMemoryPath } = taInspectStepMetadata(row.metadata, row.step_type === 132);
  if (ts > 0) stepTs.set(row.idx, ts);
  if (row.step_type === 23) compactionStepIndices.add(row.idx);
  if (row.step_type === 14 && row.step_payload) {
    const cfg = taExtractUserStepPlanConfig(row.step_payload);
    if (cfg) {
      planCursor.cur = { ...cfg, inPlanPhase: cfg.orchestrator };
      planTimeline.push({ ...planCursor.cur, idx: row.idx });
    }
  } else if (row.step_type === 101 && row.step_payload && planCursor.cur.orchestrator) {
    const headStr = textDecoder.decode(row.step_payload);
    if (headStr.includes('Plan mode is off:') && planCursor.cur.inPlanPhase) {
      planCursor.cur = { ...planCursor.cur, inPlanPhase: false };
      planTimeline.push({ ...planCursor.cur, idx: row.idx });
    } else if (headStr.includes('[plan review]') && !planCursor.cur.inPlanPhase) {
      planCursor.cur = { ...planCursor.cur, inPlanPhase: true };
      planTimeline.push({ ...planCursor.cur, idx: row.idx });
    }
  }
  stepByIdx.set(row.idx, { stepType: row.step_type, hasMemoryPath, isExitPlan });
}

function taParseConversationDetailDb(dbPath, statInfo, prevCacheEntry = null) {
  const dbId = path.basename(dbPath, '.db');
  try {
    return withReadOnlyDb(dbPath, 150, (db) => {
      const fallbackSec = Math.floor((statInfo?.mtimeMs || fs.statSync(dbPath).mtimeMs || Date.now()) / 1000);

      let trajParentId = '';
      let trajRootId = '';
      let trajWorkspaceUri = '';
      let trajProjectId = '';
      try {
        const mrow = db.prepare('SELECT data FROM trajectory_metadata_blob LIMIT 1').get();
        if (mrow?.data) {
          const mf = taParseProtoAll(mrow.data);
          trajParentId = taFieldToStr(taGetField(mf, 5)).trim();
          trajRootId = taFieldToStr(taGetField(mf, 6)).trim();
          trajWorkspaceUri = taFieldToStr(taGetField(mf, 7)).trim();
          trajProjectId = taFieldToStr(taGetField(mf, 18)).trim();
          if (!trajWorkspaceUri) {
            const wsField = taGetField(mf, 1);
            if (wsField?.buf) {
              const wsSub = taParseProtoAll(wsField.buf);
              trajWorkspaceUri =
                taFieldToStr(taGetField(wsSub, 1)).trim() || taFieldToStr(taGetField(wsSub, 2)).trim();
            }
          }
        }
      } catch {}

      const gmStat = db.prepare('SELECT COUNT(*) AS cnt, COALESCE(MAX(idx), -1) AS maxIdx FROM gen_metadata').get();
      const genCount = Number(gmStat?.cnt || 0);
      const maxGenIdx = Number(gmStat?.maxIdx ?? -1);
      if (genCount === 0) {
        return {
          ok: true,
          dbId,
          mtimeSec: fallbackSec,
          trajMeta: {
            parentId: trajParentId,
            rootId: trajRootId,
            subagentType: '',
            workspaceUri: trajWorkspaceUri,
            projectId: trajProjectId
          },
          calls: [],
          _inc: null
        };
      }

      const stStat = db.prepare('SELECT COUNT(*) AS cnt, COALESCE(MAX(idx), -1) AS maxIdx FROM steps').get();
      const stepCount = Number(stStat?.cnt || 0);
      const maxStepIdx = Number(stStat?.maxIdx ?? -1);

      const prevInc = prevCacheEntry?._inc;
      const prevParsed = prevCacheEntry?.parsed;
      const startStepIdx = prevInc ? Math.max(0, prevInc.maxStepIdx - 4) : 0;
      const startGenIdx = prevInc ? Math.max(0, prevInc.maxGenIdx - 1) : 0;
      let anchorValid = false;
      if (
        prevInc &&
        prevParsed?.ok &&
        genCount >= prevInc.genCount &&
        maxGenIdx >= prevInc.maxGenIdx &&
        stepCount >= prevInc.stepCount &&
        maxStepIdx >= prevInc.maxStepIdx
      ) {
        if (startGenIdx > 0 && prevInc.anchorIdx >= 0) {
          const prefixCnt = db.prepare('SELECT COUNT(*) AS cnt FROM gen_metadata WHERE idx < ?').get(startGenIdx)?.cnt ?? -1;
          const aRow = db
            .prepare('SELECT length(data) AS len, hex(substr(data, 1, 24)) AS hex FROM gen_metadata WHERE idx = ?')
            .get(prevInc.anchorIdx);
          anchorValid = Boolean(
            prefixCnt === prevInc.frozenGenCount &&
              aRow &&
              aRow.len === prevInc.anchorLen &&
              aRow.hex === prevInc.anchorHex
          );
        } else {
          anchorValid = startGenIdx === 0;
        }
      }

      if (anchorValid) {
        // 回退重读末尾 2 条 gen_metadata 与末尾 5 条 steps，兼顾邻近压缩步 (sIdx+1) 与流式尾行原地更新，并精确拦截 Undo 重写
        const deltaSteps = db
          .prepare(
            `SELECT idx, step_type, metadata,
                    CASE
                      WHEN step_type = 14 THEN step_payload
                      WHEN step_type = 101 THEN substr(step_payload, 1, 1024)
                      ELSE NULL
                    END AS step_payload
             FROM steps
             WHERE idx >= ?
             ORDER BY idx ASC`
          )
          .all(startStepIdx);
        const deltaGenRows = db
          .prepare('SELECT idx, data FROM gen_metadata WHERE idx >= ? ORDER BY idx ASC')
          .all(startGenIdx);

        const baseCalls = prevParsed.calls.filter((c) => typeof c.gIdx === 'number' && c.gIdx < startGenIdx);
        if (baseCalls.length + deltaGenRows.length <= genCount) {
          const stepTs = new Map(prevInc.stepTs);
          const stepByIdx = new Map(prevInc.stepByIdx);
          const compactionStepIndices = new Set(prevInc.compactionStepIndices);
          for (const k of [...stepTs.keys()]) {
            if (k >= startStepIdx) stepTs.delete(k);
          }
          for (const k of [...stepByIdx.keys()]) {
            if (k >= startStepIdx) stepByIdx.delete(k);
          }
          for (const k of [...compactionStepIndices]) {
            if (k >= startStepIdx) compactionStepIndices.delete(k);
          }
          const planTimeline = prevInc.planTimeline.filter((p) => p.idx < startStepIdx);
          let seedCur = { orchestrator: false, plannerEnum: 0, execEnum: 0, inPlanPhase: false };
          if (planTimeline.length > 0) {
            const lastPt = planTimeline[planTimeline.length - 1];
            seedCur = {
              orchestrator: Boolean(lastPt.orchestrator),
              plannerEnum: lastPt.plannerEnum || 0,
              execEnum: lastPt.execEnum || 0,
              inPlanPhase: Boolean(lastPt.inPlanPhase)
            };
          }
          const planCursor = { cur: seedCur };
          for (const row of deltaSteps) {
            taIngestStepRow(row, stepTs, stepByIdx, compactionStepIndices, planTimeline, planCursor);
          }
          const lookupTs = taResolveStepLookup(stepTs, fallbackSec);
          const lookupPlanState = taResolvePlanStateLookup(planTimeline);
          const lineageState = {
            firstParentCascadeId: prevInc.firstParentCascadeId || '',
            firstRootCascadeId: prevInc.firstRootCascadeId || '',
            firstSubagentType: prevInc.firstSubagentType || ''
          };
          for (const row of deltaGenRows) {
            const c = taParseGenMetadataRowToCall(row, {
              lookupTs,
              lookupPlanState,
              stepByIdx,
              compactionStepIndices,
              trajParentId,
              state: lineageState
            });
            if (c) baseCalls.push(c);
          }
          const nextStartGenIdx = Math.max(0, maxGenIdx - 1);
          const nextFrozenCnt = nextStartGenIdx > 0
            ? db.prepare('SELECT COUNT(*) AS cnt FROM gen_metadata WHERE idx < ?').get(nextStartGenIdx)?.cnt ?? 0
            : 0;
          const nextFrozenRow = nextStartGenIdx > 0
            ? db
                .prepare('SELECT idx, length(data) AS len, hex(substr(data, 1, 24)) AS hex FROM gen_metadata WHERE idx < ? ORDER BY idx DESC LIMIT 1')
                .get(nextStartGenIdx)
            : null;
          return {
            ok: true,
            dbId,
            mtimeSec: fallbackSec,
            trajMeta: {
              parentId: trajParentId || lineageState.firstParentCascadeId,
              rootId: trajRootId || lineageState.firstRootCascadeId,
              subagentType: lineageState.firstSubagentType,
              workspaceUri: trajWorkspaceUri,
              projectId: trajProjectId
            },
            calls: baseCalls,
            _inc: {
              genCount,
              maxGenIdx,
              stepCount,
              maxStepIdx,
              frozenGenCount: nextFrozenCnt,
              anchorIdx: nextFrozenRow ? nextFrozenRow.idx : -1,
              anchorLen: nextFrozenRow ? nextFrozenRow.len : 0,
              anchorHex: nextFrozenRow ? nextFrozenRow.hex : '',
              stepTs,
              stepByIdx,
              compactionStepIndices,
              planTimeline,
              firstParentCascadeId: lineageState.firstParentCascadeId,
              firstRootCascadeId: lineageState.firstRootCascadeId,
              firstSubagentType: lineageState.firstSubagentType
            }
          };
        }
      }

      const stepTs = new Map();
      const stepByIdx = new Map();
      const compactionStepIndices = new Set();
      const planTimeline = [];
      const planCursor = { cur: { orchestrator: false, plannerEnum: 0, execEnum: 0, inPlanPhase: false } };

      // 整列读取 metadata（保障 100% exit_plan_mode 与长工具参数零截断丢失），CASE 跳过占全库 92% 体积的 step_type=132 step_payload 溢出页；
      // 使用 .all() 避免 Node 22.13~22.14 StatementSync.iterate() 链式临时对象在循环内遭 V8 GC 提前析构触发 ERR_INVALID_STATE / 0xC0000005
      for (const row of db
        .prepare(
          `SELECT idx, step_type, metadata,
                  CASE
                    WHEN step_type = 14 THEN step_payload
                    WHEN step_type = 101 THEN substr(step_payload, 1, 1024)
                    ELSE NULL
                  END AS step_payload
           FROM steps
           ORDER BY idx ASC`
        )
        .all()) {
        taIngestStepRow(row, stepTs, stepByIdx, compactionStepIndices, planTimeline, planCursor);
      }
      const lookupTs = taResolveStepLookup(stepTs, fallbackSec);
      const lookupPlanState = taResolvePlanStateLookup(planTimeline);

      const calls = [];
      const lineageState = {
        firstParentCascadeId: '',
        firstRootCascadeId: '',
        firstSubagentType: ''
      };

      const allGenRows = db.prepare('SELECT idx, data FROM gen_metadata ORDER BY idx ASC').all();
      for (const row of allGenRows) {
        const c = taParseGenMetadataRowToCall(row, {
          lookupTs,
          lookupPlanState,
          stepByIdx,
          compactionStepIndices,
          trajParentId,
          state: lineageState
        });
        if (c) calls.push(c);
      }

      const nextStartGenIdx = Math.max(0, maxGenIdx - 1);
      let fullFrozenCnt = 0;
      let lastFrozenGen = null;
      if (nextStartGenIdx > 0) {
        for (const row of allGenRows) {
          if (row.idx < nextStartGenIdx) {
            fullFrozenCnt += 1;
            lastFrozenGen = row;
          }
        }
      }
      const fullAnchorIdx = lastFrozenGen ? lastFrozenGen.idx : -1;
      const fullAnchorLen = lastFrozenGen?.data ? lastFrozenGen.data.length : 0;
      const fullAnchorHex =
        lastFrozenGen?.data
          ? Buffer.from(lastFrozenGen.data.subarray(0, Math.min(24, lastFrozenGen.data.length))).toString('hex').toUpperCase()
          : '';

      return {
        ok: true,
        dbId,
        mtimeSec: fallbackSec,
        trajMeta: {
          parentId: trajParentId || lineageState.firstParentCascadeId,
          rootId: trajRootId || lineageState.firstRootCascadeId,
          subagentType: lineageState.firstSubagentType,
          workspaceUri: trajWorkspaceUri,
          projectId: trajProjectId
        },
        calls,
        _inc: {
          genCount,
          maxGenIdx,
          stepCount,
          maxStepIdx,
          frozenGenCount: fullFrozenCnt,
          anchorIdx: fullAnchorIdx,
          anchorLen: fullAnchorLen,
          anchorHex: fullAnchorHex,
          stepTs,
          stepByIdx,
          compactionStepIndices,
          planTimeline,
          firstParentCascadeId: lineageState.firstParentCascadeId,
          firstRootCascadeId: lineageState.firstRootCascadeId,
          firstSubagentType: lineageState.firstSubagentType
        }
      };
    }, { bypassStagingLru: true });
  } catch (err) {
    return {
      ok: false,
      dbId,
      error: err?.message || String(err)
    };
  }
}

function taChooseCanonicalProjectNames(projVotes) {
  const canonical = new Map();
  for (const [key, voteMap] of projVotes.entries()) {
    const candidates = [...voteMap.entries()].sort((a, b) => {
      if (b[1] !== a[1]) return b[1] - a[1];
      const aUpper = /^[A-Z]/.test(a[0]) ? 1 : 0;
      const bUpper = /^[A-Z]/.test(b[0]) ? 1 : 0;
      if (bUpper !== aUpper) return bUpper - aUpper;
      return a[0].localeCompare(b[0]);
    });
    canonical.set(key, candidates[0]?.[0] || key);
  }
  return canonical;
}

const yieldEventLoop = () => new Promise((resolve) => setImmediate(resolve));
const sleepAsync = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function loadTokenAnalyticsDiskCacheIfNeeded(force) {
  if (SAFE_MODE) return;
  if (force === 'hard') {
    tokenAnalyticsDbCache.clear();
    tokenAnalyticsSummariesCache.clear();
    tokenAnalyticsDiskLoaded = true;
    return;
  }
  if (tokenAnalyticsDiskLoaded || tokenAnalyticsDbCache.size > 0) return;
  tokenAnalyticsDiskLoaded = true;
  try {
    const raw = await fs.promises.readFile(TA_CACHE_FILE, 'utf8');
    const obj = JSON.parse(raw);
    if (!obj || obj.salt !== TA_CACHE_SALT || !obj.entries || typeof obj.entries !== 'object') {
      await fs.promises.unlink(TA_CACHE_FILE).catch(() => {});
      return;
    }
    for (const [dbPath, item] of Object.entries(obj.entries)) {
      if (item && typeof item.sig === 'string' && item.parsed?.ok && Array.isArray(item.parsed.calls)) {
        tokenAnalyticsDbCache.set(dbPath, { sig: item.sig, parsed: item.parsed, _inc: null });
      }
    }
  } catch (err) {
    if (err && err.code !== 'ENOENT') {
      await fs.promises.unlink(TA_CACHE_FILE).catch(() => {});
    }
  }
}

let tokenAnalyticsFlushInFlight = false;
let tokenAnalyticsFlushPending = false;

async function flushTokenAnalyticsDiskCacheAsync() {
  if (SAFE_MODE || RUN_ONCE || daemonExiting || tokenAnalyticsDbCache.size === 0) return;
  if (tokenAnalyticsFlushInFlight) {
    tokenAnalyticsFlushPending = true;
    return;
  }
  tokenAnalyticsFlushInFlight = true;
  try {
    do {
      tokenAnalyticsFlushPending = false;
      if (SAFE_MODE || RUN_ONCE || daemonExiting || tokenAnalyticsDbCache.size === 0) break;
      const entries = Object.create(null);
      for (const [dbPath, item] of tokenAnalyticsDbCache.entries()) {
        if (item && item.sig && item.parsed?.ok) {
          entries[dbPath] = { sig: item.sig, parsed: item.parsed };
        }
      }
      const tmpFile = `${TA_CACHE_FILE}.${process.pid}.${Date.now()}.tmp`;
      try {
        await fs.promises.mkdir(CACHE_DIR, { recursive: true });
        const payloadStr = JSON.stringify({ salt: TA_CACHE_SALT, updatedAt: Date.now(), entries });
        await fs.promises.writeFile(tmpFile, payloadStr, 'utf8');
        const retryDelays = [0, 60, 160, 360];
        let renamed = false;
        for (let i = 0; i < retryDelays.length; i++) {
          if (retryDelays[i] > 0) await sleepAsync(retryDelays[i]);
          try {
            await fs.promises.rename(tmpFile, TA_CACHE_FILE);
            renamed = true;
            break;
          } catch (renErr) {
            const code = renErr?.code || '';
            if (code !== 'EPERM' && code !== 'EBUSY' && code !== 'EACCES') break;
          }
        }
        if (!renamed) {
          await fs.promises.unlink(tmpFile).catch(() => {});
        }
      } catch {
        await fs.promises.unlink(tmpFile).catch(() => {});
      }
    } while (tokenAnalyticsFlushPending);
  } finally {
    tokenAnalyticsFlushInFlight = false;
  }
}

function scheduleTokenAnalyticsDiskPersist() {
  if (SAFE_MODE || RUN_ONCE || daemonExiting) return;
  if (tokenAnalyticsPersistTimer) clearTimeout(tokenAnalyticsPersistTimer);
  tokenAnalyticsPersistTimer = setTimeout(() => {
    tokenAnalyticsPersistTimer = null;
    void flushTokenAnalyticsDiskCacheAsync();
  }, 2000);
  if (typeof tokenAnalyticsPersistTimer.unref === 'function') {
    tokenAnalyticsPersistTimer.unref();
  }
}

function normalizeDirPrefix(dirPath) {
  const s = String(dirPath || '').replace(/[\\/]+$/, '');
  return process.platform === 'win32' ? s.toLowerCase() + '\\' : s + '/';
}

function isPathInIncompleteDirs(filePath, incompletePrefixes) {
  if (incompletePrefixes.size === 0) return false;
  const norm = process.platform === 'win32' ? String(filePath || '').toLowerCase() : String(filePath || '');
  for (const prefix of incompletePrefixes) {
    if (norm.startsWith(prefix)) return true;
  }
  return false;
}

async function queryTokenAnalytics(
  endpoint,
  {
    maxDays = 365,
    force = false,
    silent = false,
    _fgSeq = tokenAnalyticsFgAbortSeq,
    nowSec = Math.floor(Date.now() / 1000),
    _bgWarmup = false
  } = {}
) {
  const isSilentWarmup = Boolean(silent && !force);
  const isAborted = () => (_bgWarmup ? tokenAnalyticsBgAbort : _fgSeq !== tokenAnalyticsFgAbortSeq);
  const queryStartMs = Date.now();
  if (!_bgWarmup) {
    lastTokenAnalyticsAccessMs = queryStartMs;
    if (!isSilentWarmup && tokenAnalyticsWarmupTimer) {
      clearTimeout(tokenAnalyticsWarmupTimer);
      tokenAnalyticsWarmupTimer = null;
    }
  }
  const t0 = performance.now();
  await Promise.all([loadTokenAnalyticsDiskCacheIfNeeded(force), ensureWin32WslProbesWarmAsync(endpoint)]);
  if (_bgWarmup && tokenAnalyticsBgAbort) {
    return { ok: true, warmupOnly: true, aborted: true, warmupPending: true };
  }
  const scanBaseMs = Date.now();
  let sliceStartMs = performance.now();
  const primaryDir =
    endpoint?.conversationsDir || path.join(os.homedir(), endpoint?.geminiSubDir || '.gemini/antigravity', 'conversations');

  const candidateDirs = [];
  const pushDir = (d) => {
    if (d && !candidateDirs.includes(d)) candidateDirs.push(d);
  };
  pushDir(primaryDir);

  if (process.platform === 'win32' && !endpoint?.explicitConvDir && endpoint?.portFile) {
    if (Date.now() >= wslUncBackoffUntil) {
      const wslDirs = resolveWin32WslConversationsDirs(
        endpoint.portFile,
        endpoint.geminiSubDir || '.gemini/antigravity'
      );
      for (const wd of wslDirs) pushDir(wd);
    } else {
      // UNC 退避窗口内沿用已知 WSL 目录标记为 incomplete，保留其既有缓存参与汇总而不清空
      const wslStatePath = path.join(path.dirname(endpoint.portFile), 'wsl_state.json');
      const prevWsl = wslDirsCache.get(wslStatePath);
      if (prevWsl?.dirs?.length) {
        for (const wd of prevWsl.dirs) pushDir(wd);
      }
    }
  }

  const summaries = new Map();
  const dbCandidateById = new Map(); // dbId -> { dbPath, sigInfo }
  const allKnownDbIds = new Set();
  const incompleteDirPrefixes = new Set();
  const activePaths = new Set();
  let uncDeferredCount = 0;

  const wslConfiguredButOffline =
    process.platform === 'win32' &&
    !endpoint?.explicitConvDir &&
    Boolean(endpoint?.portFile) &&
    !candidateDirs.some((d) => isUncPath(d)) &&
    inspectWin32WslProbeDemand(endpoint).hasWsl;
  if (Date.now() < wslUncBackoffUntil || (wslConfiguredButOffline && force !== 'hard')) {
    for (const cachedPath of tokenAnalyticsDbCache.keys()) {
      if (isUncPath(cachedPath)) {
        incompleteDirPrefixes.add(normalizeDirPrefix(path.dirname(cachedPath)));
      }
    }
  }

  const statDeadlineMs = scanBaseMs + (_bgWarmup ? 3500 : isSilentWarmup ? 2000 : 4000);
  for (const convDir of candidateDirs) {
    if (isAborted()) {
      incompleteDirPrefixes.add(normalizeDirPrefix(convDir));
      break;
    }
    const uncDir = isUncPath(convDir);
    if (uncDir && Date.now() < wslUncBackoffUntil) {
      incompleteDirPrefixes.add(normalizeDirPrefix(convDir));
      continue;
    }
    const tDir = Date.now();
    let dirExists = false;
    try {
      dirExists = fs.existsSync(convDir);
    } catch {
      dirExists = false;
    }
    if (markUncSlowIfExceeded(uncDir, tDir, 2500) || (uncDir && Date.now() < wslUncBackoffUntil)) {
      incompleteDirPrefixes.add(normalizeDirPrefix(convDir));
      if (!dirExists) continue;
    }
    if (!dirExists) continue;

    const sumPath = path.join(path.dirname(convDir), 'conversation_summaries.db');
    const sumMap = taLoadSummariesCached(sumPath, force);
    for (const [k, v] of sumMap.entries()) {
      if (!summaries.has(k)) summaries.set(k, v);
    }

    let entries = [];
    try {
      const tRead = Date.now();
      entries = fs
        .readdirSync(convDir)
        .filter((name) => name.endsWith('.db'))
        .sort((a, b) => {
          const tsA = summaries.get(a.slice(0, -3))?.lastModifiedSec || 0;
          const tsB = summaries.get(b.slice(0, -3))?.lastModifiedSec || 0;
          return tsB - tsA || a.localeCompare(b);
        });
      for (const fileName of entries) {
        allKnownDbIds.add(fileName.slice(0, -3));
      }
      if (markUncSlowIfExceeded(uncDir, tRead, 2500)) {
        incompleteDirPrefixes.add(normalizeDirPrefix(convDir));
      }
    } catch {
      if (uncDir) incompleteDirPrefixes.add(normalizeDirPrefix(convDir));
      entries = [];
    }

    let statIter = 0;
    const statYieldStep = uncDir ? 10 : 80;
    for (const fileName of entries) {
      if (isAborted()) {
        incompleteDirPrefixes.add(normalizeDirPrefix(convDir));
        break;
      }
      const dbPath = path.join(convDir, fileName);
      const dbId = path.basename(fileName, '.db');
      if (uncDir) {
        // 后台预热与静默收敛轮询对已入库文件免跨 9P statSync 直接跳过，线性推进至尾部未缓存会话库，根治超多库尾部盲区
        const cachedUnc = force !== 'hard' ? tokenAnalyticsDbCache.get(dbPath) : null;
        if ((_bgWarmup || isSilentWarmup) && cachedUnc?.parsed?.ok) {
          activePaths.add(dbPath);
          if (!_bgWarmup && !dbCandidateById.has(dbId)) {
            dbCandidateById.set(dbId, { dbPath, sigInfo: { dbPath, sig: cachedUnc.sig, mtimeMs: 0 } });
          }
          continue;
        }
        if (Date.now() < wslUncBackoffUntil || Date.now() > statDeadlineMs) {
          incompleteDirPrefixes.add(normalizeDirPrefix(convDir));
          if (Date.now() >= wslUncBackoffUntil) {
            uncDeferredCount += 1;
          }
          break;
        }
      }
      const sigInfo = taGetDbFileSig(dbPath);
      if (!sigInfo) {
        if (uncDir && Date.now() < wslUncBackoffUntil) {
          incompleteDirPrefixes.add(normalizeDirPrefix(convDir));
          break;
        }
        continue;
      }
      const existing = dbCandidateById.get(dbId);
      if (!existing || sigInfo.mtimeMs > existing.sigInfo.mtimeMs) {
        dbCandidateById.set(dbId, { dbPath, sigInfo });
      }
      statIter += 1;
      if (statIter % statYieldStep === 0 && performance.now() - sliceStartMs >= 16) {
        await yieldEventLoop();
        sliceStartMs = performance.now();
      }
    }
  }

  const parsedDbs = [];
  const failedDbs = [];
  let cacheHits = 0;
  let cacheMisses = 0;
  let newlyCachedCount = 0;
  let missesSinceYield = 0;

  // 若 UNC 目录因扫描预算中断未扫完，从既有缓存回填尚未 stat 到的会话库，避免 WSL 多库用户统计残缺
  if (incompleteDirPrefixes.size > 0 && force !== 'hard') {
    for (const [cachedPath, cachedItem] of tokenAnalyticsDbCache.entries()) {
      if (!cachedItem?.parsed?.ok || !isPathInIncompleteDirs(cachedPath, incompleteDirPrefixes)) continue;
      const dbId = cachedItem.parsed.dbId || path.basename(cachedPath, '.db');
      allKnownDbIds.add(dbId);
      if (!dbCandidateById.has(dbId)) {
        activePaths.add(cachedPath);
        cacheHits += 1;
        parsedDbs.push(cachedItem.parsed);
      }
    }
  }

  // 按最新修改时间优先解析，每处理 2 个 UNC / 8 个本地未命中库或单切片达 16ms 即让出事件循环，保障主窗口胶囊与 BrowserWatcher 零阻塞
  const dbEntries = [...dbCandidateById.values()].sort(
    (a, b) => (b.sigInfo.mtimeMs || 0) - (a.sigInfo.mtimeMs || 0) || a.dbPath.localeCompare(b.dbPath)
  );
  const parseDeadlineMs = Date.now() + (_bgWarmup ? 4500 : isSilentWarmup ? 2500 : 6000);
  for (const { dbPath, sigInfo } of dbEntries) {
    if (isAborted()) {
      incompleteDirPrefixes.add(normalizeDirPrefix(path.dirname(dbPath)));
      break;
    }
    activePaths.add(dbPath);
    const cached = force !== 'hard' ? tokenAnalyticsDbCache.get(dbPath) : null;
    // 后台预热与静默收敛轮询仅专注攻克从未入库的新会话，已缓存但 sig 刚变的活跃会话留给显式刷新，彻底杜绝活跃大库重拷活锁
    if (cached && (cached.sig === sigInfo.sig || _bgWarmup || isSilentWarmup)) {
      cacheHits += 1;
      parsedDbs.push(cached.parsed);
      continue;
    }

    const uncDb = isUncPath(dbPath);
    if (uncDb && (Date.now() < wslUncBackoffUntil || Date.now() > parseDeadlineMs)) {
      if (Date.now() >= wslUncBackoffUntil) {
        uncDeferredCount += 1;
      }
      if (cached?.parsed) parsedDbs.push(cached.parsed);
      continue;
    }

    cacheMisses += 1;
    missesSinceYield += 1;
    const tDbStart = Date.now();
    const rawResult = taParseConversationDetailDb(dbPath, sigInfo, force !== 'hard' ? cached : null);
    markUncSlowIfExceeded(uncDb, tDbStart, 5000);
    if (rawResult.ok) {
      if (!cached) {
        newlyCachedCount += 1;
      }
      const { _inc, ...compactParsed } = rawResult;
      const keepInc = _inc && Date.now() - (sigInfo.mtimeMs || 0) < 86400000 ? _inc : null;
      tokenAnalyticsDbCache.set(dbPath, { sig: sigInfo.sig, parsed: compactParsed, _inc: keepInc });
      parsedDbs.push(compactParsed);
    } else if (cached?.parsed) {
      parsedDbs.push(cached.parsed);
    } else {
      failedDbs.push({ dbId: rawResult.dbId, error: rawResult.error });
    }

    if (missesSinceYield >= (uncDb ? 2 : 8) || performance.now() - sliceStartMs >= 16) {
      await yieldEventLoop();
      sliceStartMs = performance.now();
      missesSinceYield = 0;
    }
  }

  let prunedCount = 0;
  if (!_bgWarmup) {
    for (const oldPath of tokenAnalyticsDbCache.keys()) {
      if (!activePaths.has(oldPath) && !isPathInIncompleteDirs(oldPath, incompleteDirPrefixes)) {
        tokenAnalyticsDbCache.delete(oldPath);
        prunedCount += 1;
      }
    }
  }

  if (cacheMisses > 0 || prunedCount > 0 || force === 'hard') {
    scheduleTokenAnalyticsDiskPersist();
  }

  const canContinueWarmup =
    uncDeferredCount > 0 &&
    (_bgWarmup ? newlyCachedCount > 0 : newlyCachedCount > 0 || cacheMisses === 0) &&
    !isAborted() &&
    !SAFE_MODE &&
    !RUN_ONCE &&
    !daemonExiting &&
    Date.now() >= wslUncBackoffUntil;

  if (canContinueWarmup && !tokenAnalyticsWarmupTimer) {
    tokenAnalyticsWarmupTimer = setTimeout(() => {
      tokenAnalyticsWarmupTimer = null;
      if (
        daemonExiting ||
        !activeConfig.enabled ||
        !activeConfig.modules.tokenAnalytics ||
        inFlightTokenAnalyticsPromise ||
        inFlightBgWarmupPromise ||
        Date.now() < wslUncBackoffUntil
      ) {
        return;
      }
      void runTokenAnalyticsBgWarmup(endpoint, maxDays);
    }, 2000);
    if (typeof tokenAnalyticsWarmupTimer.unref === 'function') tokenAnalyticsWarmupTimer.unref();
  }

  if (_bgWarmup) {
    return {
      ok: true,
      warmupOnly: true,
      newlyCachedCount,
      deferredDbs: uncDeferredCount,
      warmupPending: Boolean(canContinueWarmup || tokenAnalyticsWarmupTimer)
    };
  }

  const cutoffSec = maxDays > 0 ? nowSec - maxDays * 86400 : 0;

  const rawMetaById = new Map();
  for (const parsed of parsedDbs) {
    const id = parsed.dbId;
    const sum = summaries.get(id);

    const parentId = sum?.parentId || parsed.trajMeta.parentId || '';
    const rawRoot = parsed.trajMeta.rootId || '';
    const agentName = sum?.agentName || parsed.trajMeta.subagentType || '';
    const isSubagent = Boolean(
      (sum && sum.nestingDepth > 0) ||
        parentId ||
        agentName ||
        (rawRoot && rawRoot !== id)
    );
    const source = sum?.source || 'desktop';
    const workspaceUris = sum?.workspaceUris || parsed.trajMeta.workspaceUri || '';
    const projectId = sum?.projectId || parsed.trajMeta.projectId || '';
    const proj = taNormalizeProjectInfo(workspaceUris, projectId);

    rawMetaById.set(id, {
      id,
      title: sum?.title || '',
      source,
      agentName,
      parentId,
      rawRoot,
      isSubagent,
      proj,
      parsed
    });
  }

  const resolvedMetaById = new Map();
  const projectRegistry = new Map();

  function resolveRootId(id) {
    const seen = new Set();
    let cur = id;
    while (cur && !seen.has(cur)) {
      seen.add(cur);
      const m = rawMetaById.get(cur);
      if (!m) break;
      if (m.parentId && rawMetaById.has(m.parentId) && m.parentId !== cur) {
        cur = m.parentId;
        continue;
      }
      if (m.rawRoot && rawMetaById.has(m.rawRoot) && m.rawRoot !== cur) {
        cur = m.rawRoot;
        continue;
      }
      return cur;
    }
    const m = rawMetaById.get(id);
    return m?.parentId || m?.rawRoot || id;
  }

  for (const [id, m] of rawMetaById.entries()) {
    const rootId = resolveRootId(id);
    let proj = m.proj;
    if (proj.key === '__none__' && rootId !== id && rawMetaById.has(rootId)) {
      proj = rawMetaById.get(rootId).proj;
    }
    if (!projectRegistry.has(proj.key)) {
      projectRegistry.set(proj.key, {
        key: proj.key,
        path: proj.path,
        isTemp: proj.isTemp,
        votes: new Map()
      });
    }
    const reg = projectRegistry.get(proj.key);
    reg.votes.set(proj.rawBasename, (reg.votes.get(proj.rawBasename) || 0) + 1);
    if (!reg.path && proj.path) reg.path = proj.path;

    const fallbackTitle = m.isSubagent
      ? `${m.agentName || 'subagent'} 子任务 (${id.slice(0, 8)})`
      : `会话 ${id.slice(0, 8)}`;

    resolvedMetaById.set(id, {
      id,
      title: m.title || fallbackTitle,
      source: m.source,
      agentName: m.agentName,
      parentId: m.parentId || (m.isSubagent && rootId !== id ? rootId : ''),
      rootId,
      isSubagent: m.isSubagent,
      projectKey: proj.key,
      parsed: m.parsed
    });
  }

  const projVotes = new Map([...projectRegistry.entries()].map(([k, v]) => [k, v.votes]));
  const canonicalProjectNames = taChooseCanonicalProjectNames(projVotes);

  const projects = [...projectRegistry.values()]
    .map((p) => ({
      key: p.key,
      name: p.key === '__none__' ? '未绑定项目' : p.key === '__tmp__' ? '临时目录 (/tmp)' : canonicalProjectNames.get(p.key),
      path: p.path,
      isTemp: p.isTemp
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
  const projNameByKey = new Map(projects.map((p) => [p.key, p.name]));

  const factsMap = new Map();
  const conversations = {};
  const dailyMap = new Map();
  let totalCalls = 0;

  for (const meta of resolvedMetaById.values()) {
    const windowCalls = cutoffSec > 0 ? meta.parsed.calls.filter((c) => c.ts >= cutoffSec) : meta.parsed.calls;
    if (windowCalls.length === 0) continue;

    let lastTs = 0;
    const modelSet = new Set();

    for (const c of windowCalls) {
      totalCalls += 1;
      if (c.ts > lastTs) lastTs = c.ts;
      modelSet.add(c.model);

      const callIsSubagent = meta.isSubagent || Boolean(c.subagentType);
      const rawSubType =
        c.subagentType === 'worker' && meta.agentName ? meta.agentName : c.subagentType || meta.agentName;
      const subagentType = callIsSubagent ? rawSubType || 'subagent' : '';
      const scenario = taResolveCallScenario(c.baseScenario, callIsSubagent, meta.source);
      const date = taToLocalDateString(c.ts || meta.parsed.mtimeSec);
      const fKey = `${date}\x00${meta.id}\x00${c.model}\x00${c.pool}\x00${scenario}\x00${subagentType}`;
      let fact = factsMap.get(fKey);
      if (!fact) {
        fact = {
          date,
          cid: meta.id,
          model: c.model,
          pool: c.pool,
          scenario,
          subagentType,
          calls: 0,
          inTok: 0,
          cacheRead: 0,
          outTok: 0,
          thinkTok: 0,
          respTok: 0,
          total: 0,
          weighted: 0,
          billable: 0
        };
        factsMap.set(fKey, fact);
      }
      fact.calls += 1;
      fact.inTok += c.inTok;
      fact.cacheRead += c.cacheRead;
      fact.outTok += c.outTok;
      fact.thinkTok += c.thinkTok;
      fact.respTok += c.respTok;
      fact.total += c.total;
      fact.weighted += c.weighted;
      fact.billable += c.billable;

      let dAcc = dailyMap.get(date);
      if (!dAcc) {
        dAcc = { date, calls: 0, inTok: 0, cacheRead: 0, outTok: 0, total: 0, weighted: 0, billable: 0 };
        dailyMap.set(date, dAcc);
      }
      dAcc.calls += 1;
      dAcc.inTok += c.inTok;
      dAcc.cacheRead += c.cacheRead;
      dAcc.outTok += c.outTok;
      dAcc.total += c.total;
      dAcc.weighted += c.weighted;
      dAcc.billable += c.billable;
    }

    conversations[meta.id] = {
      id: meta.id,
      title: meta.title,
      projectKey: meta.projectKey,
      projectName: projNameByKey.get(meta.projectKey) || '未绑定项目',
      source: meta.source,
      isSubagent: meta.isSubagent,
      agentName: meta.agentName,
      parentId: meta.parentId,
      rootId: meta.rootId,
      lastTs,
      models: [...modelSet]
    };
  }

  const facts = [...factsMap.values()].sort((a, b) => {
    if (b.date !== a.date) return b.date.localeCompare(a.date);
    return b.weighted - a.weighted;
  });
  const dailySummary = [...dailyMap.values()].sort((a, b) => a.date.localeCompare(b.date));

  const usedProjectKeys = new Set(Object.values(conversations).map((c) => c.projectKey));
  const activeProjects = projects.filter((p) => usedProjectKeys.has(p.key));

  return {
    version: 1,
    generatedAt: new Date(nowSec * 1000).toISOString(),
    nowSec,
    defaultMetric: 'weighted',
    elapsedMs: Number((performance.now() - t0).toFixed(2)),
    stats: {
      dbCount: Math.max(allKnownDbIds.size, parsedDbs.length, dbEntries.length),
      scannedDbs: parsedDbs.length,
      failedDbs: failedDbs.length,
      deferredDbs: uncDeferredCount,
      warmupPending: Boolean(canContinueWarmup || tokenAnalyticsWarmupTimer),
      totalCalls,
      conversationCount: Object.keys(conversations).length,
      projectCount: activeProjects.length,
      cacheHits,
      cacheMisses
    },
    projects: activeProjects,
    conversations,
    facts,
    dailySummary
  };
}

function runTokenAnalyticsBgWarmup(endpoint, maxDays = 365) {
  if (inFlightBgWarmupPromise || inFlightTokenAnalyticsPromise) {
    return inFlightBgWarmupPromise;
  }
  tokenAnalyticsBgAbort = false;
  const bgRun = queryTokenAnalytics(endpoint, { maxDays, force: false, _bgWarmup: true })
    .catch(() => {})
    .finally(() => {
      if (inFlightBgWarmupPromise === bgRun) {
        inFlightBgWarmupPromise = null;
      }
    });
  inFlightBgWarmupPromise = bgRun;
  return bgRun;
}

function runTokenAnalyticsQuery(endpoint, opts = {}) {
  const isSilentPoll = Boolean(opts.silent && !opts.force);
  if (!isSilentPoll && tokenAnalyticsWarmupTimer) {
    clearTimeout(tokenAnalyticsWarmupTimer);
    tokenAnalyticsWarmupTimer = null;
  }
  const key = `${endpoint?.channel || 'default'}|${endpoint?.conversationsDir || ''}|${opts.maxDays || 365}`;
  if (!opts.force && inFlightTokenAnalyticsPromise && inFlightTokenAnalyticsKey === key) {
    return inFlightTokenAnalyticsPromise;
  }
  if (!isSilentPoll && inFlightBgWarmupPromise) {
    tokenAnalyticsBgAbort = true;
  }
  if (opts.force && inFlightTokenAnalyticsPromise) {
    tokenAnalyticsFgAbortSeq += 1;
  }
  const myFgSeq = tokenAnalyticsFgAbortSeq;
  const prevFgPromise = inFlightTokenAnalyticsPromise;
  const prevBgPromise = inFlightBgWarmupPromise;
  const run = (async () => {
    if (prevBgPromise) {
      try {
        await prevBgPromise;
      } catch {}
    }
    if (!isSilentPoll) {
      tokenAnalyticsBgAbort = false;
    }
    if (prevFgPromise) {
      try {
        await prevFgPromise;
      } catch {}
    }
    return queryTokenAnalytics(endpoint, { ...opts, _fgSeq: myFgSeq });
  })();
  inFlightTokenAnalyticsKey = key;
  inFlightTokenAnalyticsPromise = run;
  run
    .finally(() => {
      if (inFlightTokenAnalyticsPromise === run) {
        inFlightTokenAnalyticsPromise = null;
        inFlightTokenAnalyticsKey = '';
      }
    })
    .catch(() => {});
  return run;
}


const CASCADE_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_WATCHED_CASCADES = 12;

function normalizeCascadeIdList(raw) {
  const candidates = [];
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string') candidates.push(item);
    }
  } else if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed) {
      let decoded = trimmed;
      try {
        decoded = decodeURIComponent(trimmed);
      } catch {}
      for (const part of decoded.split(/[+,]/)) {
        candidates.push(part);
      }
    }
  }
  const seen = new Set();
  const out = [];
  for (const item of candidates) {
    const clean = String(item || '').trim().toLowerCase();
    if (!CASCADE_UUID_RE.test(clean) || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= MAX_WATCHED_CASCADES) break;
  }
  return out;
}

function parseMetricsSubscriptionPayload(rawPayload) {
  const raw = String(rawPayload ?? '').trim();
  if (!raw) return { valid: false, ids: [] };
  if (raw.startsWith('[')) {
    try {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        return { valid: true, ids: normalizeCascadeIdList(arr) };
      }
    } catch {}
    return { valid: false, ids: [] };
  }
  const ids = normalizeCascadeIdList(raw);
  return { valid: ids.length > 0, ids };
}

function resolveWslCandidatePathsForPosixPath(decodedPosixPath, endpoint = null) {
  if (process.platform !== 'win32') return [];
  const posix = String(decodedPosixPath || '');
  if (!posix.startsWith('/') || posix.includes('\0')) return [];

  const mntMatch = posix.match(/^\/mnt\/([a-zA-Z])(?:\/(.*))?$/);
  if (mntMatch) {
    const drive = mntMatch[1].toUpperCase();
    const rest = (mntMatch[2] || '').replace(/\//g, '\\');
    return [`${drive}:\\${rest}`];
  }

  if (/^\/(?:\/|[A-Za-z]:(?:\/|$))/.test(posix) || !/^\/[A-Za-z0-9._-]+\/[^\0\r\n]+$/.test(posix)) {
    return [];
  }

  const candidateDistros = [];
  const addDistro = (name) => {
    const clean = String(name || '').trim();
    if (!clean || /^docker-desktop/i.test(clean) || !/^[A-Za-z0-9._-]+$/.test(clean)) return;
    if (!candidateDistros.includes(clean)) candidateDistros.push(clean);
  };

  if (endpoint && endpoint.portFile) {
    const wslStatePath = path.join(path.dirname(endpoint.portFile), 'wsl_state.json');
    const wslState = readJsonSafe(wslStatePath, {});
    addDistro(wslState?.distro || wslState?.distroName || wslState?.defaultDistro);
  }
  addDistro(process.env.ANTIGRAVITY_WSL_DISTRO);
  for (const d of resolveWslDistrosFromRegistry()) {
    addDistro(d);
  }
  if (candidateDistros.length === 0) return [];

  const runningWsl = resolveRunningWslDistros();
  const activeDistros = runningWsl.ok
    ? candidateDistros.filter((d) => runningWsl.distros.has(d.toLowerCase()))
    : [];
  if (activeDistros.length === 0) return [];

  const winRel = posix.replace(/\//g, '\\');
  const out = [];
  for (const distro of activeDistros) {
    out.push(`\\\\wsl.localhost\\${distro}${winRel}`);
    out.push(`\\\\wsl$\\${distro}${winRel}`);
  }
  return out;
}

function resolveSafeLocalFileFromUrl(rawUrl, endpoint = null) {
  if (typeof rawUrl !== 'string') {
    return { ok: false, reason: 'invalid_payload_type' };
  }
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 4096 || /[\0\r\n]/.test(trimmed)) {
    return { ok: false, reason: 'invalid_payload_format' };
  }

  let u;
  try {
    u = new URL(trimmed);
  } catch {
    return { ok: false, reason: 'invalid_url' };
  }
  if (u.protocol !== 'file:' || u.username || u.password) {
    return { ok: false, reason: 'disallowed_scheme_or_auth' };
  }
  u.search = '';
  u.hash = '';
  u.pathname = u.pathname.replace(/^\/([A-Za-z])%3A(\/|$)/i, '/$1:$2');

  const hostLow = (u.hostname || '').toLowerCase();
  const candidatePaths = [];
  if (hostLow === '' || hostLow === 'localhost') {
    let directPath = '';
    try {
      directPath = fileURLToPath(u);
    } catch {
      directPath = '';
    }
    if (directPath) {
      candidatePaths.push(directPath);
    } else if (process.platform === 'win32') {
      let decoded = '';
      try {
        decoded = decodeURIComponent(u.pathname || '');
      } catch {
        return { ok: false, reason: 'invalid_uri_encoding' };
      }
      if (!decoded || decoded.includes('\0')) {
        return { ok: false, reason: 'invalid_pathname' };
      }
      candidatePaths.push(...resolveWslCandidatePathsForPosixPath(decoded, endpoint));
    }
  } else if (
    process.platform === 'win32' &&
    (hostLow === 'wsl.localhost' || hostLow === 'wsl$' || hostLow === 'wsl%24')
  ) {
    let decoded = '';
    try {
      decoded = decodeURIComponent(u.pathname || '');
    } catch {
      return { ok: false, reason: 'invalid_uri_encoding' };
    }
    if (!/^\/[^/]+\/.+/.test(decoded) || decoded.includes('\0')) {
      return { ok: false, reason: 'invalid_wsl_unc_path' };
    }
    const winRel = decoded.replace(/\//g, '\\');
    const hosts = hostLow === 'wsl.localhost' ? ['wsl.localhost', 'wsl$'] : ['wsl$', 'wsl.localhost'];
    for (const h of hosts) {
      candidatePaths.push(`\\\\${h}${winRel}`);
    }
  } else {
    return { ok: false, reason: 'disallowed_file_host' };
  }

  if (candidatePaths.length === 0) {
    return { ok: false, reason: 'no_candidate_path' };
  }

  let realPath = '';
  for (const cand of candidatePaths) {
    if (!cand || typeof cand !== 'string' || cand.includes('\0')) continue;
    try {
      realPath = fs.realpathSync(cand);
      if (realPath) break;
    } catch {}
  }
  if (!realPath) {
    return { ok: false, reason: 'realpath_failed' };
  }

  if (!/^(?:[A-Za-z]:[\\/]|\\\\|\/)/.test(realPath) || /[\0\r\n]/.test(realPath)) {
    return { ok: false, reason: 'invalid_resolved_path' };
  }

  if (process.platform === 'win32' && realPath.replace(/^[A-Za-z]:/, '').includes(':')) {
    return { ok: false, reason: 'ntfs_ads_forbidden' };
  }

  let st;
  try {
    st = fs.statSync(realPath);
  } catch {
    return { ok: false, reason: 'stat_failed' };
  }
  if (!st.isFile()) {
    return { ok: false, reason: 'not_regular_file' };
  }

  return { ok: true, realPath };
}

function resolveSafeBrowserPreviewFileUrl(rawPayload, endpoint = null) {
  const fileRes = resolveSafeLocalFileFromUrl(rawPayload, endpoint);
  if (!fileRes.ok) return fileRes;

  const { realPath } = fileRes;
  const ext = path.extname(realPath);
  if (!BROWSER_PREVIEW_EXT_WHITELIST_RE.test(ext)) {
    return { ok: false, reason: 'extension_not_allowed', ext };
  }

  const safeFileUrl = pathToFileURL(realPath).href;
  if (!safeFileUrl.startsWith('file://') || /[\0\r\n]/.test(safeFileUrl)) {
    return { ok: false, reason: 'invalid_safe_file_url' };
  }
  return { ok: true, realPath, safeFileUrl };
}

function launchSafeFileUrlInDefaultBrowser(safeFileUrl) {
  if (!safeFileUrl || typeof safeFileUrl !== 'string') return;
  if (process.platform === 'win32') {
    execFile('rundll32.exe', ['url.dll,FileProtocolHandler', safeFileUrl], { windowsHide: true }, () => {});
  } else if (process.platform === 'darwin') {
    execFile('open', [safeFileUrl], () => {});
  } else {
    execFile('xdg-open', [safeFileUrl], () => {});
  }
}

function launchSafeFileInDetectedEditor(rawPayload, endpoint = null) {
  if (typeof rawPayload !== 'string' || rawPayload.length > 4608) {
    return { ok: false, reason: 'invalid_payload' };
  }
  let req;
  try {
    req = JSON.parse(rawPayload);
  } catch {
    return { ok: false, reason: 'invalid_json' };
  }
  const editorId = typeof req?.id === 'string' ? req.id.trim().toLowerCase() : '';
  const editors = detectInstalledExternalEditors();
  const editor = editors.byId.get(editorId);
  if (!editor || !editor.execPath) {
    return { ok: false, reason: 'editor_not_installed' };
  }
  if (!fs.existsSync(editor.execPath)) {
    return { ok: false, reason: 'editor_missing_on_disk' };
  }

  const fileRes = resolveSafeLocalFileFromUrl(req?.fileUrl, endpoint);
  if (!fileRes.ok) return fileRes;

  const { realPath } = fileRes;
  const rawLine = Number(req?.line);
  const line = Number.isInteger(rawLine) && rawLine > 0 && rawLine <= 10000000 ? rawLine : 0;

  let editorArgs;
  if (editor.family === 'jetbrains') {
    editorArgs = line > 0 ? ['--line', String(line), realPath] : [realPath];
  } else if (editor.family === 'zed') {
    editorArgs = [line > 0 ? `${realPath}:${line}:1` : realPath];
  } else if (editor.family === 'sublime') {
    editorArgs = [line > 0 ? `${realPath}:${line}` : realPath];
  } else {
    editorArgs = ['--goto', line > 0 ? `${realPath}:${line}:1` : realPath];
  }

  const cleanEnv = { ...process.env };
  delete cleanEnv.ELECTRON_RUN_AS_NODE;

  if (process.platform === 'darwin' && editor.isMacApp) {
    execFile('/usr/bin/open', ['-a', editor.execPath, '--args', ...editorArgs], { env: cleanEnv }, () => {});
  } else {
    execFile(editor.execPath, editorArgs, { windowsHide: true, env: cleanEnv }, () => {});
  }
  return { ok: true, editorId, realPath, line };
}



let lastBundleDigest = '';
let cachedCustomFonts = { sig: '', probedAt: 0, list: [] };

const BUILTIN_FONT_PREFIX_RE = /^(?:Anthropic|Sarasa|PingFang|Hiragino|Heiti|Songti|Kaiti|Menlo|Monaco|SF Mono|Google Sans)/i;

function readTtfFamilyName(filePath) {
  try {
    const st = fs.statSync(filePath, { throwIfNoEntry: false });
    if (!st || !st.isFile() || st.size < 64) return '';
    const readSize = Math.min(st.size, 262144);
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.allocUnsafe(readSize);
    let bytesRead = 0;
    try {
      bytesRead = fs.readSync(fd, buf, 0, readSize, 0);
    } finally {
      fs.closeSync(fd);
    }
    if (bytesRead < 32) return '';

    let sfntOff = 0;
    const tag4 = buf.toString('ascii', 0, 4);
    if (tag4 === 'ttcf' && bytesRead >= 16) {
      const numFonts = buf.readUInt32BE(8);
      if (numFonts > 0) sfntOff = buf.readUInt32BE(12);
    }
    if (sfntOff + 12 > bytesRead) return '';
    const numTables = buf.readUInt16BE(sfntOff + 4);
    let nameOff = 0;
    let nameLen = 0;
    for (let i = 0; i < numTables; i++) {
      const rec = sfntOff + 12 + i * 16;
      if (rec + 16 > bytesRead) break;
      if (buf.toString('ascii', rec, rec + 4) === 'name') {
        nameOff = buf.readUInt32BE(rec + 8);
        nameLen = buf.readUInt32BE(rec + 12);
        break;
      }
    }
    if (!nameOff || nameOff + 6 > bytesRead) return '';
    const count = buf.readUInt16BE(nameOff + 2);
    const stringOff = buf.readUInt16BE(nameOff + 4);
    const storageBase = nameOff + stringOff;
    let pref16 = '';
    let pref1 = '';
    for (let i = 0; i < count; i++) {
      const rec = nameOff + 6 + i * 12;
      if (rec + 12 > bytesRead) break;
      const platformID = buf.readUInt16BE(rec);
      const nameID = buf.readUInt16BE(rec + 6);
      if (nameID !== 1 && nameID !== 16) continue;
      const strLen = buf.readUInt16BE(rec + 8);
      const strRel = buf.readUInt16BE(rec + 10);
      const absStart = storageBase + strRel;
      if (strLen <= 0 || absStart + strLen > bytesRead || (nameLen > 0 && strRel + strLen > nameLen + 64)) continue;
      let decoded = '';
      if (platformID === 3 || platformID === 0) {
        const slice = buf.subarray(absStart, absStart + strLen);
        const swapped = Buffer.allocUnsafe(slice.length - (slice.length % 2));
        for (let b = 0; b + 1 < slice.length; b += 2) {
          swapped[b] = slice[b + 1];
          swapped[b + 1] = slice[b];
        }
        decoded = swapped.toString('utf16le');
      } else if (platformID === 1) {
        decoded = buf.subarray(absStart, absStart + strLen).toString('utf8');
      }
      decoded = decoded.replace(/['"\\;\r\n{}\u0000]/g, '').trim();
      if (!decoded) continue;
      if (nameID === 16) {
        pref16 = decoded;
        if (platformID === 3) break;
      } else if (!pref1 || platformID === 3) {
        pref1 = decoded;
      }
    }
    return pref16 || pref1;
  } catch {
    return '';
  }
}

function detectCustomUserFonts() {
  const dirs = [path.join(os.homedir(), 'Library', 'Fonts'), '/Library/Fonts'];
  const sig = dirs.map(getFileMtimeSig).join('|');
  const now = Date.now();
  if (cachedCustomFonts.sig === sig && now - cachedCustomFonts.probedAt < 60000) {
    return cachedCustomFonts.list;
  }
  const seen = new Set();
  const out = [];
  for (const dir of dirs) {
    let entries = [];
    try {
      if (!fs.existsSync(dir)) continue;
      entries = fs.readdirSync(dir);
    } catch {
      continue;
    }
    for (const fn of entries) {
      if (!/\.(?:ttf|otf|ttc)$/i.test(fn)) continue;
      if (BUILTIN_FONT_PREFIX_RE.test(fn)) continue;
      const full = path.join(dir, fn);
      let fam = readTtfFamilyName(full);
      if (!fam) {
        fam = fn.replace(/\.(?:ttf|otf|ttc)$/i, '').replace(/[-_](?:Regular|Bold|Medium|Light|SemiBold|Italic)$/i, '').replace(/['"\\;\r\n{}\u0000]/g, '').trim();
      }
      if (!fam || BUILTIN_FONT_PREFIX_RE.test(fam)) continue;
      const low = fam.toLowerCase();
      if (seen.has(low)) continue;
      seen.add(low);
      out.push(fam);
      if (out.length >= 60) break;
    }
    if (out.length >= 60) break;
  }
  out.sort((a, b) => a.localeCompare(b));
  cachedCustomFonts = { sig, probedAt: now, list: out };
  return out;
}

function normalizeLightPresetLocal(rawVal) {
  const s = String(rawVal || '').trim().toLowerCase();
  if (s === 'cosmos' || s === 'cosmic' || s === '宇宙双境' || s === '白夜星云' || s === '深空星渊') return 'cosmos';
  if (s === 'morandi' || s === '莫兰迪' || s === '莫兰迪色') return 'morandi';
  if (s === 'absolutely' || s === 'claude-orange' || s === 'absolutely!' || s === 'absolutely！') return 'absolutely';
  if (s === 'claude-desktop-purewhite' || s === 'claude-desktop-official' || s === 'claudedesktop 净白') return 'claude-desktop-purewhite';
  if (s === 'vintage-deep' || s === 'absoulutely-chuanban' || s === '复古深色') return 'vintage-deep';
  return 'native';
}

function normalizeDarkPresetLocal(rawVal) {
  const s = String(rawVal || '').trim().toLowerCase();
  if (s === 'cosmos' || s === 'cosmic' || s === '宇宙双境' || s === '深空星渊' || s === '白夜星云') return 'cosmos';
  if (s === 'claude-warm' || s === 'warm-paper-night' || s === 'claude-night' || s === '暖炭') return 'claude-warm';
  return 'onyx';
}

function readUserBundle() {
  const userCfg = readJsonSafe(path.join(USER_DIR, 'config.json'), {});
  const enabled = userCfg.enabled !== false;
  const preset = normalizeLightPresetLocal(userCfg.preset || 'native');
  const darkPreset = normalizeDarkPresetLocal(userCfg.darkPreset || 'onyx');
  const rawLocale = String(userCfg.installedLocale || 'zh-CN').trim() || 'zh-CN';
  const installedLocale = rawLocale === 'none' || rawLocale === 'zh-CN' ? rawLocale : 'zh-CN';
  const rawCtxLimit = Number(userCfg.contextLimit);
  const contextLimit = Number.isFinite(rawCtxLimit) && rawCtxLimit > 0 ? rawCtxLimit : 256000;
  const rawCtxOverride = Number(userCfg.contextLimitOverride);
  const contextLimitOverride = Number.isFinite(rawCtxOverride) && rawCtxOverride > 0 ? rawCtxOverride : 0;
  const rawMetricsMode = String(userCfg.metricsMode || 'compact').trim().toLowerCase();
  const metricsMode = rawMetricsMode === 'full' || rawMetricsMode === 'legacy' ? 'full' : 'compact';

  const rawDefaultAmbient = String(userCfg.defaultAmbient || userCfg.ambientEffect || 'off').trim().toLowerCase();
  const defaultAmbient = (rawDefaultAmbient === 'snow' || rawDefaultAmbient === 'stardust' || rawDefaultAmbient === 'sakura' || rawDefaultAmbient === 'autumn')
    ? rawDefaultAmbient
    : 'off';

  const rawModules = Object.assign({}, userCfg.features || {}, userCfg.modules || {});
  if (typeof rawModules.metricsCapsule === 'boolean' && typeof rawModules.metrics !== 'boolean') {
    rawModules.metrics = rawModules.metricsCapsule;
  }
  const modules = Object.assign(
    {
      metrics: true,
      tokenAnalytics: true,
      composerWaxSeal: true,
      contextMenu: true,
      deadlockHealer: true,
      coldBootHealer: false,
      zoomShortcuts: true,
      cdpAutoRelaunch: false,
      googleFonts: false,
      customCss: true,
      customJs: true,
      quotaBar: true,
      nextPrompt: true,
      patchUpdateCheck: true
    },
    rawModules
  );
  // 强制保持安全约束：绝不在国内网络拉取外链字体，不使用 CDP 冷启动兜底重启
  modules.googleFonts = false;
  modules.coldBootHealer = false;
  modules.cdpAutoRelaunch = false;
  if (!DatabaseSync) {
    modules.metrics = false;
    modules.tokenAnalytics = false;
  }
  modules.metricsCapsule = modules.metrics;

  if (
    activeConfig &&
    (contextLimit !== activeConfig.contextLimit ||
      contextLimitOverride !== activeConfig.contextLimitOverride ||
      metricsMode !== activeConfig.metricsMode)
  ) {
    metricsCache.clear();
    lastBestEffortPayloadCache.clear();
    metricsConfigEpoch += 1;
  }

  const themeVars = userCfg.themeVars && typeof userCfg.themeVars === 'object' ? userCfg.themeVars : {};
  const darkThemeVars = userCfg.darkThemeVars && typeof userCfg.darkThemeVars === 'object' ? userCfg.darkThemeVars : {};
  const customEditors = Array.isArray(userCfg.installedEditors) ? userCfg.installedEditors : [];
  const customCss = modules.customCss !== false ? readTextSafe(path.join(USER_DIR, 'custom.css'), '') : '';
  const customJs = modules.customJs !== false ? readTextSafe(path.join(USER_DIR, 'custom.js'), '') : '';
  const earlyCustomJs = modules.customJs !== false ? readTextSafe(path.join(USER_DIR, 'early_custom.js'), '') : '';
  const customJsHash = customJs ? crypto.createHash('sha256').update(customJs).digest('hex').slice(0, 16) : '';

  let installedEditors = [];
  try {
    installedEditors = getExternalEditorsBundleState().publicList || [];
  } catch {
    installedEditors = [];
  }
  const customFonts = detectCustomUserFonts();
  const nextPromptCfgRaw = userCfg.nextPrompt && typeof userCfg.nextPrompt === 'object' ? userCfg.nextPrompt : {};
  const npCfgResolved = resolveNextPromptConfig(nextPromptCfgRaw);
  const rehydrateEnabled = readRehydrateHookEnabled();

  activeConfig = {
    enabled,
    channel: 'stable',
    preset,
    darkPreset,
    installedLocale,
    metricsMode,
    contextLimit,
    contextLimitOverride,
    modules,
    themeVars,
    darkThemeVars,
    nextPrompt: nextPromptCfgRaw,
    autoCheckPatchUpdates: userCfg.autoCheckPatchUpdates !== false,
    endpoints: [LOCAL_ENDPOINT]
  };

  return {
    version: BASE_VERSION,
    enabled,
    preset,
    darkPreset,
    installedLocale,
    metricsMode,
    contextLimit,
    contextLimitOverride,
    modules,
    themeVars,
    darkThemeVars,
    customCss,
    customJs,
    earlyCustomJs,
    customJsHash,
    installedEditors,
    customFonts,
    rehydrateEnabled,
    defaultAmbient,
    nextPromptHasApiKey: Boolean(npCfgResolved.apiKey),
    nextPromptModel: npCfgResolved.model,
    config: {
      enabled,
      preset,
      darkPreset,
      installedLocale,
      metricsMode,
      contextLimit,
      contextLimitOverride,
      modules,
      themeVars,
      darkThemeVars,
      installedEditors: customEditors,
      rehydrateEnabled,
      defaultAmbient,
      nextPromptHasApiKey: Boolean(npCfgResolved.apiKey),
      nextPromptModel: npCfgResolved.model
    },
    sqliteAvailable: Boolean(DatabaseSync)
  };
}

const HOOKS_CONFIG_PATH = path.join(os.homedir(), '.gemini', 'config', 'hooks.json');
const REHYDRATE_HOOK_KEY = 'ag-post-compact-rehydrate';
const REHYDRATE_SCRIPT_PATH = path.join(USER_DIR, 'rehydrate_after_compact.py');

function readRehydrateHookEnabled() {
  try {
    if (!fs.existsSync(HOOKS_CONFIG_PATH)) return false;
    const raw = fs.readFileSync(HOOKS_CONFIG_PATH, 'utf8');
    if (!raw || !raw.trim()) return false;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return false;
    const entry = parsed[REHYDRATE_HOOK_KEY];
    return Boolean(entry && entry.enabled !== false);
  } catch {
    return false;
  }
}

function setRehydrateHookEnabled(enabled) {
  const nextEnabled = Boolean(enabled);
  try {
    const dir = path.dirname(HOOKS_CONFIG_PATH);
    fs.mkdirSync(dir, { recursive: true });
    let cfg = {};
    if (fs.existsSync(HOOKS_CONFIG_PATH)) {
      const raw = fs.readFileSync(HOOKS_CONFIG_PATH, 'utf8');
      if (raw && raw.trim()) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          cfg = parsed;
        }
      }
    }
    cfg[REHYDRATE_HOOK_KEY] = {
      enabled: nextEnabled,
      PreInvocation: [
        {
          type: 'command',
          command: `/usr/bin/python3 "${REHYDRATE_SCRIPT_PATH}"`,
          timeout: 10
        }
      ]
    };
    const tmpPath = `${HOOKS_CONFIG_PATH}.tmp.${process.pid}`;
    atomicWriteTextFileSync(tmpPath, HOOKS_CONFIG_PATH, JSON.stringify(cfg, null, 2) + '\n');
    return { ok: true, enabled: nextEnabled };
  } catch (err) {
    return { ok: false, enabled: readRehydrateHookEnabled(), error: err?.message || String(err || 'hooks update failed') };
  }
}

const NP_ABSTENTION_RE = /^(?:no_suggestion|none|n\/a|null|empty|skip|\(none\)|无建议|留空)$/i;
const NP_FILLER_RE = /^(?:继续|继续吧|请继续|好的|好|行|收到|谢谢|感谢|明白|ok|okay|continue|go ahead|proceed|thanks|thank you|looks good|sounds good|yes|no|done)\s*[。.!！?？]*$/i;
const npPredictionCache = new Map();

function redactPredictionText(rawText) {
  if (typeof rawText !== 'string' || !rawText) return '';
  return rawText
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]{12,}/gi, 'Bearer [REDACTED]')
    .replace(/\b(?:ya29\.[A-Za-z0-9_-]{16,}|AIza[A-Za-z0-9_-]{20,}|sk-[A-Za-z0-9_-]{12,}|gh[pousr]_[A-Za-z0-9]{12,}|github_pat_[A-Za-z0-9_]{12,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{10,}|1\/\/[A-Za-z0-9_-]{16,})\b/g, '[REDACTED_SECRET]')
    .replace(/\beyJ[A-Za-z0-9_-]{4,}\.eyJ[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\b/g, '[REDACTED_JWT]')
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[REDACTED_EMAIL]')
    .replace(/\r\n/g, '\n')
    .trim();
}

function parseTaskChecklistMd(markdown) {
  const completed = [];
  const inProgress = [];
  const pending = [];
  const lines = String(markdown || '').split(/\r?\n/);
  for (const line of lines) {
    const m = line.match(/^\s*(?:[-*]|\d+\.)\s*\[([ xX/])\]\s*(.+)$/);
    if (!m) continue;
    const mark = m[1];
    const item = redactPredictionText(m[2].replace(/<!--.*?-->/g, '').trim());
    if (!item) continue;
    if (mark === 'x' || mark === 'X') completed.push(item);
    else if (mark === '/') inProgress.push(item);
    else pending.push(item);
  }
  return { completed, inProgress, pending };
}

function detectDominantLang(text) {
  const s = String(text || '');
  return /[\u4e00-\u9fa5]/.test(s) ? 'zh-CN' : 'en';
}

function sanitizeNextPromptSuggestion(rawOutput, taskChecklist) {
  if (typeof rawOutput !== 'string') return '';
  let text = rawOutput
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text || NP_ABSTENTION_RE.test(text)) return '';
  text = text
    .replace(/^[-*•\d.)]+\s+/, '')
    .replace(/^["'`「『]+|["'`」』]+$/g, '')
    .trim();
  if (!text || NP_ABSTENTION_RE.test(text) || NP_FILLER_RE.test(text)) return '';
  if (text.length > 120) return '';

  const normSug = text.toLowerCase().replace(/[\s，。,.!！?？:：]/g, '');
  const doneList = Array.isArray(taskChecklist?.completed) ? taskChecklist.completed : [];
  for (const doneItem of doneList) {
    const normDone = String(doneItem || '').toLowerCase().replace(/[\s，。,.!！?？:：]/g, '');
    if (normDone && normDone.length >= 6 && (normSug === normDone || normSug.includes(normDone) || normDone.includes(normSug))) {
      return '';
    }
  }
  return text;
}

function unwrapUserTranscriptText(rawContent) {
  const s = String(rawContent || '');
  const m = s.match(/<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/);
  const clean = m ? m[1] : s.replace(/<ADDITIONAL_METADATA>[\s\S]*?<\/ADDITIONAL_METADATA>/g, '');
  return redactPredictionText(clean);
}

function extractConversationTurnContext(cascadeId) {
  const cid = String(cascadeId || '').trim().toLowerCase();
  if (!/^[0-9a-f-]{8,64}$/i.test(cid)) return null;
  const convDir = path.join(GEMINI_DIR, 'brain', cid);
  const transcriptPath = path.join(convDir, '.system_generated', 'logs', 'transcript.jsonl');
  let entries = [];
  try {
    const st = fs.statSync(transcriptPath, { throwIfNoEntry: false });
    if (!st || !st.isFile() || st.size === 0) return null;
    const readBytes = Math.min(st.size, 98304);
    const fd = fs.openSync(transcriptPath, 'r');
    const buf = Buffer.allocUnsafe(readBytes);
    try {
      fs.readSync(fd, buf, 0, readBytes, st.size - readBytes);
    } finally {
      fs.closeSync(fd);
    }
    const rawStr = buf.toString('utf8');
    const lines = rawStr.split(/\r?\n/);
    const startIdx = st.size > readBytes ? 1 : 0;
    for (let i = startIdx; i < lines.length; i++) {
      const ln = lines[i].trim();
      if (!ln) continue;
      try {
        entries.push(JSON.parse(ln));
      } catch {}
    }
  } catch {
    return null;
  }

  let lastUserText = '';
  let lastAssistantText = '';
  let lastTurnStatus = 'DONE';
  let recentToolError = '';
  let isBackgroundTurn = false;
  for (let i = entries.length - 1; i >= 0; i--) {
    const obj = entries[i];
    if (!obj || typeof obj !== 'object') continue;
    const typ = String(obj.type || '');
    if (!lastAssistantText && typ === 'PLANNER_RESPONSE') {
      lastTurnStatus = String(obj.status || 'DONE');
      const txt = redactPredictionText(String(obj.content || ''));
      if (txt) lastAssistantText = txt;
    } else if (!recentToolError && typ === 'GENERIC' && !lastUserText) {
      const c = String(obj.content || '');
      if (/Command exited with code (?!0\b)\d+/.test(c) || c.startsWith('Error:')) {
        recentToolError = redactPredictionText(c).slice(0, 260);
      }
    } else if (typ === 'USER_INPUT' && !lastUserText) {
      const rawC = String(obj.content || '');
      if (rawC.includes('[plan review]') || obj.source === 'SYSTEM') {
        isBackgroundTurn = true;
        break;
      }
      const txt = unwrapUserTranscriptText(rawC);
      if (txt) {
        lastUserText = txt.slice(-800);
        break;
      }
    }
  }

  let taskMdRaw = '';
  try {
    const tPath = path.join(convDir, 'task.md');
    const tst = fs.statSync(tPath, { throwIfNoEntry: false });
    if (tst && tst.isFile() && tst.size <= 65536) {
      taskMdRaw = fs.readFileSync(tPath, 'utf8');
    }
  } catch {}
  const taskChecklist = parseTaskChecklistMd(taskMdRaw);
  const language = detectDominantLang(lastUserText || lastAssistantText);

  return {
    cascadeId: cid,
    lastUserText,
    lastAssistantText: lastAssistantText.slice(-1600),
    lastTurnStatus,
    recentToolError,
    isBackgroundTurn,
    taskChecklist,
    language
  };
}

function predictNextPromptLocal(ctx) {
  if (!ctx || !ctx.lastAssistantText || !ctx.lastUserText) return '';
  if (ctx.isBackgroundTurn || ctx.lastTurnStatus === 'ERROR' || ctx.lastTurnStatus === 'STREAMING') return '';
  const tail = String(ctx.lastAssistantText || '').trim().slice(-700);
  const isEn = ctx.language === 'en';

  // 若助手结尾在让用户做 A/B 多选且用户未指定偏好，严格留空不瞎猜
  const tailQuestionZone = tail.slice(-280);
  if (
    /[？?]\s*$/.test(tailQuestionZone) &&
    (/(?:还是|或者|选一下|哪种方式|哪一种|more like|which option|option\s*[a1]|A\s*\/\s*B)/i.test(tailQuestionZone) ||
      (/1\.\s+[^\n]+\n\s*2\.\s+/m.test(tailQuestionZone) && /[？?]\s*$/.test(tailQuestionZone)))
  ) {
    return '';
  }

  // Priority 1: task.md 未完成待办项
  const nextTask = (ctx.taskChecklist?.inProgress?.[0] || ctx.taskChecklist?.pending?.[0] || '').trim();
  if (nextTask && nextTask.length >= 4 && nextTask.length <= 90) {
    const cleanTask = nextTask.replace(/[`*]/g, '').trim();
    const cand = isEn ? `Continue with: ${cleanTask}` : `继续完成：${cleanTask}`;
    const valid = sanitizeNextPromptSuggestion(cand, ctx.taskChecklist);
    if (valid) return valid;
  }

  // Priority 2: 助手结尾明确询问的单一后续动作确认
  if (!isEn) {
    const zhOffer = tailQuestionZone.match(/(?:需要我|要我|要不要|是否需要我|我可以)?(?:顺便|直接)?帮你([^？?\n。!！]{4,50}?)(?:吗|么|行吗|好吗)[？?]?/);
    if (zhOffer && zhOffer[1]) {
      const act = zhOffer[1].trim().replace(/^[，,、\s]+|[，,、\s]+$/g, '');
      if (act && !/(?:还是|或者|选)/.test(act)) {
        const valid = sanitizeNextPromptSuggestion(`好的，帮我${act}`, ctx.taskChecklist);
        if (valid) return valid;
      }
    }
  } else {
    const enOffer = tailQuestionZone.match(/(?:Want|Would you like|Should I) (?:me to )?([^?\n.!]{6,64})\?/i);
    if (enOffer && enOffer[1] && !/\bor\b/i.test(enOffer[1])) {
      const valid = sanitizeNextPromptSuggestion(`Yes, please ${enOffer[1].trim()}`, ctx.taskChecklist);
      if (valid) return valid;
    }
  }

  // Priority 3: 助手结尾推荐的具体验证命令
  const cmdMatches = [...tail.matchAll(/`((?:python3|pytest|npm test|pnpm test|node |git status|git diff|codesign )[^`\n]{2,56})`/g)];
  if (cmdMatches.length > 0 && !/PASS|PASSED|ALL .* PASSED|SYNTAX_OK|CODESIGN_OK/i.test(tail)) {
    const cmd = cmdMatches[cmdMatches.length - 1][1].trim();
    const cand = isEn ? `Run ${cmd} and check the output` : `帮我执行 ${cmd} 看看结果`;
    const valid = sanitizeNextPromptSuggestion(cand, ctx.taskChecklist);
    if (valid) return valid;
  }

  // Priority 4: 存在未解决的命令/工具报错
  if (ctx.recentToolError) {
    const cand = isEn ? 'Diagnose and fix the error above' : '帮我排查并修复上面的报错';
    const valid = sanitizeNextPromptSuggestion(cand, ctx.taskChecklist);
    if (valid) return valid;
  }

  return '';
}

function resolveNextPromptConfig(rawCfgObj) {
  const cfg = rawCfgObj && typeof rawCfgObj === 'object' ? rawCfgObj : (activeConfig.nextPrompt || {});
  const apiKey = String(cfg.geminiApiKey || process.env.GEMINI_API_KEY || '').trim();
  const model = String(cfg.model || 'gemini-2.5-flash').trim().replace(/^models\//i, '') || 'gemini-2.5-flash';
  return { apiKey, model };
}

async function callOfficialGeminiPrediction(ctx, apiKey, model) {
  if (!apiKey || typeof fetch !== 'function') return '';
  const langLabel = ctx.language === 'zh-CN' ? 'Simplified Chinese' : 'English';
  const sysText = [
    'Predict the single most likely next short message the USER will type into chat after the assistant turn.',
    `Output MUST be in ${langLabel}.`,
    'Output ONLY one short directly-sendable sentence (max 100 chars), OR output ONLY the exact token NO_SUGGESTION.',
    'Output NO_SUGGESTION if the task is complete, the assistant asked a multiple-choice question, or predicting would guess unstated preferences.',
    'Never repeat completed [x] tasks and never emit filler like "continue", "ok", "继续", or "好的".'
  ].join('\n');

  const todoLines = [];
  if (ctx.taskChecklist?.completed?.length) todoLines.push(`Completed [x]: ${ctx.taskChecklist.completed.slice(-6).join('; ')}`);
  if (ctx.taskChecklist?.inProgress?.length) todoLines.push(`In progress [/]: ${ctx.taskChecklist.inProgress.join('; ')}`);
  if (ctx.taskChecklist?.pending?.length) todoLines.push(`Pending [ ]: ${ctx.taskChecklist.pending.slice(0, 5).join('; ')}`);

  const userParts = [
    `[USER]\n${ctx.lastUserText}`,
    todoLines.length ? `[CHECKLIST]\n${todoLines.join('\n')}` : '',
    ctx.recentToolError ? `[TOOL_ERROR]\n${ctx.recentToolError}` : '',
    `[ASSISTANT]\n${ctx.lastAssistantText}`
  ].filter(Boolean).join('\n\n');

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: sysText }] },
      contents: [{ role: 'user', parts: [{ text: userParts }] }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 80 }
    }),
    signal: typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(10000) : undefined
  });
  if (!resp.ok) {
    throw new Error(`Gemini API HTTP ${resp.status}`);
  }
  const data = await resp.json();
  const rawOut = data?.candidates?.[0]?.content?.parts?.map((p) => p?.text || '').join('') || '';
  return sanitizeNextPromptSuggestion(rawOut, ctx.taskChecklist);
}

const OFFICIAL_GOOGLE_CODESIGN_REQ =
  '=identifier "com.google.antigravity" and anchor apple generic and certificate 1[field.1.2.840.113635.100.6.2.6] /* exists */ and certificate leaf[field.1.2.840.113635.100.6.1.13] /* exists */ and certificate leaf[subject.OU] = EQHXZ8M8AV';

function execFileAsync(bin, args, opts) {
  return new Promise((resolve, reject) => {
    execFile(
      bin,
      args,
      Object.assign({ encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 }, opts || {}),
      (err, stdout, stderr) => {
        if (err) {
          err.stdout = stdout;
          err.stderr = stderr;
          reject(err);
          return;
        }
        resolve({ stdout: stdout || '', stderr: stderr || '' });
      }
    );
  });
}

function resolveRunningMacAppPath(execPathStr) {
  const exe = String(execPathStr || process.execPath || '').trim();
  if (!exe) return '';
  const candidate = path.resolve(exe, '..', '..', '..');
  if (!candidate.endsWith('.app')) return '';
  if (!fs.existsSync(path.join(candidate, 'Contents', 'Info.plist'))) return '';
  return candidate;
}

function readAutoRepatchEnabled() {
  const userCfg = readJsonSafe(path.join(USER_DIR, 'config.json'), {});
  if (userCfg.autoRepatchOnUpdate === false) return false;
  if (userCfg.modules && userCfg.modules.autoRepatchOnUpdate === false) return false;
  return true;
}

function resolveAutoRepatchScriptPath() {
  if (!readAutoRepatchEnabled()) return '';
  if (
    fs.existsSync(RUNTIME_PATCHER_PATH) &&
    fs.existsSync(path.join(RUNTIME_DIR, 'version.json')) &&
    fs.existsSync(path.join(RUNTIME_DIR, 'assets', 'patch_backend.js'))
  ) {
    return RUNTIME_PATCHER_PATH;
  }
  return '';
}

function buildMacPostQuitUpdateScript() {
  return (
    [
      '#!/bin/sh',
      'PID="$1"',
      'TARGET="$2"',
      'STAGED="$3"',
      'STAGEDIR="$4"',
      'ZIPCACHE="$5"',
      'REPATCH_SCRIPT="$6"',
      'REPATCH_LOG="$7"',
      'PYTHON_BIN="$8"',
      'if [ -z "$REPATCH_LOG" ]; then',
      '  REPATCH_LOG="/dev/null"',
      'fi',
      'if [ -z "$PYTHON_BIN" ]; then',
      '  PYTHON_BIN="/usr/bin/python3"',
      'fi',
      'BACKUP="${TARGET}.update-old.$$"',
      '',
      'i=0',
      'while [ "$i" -lt 120 ]; do',
      '  if ! kill -0 "$PID" 2>/dev/null; then',
      '    break',
      '  fi',
      '  sleep 0.5',
      '  i=$((i + 1))',
      'done',
      '',
      'if kill -0 "$PID" 2>/dev/null; then',
      '  rm -rf "$STAGEDIR" 2>/dev/null || true',
      '  exit 1',
      'fi',
      '',
      'sleep 0.5',
      'if [ ! -d "$STAGED/Contents" ]; then',
      '  rm -rf "$STAGEDIR" 2>/dev/null || true',
      '  exit 1',
      'fi',
      '',
      'mv "$TARGET" "$BACKUP" || {',
      '  rm -rf "$STAGEDIR" 2>/dev/null || true',
      '  exit 1',
      '}',
      '',
      'if mv "$STAGED" "$TARGET"; then',
      '  rm -rf "$BACKUP" "$STAGEDIR" 2>/dev/null || true',
      '  if [ -n "$ZIPCACHE" ] && [ -f "$ZIPCACHE" ]; then',
      '    CACHE_PARENT="$(dirname "$ZIPCACHE")"',
      '    if [ "$(basename "$CACHE_PARENT")" = "pending" ]; then',
      '      rm -f "$ZIPCACHE" "${CACHE_PARENT}/update-info.json" 2>/dev/null || true',
      '    fi',
      '  fi',
      '  if [ -n "$REPATCH_SCRIPT" ] && [ -f "$REPATCH_SCRIPT" ] && [ -x "$PYTHON_BIN" ]; then',
      '    if [ "$REPATCH_LOG" != "/dev/null" ]; then',
      '      mkdir -p "$(dirname "$REPATCH_LOG")" 2>/dev/null || true',
      '    fi',
      '    {',
      '      echo "=== Antigravity Auto-Repatch $(date "+%Y-%m-%d %H:%M:%S" 2>/dev/null || echo now) ==="',
      '      "$PYTHON_BIN" -B "$REPATCH_SCRIPT" install --app-path "$TARGET" --no-sync-mirror &',
      '      RP_PID=$!',
      '      rp_i=0',
      '      while [ "$rp_i" -lt 180 ]; do',
      '        if ! kill -0 "$RP_PID" 2>/dev/null; then',
      '          break',
      '        fi',
      '        sleep 0.5',
      '        rp_i=$((rp_i + 1))',
      '      done',
      '      if kill -0 "$RP_PID" 2>/dev/null; then',
      '        echo "Auto-repatch timed out after 90s, killing pid $RP_PID"',
      '        kill -TERM "$RP_PID" 2>/dev/null || true',
      '        sleep 1',
      '        kill -KILL "$RP_PID" 2>/dev/null || true',
      '      fi',
      '      wait "$RP_PID" 2>/dev/null',
      '      RP_RC=$?',
      '      echo "Auto-repatch exit=$RP_RC"',
      '      if [ "$RP_RC" -ne 0 ]; then',
      '        if [ -f "$TARGET/Contents/Resources/app.asar.bak" ]; then',
      '          mv -f "$TARGET/Contents/Resources/app.asar.bak" "$TARGET/Contents/Resources/app.asar" 2>/dev/null || true',
      '        fi',
      '        if ! /usr/bin/codesign -v "$TARGET" 2>/dev/null; then',
      '          /usr/bin/codesign --force --deep --sign - "$TARGET" 2>/dev/null || true',
      '        fi',
      '      fi',
      '    } >"$REPATCH_LOG" 2>&1 || true',
      '  fi',
      '  open -n "$TARGET" || open "$TARGET"',
      '  exit 0',
      'else',
      '  if [ ! -e "$TARGET" ] && [ -d "$BACKUP" ]; then',
      '    mv "$BACKUP" "$TARGET" 2>/dev/null || true',
      '  fi',
      '  rm -rf "$STAGEDIR" 2>/dev/null || true',
      '  exit 1',
      'fi'
    ].join('\n') + '\n'
  );
}

function setupAdhocMacUpdaterBridge(electronMod, updaterOverride) {
  if (!updaterOverride && process.platform !== 'darwin') {
    return false;
  }
  const el = electronMod || require('electron');
  const { app, dialog, BrowserWindow } = el || {};
  if (!updaterOverride) {
    if (!app || !app.isPackaged) return false;
    if (String((typeof app.getName === 'function' ? app.getName() : '') || '').toLowerCase().includes('insiders')) {
      return false;
    }
  }

  let updater = updaterOverride || null;
  if (!updater) {
    try {
      updater = require('electron-updater')?.autoUpdater || null;
    } catch {
      updater = null;
    }
  }
  if (!updater || updater.__agAdhocMacBridgeInstalled) {
    return false;
  }
  updater.__agAdhocMacBridgeInstalled = true;

  // 阻止 MacUpdater 在 update-downloaded 后自动调用 Squirrel.Mac 验证：
  // 汉化重签应用内含 ad-hoc cdhash 要求，会导致 Squirrel 误报官方签名失败并清除 Ready 状态。
  try {
    Object.defineProperty(updater, 'autoInstallOnAppQuit', {
      configurable: true,
      enumerable: true,
      get() {
        return false;
      },
      set() {}
    });
  } catch {
    updater.autoInstallOnAppQuit = false;
  }

  let latestDownloaded = { version: '', downloadedFile: '' };
  let installInProgress = false;

  if (typeof updater.on === 'function') {
    updater.on('update-downloaded', (info) => {
      latestDownloaded = {
        version: String(info?.version || ''),
        downloadedFile: String(info?.downloadedFile || '')
      };
      // 立即释放未使用的本地 Squirrel HTTP 代理端口，避免空挂套接字
      setImmediate(() => {
        try {
          if (typeof updater.closeServerIfExists === 'function') {
            updater.closeServerIfExists();
          }
        } catch {}
      });
    });
    updater.on('update-not-available', () => {
      latestDownloaded = { version: '', downloadedFile: '' };
    });
  }

  function showUpdateErr(detail) {
    const msg = String(detail || '未知错误');
    console.error('[Antigravity Patch Updater]', msg);
    try {
      if (dialog && typeof dialog.showMessageBox === 'function') {
        const win =
          (BrowserWindow && typeof BrowserWindow.getFocusedWindow === 'function' && BrowserWindow.getFocusedWindow()) ||
          null;
        const opts = {
          type: 'error',
          title: '应用更新失败',
          message: '无法自动完成 Antigravity 更新',
          detail: msg
        };
        if (win) {
          void dialog.showMessageBox(win, opts);
        } else {
          void dialog.showMessageBox(opts);
        }
      }
    } catch {}
  }

  updater.quitAndInstall = function patchedMacQuitAndInstall() {
    if (installInProgress) return;

    const candidateZip =
      latestDownloaded.downloadedFile ||
      String(updater.downloadedUpdateHelper?.file || '') ||
      (latestDownloaded.version
        ? path.join(os.homedir(), 'Library', 'Caches', 'com.google.antigravity', 'pending', 'Antigravity.zip')
        : '');

    let zipValid = false;
    try {
      zipValid = Boolean(candidateZip && candidateZip.toLowerCase().endsWith('.zip') && fs.statSync(candidateZip).isFile());
    } catch {
      zipValid = false;
    }
    if (!zipValid) {
      showUpdateErr(
        `未找到已下载的官方更新包 (${candidateZip || '无路径'})。\n未对当前应用做任何修改，请尝试重新检查更新。`
      );
      return;
    }

    const targetAppPath = resolveRunningMacAppPath(process.execPath);
    if (!targetAppPath) {
      showUpdateErr('无法定位当前运行的 Antigravity.app 路径，未对应用做任何修改。');
      return;
    }
    try {
      fs.accessSync(path.dirname(targetAppPath), fs.constants.W_OK);
    } catch (permErr) {
      showUpdateErr(`缺少目标目录写入权限 (${path.dirname(targetAppPath)}): ${permErr?.message || permErr}。未对应用做任何修改。`);
      return;
    }

    installInProgress = true;
    void (async () => {
      let stageDir = '';
      try {
        stageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-official-update-'));
        try {
          fs.chmodSync(stageDir, 0o700);
        } catch {}

        await execFileAsync('/usr/bin/ditto', ['-x', '-k', candidateZip, stageDir], { timeout: 120000 });

        let stagedApp = path.join(stageDir, 'Antigravity.app');
        if (!fs.existsSync(path.join(stagedApp, 'Contents', 'Info.plist'))) {
          const appCandidates = fs
            .readdirSync(stageDir)
            .filter((name) => name.endsWith('.app') && fs.existsSync(path.join(stageDir, name, 'Contents', 'Info.plist')));
          if (appCandidates.length !== 1) {
            throw new Error(`更新压缩包内未找到唯一有效的 .app 应用目录 (${appCandidates.length})`);
          }
          stagedApp = path.join(stageDir, appCandidates[0]);
        }

        // 强制校验 Google LLC 官方 Developer ID 签名与完整 Bundle 完整性（绝不绕过）
        await execFileAsync('/usr/bin/codesign', ['--verify', '--deep', '--strict', '-R', OFFICIAL_GOOGLE_CODESIGN_REQ, stagedApp], {
          timeout: 60000
        });

        const repatchScript = resolveAutoRepatchScriptPath();
        const applyScript = path.join(stageDir, 'apply_update.sh');
        fs.writeFileSync(applyScript, buildMacPostQuitUpdateScript(), { encoding: 'utf8', mode: 0o700 });

        const child = spawn(
          '/bin/sh',
          [
            applyScript,
            String(process.pid),
            targetAppPath,
            stagedApp,
            stageDir,
            candidateZip,
            repatchScript,
            AUTO_REPATCH_LOG_PATH,
            '/usr/bin/python3'
          ],
          {
            detached: true,
            stdio: 'ignore',
            env: {
              PATH: '/usr/bin:/bin:/usr/sbin:/sbin',
              HOME: os.homedir(),
              LANG: 'en_US.UTF-8',
              LC_ALL: 'en_US.UTF-8',
              PYTHONUTF8: '1'
            }
          }
        );
        child.unref();

        updater.quitAndInstallCalled = true;
        try {
          if (typeof updater.closeServerIfExists === 'function') {
            updater.closeServerIfExists();
          }
        } catch {}
        console.log(
          `[Antigravity Patch Updater] Official update ${latestDownloaded.version || ''} verified (Google LLC EQHXZ8M8AV), restarting to install (${repatchScript ? 'with auto-repatch armed' : 'without auto-repatch'})...`
        );
        app.quit();
      } catch (err) {
        if (stageDir) {
          try {
            fs.rmSync(stageDir, { recursive: true, force: true });
          } catch {}
        }
        installInProgress = false;
        const reason = String(err?.stderr || err?.message || err || '未知错误').trim();
        showUpdateErr(`官方更新包校验或解包失败（未对当前应用做任何修改）：${reason}`);
      }
    })();
  };

  return true;
}

function initPatchBackend() {
  if (global.__patchBackendInitialized) return;
  global.__patchBackendInitialized = true;

  const { ipcMain, webContents, app, shell, dialog, BrowserWindow } = require('electron');
  readUserBundle();
  try {
    setupAdhocMacUpdaterBridge(require('electron'));
  } catch (err) {
    console.error('[Antigravity Patch Updater Bridge Error]', err);
  }

  // 每窗口独立订阅状态：wcId -> { sender, watchedIds, lastHashByCid, timer }
  const subscribers = new Map();

  function syncForSubscriber(sub, forcePush = false) {
    if (!sub || !sub.sender || sub.sender.isDestroyed()) return;
    if (!DatabaseSync || !activeConfig.enabled || !activeConfig.modules?.metrics) return;
    const ids = sub.watchedIds;
    if (!Array.isArray(ids) || ids.length === 0) return;

    for (let i = 0; i < ids.length; i++) {
      const cid = ids[i];
      const dbState = getDbState(cid, LOCAL_ENDPOINT);
      const conversationsDir = dbState?.dbPath ? path.dirname(dbState.dbPath) : '';
      const childSnap = conversationsDir ? getCompositeChildSnapshot(cid, conversationsDir, dbState.rawSig || dbState.sig) : null;
      const sig = childSnap?.sig || dbState?.sig || 'empty';
      const sessionKey = `${cid}@${sig}|${metricsConfigEpoch}`;
      const prev = sub.lastHashByCid.get(cid);
      if (!forcePush && prev && !childSnap?.isDraining && !childSnap?.partialStale && prev.sessionKey === sessionKey) {
        continue;
      }

      const payload = parseConversationMetrics(cid, LOCAL_ENDPOINT, dbState, childSnap);
      if (!payload || payload.transientError) {
        if (forcePush && payload?.cachedPayload) {
          try {
            sub.sender.send('v10:metrics:update', payload.cachedPayload);
          } catch {}
        }
        continue;
      }

      const renderedSig = `${payload.hasData ? '1' : '0'}:${payload.dbFound ? '1' : '0'}\n${payload.inlineHtml || ''}\n${payload.tooltipHtml || ''}\n${payload.ringTooltipHtml || ''}`;
      if (forcePush || !prev || renderedSig !== prev.renderedSig) {
        try {
          sub.sender.send('v10:metrics:update', payload);
          sub.lastHashByCid.set(cid, {
            renderedSig,
            sessionKey: !payload.isDraining && !payload.partialStale ? sessionKey : ''
          });
        } catch {}
      } else if (!payload.isDraining && !payload.partialStale && prev) {
        prev.sessionKey = sessionKey;
      }
    }
  }

  function stopSubscriberTimer(sub) {
    if (sub && sub.timer) {
      clearInterval(sub.timer);
      sub.timer = null;
    }
  }

  ipcMain.on('v10:user-config:read-sync', (event) => {
    try {
      event.returnValue = readUserBundle();
    } catch (err) {
      event.returnValue = null;
    }
  });

  ipcMain.on('v10:metrics:subscribe', (event, rawPayload) => {
    const sender = event.sender;
    if (!sender || sender.isDestroyed()) return;
    const wcId = sender.id;
    let sub = subscribers.get(wcId);
    if (!sub) {
      sub = { sender, watchedIds: [], lastHashByCid: new Map(), timer: null };
      subscribers.set(wcId, sub);
      sender.once('destroyed', () => {
        stopSubscriberTimer(sub);
        subscribers.delete(wcId);
      });
    }

    const parsedSub = parseMetricsSubscriptionPayload(rawPayload);
    if (!parsedSub.valid) {
      if (String(rawPayload || '').trim() === '[]') {
        sub.watchedIds = [];
        sub.lastHashByCid.clear();
        stopSubscriberTimer(sub);
      }
      return;
    }

    sub.watchedIds = parsedSub.ids;
    const keepSet = new Set(parsedSub.ids);
    for (const k of sub.lastHashByCid.keys()) {
      if (!keepSet.has(k)) sub.lastHashByCid.delete(k);
    }
    if (sub.watchedIds.length === 0) {
      stopSubscriberTimer(sub);
      return;
    }

    syncForSubscriber(sub, true);
    if (!sub.timer) {
      sub.timer = setInterval(() => {
        if (!sub.sender || sub.sender.isDestroyed()) {
          stopSubscriberTimer(sub);
          subscribers.delete(wcId);
          return;
        }
        syncForSubscriber(sub, false);
      }, 1200);
      if (typeof sub.timer.unref === 'function') sub.timer.unref();
    }
  });

  ipcMain.handle('v10:token-analytics:query', async (_event, rawPayload) => {
    if (!DatabaseSync || !activeConfig.enabled || activeConfig.modules?.tokenAnalytics === false) {
      return { ok: false, error: 'SQLite Token Analytics unavailable or disabled' };
    }
    let req = {};
    try {
      req = rawPayload ? JSON.parse(String(rawPayload)) : {};
    } catch {}
    const maxDays = Number(req?.maxDays) > 0 ? Number(req.maxDays) : 365;
    const force = req?.force === 'hard' ? 'hard' : Boolean(req?.force);
    const silent = Boolean(req?.silent);
    try {
      const data = await runTokenAnalyticsQuery(LOCAL_ENDPOINT, { maxDays, force, silent });
      return { ok: true, data };
    } catch (err) {
      return { ok: false, error: err?.message || String(err || 'token analytics failed') };
    }
  });

  ipcMain.handle('v10:rehydrate:toggle', (_event, rawEnabled) => {
    const res = setRehydrateHookEnabled(Boolean(rawEnabled));
    if (res.ok) {
      try {
        const nextBundle = readUserBundle();
        lastBundleDigest = crypto.createHash('sha1').update(JSON.stringify(nextBundle)).digest('hex');
        for (const wc of webContents.getAllWebContents()) {
          try {
            if (!wc.isDestroyed()) wc.send('v10:user-config:updated', nextBundle);
          } catch {}
        }
      } catch {}
    }
    return res;
  });

  ipcMain.handle('v10:next-prompt:predict', async (_event, rawPayload) => {
    if (!activeConfig.enabled || activeConfig.modules?.nextPrompt === false) {
      return { ok: true, suggestion: '', source: 'disabled' };
    }
    let req = {};
    try {
      req = rawPayload ? JSON.parse(String(rawPayload)) : {};
    } catch {}
    const cid = String(req?.cascadeId || '').trim().toLowerCase();
    const turnSig = String(req?.turnSig || '').trim();
    if (!cid || !/^[0-9a-f-]{8,64}$/i.test(cid)) {
      return { ok: true, suggestion: '', source: 'invalid' };
    }
    const cacheKey = `${cid}|${turnSig}|${String(req?.lang || '')}`;
    if (npPredictionCache.has(cacheKey)) {
      return npPredictionCache.get(cacheKey);
    }

    const ctx = extractConversationTurnContext(cid);
    if (!ctx) {
      return { ok: true, suggestion: '', source: 'no-context' };
    }
    if (req?.lang === 'en' || req?.lang === 'zh-CN') {
      ctx.language = req.lang;
    }

    const { apiKey, model } = resolveNextPromptConfig();
    let suggestion = '';
    let source = 'local';
    if (apiKey) {
      try {
        suggestion = await callOfficialGeminiPrediction(ctx, apiKey, model);
        source = 'gemini-api';
      } catch {
        suggestion = predictNextPromptLocal(ctx);
        source = 'local-fallback';
      }
    } else {
      suggestion = predictNextPromptLocal(ctx);
      source = 'local';
    }

    const out = { ok: true, suggestion, source, model: source === 'gemini-api' ? model : 'local' };
    if (npPredictionCache.size >= 30) {
      const oldest = npPredictionCache.keys().next().value;
      if (oldest !== undefined) npPredictionCache.delete(oldest);
    }
    npPredictionCache.set(cacheKey, out);
    return out;
  });

  let lastExternalOpenMs = 0;
  ipcMain.on('v10:open-in-browser', (_event, rawPayload) => {
    if (!activeConfig.enabled || activeConfig.modules?.contextMenu === false) return;
    const now = Date.now();
    if (now - lastExternalOpenMs < 350) return;
    lastExternalOpenMs = now;
    try {
      const resolved = resolveSafeBrowserPreviewFileUrl(String(rawPayload || ''), LOCAL_ENDPOINT);
      if (resolved.ok) launchSafeFileUrlInDefaultBrowser(resolved.safeFileUrl);
    } catch {}
  });

  ipcMain.on('v10:open-in-editor', (_event, rawPayload) => {
    if (!activeConfig.enabled || activeConfig.modules?.contextMenu === false) return;
    const now = Date.now();
    if (now - lastExternalOpenMs < 350) return;
    lastExternalOpenMs = now;
    try {
      launchSafeFileInDetectedEditor(String(rawPayload || ''), LOCAL_ENDPOINT);
    } catch {}
  });

  // 原生无 CDP 内联 Diff IPC (v10:inline-diff:read)
  ipcMain.handle('v10:inline-diff:read', async (_event, rawPayload) => {
    if (!activeConfig.enabled) return { ok: false, error: 'disabled' };
    try {
      const req = typeof rawPayload === 'string' ? JSON.parse(rawPayload) : rawPayload;
      if (!req || typeof req !== 'object') return { ok: false, error: 'invalid_payload' };
      return await readAgInlineDiff(req.uri || req.path || '', {
        expand: req.expand === true,
        hints: req.hints && typeof req.hints === 'object' ? req.hints : undefined,
      });
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err || 'inline_diff_error') };
    }
  });

  // 原生无 CDP Omni 本地预览服务与 IPC (v10:omni:rpc)
  let agOmniServer = null;
  let agOmniStartPromise = null;
  async function ensureAgOmniServer() {
    if (agOmniServer && agOmniServer.running) return agOmniServer;
    if (agOmniStartPromise) return agOmniStartPromise;
    agOmniStartPromise = (async () => {
      const srv = new AgOmniPreviewServer({ shell });
      await srv.start();
      agOmniServer = srv;
      return srv;
    })().finally(() => {
      agOmniStartPromise = null;
    });
    return agOmniStartPromise;
  }

  ipcMain.handle('v10:omni:rpc', async (_event, rawPayload) => {
    if (!activeConfig.enabled) return { ok: false, error: 'disabled' };
    try {
      const req = typeof rawPayload === 'string' ? JSON.parse(rawPayload) : rawPayload;
      if (!req || typeof req !== 'object') return { ok: false, error: 'invalid_payload' };
      const srv = await ensureAgOmniServer();
      return await srv.handleRpc(req.action || '', req);
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err || 'omni_error') };
    }
  });

  // 原生 Gemini 猫娘挂件 & 上下文深度观察窗 IPC (v10:addon:neko:*)
  ipcMain.handle('v10:addon:neko:boot', async () => {
    try {
      const prefs = nekoLoadPrefs();
      const assets = nekoLoadBootAssets(prefs);
      return {
        ok: true,
        prefs,
        frames: assets.frames,
        defaultFrames: assets.defaultFrames,
        builtinSkins: assets.builtinSkins,
        sounds: assets.sounds,
        customAudio: assets.customAudio,
      };
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err || 'neko_boot_error') };
    }
  });

  ipcMain.handle('v10:addon:neko:save-prefs', async (_event, rawPatch) => {
    try {
      const patch = typeof rawPatch === 'string' ? JSON.parse(rawPatch) : rawPatch;
      const saved = nekoSavePrefs(patch && typeof patch === 'object' ? patch : {});
      return { ok: true, prefs: saved };
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err || 'neko_save_error') };
    }
  });

  ipcMain.handle('v10:addon:neko:get-state', async (_event, rawPayload) => {
    try {
      const req = typeof rawPayload === 'string' ? JSON.parse(rawPayload) : (rawPayload || {});
      return await nekoGetState(req.convId || '', Boolean(req.force));
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err || 'neko_state_error') };
    }
  });

  ipcMain.handle('v10:addon:neko:pick-frame', async (event, rawPayload) => {
    try {
      const req = typeof rawPayload === 'string' ? JSON.parse(rawPayload) : (rawPayload || {});
      return await nekoPickFrameDialog(dialog, BrowserWindow, event && event.sender, req.frameKey || 'idle');
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err || 'neko_pick_frame_error') };
    }
  });

  ipcMain.handle('v10:addon:neko:reset-frames', async (_event, rawPayload) => {
    try {
      const req = typeof rawPayload === 'string' ? JSON.parse(rawPayload) : (rawPayload || {});
      return nekoResetFrames(req.frameKey || '');
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err || 'neko_reset_frames_error') };
    }
  });

  ipcMain.handle('v10:addon:neko:pick-audio', async (event) => {
    try {
      return await nekoPickAudioDialog(dialog, BrowserWindow, event && event.sender);
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err || 'neko_pick_audio_error') };
    }
  });

  ipcMain.handle('v10:addon:neko:list-conversations', async () => {
    try {
      return { ok: true, conversations: await nekoListConversations() };
    } catch (err) {
      return { ok: false, conversations: [], error: String((err && err.message) || err || 'neko_list_error') };
    }
  });

  ipcMain.handle('v10:addon:neko:get-breakdown', async (_event, rawPayload) => {
    try {
      const req = typeof rawPayload === 'string' ? JSON.parse(rawPayload) : (rawPayload || {});
      return await nekoGetContextBreakdown(req.convId || '');
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err || 'neko_breakdown_error') };
    }
  });

  let stagedPatchUpdate = null;
  let restartingForPatchUpdate = false;
  if (app && typeof app.once === 'function') {
    app.once('will-quit', () => {
      if (agOmniServer) {
        try { void agOmniServer.stop(); } catch {}
        agOmniServer = null;
      }
      if (stagedPatchUpdate && !restartingForPatchUpdate && stagedPatchUpdate.stageDir) {
        try { fs.rmSync(stagedPatchUpdate.stageDir, { recursive: true, force: true }); } catch {}
        stagedPatchUpdate = null;
      }
    });
  }

  // 公开版应用内补丁更新检查与一键升级 IPC (v10:patch-update:*)
  let lastStagedUpdate = null;
  let lastPatchCheckResult = null;
  let inFlightPatchCheckPromise = null;
  let inFlightPatchStagePromise = null;

  async function runPatchUpdateCheck(opts = {}) {
    const force = Boolean(opts && opts.force);
    if (!force && inFlightPatchCheckPromise) return inFlightPatchCheckPromise;
    const task = (async () => {
      const now = Date.now();
      const curVer = resolveCurrentPatchVersion();
      if (!force && lastPatchCheckResult && lastPatchCheckResult.checkedAt && now - lastPatchCheckResult.checkedAt < PATCH_UPDATE_CHECK_TTL_MS && lastPatchCheckResult.currentBuildId === BASE_VERSION) {
        return Object.assign({}, lastPatchCheckResult, { cached: true });
      }
      if (!force) {
        const diskCached = readJsonSafe(PATCH_UPDATE_CHECK_CACHE, null);
        if (diskCached && diskCached.result && diskCached.result.currentBuildId === BASE_VERSION && now - Number(diskCached.checkedAt || 0) < PATCH_UPDATE_CHECK_TTL_MS) {
          lastPatchCheckResult = Object.assign({}, diskCached.result, { checkedAt: Number(diskCached.checkedAt) });
          return Object.assign({}, lastPatchCheckResult, { cached: true });
        }
      }

      let relObj = null;
      let verObj = null;
      let fetchErr = '';
      try {
        relObj = await fetchJsonWithTimeout(PATCH_RELEASES_API, 6000);
      } catch (e) {
        fetchErr = String((e && e.message) || e || 'github_api_error');
      }
      if (!relObj || !relObj.tag_name) {
        try {
          const atomXml = await fetchTextWithTimeout(PATCH_RELEASES_ATOM, 7000);
          const parsedAtom = parseGithubReleaseAtom(atomXml);
          if (parsedAtom && parsedAtom.tag_name) relObj = parsedAtom;
        } catch (eAtom) {
          if (!fetchErr) fetchErr = String((eAtom && eAtom.message) || eAtom || 'github_atom_error');
        }
      }
      if (!relObj || !relObj.tag_name) {
        try {
          verObj = await fetchJsonWithTimeout(PATCH_RAW_VERSION_URL, 7000);
        } catch (e2) {
          if (!fetchErr) fetchErr = String((e2 && e2.message) || e2 || 'raw_version_error');
        }
      }
      if ((!relObj || !relObj.tag_name) && (!verObj || !verObj.version)) {
        return {
          ok: false,
          hasUpdate: false,
          currentVersion: curVer,
          currentDisplay: 'v1.8.10',
          currentBuildId: BASE_VERSION,
          releasePageUrl: PATCH_RELEASES_PAGE,
          error: fetchErr || 'network_error',
        };
      }

      const normalized = normalizePatchReleaseInfo(relObj, verObj, curVer, BASE_VERSION);
      const out = Object.assign({ ok: true, checkedAt: now, cached: false }, normalized);
      lastPatchCheckResult = out;
      try {
        fs.mkdirSync(CACHE_DIR, { recursive: true });
        fs.writeFileSync(PATCH_UPDATE_CHECK_CACHE, JSON.stringify({ checkedAt: now, result: out }, null, 2), 'utf8');
      } catch {}
      return out;
    })().finally(() => {
      if (!force) inFlightPatchCheckPromise = null;
    });
    if (!force) inFlightPatchCheckPromise = task;
    return task;
  }

  function emitPatchStageProgress(wc, payload) {
    try {
      if (wc && !wc.isDestroyed()) {
        wc.send('v10:patch-update:progress', payload);
      }
    } catch {}
  }

  async function stagePatchUpdateFromGitHub(req, senderWc) {
    if (inFlightPatchStagePromise) return inFlightPatchStagePromise;
    inFlightPatchStagePromise = (async () => {
      if (process.platform !== 'darwin') {
        return { ok: false, error: 'macOS only' };
      }
      const targetAppPath = resolveRunningMacAppPath(process.execPath);
      if (!targetAppPath) {
        return { ok: false, error: '无法定位 Antigravity.app 安装路径' };
      }
      if (!fs.existsSync(path.join(targetAppPath, 'Contents', 'Resources', 'app.asar.bak'))) {
        return { ok: false, error: '未检测到官方原版备份 app.asar.bak，请先在终端重新执行一次 install' };
      }
      try {
        fs.accessSync(path.join(targetAppPath, 'Contents', 'Resources'), fs.constants.W_OK);
      } catch (permErr) {
        return { ok: false, error: `缺少应用目录写入权限: ${permErr?.message || permErr}` };
      }

      const checkInfo = req && req.latestTag ? req : await runPatchUpdateCheck({ force: true });
      const tag = normalizePatchTag(req?.latestTag || checkInfo?.latestTag || req?.latestVersion || checkInfo?.latestVersion);
      if (!tag) {
        return { ok: false, error: '未获取到有效的更新版本标签' };
      }

      const candidates = extractTagArchiveCandidates(tag, req?.downloadUrl || checkInfo?.downloadUrl || '');
      if (!candidates.length) {
        return { ok: false, error: '更新包下载地址不在安全白名单内' };
      }

      fs.mkdirSync(CACHE_DIR, { recursive: true });
      if (stagedPatchUpdate && stagedPatchUpdate.stageDir && fs.existsSync(stagedPatchUpdate.stageDir)) {
        try { fs.rmSync(stagedPatchUpdate.stageDir, { recursive: true, force: true }); } catch {}
      }
      const stageDir = fs.mkdtempSync(path.join(CACHE_DIR, 'patch-update-stage-'));
      try { fs.chmodSync(stageDir, 0o700); } catch {}
      const zipPath = path.join(stageDir, 'patch_update.zip');
      const extractDir = path.join(stageDir, 'extracted');
      fs.mkdirSync(extractDir, { recursive: true });

      try {
        emitPatchStageProgress(senderWc, { phase: 'downloading', pct: 20, tag });
        let zipBuf = null;
        let lastDlErr = '';
        for (const candUrl of candidates) {
          try {
            zipBuf = await downloadVerifiedZipBuffer(candUrl, 45000);
            if (zipBuf) break;
          } catch (dlErr) {
            lastDlErr = String((dlErr && dlErr.message) || dlErr || 'download_failed');
          }
        }
        if (!zipBuf) {
          throw new Error(lastDlErr || '更新包下载失败，请检查网络连接或前往 GitHub 手动下载');
        }
        fs.writeFileSync(zipPath, zipBuf);

        emitPatchStageProgress(senderWc, { phase: 'extracting', pct: 60, tag });
        await execFileAsync('/usr/bin/ditto', ['-x', '-k', zipPath, extractDir], { timeout: 60000 });

        emitPatchStageProgress(senderWc, { phase: 'verifying', pct: 85, tag });
        const repoRoot = findExtractedPatchRepoRoot(extractDir);
        if (!repoRoot) {
          throw new Error('更新包结构不完整（缺少 antigravity_patcher.py 或核心 assets）');
        }
        const verData = readJsonSafe(path.join(repoRoot, 'version.json'), {});
        const pythonBin = resolvePatchPython3Binary();
        await execFileAsync(pythonBin, ['-B', '-m', 'py_compile', path.join(repoRoot, 'antigravity_patcher.py')], {
          timeout: 15000,
          env: { PATH: '/usr/bin:/bin:/usr/sbin:/sbin', PYTHONUTF8: '1' }
        });

        const scriptPath = path.join(stageDir, 'self_update.sh');
        fs.writeFileSync(scriptPath, buildPatchSelfUpdateShellScript(), { encoding: 'utf8', mode: 0o700 });
        stagedPatchUpdate = {
          stageDir,
          repoRoot,
          targetAppPath,
          scriptPath,
          pythonBin,
          latestTag: tag,
          latestVersion: String(verData.version || req?.latestVersion || tag).replace(/^v/i, ''),
          createdAt: Date.now()
        };
        lastStagedUpdate = stagedPatchUpdate;
        emitPatchStageProgress(senderWc, { phase: 'ready', pct: 100, tag });
        return {
          ok: true,
          ready: true,
          latestTag: stagedPatchUpdate.latestTag,
          latestVersion: stagedPatchUpdate.latestVersion,
          targetAppPath
        };
      } catch (err) {
        try { fs.rmSync(stageDir, { recursive: true, force: true }); } catch {}
        stagedPatchUpdate = null;
        return {
          ok: false,
          error: String((err && err.message) || err || '更新准备失败')
        };
      }
    })().finally(() => {
      inFlightPatchStagePromise = null;
    });
    return inFlightPatchStagePromise;
  }

  ipcMain.handle('v10:patch-update:check', async (_event, rawPayload) => {
    if (!activeConfig.enabled || activeConfig.modules?.patchUpdateCheck === false) return { ok: false, disabled: true, error: 'disabled' };
    try {
      const req = typeof rawPayload === 'string' ? JSON.parse(rawPayload) : rawPayload;
      return await runPatchUpdateCheck(req && typeof req === 'object' ? req : {});
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err || 'check_error') };
    }
  });

  ipcMain.handle('v10:patch-update:stage', async (event, rawPayload) => {
    if (!activeConfig.enabled || activeConfig.modules?.patchUpdateCheck === false) return { ok: false, disabled: true, error: 'disabled' };
    try {
      const req = typeof rawPayload === 'string' ? JSON.parse(rawPayload) : rawPayload;
      return await stagePatchUpdateFromGitHub(req && typeof req === 'object' ? req : {}, event?.sender);
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err || 'stage_error') };
    }
  });

  ipcMain.handle('v10:patch-update:apply-restart', async () => {
    if (!activeConfig.enabled || activeConfig.modules?.patchUpdateCheck === false) return { ok: false, disabled: true, error: 'disabled' };
    if (!stagedPatchUpdate || !fs.existsSync(stagedPatchUpdate.scriptPath) || !fs.existsSync(stagedPatchUpdate.repoRoot)) {
      return { ok: false, error: 'not_staged' };
    }
    try {
      const s = stagedPatchUpdate;
      const child = spawn(
        '/bin/sh',
        [s.scriptPath, String(process.pid), s.targetAppPath, s.repoRoot, s.stageDir, PATCH_SELF_UPDATE_LOG, s.pythonBin],
        {
          detached: true,
          stdio: 'ignore',
          env: {
            PATH: '/usr/bin:/bin:/usr/sbin:/sbin',
            HOME: os.homedir(),
            LANG: 'en_US.UTF-8',
            LC_ALL: 'en_US.UTF-8',
            PYTHONUTF8: '1'
          }
        }
      );
      child.unref();
      restartingForPatchUpdate = true;
      setTimeout(() => {
        try { app.quit(); } catch {}
      }, 150);
      return { ok: true, restarting: true };
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err || 'apply_error') };
    }
  });

  ipcMain.handle('v10:patch-update:open-url', async (_event, rawPayload) => {
    try {
      const req = typeof rawPayload === 'string' ? JSON.parse(rawPayload) : rawPayload;
      const urlStr = String(req?.url || PATCH_RELEASES_PAGE).trim();
      if (!isAllowedPatchDownloadUrl(urlStr)) {
        return { ok: false, error: 'blocked_url' };
      }
      if (shell && typeof shell.openExternal === 'function') {
        await shell.openExternal(urlStr);
      } else if (process.platform === 'darwin') {
        const c = spawn('open', [urlStr], { detached: true, stdio: 'ignore' });
        c.unref();
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err || 'open_url_error') };
    }
  });

  // 读取渲染层持久化的 ag.patch.updatePrefs.autoCheck（app_storage.json），确保用户关闭自动检查后主进程也不再后台联网
  const readPatchUpdateAutoCheckPref = () => {
    try {
      const storageCandidates = [];
      if (app && typeof app.getPath === 'function') {
        try { storageCandidates.push(path.join(app.getPath('userData'), 'app_storage.json')); } catch {}
      }
      if (process.platform === 'darwin') {
        storageCandidates.push(path.join(os.homedir(), 'Library', 'Application Support', 'Antigravity', 'app_storage.json'));
      } else if (process.platform === 'win32' && process.env.APPDATA) {
        storageCandidates.push(path.join(process.env.APPDATA, 'Antigravity', 'app_storage.json'));
      } else {
        storageCandidates.push(path.join(os.homedir(), '.config', 'Antigravity', 'app_storage.json'));
      }
      for (const sp of storageCandidates) {
        if (!sp || !fs.existsSync(sp)) continue;
        const data = readJsonSafe(sp, null);
        const rawPref = data && typeof data === 'object' ? data['ag.patch.updatePrefs'] : null;
        if (typeof rawPref === 'string' && rawPref.trim()) {
          const parsed = JSON.parse(rawPref);
          if (parsed && typeof parsed === 'object' && typeof parsed.autoCheck === 'boolean') {
            return parsed.autoCheck;
          }
        }
      }
    } catch {}
    return true;
  };

  // 应用启动 5 秒后后台静默检查一次新版本（遵循 6 小时节流、autoCheckPatchUpdates 与前端 autoCheck 开关）
  if (
    activeConfig.enabled &&
    activeConfig.autoCheckPatchUpdates !== false &&
    activeConfig.modules?.patchUpdateCheck !== false &&
    readPatchUpdateAutoCheckPref() !== false
  ) {
    const startupTimer = setTimeout(() => {
      if (!activeConfig.enabled || activeConfig.autoCheckPatchUpdates === false || activeConfig.modules?.patchUpdateCheck === false || readPatchUpdateAutoCheckPref() === false) {
        return;
      }
      void runPatchUpdateCheck({ force: false }).then((res) => {
        if (res && res.ok && res.hasUpdate && webContents && typeof webContents.getAllWebContents === 'function') {
          for (const wc of webContents.getAllWebContents()) {
            try {
              if (!wc.isDestroyed()) wc.send('v10:patch-update:available', res);
            } catch {}
          }
        }
      }).catch(() => {});
    }, 5000);
    if (startupTimer && typeof startupTimer.unref === 'function') startupTimer.unref();
  }

  // 加载可选私人扩展后端 (patch_user/backend_addons.cjs)，公开版无此文件时零开销跳过
  try {
    const userAddonsPath = path.join(USER_DIR, 'backend_addons.cjs');
    if (fs.existsSync(userAddonsPath)) {
      const addonMod = require(userAddonsPath);
      if (addonMod && typeof addonMod.initUserBackendAddons === 'function') {
        addonMod.initUserBackendAddons({
          ipcMain,
          webContents,
          app,
          shell,
          activeConfig,
          LOCAL_ENDPOINT,
          USER_DIR,
          readUserBundle,
        });
      }
    }
  } catch (addonErr) {
    console.error('[Antigravity Patch User Backend Addons Error]', addonErr);
  }

  // 监听 ~/.gemini/antigravity/patch_user 目录热更新（800ms 防抖，去重推）
  try {
    fs.mkdirSync(USER_DIR, { recursive: true });
    let watchTimer = null;
    const initialBundle = readUserBundle();
    lastBundleDigest = crypto.createHash('sha1').update(JSON.stringify(initialBundle)).digest('hex');

    const watcher = fs.watch(USER_DIR, { persistent: false }, (_evType, filename) => {
      if (filename && String(filename).includes('.tmp')) return;
      if (watchTimer) clearTimeout(watchTimer);
      watchTimer = setTimeout(() => {
        watchTimer = null;
        try {
          const nextBundle = readUserBundle();
          const digest = crypto.createHash('sha1').update(JSON.stringify(nextBundle)).digest('hex');
          if (digest === lastBundleDigest) return;
          lastBundleDigest = digest;
          for (const wc of webContents.getAllWebContents()) {
            try {
              if (!wc.isDestroyed()) wc.send('v10:user-config:updated', nextBundle);
            } catch {}
          }
          for (const sub of subscribers.values()) {
            syncForSubscriber(sub, true);
          }
        } catch {}
      }, 800);
      if (typeof watchTimer.unref === 'function') watchTimer.unref();
    });
    if (watcher && typeof watcher.unref === 'function') watcher.unref();
  } catch {}
}


const PATCH_REPO_OWNER = 'ChipsWang1226';
const PATCH_REPO_NAME = 'antigravity-theme-suite';
const PATCH_ALLOWED_REPO_NAMES = [PATCH_REPO_NAME, 'antigravity-zh-enhanced'];
const PATCH_RELEASES_API = `https://api.github.com/repos/${PATCH_REPO_OWNER}/${PATCH_REPO_NAME}/releases/latest`;
const PATCH_RELEASES_ATOM = `https://github.com/${PATCH_REPO_OWNER}/${PATCH_REPO_NAME}/releases.atom`;
const PATCH_RAW_VERSION_URL = `https://raw.githubusercontent.com/${PATCH_REPO_OWNER}/${PATCH_REPO_NAME}/main/version.json`;
const PATCH_RELEASES_PAGE = `https://github.com/${PATCH_REPO_OWNER}/${PATCH_REPO_NAME}/releases`;
const PATCH_UPDATE_CHECK_CACHE = path.join(CACHE_DIR, 'patch-update-check.json');
const PATCH_SELF_UPDATE_LOG = path.join(CACHE_DIR, 'patch-self-update.log');
const PATCH_UPDATE_CHECK_TTL_MS = 6 * 60 * 60 * 1000;
const PATCH_MAX_ARCHIVE_BYTES = 80 * 1024 * 1024;

function parsePatchSemver(raw) {
  const s = String(raw || '').trim().replace(/^\d{8}-/, '');
  if (!s) return null;
  const m = s.match(/v?(\d+)\.(\d+)(?:\.(\d+))?/i);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3] || 0)];
}

function comparePatchSemver(a, b) {
  const pa = Array.isArray(a) ? a : parsePatchSemver(a);
  const pb = Array.isArray(b) ? b : parsePatchSemver(b);
  if (!pa || !pb) return 0;
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) {
      return (pa[i] || 0) > (pb[i] || 0) ? 1 : -1;
    }
  }
  return 0;
}

function resolveCurrentPatchVersion() {
  const disp = 'v1.8.10';
  if (disp && !disp.startsWith('__PATCH_')) {
    return disp.replace(/^v/i, '');
  }
  const rtVer = readJsonSafe(path.join(RUNTIME_DIR, 'version.json'), null);
  if (rtVer && typeof rtVer.version === 'string' && rtVer.version) {
    return rtVer.version.replace(/^v/i, '');
  }
  const parsed = parsePatchSemver(BASE_VERSION);
  return parsed ? `${parsed[0]}.${parsed[1]}.${parsed[2]}` : '1.6';
}

function normalizePatchTag(rawTag) {
  const s = String(rawTag || '').trim();
  if (!s || s.length > 32) return '';
  if (!/^(?:v)?\d+\.\d+(?:\.\d+)?$/.test(s)) return '';
  return s.startsWith('v') ? s : `v${s}`;
}

function isAllowedPatchDownloadUrl(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s || /[\x00-\x1f\x7f\s]/.test(s)) return false;
  try {
    let host = '';
    let pathname = '';
    if (typeof URL === 'function') {
      const u = new URL(s);
      if (u.protocol !== 'https:' || u.username || u.password) return false;
      host = String(u.hostname || '').toLowerCase();
      pathname = String(u.pathname || '');
    } else {
      const m = s.match(/^https:\/\/([a-z0-9.-]+)(\/[^?#]*)?(?:[?#].*)?$/i);
      if (!m || s.includes('@')) return false;
      host = String(m[1] || '').toLowerCase();
      pathname = String(m[2] || '/');
    }
    if (pathname.includes('..')) return false;
    if (host === 'codeload.github.com') {
      return PATCH_ALLOWED_REPO_NAMES.some((name) => pathname.startsWith(`/${PATCH_REPO_OWNER}/${name}/zip/`));
    }
    if (host === 'github.com') {
      return PATCH_ALLOWED_REPO_NAMES.some(
        (name) => pathname.startsWith(`/${PATCH_REPO_OWNER}/${name}/`) || pathname === `/${PATCH_REPO_OWNER}/${name}`
      );
    }
    if (host === 'api.github.com') {
      return PATCH_ALLOWED_REPO_NAMES.some((name) => pathname.startsWith(`/repos/${PATCH_REPO_OWNER}/${name}/`));
    }
    if (host === 'objects.githubusercontent.com' || host === 'release-assets.githubusercontent.com') {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function extractTagArchiveCandidates(rawTag, explicitDownloadUrl = '') {
  const out = [];
  const pushIfAllowed = (u) => {
    if (u && isAllowedPatchDownloadUrl(u) && !out.includes(u)) out.push(u);
  };
  const norm = normalizePatchTag(rawTag);
  if (norm) {
    pushIfAllowed(`https://codeload.github.com/${PATCH_REPO_OWNER}/${PATCH_REPO_NAME}/zip/refs/tags/${encodeURIComponent(norm)}`);
    const ver = norm.replace(/^v/i, '');
    if (ver.split('.').length === 2) {
      pushIfAllowed(`https://codeload.github.com/${PATCH_REPO_OWNER}/${PATCH_REPO_NAME}/zip/refs/tags/${encodeURIComponent(`v${ver}.0`)}`);
    }
  }
  if (explicitDownloadUrl) pushIfAllowed(explicitDownloadUrl);
  return out;
}

function normalizePatchReleaseInfo(releaseObj, versionJsonObj, currentVerStr, currentBuildStr) {
  const curVer = String(currentVerStr || '1.6').replace(/^v/i, '');
  let latestTag = '';
  let latestDisplay = '';
  let latestVersion = '';
  let notes = '';
  let publishedAt = '';
  let releaseUrl = PATCH_RELEASES_PAGE;
  let downloadUrl = '';
  let source = '';

  if (releaseObj && typeof releaseObj === 'object' && releaseObj.tag_name) {
    latestTag = String(releaseObj.tag_name || '').trim();
    latestVersion = latestTag.replace(/^v/i, '');
    latestDisplay = latestTag.startsWith('v') ? latestTag : `v${latestTag}`;
    notes = String(releaseObj.body || '').trim().slice(0, 6000);
    publishedAt = String(releaseObj.published_at || releaseObj.created_at || '');
    if (isAllowedPatchDownloadUrl(releaseObj.html_url)) releaseUrl = String(releaseObj.html_url);
    const cands = extractTagArchiveCandidates(latestTag, releaseObj.zipball_url || '');
    downloadUrl = cands[0] || '';
    source = 'github-release';
  } else if (versionJsonObj && typeof versionJsonObj === 'object' && versionJsonObj.version) {
    const rawVer = String(versionJsonObj.version || '').trim().replace(/^v/i, '');
    const parts = rawVer.split('.');
    latestVersion = rawVer;
    latestTag = parts.length === 2 ? `v${rawVer}.0` : `v${rawVer}`;
    latestDisplay = String(versionJsonObj.display || latestTag);
    const hist = Array.isArray(versionJsonObj.history) ? versionJsonObj.history : [];
    const lastHist = hist.length ? hist[hist.length - 1] : null;
    notes = String((lastHist && lastHist.summary) || '').trim();
    releaseUrl = `${PATCH_RELEASES_PAGE}/tag/${encodeURIComponent(latestTag)}`;
    const cands = extractTagArchiveCandidates(latestTag, '');
    downloadUrl = cands[0] || '';
    source = 'raw-version-json';
  }

  const hasUpdate = Boolean(latestVersion && comparePatchSemver(latestVersion, curVer) > 0);
  return {
    hasUpdate,
    currentVersion: curVer,
    currentDisplay: curVer.startsWith('v') ? curVer : `v${curVer}`,
    currentBuildId: String(currentBuildStr || BASE_VERSION),
    latestTag,
    latestVersion,
    latestDisplay,
    publishedAt,
    notes,
    releasePageUrl: releaseUrl,
    downloadUrl,
    source
  };
}

function resolvePatchPython3Binary() {
  const candidates = ['/usr/bin/python3', '/opt/homebrew/bin/python3', '/usr/local/bin/python3'];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) return p;
    } catch {}
  }
  return '/usr/bin/python3';
}

function buildPatchSelfUpdateShellScript() {
  return (
    [
      '#!/bin/sh',
      'PID="$1"',
      'TARGET="$2"',
      'REPO_DIR="$3"',
      'STAGE_DIR="$4"',
      'LOG_FILE="$5"',
      'PYTHON_BIN="$6"',
      'if [ -z "$LOG_FILE" ]; then LOG_FILE="/dev/null"; fi',
      'if [ -z "$PYTHON_BIN" ]; then PYTHON_BIN="/usr/bin/python3"; fi',
      '',
      'i=0',
      'while [ "$i" -lt 60 ]; do',
      '  if ! kill -0 "$PID" 2>/dev/null; then',
      '    break',
      '  fi',
      '  sleep 0.5',
      '  i=$((i + 1))',
      'done',
      '',
      '{',
      '  echo "[$(date \'+%Y-%m-%d %H:%M:%S\')] Patch self-update starting..."',
      '  echo "TARGET=$TARGET REPO_DIR=$REPO_DIR"',
      '  if [ -d "$TARGET" ] && [ -f "$REPO_DIR/antigravity_patcher.py" ]; then',
      '    PYTHONUTF8=1 "$PYTHON_BIN" -B "$REPO_DIR/antigravity_patcher.py" install --app-path "$TARGET"',
      '    echo "Install exit=$?"',
      '  else',
      '    echo "Missing TARGET or antigravity_patcher.py"',
      '  fi',
      '} >"$LOG_FILE" 2>&1 || true',
      '',
      'rm -rf "$STAGE_DIR" 2>/dev/null || true',
      'open -n "$TARGET" || open "$TARGET"',
      'exit 0'
    ].join('\n') + '\n'
  );
}

async function fetchJsonWithTimeout(urlStr, timeoutMs = 8000) {
  const resp = await fetch(urlStr, {
    method: 'GET',
    headers: {
      Accept: 'application/vnd.github+json, application/json',
      'User-Agent': `${PATCH_REPO_NAME}/v1.8.10`
    },
    signal: typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(timeoutMs) : undefined
  });
  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status}`);
  }
  return await resp.json();
}

async function fetchTextWithTimeout(urlStr, timeoutMs = 8000) {
  const resp = await fetch(urlStr, {
    method: 'GET',
    headers: {
      Accept: 'application/atom+xml, application/xml, text/plain, */*',
      'User-Agent': `${PATCH_REPO_NAME}/v1.8.10`
    },
    signal: typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(timeoutMs) : undefined
  });
  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status}`);
  }
  return await resp.text();
}

function decodeBasicXmlEntities(s) {
  return String(s || '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function parseGithubReleaseAtom(xmlText) {
  const src = String(xmlText || '');
  const entryMatch = src.match(/<entry>([\s\S]*?)<\/entry>/i);
  if (!entryMatch) return null;
  const entry = entryMatch[1];
  const linkMatch = entry.match(/<link[^>]*href="([^"]*\/releases\/tag\/([^"/]+))"[^>]*>/i);
  const idMatch = entry.match(/<id>[^<]*\/([^/<]+)<\/id>/i);
  const tagName = decodeBasicXmlEntities((linkMatch && linkMatch[2]) || (idMatch && idMatch[1]) || '').trim();
  if (!tagName) return null;
  const updatedMatch = entry.match(/<updated>([^<]+)<\/updated>/i);
  const titleMatch = entry.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const contentMatch = entry.match(/<content[^>]*>([\s\S]*?)<\/content>/i);
  let body = '';
  if (contentMatch) {
    body = decodeBasicXmlEntities(contentMatch[1])
      .replace(/<\/(?:h[1-6]|p|div|li|tr)>/gi, '\n')
      .replace(/<li[^>]*>/gi, '• ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }
  const titleText = titleMatch ? decodeBasicXmlEntities(titleMatch[1]).replace(/<[^>]+>/g, '').trim() : '';
  return {
    tag_name: tagName,
    name: titleText,
    published_at: updatedMatch ? String(updatedMatch[1]).trim() : '',
    html_url: linkMatch && linkMatch[1] ? linkMatch[1] : `${PATCH_RELEASES_PAGE}/tag/${encodeURIComponent(tagName)}`,
    body: body || titleText,
    source: 'github-atom'
  };
}

async function downloadVerifiedZipBuffer(urlStr, timeoutMs = 45000) {
  if (!isAllowedPatchDownloadUrl(urlStr)) {
    throw new Error('blocked_download_host');
  }
  const resp = await fetch(urlStr, {
    method: 'GET',
    redirect: 'follow',
    headers: {
      'User-Agent': `${PATCH_REPO_NAME}/v1.8.10`
    },
    signal: typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(timeoutMs) : undefined
  });
  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status}`);
  }
  if (resp.url && !isAllowedPatchDownloadUrl(resp.url)) {
    throw new Error('blocked_redirect_host');
  }
  const lenHdr = Number(resp.headers && typeof resp.headers.get === 'function' ? resp.headers.get('content-length') || 0 : 0);
  if (lenHdr > PATCH_MAX_ARCHIVE_BYTES) {
    throw new Error('archive_too_large');
  }
  const ab = await resp.arrayBuffer();
  const buf = Buffer.from(ab);
  if (buf.length < 1024 || buf.length > PATCH_MAX_ARCHIVE_BYTES) {
    throw new Error('invalid_archive_size');
  }
  if (buf[0] !== 0x50 || buf[1] !== 0x4b) {
    throw new Error('invalid_zip_magic');
  }
  return buf;
}

function findExtractedPatchRepoRoot(extractDir) {
  const isValidRoot = (dir) => {
    try {
      return (
        fs.existsSync(path.join(dir, 'antigravity_patcher.py')) &&
        fs.existsSync(path.join(dir, 'version.json')) &&
        fs.existsSync(path.join(dir, 'assets', 'patch_backend.js')) &&
        fs.existsSync(path.join(dir, 'assets', 'runtime_template.js'))
      );
    } catch {
      return false;
    }
  };
  if (isValidRoot(extractDir)) return extractDir;
  try {
    const entries = fs.readdirSync(extractDir, { withFileTypes: true });
    for (const ent of entries) {
      if (!ent.isDirectory()) continue;
      const cand = path.join(extractDir, ent.name);
      if (isValidRoot(cand)) return cand;
    }
  } catch {}
  return '';
}


// ============================================================================
// 原生无 CDP 内联 Diff 与 Omni 侧边栏本地预览后端（专为 antigravity-theme-suite 轻量重写）
// ============================================================================
const AG_SENSITIVE_BASENAMES = new Set([
  '.env', '.env.local', '.env.production', '.env.development', '.env.secret',
  'secrets.json', 'credentials.json', 'auth.json', 'token.json', 'oauth_creds.json',
  'google_accounts.json', 'state.vscdb', '.npmrc', '.pypirc', '.git-credentials',
  '.netrc', 'kubeconfig', 'id_rsa', 'id_ed25519', 'id_ecdsa', 'id_dsa',
  'cookies', 'cookies-journal', 'login data', 'local state', 'web data', 'mcp_config.json',
]);
const AG_SENSITIVE_EXTS = new Set(['.pem', '.key', '.p12', '.pfx', '.jks', '.keystore', '.kdbx']);
const AG_SENSITIVE_DIRS = new Set(['.ssh', '.gnupg', '.aws', '.kube']);
const AG_BLOCKED_EXEC_EXTS = new Set(['.app', '.command', '.sh', '.bash', '.zsh', '.bat', '.cmd', '.ps1', '.exe', '.msi', '.dmg', '.pkg', '.scr', '.vbs', '.lnk']);

const AG_MIME_MAP = Object.freeze({
  '.txt': 'text/plain; charset=utf-8', '.log': 'text/plain; charset=utf-8', '.md': 'text/markdown; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.cjs': 'text/javascript; charset=utf-8', '.ts': 'text/typescript; charset=utf-8', '.tsx': 'text/typescript; charset=utf-8',
  '.jsx': 'text/javascript; charset=utf-8', '.py': 'text/x-python; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8', '.xml': 'application/xml; charset=utf-8',
  '.yaml': 'text/yaml; charset=utf-8', '.yml': 'text/yaml; charset=utf-8', '.toml': 'text/plain; charset=utf-8',
  '.sql': 'text/plain; charset=utf-8', '.sh': 'text/plain; charset=utf-8', '.rs': 'text/plain; charset=utf-8',
  '.go': 'text/plain; charset=utf-8', '.java': 'text/plain; charset=utf-8', '.c': 'text/plain; charset=utf-8',
  '.cpp': 'text/plain; charset=utf-8', '.h': 'text/plain; charset=utf-8', '.swift': 'text/plain; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
  '.bmp': 'image/bmp', '.ico': 'image/x-icon', '.avif': 'image/avif', '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.m4v': 'video/mp4',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.flac': 'audio/flac',
});

function isAgBlockedUnc(raw) {
  const s = String(raw || '').trim();
  return /^(\\\\|\/\/)[^/\\]/.test(s) || /^file:\/\/(?!localhost\/|\/)/i.test(s);
}

function isAgSensitivePath(absPath) {
  const norm = String(absPath || '').replace(/\\/g, '/');
  if (!norm || norm.includes('\0')) return true;
  const low = norm.toLowerCase();
  const base = path.basename(low);
  if (AG_SENSITIVE_BASENAMES.has(base) || base.startsWith('.env.')) return true;
  const ext = path.extname(base);
  if (AG_SENSITIVE_EXTS.has(ext)) return true;
  const segs = low.split('/').filter(Boolean);
  for (let i = 0; i < segs.length; i++) {
    if (AG_SENSITIVE_DIRS.has(segs[i])) return true;
    if (segs[i] === '.git' && i < segs.length - 1) return true;
  }
  if (/^\/(?:etc|private\/etc|var\/db|system\/library)\//.test(low)) return true;
  return false;
}

function resolveAgLocalPath(rawInput, workspaceHint = '') {
  let s = String(rawInput || '').trim();
  if (!s || s.length > 2048 || /[\x00-\x1f\x7f]/.test(s)) return { ok: false, error: 'invalid_uri' };
  if (isAgBlockedUnc(s)) return { ok: false, blocked: true, error: 'blocked_unc' };
  if (/^file:\/\//i.test(s)) {
    try {
      const u = new URL(s);
      u.hash = '';
      u.search = '';
      s = fileURLToPath(u);
    } catch {
      return { ok: false, error: 'invalid_uri' };
    }
  } else {
    s = s.replace(/#L\d+(?:C\d+)?(?:-L?\d+(?:C\d+)?)?$/i, '').replace(/:\d+(?::\d+)?$/, '');
    if (s.startsWith('~/')) s = path.join(os.homedir(), s.slice(2));
    else if (!path.isAbsolute(s) && workspaceHint && path.isAbsolute(workspaceHint)) {
      s = path.resolve(workspaceHint, s);
    }
  }
  if (!path.isAbsolute(s)) return { ok: false, error: 'not_absolute' };
  const parts = s.replace(/\\/g, '/').split('/');
  if (parts.includes('..')) return { ok: false, blocked: true, error: 'blocked_traversal' };
  const clean = path.normalize(s);
  if (isAgSensitivePath(clean)) return { ok: false, blocked: true, error: 'blocked_sensitive' };
  return { ok: true, absPath: clean };
}

function execAgGitSafe(args, cwd, timeoutMs = 3500) {
  return new Promise((resolve) => {
    execFile(
      'git',
      ['-c', 'protocol.ext.allow=never', '-c', 'core.fsmonitor=false', '-c', 'submodule.recurse=false', ...args],
      { cwd, encoding: 'utf8', timeout: timeoutMs, maxBuffer: 512 * 1024, windowsHide: true },
      (err, stdout) => {
        if (err) resolve({ ok: false, stdout: '', error: err.message || 'git_error' });
        else resolve({ ok: true, stdout: String(stdout || '') });
      }
    );
  });
}

function parseAgUnifiedDiff(diffText, maxLines = 120) {
  const rawLines = String(diffText || '').split(/\r?\n/);
  const lines = [];
  let additions = 0;
  let deletions = 0;
  let oldLn = 0;
  let newLn = 0;
  let inHunk = false;
  let totalLines = 0;
  const trunc = (t) => (t.length > 260 ? t.slice(0, 260) + '…' : t);

  for (let i = 0; i < rawLines.length; i++) {
    const ln = rawLines[i];
    if (ln.startsWith('Binary files ') || ln === 'GIT binary patch') {
      return { isBinary: true, additions: 0, deletions: 0, truncated: false, totalLines: 0, lines: [] };
    }
    const hm = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@(.*)$/.exec(ln);
    if (hm) {
      inHunk = true;
      oldLn = parseInt(hm[1], 10) || 1;
      newLn = parseInt(hm[2], 10) || 1;
      totalLines++;
      if (lines.length < maxLines) lines.push({ kind: 'hunk', oldLine: null, newLine: null, text: trunc(ln) });
      continue;
    }
    if (!inHunk) continue;
    if (ln.startsWith('+') && !ln.startsWith('+++')) {
      additions++;
      totalLines++;
      if (lines.length < maxLines) lines.push({ kind: 'add', oldLine: null, newLine: newLn, text: trunc(ln.slice(1)) });
      newLn++;
    } else if (ln.startsWith('-') && !ln.startsWith('---')) {
      deletions++;
      totalLines++;
      if (lines.length < maxLines) lines.push({ kind: 'del', oldLine: oldLn, newLine: null, text: trunc(ln.slice(1)) });
      oldLn++;
    } else if (ln.startsWith(' ')) {
      totalLines++;
      if (lines.length < maxLines) lines.push({ kind: 'ctx', oldLine: oldLn, newLine: newLn, text: trunc(ln.slice(1)) });
      oldLn++;
      newLn++;
    }
  }
  return { isBinary: false, additions, deletions, truncated: totalLines > lines.length, totalLines, lines };
}

const agInlineDiffCache = new Map();
async function readAgInlineDiff(rawUri, opts = {}) {
  const resolved = resolveAgLocalPath(rawUri);
  if (!resolved.ok) return { ok: false, error: resolved.error, blocked: Boolean(resolved.blocked) };
  const expand = Boolean(opts.expand);
  const maxLines = expand ? 1200 : 120;
  const maxReadBytes = expand ? 128 * 1024 : 28 * 1024;
  let realFile = '';
  let stat = null;
  try {
    realFile = fs.realpathSync(resolved.absPath);
    if (isAgSensitivePath(realFile)) return { ok: false, blocked: true, error: 'blocked_sensitive' };
    stat = fs.statSync(realFile);
    if (!stat.isFile()) return { ok: false, error: 'not_a_file' };
  } catch {
    return { ok: false, error: 'not_found' };
  }

  const cacheKey = `${realFile}|${stat.mtimeMs}|${expand ? 1 : 0}`;
  const cached = agInlineDiffCache.get(cacheKey);
  if (cached && Date.now() - cached.at < 5000) return cached.val;

  const fileName = path.basename(realFile);
  const dir = path.dirname(realFile);
  let out = null;

  const rootRes = await execAgGitSafe(['rev-parse', '--show-toplevel'], dir, 2200);
  if (rootRes.ok && rootRes.stdout.trim()) {
    try {
      const repoRoot = fs.realpathSync(rootRes.stdout.trim());
      const rel = path.relative(repoRoot, realFile);
      if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) {
        const relPosix = rel.replace(/\\/g, '/');
        let diffRes = await execAgGitSafe(['diff', '--no-color', '--no-ext-diff', '-U3', 'HEAD', '--', relPosix], repoRoot, 3500);
        if (!diffRes.ok || !diffRes.stdout.trim()) {
          diffRes = await execAgGitSafe(['diff', '--no-color', '--no-ext-diff', '-U3', '--', relPosix], repoRoot, 3500);
        }
        if (diffRes.ok && diffRes.stdout.trim()) {
          const parsed = parseAgUnifiedDiff(diffRes.stdout, maxLines);
          if (parsed.isBinary) {
            out = { ok: false, error: 'binary' };
          } else if (parsed.lines.length > 0) {
            out = { ok: true, source: 'git', fileName, absPath: realFile, ...parsed };
          }
        }
      }
    } catch {}
  }

  if (!out) {
    // 非 Git 改动或新建未跟踪文件：只读展示文件前 N 行作为预览快照
    try {
      const fd = fs.openSync(realFile, 'r');
      const len = Math.min(stat.size, maxReadBytes);
      const buf = Buffer.alloc(len);
      const readLen = fs.readSync(fd, buf, 0, len, 0);
      fs.closeSync(fd);
      const slice = buf.subarray(0, readLen);
      for (let i = 0; i < Math.min(slice.length, 4096); i++) {
        if (slice[i] === 0) return { ok: false, error: 'binary' };
      }
      const textLines = slice.toString('utf8').split(/\r?\n/);
      const isCreated = Boolean(opts.hints && opts.hints.isCreated);
      const kind = isCreated ? 'add' : 'ctx';
      const capped = textLines.slice(0, maxLines).map((t, idx) => ({
        kind,
        oldLine: isCreated ? null : idx + 1,
        newLine: idx + 1,
        text: t.length > 260 ? t.slice(0, 260) + '…' : t,
      }));
      out = {
        ok: true,
        source: isCreated ? 'created' : 'snapshot',
        fileName,
        absPath: realFile,
        additions: isCreated ? capped.length : 0,
        deletions: 0,
        truncated: textLines.length > capped.length || stat.size > maxReadBytes,
        totalLines: textLines.length,
        lines: capped,
      };
    } catch {
      out = { ok: false, error: 'read_error' };
    }
  }

  if (agInlineDiffCache.size >= 48) {
    const oldest = agInlineDiffCache.keys().next().value;
    if (oldest !== undefined) agInlineDiffCache.delete(oldest);
  }
  agInlineDiffCache.set(cacheKey, { at: Date.now(), val: out });
  return out;
}

function detectAgPreviewKind(filePath) {
  const ext = path.extname(String(filePath || '')).toLowerCase();
  if (ext === '.md' || ext === '.markdown') return 'markdown';
  if (ext === '.html' || ext === '.htm') return 'html';
  if (ext === '.svg') return 'svg';
  if (['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.ico', '.avif'].includes(ext)) return 'image';
  if (ext === '.pdf') return 'pdf';
  if (['.mp4', '.webm', '.mov', '.m4v'].includes(ext)) return 'video';
  if (['.mp3', '.wav', '.ogg', '.m4a', '.flac'].includes(ext)) return 'audio';
  return 'text';
}

function escapeAgHtml(str) {
  return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function renderAgOmniViewerHtml({ absPath, fileName, kind, size, streamUrl, textContent, truncated, theme, lang }) {
  const isLight = theme === 'light';
  const isEn = String(lang || '').toLowerCase().startsWith('en');
  const t = isEn
    ? { copy: 'Copy', copied: 'Copied', wrap: 'Wrap', raw: 'Source', preview: 'Preview', truncated: 'Preview truncated (showing head)', zoomIn: '+', zoomOut: '-', reset: 'Fit' }
    : { copy: '复制', copied: '已复制', wrap: '换行', raw: '源码', preview: '预览', truncated: '文件较大，当前仅显示前部预览', zoomIn: '+', zoomOut: '-', reset: '适应' };
  const safeName = escapeAgHtml(fileName);
  const safePath = escapeAgHtml(absPath);
  const sizeStr = size >= 1048576 ? `${(size / 1048576).toFixed(1)} MB` : size >= 1024 ? `${(size / 1024).toFixed(1)} KB` : `${size} B`;
  const payloadJson = JSON.stringify({ kind, streamUrl, textContent: textContent || '', truncated: Boolean(truncated), t }).replace(/</g, '\\u003c');

  return `<!doctype html>
<html lang="${isEn ? 'en' : 'zh-CN'}" data-theme="${isLight ? 'light' : 'dark'}">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${safeName} · Preview</title>
<style>
:root{--bg:${isLight ? '#faf9f7' : '#121316'};--bar:${isLight ? '#f2f0ec' : '#191b20'};--fg:${isLight ? '#1f2328' : '#e6edf3'};--mut:${isLight ? '#656d76' : '#8b949e'};--bd:${isLight ? 'rgba(31,35,40,.12)' : 'rgba(255,255,255,.11)'};--ac:${isLight ? '#2563eb' : '#60a5fa'};--code:${isLight ? '#f4f2ee' : '#1a1d24'};}
*{box-sizing:border-box}html,body{margin:0;padding:0;height:100%;background:var(--bg);color:var(--fg);font:13px/1.55 -apple-system,BlinkMacSystemFont,"PingFang SC","Segoe UI",sans-serif;}
#app{display:flex;flex-direction:column;height:100%;}
header{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 12px;background:var(--bar);border-bottom:1px solid var(--bd);flex-shrink:0;}
.left{display:flex;align-items:center;gap:8px;min-width:0;}
.badge{font:600 10px/1 ui-monospace,SFMono-Regular,Menlo,monospace;padding:3px 6px;border-radius:5px;background:color-mix(in srgb,var(--ac) 16%,transparent);color:var(--ac);text-transform:uppercase;flex-shrink:0;}
.fname{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.meta{font-size:11px;color:var(--mut);flex-shrink:0;}
.tools{display:flex;align-items:center;gap:5px;flex-shrink:0;}
button{height:24px;padding:0 8px;border-radius:6px;border:1px solid var(--bd);background:transparent;color:var(--fg);font-size:11.5px;cursor:pointer;}
button:hover{background:color-mix(in srgb,var(--fg) 8%,transparent);}
button.on{background:color-mix(in srgb,var(--ac) 18%,transparent);border-color:color-mix(in srgb,var(--ac) 40%,transparent);color:var(--ac);}
main{flex:1;min-height:0;overflow:auto;position:relative;}
.notice{padding:6px 12px;font-size:11.5px;color:var(--mut);border-bottom:1px solid var(--bd);background:color-mix(in srgb,var(--ac) 6%,transparent);}
pre.code{margin:0;padding:12px 0;font:12.5px/1.6 ui-monospace,SFMono-Regular,Menlo,Monaco,monospace;tab-size:2;}
.cl{display:flex;padding:0 12px 0 0;}.cl:hover{background:color-mix(in srgb,var(--fg) 4%,transparent);}
.ln{width:48px;padding-right:12px;text-align:right;color:var(--mut);user-select:none;flex-shrink:0;opacity:.75;}
.ct{flex:1;white-space:pre;min-width:0;}
pre.code.wrap .ct{white-space:pre-wrap;word-break:break-word;}
.md{max-width:860px;margin:0 auto;padding:18px 22px;line-height:1.7;}
.md h1,.md h2,.md h3{margin:1.1em 0 .45em;line-height:1.3;}.md h1{font-size:1.5em;border-bottom:1px solid var(--bd);padding-bottom:.25em;}.md h2{font-size:1.25em;}
.md code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:.9em;padding:1px 5px;border-radius:4px;background:var(--code);}
.md pre{padding:12px;border-radius:8px;background:var(--code);overflow:auto;border:1px solid var(--bd);}.md pre code{padding:0;background:none;}
.md blockquote{margin:8px 0;padding:4px 12px;border-left:3px solid var(--ac);color:var(--mut);}
.media-wrap{display:flex;align-items:center;justify-content:center;min-height:100%;padding:20px;background-image:radial-gradient(var(--bd) 1px,transparent 1px);background-size:16px 16px;}
.media-wrap img{max-width:100%;max-height:calc(100vh - 80px);object-fit:contain;border-radius:6px;transition:transform .12s ease;}
iframe.frame{width:100%;height:100%;border:0;display:block;background:#fff;}
video,audio{max-width:94%;max-height:calc(100vh - 80px);border-radius:8px;}
</style>
</head>
<body>
<div id="app">
  <header>
    <div class="left" title="${safePath}">
      <span class="badge">${escapeAgHtml(kind)}</span>
      <span class="fname">${safeName}</span>
      <span class="meta">${escapeAgHtml(sizeStr)}</span>
    </div>
    <div class="tools" id="tools"></div>
  </header>
  <main id="stage"></main>
</div>
<script>
const P = ${payloadJson};
const stage = document.getElementById('stage');
const tools = document.getElementById('tools');
function esc(s){return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function addBtn(lbl, fn, cls){const b=document.createElement('button');b.textContent=lbl;if(cls)b.className=cls;b.onclick=fn;tools.appendChild(b);return b;}
function renderCode(text, wrap){
  stage.innerHTML='';
  if(P.truncated){const n=document.createElement('div');n.className='notice';n.textContent=P.t.truncated;stage.appendChild(n);}
  const pre=document.createElement('pre');pre.className='code'+(wrap?' wrap':'');
  const lines=String(text||'').split(/\\r?\\n/);
  const frag=document.createDocumentFragment();
  for(let i=0;i<lines.length;i++){
    const row=document.createElement('div');row.className='cl';
    const ln=document.createElement('span');ln.className='ln';ln.textContent=String(i+1);
    const ct=document.createElement('span');ct.className='ct';ct.textContent=lines[i];
    row.appendChild(ln);row.appendChild(ct);frag.appendChild(row);
  }
  pre.appendChild(frag);stage.appendChild(pre);return pre;
}
function renderMd(md){
  stage.innerHTML='';
  const div=document.createElement('div');div.className='md';
  let s=esc(md);
  s=s.replace(/\\x60\\x60\\x60([\\w-]*)\\n([\\s\\S]*?)\\x60\\x60\\x60/g,(_,l,c)=>'<pre><code>'+c+'</code></pre>');
  s=s.replace(/^### (.+)$/gm,'<h3>$1</h3>').replace(/^## (.+)$/gm,'<h2>$1</h2>').replace(/^# (.+)$/gm,'<h1>$1</h1>');
  s=s.replace(/^&gt; (.+)$/gm,'<blockquote>$1</blockquote>');
  s=s.replace(/\\*\\*([^*]+)\\*\\*/g,'<strong>$1</strong>').replace(/\\x60([^\\x60]+)\\x60/g,'<code>$1</code>');
  s=s.replace(/^[-*] (.+)$/gm,'<li>$1</li>').replace(/(<li>.*<\\/li>\\n?)+/g,m=>'<ul>'+m+'</ul>');
  s=s.replace(/\\n{2,}/g,'</p><p>');
  div.innerHTML='<p>'+s+'</p>';stage.appendChild(div);
}
if(P.kind==='image'||P.kind==='svg'){
  let zoom=1;
  const wrap=document.createElement('div');wrap.className='media-wrap';
  const img=document.createElement('img');img.src=P.streamUrl;wrap.appendChild(img);stage.appendChild(wrap);
  const applyZ=()=>{img.style.transform=zoom===1?'':'scale('+zoom+')';};
  addBtn(P.t.zoomOut,()=>{zoom=Math.max(0.25,zoom-0.25);applyZ();});
  addBtn(P.t.reset,()=>{zoom=1;applyZ();});
  addBtn(P.t.zoomIn,()=>{zoom=Math.min(4,zoom+0.25);applyZ();});
}else if(P.kind==='video'||P.kind==='audio'){
  const wrap=document.createElement('div');wrap.className='media-wrap';
  const el=document.createElement(P.kind);el.controls=true;el.src=P.streamUrl;wrap.appendChild(el);stage.appendChild(wrap);
}else if(P.kind==='pdf'){
  const ifr=document.createElement('iframe');ifr.className='frame';ifr.src=P.streamUrl;stage.appendChild(ifr);
}else if(P.kind==='html'){
  let mode='preview';
  const draw=()=>{
    stage.innerHTML='';
    if(mode==='preview'){const ifr=document.createElement('iframe');ifr.className='frame';ifr.setAttribute('sandbox','allow-scripts');ifr.src=P.streamUrl;stage.appendChild(ifr);}
    else renderCode(P.textContent,true);
  };
  const b=addBtn(P.t.raw,()=>{mode=mode==='preview'?'raw':'preview';b.textContent=mode==='preview'?P.t.raw:P.t.preview;draw();});
  addBtn(P.t.copy,()=>{navigator.clipboard?.writeText(P.textContent);});
  draw();
}else if(P.kind==='markdown'){
  let mode='preview';
  const draw=()=>{if(mode==='preview')renderMd(P.textContent);else renderCode(P.textContent,true);};
  const b=addBtn(P.t.raw,()=>{mode=mode==='preview'?'raw':'preview';b.textContent=mode==='preview'?P.t.raw:P.t.preview;draw();});
  addBtn(P.t.copy,()=>{navigator.clipboard?.writeText(P.textContent);});
  draw();
}else{
  let wrap=false;
  let pre=renderCode(P.textContent,wrap);
  const wb=addBtn(P.t.wrap,()=>{wrap=!wrap;wb.className=wrap?'on':'';pre.className='code'+(wrap?' wrap':'');});
  const cb=addBtn(P.t.copy,()=>{navigator.clipboard?.writeText(P.textContent);cb.textContent=P.t.copied;setTimeout(()=>cb.textContent=P.t.copy,1200);});
}
</script>
</body></html>`;
}

class AgOmniPreviewServer {
  constructor(opts = {}) {
    this.shell = opts.shell || null;
    this.token = crypto.randomBytes(32).toString('hex');
    this.server = null;
    this.port = 0;
    this.baseUrl = '';
    this.sockets = new Set();
  }
  get running() { return Boolean(this.server && this.port > 0); }
  getInfo() { return { ok: this.running, baseUrl: this.baseUrl, token: this.token, port: this.port }; }
  _matchToken(provided) {
    const a = Buffer.from(this.token, 'utf8');
    const b = Buffer.from(String(provided || ''), 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  async start() {
    if (this.running) return this.getInfo();
    const srv = http.createServer((req, res) => void this._handleHttp(req, res));
    srv.on('connection', (sock) => {
      this.sockets.add(sock);
      sock.on('close', () => this.sockets.delete(sock));
    });
    await new Promise((resolve, reject) => {
      srv.once('error', reject);
      srv.listen(0, '127.0.0.1', () => { srv.removeListener('error', reject); resolve(); });
    });
    const addr = srv.address();
    this.server = srv;
    this.port = addr && typeof addr === 'object' ? addr.port : 0;
    this.baseUrl = `http://127.0.0.1:${this.port}`;
    return this.getInfo();
  }
  async stop() {
    const srv = this.server;
    this.server = null;
    this.port = 0;
    this.baseUrl = '';
    for (const sock of this.sockets) { try { sock.destroy(); } catch {} }
    this.sockets.clear();
    if (srv) await new Promise((r) => srv.close(() => r()));
  }
  _sendText(res, code, body, ct = 'application/json; charset=utf-8', extra = {}) {
    if (res.headersSent) return;
    const buf = Buffer.from(body, 'utf8');
    res.writeHead(code, { 'Content-Type': ct, 'Content-Length': buf.length, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra });
    res.end(buf);
  }
  async _handleHttp(req, res) {
    try {
      const host = String(req.headers.host || '').trim().toLowerCase();
      if (host !== `127.0.0.1:${this.port}` && host !== '127.0.0.1') {
        return this._sendText(res, 403, JSON.stringify({ ok: false, error: 'invalid_host' }));
      }
      const u = new URL(req.url || '/', this.baseUrl);
      if (!this._matchToken(u.searchParams.get('token'))) {
        return this._sendText(res, 403, JSON.stringify({ ok: false, error: 'forbidden' }));
      }
      const rawPath = u.searchParams.get('path') || '';
      const resolved = resolveAgLocalPath(rawPath);
      if (!resolved.ok) return this._sendText(res, resolved.blocked ? 403 : 400, JSON.stringify({ ok: false, error: resolved.error }));
      let realTarget = '';
      let st = null;
      try {
        realTarget = fs.realpathSync(resolved.absPath);
        if (isAgSensitivePath(realTarget)) return this._sendText(res, 403, JSON.stringify({ ok: false, error: 'blocked_sensitive' }));
        st = fs.statSync(realTarget);
        if (!st.isFile()) return this._sendText(res, 400, JSON.stringify({ ok: false, error: 'not_a_file' }));
      } catch {
        return this._sendText(res, 404, JSON.stringify({ ok: false, error: 'not_found' }));
      }
      if (u.pathname === '/stream') {
        const ext = path.extname(realTarget).toLowerCase();
        const mime = AG_MIME_MAP[ext] || 'application/octet-stream';
        const headers = { 'Content-Type': mime, 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=0', 'X-Content-Type-Options': 'nosniff' };
        if (ext === '.html' || ext === '.htm') {
          delete headers['X-Content-Type-Options'];
          headers['Content-Security-Policy'] = "sandbox allow-scripts; connect-src 'none'; form-action 'none'; navigate-to 'none'";
        } else if (ext === '.svg') {
          headers['Content-Security-Policy'] = "default-src 'none'; style-src 'unsafe-inline'; sandbox";
        }
        const range = req.headers.range;
        if (range && /^bytes=(\d*)-(\d*)$/.test(range)) {
          const [, rs, re] = /^bytes=(\d*)-(\d*)$/.exec(range);
          const start = rs ? parseInt(rs, 10) : Math.max(0, st.size - (parseInt(re, 10) || 0));
          const end = re ? Math.min(st.size - 1, parseInt(re, 10)) : st.size - 1;
          if (start > end || start >= st.size) {
            res.writeHead(416, { 'Content-Range': `bytes */${st.size}` });
            return res.end();
          }
          res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Content-Length': end - start + 1 });
          return fs.createReadStream(realTarget, { start, end }).pipe(res);
        }
        res.writeHead(200, { ...headers, 'Content-Length': st.size });
        return fs.createReadStream(realTarget).pipe(res);
      }
      if (u.pathname === '/viewer') {
        const kind = detectAgPreviewKind(realTarget);
        const theme = u.searchParams.get('theme') === 'light' ? 'light' : 'dark';
        const lang = u.searchParams.get('lang') || 'zh-CN';
        const streamUrl = `${this.baseUrl}/stream?token=${encodeURIComponent(this.token)}&path=${encodeURIComponent(realTarget)}`;
        let textContent = '';
        let truncated = false;
        if (kind === 'text' || kind === 'markdown' || kind === 'html') {
          const maxBytes = 512 * 1024;
          const fd = fs.openSync(realTarget, 'r');
          const buf = Buffer.alloc(Math.min(st.size, maxBytes));
          const n = fs.readSync(fd, buf, 0, buf.length, 0);
          fs.closeSync(fd);
          textContent = buf.subarray(0, n).toString('utf8');
          truncated = st.size > maxBytes;
        }
        const html = renderAgOmniViewerHtml({ absPath: realTarget, fileName: path.basename(realTarget), kind, size: st.size, streamUrl, textContent, truncated, theme, lang });
        return this._sendText(res, 200, html, 'text/html; charset=utf-8', {
          'Content-Security-Policy': "default-src 'self' data: blob:; script-src 'unsafe-inline' 'self'; style-src 'unsafe-inline' 'self'; img-src 'self' data: blob: http: https:; media-src 'self' data: blob:; frame-src 'self' blob: data:; object-src 'none'; base-uri 'none'",
        });
      }
      return this._sendText(res, 404, JSON.stringify({ ok: false, error: 'not_found' }));
    } catch {
      return this._sendText(res, 500, JSON.stringify({ ok: false, error: 'internal_error' }));
    }
  }
  async handleRpc(action, params = {}) {
    const act = String(action || '').trim();
    if (act === 'getServerInfo') return this.getInfo();
    if (act === 'inspectPath') {
      const res = resolveAgLocalPath(params.path || params.rawPath || '', params.workspaceHint || '');
      if (!res.ok) return { ok: false, error: res.error, blocked: Boolean(res.blocked) };
      try {
        const real = fs.realpathSync(res.absPath);
        if (isAgSensitivePath(real)) return { ok: false, blocked: true, error: 'blocked_sensitive' };
        const st = fs.statSync(real);
        const kind = st.isFile() ? detectAgPreviewKind(real) : 'directory';
        const theme = params.theme === 'light' ? 'light' : 'dark';
        const lang = params.lang || 'zh-CN';
        const viewerUrl = st.isFile()
          ? `${this.baseUrl}/viewer?token=${encodeURIComponent(this.token)}&path=${encodeURIComponent(real)}&theme=${theme}&lang=${encodeURIComponent(lang)}`
          : '';
        return { ok: true, exists: true, isFile: st.isFile(), isDir: st.isDirectory(), absPath: real, fileName: path.basename(real), kind, size: st.size, viewerUrl };
      } catch {
        return { ok: false, exists: false, error: 'not_found' };
      }
    }
    if (act === 'revealInFolder') {
      const res = resolveAgLocalPath(params.path || params.rawPath || '', params.workspaceHint || '');
      if (!res.ok) return { ok: false, error: res.error };
      try {
        const real = fs.realpathSync(res.absPath);
        if (this.shell && typeof this.shell.showItemInFolder === 'function') {
          this.shell.showItemInFolder(real);
        } else if (process.platform === 'darwin') {
          const st = fs.statSync(real);
          const child = spawn('open', st.isDirectory() ? [real] : ['-R', real], { detached: true, stdio: 'ignore' });
          child.unref();
        }
        return { ok: true, absPath: real };
      } catch {
        return { ok: false, error: 'not_found' };
      }
    }
    if (act === 'openExternal') {
      const raw = String(params.target || params.url || params.path || '').trim();
      if (!raw || /[\x00-\x1f\x7f]/.test(raw)) return { ok: false, blocked: true, error: 'invalid_target' };
      if (/^https?:\/\//i.test(raw) || /^mailto:/i.test(raw)) {
        if (this.shell && typeof this.shell.openExternal === 'function') await this.shell.openExternal(raw);
        else if (process.platform === 'darwin') { const c = spawn('open', [raw], { detached: true, stdio: 'ignore' }); c.unref(); }
        return { ok: true, kind: 'url', target: raw };
      }
      const res = resolveAgLocalPath(raw, params.workspaceHint || '');
      if (!res.ok) return { ok: false, blocked: Boolean(res.blocked), error: res.error };
      try {
        const real = fs.realpathSync(res.absPath);
        if (isAgSensitivePath(real) || AG_BLOCKED_EXEC_EXTS.has(path.extname(real).toLowerCase())) {
          return { ok: false, blocked: true, error: 'blocked_file' };
        }
        if (this.shell && typeof this.shell.openPath === 'function') await this.shell.openPath(real);
        else if (process.platform === 'darwin') { const c = spawn('open', [real], { detached: true, stdio: 'ignore' }); c.unref(); }
        return { ok: true, kind: 'file', target: real };
      } catch {
        return { ok: false, error: 'not_found' };
      }
    }
    return { ok: false, error: `unknown_action:${act}` };
  }
}



// ============================================================================
// 原生 Gemini 猫娘挂件 & 上下文深度观察窗后端引擎 (Zero-Sidecar, MIT Assets)
// ============================================================================
const NEKO_PREFS_PATH = path.join(USER_DIR, 'neko_prefs.json');
const NEKO_CUSTOM_DIR = path.join(USER_DIR, 'neko_custom');
const NEKO_BRAIN_DIR = path.join(GEMINI_DIR, 'brain');
const NEKO_DAEMON_DIR = path.join(GEMINI_DIR, 'daemon');
const NEKO_PROJECTS_DIR = path.join(os.homedir(), '.gemini', 'config', 'projects');
const NEKO_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NEKO_SENDER_UUID_RE = /\bsender=([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?![/a-z0-9_-])/i;
const NEKO_TRUNCATED_RE = /<truncated\s+(\d+)\s+bytes>/gi;
const NEKO_SKILL_RE = /\/skills\/([^/]+)\/(.+)$/i;
const NEKO_FRAME_KEYS = ['idle', 'eat', 'grin', 'xd', 'wait'];
const NEKO_BUILTIN_SKINS = ['purple', 'heterochromia'];
const NEKO_SOUND_FILES = [
  'boing_press',
  'boing_release',
  'nya_press',
  'nya_release',
  'duck_press',
  'duck_release',
  'combo_chime',
  'review_alert',
];
const NEKO_AUDIO_MIMES = {
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.flac': 'audio/flac',
  '.webm': 'audio/webm',
};
const NEKO_IMAGE_MIMES = {
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
};
const NEKO_DEFAULT_ANCHOR = { v: 2, hAnchor: 'right', hDist: 0, vAnchor: 'bottom', vDist: 0 };
const NEKO_DEFAULT_PREFS = {
  prefsVersion: 2,
  size: 112,
  bubbleScale: 1,
  bubbleFontScale: 1,
  bubbleAutoHideSec: 8,
  opacity: 1,
  soundEnabled: true,
  soundSet: 'boing',
  volume: 0.78,
  customAudioPath: '',
  completionEasterEgg: true,
  completionSound: false,
  reviewAlertEnabled: true,
  reviewAlertSound: true,
  skin: 'purple',
  anchor: NEKO_DEFAULT_ANCHOR,
  patCount: 0,
  customDialogues: [],
  customFrames: { idle: '', eat: '', grin: '', xd: '', wait: '' },
};

function nekoNormalizeAnchor(raw) {
  if (!raw || typeof raw !== 'object') return { ...NEKO_DEFAULT_ANCHOR };
  const hAnchor = raw.hAnchor === 'left' ? 'left' : 'right';
  const vAnchor = raw.vAnchor === 'top' ? 'top' : 'bottom';
  const hDist = Number.isFinite(Number(raw.hDist)) ? Math.max(0, Math.min(4000, Math.round(Number(raw.hDist)))) : 0;
  const vDist = Number.isFinite(Number(raw.vDist)) ? Math.max(0, Math.min(4000, Math.round(Number(raw.vDist)))) : 0;
  return { v: 2, hAnchor, hDist, vAnchor, vDist };
}

function nekoNormalizeDialogues(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const item of raw) {
    const txt = String(item ?? '').trim().slice(0, 120);
    if (!txt || seen.has(txt)) continue;
    seen.add(txt);
    out.push(txt);
    if (out.length >= 60) break;
  }
  return out;
}

function nekoNormalizeCustomFrames(raw) {
  const out = { idle: '', eat: '', grin: '', xd: '', wait: '' };
  if (!raw || typeof raw !== 'object') return out;
  for (const k of NEKO_FRAME_KEYS) {
    out[k] = typeof raw[k] === 'string' ? raw[k] : '';
  }
  return out;
}

function nekoNormalizePrefs(raw) {
  const m = { ...NEKO_DEFAULT_PREFS, ...(raw && typeof raw === 'object' ? raw : {}) };
  const clamp = (v, lo, hi, def) => (Number.isFinite(Number(v)) ? Math.max(lo, Math.min(hi, Number(v))) : def);
  const bAuto = Number(m.bubbleAutoHideSec);
  const autoHide = Number.isFinite(bAuto) ? (bAuto <= 0 ? 0 : Math.max(3, Math.min(60, Math.round(bAuto)))) : 8;
  return {
    prefsVersion: 2,
    size: clamp(m.size, 64, 180, 112),
    bubbleScale: Math.round(clamp(m.bubbleScale, 0.65, 1.6, 1) * 100) / 100,
    bubbleFontScale: Math.round(clamp(m.bubbleFontScale, 0.75, 1.6, 1) * 100) / 100,
    bubbleAutoHideSec: autoHide,
    opacity: clamp(m.opacity, 0.35, 1, 1),
    soundEnabled: m.soundEnabled !== false,
    soundSet: ['boing', 'nya', 'duck', 'custom'].includes(m.soundSet) ? m.soundSet : 'boing',
    volume: clamp(m.volume, 0, 1, 0.78),
    customAudioPath: typeof m.customAudioPath === 'string' ? m.customAudioPath : '',
    completionEasterEgg: m.completionEasterEgg !== false,
    completionSound: Boolean(m.completionSound),
    reviewAlertEnabled: m.reviewAlertEnabled !== false,
    reviewAlertSound: m.reviewAlertSound !== false,
    skin: NEKO_BUILTIN_SKINS.includes(m.skin) ? m.skin : 'purple',
    anchor: nekoNormalizeAnchor(m.anchor),
    patCount: Number.isFinite(Number(m.patCount)) ? Math.max(0, Math.floor(Number(m.patCount))) : 0,
    customDialogues: nekoNormalizeDialogues(m.customDialogues),
    customFrames: nekoNormalizeCustomFrames(m.customFrames),
  };
}

function nekoLoadPrefs() {
  return nekoNormalizePrefs(readJsonSafe(NEKO_PREFS_PATH, {}));
}

function nekoSavePrefs(patch) {
  const next = nekoNormalizePrefs({ ...nekoLoadPrefs(), ...(patch && typeof patch === 'object' ? patch : {}) });
  try {
    fs.mkdirSync(USER_DIR, { recursive: true });
    const tmp = `${NEKO_PREFS_PATH}.tmp.${process.pid}.${Date.now()}`;
    atomicWriteTextFileSync(tmp, NEKO_PREFS_PATH, JSON.stringify(next, null, 2));
  } catch {}
  return next;
}

function nekoReadBase64File(absPath, maxBytes = 8 * 1024 * 1024) {
  try {
    if (!absPath || !fs.existsSync(absPath)) return '';
    const st = fs.statSync(absPath);
    if (!st.isFile() || st.size <= 0 || st.size > maxBytes) return '';
    return fs.readFileSync(absPath).toString('base64');
  } catch {
    return '';
  }
}

function nekoReadImageDataUrl(absPath, maxBytes = 6 * 1024 * 1024) {
  if (!absPath) return '';
  const mime = NEKO_IMAGE_MIMES[path.extname(absPath).toLowerCase()];
  if (!mime) return '';
  const b64 = nekoReadBase64File(absPath, maxBytes);
  return b64 ? `data:${mime};base64,${b64}` : '';
}

function nekoGetAssetRoots() {
  const roots = [];
  const pushIfExists = (dir) => {
    try {
      if (dir && fs.existsSync(path.join(dir, 'frames', 'idle.webp'))) roots.push(dir);
    } catch {}
  };
  pushIfExists(path.join(RUNTIME_DIR, 'upstream_neko', 'assets'));
  const meta = readJsonSafe(path.join(RUNTIME_DIR, 'runtime_meta.json'), null);
  if (meta && typeof meta.sourceWorkspace === 'string' && meta.sourceWorkspace) {
    pushIfExists(path.join(meta.sourceWorkspace, 'upstream_neko', 'assets'));
  }
  pushIfExists(path.resolve(__dirname, '..', 'upstream_neko', 'assets'));
  return roots;
}

function nekoResolveBundledFile(...segments) {
  for (const root of nekoGetAssetRoots()) {
    const cand = path.join(root, ...segments);
    try {
      if (fs.existsSync(cand) && fs.statSync(cand).isFile()) return cand;
    } catch {}
  }
  return '';
}

function nekoLoadBootAssets(prefs) {
  const builtinSkins = { purple: {}, heterochromia: {} };
  for (const k of NEKO_FRAME_KEYS) {
    const pUrl = nekoReadImageDataUrl(nekoResolveBundledFile('frames', `${k}.webp`), 2 * 1024 * 1024);
    if (pUrl) builtinSkins.purple[k] = pUrl;
    const hUrl = nekoReadImageDataUrl(nekoResolveBundledFile('skins', 'heterochromia', `${k}.webp`), 2 * 1024 * 1024);
    if (hUrl) builtinSkins.heterochromia[k] = hUrl;
    else if (pUrl) builtinSkins.heterochromia[k] = pUrl;
  }
  const skin = prefs && NEKO_BUILTIN_SKINS.includes(prefs.skin) ? prefs.skin : 'purple';
  const defaultFrames = {};
  const frames = {};
  const cf = (prefs && prefs.customFrames) || {};
  for (const k of NEKO_FRAME_KEYS) {
    const defUrl = builtinSkins[skin][k] || builtinSkins.purple[k] || '';
    if (defUrl) defaultFrames[k] = defUrl;
    const customUrl = cf[k] ? nekoReadImageDataUrl(cf[k], 6 * 1024 * 1024) : '';
    frames[k] = customUrl || defUrl || '';
  }
  const sounds = {};
  for (const s of NEKO_SOUND_FILES) {
    const b64 = nekoReadBase64File(nekoResolveBundledFile('sounds', `${s}.wav`), 2 * 1024 * 1024);
    if (b64) sounds[s] = b64;
  }
  let customAudio = null;
  if (prefs && prefs.customAudioPath) {
    const ext = path.extname(prefs.customAudioPath).toLowerCase();
    const mime = NEKO_AUDIO_MIMES[ext] || '';
    const b64 = mime ? nekoReadBase64File(prefs.customAudioPath, 8 * 1024 * 1024) : '';
    if (b64) customAudio = { path: prefs.customAudioPath, name: path.basename(prefs.customAudioPath), mime, b64 };
  }
  return { frames, defaultFrames, builtinSkins, sounds, customAudio };
}

function nekoIsPidAlive(pid) {
  const n = Number(pid);
  if (!Number.isFinite(n) || n <= 0) return false;
  try {
    process.kill(n, 0);
    return true;
  } catch (e) {
    return Boolean(e && e.code === 'EPERM');
  }
}

let nekoHubCache = { info: null, checkedAt: 0 };
function nekoDiscoverLiveHubDaemon() {
  const now = Date.now();
  if (nekoHubCache.info && now - nekoHubCache.checkedAt < 8000 && nekoIsPidAlive(nekoHubCache.info.pid)) {
    return nekoHubCache.info;
  }
  if (!nekoHubCache.info && nekoHubCache.checkedAt > 0 && now - nekoHubCache.checkedAt < 2500) {
    return null;
  }
  try {
    if (!fs.existsSync(NEKO_DAEMON_DIR)) {
      nekoHubCache = { info: null, checkedAt: now };
      return null;
    }
    const files = fs.readdirSync(NEKO_DAEMON_DIR)
      .filter((n) => n.startsWith('hub_') && n.endsWith('.json'))
      .map((n) => {
        const fp = path.join(NEKO_DAEMON_DIR, n);
        try { return { fp, mtimeMs: fs.statSync(fp).mtimeMs }; } catch { return null; }
      })
      .filter(Boolean)
      .sort((a, b) => b.mtimeMs - a.mtimeMs);
    for (const f of files) {
      const info = readJsonSafe(f.fp, null);
      if (info && info.csrfToken && (info.httpPort || info.httpsPort) && nekoIsPidAlive(info.pid)) {
        nekoHubCache = { info, checkedAt: now };
        return info;
      }
    }
  } catch {}
  nekoHubCache = { info: null, checkedAt: now };
  return null;
}

function nekoHttpJson({ port, reqPath, headers = {}, body = null, useHttps = false, timeoutMs = 2200 }) {
  return new Promise((resolve) => {
    const mod = useHttps ? https : http;
    const req = mod.request(
      {
        hostname: '127.0.0.1',
        port: Number(port),
        path: reqPath,
        method: 'POST',
        headers: { Accept: 'application/json', ...headers },
        timeout: timeoutMs,
        ...(useHttps ? { rejectUnauthorized: false } : {}),
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8').trim();
          if (res.statusCode < 200 || res.statusCode >= 300) {
            return resolve({ ok: false, status: res.statusCode });
          }
          try { resolve({ ok: true, data: raw ? JSON.parse(raw) : {} }); } catch { resolve({ ok: false }); }
        });
      }
    );
    req.on('timeout', () => { req.destroy(); resolve({ ok: false }); });
    req.on('error', () => resolve({ ok: false }));
    if (body !== null) req.write(typeof body === 'string' ? body : JSON.stringify(body));
    req.end();
  });
}

async function nekoCallLs(method, bodyObj = {}) {
  const hub = nekoDiscoverLiveHubDaemon();
  if (!hub) return null;
  const headers = { 'Content-Type': 'application/json', 'x-codeium-csrf-token': hub.csrfToken };
  const reqPath = `/exa.language_server_pb.LanguageServerService/${method}`;
  if (hub.httpPort) {
    const r = await nekoHttpJson({ port: hub.httpPort, reqPath, headers, body: bodyObj, useHttps: false });
    if (r.ok) return r.data;
  }
  if (hub.httpsPort) {
    const r = await nekoHttpJson({ port: hub.httpsPort, reqPath, headers, body: bodyObj, useHttps: true });
    if (r.ok) return r.data;
  }
  return null;
}

let nekoModelMapCache = { map: new Map(), fetchedAt: 0 };
async function nekoGetModelLabelMap(force = false) {
  const now = Date.now();
  if (!force && nekoModelMapCache.map.size > 0 && now - nekoModelMapCache.fetchedAt < 300000) {
    return nekoModelMapCache.map;
  }
  try {
    const res = await nekoCallLs('GetCascadeModelConfigData', {});
    const configs = res && Array.isArray(res.clientModelConfigs) ? res.clientModelConfigs : [];
    if (configs.length > 0) {
      const m = new Map();
      for (const cfg of configs) {
        if (!cfg || !cfg.label) continue;
        const lbl = String(cfg.label).trim();
        const mId = cfg.modelOrAlias && (cfg.modelOrAlias.model || cfg.modelOrAlias.alias);
        if (mId) m.set(String(mId).trim(), lbl);
        const slug = lbl.toLowerCase().replace(/\s*\([^)]*\)\s*/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        if (slug && !m.has(slug)) m.set(slug, lbl);
      }
      nekoModelMapCache = { map: m, fetchedAt: now };
    }
  } catch {}
  return nekoModelMapCache.map;
}

let nekoProjectsReg = new Map();
let nekoProjectsScan = { dirMtimeMs: -1, checkedAt: 0 };
function nekoExtractLabelFromUri(uri) {
  if (!uri || typeof uri !== 'string') return '';
  let p = uri.trim();
  try {
    if (/^file:\/\//i.test(p)) {
      p = decodeURIComponent(new URL(p).pathname || '');
      if (/^\/[a-zA-Z]:/.test(p)) p = p.slice(1);
    } else {
      p = decodeURIComponent(p);
    }
  } catch {}
  p = p.replace(/[\\/]+$/, '');
  return p ? (path.basename(p) || p) : '';
}

function nekoLoadProjectsRegistry() {
  const now = Date.now();
  if (now - nekoProjectsScan.checkedAt < 2500 && nekoProjectsReg.size > 0) return nekoProjectsReg;
  nekoProjectsScan.checkedAt = now;
  try {
    if (!fs.existsSync(NEKO_PROJECTS_DIR)) return nekoProjectsReg;
    const st = fs.statSync(NEKO_PROJECTS_DIR);
    if (st.mtimeMs === nekoProjectsScan.dirMtimeMs && nekoProjectsReg.size > 0) return nekoProjectsReg;
    nekoProjectsScan.dirMtimeMs = st.mtimeMs;
    const next = new Map();
    for (const f of fs.readdirSync(NEKO_PROJECTS_DIR)) {
      if (!f.toLowerCase().endsWith('.json')) continue;
      const pid = f.slice(0, -5).toLowerCase();
      if (!NEKO_UUID_RE.test(pid)) continue;
      const raw = readJsonSafe(path.join(NEKO_PROJECTS_DIR, f), null);
      if (!raw || typeof raw !== 'object') continue;
      let fbLabel = '';
      const resList = raw.projectResources && Array.isArray(raw.projectResources.resources) ? raw.projectResources.resources : [];
      for (const r of resList) {
        if (!r || typeof r !== 'object') continue;
        fbLabel = nekoExtractLabelFromUri(r.folderUri || (r.gitFolder && r.gitFolder.folderUri) || '');
        if (fbLabel) break;
      }
      const name = (typeof raw.name === 'string' && raw.name.trim()) || fbLabel || '';
      next.set(pid, { id: pid, name });
    }
    nekoProjectsReg = next;
  } catch {}
  return nekoProjectsReg;
}

function nekoCollectWorkspaceUris(summary) {
  const uris = [];
  if (!summary || typeof summary !== 'object') return uris;
  if (Array.isArray(summary.workspaces)) {
    for (const w of summary.workspaces) {
      if (w && typeof w.workspaceFolderAbsoluteUri === 'string') uris.push(w.workspaceFolderAbsoluteUri);
    }
  }
  const tm = summary.trajectoryMetadata;
  if (tm && typeof tm === 'object') {
    if (Array.isArray(tm.workspaceUris)) {
      for (const u of tm.workspaceUris) if (typeof u === 'string') uris.push(u);
    }
    if (Array.isArray(tm.workspaces)) {
      for (const w of tm.workspaces) if (w && typeof w.workspaceFolderAbsoluteUri === 'string') uris.push(w.workspaceFolderAbsoluteUri);
    }
  }
  return uris;
}

function nekoResolveProjectName(projectId, wsUris, fallbackTitle) {
  const cleanProj = typeof projectId === 'string' ? projectId.trim().toLowerCase() : '';
  if (cleanProj) {
    const hit = nekoLoadProjectsRegistry().get(cleanProj);
    if (hit && hit.name) return hit.name;
  }
  if (Array.isArray(wsUris)) {
    for (const u of wsUris) {
      const lbl = nekoExtractLabelFromUri(u);
      if (lbl) return lbl;
    }
  }
  const fb = typeof fallbackTitle === 'string' ? fallbackTitle.trim() : '';
  return fb || '当前项目';
}

function nekoClassifyWaitingStep(ws) {
  const stepObj = ws && ws.step && typeof ws.step === 'object' ? ws.step : {};
  if (stepObj.case === 'askQuestion' || stepObj.askQuestion) return { kind: 'question', label: '提问等待回答' };
  if (stepObj.case === 'runCommand' || stepObj.runCommand) return { kind: 'command', label: '终端命令待确认' };
  if (stepObj.case === 'openBrowserUrl' || stepObj.openBrowserUrl) return { kind: 'browser', label: '打开网页待确认' };
  const ri = stepObj.requestedInteraction || (stepObj.value && stepObj.value.requestedInteraction) || (ws && ws.requestedInteraction);
  const inter = (ri && ri.interaction) || ri;
  if (inter && (inter.case === 'permission' || inter.permission)) return { kind: 'permission', label: '权限请求待确认' };
  return { kind: 'review', label: '审查需求待确认' };
}

let nekoWaitingCache = { fetchedAt: 0, summaries: null, waitingProjects: [] };
async function nekoFetchWaitingProjects(force = false) {
  const now = Date.now();
  if (!force && nekoWaitingCache.summaries && now - nekoWaitingCache.fetchedAt < 1100) {
    return { summaries: nekoWaitingCache.summaries, waitingProjects: nekoWaitingCache.waitingProjects };
  }
  const trajRes = await nekoCallLs('GetAllCascadeTrajectories', { excludeSubtrajectories: true });
  const summaries = trajRes && trajRes.trajectorySummaries && typeof trajRes.trajectorySummaries === 'object'
    ? trajRes.trajectorySummaries
    : null;
  if (!summaries) {
    return { summaries: nekoWaitingCache.summaries || null, waitingProjects: [] };
  }
  const waitingProjects = [];
  for (const [rawId, summary] of Object.entries(summaries)) {
    const cleanId = String(rawId || '').trim().toLowerCase();
    if (!NEKO_UUID_RE.test(cleanId) || !summary || typeof summary !== 'object') continue;
    if (summary.killed || summary.latestExecutorTerminationReason === 'EXECUTOR_TERMINATION_REASON_USER_CANCELED') continue;
    const st = String(summary.status || '');
    const activeStatus = st === 'CASCADE_RUN_STATUS_RUNNING' || st === 'CASCADE_RUN_STATUS_BUSY' || Boolean(summary.hasActiveChildren);
    if (!activeStatus || !Array.isArray(summary.waitingSteps) || summary.waitingSteps.length === 0) continue;
    const ws0 = summary.waitingSteps[0] || {};
    const stepIndex = Number.isFinite(Number(ws0.stepIndex)) ? Number(ws0.stepIndex) : 0;
    const { kind, label } = nekoClassifyWaitingStep(ws0);
    const tm = summary.trajectoryMetadata && typeof summary.trajectoryMetadata === 'object' ? summary.trajectoryMetadata : {};
    const projectId = typeof tm.projectId === 'string' && NEKO_UUID_RE.test(tm.projectId.trim()) ? tm.projectId.trim().toLowerCase() : '';
    const wsUris = nekoCollectWorkspaceUris(summary);
    const convTitle = (summary.annotations && typeof summary.annotations.title === 'string' && summary.annotations.title.trim())
      || (typeof summary.summary === 'string' && summary.summary.trim()) || '';
    const projectName = nekoResolveProjectName(projectId, wsUris, convTitle);
    const updatedAtMs = summary.lastModifiedTime ? (Date.parse(summary.lastModifiedTime) || now) : now;
    waitingProjects.push({ key: `${cleanId}:${stepIndex}`, convId: cleanId, projectId, projectName, convTitle, kind, label, stepIndex, updatedAtMs });
  }
  waitingProjects.sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0));
  nekoWaitingCache = { fetchedAt: now, summaries, waitingProjects };
  return { summaries, waitingProjects };
}

function nekoParseDurationMs(val) {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val !== 'string') return 0;
  const m = /^([\d.]+)s$/i.exec(val.trim());
  if (!m) return 0;
  const sec = parseFloat(m[1]);
  return Number.isFinite(sec) && sec > 0 ? Math.round(sec * 1000) : 0;
}

function nekoCalcMedian(arr) {
  if (!arr || arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const raw = sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return Math.round(raw * 10) / 10;
}

const nekoGenMetaCache = new Map();
async function nekoFetchGeneratorSummary(convId, stepsHint = 0, force = false) {
  const now = Date.now();
  const cached = nekoGenMetaCache.get(convId);
  if (!force && cached && now - cached.ts < 3000 && cached.steps === stepsHint) return cached.data;
  const [gmRes, modelMap] = await Promise.all([
    nekoCallLs('GetCascadeTrajectoryGeneratorMetadata', {
      cascadeId: convId,
      generatorMetadataOffset: 0,
      includeMessages: false,
    }),
    nekoGetModelLabelMap(false),
  ]);
  const list = gmRes && Array.isArray(gmRes.generatorMetadata) ? gmRes.generatorMetadata : [];
  let maxContextTokens = 0;
  let estimatedTokensUsed = 0;
  let modelLabel = '';
  let ttftMs = 0;
  const speedSamples = [];
  const fallbackSamples = [];
  let tokenBreakdown = null;
  for (let i = list.length - 1; i >= 0; i--) {
    const item = list[i];
    const cm = item && item.chatModel;
    if (!cm) continue;
    if (!modelLabel) {
      const mEnum = (item.plannerConfig && item.plannerConfig.requestedModel && (item.plannerConfig.requestedModel.model || item.plannerConfig.requestedModel.alias)) || cm.model || '';
      const rawLbl = cm.modelDisplayName || (item.plannerConfig && item.plannerConfig.modelName) || cm.responseModel || '';
      modelLabel = (mEnum && modelMap.get(String(mEnum))) || (rawLbl && modelMap.get(String(rawLbl).toLowerCase())) || rawLbl || mEnum || '';
    }
    const cwm = cm.chatStartMetadata && cm.chatStartMetadata.contextWindowMetadata;
    if (cwm) {
      if (!maxContextTokens && Number(cwm.maxContextTokens) > 0) maxContextTokens = Number(cwm.maxContextTokens);
      if (!estimatedTokensUsed && Number(cwm.estimatedTokensUsed) > 0) estimatedTokensUsed = Number(cwm.estimatedTokensUsed);
      if (!tokenBreakdown && cwm.tokenBreakdown && Array.isArray(cwm.tokenBreakdown.groups)) {
        tokenBreakdown = {
          totalTokens: Number(cwm.tokenBreakdown.totalTokens) || estimatedTokensUsed,
          groups: cwm.tokenBreakdown.groups.map((g) => ({
            name: g.name || '',
            type: g.type || '',
            numTokens: Number(g.numTokens) || 0,
            children: Array.isArray(g.children)
              ? g.children.slice(0, 12).map((c) => ({ name: c.name || '', numTokens: Number(c.numTokens) || 0 }))
              : [],
          })),
        };
      }
    }
    const sm = nekoParseDurationMs(cm.streamingDuration);
    const usage = cm.usage || {};
    const respOut = Number(usage.responseOutputTokens) || 0;
    const thinkOut = Number(usage.thinkingOutputTokens) || 0;
    const ot = respOut > 0 ? respOut : (thinkOut === 0 ? (Number(usage.outputTokens) || 0) : 0);
    if (sm > 0 && ot > 0) {
      const spd = Math.round((ot / (sm / 1000)) * 10) / 10;
      if (spd > 0 && spd <= 600) {
        if (sm >= 800 && speedSamples.length < 5) speedSamples.push(spd);
        else if (sm >= 450 && fallbackSamples.length < 3) fallbackSamples.push(spd);
      }
    }
    if (!ttftMs) ttftMs = nekoParseDurationMs(cm.timeToFirstToken);
    if (maxContextTokens > 0 && speedSamples.length >= 5 && modelLabel) break;
  }
  const tokPerSec = speedSamples.length > 0 ? nekoCalcMedian(speedSamples) : nekoCalcMedian(fallbackSamples);
  const out = { maxContextTokens, estimatedTokensUsed, modelLabel, ttftMs, tokPerSec, tokenBreakdown };
  setBoundedMap(nekoGenMetaCache, convId, { ts: now, steps: stepsHint, data: out }, 32);
  return out;
}

function nekoCleanUserPrompt(rawContent) {
  if (!rawContent || typeof rawContent !== 'string') return '';
  let text = rawContent;
  const reqMatch = /<USER_REQUEST>\s*([\s\S]*?)\s*<\/USER_REQUEST>/i.exec(text);
  if (reqMatch) {
    text = reqMatch[1];
  } else {
    const sysMsgMatch = /^The following is a <SYSTEM_MESSAGE>[\s\S]*?<SYSTEM_MESSAGE[^>]*>\s*([\s\S]*?)\s*<\/SYSTEM_MESSAGE>/i.exec(text);
    if (sysMsgMatch && sysMsgMatch[1].trim()) {
      text = sysMsgMatch[1];
    } else {
      text = text
        .replace(/<ADDITIONAL_METADATA>[\s\S]*?<\/ADDITIONAL_METADATA>/gi, '')
        .replace(/<USER_SETTINGS_CHANGE>[\s\S]*?<\/USER_SETTINGS_CHANGE>/gi, '')
        .replace(/<EPHEMERAL_MESSAGE>[\s\S]*?<\/EPHEMERAL_MESSAGE>/gi, '');
    }
  }
  return text.replace(/\r\n/g, '\n').trim();
}

function nekoEstimateRawUtf8Bytes(str) {
  if (!str || typeof str !== 'string') return 0;
  let total = Buffer.byteLength(str, 'utf8');
  if (str.includes('<truncated ')) {
    NEKO_TRUNCATED_RE.lastIndex = 0;
    let m;
    while ((m = NEKO_TRUNCATED_RE.exec(str)) !== null) {
      const extra = parseInt(m[1], 10);
      if (Number.isFinite(extra) && extra > 0) total += extra;
    }
  }
  return total;
}

function nekoCleanArgStr(val) {
  if (val === null || val === undefined) return '';
  if (typeof val !== 'string') return String(val);
  let s = val.trim();
  if (s.startsWith('"') && s.endsWith('"') && s.length >= 2) {
    try {
      const parsed = JSON.parse(s);
      if (typeof parsed === 'string') return parsed;
    } catch {}
  }
  if (s.startsWith('"')) s = s.slice(1);
  if (s.endsWith('"')) s = s.slice(0, -1);
  return s.replace(/\\"/g, '"').replace(/\\\\/g, '\\').replace(/\\n/g, '\n').replace(/\\r/g, '\r').replace(/\\t/g, '\t');
}

function nekoExtractToolFilePath(args) {
  if (!args || typeof args !== 'object') return '';
  const raw = args.Path ?? args.AbsolutePath ?? args.TargetFile ?? args.DirectoryPath ?? args.SearchPath ?? args.SearchDirectory ?? args.path ?? '';
  const cleaned = nekoCleanArgStr(raw).trim();
  return cleaned ? cleaned.replace(/\\\\/g, '/').replace(/\\/g, '/') : '';
}

function nekoExtractSkillFromPath(normPath) {
  if (!normPath) return null;
  const m = NEKO_SKILL_RE.exec(normPath);
  return m ? { skillName: m[1], relFile: m[2] } : null;
}

function nekoClassifyToolCat(toolName) {
  if (['read_file', 'view_file', 'view_file_outline', 'view_code_item', 'grep_search', 'find_by_name', 'list_dir'].includes(toolName)) {
    return 'file_reads_search';
  }
  if (['run_command', 'manage_task', 'command_status', 'send_command_input', 'read_terminal', 'schedule'].includes(toolName)) {
    return 'terminal_tasks';
  }
  if (['edit_file', 'write_file', 'replace_file_content', 'multi_replace_file_content', 'delete_file'].includes(toolName)) {
    return 'code_edits_writes';
  }
  return 'subagents_mcp';
}

function nekoFormatToolTarget(toolName, args) {
  const safe = args && typeof args === 'object' ? args : {};
  const normPath = nekoExtractToolFilePath(safe);
  if (toolName === 'read_file' || toolName === 'view_file') {
    const sk = nekoExtractSkillFromPath(normPath);
    let label = sk ? `${sk.skillName}/${sk.relFile}` : (normPath.split('/').filter(Boolean).pop() || normPath || toolName);
    const sL = nekoCleanArgStr(safe.StartLine ?? safe.start_line ?? '').trim();
    const eL = nekoCleanArgStr(safe.EndLine ?? safe.end_line ?? '').trim();
    if (sL && eL) label += ` (L${sL}-${eL})`;
    else if (sL) label += ` (L${sL}+)`;
    else if (eL) label += ` (L1-${eL})`;
    return label;
  }
  if (['edit_file', 'write_file', 'replace_file_content', 'multi_replace_file_content', 'delete_file'].includes(toolName)) {
    return normPath.split('/').filter(Boolean).pop() || normPath || toolName;
  }
  if (toolName === 'run_command') {
    const cmd = nekoCleanArgStr(safe.CommandLine ?? safe.command ?? safe.toolSummary ?? '').replace(/\s+/g, ' ').trim();
    return cmd ? (cmd.length > 64 ? cmd.slice(0, 61) + '...' : cmd) : 'run_command';
  }
  if (toolName === 'grep_search') {
    const q = nekoCleanArgStr(safe.Query ?? safe.query ?? '').replace(/\s+/g, ' ').trim();
    const base = normPath ? normPath.split('/').filter(Boolean).pop() : '';
    const qPart = q ? `"${q.length > 36 ? q.slice(0, 33) + '...' : q}"` : 'grep';
    return base ? `${qPart} in ${base}` : qPart;
  }
  if (toolName === 'call_mcp_tool') {
    return [nekoCleanArgStr(safe.ServerName ?? '').trim(), nekoCleanArgStr(safe.ToolName ?? '').trim()].filter(Boolean).join(' / ') || 'call_mcp_tool';
  }
  if (toolName === 'invoke_subagent') {
    return nekoCleanArgStr(safe.Role ?? safe.role ?? safe.TypeName ?? safe.type_name ?? '').trim() || 'subagent';
  }
  for (const val of Object.values(safe)) {
    const cleaned = nekoCleanArgStr(val).replace(/\s+/g, ' ').trim();
    if (cleaned) return cleaned.length > 50 ? cleaned.slice(0, 47) + '...' : cleaned;
  }
  return toolName;
}

function nekoEstimateToolArgsBytes(args) {
  if (!args || typeof args !== 'object') return 0;
  let total = 0;
  for (const [k, v] of Object.entries(args)) {
    total += Buffer.byteLength(k, 'utf8');
    if (typeof v === 'string') total += nekoEstimateRawUtf8Bytes(nekoCleanArgStr(v));
    else if (v !== null && v !== undefined) total += nekoEstimateRawUtf8Bytes(JSON.stringify(v));
  }
  return total;
}

const nekoTranscriptCache = new Map();
function nekoAnalyzeTranscript(convId) {
  const tp = path.join(NEKO_BRAIN_DIR, convId, '.system_generated', 'logs', 'transcript.jsonl');
  const categoriesMap = {
    file_reads_search: { id: 'file_reads_search', label: '文件读取与检索', labelEn: 'File Reads & Search', count: 0, bytes: 0 },
    terminal_tasks: { id: 'terminal_tasks', label: '终端命令与任务', labelEn: 'Terminal & Tasks', count: 0, bytes: 0 },
    code_edits_writes: { id: 'code_edits_writes', label: '代码编辑与写入', labelEn: 'Code Edits & Writes', count: 0, bytes: 0 },
    subagents_mcp: { id: 'subagents_mcp', label: '子代理与 MCP 工具', labelEn: 'Subagents & MCP', count: 0, bytes: 0 },
  };
  const activeSkillsMap = new Map();
  const activeToolSteps = [];
  const activeFilesMap = new Map();
  let rounds = 0;
  let stepsMax = 0;
  let totalIn = 0;
  let totalCache = 0;
  let totalOut = 0;
  let contextTokens = 0;
  let compactions = 0;
  let isThinking = false;
  let activePromptsCount = 0;
  let activePlannerStepsCount = 0;
  let activeToolCallsCount = 0;
  let userMessagesBytes = 0;
  let assistantTextBytes = 0;
  let checkpointSummaryBytes = 0;
  let firstPlannerTotal = 0;
  let firstPlannerCacheRead = 0;
  let lastPlannerTotal = 0;

  if (!fs.existsSync(tp)) {
    nekoTranscriptCache.delete(convId);
    return {
      exists: false,
      rounds: 0,
      steps: 0,
      inputTokens: 0,
      cacheReadTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      contextTokens: 0,
      compactions: 0,
      cacheHitPct: null,
      isThinking: false,
      activeSkills: [],
      categories: Object.values(categoriesMap).map((c) => ({ ...c, estTokens: 0 })),
      heaviestSteps: [],
      topFiles: [],
      checkpointSummaryEstTokens: 0,
      activePromptsCount: 0,
      activePlannerStepsCount: 0,
      activeToolCallsCount: 0,
      userMessagesBytes: 0,
      assistantTextBytes: 0,
      baseTokens: 0,
      cachedSystemPrefixTokens: 0,
      activeGrowthTokens: 0,
    };
  }

  let st = null;
  try {
    st = fs.statSync(tp);
  } catch {}
  const hasStatKey = Boolean(st && typeof st === 'object' && typeof st.mtimeMs === 'number' && typeof st.size === 'number');
  const cachedTr = hasStatKey ? nekoTranscriptCache.get(convId) : null;
  if (cachedTr && cachedTr.mtimeMs === st.mtimeMs && cachedTr.size === st.size) {
    const freshThinking = Boolean(cachedTr.rawThinkingCandidate && Date.now() - st.mtimeMs < 180000);
    return { ...cachedTr.result, isThinking: freshThinking };
  }

  let rawThinkingCandidate = false;
  const stepsByIdx = new Map();
  const unindexedSteps = [];
  try {
    const lines = fs.readFileSync(tp, 'utf8').split('\n');
    let lastStepType = '';
    let lastStepStatus = '';
    let lastHasTools = false;
    for (const ln of lines) {
      const s = ln.trim();
      if (!s || s.length < 2) continue;
      let obj;
      try { obj = JSON.parse(s); } catch { continue; }
      if (!obj || typeof obj !== 'object') continue;
      const t = obj.type || '';
      lastStepType = t;
      lastStepStatus = obj.status || '';
      lastHasTools = Array.isArray(obj.tool_calls) && obj.tool_calls.length > 0;
      if (typeof obj.step_index === 'number') {
        if (obj.step_index + 1 > stepsMax) stepsMax = obj.step_index + 1;
        const prev = stepsByIdx.get(obj.step_index);
        if (prev) {
          stepsByIdx.set(obj.step_index, {
            ...prev,
            ...obj,
            content: (typeof obj.content === 'string' && obj.content.length > 0) ? obj.content : (prev.content || ''),
            tool_calls: (Array.isArray(obj.tool_calls) && obj.tool_calls.length > 0) ? obj.tool_calls : (prev.tool_calls || []),
            input_tokens: (typeof obj.input_tokens === 'number' && obj.input_tokens > 0) ? obj.input_tokens : (prev.input_tokens || 0),
            cache_read_tokens: (typeof obj.cache_read_tokens === 'number' && obj.cache_read_tokens > 0) ? obj.cache_read_tokens : (prev.cache_read_tokens || 0),
            output_tokens: (typeof obj.output_tokens === 'number' && obj.output_tokens > 0) ? obj.output_tokens : (prev.output_tokens || 0),
          });
        } else {
          stepsByIdx.set(obj.step_index, obj);
        }
      } else {
        unindexedSteps.push(obj);
      }
    }
    rawThinkingCandidate = Boolean(
      lastStepStatus === 'RUNNING' ||
        lastStepType === 'USER_INPUT' ||
        lastStepType === 'GENERIC' ||
        (lastStepType === 'PLANNER_RESPONSE' && lastHasTools)
    );
    isThinking = Boolean(st && Date.now() - st.mtimeMs < 180000 && rawThinkingCandidate);
  } catch {}

  const steps = [...[...stepsByIdx.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1]), ...unindexedSteps];
  let lastCheckpointIdx = -1;
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    if (step.type === 'CHECKPOINT') {
      lastCheckpointIdx = i;
      compactions += 1;
    } else if (step.type === 'USER_INPUT') {
      rounds += 1;
    } else if (step.type === 'PLANNER_RESPONSE') {
      const iTok = Number(step.input_tokens) || 0;
      const cTok = Number(step.cache_read_tokens) || 0;
      const oTok = Number(step.output_tokens) || 0;
      totalIn += iTok;
      totalCache += cTok;
      totalOut += oTok;
      if (iTok + cTok > 0) contextTokens = iTok + cTok;
    }
  }
  if (lastCheckpointIdx >= 0 && steps[lastCheckpointIdx]) {
    checkpointSummaryBytes = nekoEstimateRawUtf8Bytes(steps[lastCheckpointIdx].content || '');
  }

  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    const type = step.type || '';
    const isActive = i > lastCheckpointIdx;
    const content = typeof step.content === 'string' ? step.content : '';

    if (isActive && type === 'USER_INPUT') {
      const cleaned = nekoCleanUserPrompt(content);
      if (cleaned) {
        activePromptsCount += 1;
        userMessagesBytes += nekoEstimateRawUtf8Bytes(cleaned);
      }
      continue;
    }
    if (isActive && type === 'SYSTEM_MESSAGE' && i > 0) {
      const sysBytes = nekoEstimateRawUtf8Bytes(content);
      if (sysBytes > 0) {
        const catKey = NEKO_SENDER_UUID_RE.test(content) ? 'subagents_mcp' : 'terminal_tasks';
        categoriesMap[catKey].count += 1;
        categoriesMap[catKey].bytes += sysBytes;
      }
      continue;
    }
    if (type !== 'PLANNER_RESPONSE') continue;

    const toolCalls = Array.isArray(step.tool_calls) ? step.tool_calls : [];
    if (isActive) {
      activePlannerStepsCount += 1;
      if (content) assistantTextBytes += nekoEstimateRawUtf8Bytes(content);
      const stepTot = (Number(step.input_tokens) || 0) + (Number(step.cache_read_tokens) || 0);
      if (stepTot > 0) {
        if (firstPlannerTotal === 0) {
          firstPlannerTotal = stepTot;
          firstPlannerCacheRead = Number(step.cache_read_tokens) || 0;
        }
        lastPlannerTotal = stepTot;
      }
    }
    if (!isActive || toolCalls.length === 0) continue;

    const turnGenerics = [];
    for (let j = i + 1; j < steps.length; j++) {
      const nt = steps[j].type || '';
      if (nt === 'PLANNER_RESPONSE' || nt === 'CHECKPOINT' || nt === 'USER_INPUT') break;
      if (nt === 'GENERIC') turnGenerics.push(steps[j]);
    }
    let filteredGenerics = turnGenerics;
    let extraSubagentBytes = 0;
    if (turnGenerics.length > toolCalls.length) {
      filteredGenerics = [];
      for (const g of turnGenerics) {
        const gc = typeof g.content === 'string' ? g.content : '';
        if (gc.startsWith('Created the following subagent') && turnGenerics.length - filteredGenerics.length > toolCalls.length - filteredGenerics.length) {
          extraSubagentBytes += nekoEstimateRawUtf8Bytes(gc);
        } else {
          filteredGenerics.push(g);
        }
      }
    }

    for (let k = 0; k < toolCalls.length; k++) {
      const tc = toolCalls[k];
      if (!tc || typeof tc !== 'object') continue;
      const toolName = typeof tc.name === 'string' && tc.name.trim() ? tc.name.trim() : 'unknown';
      const args = tc.args && typeof tc.args === 'object' ? tc.args : {};
      const matchedG = k < filteredGenerics.length ? filteredGenerics[k] : null;
      const argBytes = nekoEstimateToolArgsBytes(args);
      let outputBytes = matchedG ? nekoEstimateRawUtf8Bytes(matchedG.content || '') : 0;
      if (toolName === 'invoke_subagent' && extraSubagentBytes > 0) {
        outputBytes += extraSubagentBytes;
        extraSubagentBytes = 0;
      }
      const totalBytes = argBytes + outputBytes;
      const normPath = nekoExtractToolFilePath(args);
      const skillInfo = (toolName === 'read_file' || toolName === 'view_file') ? nekoExtractSkillFromPath(normPath) : null;

      if (skillInfo) {
        const ex = activeSkillsMap.get(skillInfo.skillName);
        if (ex) {
          ex.count += 1;
          ex.bytes += totalBytes;
          if (!ex.files.includes(skillInfo.relFile)) ex.files.push(skillInfo.relFile);
        } else {
          activeSkillsMap.set(skillInfo.skillName, { name: skillInfo.skillName, files: [skillInfo.relFile], count: 1, bytes: totalBytes });
        }
      } else {
        const catId = nekoClassifyToolCat(toolName);
        categoriesMap[catId].count += 1;
        categoriesMap[catId].bytes += totalBytes;
      }

      activeToolCallsCount += 1;
      activeToolSteps.push({
        stepIndex: typeof step.step_index === 'number' ? step.step_index : i,
        tool: toolName,
        target: nekoFormatToolTarget(toolName, args),
        bytes: totalBytes,
        estTokens: Math.round(totalBytes / 4),
      });

      const isRead = toolName === 'read_file' || toolName === 'view_file';
      const isEdit = ['edit_file', 'write_file', 'replace_file_content', 'multi_replace_file_content'].includes(toolName);
      if (!skillInfo && normPath && (isRead || isEdit)) {
        const fKey = process.platform === 'win32' ? normPath.toLowerCase() : normPath;
        const parts = normPath.split('/').filter(Boolean);
        const label = parts.length >= 2 ? `${parts[parts.length - 2]}/${parts[parts.length - 1]}` : (parts[parts.length - 1] || normPath);
        const exF = activeFilesMap.get(fKey);
        if (exF) {
          if (isRead) exF.readCount += 1;
          if (isEdit) exF.editCount += 1;
          exF.totalCount += 1;
          exF.bytes += totalBytes;
        } else {
          activeFilesMap.set(fKey, { path: normPath, label, readCount: isRead ? 1 : 0, editCount: isEdit ? 1 : 0, totalCount: 1, bytes: totalBytes });
        }
      }
    }
  }

  const totalTokens = totalIn + totalCache + totalOut;
  const denom = totalIn + totalCache;
  const cacheHitPct = denom > 0 ? Math.min(100, Math.round((totalCache / denom) * 1000) / 10) : null;
  if (rounds === 0 && stepsMax > 0) rounds = 1;
  const curTok = lastPlannerTotal > 0 ? lastPlannerTotal : contextTokens;
  const baseTokens = firstPlannerTotal > 0 ? Math.min(firstPlannerTotal, curTok || firstPlannerTotal) : curTok;

  const result = {
    exists: true,
    rounds,
    steps: stepsMax,
    inputTokens: totalIn,
    cacheReadTokens: totalCache,
    outputTokens: totalOut,
    totalTokens,
    contextTokens: curTok,
    compactions,
    cacheHitPct,
    isThinking,
    activeSkills: [...activeSkillsMap.values()].map((s) => ({ ...s, estTokens: Math.round(s.bytes / 4) })).sort((a, b) => b.bytes - a.bytes),
    categories: Object.values(categoriesMap).map((c) => ({ ...c, estTokens: Math.round(c.bytes / 4) })),
    heaviestSteps: activeToolSteps.sort((a, b) => b.bytes - a.bytes).slice(0, 5),
    topFiles: [...activeFilesMap.values()].map((f) => ({ ...f, estTokens: Math.round(f.bytes / 4) })).sort((a, b) => b.bytes - a.bytes).slice(0, 5),
    checkpointSummaryEstTokens: Math.round(checkpointSummaryBytes / 4),
    activePromptsCount,
    activePlannerStepsCount,
    activeToolCallsCount,
    userMessagesBytes,
    assistantTextBytes,
    baseTokens,
    cachedSystemPrefixTokens: firstPlannerCacheRead,
    activeGrowthTokens: Math.max(0, curTok - baseTokens),
  };
  if (hasStatKey) {
    setBoundedMap(nekoTranscriptCache, convId, { mtimeMs: st.mtimeMs, size: st.size, rawThinkingCandidate, result }, 16);
  }
  return { ...result };
}

async function nekoGetState(reqConvId, forceRefresh = false) {
  const convId = reqConvId && NEKO_UUID_RE.test(String(reqConvId).trim()) ? String(reqConvId).trim().toLowerCase() : '';
  const liveScan = await nekoFetchWaitingProjects(Boolean(forceRefresh));
  const summaries = liveScan.summaries || {};
  const waitingProjects = Array.isArray(liveScan.waitingProjects) ? liveScan.waitingProjects : [];
  let conv = null;
  if (convId) {
    const tr = nekoAnalyzeTranscript(convId);
    const traj = summaries[convId] || null;
    if (traj) {
      if (Number(traj.stepCount) > tr.steps) tr.steps = Number(traj.stepCount);
      if (traj.status === 'CASCADE_RUN_STATUS_RUNNING') tr.isThinking = true;
      else if (traj.status === 'CASCADE_RUN_STATUS_IDLE') tr.isThinking = false;
    }
    const gm = await nekoFetchGeneratorSummary(convId, tr.steps, Boolean(forceRefresh));
    const ctxTok = Math.max(tr.contextTokens, gm.estimatedTokensUsed || 0);
    const ctxMax = gm.maxContextTokens || 0;
    const waitHit = waitingProjects.find((w) => w.convId === convId) || null;
    const tm = traj && traj.trajectoryMetadata && typeof traj.trajectoryMetadata === 'object' ? traj.trajectoryMetadata : {};
    const projId = typeof tm.projectId === 'string' ? tm.projectId.trim().toLowerCase() : '';
    const wsUris = nekoCollectWorkspaceUris(traj);
    const title = (traj && ((traj.annotations && traj.annotations.title) || traj.summary)) || (tr.steps > 0 ? `对话 ${convId.slice(0, 8)}` : '新对话');
    const projectName = (waitHit && waitHit.projectName) || ((projId || wsUris.length > 0) ? nekoResolveProjectName(projId, wsUris, title) : '');
    conv = {
      id: convId,
      title,
      projectName,
      isThinking: waitHit ? false : tr.isThinking,
      waitState: waitHit ? waitHit.kind : '',
      modelLabel: gm.modelLabel || '',
      contextTokens: ctxTok,
      contextMaxTokens: ctxMax,
      contextPct: ctxMax > 0 ? Math.min(100, Math.round((ctxTok / ctxMax) * 1000) / 10) : (tr.steps === 0 && ctxTok === 0 ? 0 : null),
    };
  }
  return { ok: true, ts: Date.now(), conv, waitingProjects };
}

async function nekoListConversations() {
  const { summaries } = await nekoFetchWaitingProjects(false);
  const items = [];
  if (summaries && typeof summaries === 'object') {
    for (const [rawId, s] of Object.entries(summaries)) {
      const id = String(rawId || '').trim().toLowerCase();
      if (!NEKO_UUID_RE.test(id) || !s || typeof s !== 'object') continue;
      const mtimeMs = s.lastModifiedTime ? (Date.parse(s.lastModifiedTime) || 0) : 0;
      const title = (s.annotations && s.annotations.title) || s.summary || `对话 ${id.slice(0, 8)}`;
      const steps = Number(s.stepCount) || 0;
      items.push({ id, title: String(title).trim(), steps, mtimeMs });
    }
  }
  if (items.length === 0 && fs.existsSync(NEKO_BRAIN_DIR)) {
    try {
      for (const d of fs.readdirSync(NEKO_BRAIN_DIR, { withFileTypes: true })) {
        if (!d.isDirectory()) continue;
        const id = d.name.toLowerCase();
        if (!NEKO_UUID_RE.test(id)) continue;
        const tp = path.join(NEKO_BRAIN_DIR, id, '.system_generated', 'logs', 'transcript.jsonl');
        try {
          const st = fs.statSync(tp);
          if (st.isFile()) items.push({ id, title: `对话 ${id.slice(0, 8)}`, steps: 0, mtimeMs: st.mtimeMs });
        } catch {}
      }
    } catch {}
  }
  items.sort((a, b) => (b.mtimeMs || 0) - (a.mtimeMs || 0));
  return items.slice(0, 20).map((it) => {
    const tr = nekoAnalyzeTranscript(it.id);
    return {
      id: it.id,
      title: it.title,
      rounds: tr.rounds,
      steps: Math.max(it.steps, tr.steps),
    };
  });
}

async function nekoGetContextBreakdown(reqConvId) {
  const convId = typeof reqConvId === 'string' ? reqConvId.trim().toLowerCase() : '';
  if (!NEKO_UUID_RE.test(convId)) {
    return {
      ok: true,
      id: '',
      title: '',
      modelLabel: '',
      currentTokens: 0,
      observedCeiling: 0,
      compactCount: 0,
      rounds: 0,
      steps: 0,
      tokPerSec: 0,
      ttftMs: 0,
      cacheHitPct: null,
      totalInputTokens: 0,
      totalCacheReadTokens: 0,
      totalOutputTokens: 0,
      totalTokens: 0,
      serverTokenBreakdown: null,
      categories: [],
      activeSkills: [],
      heaviestSteps: [],
      topFiles: [],
      checkpointSummaryEstTokens: 0,
      activePromptsCount: 0,
      activePlannerStepsCount: 0,
      activeToolCallsCount: 0,
    };
  }
  const [liveScan, tr] = await Promise.all([
    nekoFetchWaitingProjects(false),
    Promise.resolve(nekoAnalyzeTranscript(convId)),
  ]);
  const traj = liveScan && liveScan.summaries ? liveScan.summaries[convId] : null;
  const steps = Math.max(tr.steps, traj ? Number(traj.stepCount) || 0 : 0);
  const gm = await nekoFetchGeneratorSummary(convId, steps, true);
  const currentTokens = Math.max(tr.contextTokens, gm.estimatedTokensUsed || 0);
  const observedCeiling = gm.maxContextTokens || 0;
  const title = (traj && ((traj.annotations && traj.annotations.title) || traj.summary)) || `对话 ${convId.slice(0, 8)}`;
  return {
    ok: true,
    id: convId,
    title,
    modelLabel: gm.modelLabel || '',
    currentTokens,
    observedCeiling,
    compactCount: tr.compactions,
    rounds: tr.rounds,
    steps,
    tokPerSec: gm.tokPerSec || 0,
    ttftMs: gm.ttftMs || 0,
    cacheHitPct: tr.cacheHitPct,
    totalInputTokens: tr.inputTokens,
    totalCacheReadTokens: tr.cacheReadTokens,
    totalOutputTokens: tr.outputTokens,
    totalTokens: tr.totalTokens,
    serverTokenBreakdown: gm.tokenBreakdown || null,
    categories: tr.categories,
    activeSkills: tr.activeSkills,
    heaviestSteps: tr.heaviestSteps,
    topFiles: tr.topFiles,
    checkpointSummaryEstTokens: tr.checkpointSummaryEstTokens,
    activePromptsCount: tr.activePromptsCount,
    activePlannerStepsCount: tr.activePlannerStepsCount,
    activeToolCallsCount: tr.activeToolCallsCount,
    baseTokens: tr.baseTokens,
    cachedSystemPrefixTokens: tr.cachedSystemPrefixTokens,
    activeGrowthTokens: Math.max(0, currentTokens - tr.baseTokens),
  };
}

async function nekoPickFrameDialog(dialog, BrowserWindow, senderWc, frameKey) {
  const key = NEKO_FRAME_KEYS.includes(frameKey) ? frameKey : 'idle';
  if (!dialog) return { ok: false, error: 'Dialog unavailable' };
  const win = BrowserWindow && senderWc ? BrowserWindow.fromWebContents(senderWc) : null;
  const labelMap = { idle: '主形象', eat: '思考(吃大米)差分', xd: '戳一下(><)差分', grin: '彩蛋(呲牙笑)差分', wait: '确认/审查差分' };
  const res = await dialog.showOpenDialog(win || undefined, {
    title: `选择自定义${labelMap[key] || '形象'}图片 (PNG / WebP / JPG / GIF)`,
    filters: [{ name: '图片文件', extensions: ['png', 'webp', 'jpg', 'jpeg', 'gif'] }],
    properties: ['openFile'],
  });
  if (!res || res.canceled || !Array.isArray(res.filePaths) || res.filePaths.length === 0) {
    return { ok: false, canceled: true };
  }
  const srcPath = res.filePaths[0];
  const ext = path.extname(srcPath).toLowerCase();
  if (!NEKO_IMAGE_MIMES[ext]) return { ok: false, error: '不支持的图片格式' };
  const st = fs.statSync(srcPath);
  if (!st.isFile() || st.size <= 0 || st.size > 6 * 1024 * 1024) return { ok: false, error: '图片为空或超过 6MB 限制' };
  fs.mkdirSync(NEKO_CUSTOM_DIR, { recursive: true });
  for (const oldExt of Object.keys(NEKO_IMAGE_MIMES)) {
    const oldFile = path.join(NEKO_CUSTOM_DIR, `${key}${oldExt}`);
    if (fs.existsSync(oldFile)) {
      try { fs.rmSync(oldFile, { force: true }); } catch {}
    }
  }
  const destPath = path.join(NEKO_CUSTOM_DIR, `${key}${ext}`);
  fs.copyFileSync(srcPath, destPath);
  const dataUrl = nekoReadImageDataUrl(destPath, 6 * 1024 * 1024);
  if (!dataUrl) return { ok: false, error: '读取自定义图片失败' };
  const cur = nekoLoadPrefs();
  const prefs = nekoSavePrefs({ customFrames: { ...(cur.customFrames || {}), [key]: destPath } });
  return { ok: true, frameKey: key, dataUrl, prefs };
}

function nekoResetFrames(frameKey) {
  const cur = nekoLoadPrefs();
  const nextCf = { ...(cur.customFrames || {}) };
  const targets = frameKey && NEKO_FRAME_KEYS.includes(frameKey) ? [frameKey] : NEKO_FRAME_KEYS;
  for (const k of targets) {
    if (nextCf[k] && nextCf[k].startsWith(NEKO_CUSTOM_DIR)) {
      try { fs.rmSync(nextCf[k], { force: true }); } catch {}
    }
    nextCf[k] = '';
  }
  const prefs = nekoSavePrefs({ customFrames: nextCf });
  const assets = nekoLoadBootAssets(prefs);
  return { ok: true, prefs, frames: assets.frames, defaultFrames: assets.defaultFrames, builtinSkins: assets.builtinSkins };
}

async function nekoPickAudioDialog(dialog, BrowserWindow, senderWc) {
  if (!dialog) return { ok: false, error: 'Dialog unavailable' };
  const win = BrowserWindow && senderWc ? BrowserWindow.fromWebContents(senderWc) : null;
  const res = await dialog.showOpenDialog(win || undefined, {
    title: '选择 Gemini 猫娘戳一戳音效文件',
    filters: [{ name: '音频文件', extensions: ['wav', 'mp3', 'ogg', 'm4a', 'aac', 'flac', 'webm'] }],
    properties: ['openFile'],
  });
  if (!res || res.canceled || !Array.isArray(res.filePaths) || res.filePaths.length === 0) {
    return { ok: false, canceled: true };
  }
  const filePath = res.filePaths[0];
  const ext = path.extname(filePath).toLowerCase();
  const mime = NEKO_AUDIO_MIMES[ext];
  if (!mime) return { ok: false, error: '不支持的音频格式' };
  const b64 = nekoReadBase64File(filePath, 8 * 1024 * 1024);
  if (!b64) return { ok: false, error: '音频文件为空或超过 8MB 限制' };
  const prefs = nekoSavePrefs({ customAudioPath: filePath, soundSet: 'custom', soundEnabled: true });
  return { ok: true, prefs, customAudio: { path: filePath, name: path.basename(filePath), mime, b64 } };
}

module.exports = {
  initPatchBackend,
  _test: {
    readUserBundle,
    parseConversationMetrics,
    runTokenAnalyticsQuery,
    detectInstalledExternalEditors,
    detectCustomUserFonts,
    redactPredictionText,
    parseTaskChecklistMd,
    sanitizeNextPromptSuggestion,
    predictNextPromptLocal,
    readRehydrateHookEnabled,
    setRehydrateHookEnabled,
    OFFICIAL_GOOGLE_CODESIGN_REQ,
    resolveRunningMacAppPath,
    readAutoRepatchEnabled,
    resolveAutoRepatchScriptPath,
    buildMacPostQuitUpdateScript,
    setupAdhocMacUpdaterBridge,
    readAgInlineDiff,
    isAgSensitivePath,
    resolveAgLocalPath,
    parseAgUnifiedDiff,
    AgOmniPreviewServer,
    parsePatchSemver,
    comparePatchSemver,
    normalizePatchTag,
    isAllowedPatchDownloadUrl,
    extractTagArchiveCandidates,
    normalizePatchReleaseInfo,
    parseGithubReleaseAtom,
    buildPatchSelfUpdateShellScript,
    nekoNormalizePrefs,
    nekoClassifyWaitingStep,
    nekoExtractSkillFromPath,
    nekoClassifyToolCat,
    nekoFormatToolTarget,
    nekoAnalyzeTranscript,
    LOCAL_ENDPOINT,
    USER_DIR,
    CACHE_DIR,
    RUNTIME_DIR,
    RUNTIME_PATCHER_PATH,
    AUTO_REPATCH_LOG_PATH,
    hasSqlite: Boolean(DatabaseSync)
  }
};
