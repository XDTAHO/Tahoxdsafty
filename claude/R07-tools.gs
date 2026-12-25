/**
 * 試算表選單，以及「設定」工作表的核取方塊
 */

function onOpen() {
  const ui = SpreadsheetApp.getUi();
  ui.createMenu('🚀 訪客系統管理')
    .addItem('1. 🌐 更新翻譯', 'menuExtractAndTranslate')
    .addItem('2. 🔼 檢查並發佈到線上表單', 'menuPublishToFirebase')
    .addItem('3. 🔽 立即匯入回覆', 'menuSyncFromFirebase')
    .addSeparator()
    .addItem('📊 系統狀態', 'menuSystemStatus')
    .addItem('🚦 開放／關閉表單', 'menuToggleForm')
    .addSeparator()
    .addSubMenu(ui.createMenu('⚙️ 程式更新')
      .addItem('檢查並更新程式', 'menuCheckUpdate')
      .addItem('退回上一版程式', 'menuRestoreBackup'))
    .addToUi();
}

/**
 * 「設定」工作表的核取方塊：依 A 欄的名稱判斷，可以搬到任何一列，但名稱不能改
 * 注意：為取得外部連線權限，由可安裝的觸發條件執行，請勿改名
 */
function installedOnEdit(e) {
  if (!e || !e.range) return;

  const sheet = e.range.getSheet();
  if (sheet.getName() !== SHEET_NAMES.CONFIG || e.range.getColumn() !== 2) return;
  if (e.value !== 'TRUE' && e.value !== true) return;

  const actions = { '資料上傳快取': menuPublishToFirebase, '填寫資料快取下載': menuSyncFromFirebase };
  const action = actions[String(sheet.getRange(e.range.getRow(), 1).getValue()).trim()];
  if (!action) return;
  e.range.setValue(false); // 取消勾選，營造按鈕感
  action();
}

/**
 * 檢查題目與翻譯，列出摘要，按「是」才發佈到線上表單
 */
function menuPublishToFirebase() {
  const ui = SpreadsheetApp.getUi();
  try {
    const content = buildFormContent();
    let live = null;
    try { live = fetchLiveForm(); } catch (error) { console.warn(error); }
    const { errors, warnings } = checkFormContent(content, live);

    if (errors.length > 0) {
      ui.alert('還不能發佈，請先修正', `${_bulletList(errors)}\n\n線上表單沒有任何變動。`, ui.ButtonSet.OK);
      return;
    }

    const payload = content.payload;
    const languages = payload.i18n.supported_languages.filter(l => l.code !== 'zh-TW').map(l => l.label);
    const message = [
      `標題：${payload.config.FORM_TITLE}`,
      `題目：${payload.schema.questions.length} 題`,
      `語言：繁體中文${languages.map(l => `、${l}`).join('')}`,
      `狀態：${isFormOpen_(payload.config) ? '開放填寫' : '關閉'}`
    ];
    if (live && live.version && isSameContent(live, payload)) message.push('', '線上已經是相同的內容，不用再發佈。');
    if (warnings.length > 0) message.push('', '⚠️ 請留意：', _bulletList(warnings));
    message.push('', '確定要發佈嗎？訪客會立刻看到新內容。');
    if (ui.alert('發佈前確認', message.join('\n'), ui.ButtonSet.YES_NO) !== ui.Button.YES) return;

    const version = publishNewVersion(payload);
    let logResult = `完整內容已存到「${PUBLISH_LOG_SHEET}」工作表。`;
    try { logPublish(version, payload); } catch (error) { logResult = `⚠️ 「${PUBLISH_LOG_SHEET}」沒有寫入：${error.message}`; }
    ui.alert('發佈成功', `線上表單已更新為版本 ${version}，最慢約 1 分鐘後所有訪客都會看到新內容。\n\n${logResult}`, ui.ButtonSet.OK);
  } catch (error) {
    ui.alert('發佈失敗', error.message, ui.ButtonSet.OK);
  }
}

function _bulletList(items) {
  const shown = items.slice(0, 12).map(item => `• ${item}`);
  if (items.length > shown.length) shown.push(`• …還有 ${items.length - shown.length} 項`);
  return shown.join('\n');
}

/**
 * 立即匯入回覆（每天也會自動匯入），匯入後清除雲端暫存
 */
