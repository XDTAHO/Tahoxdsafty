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
    .addSeparator()
    .addSubMenu(ui.createMenu('⚙️ 程式更新')
      .addItem('檢查並更新程式', 'menuCheckUpdate')
      .addItem('退回上一版程式', 'menuRestoreBackup'))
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
