// Cloudflare Pages Functions

// 只有正式網址可以發佈，預覽與其他部署網址一律拒絕
const PRODUCTION_HOST = "tahoxdsafty.pages.dev";

// 表單內容在 KV 的名稱；新名稱還沒有內容時（尚未重新發佈）先沿用舊名稱
const PAYLOAD_KEY = "form_payload_v2";
const OLD_PAYLOAD_KEY = "form_payload";

export async function onRequest(context) {
  const { request, env } = context;

  // 【修復 1】加入 Cache-Control 防快取標頭，確保手機永遠抓取最新題目
  const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
    "Pragma": "no-cache",
    "Expires": "0"
  };

  if (request.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  if (request.method === "GET") {
    const data = (await env.KV_BINDING.get(PAYLOAD_KEY)) || (await env.KV_BINDING.get(OLD_PAYLOAD_KEY));
    return new Response(data || "{}", {
      // Turnstile 的網站金鑰是公開資訊；網站金鑰和密鑰都設定好才啟用機器人驗證
      headers: { ...corsHeaders, "Content-Type": "application/json", "X-Turnstile-Site-Key": (env.TURNSTILE_SECRET_KEY && env.TURNSTILE_SITE_KEY) || "" }
    });
  }

  if (request.method === "POST") {
    const auth = request.headers.get("Authorization");
    const isProduction = new URL(request.url).hostname === PRODUCTION_HOST;

    if (!isProduction || !env.CF_API_KEY || auth !== `Bearer ${env.CF_API_KEY}`) {
      return new Response("Unauthorized", { status: 401, headers: corsHeaders });
    }

    const body = await request.text();
    await env.KV_BINDING.put(PAYLOAD_KEY, body);
    return new Response("發佈成功！", { headers: corsHeaders });
  }

  return new Response("Not Found", { status: 404, headers: corsHeaders });
}
