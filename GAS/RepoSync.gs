/**
 * 訪客風險危害告知系統 - RepoSync：從 GitHub 檢查並更新這個 Apps Script 專案的程式碼
 *
 * 方向只有一個：GitHub（XDTAHO/Tahoxdsafty 的 main 分支）→ 這個專案。不會寫任何東西到 GitHub。
 *
 * 平常從試算表選單「⚙️ 程式更新」操作（選單寫在 tools.gs）。選單不能用時，也可以在編輯器執行同樣的三個函式：
 *   1. checkRepoUpdate    逐檔比對 GitHub 和目前的程式，在「執行記錄」列出差異。只讀，不改任何東西。
 *   2. applyRepoUpdate    看過差異後執行：先把目前的程式存成一個版本（備份），再換成剛才檢查的那一版。
 *   3. restoreLastBackup  換回上一次 applyRepoUpdate 前的備份。
 *
 * 這張表單已上線，所以有幾道保護：
 *   - 專案裡有清單（GAS/sync-manifest.json）以外的檔案時，停止更新，不會自動刪除。
 *   - SECRET_KEY 一律沿用專案目前的值，不會被 GitHub 上的值蓋掉，記錄裡也不顯示。
 *   - appsscript.json（權限設定）、指令碼屬性、觸發條件、試算表資料都不會動。
 *   - GitHub 上的程式有語法錯誤或重複宣告時，停止更新。
 *
 * 第一次設定請看 GAS/README.md。這個檔案也由 GitHub 更新，請改 repo，不要在編輯器修改。
 */

const REPO_SYNC = {
  REPO: 'XDTAHO/Tahoxdsafty',
  BRANCH: 'main',
  MANIFEST_PATH: 'GAS/sync-manifest.json',
  SCRIPT_API: 'https://script.googleapis.com/v1/projects/',
  CHECK_VALID_HOURS: 24,
  MAX_DIFF_LINES: 60,
  KEEP_LIVE: ['SECRET_KEY'] // 這些常數沿用專案目前的值，不用 GitHub 上的值
};

/** 1. 檢查：列出 GitHub 與這個專案的差異（不修改任何東西）；回傳比對結果給選單使用 */
function checkRepoUpdate() {
  const props = PropertiesService.getScriptProperties();
  props.deleteProperty('SYNC_CHECKED');
  const r = repoSyncCompare_('');
  r.current = props.getProperty('SYNC_VERSION') || '';
  repoSyncReport_(r);
  if (r.problems.length > 0) {
    console.log('✕ 目前不能更新，請先處理：\n' + r.problems.map(function (p) { return '  • ' + p; }).join('\n'));
    return r;
  }
  if (r.changes.length === 0) {
    props.setProperty('SYNC_VERSION', r.version);
    return r;
  }
  props.setProperty('SYNC_CHECKED', JSON.stringify({ ref: r.ref, digest: r.digest, live: r.liveDigest, at: Date.now() }));
  console.log('→ 「-」的行更新後會消失，「+」的行會加入。確認沒問題後，從上方選單選「applyRepoUpdate」再按「執行」。');
  return r;
}

