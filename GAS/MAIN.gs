/**
 * 核心設定與 Firestore REST API 溝通框架 (Service Account 超級管理員版)
 * 負責處理 OAuth2 認證與安全的 API 呼叫
 */

const FIREBASE_CONFIG = {
  PROJECT_ID: 'tahoxdsafty'
};

const FIRESTORE_BASE_URL = `https://firestore.googleapis.com/v1/projects/${FIREBASE_CONFIG.PROJECT_ID}/databases/(default)/documents`;

/**
 * 取得 Service Account 的 OAuth2 Access Token
 */
function getFirestoreAccessToken() {
  const serviceAccountJson = PropertiesService.getScriptProperties().getProperty('FIREBASE_SERVICE_ACCOUNT');
  
  if (!serviceAccountJson) {
    throw new Error('尚未設定 FIREBASE_SERVICE_ACCOUNT 指令碼屬性！');
  }

  let serviceAccount;
  try {
    serviceAccount = JSON.parse(serviceAccountJson);
  } catch (e) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT 格式錯誤，必須是合法的 JSON 字串。');
  }

  const header = {
    alg: 'RS256',
    typ: 'JWT'
  };

  const now = Math.floor(Date.now() / 1000);
  const claimSet = {
    iss: serviceAccount.client_email,
    scope: 'https://www.googleapis.com/auth/datastore',
    aud: 'https://oauth2.googleapis.com/token',
    exp: now + 3600,
    iat: now
  };

  const encodeBase64Url = (obj) => {
    return Utilities.base64EncodeWebSafe(JSON.stringify(obj)).replace(/=+$/, '');
  };

  const encodedHeader = encodeBase64Url(header);
  const encodedClaimSet = encodeBase64Url(claimSet);
  const signatureInput = `${encodedHeader}.${encodedClaimSet}`;

  // 處理 Private Key 中的換行符號
  const privateKey = serviceAccount.private_key.replace(/\\n/g, '\n');

  const signature = Utilities.computeRsaSha256Signature(signatureInput, privateKey);
  const encodedSignature = Utilities.base64EncodeWebSafe(signature).replace(/=+$/, '');

  const jwt = `${signatureInput}.${encodedSignature}`;

  const tokenResponse = UrlFetchApp.fetch('https://oauth2.googleapis.com/token', {
    method: 'post',
    payload: {
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt
    },
    muteHttpExceptions: true
  });

  const responseCode = tokenResponse.getResponseCode();
  const responseBody = tokenResponse.getContentText();

  if (responseCode !== 200) {
    Logger.log(`取得 Access Token 失敗: ${responseBody}`);
    throw new Error(`無法取得 Firestore 存取權限。請檢查 Service Account 設定。`);
  }

  return JSON.parse(responseBody).access_token;
}

/**
 * 基礎 Firestore API 請求封裝 (使用 OAuth2 授權)
 */
function callFirestore(endpoint, method = 'GET', payload = null) {
  const url = `${FIRESTORE_BASE_URL}/${endpoint}`;
  
  // 取得超級管理員權限的 Token
  const accessToken = getFirestoreAccessToken();

  const options = {
    method: method,
    muteHttpExceptions: true,
    contentType: 'application/json',
    headers: {
      'Authorization': `Bearer ${accessToken}`
    }
  };

  if (payload && (method === 'POST' || method === 'PATCH')) {
    options.payload = JSON.stringify(payload);
  }

  try {
    const response = UrlFetchApp.fetch(url, options);
    const responseCode = response.getResponseCode();
    const responseText = response.getContentText();
    
    if (responseCode >= 200 && responseCode < 300) {
      return responseText ? JSON.parse(responseText) : { success: true };
    } else {
      Logger.log(`Firestore API Error: ${responseCode} - ${responseText}`);
      throw new Error(`連線 Firebase 失敗 (HTTP ${responseCode})`);
    }
  } catch (error) {
    Logger.log(error);
    throw error;
  }
}