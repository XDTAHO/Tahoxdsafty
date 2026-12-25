/**
 * 訪客風險危害告知系統 - SYNC 同步邏輯
 * 題目：試算表 → Cloudflare（線上表單）；回覆：Firestore → 試算表
 */

// 發佈金鑰放在「專案設定 → 指令碼屬性」，名稱如下，值和 Cloudflare 的 CF_API_KEY 相同。請勿把金鑰寫進程式（repo 是公開的）。
const PUBLISH_KEY_PROPERTY = 'CF_API_KEY';

// 匯入回覆：每批筆數，以及安全時間（GAS 上限 6 分鐘；沒處理完的留在雲端，下次再匯入）
const IMPORT_BATCH_SIZE = 100;
const IMPORT_MAX_MS = 4 * 60 * 1000;

// 線上表單的網址 + /api/form（換網址時，functions/api/form.js 的 PRODUCTION_HOST 要一起改）
const WORKER_URL = 'https://tahoxdsafty.pages.dev/api/form';

// 「設定」工作表只有這幾項會公開到線上表單，其他列不會發佈
const PUBLIC_CONFIG_KEYS = ['FORM_TITLE', 'FORM_SUBTITLE', 'SUCCESS_MSG', 'IS_ACTIVE'];
const QUESTION_TYPES = ['text', 'email', 'date', 'radio', 'checkbox'];
const MAX_QUESTIONS = 35;

// 系統使用的欄位，不能當作題目的欄位 ID
const RESERVED_IDS = ['createdAt', 'submitterEmail', 'lang', 'form_version'];

// 每次發佈的完整內容都留在這個工作表，日後可以查某一筆回覆當時看到的題目與翻譯
const PUBLISH_LOG_SHEET = '發佈紀錄';

/**
 * 讀取試算表，產生要發佈的內容（只讀取，不發佈）
 * 回傳 { payload, missing }；missing：語言名稱 -> 沒有翻譯的文字
 */
function buildFormContent() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  // 1. 設定：只取公開的項目
  const config = {};
  const configRows = ss.getSheetByName(SHEET_NAMES.CONFIG).getDataRange().getValues();
  PUBLIC_CONFIG_KEYS.forEach(key => {
    const row = configRows.find(r => String(r[0]).trim() === key);
    if (row) config[key] = typeof row[1] === 'string' ? row[1].trim() : row[1];
  });

  // 2. 題目
  const questions = ss.getSheetByName(SHEET_NAMES.SCHEMA).getDataRange().getValues().slice(1)
    .filter(row => String(row[0]).trim())
    .map(row => ({
      id: String(row[0]).trim(),
      label: String(row[1]).trim(),
      type: String(row[2]).trim(),
      required: row[3],
      options: String(row[4] === undefined ? '' : row[4]).trim()
    }));

  // 3. 多語翻譯：第 2 列是語言代碼、第 3 列是語言名稱、第 4 列起是 A 欄原文與各語言翻譯
  const i18n = { supported_languages: [] };
  const missing = {};
  const uiTexts = getUiTexts();
  const usedTexts = new Set([...Object.keys(uiTexts), config.FORM_TITLE, config.FORM_SUBTITLE, config.SUCCESS_MSG].filter(Boolean).map(String));
  questions.forEach(q => [q.label, ...q.options.split('|').map(o => o.trim())].filter(Boolean).forEach(text => usedTexts.add(text)));

  const i18nSheet = ss.getSheetByName(SHEET_NAMES.I18N);
  const table = i18nSheet && i18nSheet.getLastRow() >= 3 ? i18nSheet.getDataRange().getValues() : [];
  for (let c = 1; table.length > 0 && c < table[1].length; c++) {
    const code = String(table[1][c]).trim();
    if (!code) continue;
    const label = String(table[2][c]).trim() || code;
    const dict = {};
    const translated = new Set();
    for (let r = 3; r < table.length; r++) {
      const original = String(table[r][0]).trim();
      const text = String(table[r][c]).trim();
      if (!original) continue;
      const isDone = text && text !== 'TIMEOUT'; // TIMEOUT 是翻譯中斷的記號，不能發佈出去
      dict[original] = isDone ? text : original;
      if (isDone) translated.add(original);
    }
    i18n.supported_languages.push({ code: code, label: label });
    i18n[`dict_${code}`] = JSON.stringify(dict);
    if (code !== 'zh-TW') {
      const lacking = Array.from(usedTexts).filter(text => !translated.has(text) && !(uiTexts[text] && uiTexts[text][code]));
      if (lacking.length > 0) missing[label] = lacking;
    }
  }

  return { payload: { config: config, schema: { questions: questions }, i18n: i18n }, missing: missing };
}

