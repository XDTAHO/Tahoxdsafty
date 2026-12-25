/**
 * 訪客風險危害告知系統 - SYNC 同步邏輯
 * 負責 Sheet 與 Firestore 之間的資料轉換與上下行雙向同步
 */

// 發佈金鑰放在「專案設定 → 指令碼屬性」，名稱如下，值和 Cloudflare 的 CF_API_KEY 相同。請勿把金鑰寫進程式（repo 是公開的）。
const PUBLISH_KEY_PROPERTY = 'CF_API_KEY';

// 匯入回覆：每批筆數，以及安全時間（GAS 上限 6 分鐘；沒處理完的留在雲端，下次再匯入）
const IMPORT_BATCH_SIZE = 100;
const IMPORT_MAX_MS = 4 * 60 * 1000;

function publishToFirestore() {
  const publishKey = (PropertiesService.getScriptProperties().getProperty(PUBLISH_KEY_PROPERTY) || '').trim();
  if (!publishKey) {
    throw new Error(`尚未設定指令碼屬性 ${PUBLISH_KEY_PROPERTY}（專案設定 → 指令碼屬性，值和 Cloudflare 的 CF_API_KEY 相同）。`);
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  
  // 1. 處理 Config (純 JSON)
  const configData = ss.getSheetByName(SHEET_NAMES.CONFIG).getDataRange().getValues();
  const configPayload = {};
  for (let i = 1; i < configData.length; i++) {
    const key = configData[i][0];
    const value = configData[i][1];
    if (!key) continue;
    configPayload[key] = value;
  }
  
  // 2. 處理 Schema (純 JSON)
  const schemaData = ss.getSheetByName(SHEET_NAMES.SCHEMA).getDataRange().getValues();
  const questions = [];
  for (let i = 1; i < schemaData.length; i++) {
    const fieldId = schemaData[i][0];
    if (!fieldId) continue;
    questions.push({
      id: fieldId,
      label: schemaData[i][1],
      type: schemaData[i][2],
      required: schemaData[i][3],
      options: schemaData[i][4]
    });
  }

  // 3. 處理 I18N (純 JSON)
  const i18nSheet = ss.getSheetByName(SHEET_NAMES.I18N);
  const i18nPayload = { supported_languages: [] };
  if (i18nSheet) {
    const lastRow = i18nSheet.getLastRow();
    const lastCol = i18nSheet.getLastColumn();

    if (lastRow >= 3 && lastCol >= 2) {
      const langData = i18nSheet.getRange(1, 1, lastRow, lastCol).getValues();
      const dicts = {};

      for (let c = 1; c < lastCol; c++) {
        const code = String(langData[1][c]).trim();
        const label = String(langData[2][c]).trim();
        if (code) {
          i18nPayload.supported_languages.push({ code: code, label: label });
          dicts[code] = {};
        }
      }

      for (let r = 3; r < lastRow; r++) { 
        const originalText = String(langData[r][0]).trim();
        if (!originalText) continue;
        for (let c = 1; c < lastCol; c++) {
          const code = String(langData[1][c]).trim();
          if (!code) continue;
          const translatedText = String(langData[r][c]).trim();
          dicts[code][originalText] = translatedText || originalText;
        }
      }

      for (const [code, dict] of Object.entries(dicts)) {
        i18nPayload[`dict_${code}`] = JSON.stringify(dict);
      }
    }
  }

  // 4. 打包為單一 JSON Payload 發佈
  const fullPayload = {
    config: configPayload,
    schema: { questions: questions },
    i18n: i18nPayload
  };

  // [修改] 填寫您實際的 Pages 網址 + /api/form
  const WORKER_URL = 'https://tahoxdsafty.pages.dev/api/form'; 

  const options = {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${publishKey}` },
    contentType: 'application/json',
    payload: JSON.stringify(fullPayload),
    muteHttpExceptions: true
  };

  const response = UrlFetchApp.fetch(WORKER_URL, options);
  if (response.getResponseCode() === 401) {
    throw new Error(`金鑰不符：請確認指令碼屬性 ${PUBLISH_KEY_PROPERTY} 和 Cloudflare 的 CF_API_KEY 相同，且 Cloudflare 改完後已重新部署。`);
  }
  if (response.getResponseCode() !== 200) {
    throw new Error(`發佈至 Cloudflare 失敗: ${response.getContentText()}`);
  }
}

/**
 * 匯入回覆：每批先寫入試算表，確認寫入後才刪除雲端。
 * 以 B 欄的 Firestore ID 判斷是否已匯入，中途失敗後再執行不會重複。
 */
function syncSubmissionsFromFirestore() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) throw new Error('另一個匯入正在進行中，請稍候再試。');

  try {
    const startTime = Date.now();
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.SUBMISSIONS);
    const lastRow = sheet.getLastRow();
    const importedIds = new Set(lastRow > 0 ? sheet.getRange(1, 2, lastRow, 1).getValues().map(r => String(r[0])) : []);
    let importedCount = 0;

    while (Date.now() - startTime < IMPORT_MAX_MS) {
      const response = callFirestore(`submissions?pageSize=${IMPORT_BATCH_SIZE}`, 'GET');
      const docs = response.documents || [];
      if (docs.length === 0) break;

      const newDocs = docs.filter(doc => !importedIds.has(_submissionId(doc)));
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

  const labels = new Map(); // 新增的題目：欄位 ID -> 題目
  const schemaData = sheet.getParent().getSheetByName(SHEET_NAMES.SCHEMA).getDataRange().getValues();
  for (let i = 1; i < schemaData.length; i++) {
    const id = String(schemaData[i][0]).trim();
    if (id && !knownIds.has(id)) labels.set(id, String(schemaData[i][1]).trim());
  }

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
      new Date(doc.createTime).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei' }),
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