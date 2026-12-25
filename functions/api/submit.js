// Cloudflare Pages Function：/api/submit
// 訪客送出的回覆先在這裡檢查（機器人驗證、題目、選項、長度），通過後才寫入 Firestore。
//
// 需要的設定（Cloudflare Pages → Settings → Variables and Secrets）：
//   FIREBASE_SERVICE_ACCOUNT  服務帳號 JSON（Secret）
//   TURNSTILE_SITE_KEY        Turnstile 網站金鑰（可公開，由 /api/form 交給網頁）
//   TURNSTILE_SECRET_KEY      Turnstile 密鑰（Secret）

const PROJECT_ID = "tahoxdsafty";
const DOCUMENTS = `projects/${PROJECT_ID}/databases/(default)/documents`;
const PAYLOAD_KEY = "form_payload_v2"; // 和 form.js 相同
const MAX_BODY_LENGTH = 50000;
const MAX_TEXT_LENGTH = 500; // 和 index.html 的 maxlength 相同

export async function onRequest({ request, env }) {
  // 給試算表「系統狀態」檢查設定是否完整，不透露任何金鑰
  if (request.method === "GET") {
    const accessToken = await getAccessToken(env).catch(() => null);
    return reply(200, { ready: Boolean(accessToken), turnstile: hasTurnstile(env) });
  }
  if (request.method !== "POST") return reply(405, { code: "method-not-allowed" });

  const body = await request.text();
  if (body.length > MAX_BODY_LENGTH) return reply(413, { code: "too-large" });
  let data;
  try { data = JSON.parse(body); } catch { data = null; }
  if (!data || typeof data !== "object" || !/^\d{8}-[A-Z2-9]{8}$/.test(data.id)) return reply(400, { code: "invalid" });

  if (!env.FIREBASE_SERVICE_ACCOUNT) return reply(503, { code: "not-configured" });
  // 登入資料庫和下面的檢查同時進行，減少等待
  const login = getAccessToken(env).then((accessToken) => ({ accessToken }), (error) => ({ error }));

  const form = JSON.parse((await env.KV_BINDING.get(PAYLOAD_KEY)) || "null");
  if (!form) return reply(503, { code: "not-configured" });

  if (String(form.config?.IS_ACTIVE).toUpperCase() === "FALSE") return reply(403, { code: "closed" });
  const answers = checkAnswers(form.schema.questions, data.answers);
  if (!answers) return reply(400, { code: "changed" });
  if (hasTurnstile(env) && !(await isHuman(env, data.token, request))) return reply(403, { code: "captcha" });

  const { accessToken, error } = await login;
  if (error) {
    console.error("access token", error.message);
    return error.isNetwork ? reply(502, { code: "retry" }) : reply(503, { code: "not-configured" });
  }

  const languages = ["繁體中文", ...(form.i18n?.supported_languages || []).map((l) => l.label)];
  const values = {
    ...answers,
    submitterEmail: "anonymous",
    lang: languages.includes(data.lang) ? data.lang : "",
    form_version: /^V\d{8}-\d{6}$/.test(data.version) ? data.version : ""
  };
  const fields = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, { stringValue: value }]));

  const response = await fetch(`https://firestore.googleapis.com/v1/${DOCUMENTS}:commit`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      writes: [{
        update: { name: `${DOCUMENTS}/submissions/${data.id}`, fields },
        updateTransforms: [{ fieldPath: "createdAt", setToServerValue: "REQUEST_TIME" }],
        currentDocument: { exists: false }
      }]
    })
  }).catch(() => null);

  if (response?.ok) return reply(200, { savedAt: (await response.json()).commitTime });
  if (response?.status === 409) return reply(200, { savedAt: new Date().toISOString() }); // 同一編號已經存好（網頁沒收到回應而重送）
  console.error("firestore", response?.status, await response?.text());
  if (response?.status === 401 || response?.status === 403) {
    cachedToken = null;
    return reply(503, { code: "not-configured" });
  }
  return reply(502, { code: "retry" });
}

function reply(status, data) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}

/** 依目前發佈的題目檢查答案；符合時回傳 { 欄位 ID: 文字 }，不符合回傳 null */
function checkAnswers(questions, answers) {
  if (!answers || typeof answers !== "object") return null;
  const isRequired = (q) => String(q.required).toUpperCase() === "TRUE";
  const result = {};

  for (const q of questions) {
    const options = String(q.options || "").split("|").map((o) => o.trim()).filter(Boolean);
    let value = answers[q.id];
    if (q.type === "checkbox") {
      if (!Array.isArray(value) || !value.every((v) => options.includes(v))) return null;
      value = [...new Set(value)].join(", ");
    }
    if (typeof value !== "string") return null;
    if (value === "") {
      if (isRequired(q)) return null;
    } else if (q.type === "radio") {
      if (!options.includes(value)) return null;
    } else if (q.type !== "checkbox") {
      if (value.length > MAX_TEXT_LENGTH) return null;
      if (q.type === "email" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)) return null;
      if (q.type === "date" && !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    }
    result[q.id] = value;
  }
  return Object.keys(answers).every((id) => id in result) ? result : null;
}

function hasTurnstile(env) {
  return Boolean(env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET_KEY);
}

async function isHuman(env, token, request) {
  if (typeof token !== "string" || !token) return false;
  try {
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secret: env.TURNSTILE_SECRET_KEY, response: token, remoteip: request.headers.get("CF-Connecting-IP") || undefined })
    });
    const result = await response.json();
    if (!result.success) console.warn("turnstile", result["error-codes"]);
    return result.success === true;
  } catch (error) {
    console.error("turnstile unavailable", error.message);
    return true; // 驗證服務本身故障時放行，不要讓訪客無法完成告知
  }
}

// ---------------------------------------------------------------- 服務帳號登入（同一個執行個體內重複使用，約 1 小時）
let cachedToken = null;

async function getAccessToken(env) {
  if (cachedToken && cachedToken.source === env.FIREBASE_SERVICE_ACCOUNT && cachedToken.expiresAt > Date.now()) return cachedToken.value;

  const account = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);
  const now = Math.floor(Date.now() / 1000);
  const claims = { iss: account.client_email, scope: "https://www.googleapis.com/auth/datastore", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 };
  const input = `${base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${base64Url(JSON.stringify(claims))}`;

  const pem = account.private_key.replace(/\\n/g, "\n").replace(/-----[A-Z ]+-----/g, "").replace(/\s/g, "");
  const key = await crypto.subtle.importKey("pkcs8", Uint8Array.from(atob(pem), (c) => c.charCodeAt(0)), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(input));
  const assertion = `${input}.${base64Url(String.fromCharCode(...new Uint8Array(signature)))}`;

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion })
  }).catch(() => null);
  if (!response || response.status >= 500) throw Object.assign(new Error("token service unavailable"), { isNetwork: true });
  if (!response.ok) throw new Error(`token refused (${response.status})`);

  const token = await response.json();
  cachedToken = { value: token.access_token, expiresAt: Date.now() + (token.expires_in - 300) * 1000, source: env.FIREBASE_SERVICE_ACCOUNT };
  return cachedToken.value;
}

function base64Url(text) {
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