/**
 * 發佈前檢查；live＝目前線上的內容（讀不到時是 null）
 * errors：必須修正才能發佈；warnings：提醒，可以自行決定
 */
function checkFormContent(content, live) {
  const errors = [];
  const warnings = [];
  const { config, schema: { questions } } = content.payload;

  if (!config.FORM_TITLE) errors.push('「設定」沒有 FORM_TITLE（表單標題）。');
  if (questions.length === 0) errors.push('「題目及選項」沒有任何題目。');
  if (questions.length > MAX_QUESTIONS) errors.push(`題目有 ${questions.length} 題，最多 ${MAX_QUESTIONS} 題。`);

  const seen = new Set();
  questions.forEach(q => {
    const name = `題目「${q.label || q.id}」`;
    if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(q.id) || RESERVED_IDS.includes(q.id)) errors.push(`${name}的欄位 ID「${q.id}」不能使用。請用英文字母開頭，只含英文、數字和底線。`);
    if (seen.has(q.id)) errors.push(`欄位 ID「${q.id}」重複，答案會互相覆蓋。`);
    seen.add(q.id);
    if (!q.label) errors.push(`欄位 ID「${q.id}」沒有題目文字。`);
    if (!QUESTION_TYPES.includes(q.type)) errors.push(`${name}的類型「${q.type}」不正確，可用：${QUESTION_TYPES.join('、')}。`);
    if (['radio', 'checkbox'].includes(q.type) && !q.options.split('|').some(o => o.trim())) errors.push(`${name}沒有選項。`);
    if (q.type === 'text' && /電子郵件|電子信箱|e-?mail/i.test(q.label)) warnings.push(`${name}的類型是 text，不會檢查格式。改成 email 就會檢查。`);
  });

  const lacking = Object.keys(content.missing);
  if (lacking.length > 0) {
    const counts = lacking.map(label => `${label} ${content.missing[label].length} 段`).join('、');
    warnings.push(`有文字沒有翻譯，會顯示中文（${counts}），例如「${content.missing[lacking[0]][0].slice(0, 20)}」。請先執行選單 1「更新翻譯」。`);
  }

  if (!live) {
    warnings.push('讀不到目前線上的內容，無法比對差異。');
  } else {
    ((live.schema && live.schema.questions) || []).forEach(old => {
      const now = questions.find(q => q.id === String(old.id).trim());
      const oldLabel = String(old.label).trim();
      if (!now) warnings.push(`線上的題目「${oldLabel}」會被移除。`);
      else if (now.label !== oldLabel) warnings.push(`欄位 ID「${now.id}」的題目由「${oldLabel}」改成「${now.label}」。只是修改文字沒關係；如果改問別的事，請換新的欄位 ID，新舊答案才不會混在同一欄。`);
    });
  }
  if (!isFormOpen_(config)) warnings.push('「設定」的 IS_ACTIVE 是關閉，發佈後訪客不能填寫。');

  return { errors: errors, warnings: warnings };
}

function isFormOpen_(config) {
  return !(config.IS_ACTIVE === false || String(config.IS_ACTIVE).toUpperCase() === 'FALSE');
}

/** 目前線上的內容；讀不到時丟出錯誤 */
function fetchLiveForm() {
  const response = UrlFetchApp.fetch(WORKER_URL, { muteHttpExceptions: true });
  if (response.getResponseCode() !== 200) throw new Error(`讀不到線上表單（回應 ${response.getResponseCode()}）。`);
  const live = JSON.parse(response.getContentText());
  if (!live.schema) throw new Error('線上還沒有表單內容。');
  return live;
}

