'use strict';
/**
 * Antigravity __PATCH_DISPLAY__ 本地无 CDP 主进程后端引擎 (assets/patch_backend.js)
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
const BASE_VERSION = '__PATCH_BUILD_ID__';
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
