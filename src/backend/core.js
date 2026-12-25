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
          currentDisplay: '__PATCH_DISPLAY__',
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
