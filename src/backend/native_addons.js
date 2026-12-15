// ============================================================================
// 原生无 CDP 内联 Diff 与 Omni 侧边栏本地预览后端（专为 antigravity-zh-enhanced 轻量重写）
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

