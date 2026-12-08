// Netlify Function: Live Chat Customer Service (Notifikasi Email Masuk, Watchdog 2m/5m, & Akhiri+Hapus Permanen)
import {
  DEFAULT_FIREBASE_PROJECT_ID,
  handleCsNewMessageNotify,
  endCsConversationAndDelete,
  runCsWatchdogSweep
} from "../../lib/cs-chat-service.js";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Content-Type": "application/json"
};

function getMailerConfig() {
  return {
    apiKey: process.env.RESEND_API_KEY || "",
    fromEmail: process.env.RESEND_FROM_EMAIL || "",
    adminEmail: process.env.ADMIN_NOTIFY_EMAIL || "",
    csAdminEmail: process.env.CS_ADMIN_EMAIL || "ridhosandhika18022022@gmail.com"
  };
}

export default async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  const url = new URL(req.url);
  const path = url.pathname;
  const projectId = process.env.FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID;
  const baseSiteUrl = process.env.URL || url.origin || "https://ashtatic.netlify.app";
  const mailerConfig = getMailerConfig();

  try {
    // 1. POST /api/cs/notify-message (Pesan baru dari pelanggan -> email langsung ke ridhosandhika18022022@gmail.com)
    if (req.method === "POST" && path.endsWith("/notify-message")) {
      const payload = await req.json();
      const result = await handleCsNewMessageNotify(payload, {
        baseSiteUrl,
        mailerConfig
      });
      return new Response(JSON.stringify(result), {
        status: 200,
        headers: corsHeaders
      });
    }

    // 2. POST /api/cs/end (Akhiri percakapan -> kirim email transkrip + hapus permanen dari Firebase)
    if (req.method === "POST" && path.endsWith("/end")) {
      const payload = await req.json();
      const authHeader = req.headers.get("authorization") || "";
      const token = authHeader.replace(/^Bearer\s+/i, "").trim();
      const result = await endCsConversationAndDelete({
        ticketId: payload?.ticketId,
        endedBy: payload?.endedBy || "admin",
        chatSnapshot: payload?.chatSnapshot || null,
        projectId,
        authToken: token,
        baseSiteUrl,
        mailerConfig
      });
      return new Response(JSON.stringify(result), {
        status: result.status || (result.success ? 200 : 500),
        headers: corsHeaders
      });
    }

    // 3. GET / POST /api/cs/watchdog (Cek pengingat 2 menit belum dibalas & auto-hapus 5 menit)
    if ((req.method === "POST" || req.method === "GET") && path.endsWith("/watchdog")) {
      const result = await runCsWatchdogSweep({
        projectId,
        baseSiteUrl,
        mailerConfig
      });
      return new Response(JSON.stringify(result), {
        status: 200,
        headers: corsHeaders
      });
    }

    return new Response(JSON.stringify({ success: false, error: "CS endpoint not found" }), {
      status: 404,
      headers: corsHeaders
    });
  } catch (err) {
    return new Response(JSON.stringify({ success: false, error: err.message }), {
      status: 500,
      headers: corsHeaders
    });
  }
};
