// Netlify Function: Pembayaran QRIS, Status Proxy & Notifikasi Email Resend untuk Ashtatic Internet Solution
import {
  sendPaymentSuccessEmail,
  sendPaymentReminderEmail,
  sendNewRegistrationEmail,
  sendNetworkReportEmail,
  sendReportStatusCustomerEmail,
  sendPackageUpgradeCustomerEmail,
  sendAddonExpiryH3CustomerEmail,
  sendAddonDecisionAdminEmail,
  sendBroadcastAnnouncementEmail
} from "../../lib/resend-mailer.js";
import { verifyFirebaseIdToken } from "../../lib/firebase-auth.js";
import { applyOneClickAddonDecision, buildAddonDecisionResultHtml } from "../../lib/addon-decision-service.js";

const BORDERPAY_BASE_URL = "https://borderpay.id/api/v1";
const QRIS_OPEN_TIMESTAMP = new Date("2027-03-01T00:00:00+07:00").getTime();

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, x-borderpay-token",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Content-Type": "application/json"
};

export default async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  const BORDERPAY_API_KEY = process.env.BORDERPAY_API_KEY || "";
  const url = new URL(req.url);
  const path = url.pathname;

  try {
    // 1. POST /api/payment/qris
    if (req.method === "POST" && path.endsWith("/qris")) {
      if (Date.now() < QRIS_OPEN_TIMESTAMP) {
        return new Response(
          JSON.stringify({
            success: false,
            code: "QRIS_NOT_OPEN_YET",
            error: "Pembayaran QRIS belum dibuka. Fitur pembayaran QRIS mulai aktif pada bulan Maret 2027."
          }),
          { status: 403, headers: corsHeaders }
        );
      }
      if (!BORDERPAY_API_KEY) {
        return new Response(
          JSON.stringify({ success: false, error: "Konfigurasi layanan QRIS server belum diatur." }),
          { status: 500, headers: corsHeaders }
        );
      }

      const body = await req.json();
      const numericAmount = parseInt(body.amount, 10);
      if (isNaN(numericAmount) || numericAmount < 1000) {
        return new Response(
          JSON.stringify({ success: false, error: "Minimum pembayaran QRIS adalah Rp 1.000." }),
          { status: 422, headers: corsHeaders }
        );
      }

      const refId = body.reference_id || `ASH-PAY-${Date.now()}`;
      const bpRes = await fetch(`${BORDERPAY_BASE_URL}/payments`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${BORDERPAY_API_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          amount: numericAmount,
          method: "qris",
          reference_id: refId
        })
      });

      const data = await bpRes.json();
      if (!bpRes.ok) {
        return new Response(
          JSON.stringify({
            success: false,
            error: `Gagal membuat QRIS (HTTP ${bpRes.status})`,
            details: data.message || data.error || JSON.stringify(data),
            raw: data
          }),
          { status: bpRes.status, headers: corsHeaders }
        );
      }

      const qrString = data.qr_string || data.qr_code || data.qris_string || "";
      const expiryDate = new Date(Date.now() + 60 * 60 * 1000);
      const formattedTotal = new Intl.NumberFormat("id-ID", {
        style: "currency",
        currency: "IDR",
        minimumFractionDigits: 0
      }).format(numericAmount);

      return new Response(
        JSON.stringify({
          success: true,
          data: {
            qrString,
            qrImageUrl: qrString ? `https://api.qrserver.com/v1/create-qr-code/?size=260x260&data=${encodeURIComponent(qrString)}` : "",
            transactionId: data.reference_id || refId,
            referenceId: data.reference_id || refId,
            amount: numericAmount,
            totalFormatted: formattedTotal,
            expiredAt: expiryDate.toLocaleString("id-ID", {
              weekday: "long", year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit"
            }) + " WIB",
            expiredAtISO: expiryDate.toISOString(),
            payUrl: data.pay_url || "",
            raw: data
          }
        }),
        { status: 200, headers: corsHeaders }
      );
    }

    // 2. GET /api/payment/status/:transactionId
    if (req.method === "GET" && path.includes("/status/")) {
      if (!BORDERPAY_API_KEY) {
        return new Response(
          JSON.stringify({ success: false, error: "Konfigurasi layanan QRIS server belum diatur." }),
          { status: 500, headers: corsHeaders }
        );
      }

      const transactionId = decodeURIComponent(path.split("/status/")[1] || "").trim();
      const bpRes = await fetch(`${BORDERPAY_BASE_URL}/payments/${encodeURIComponent(transactionId)}`, {
        headers: { "Authorization": `Bearer ${BORDERPAY_API_KEY}` }
      });

      const data = await bpRes.json();
      if (!bpRes.ok) {
        return new Response(
          JSON.stringify({ success: false, error: data.message || `HTTP ${bpRes.status}` }),
          { status: bpRes.status, headers: corsHeaders }
        );
      }

      const statusUpper = String(data.status || "").toUpperCase();
      const isPaid = ["PAID", "SUCCESS", "SETTLEMENT", "COMPLETED"].includes(statusUpper);

      return new Response(
        JSON.stringify({
          success: true,
          data: {
            status: statusUpper,
            isPaid,
            reference_id: data.reference_id || transactionId,
            amount: data.amount,
            paid_at: data.paid_at,
            method: data.method || "qris",
            raw: data
          }
        }),
        { status: 200, headers: corsHeaders }
      );
    }

    // 3. POST /api/payment/notify-email (Kirim Email Pembayaran Lunas via Resend)
    if (req.method === "POST" && path.endsWith("/notify-email")) {
      const payment = await req.json();
      if (!payment || !payment.referenceId) {
        return new Response(
          JSON.stringify({ success: false, error: "referenceId wajib diisi." }),
          { status: 400, headers: corsHeaders }
        );
      }

      const emailRes = await sendPaymentSuccessEmail(payment, {
        apiKey: process.env.RESEND_API_KEY || "",
        fromEmail: process.env.RESEND_FROM_EMAIL || "",
        toEmail: process.env.ADMIN_NOTIFY_EMAIL || ""
      });

      return new Response(JSON.stringify(emailRes), {
        status: emailRes.success ? 200 : 500,
        headers: corsHeaders
      });
    }

    // 4. POST /api/billing/send-reminder (Kirim Email Pengingat Tagihan via Resend — Khusus Admin Terlogin)
    if (req.method === "POST" && path.endsWith("/send-reminder")) {
      const authHeader = req.headers.get("authorization") || "";
      const token = authHeader.replace(/^Bearer\s+/i, "").trim();
      const verifiedUser = await verifyFirebaseIdToken(token);
      if (!verifiedUser) {
        return new Response(
          JSON.stringify({ success: false, error: "Akses ditolak: Silakan login Admin terlebih dahulu." }),
          { status: 401, headers: corsHeaders }
        );
      }

      const reminder = await req.json();
      if (!reminder || !reminder.fullName) {
        return new Response(
          JSON.stringify({ success: false, error: "Data pelanggan tagihan wajib diisi." }),
          { status: 400, headers: corsHeaders }
        );
      }

      const emailRes = await sendPaymentReminderEmail(reminder, {
        apiKey: process.env.RESEND_API_KEY || "",
        fromEmail: process.env.RESEND_FROM_EMAIL || "",
        adminEmail: process.env.ADMIN_NOTIFY_EMAIL || ""
      });

      return new Response(JSON.stringify(emailRes), {
        status: emailRes.success ? 200 : 500,
        headers: corsHeaders
      });
    }

    // 5. POST /api/notify/registration (Email Pendaftar Baru via Resend)
    if (req.method === "POST" && path.endsWith("/registration")) {
      const reg = await req.json();
      if (!reg || !reg.ticketId) {
        return new Response(JSON.stringify({ success: false, error: "ticketId wajib diisi." }), { status: 400, headers: corsHeaders });
      }
      const emailRes = await sendNewRegistrationEmail(reg, {
        apiKey: process.env.RESEND_API_KEY || "",
        fromEmail: process.env.RESEND_FROM_EMAIL || "",
        toEmail: process.env.ADMIN_NOTIFY_EMAIL || ""
      });
      return new Response(JSON.stringify(emailRes), { status: emailRes.success ? 200 : 500, headers: corsHeaders });
    }

    // 6. POST /api/notify/report (Email Laporan Gangguan Baru via Resend)
    if (req.method === "POST" && path.endsWith("/report")) {
      const rep = await req.json();
      if (!rep || !rep.reportId) {
        return new Response(JSON.stringify({ success: false, error: "reportId wajib diisi." }), { status: 400, headers: corsHeaders });
      }
      const emailRes = await sendNetworkReportEmail(rep, {
        apiKey: process.env.RESEND_API_KEY || "",
        fromEmail: process.env.RESEND_FROM_EMAIL || "",
        toEmail: process.env.ADMIN_NOTIFY_EMAIL || ""
      });
      return new Response(JSON.stringify(emailRes), { status: emailRes.success ? 200 : 500, headers: corsHeaders });
    }

    // 7. POST /api/notify/customer-update (Email ke Pelanggan saat Request WiFi / Laporan / Upgrade Disetujui)
    if (req.method === "POST" && path.endsWith("/customer-update")) {
      const authHeader = req.headers.get("authorization") || "";
      const token = authHeader.replace(/^Bearer\s+/i, "").trim();
      const verifiedUser = await verifyFirebaseIdToken(token);
      if (!verifiedUser) {
        return new Response(JSON.stringify({ success: false, error: "Akses ditolak: Silakan login Admin terlebih dahulu." }), { status: 401, headers: corsHeaders });
      }

      const payload = await req.json();
      const type = String(payload?.type || "").toLowerCase();
      const mailerOpts = {
        apiKey: process.env.RESEND_API_KEY || "",
        fromEmail: process.env.RESEND_FROM_EMAIL || "",
        adminEmail: process.env.ADMIN_NOTIFY_EMAIL || ""
      };
      let emailRes;
      if (type === "report_status") {
        emailRes = await sendReportStatusCustomerEmail(payload, mailerOpts);
      } else if (type === "package_upgrade") {
        emailRes = await sendPackageUpgradeCustomerEmail(payload, mailerOpts);
      } else if (type === "broadcast_announcement") {
        emailRes = await sendBroadcastAnnouncementEmail({
          ...payload,
          baseSiteUrl: payload.baseSiteUrl || process.env.URL || url.origin || "https://ashtatic.netlify.app"
        }, mailerOpts);
      } else {
        return new Response(JSON.stringify({ success: false, error: "Tipe notifikasi tidak dikenal." }), { status: 400, headers: corsHeaders });
      }

      return new Response(JSON.stringify(emailRes), { status: emailRes.success ? 200 : 500, headers: corsHeaders });
    }

    // 8. POST /api/notify/addon-expiry-h3 (Kirim Email H-3 Netflix / YouTube dgn Tombol Lanjutkan/Berhenti)
    if (req.method === "POST" && path.endsWith("/addon-expiry-h3")) {
      const payload = await req.json();
      if (!payload || !payload.ticketId) {
        return new Response(JSON.stringify({ success: false, error: "ticketId wajib diisi." }), { status: 400, headers: corsHeaders });
      }
      const mailerOpts = {
        apiKey: process.env.RESEND_API_KEY || "",
        fromEmail: process.env.RESEND_FROM_EMAIL || "",
        adminEmail: process.env.ADMIN_NOTIFY_EMAIL || ""
      };
      const emailRes = await sendAddonExpiryH3CustomerEmail({
        ...payload,
        baseSiteUrl: payload.baseSiteUrl || process.env.URL || url.origin || "https://ashtatic.netlify.app"
      }, mailerOpts);
      return new Response(JSON.stringify(emailRes), { status: emailRes.success ? 200 : 500, headers: corsHeaders });
    }

    // 9. POST /api/notify/addon-decision (Notifikasi ke Admin saat Pelanggan Klik Lanjutkan / Berhenti H-3)
    if (req.method === "POST" && path.endsWith("/addon-decision")) {
      const payload = await req.json();
      if (!payload || !payload.ticketId || !payload.decision) {
        return new Response(JSON.stringify({ success: false, error: "ticketId dan decision wajib diisi." }), { status: 400, headers: corsHeaders });
      }
      const mailerOpts = {
        apiKey: process.env.RESEND_API_KEY || "",
        fromEmail: process.env.RESEND_FROM_EMAIL || "",
        adminEmail: process.env.ADMIN_NOTIFY_EMAIL || ""
      };
      const emailRes = await sendAddonDecisionAdminEmail({
        ...payload,
        baseSiteUrl: payload.baseSiteUrl || process.env.URL || url.origin || "https://ashtatic.netlify.app"
      }, mailerOpts);
      return new Response(JSON.stringify(emailRes), { status: emailRes.success ? 200 : 500, headers: corsHeaders });
    }

    // 9b. GET /api/notify/addon-decision-action (1-Klik dari Email H-3 -> langsung update Firestore + Admin Email -> tampil OK)
    if (req.method === "GET" && path.endsWith("/addon-decision-action")) {
      const decision = url.searchParams.get("decision") || "";
      const addonType = url.searchParams.get("addonType") === "extra" ? "extra" : "netflix";
      const ticketId = url.searchParams.get("ticket") || "";
      const addonKey = url.searchParams.get("addonKey") || "";
      const mailerOpts = {
        apiKey: process.env.RESEND_API_KEY || "",
        fromEmail: process.env.RESEND_FROM_EMAIL || "",
        adminEmail: process.env.ADMIN_NOTIFY_EMAIL || ""
      };
      const result = await applyOneClickAddonDecision({
        ticketId,
        decision,
        addonType,
        addonKey,
        source: "email_h3_button",
        baseSiteUrl: process.env.URL || url.origin || "https://ashtatic.netlify.app",
        projectId: process.env.FIREBASE_PROJECT_ID || "ashetic-93d32",
        previewCookieHeader: req.headers.get("cookie") || "",
        mailerConfig: mailerOpts
      });
      const html = buildAddonDecisionResultHtml(result);
      const htmlHeaders = {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store"
      };
      if (result.previewLockCookie) {
        htmlHeaders["Set-Cookie"] = result.previewLockCookie;
      }
      return new Response(html, {
        status: result.statusCode || 200,
        headers: htmlHeaders
      });
    }

    return new Response(JSON.stringify({ error: "Not Found" }), { status: 404, headers: corsHeaders });
  } catch (err) {
    return new Response(
      JSON.stringify({ success: false, error: "Layanan pembayaran QRIS error", details: err.message }),
      { status: 500, headers: corsHeaders }
    );
  }
};