/** 2. 套用：先備份目前的程式，再換成 checkRepoUpdate 檢查過的那一版；回傳 { version, backup } */
function applyRepoUpdate() {
  const props = PropertiesService.getScriptProperties();
  const checked = JSON.parse(props.getProperty('SYNC_CHECKED') || 'null');
  if (!checked || Date.now() - checked.at > REPO_SYNC.CHECK_VALID_HOURS * 3600 * 1000) {
    throw new Error('請先檢查（checkRepoUpdate），看過差異後再更新（檢查結果 ' + REPO_SYNC.CHECK_VALID_HOURS + ' 小時內有效）。');
  }
  const r = repoSyncCompare_(checked.ref);
  if (r.digest !== checked.digest || r.liveDigest !== checked.live) {
    props.deleteProperty('SYNC_CHECKED');
    throw new Error((r.digest !== checked.digest ? 'GitHub 上的內容' : '這個專案的程式') + '在檢查之後又有修改。沒有更新任何東西，請重新檢查一次（checkRepoUpdate）。');
  }
  if (r.problems.length > 0) throw new Error('沒有更新任何東西：' + r.problems.join('；'));
  if (r.changes.length === 0) {
    props.deleteProperty('SYNC_CHECKED');
    console.log('已經和 GitHub 相同，不用更新。');
    return { version: r.version, backup: 0 };
  }

  const stamp = Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyy/MM/dd HH:mm');
  const before = props.getProperty('SYNC_VERSION');
  const backup = repoSyncApi_('post', 'versions', { description: 'RepoSync 更新前備份 ' + (before ? before + ' ' : '') + stamp });
  if (!backup.versionNumber) throw new Error('備份沒有成功，沒有更新任何東西。');
  props.setProperty('SYNC_LAST_BACKUP', String(backup.versionNumber));
  console.log('已備份目前的程式：版本 ' + backup.versionNumber);

  repoSyncApi_('put', 'content', { files: r.next });
  props.deleteProperty('SYNC_CHECKED');
  props.deleteProperty('SYNC_VERSION');
  repoSyncVerify_(r.next);
  props.setProperty('SYNC_VERSION', r.version);
  console.log('✓ 已更新 ' + r.changes.length + ' 個檔案：' + r.changes.map(function (c) { return c.name + '（' + c.label + '）'; }).join('、'));
  console.log('完成。請重新整理這個編輯器分頁和試算表，再測試表單。要退回時執行 restoreLastBackup（會換回版本 ' + backup.versionNumber + '）。');
  return { version: r.version, backup: backup.versionNumber };
}

/** 3. 退回：換回上一次 applyRepoUpdate 前的備份（SECRET_KEY 仍沿用目前的值） */
function restoreLastBackup() {
  const props = PropertiesService.getScriptProperties();
  const backup = repoSyncLastBackup_();
  const old = backup.files;
  const live = repoSyncByName_(repoSyncApi_('get', 'content').files || []);
  old.forEach(function (f) {
    if (f.type === 'SERVER_JS' && live[f.name]) f.source = repoSyncKeepLive_(live[f.name].source, f.source).source;
  });
  repoSyncApi_('put', 'content', { files: old });
  props.deleteProperty('SYNC_CHECKED');
  props.deleteProperty('SYNC_VERSION');
  repoSyncVerify_(old);
  console.log('✓ 程式已換回版本 ' + backup.number + ' 的內容。請重新整理這個編輯器分頁和試算表。');
}

// ---------------------------------------------------------------- 內部用

/** 上一次更新前的備份（只讀） */
function repoSyncLastBackup_() {
  const number = Number(PropertiesService.getScriptProperties().getProperty('SYNC_LAST_BACKUP') || '0');
  if (!number) throw new Error('沒有備份紀錄（還沒有更新過）。');
  const files = (repoSyncApi_('get', 'content?versionNumber=' + number).files || []).map(repoSyncPlainFile_);
  if (files.length === 0) throw new Error('讀不到版本 ' + number + ' 的內容，沒有改動任何東西。');
  return { number: number, description: repoSyncApi_('get', 'versions/' + number).description || '', files: files };
}