function menuSyncFromFirebase() {
  const ui = SpreadsheetApp.getUi();
  try {
    const count = syncSubmissionsFromFirestore();
    ui.alert('匯入完成', count > 0 ? `已匯入 ${count} 筆回覆到「${SHEET_NAMES.SUBMISSIONS}」。` : '目前沒有新的回覆。', ui.ButtonSet.OK);
  } catch (error) {
    ui.alert('匯入失敗', error.message, ui.ButtonSet.OK);
  }
}

/**
 * 一次列出目前狀態（只讀取，不改任何東西）
 */
function menuSystemStatus() {
  const ui = SpreadsheetApp.getUi();
  const props = PropertiesService.getScriptProperties();
  const time = key => {
    const at = Number(props.getProperty(key) || 0);
    return at ? Utilities.formatDate(new Date(at), 'Asia/Taipei', 'yyyy/MM/dd HH:mm') : '還沒有紀錄';
  };
  const lines = [];
  const section = (title, read) => {
    let text;
    try { text = read(); } catch (error) { text = `⚠️ ${error.message}`; }
    lines.push(`${title}：${text}`);
  };

  let live = null;
  section('線上表單', () => { live = fetchLiveForm(); return isFormOpen_(live.config) ? '開放填寫' : '⚠️ 關閉中'; });
  section('線上內容', () => {
    if (!live) return '⚠️ 讀不到，無法比對';
    return isSameContent(live, buildFormContent().payload) ? '和試算表相同' : '⚠️ 試算表有還沒發佈的修改（剛發佈完請等 1 分鐘再看）';
  });
  section('翻譯', () => {
    const missing = buildFormContent().missing;
    const labels = Object.keys(missing);
    return labels.length === 0 ? '沒有缺漏' : `⚠️ 有缺漏：${labels.map(l => `${l} ${missing[l].length} 段`).join('、')}`;
  });
  section('上次發佈', () => time('LAST_PUBLISH_AT') + (live && live.version ? `（版本 ${live.version}）` : ''));
  section('送出檢查', () => {
    const response = UrlFetchApp.fetch(WORKER_URL.replace('/form', '/submit'), { muteHttpExceptions: true });
    const state = JSON.parse(response.getContentText());
    if (!state.ready) return '⚠️ 伺服器端還沒設定好（Cloudflare 的 FIREBASE_SERVICE_ACCOUNT）';
    return state.turnstile ? '伺服器檢查、機器人驗證都已啟用' : '⚠️ 還沒啟用機器人驗證（Cloudflare 的 TURNSTILE_SITE_KEY、TURNSTILE_SECRET_KEY）';
  });
  lines.push('');
  section('雲端待匯入', () => {
    const response = callFirestore('submissions?pageSize=300&mask.fieldPaths=__name__', 'GET');
    return `${(response.documents || []).length} 筆${response.nextPageToken ? '以上' : ''}`;
  });
  section('上次匯入', () => time('LAST_IMPORT_AT'));
  section('每日自動匯入', () => {
    const at = Number(props.getProperty('LAST_AUTO_IMPORT_AT') || 0);
    if (!at) return '還沒有紀錄（第一次自動執行後才會顯示）';
    const isLate = Date.now() - at > 26 * 60 * 60 * 1000;
    return time('LAST_AUTO_IMPORT_AT') + (isLate ? '\n⚠️ 超過一天沒有自動匯入，請檢查 Apps Script 的「觸發條件」和「執行項目」。' : '');
  });
  const timeZone = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  if (timeZone !== 'Asia/Taipei') lines.push(`⚠️ 試算表的時區是 ${timeZone}，回覆時間會顯示成當地時間。請到「檔案 → 設定」改成台北。`);
  lines.push('');
  section('發佈金鑰', () => props.getProperty(PUBLISH_KEY_PROPERTY) ? '已設定' : '⚠️ 沒有設定');
  section('程式版本', () => props.getProperty('SYNC_VERSION') || '沒有紀錄，請執行「檢查並更新程式」');

  ui.alert('系統狀態', lines.join('\n'), ui.ButtonSet.OK);
}

/**
 * 開放或關閉線上表單，不影響題目
 */
