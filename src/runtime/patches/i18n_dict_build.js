  const EXEMPT_LOWER_SET = new Set(__AG_EXEMPT_LOWER_JSON__);
  const RE_CURLY_APOS = /[\u2018\u2019]/g;
  const DICT_APOS = new Map();
  const DICT_CI = new Map();
  for (const k in DICT) {
    const v = DICT[k];
    if (typeof v !== 'string') continue;
    const kNorm = k.indexOf('\u2019') !== -1 || k.indexOf('\u2018') !== -1 ? k.replace(RE_CURLY_APOS, "'") : k;
    const lk = kNorm.toLowerCase();
    if (EXEMPT_LOWER_SET.has(lk)) {
      delete DICT[k];
      continue;
    }
    if (kNorm !== k && !(kNorm in DICT) && !DICT_APOS.has(kNorm)) {
      DICT_APOS.set(kNorm, v);
    }
    if (!DICT_CI.has(lk)) DICT_CI.set(lk, v);
  }

  // 用户额外覆盖词条（来自 ~/.gemini/antigravity/patch_user/i18n.override.json，支持热重载且优先级高于 DICT）
  let USER_OVERRIDE_EXACT = new Map();
  let USER_OVERRIDE_APOS = new Map();
  let USER_OVERRIDE_CI = new Map();
  let USER_EXEMPT_REGEXES = [];
  let USER_EXEMPT_POPUPS = new Set();
  function rebuildUserI18nOverride(rawObj) {
    USER_OVERRIDE_EXACT = new Map();
    USER_OVERRIDE_APOS = new Map();
    USER_OVERRIDE_CI = new Map();
    USER_EXEMPT_REGEXES = [];
    USER_EXEMPT_POPUPS = new Set();
    const keys = [];
    if (rawObj && typeof rawObj === 'object') {
      if (Array.isArray(rawObj._exemptRegexes)) {
        for (const pat of rawObj._exemptRegexes) {
          if (typeof pat !== 'string' || !pat) continue;
          try {
            USER_EXEMPT_REGEXES.push(new RegExp(pat, 'i'));
          } catch (e) {}
        }
      }
      if (Array.isArray(rawObj._exemptPopups)) {
        for (const p of rawObj._exemptPopups) {
          if (typeof p === 'string' && p.trim()) {
            USER_EXEMPT_POPUPS.add(p.trim().toLowerCase());
          }
        }
      }
      for (const k of Object.keys(rawObj)) {
        const v = rawObj[k];
        if (!k || k.startsWith('_') || typeof v !== 'string') continue;
        const kNorm = k.indexOf('\u2019') !== -1 || k.indexOf('\u2018') !== -1 ? k.replace(RE_CURLY_APOS, "'") : k;
        const lk = kNorm.toLowerCase();
        if (EXEMPT_LOWER_SET.has(lk)) continue;
        USER_OVERRIDE_EXACT.set(k, v);
        if (kNorm !== k && !USER_OVERRIDE_APOS.has(kNorm)) USER_OVERRIDE_APOS.set(kNorm, v);
        if (!USER_OVERRIDE_CI.has(lk)) USER_OVERRIDE_CI.set(lk, v);
        keys.push(k);
      }
    }
    boot.i18nOverrideKeys = keys;
  }
  rebuildUserI18nOverride(rawUserOverrideInit);

  // V10 融合：编译 V9 的 434 条首字符分桶安全动态正则模板
  const RAW_V9_DYNAMIC_PATTERNS = Array.isArray(boot.dynamicPatterns) ? boot.dynamicPatterns : [];
  const V9_DIGIT_REGEXES = [];
  const V9_REGEX_BUCKETS = Object.create(null);
  const V9_FALLBACK_REGEXES = [];
  for (let i = 0; i < RAW_V9_DYNAMIC_PATTERNS.length; i++) {
    const item = RAW_V9_DYNAMIC_PATTERNS[i];
    if (!Array.isArray(item) || item.length < 2) continue;
    const pat = item[0];
    const rep = item[1];
    let compiledRe = null;
    try {
      compiledRe = new RegExp(pat);
    } catch (e) {
      continue;
    }
    const entry = [compiledRe, rep];
    if (pat.startsWith('^([0-9]') || pat.startsWith('^\\d')) {
      V9_DIGIT_REGEXES.push(entry);
    } else if (pat.length >= 2 && pat[0] === '^') {
      const ch = pat[1];
      if (ch === '\\' && pat.length >= 3 && '+()[]?.$'.includes(pat[2])) {
        const bKey = pat[2];
        if (!V9_REGEX_BUCKETS[bKey]) V9_REGEX_BUCKETS[bKey] = [];
        V9_REGEX_BUCKETS[bKey].push(entry);
      } else if (/[A-Za-z0-9 @'"#%<>:,;-]/.test(ch)) {
        if (!V9_REGEX_BUCKETS[ch]) V9_REGEX_BUCKETS[ch] = [];
        V9_REGEX_BUCKETS[ch].push(entry);
      } else {
        V9_FALLBACK_REGEXES.push(entry);
      }
    } else {
      V9_FALLBACK_REGEXES.push(entry);
    }
  }
  function applyV9RegexBucket(trimmed, bucket) {
    if (!bucket) return null;
    for (let i = 0; i < bucket.length; i++) {
      const pair = bucket[i];
      if (pair[0].test(trimmed)) {
        return trimmed.replace(pair[0], pair[1]);
      }
    }
    return null;
  }