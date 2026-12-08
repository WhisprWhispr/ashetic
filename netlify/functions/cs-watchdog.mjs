// Netlify Scheduled Function: Watchdog Customer Service setiap 1 menit (Reminder 2 Menit & Auto-Hapus 5 Menit)
import { DEFAULT_FIREBASE_PROJECT_ID, runCsWatchdogSweep } from "../../lib/cs-chat-service.js";

export const config = {
  schedule: "* * * * *"
};

export default async (req) => {
  try {
    const url = new URL(req.url);
    const result = await runCsWatchdogSweep({
      projectId: process.env.FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID,
      baseSiteUrl: process.env.URL || url.origin || "https://ashtatic.netlify.app",
      mailerConfig: {
        apiKey: process.env.RESEND_API_KEY || "",
        fromEmail: process.env.RESEND_FROM_EMAIL || "",
        adminEmail: process.env.ADMIN_NOTIFY_EMAIL || "",
        csAdminEmail: process.env.CS_ADMIN_EMAIL || process.env.ADMIN_NOTIFY_EMAIL || ""
      }
    });
    return new Response(JSON.stringify(result), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  } catch (err) {
    return new Response(JSON.stringify({ success: false, error: err.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
};