/** 讀 GitHub 與專案、比對；ref＝要讀的 commit（空字串：讀 main 最新的 commit） */
function repoSyncCompare_(ref) {
  const sha = ref || repoSyncLatestSha_();
  ref = sha || REPO_SYNC.BRANCH; // 讀不到最新 commit 時改讀 main，GitHub 最多會慢 5 分鐘
  const manifest = repoSyncManifest_(ref);
  const repoFiles = manifest.files.map(function (f) {
    return { name: f.name, type: 'SERVER_JS', source: repoSyncRaw_(ref, f.path) };
  });
  const current = (repoSyncApi_('get', 'content').files || []).map(repoSyncPlainFile_);
  const live = repoSyncByName_(current);
  const changes = [];
  const problems = [];
  const kept = [];

  const wanted = repoFiles.map(function (f) {
    const now = live[f.name];
    const k = repoSyncKeepLive_(now ? now.source : '', f.source);
    k.kept.forEach(function (n) { kept.push(f.name + ' 的 ' + n); });
    k.missing.forEach(function (n) {
      problems.push('GitHub 的「' + f.name + '」寫有 ' + n + '，但專案的「' + f.name + '」找不到可沿用的值。為避免換成 GitHub 上公開的值，先停止。');
    });
    const w = { name: f.name, type: f.type, source: k.source };
    if (!now) changes.push({ name: f.name, label: '新增', before: '', after: w.source });
    else if (now.type !== w.type) problems.push('專案的「' + f.name + '」不是指令碼檔案。');
    else if (repoSyncNormalize_(now.source) !== repoSyncNormalize_(w.source)) changes.push({ name: f.name, label: '修改', before: now.source, after: w.source });
    return w;
  });

  const byName = repoSyncByName_(wanted);
  changes.forEach(repoSyncDiff_);
  const extras = current.filter(function (f) { return f.name !== 'appsscript' && !byName[f.name] && manifest.keep.indexOf(f.name) < 0; });
  extras.forEach(function (f) {
    const twin = wanted.filter(function (w) { return !live[w.name] && repoSyncLooksSame_(f.source, w.source); })[0];
    problems.push(twin
      ? '專案的「' + f.name + '」看起來就是 GitHub 的「' + twin.name + '」：請在編輯器把「' + f.name + '」改名為「' + twin.name + '」，再檢查一次。'
      : '專案有一個 GitHub 清單沒有的檔案「' + f.name + '」：請先確認它的用途（要保留、改名或刪除）。');
  });

  // 更新後的完整內容：沿用原本的檔案順序，appsscript 與 keep 的檔案原樣保留，新檔案放最後
  const next = current.map(function (f) { return byName[f.name] || f; })
    .concat(wanted.filter(function (w) { return !live[w.name]; }));
  if (!live.appsscript) problems.push('讀不到專案的 appsscript.json。');
  if (extras.length === 0) {
    const bad = repoSyncSyntaxError_(next);
    if (bad) problems.push('更新後的程式會有錯誤（' + bad + '），請先修正 GitHub 上的程式。');
  }
  return {
    ref: ref, isLatest: ref !== REPO_SYNC.BRANCH, version: manifest.version, notes: manifest.notes,
    next: next, changes: changes, problems: problems, kept: kept,
    digest: repoSyncDigest_([manifest, repoFiles]), liveDigest: repoSyncDigest_(current)
  };
}

/** 把 KEEP_LIVE 的常數換成專案目前的值；專案找不到值時列在 missing */
function repoSyncKeepLive_(liveSource, repoSource) {
  const out = { source: repoSource, kept: [], missing: [] };
  REPO_SYNC.KEEP_LIVE.forEach(function (name) {
    const inRepo = repoSyncConst_(name).exec(out.source);
    if (!inRepo) return;
    const inLive = repoSyncConst_(name).exec(liveSource || '');
    if (!inLive) { out.missing.push(name); return; }
    out.source = out.source.slice(0, inRepo.index) + inRepo[1] + inLive[2] + out.source.slice(inRepo.index + inRepo[0].length);
    out.kept.push(name);
  });
  return out;
}
/** 比對行首的「const 名稱 = '字串'」：[1] 等號前、[2] 含引號的值 */
function repoSyncConst_(name) {
  return new RegExp('^([ \\t]*(?:const|let|var)[ \\t]+' + name + '[ \\t]*=[ \\t]*)(\'(?:[^\'\\\\\\n]|\\\\.)*\'|"(?:[^"\\\\\\n]|\\\\.)*"|`(?:[^`\\\\]|\\\\.)*`)', 'm');
}
/** 記錄裡遮住密鑰 */
function repoSyncMask_(line) {
  REPO_SYNC.KEEP_LIVE.forEach(function (name) {
    line = line.replace(new RegExp('(' + name + '[^=:]*[=:][ \\t]*)([\'"`]).*', 'g'), '$1（不顯示）');
  });
  return line.replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----.*/g, '（私鑰，不顯示）');
}

