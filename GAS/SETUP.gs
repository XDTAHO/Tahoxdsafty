/**
 * 訪客風險危害告知系統 - GAS Backend Setup
 * 負責初始化 Google Sheets 工作區
 */

const SHEET_NAMES = {
  CONFIG: '設定',
  SCHEMA: '題目及選項',
  SUBMISSIONS: '回覆紀錄',
  I18N: '多語翻譯'
};

/**
 * 建立並初始化四個核心工作表
 */
function initWorkspace() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  
  Object.values(SHEET_NAMES).forEach(sheetName => {
    let sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
    }
  });

  // 設定各工作表的標題列
  _setupSheetHeaders(ss.getSheetByName(SHEET_NAMES.CONFIG), ['設定鍵 (Key)', '設定值 (Value)', '說明 (Description)']);
  _setupSheetHeaders(ss.getSheetByName(SHEET_NAMES.SCHEMA), ['欄位 ID (Field ID)', '題目 (Label)', '類型 (Type)', '是否必填 (Required)', '選項 (Options, 以 | 分隔)', '備註 (Notes)']);
  _setupSheetHeaders(ss.getSheetByName(SHEET_NAMES.I18N), ['翻譯鍵 (I18n Key)', '繁體中文 (zh-TW)', 'English (en-US)']);
  _setupSheetHeaders(ss.getSheetByName(SHEET_NAMES.SUBMISSIONS), ['系統時間 (Timestamp)', 'Firestore ID', '登入帳號 (Email)', '姓名', '公司', '身份', '日期', '風險認知', '安全守則', '緊急應變', '同意宣告']);
  
  SpreadsheetApp.getUi().alert('✅ 工作區初始化完成！');
}

/**
 * Helper: 設定標題列樣式
 */
function _setupSheetHeaders(sheet, headers) {
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers])
         .setFontWeight('bold')
         .setBackground('#1d4ed8')
         .setFontColor('white');
    sheet.setFrozenRows(1);
    sheet.autoResizeColumns(1, headers.length);
  }
}