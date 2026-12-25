/**
 * UI 工具選單，提供給試算表管理員進行雙向解耦同步操作
 * 包含核取方塊自動觸發功能
 */

function onOpen() {
  const ui = SpreadsheetApp.getUi();
  ui.createMenu('🚀 訪客系統管理')
    .addItem('1. 🔼 發佈設定與題目至 Firebase (上行)', 'menuPublishToFirebase')
    .addItem('2. 🔽 從 Firebase 匯入回覆並清空暫存 (下行)', 'menuSyncFromFirebase')
    .addSeparator()
    .addItem('3. 🌐 自動擷取文字與翻譯', 'menuExtractAndTranslate')
    .addToUi();
}

/**
 * 監聽試算表編輯事件 (處理 B7, B8 核取方塊自動觸發)
 * 注意：為取得外部連線權限，已改名為 installedOnEdit
 */
function installedOnEdit(e) {
  if (!e || !e.range) return;
  
  const sheet = e.range.getSheet();
  if (sheet.getName() !== '設定') return;
  
  const row = e.range.getRow();
  const col = e.range.getColumn();
  const value = e.value;
  
  // 檢查 B7 核取方塊 -> 發佈至 Firebase
  if (row === 7 && col === 2 && (value === "TRUE" || value === true)) {
    e.range.setValue(false); // 取消勾選，營造按鈕感
    menuPublishToFirebase();
  }
  
  // 檢查 B8 核取方塊 -> 從 Firebase 匯入回覆
  if (row === 8 && col === 2 && (value === "TRUE" || value === true)) {
    e.range.setValue(false); // 取消勾選
    menuSyncFromFirebase();
  }
}

/**
 * 將 Sheet (設定、題目) 轉換為 JSON 寫入 Firestore 的 /form_app/config 等路徑
 */
function menuPublishToFirebase() {
  const ui = SpreadsheetApp.getUi();
  try {
    publishToFirestore();
    ui.alert('發佈成功', '已成功將「設定」、「題目」與「多語翻譯」推送到 Firestore！', ui.ButtonSet.OK);
  } catch (error) {
    ui.alert('發佈失敗', error.toString(), ui.ButtonSet.OK);
  }
}

/**
 * 將 submissions 資料拉回 Sheet (回覆紀錄) 並刪除 Firestore 暫存
 */
function menuSyncFromFirebase() {
  const ui = SpreadsheetApp.getUi();
  try {
    const count = syncSubmissionsFromFirestore();
    if (count > 0) {
      ui.alert('同步成功', `已成功從 Firestore 匯入 ${count} 筆回覆紀錄，並已清空線上暫存。`, ui.ButtonSet.OK);
    } else {
      ui.alert('同步完成', '目前沒有新的回覆紀錄。', ui.ButtonSet.OK);
    }
  } catch (error) {
    ui.alert('同步失敗', error.toString(), ui.ButtonSet.OK);
  }
}

/**
 * 執行文字擷取與 Google 翻譯
 */
function menuExtractAndTranslate() {
  const ui = SpreadsheetApp.getUi();
  try {
    const counts = extractAndTranslate();
    ui.alert('翻譯完成', `成功處理並自動翻譯了 ${counts} 筆遺漏的文字！\n(已存在的翻譯不會被覆蓋，請至「多語翻譯」工作表檢查)`, ui.ButtonSet.OK);
  } catch (error) {
    ui.alert('翻譯失敗', error.toString(), ui.ButtonSet.OK);
  }
}