/** 用 V8 檢查語法與重複宣告（只解析，不執行）；沒有問題回傳空字串 */
function repoSyncSyntaxError_(files) {
  const js = files.filter(function (f) { return f.type === 'SERVER_JS'; });
  for (let i = 0; i < js.length; i++) {
    const e = repoSyncParse_(js[i].source);
    if (e) return js[i].name + '：' + e;
  }
  return repoSyncParse_(js.map(function (f) { return f.source; }).join('\n;\n'));
}
function repoSyncParse_(source) {
  try { new Function(source + '\n'); return ''; } catch (e) { return e && e.name === 'SyntaxError' ? e.message : ''; }
}

function repoSyncNormalize_(text) { return String(text || '').replace(/\r\n/g, '\n').replace(/\s+$/, ''); }
function repoSyncByName_(files) {
  const map = {};
  files.forEach(function (f) { map[f.name] = f; });
  return map;
}
function repoSyncPlainFile_(f) { return { name: f.name, type: f.type, source: f.source || '' }; }
function repoSyncDigest_(value) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify(value), Utilities.Charset.UTF_8));
}
/** 兩份程式有一個以上同名的最外層函式：視為同一個檔案改了名字 */
function repoSyncLooksSame_(a, b) {
  const names = function (s) { return (repoSyncNormalize_(s).match(/^function\s+[\w$]+/gm) || []); };
  const inB = names(b);
  return names(a).some(function (n) { return inB.indexOf(n) >= 0; });
}

/** 更新後讀回來確認內容一致 */
function repoSyncVerify_(expected) {
  const now = repoSyncByName_(repoSyncApi_('get', 'content').files || []);
  const wrong = expected.filter(function (f) { return !now[f.name] || repoSyncNormalize_(now[f.name].source) !== repoSyncNormalize_(f.source); });
  if (wrong.length > 0) {
    throw new Error('寫入後檢查發現內容不一致：' + wrong.map(function (f) { return f.name; }).join('、') + '。請重新整理後再檢查一次；需要時退回上一版（restoreLastBackup）。');
  }
}

/** 記錄：版本與每個檔案的差異 */
function repoSyncReport_(r) {
  console.log('GitHub：' + REPO_SYNC.REPO + ' ' + r.version + '（' + r.ref.slice(0, 7) + '）' + (r.notes ? '\n更新內容：' + r.notes : '') +
    (r.isLatest ? '' : '\n（讀不到最新的 commit，改讀 main；剛合併的修改可能要等 5 分鐘才看得到）'));
  if (r.kept.length > 0) console.log('沿用專案目前的值（GitHub 的值不會套用）：' + r.kept.join('、'));
  if (r.changes.length === 0) {
    if (r.problems.length === 0) console.log('✓ 和 GitHub 完全相同，不用更新。');
    return;
  }
  console.log('有 ' + r.changes.length + ' 個檔案不同：');
  r.changes.forEach(function (c) {
    const more = c.lines.length - REPO_SYNC.MAX_DIFF_LINES;
    console.log(['【' + c.name + '】' + c.summary].concat(c.lines.slice(0, REPO_SYNC.MAX_DIFF_LINES))
      .concat(more > 0 ? ['  …（還有 ' + more + ' 行沒有列出）'] : []).join('\n'));
  });
}

