// Netlify Scheduled Function: Auto-Reminder Tagihan Sebelum Tanggal 15 (H-3 tgl 12 & H-1 tgl 14 WIB)
import { sendPaymentReminderEmail } from "../../lib/resend-mailer.js";

const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "ashetic-93d32";
const MONTH_NAMES = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember"
];

function decodeFirestoreValue(val) {
  if (!val || typeof val !== "object") return null;
  if ("stringValue" in val) return val.stringValue;
  if ("integerValue" in val) return Number(val.integerValue);
  if ("doubleValue" in val) return Number(val.doubleValue);
  if ("booleanValue" in val) return Boolean(val.booleanValue);
  if ("nullValue" in val) return null;
  if ("timestampValue" in val) return val.timestampValue;
  if ("arrayValue" in val) return (val.arrayValue.values || []).map(decodeFirestoreValue);
  if ("mapValue" in val) {
    const out = {};
    for (const [k, v] of Object.entries(val.mapValue.fields || {})) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return null;
}

async function fetchFirestoreCollection(collectionName) {
  const docs = [];
  let pageToken = "";
  for (let page = 0; page < 10; page += 1) {
    const qs = new URLSearchParams({ pageSize: "200" });
    if (pageToken) qs.set("pageToken", pageToken);
    const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/${collectionName}?${qs.toString()}`;
    const res = await fetch(url);
    if (!res.ok) break;
    const json = await res.json();
    for (const doc of json.documents || []) {
      const obj = {};
      for (const [k, v] of Object.entries(doc.fields || {})) {
        obj[k] = decodeFirestoreValue(v);
      }
      obj._id = doc.name.split("/").pop();
      docs.push(obj);
    }
    if (!json.nextPageToken) break;
    pageToken = json.nextPageToken;
  }
  return docs;
}

export const config = {
  schedule: "0 2 * * *" // 02:00 UTC = 09:00 WIB setiap hari
};

export default async (req) => {
  try {
    const url = new URL(req.url);
    const force = url.searchParams.get("force") === "1";

    const now = new Date();
    const jakartaNow = new Date(now.toLocaleString("en-US", { timeZone: "Asia/Jakarta" }));
    const dayOfMonth = jakartaNow.getDate();

    // Jalan otomatis khusus H-3 (tgl 12) dan H-1 (tgl 14) sebelum jatuh tempo tanggal 15
    if (!force && dayOfMonth !== 12 && dayOfMonth !== 14) {
      return new Response(JSON.stringify({
        success: true,
        skipped: true,
        dayOfMonth,
        reason: "Bukan jadwal H-3 (tgl 12) atau H-1 (tgl 14)."
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }

    const currYM = `${jakartaNow.getFullYear()}-${String(jakartaNow.getMonth() + 1).padStart(2, "0")}`;
    const monthLabel = `${MONTH_NAMES[jakartaNow.getMonth()]} ${jakartaNow.getFullYear()}`;
    const dueDateReadable = `15 ${monthLabel}`;

    const [regs, payments] = await Promise.all([
      fetchFirestoreCollection("registrations"),
      fetchFirestoreCollection("payments")
    ]);

    const paidTickets = new Set(
      payments
        .filter(p => p.billingMonth === currYM && ["paid", "lunas", "settlement", "completed"].includes(String(p.status || "").toLowerCase()))
        .map(p => String(p.ticketId || "").toUpperCase())
    );

    const targets = regs.filter(r => {
      const st = String(r.status || "").toLowerCase();
      return (st === "aktif" || st === "selesai") && !paidTickets.has(String(r.ticketId || r._id || "").toUpperCase());
    });

    let sent = 0;
    let failed = 0;
    for (const cust of targets) {
      const baseAmount = Number(cust.packagePrice || 180000);
      const nb = cust.netflixBonus;
      const netflixAmount = (nb && nb.key && nb.key !== "none" && nb.status !== "cancelled" && String(nb.startBillingMonth || "") === currYM)
        ? Number(nb.price || 0)
        : 0;
      const ex = cust.extraAddon;
      const extraAddonAmount = (ex && ex.key && ex.key !== "none" && ex.status !== "cancelled" && String(ex.startBillingMonth || "") === currYM)
        ? Number(ex.price || 0)
        : 0;
      const emailRes = await sendPaymentReminderEmail({
        toEmail: cust.email,
        fullName: cust.fullName,
        subscriptionId: cust.subscriptionId || cust.ticketId || cust._id,
        ticketId: cust.ticketId || cust._id,
        monthLabel,
        billingMonth: currYM,
        dueDateReadable,
        baseAmount,
        netflixAmount,
        netflixLabel: netflixAmount > 0 ? (nb?.label || "Tambahan Bonus Netflix") : "",
        extraAddonAmount,
        extraAddonLabel: extraAddonAmount > 0 ? (ex?.label || "Add-on Hiburan / Gaming") : "",
        lateFee: 0,
        totalAmount: baseAmount + netflixAmount + extraAddonAmount,
        isLate: false,
        isolated: Boolean(cust.isolated)
      }, {
        apiKey: process.env.RESEND_API_KEY || "",
        fromEmail: process.env.RESEND_FROM_EMAIL || "",
        adminEmail: process.env.ADMIN_NOTIFY_EMAIL || ""
      });
      if (emailRes.success) sent += 1;
      else failed += 1;
    }

    console.log(`[AUTO-REMINDER] ${currYM} (Tgl ${dayOfMonth}): sent=${sent}, failed=${failed}`);
    return new Response(JSON.stringify({
      success: true,
      skipped: false,
      dayOfMonth,
      billingMonth: currYM,
      totalTargets: targets.length,
      sent,
      failed
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  } catch (err) {
    console.error("Scheduled billing-reminder error:", err);
    return new Response(JSON.stringify({ success: false, error: err.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
};
