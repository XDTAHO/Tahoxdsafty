/**
 * 訪客風險危害告知系統 - I18N 多語系處理邏輯
 * 負責自動擷取設定與題目的文字，並呼叫 Google Translate 補齊未翻譯的欄位
 */

// 網頁本身的文字；和 index.html 裡 t('…') 的文字必須完全相同
const UI_TEXTS = [
  '確認提交',
  '提交成功！',
  '填寫下一份',
  '正在儲存中...',
  '寫入失敗：',
  '您尚有必填欄位未完成，請檢查帶有 * 記號的項目！',
  '電子郵件格式不正確，請檢查！',
  '目前網路連線不穩或已斷線，請確認網路狀態後再提交！',
  '網路不穩，資料還沒送出。請不要關閉這個頁面，連線恢復後會自動送出。',
  '您提交的太頻繁了！為保護系統，請稍候 30 秒再試。',
  '驗證沒有通過，請重新整理頁面後再試一次。',
  '表單內容已更新，請重新整理頁面後再填寫一次。',
  '表單已關閉，無法送出。',
  '姓名',
  '填寫時間',
  '紀錄編號',
  '可截圖保存此畫面，供現場人員確認。'
];

function extractAndTranslate() {
  const startTime = Date.now();
  const MAX_EXECUTION_TIME = 4.5 * 60 * 1000; // 4.5 分鐘安全限制 (GAS 上限為 6 分鐘)
  let isTimeout = false;

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const configSheet = ss.getSheetByName(SHEET_NAMES.CONFIG);
  const schemaSheet = ss.getSheetByName(SHEET_NAMES.SCHEMA);
  const i18nSheet = ss.getSheetByName(SHEET_NAMES.I18N);

  // 1. 收集需要翻譯的文字 (使用 Set 來過濾重複文字)
  const textSet = new Set(UI_TEXTS);

  // 1a. 從 Config 收集 (提取主副標題、成功訊息等)
  const configData = configSheet.getDataRange().getValues();
  for (let i = 1; i < configData.length; i++) {
    const key = configData[i][0];
    const val = configData[i][1];
    if (['FORM_TITLE', 'FORM_SUBTITLE', 'SUCCESS_MSG'].includes(key) && val) {
      textSet.add(String(val).trim());
    }
  }

  // 1b. 從 Schema 收集 (題目 Label 與 選項 Options)
  const schemaData = schemaSheet.getDataRange().getValues();
  for (let i = 1; i < schemaData.length; i++) {
    const label = schemaData[i][1];
    if (label) textSet.add(String(label).trim());

    const options = schemaData[i][4];
    if (options) {
      String(options).split('|').forEach(opt => {
        if (opt.trim()) textSet.add(opt.trim());
      });
    }
  }

  const allTexts = Array.from(textSet);
  if (allTexts.length === 0) return 0;

  // 2. 處理多語翻譯工作表結構
  let lastRow = i18nSheet.getLastRow();
  let lastCol = i18nSheet.getLastColumn();

  // 若工作表是空的，初始化預設表頭結構
  if (lastRow < 3 || lastCol < 2) {
    const headers = [
      ['自動擷取區 (請勿修改)', '英文'],
      ['zh-TW', 'en'],
      ['繁體中文', 'English']
    ];
    i18nSheet.getRange(1, 1, 3, 2).setValues(headers);
    i18nSheet.getRange(1, 1, 3, 2).setBackground('#f3f4f6').setFontWeight('bold');
    lastRow = Math.max(lastRow, 3);
    lastCol = Math.max(lastCol, 2);
  }

  // 讀取現有資料
  const fullRange = i18nSheet.getRange(1, 1, Math.max(lastRow, 4), lastCol);
  const i18nData = fullRange.getValues();

  // 建立現有中文字的索引 (避免重複寫入)
  const existingMap = new Map(); // text -> row index (0-based)
  for (let r = 3; r < i18nData.length; r++) { // 從第4列開始掃描
    const txt = String(i18nData[r][0]).trim();
    if (txt) existingMap.set(txt, r);
  }

  // 將新發現的文字加入到陣列最下方
  for (const txt of allTexts) {
    if (!existingMap.has(txt)) {
      const newRow = new Array(lastCol).fill('');
      newRow[0] = txt; // A 欄寫入中文原文
      i18nData.push(newRow);
      existingMap.set(txt, i18nData.length - 1);
    }
  }

  // 3. 執行 Google 翻譯
  let translatedCount = 0;
  
  // 遍歷所有語言欄位 (從 B 欄開始，col index = 1)
  for (let c = 1; c < lastCol; c++) {
    const targetLangCode = String(i18nData[1][c]).trim(); // 第2列是 G翻譯語言代碼
    if (!targetLangCode) continue;

    // --- 自動產生語言名稱 (如果第3列是空的或是 TIMEOUT) ---
    if (!i18nData[2][c] || i18nData[2][c] === 'TIMEOUT') {
      try {
        // 使用 V8 引擎內建的 Intl 國際化 API 來取得該語言的當地顯示名稱
        const displayNames = new Intl.DisplayNames([targetLangCode], { type: 'language' });
        let nativeName = displayNames.of(targetLangCode);
        // 首字母大寫處理 (例如：english -> English)
        nativeName = nativeName.charAt(0).toUpperCase() + nativeName.slice(1);
        i18nData[2][c] = nativeName;
      } catch (e) {
        // Fallback：常見語言字典，以防特殊代碼無法轉換
        const fallback = {
          'en': 'English', 'ja': '日本語', 'zh-TW': '繁體中文', 'zh-CN': '简体中文',
          'vi': 'Tiếng Việt', 'id': 'Bahasa Indonesia', 'th': 'ไทย', 'ko': '한국어',
          'es': 'Español', 'fr': 'Français', 'de': 'Deutsch', 'tl': 'Tagalog'
        };
        i18nData[2][c] = fallback[targetLangCode] || targetLangCode;
      }
    }

    // --- 開始進行欄位翻譯 ---
    for (let r = 3; r < i18nData.length; r++) {
      const originalText = String(i18nData[r][0]).trim();
      if (!originalText) continue;

      // 若該儲存格為空或標記為 TIMEOUT，則進行翻譯
      if (!i18nData[r][c] || i18nData[r][c] === 'TIMEOUT') {
        
        // 檢查是否即將超時 (執行超過 4.5 分鐘)
        if (Date.now() - startTime > MAX_EXECUTION_TIME) {
          i18nData[r][c] = 'TIMEOUT'; // 標記中斷點
          isTimeout = true;
          break; // 中斷內部迴圈
        }

        try {
          // 清除可能干擾翻譯的隱藏換行符
          const safeText = originalText.replace(/\n/g, ' ');
          const translated = LanguageApp.translate(safeText, 'zh-TW', targetLangCode);
          i18nData[r][c] = translated;
          translatedCount++;
          
          // 暫停一下，避免 Google Translate API 請求過快被擋
          Utilities.sleep(150); 
        } catch (e) {
          Logger.log(`翻譯失敗: ${originalText} -> ${targetLangCode}, 錯誤: ${e}`);
          
          // 若為 API 請求次數超載錯誤，也視為 TIMEOUT 並提前中斷
          if (e.toString().includes('too many times') || e.toString().includes('Timeout')) {
            i18nData[r][c] = 'TIMEOUT';
            isTimeout = true;
            break;
          }
        }
      }
    }
    
    // 如果發生超時，中斷外部語言迴圈，進入存檔流程
    if (isTimeout) {
      break; 
    }
  }

  // 4. 將合併與翻譯後的資料寫回工作表
  i18nSheet.getRange(1, 1, i18nData.length, lastCol).setValues(i18nData);
  
  // 美化與自動調整欄寬
  i18nSheet.getRange(4, 1, i18nData.length - 3, 1).setBackground('#eff6ff'); // 原文欄上個淺藍底色
  i18nSheet.autoResizeColumns(1, lastCol);

  // 附加超時訊息，讓工具列的 Alert 彈出視窗能順暢顯示狀態
  return translatedCount + (isTimeout ? " (⚠️ 由於翻譯項目較多即將逾時，已中斷並在儲存格標記為 TIMEOUT，請再次點擊執行以補完)" : "");
}