/** 算出一個檔案的逐行差異，寫進 c.summary（一句話）與 c.lines（- 專案目前有、+ GitHub 有；數字是行號） */
function repoSyncDiff_(c) {
  const a = repoSyncNormalize_(c.before).split('\n'), b = repoSyncNormalize_(c.after).split('\n');
  c.lines = [];
  if (c.label === '新增') { c.summary = '新增（' + b.length + ' 行）'; return; }
  const lcs = [];
  for (let i = a.length; i >= 0; i--) {
    lcs[i] = new Array(b.length + 1).fill(0);
    if (i === a.length) continue;
    for (let j = b.length - 1; j >= 0; j--) {
      lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  let i = 0, j = 0, removed = 0, added = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { i++; j++; }
    else if (i < a.length && (j >= b.length || lcs[i + 1][j] >= lcs[i][j + 1])) { c.lines.push('  - ' + (i + 1) + '｜' + repoSyncMask_(a[i])); i++; removed++; }
    else { c.lines.push('  + ' + (j + 1) + '｜' + repoSyncMask_(b[j])); j++; added++; }
  }
  c.summary = '修改（刪除 ' + removed + ' 行、加入 ' + added + ' 行）';
}

/** main 最新的 commit；GitHub API 常因查詢次數限制而讀不到，所以先用 git 的方式問。都讀不到時回傳空字串 */
function repoSyncLatestSha_() {
  const sources = [
    { url: 'https://github.com/' + REPO_SYNC.REPO + '/info/refs?service=git-upload-pack', headers: {}, find: new RegExp('([0-9a-f]{40}) refs/heads/' + REPO_SYNC.BRANCH + '(?![\\w./-])') },
    { url: 'https://api.github.com/repos/' + REPO_SYNC.REPO + '/commits/' + REPO_SYNC.BRANCH, headers: { Accept: 'application/vnd.github.sha' }, find: /^\s*([0-9a-f]{40})\s*$/ }
  ];
  for (let i = 0; i < sources.length; i++) {
    try {
      const res = UrlFetchApp.fetch(sources[i].url, { muteHttpExceptions: true, headers: sources[i].headers });
      const found = res.getResponseCode() === 200 ? sources[i].find.exec(res.getContentText()) : null;
      if (found) return found[1];
    } catch (e) { /* 換下一種方式 */ }
  }
  return '';
}

function repoSyncRaw_(ref, path) {
  if (!/^GAS\/[A-Za-z0-9_\-./]+$/.test(path) || path.indexOf('..') >= 0) throw new Error('清單裡的路徑不合規定：' + path);
  const res = UrlFetchApp.fetch('https://raw.githubusercontent.com/' + REPO_SYNC.REPO + '/' + ref + '/' + path, { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw new Error('讀不到 GitHub 上的 ' + path + '（回應 ' + res.getResponseCode() + '）。沒有改動任何東西。');
  const text = res.getContentText('UTF-8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  if (!text.trim()) throw new Error('GitHub 上的 ' + path + ' 是空的。沒有改動任何東西。');
  return text;
}

function repoSyncManifest_(ref) {
  const m = JSON.parse(repoSyncRaw_(ref, REPO_SYNC.MANIFEST_PATH));
  if (!m || !Array.isArray(m.files) || m.files.length === 0) throw new Error(REPO_SYNC.MANIFEST_PATH + ' 格式不對');
  const seen = {};
  m.files.forEach(function (f) {
    if (!/^[A-Za-z0-9_\-]+$/.test(f.name || '') || f.name === 'appsscript' || seen[f.name]) throw new Error('清單裡的檔名不合規定：' + f.name);
    seen[f.name] = true;
  });
  return { version: String(m.version || '（未標版本）'), notes: String(m.notes || ''), files: m.files, keep: Array.isArray(m.keep) ? m.keep : [] };
}

/** 呼叫 Apps Script API（只針對這個專案自己），錯誤時說明怎麼處理 */
function repoSyncApi_(method, path, body) {
  const options = {
    method: method, muteHttpExceptions: true, contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }
  };
  if (body) options.payload = JSON.stringify(body);
  const res = UrlFetchApp.fetch(REPO_SYNC.SCRIPT_API + ScriptApp.getScriptId() + '/' + path, options);
  const code = res.getResponseCode();
  const text = res.getContentText();
  if (code >= 200 && code < 300) return text ? JSON.parse(text) : {};
  let msg = text;
  try { msg = JSON.parse(text).error.message || text; } catch (e) { /* 用原文 */ }
  if (/has not enabled the Apps Script API/i.test(msg)) {
    throw new Error('請先打開 https://script.google.com/home/usersettings ，把「Google Apps Script API」設為開啟，過幾分鐘再試。');
  }
  if (/has not been used in project|is disabled/i.test(msg)) {
    throw new Error('這個專案的 Google Cloud 專案沒有啟用 Apps Script API，請看 GAS/README.md「常見問題」。（原始訊息：' + msg.slice(0, 200) + '）');
  }
  if (code === 403 && /insufficient|scope/i.test(msg)) {
    throw new Error('權限不足：請確認 appsscript.json 的 oauthScopes 有 script.projects，再執行一次 checkRepoUpdate 並按「允許」。（原始訊息：' + msg.slice(0, 200) + '）');
  }
  throw new Error('Apps Script API 回應 ' + code + '：' + msg.slice(0, 300));
}
