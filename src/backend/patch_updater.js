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
  const disp = '__PATCH_DISPLAY__';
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
      'User-Agent': `${PATCH_REPO_NAME}/__PATCH_DISPLAY__`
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
      'User-Agent': `${PATCH_REPO_NAME}/__PATCH_DISPLAY__`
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
      'User-Agent': `${PATCH_REPO_NAME}/__PATCH_DISPLAY__`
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