/** 線上內容是否和試算表相同（不比較版本編號） */
function isSameContent(live, payload) {
  const text = data => JSON.stringify([data.config, data.schema, data.i18n]);
  return text(live) === text(payload);
}

/** 給內容一個新的版本編號並發佈；回傳版本編號 */
function publishNewVersion(payload) {
  const version = Utilities.formatDate(new Date(), 'Asia/Taipei', "'V'yyyyMMdd-HHmmss");
  publishForm({ version: version, config: payload.config, schema: payload.schema, i18n: payload.i18n });
  return version;
}

/** 把發佈的內容寫入「發佈紀錄」工作表 */
function logPublish(version, payload) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(PUBLISH_LOG_SHEET);
  if (!sheet) {
    const active = ss.getActiveSheet();
    sheet = ss.insertSheet(PUBLISH_LOG_SHEET, ss.getNumSheets());
    ss.setActiveSheet(active); // 新增工作表後回到原本的畫面
    _setupSheetHeaders(sheet, ['表單版本', '標題', '題目', '語言', '完整內容（系統用）']);
  }
  const questions = payload.schema.questions.map((q, i) => `${i + 1}. ${q.label}${q.options ? `【${q.options}】` : ''}`).join('\n');
  const languages = payload.i18n.supported_languages.map(l => l.label).join('、');
  // 一格最多 5 萬字，太長時分成好幾格
  const row = [version, payload.config.FORM_TITLE, questions, languages, ...JSON.stringify(payload).match(/[\s\S]{1,45000}/g)];
  const missingColumns = row.length - sheet.getMaxColumns();
  if (missingColumns > 0) sheet.insertColumnsAfter(sheet.getMaxColumns(), missingColumns);
  const range = sheet.getRange(sheet.getLastRow() + 1, 1, 1, row.length).setValues([row]);
  range.setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
}