function menuToggleForm() {
  const ui = SpreadsheetApp.getUi();
  try {
    const isOpen = isFormOpen_(fetchLiveForm().config);
    const message = isOpen
      ? '線上表單目前「開放填寫」。\n\n要關閉嗎？關閉後訪客會看到「表單目前尚未開放填寫」。'
      : '線上表單目前「關閉」。\n\n要開放填寫嗎？';
    if (ui.alert('開放／關閉表單', `${message}\n題目和翻譯不會變動。`, ui.ButtonSet.YES_NO) !== ui.Button.YES) return;

    setFormOpen(!isOpen);
    ui.alert(isOpen ? '表單已關閉' : '表單已開放', '最慢約 1 分鐘後生效。', ui.ButtonSet.OK);
  } catch (error) {
    ui.alert('沒有變更', error.message, ui.ButtonSet.OK);
  }
}

/**
 * 執行文字擷取與 Google 翻譯
 */
function menuExtractAndTranslate() {
  const ui = SpreadsheetApp.getUi();
  try {
    const counts = extractAndTranslate();
    ui.alert('翻譯完成', `已補上或更新 ${counts} 筆翻譯，請到「多語翻譯」工作表檢查。\n\n題目已有的翻譯不會被覆蓋；按鈕與提示訊息使用系統內建的翻譯。`, ui.ButtonSet.OK);
  } catch (error) {
    ui.alert('翻譯失敗', error.toString(), ui.ButtonSet.OK);
  }
}

/**
 * 檢查 GitHub 有沒有新版程式；有的話列出更新內容，按「是」才更新（更新前自動備份）
 */
function menuCheckUpdate() {
  const ui = SpreadsheetApp.getUi();
  try {
    const r = checkRepoUpdate();

    if (r.problems.length > 0) {
      ui.alert('目前不能更新', `${r.problems.map(p => `• ${p}`).join('\n')}\n\n沒有改動任何東西。`, ui.ButtonSet.OK);
      return;
    }
    if (r.changes.length === 0) {
      const delay = r.isLatest ? '' : '\n\n（目前讀不到 GitHub 最新的紀錄。如果剛剛才合併，請 5 分鐘後再檢查一次。）';
      ui.alert('程式已是最新版', `目前版本：${r.version}${delay}`, ui.ButtonSet.OK);
      return;
    }

    const message = [
      `目前版本：${r.current || '（沒有紀錄）'}`,
      `新版本：${r.version}`
    ];
    if (r.notes) message.push(`更新內容：${r.notes}`);
    message.push('', '會更新的檔案：', ...r.changes.map(c => `• ${c.name}：${c.summary}`));
    if (r.current === r.version) message.push('', '⚠️ 版本編號相同，但程式內容不同，可能有人直接改過程式。請先確認原因再更新。');
    message.push('', '更新前會自動備份，試算表的資料與設定不受影響。', '現在要更新嗎？');
    if (ui.alert('有新版程式', message.join('\n'), ui.ButtonSet.YES_NO) !== ui.Button.YES) return;

    const done = applyRepoUpdate();
    ui.alert('更新完成', `已更新為 ${done.version}，更新前的程式已備份為版本 ${done.backup}。\n\n請重新整理試算表網頁，選單才會換成新版。`, ui.ButtonSet.OK);
  } catch (error) {
    ui.alert('更新沒有完成', error.message, ui.ButtonSet.OK);
  }
}

/**
 * 換回上一次更新前的程式備份
 */
function menuRestoreBackup() {
  const ui = SpreadsheetApp.getUi();
  try {
    const backup = repoSyncLastBackup_();
    const message = [`會把程式換回版本 ${backup.number}（${backup.description}）。`, '試算表的資料與設定不受影響。'];
    if (!backup.files.some(f => /function\s+menuCheckUpdate\b/.test(f.source))) {
      message.push('', '⚠️ 這份備份還沒有「程式更新」選單。退回後要更新，必須到 Apps Script 編輯器執行 checkRepoUpdate 和 applyRepoUpdate。');
    }
    message.push('', '確定要退回嗎？');
    if (ui.alert('退回上一版程式', message.join('\n'), ui.ButtonSet.YES_NO) !== ui.Button.YES) return;

    restoreLastBackup();
    ui.alert('已退回上一版', `程式已換回版本 ${backup.number}。\n\n請重新整理試算表網頁。`, ui.ButtonSet.OK);
  } catch (error) {
    ui.alert('退回沒有完成', error.message, ui.ButtonSet.OK);
  }
}
