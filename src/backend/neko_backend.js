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