/** 把內容發佈到線上表單，並記下時間 */
function publishForm(payload) {
  const props = PropertiesService.getScriptProperties();
  const publishKey = (props.getProperty(PUBLISH_KEY_PROPERTY) || '').trim();
  if (!publishKey) {
    throw new Error(`尚未設定指令碼屬性 ${PUBLISH_KEY_PROPERTY}（專案設定 → 指令碼屬性，值和 Cloudflare 的 CF_API_KEY 相同）。`);
  }

  const response = UrlFetchApp.fetch(WORKER_URL, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${publishKey}` },
    contentType: 'application/json',
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });
  if (response.getResponseCode() === 401) {
    throw new Error(`金鑰不符：請確認指令碼屬性 ${PUBLISH_KEY_PROPERTY} 和 Cloudflare 的 CF_API_KEY 相同，且 Cloudflare 改完後已重新部署。`);
  }
  if (response.getResponseCode() !== 200) {
    throw new Error(`發佈至 Cloudflare 失敗: ${response.getContentText()}`);
  }
  props.setProperty('LAST_PUBLISH_AT', String(Date.now()));
}

/**
 * 只切換線上表單的開放狀態：沿用線上目前的題目，不會把試算表還沒發佈的修改一起送出
 */
function setFormOpen(isOpen) {
  const lastPublish = Number(PropertiesService.getScriptProperties().getProperty('LAST_PUBLISH_AT') || 0);
  if (Date.now() - lastPublish < 2 * 60 * 1000) {
    throw new Error('剛剛才發佈過，線上內容可能還在更新。請等 2 分鐘再操作。');
  }
  const live = fetchLiveForm();
  const config = {};
  PUBLIC_CONFIG_KEYS.forEach(key => { if (key in live.config) config[key] = live.config[key]; });
  config.IS_ACTIVE = isOpen;
  publishForm({ version: live.version, config: config, schema: live.schema, i18n: live.i18n });

  // 試算表的設定一起改，下次發佈才不會又變回來
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.CONFIG);
  const row = sheet.getDataRange().getValues().findIndex(r => String(r[0]).trim() === 'IS_ACTIVE') + 1;
  if (row > 0) sheet.getRange(row, 2).setValue(isOpen);
}

/**
 * 匯入回覆：每批先寫入試算表，確認寫入後才刪除雲端。
 * 以 B 欄的 Firestore ID 判斷是否已匯入，中途失敗後再執行不會重複。
 * 每日觸發條件也是執行這個函式（event 有 triggerUid），請勿改名。
 */
function syncSubmissionsFromFirestore(event) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) throw new Error('另一個匯入正在進行中，請稍候再試。');

  try {
    const startTime = Date.now();
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.SUBMISSIONS);
    const lastRow = sheet.getLastRow();
    const importedIds = new Set(lastRow > 0 ? sheet.getRange(1, 2, lastRow, 1).getValues().map(r => String(r[0])) : []);
    let importedCount = 0;
    _convertTextTimes(sheet);

    while (Date.now() - startTime < IMPORT_MAX_MS) {
      const response = callFirestore(`submissions?pageSize=${IMPORT_BATCH_SIZE}`, 'GET');
      const docs = response.documents || [];
      if (docs.length === 0) break;

      // 「編號-2」是網頁沒收到回應時的重送；原編號已經存在時就是同一筆，不重複寫入
      const batchIds = new Set(docs.map(_submissionId));
      const newDocs = docs.filter(doc => {
        const id = _submissionId(doc);
        const originalId = id.endsWith('-2') ? id.slice(0, -2) : '';
        return !importedIds.has(id) && !(originalId && (importedIds.has(originalId) || batchIds.has(originalId)));
      });
      if (newDocs.length > 0) {
        _appendSubmissions(sheet, newDocs);
        SpreadsheetApp.flush(); // 確定寫入試算表後才往下刪除雲端
        newDocs.forEach(doc => importedIds.add(_submissionId(doc)));
        importedCount += newDocs.length;
      }

      for (const doc of docs) {
        if (Date.now() - startTime > IMPORT_MAX_MS) break;
        callFirestore(doc.name.split('databases/(default)/documents/')[1], 'DELETE');
      }
    }

    const props = PropertiesService.getScriptProperties();
    props.setProperty('LAST_IMPORT_AT', String(Date.now()));
    if (event && event.triggerUid) props.setProperty('LAST_AUTO_IMPORT_AT', String(Date.now()));
    return importedCount;
  } finally {
    lock.releaseLock();
  }
}

function _submissionId(doc) {
  return doc.name.split('/').pop();
}

/**
 * 寫入一批回覆：前 11 欄固定；「題目及選項」另外新增的題目接在最右邊，標題為「題目 (欄位 ID)」。
 * 對不到題目的內容（例如題目已刪除）放進「其他內容 (_other)」，不會遺失。
 */
function _appendSubmissions(sheet, docs) {
  const fixedIds = ['name', 'company', 'role', 'visit_date', 'risk_awareness', 'safety_rules', 'emergency_info', 'agreement'];
  const knownIds = new Set([...fixedIds, 'submitterEmail', 'createdAt']);

  // 欄位 ID -> 標題：系統記錄的語言與版本，以及新增的題目
  const labels = new Map([['lang', '填寫語言'], ['form_version', '表單版本']]);
  const schemaData = sheet.getParent().getSheetByName(SHEET_NAMES.SCHEMA).getDataRange().getValues();
  for (let i = 1; i < schemaData.length; i++) {
    const id = String(schemaData[i][0]).trim();
    if (id && !knownIds.has(id)) labels.set(id, String(schemaData[i][1]).trim());
  }

  docs = docs.slice().sort((a, b) => new Date(a.createTime) - new Date(b.createTime)); // 依填寫時間排序
  const startRow = sheet.getLastRow() + 1;
  const extraColumns = new Map(); // 欄位 ID -> 這一批的值

  const rows = docs.map((doc, index) => {
    const fields = doc.fields || {};
    const others = [];
    Object.keys(fields).filter(id => !knownIds.has(id)).forEach(id => {
      const value = _fromFirestoreValue(fields[id]);
      if (!labels.has(id)) {
        if (value !== '') others.push(`${id}: ${value}`);
        return;
      }
      if (!extraColumns.has(id)) extraColumns.set(id, docs.map(() => ['']));
      extraColumns.get(id)[index][0] = value;
    });
    if (others.length > 0) {
      if (!extraColumns.has('_other')) extraColumns.set('_other', docs.map(() => ['']));
      extraColumns.get('_other')[index][0] = _fromFirestoreValue({ stringValue: others.join('\n').slice(0, 5000) });
    }

    return [
      new Date(doc.createTime),
      _submissionId(doc),
      _fromFirestoreValue(fields.submitterEmail),
      ...fixedIds.map(id => _fromFirestoreValue(fields[id]))
    ];
  });

  // 先寫新增題目的欄位，最後才寫含 Firestore ID 的固定欄位：中途失敗時這批不會被當成已匯入
  for (const [id, values] of extraColumns) {
    const col = _submissionColumn(sheet, id, labels.get(id) || '其他內容');
    sheet.getRange(startRow, col, values.length, 1).setValues(values);
  }
  sheet.getRange(startRow, 1, rows.length, rows[0].length).setValues(rows);
  sheet.getRange(startRow, 1, rows.length, 1).setNumberFormat(TIME_FORMAT);
}

const TIME_FORMAT = 'yyyy/mm/dd hh:mm:ss';

/** 舊資料的時間是文字（例如「2026/12/25 下午1:17:01」），不能排序；改成真正的日期時間，內容不變 */
function _convertTextTimes(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return;
  sheet.getRange(2, 1, lastRow - 1, 1).getValues().forEach(([value], index) => {
    const m = typeof value === 'string' && /^(\d{4})\/(\d{1,2})\/(\d{1,2}) ?(上午|下午) ?(\d{1,2}):(\d{2}):(\d{2})$/.exec(value.trim());
    if (!m) return;
    const hour = Number(m[5]) % 12 + (m[4] === '下午' ? 12 : 0);
    const time = new Date(Date.UTC(m[1], m[2] - 1, m[3], hour - 8, m[6], m[7])); // 台灣時間 = UTC+8
    sheet.getRange(index + 2, 1).setValue(time).setNumberFormat(TIME_FORMAT);
  });
}

/** 找標題結尾是「(欄位 ID)」的欄；沒有就在最右邊新增 */
function _submissionColumn(sheet, id, label) {
  const lastCol = Math.max(sheet.getLastColumn(), 11);
  const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  const found = headers.findIndex((h, i) => i >= 11 && String(h).trim().endsWith(`(${id})`));
  if (found >= 0) return found + 1;

  const col = lastCol + 1;
  if (col > sheet.getMaxColumns()) sheet.insertColumnAfter(sheet.getMaxColumns());
  sheet.getRange(1, col).setValue(`${label} (${id})`).setFontWeight('bold').setBackground('#1d4ed8').setFontColor('white');
  return col;
}

function _toFirestoreValue(val) {
  if (val === null || val === '') return { nullValue: null };
  if (typeof val === 'boolean' || val === 'TRUE' || val === 'FALSE') {
    return { booleanValue: val === true || val === 'TRUE' };
  }
  if (!isNaN(val) && typeof val !== 'string') return { doubleValue: Number(val) };
  return { stringValue: String(val) };
}

function _fromFirestoreValue(valObj) {
  if (!valObj) return '';
  
  let rawValue = '';
  if ('stringValue' in valObj) rawValue = valObj.stringValue;
  else if ('booleanValue' in valObj) rawValue = valObj.booleanValue;
  else if ('integerValue' in valObj) rawValue = valObj.integerValue;
  else if ('doubleValue' in valObj) rawValue = valObj.doubleValue;
  else if ('timestampValue' in valObj) rawValue = valObj.timestampValue;
  else if ('arrayValue' in valObj) {
    rawValue = (valObj.arrayValue.values || []).map(_fromFirestoreValue).join(', ');
  } else {
    rawValue = JSON.stringify(valObj);
  }
  
  // [新增安全防護] 試算表公式注入防護 (CSV/Formula Injection)
  // 阻擋惡意訪客輸入以 =、+、-、@ 開頭的文字，強迫轉為純文字
  if (typeof rawValue === 'string' && /^[=\+\-@]/.test(rawValue.trim())) {
    rawValue = "'" + rawValue;
  }
  
  return rawValue;
}