// Netlify Scheduled Function: Auto-Reminder Tagihan (H-3 tgl 12 & H-1 tgl 14) + Auto-Isolir Tgl 27 + H-3 Add-on WIB
import { sendPaymentReminderEmail, sendAddonExpiryH3CustomerEmail } from "../../lib/resend-mailer.js";
import { patchFirestoreRegistration } from "../../lib/addon-decision-service.js";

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
    const shouldRunBillingReminder = force || dayOfMonth === 12 || dayOfMonth === 14;

    const [regs, payments] = await Promise.all([
      fetchFirestoreCollection("registrations"),
      fetchFirestoreCollection("payments")
    ]);

    const activeCustomers = regs.filter(r => {
      const st = String(r.status || "").toLowerCase();
      return st === "aktif" || st === "selesai";
    });

    const mailerConfig = {
      apiKey: process.env.RESEND_API_KEY || "",
      fromEmail: process.env.RESEND_FROM_EMAIL || "",
      adminEmail: process.env.ADMIN_NOTIFY_EMAIL || ""
    };
    const baseSiteUrl = process.env.URL || url.origin || "https://ashtatic.netlify.app";

    // 1. Cek H-3 Masa Aktif Add-on Netflix & YouTube (berjalan setiap hari pukul 09:00 WIB)
    let addonH3Sent = 0;
    let addonH3Failed = 0;
    const nowDayUtc = Date.UTC(jakartaNow.getFullYear(), jakartaNow.getMonth(), jakartaNow.getDate());
    for (const cust of activeCustomers) {
      const ticketId = String(cust.ticketId || cust._id || "").toUpperCase();
      const candidates = [
        { addonType: "netflix", addonObj: cust.netflixBonus },
        { addonType: "extra", addonObj: cust.extraAddon }
      ];
      for (const { addonType, addonObj } of candidates) {
        if (!addonObj || !addonObj.key || addonObj.key === "none" || addonObj.status !== "active") continue;
        const baseDate = addonObj.activatedAt ? new Date(addonObj.activatedAt) : null;
        const expDate = addonObj.expiresAt
          ? new Date(addonObj.expiresAt)
          : (baseDate ? new Date(baseDate.getTime() + Math.max(1, Number(addonObj.durationMonths || 1)) * 30 * 86400000) : null);
        if (!expDate || Number.isNaN(expDate.getTime())) continue;

        const expJakarta = new Date(expDate.toLocaleString("en-US", { timeZone: "Asia/Jakarta" }));
        const expDayUtc = Date.UTC(expJakarta.getFullYear(), expJakarta.getMonth(), expJakarta.getDate());
        const remDays = Math.round((expDayUtc - nowDayUtc) / 86400000);
        const shouldSendAddon = force ? (remDays <= 3 && remDays >= 0) : (remDays === 3 || remDays === 1);
        if (!shouldSendAddon) continue;

        const pendingReq = cust.pendingPackageChange;
        if (
          pendingReq &&
          pendingReq.status === "pending" &&
          (pendingReq.requestSource === "addon_expiry_popup" || pendingReq.requestSource === "email_h3_button") &&
          pendingReq.renewalAddonType === addonType
        ) {
          continue;
        }

        const mailRes = await sendAddonExpiryH3CustomerEmail({
          ticketId,
          subscriptionId: cust.subscriptionId || ticketId,
          customerName: cust.fullName || "Pelanggan",
          toEmail: cust.email || "",
          addonType,
          addonKey: addonObj.key,
          addonLabel: addonObj.label || (addonType === "extra" ? "Add-on YouTube / Hiburan" : "Bonus Netflix"),
          addonPrice: Number(addonObj.price || 0),
          expiresAt: expDate.toISOString(),
          remainingDays: Math.max(0, remDays),
          baseSiteUrl
        }, mailerConfig);
        if (mailRes.success) addonH3Sent += 1;
        else addonH3Failed += 1;
      }
    }

    // 2. Auto-Isolir tgl 27+ & Pengingat Tagihan Bulanan khusus mulai Maret 2027 (H-3 tgl 12 & H-1 tgl 14)
    const currYM = `${jakartaNow.getFullYear()}-${String(jakartaNow.getMonth() + 1).padStart(2, "0")}`;
    let autoIsolatedCount = 0;
    if (currYM >= "2027-03" && dayOfMonth >= 27) {
      const paidForCurr = new Set(
        payments
          .filter(p => {
            const covered = Array.isArray(p.coveredBillingMonths) && p.coveredBillingMonths.includes(currYM);
            return (covered || p.billingMonth === currYM) && ["paid", "lunas", "settlement", "completed"].includes(String(p.status || "").toLowerCase());
          })
          .map(p => String(p.ticketId || "").toUpperCase())
      );
      const nowIso = new Date().toISOString();
      for (const cust of activeCustomers) {
        const ticketId = String(cust.ticketId || cust._id || "").toUpperCase();
        if (!ticketId || paidForCurr.has(ticketId) || cust.isolated) continue;
        const ok = await patchFirestoreRegistration(ticketId, {
          isolated: true,
          isolationReason: "Tagihan melewati batas tanggal 27 (denda harian dihentikan)",
          autoIsolatedMonth: currYM,
          autoIsolatedReason: "unpaid_past_day_27",
          autoIsolatedAt: nowIso,
          isolationUpdatedAt: nowIso,
          updatedAt: nowIso
        }, FIREBASE_PROJECT_ID);
        if (ok) autoIsolatedCount += 1;
      }
    }

    if (currYM < "2027-03") {
      return new Response(JSON.stringify({
        success: true,
        skippedBilling: true,
        dayOfMonth,
        billingMonth: currYM,
        addonH3Sent,
        addonH3Failed,
        autoIsolatedCount,
        reason: "Cek H-3 add-on selesai; penagihan bulanan resmi baru berjalan mulai Maret 2027."
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (!shouldRunBillingReminder) {
      return new Response(JSON.stringify({
        success: true,
        skippedBilling: true,
        dayOfMonth,
        addonH3Sent,
        addonH3Failed,
        autoIsolatedCount,
        reason: "Cek H-3 add-on selesai; pengingat tagihan bulanan hanya berjalan pada tgl 12 & 14."
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    const monthLabel = `${MONTH_NAMES[jakartaNow.getMonth()]} ${jakartaNow.getFullYear()}`;
    const dueDateReadable = `15 ${monthLabel}`;

    const paidTickets = new Set(
      payments
        .filter(p => {
          const covered = Array.isArray(p.coveredBillingMonths) && p.coveredBillingMonths.includes(currYM);
          return (covered || p.billingMonth === currYM) && ["paid", "lunas", "settlement", "completed"].includes(String(p.status || "").toLowerCase());
        })
        .map(p => String(p.ticketId || "").toUpperCase())
    );

    const targets = activeCustomers.filter(r => !paidTickets.has(String(r.ticketId || r._id || "").toUpperCase()));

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
      }, mailerConfig);
      if (emailRes.success) sent += 1;
      else failed += 1;
    }

    console.log(`[AUTO-REMINDER] ${currYM} (Tgl ${dayOfMonth}): billsSent=${sent}, addonH3Sent=${addonH3Sent}`);
    return new Response(JSON.stringify({
      success: true,
      skippedBilling: false,
      dayOfMonth,
      billingMonth: currYM,
      totalTargets: targets.length,
      sent,
      failed,
      addonH3Sent,
      addonH3Failed
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  } catch (err) {
    console.error("Scheduled billing-reminder error:", err);
    return new Response(JSON.stringify({ success: false, error: err.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
};
