// Ashtatic Internet Solution - Layanan Keputusan 1-Klik H-3 Add-on (Netflix & YouTube)
import { sendAddonDecisionAdminEmail, sendAddonDecisionReceiptCustomerEmail } from "./resend-mailer.js";

const DEFAULT_PROJECT_ID = "ashetic-93d32";

const ADDON_PLAN_CATALOG = {
  netflix: {
    p1u_1m: { key: "p1u_1m", label: "Netflix 1 Profile 1 User (1 Bulan)", durationMonths: 1, durationLabel: "1 Bulan", price: 46000 },
    p1u_3m: { key: "p1u_3m", label: "Netflix 1 Profile 1 User (3 Bulan)", durationMonths: 3, durationLabel: "3 Bulan", price: 105000 },
    private_1m: { key: "private_1m", label: "Netflix 1 Akun Private (1 Bulan)", durationMonths: 1, durationLabel: "1 Bulan", price: 176000 }
  },
  extra: {
    yt_1m: { key: "yt_1m", label: "YouTube Premium (1 Bulan)", categoryLabel: "YouTube Premium", durationMonths: 1, durationLabel: "1 Bulan", price: 25000 },
    gaming_1m: { key: "gaming_1m", label: "Prioritas Gaming Latency (1 Bulan)", categoryLabel: "Gaming Mode", durationMonths: 1, durationLabel: "1 Bulan", price: 30000 },
    gaming_3m: { key: "gaming_3m", label: "Prioritas Gaming Latency (3 Bulan)", categoryLabel: "Gaming Mode", durationMonths: 3, durationLabel: "3 Bulan", price: 75000 }
  }
};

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

function encodeFirestoreValue(val) {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === "boolean") return { booleanValue: val };
  if (typeof val === "number") {
    if (!Number.isFinite(val)) return { integerValue: "0" };
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (typeof val === "string") return { stringValue: val };
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map(encodeFirestoreValue) } };
  }
  if (typeof val === "object") {
    const fields = {};
    for (const [k, v] of Object.entries(val)) {
      if (v !== undefined) fields[k] = encodeFirestoreValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function escapeHtml(str) {
  return String(str ?? "").replace(/[&<>"']/g, (s) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[s]));
}

function getPreviewCookieName(ticketId, addonType) {
  const safeTicket = String(ticketId || "").replace(/[^A-Za-z0-9_-]/g, "");
  const safeType = addonType === "extra" ? "extra" : "netflix";
  return `ash_h3_lock_${safeTicket}_${safeType}`;
}

function parsePreviewCookieDecision(cookieHeader, ticketId, addonType) {
  if (!cookieHeader || typeof cookieHeader !== "string") return "";
  const targetName = getPreviewCookieName(ticketId, addonType);
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const eqIdx = part.indexOf("=");
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key === targetName) {
      const val = part.slice(eqIdx + 1).trim().toLowerCase();
      if (val === "continue" || val === "stop") return val;
    }
  }
  return "";
}

export async function fetchFirestoreRegistration(ticketId, projectId = DEFAULT_PROJECT_ID) {
  const cleanTicket = String(ticketId || "").trim().toUpperCase();
  if (!cleanTicket) return null;
  const pid = projectId || DEFAULT_PROJECT_ID;
  const url = `https://firestore.googleapis.com/v1/projects/${pid}/databases/(default)/documents/registrations/${encodeURIComponent(cleanTicket)}`;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const doc = await res.json();
    const out = {};
    for (const [k, v] of Object.entries(doc.fields || {})) {
      out[k] = decodeFirestoreValue(v);
    }
    if (!out.ticketId) out.ticketId = cleanTicket;
    return out;
  } catch {
    return null;
  }
}

export async function patchFirestoreRegistration(ticketId, patchObj, projectId = DEFAULT_PROJECT_ID) {
  const cleanTicket = String(ticketId || "").trim().toUpperCase();
  if (!cleanTicket || !patchObj || typeof patchObj !== "object") return false;
  const pid = projectId || DEFAULT_PROJECT_ID;
  const keys = Object.keys(patchObj).filter(k => patchObj[k] !== undefined);
  if (keys.length === 0) return false;

  const maskParams = keys.map(k => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join("&");
  const url = `https://firestore.googleapis.com/v1/projects/${pid}/databases/(default)/documents/registrations/${encodeURIComponent(cleanTicket)}?${maskParams}`;
  const fields = {};
  for (const k of keys) {
    fields[k] = encodeFirestoreValue(patchObj[k]);
  }
  try {
    const res = await fetch(url, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fields })
    });
    return res.ok;
  } catch {
    return false;
  }
}

function resolveChosenPlan(addonType, addonKey, existingAddonObj = {}) {
  const catalog = ADDON_PLAN_CATALOG[addonType] || {};
  const fromCatalog = addonKey ? catalog[addonKey] : null;
  if (fromCatalog) return fromCatalog;
  if (existingAddonObj && existingAddonObj.key && existingAddonObj.key !== "none") {
    return {
      key: existingAddonObj.key,
      label: existingAddonObj.label || (addonType === "extra" ? "Add-on YouTube / Hiburan" : "Bonus Netflix"),
      categoryLabel: existingAddonObj.categoryLabel || "",
      durationMonths: Math.max(1, Number(existingAddonObj.durationMonths || 1)),
      durationLabel: existingAddonObj.durationLabel || "1 Bulan",
      price: Number(existingAddonObj.price || 0)
    };
  }
  return addonType === "extra" ? ADDON_PLAN_CATALOG.extra.yt_1m : ADDON_PLAN_CATALOG.netflix.p1u_1m;
}

/**
 * Eksekusi keputusan H-3 (continue / stop) langsung di backend (Firestore + JSON lokal + Email Admin).
 */
export async function applyOneClickAddonDecision({
  ticketId,
  decision,
  addonType = "netflix",
  addonKey = "",
  source = "email_h3_button",
  baseSiteUrl = "https://ashtatic.netlify.app",
  projectId = process.env.FIREBASE_PROJECT_ID || DEFAULT_PROJECT_ID,
  localCustomer = null,
  saveLocalCustomer = null,
  previewCookieHeader = "",
  mailerConfig = {}
} = {}) {
  const cleanTicket = String(ticketId || "").trim().toUpperCase();
  const resolvedDecision = String(decision || "").trim().toLowerCase();
  const resolvedType = addonType === "extra" ? "extra" : "netflix";

  if (!cleanTicket || (resolvedDecision !== "continue" && resolvedDecision !== "stop")) {
    return {
      ok: false,
      statusCode: 400,
      errorMessage: "Parameter konfirmasi tidak valid atau tidak lengkap."
    };
  }

  let customer = localCustomer || await fetchFirestoreRegistration(cleanTicket, projectId);
  const isPreview = cleanTicket.startsWith("ASH-PREVIEW") && !customer;

  if (!customer && !isPreview) {
    return {
      ok: false,
      statusCode: 404,
      errorMessage: `Data pelanggan dengan ID ${cleanTicket} tidak ditemukan.`
    };
  }

  if (isPreview) {
    customer = {
      ticketId: cleanTicket,
      subscriptionId: "ASH-SUB-PREVIEW01",
      fullName: "Ridho Sandhika (Preview Pelanggan)",
      phone: "0895393903656",
      packageId: "150mbps",
      packageName: "Paket 150 Mbps",
      packageSpeed: "150 Mbps",
      packagePrice: 180000,
      basePackagePrice: 180000,
      netflixBonus: { ...ADDON_PLAN_CATALOG.netflix.p1u_1m, status: "active" },
      extraAddon: { ...ADDON_PLAN_CATALOG.extra.yt_1m, status: "active" },
      activityLog: []
    };
  }

  const nowIso = new Date().toISOString();
  const fieldName = resolvedType === "extra" ? "extraAddon" : "netflixBonus";
  const existingAddon = customer[fieldName] || {};
  const chosenPlan = resolveChosenPlan(resolvedType, addonKey, existingAddon);
  const existingLog = Array.isArray(customer.activityLog) ? customer.activityLog : [];

  let patchObj = { updatedAt: nowIso };
  let alreadyProcessed = false;
  let locked = false;
  let lockedPreviousDecision = "";
  let previewLockCookie = "";

  const prevReq = customer.pendingPackageChange;
  const isRecentApprovedH3 = Boolean(
    prevReq &&
    prevReq.status === "approved" &&
    prevReq.resolvedAt &&
    (Date.now() - new Date(prevReq.resolvedAt).getTime()) < 14 * 24 * 60 * 60 * 1000
  );
  const previewCookieDecision = isPreview
    ? parsePreviewCookieDecision(previewCookieHeader, cleanTicket, resolvedType)
    : "";
  const hasConfirmedContinue = Boolean(
    previewCookieDecision === "continue" ||
    (
      prevReq &&
      (prevReq.status === "pending" || isRecentApprovedH3) &&
      prevReq.renewalAddonType === resolvedType &&
      (prevReq.requestSource === "email_h3_button" || prevReq.requestSource === "addon_expiry_popup")
    )
  );
  const isStopped = previewCookieDecision === "stop" || existingAddon?.status === "cancelled";

  if (resolvedDecision === "continue") {
    if (isStopped) {
      locked = true;
      lockedPreviousDecision = "stop";
    } else if (hasConfirmedContinue) {
      alreadyProcessed = true;
    } else {
      const baseWifiPrice = Number(customer.basePackagePrice || customer.packagePrice || 180000);
      const upgradeRequest = {
        currentPackageId: customer.packageId || "",
        currentPackageName: customer.packageName || "Paket Wifi AirPro",
        currentPackageSpeed: customer.packageSpeed || "",
        currentPackagePrice: baseWifiPrice,
        targetPackageId: customer.packageId || "150mbps",
        targetPackageName: customer.packageName || "Paket Wifi AirPro",
        targetPackageSpeed: customer.packageSpeed || "",
        baseTargetPrice: baseWifiPrice,
        targetPackagePrice: baseWifiPrice,
        totalNewPrice: baseWifiPrice + Number(chosenPlan.price || 0),
        requestSource: source,
        renewalAddonType: resolvedType,
        note: `Konfirmasi 1-Klik Email H-3: Pelanggan memilih LANJUTKAN ${chosenPlan.label}`,
        status: "pending",
        requestedAt: nowIso
      };
      upgradeRequest[fieldName] = {
        key: chosenPlan.key,
        label: chosenPlan.label,
        categoryLabel: chosenPlan.categoryLabel || "",
        durationMonths: Number(chosenPlan.durationMonths || 1),
        durationLabel: chosenPlan.durationLabel || "1 Bulan",
        price: Number(chosenPlan.price || 0)
      };

      const logEntry = {
        action: "package_change_requested",
        label: `Konfirmasi H-3: Lanjutkan ${chosenPlan.label}`,
        detail: `Pelanggan mengklik Lanjutkan Paket Ini dari email H-3 (masuk antrean aktivasi Admin)`,
        actor: "Pelanggan",
        timestamp: nowIso
      };
      patchObj = {
        pendingPackageChange: upgradeRequest,
        activityLog: [logEntry, ...existingLog].slice(0, 40),
        updatedAt: nowIso
      };
    }
  } else {
    if (hasConfirmedContinue) {
      locked = true;
      lockedPreviousDecision = "continue";
    } else if (isStopped) {
      alreadyProcessed = true;
    } else {
      const nextAddon = {
        ...(existingAddon || {}),
        key: existingAddon.key || chosenPlan.key,
        label: existingAddon.label || chosenPlan.label,
        price: Number(existingAddon.price ?? chosenPlan.price ?? 0),
        status: "cancelled",
        cancelledAt: nowIso,
        lastDecisionAt: nowIso,
        cancelledVia: source,
        cancelReason: "customer_stopped_via_email_h3"
      };
      const logEntry = {
        action: resolvedType === "extra" ? "extra_addon_stopped" : "netflix_addon_stopped",
        label: resolvedType === "extra" ? "Paket Add-on Dihentikan Pelanggan" : "Paket Netflix Dihentikan Pelanggan",
        detail: `${nextAddon.label} dihentikan langsung melalui tombol Email H-3`,
        actor: "Pelanggan",
        timestamp: nowIso
      };
      patchObj = {
        [fieldName]: nextAddon,
        activityLog: [logEntry, ...existingLog].slice(0, 40),
        updatedAt: nowIso
      };
    }
  }

  let dbSaved = isPreview || alreadyProcessed || locked;
  if (!isPreview && !alreadyProcessed && !locked) {
    if (typeof saveLocalCustomer === "function") {
      await saveLocalCustomer(customer, patchObj);
      dbSaved = true;
    }
    const fsOk = await patchFirestoreRegistration(cleanTicket, patchObj, projectId);
    if (fsOk) dbSaved = true;
  }

  if (!alreadyProcessed && !locked) {
    await Promise.all([
      sendAddonDecisionAdminEmail(
        {
          customerName: customer.fullName || "Pelanggan",
          subscriptionId: customer.subscriptionId || cleanTicket,
          ticketId: cleanTicket,
          phone: customer.phone || "-",
          addonType: resolvedType,
          addonLabel: chosenPlan.label,
          addonPrice: Number(chosenPlan.price || 0),
          decision: resolvedDecision,
          source,
          baseSiteUrl
        },
        mailerConfig
      ).catch(() => null),
      customer.email
        ? sendAddonDecisionReceiptCustomerEmail(
            {
              toEmail: customer.email,
              customerName: customer.fullName || "Pelanggan",
              subscriptionId: customer.subscriptionId || cleanTicket,
              ticketId: cleanTicket,
              addonType: resolvedType,
              addonLabel: chosenPlan.label,
              addonPrice: Number(chosenPlan.price || 0),
              decision: resolvedDecision,
              baseSiteUrl
            },
            mailerConfig
          ).catch(() => null)
        : Promise.resolve(null)
    ]);
  }

  if (isPreview && !alreadyProcessed && !locked) {
    previewLockCookie = `${getPreviewCookieName(cleanTicket, resolvedType)}=${resolvedDecision}; Path=/; Max-Age=86400; SameSite=Lax`;
  }

  return {
    ok: dbSaved,
    previewMode: isPreview,
    alreadyProcessed,
    locked,
    lockedPreviousDecision,
    previewLockCookie,
    statusCode: dbSaved ? 200 : 500,
    decision: resolvedDecision,
    addonType: resolvedType,
    addonLabel: chosenPlan.label,
    addonPrice: Number(chosenPlan.price || 0),
    customer,
    patchObj
  };
}

/**
 * Bangun halaman status konfirmasi instan ("Terkonfirmasi") tanpa tombol apa pun.
 */
export function buildAddonDecisionResultHtml(result = {}) {
  const ok = Boolean(result.ok);
  const locked = Boolean(result.locked);
  const isContinue = result.decision === "continue";
  const prevWasContinue = result.lockedPreviousDecision === "continue";
  const cust = result.customer || {};
  const subId = escapeHtml(cust.subscriptionId || cust.ticketId || "-");
  const fullName = escapeHtml(cust.fullName || "Pelanggan Ashtatic");
  const addonLabel = escapeHtml(result.addonLabel || "Paket Tambahan");
  const addonPrice = `Rp ${Number(result.addonPrice || 0).toLocaleString("id-ID")}`;

  const accentColor = !ok
    ? "#e11d48"
    : locked
      ? "#f43f5e"
      : (isContinue ? "#10b981" : "#f59e0b");
  const badgeText = !ok
    ? "GAGAL MEMPROSES"
    : locked
      ? (prevWasContinue ? "TIDAK BISA BERHENTI &bull; STATUS TERKONFIRMASI" : "TIDAK BISA LANJUTKAN &bull; STATUS TERKONFIRMASI BERHENTI")
      : isContinue
        ? "TERKONFIRMASI"
        : "TERKONFIRMASI &bull; BERHENTI PAKET";
  const headline = !ok
    ? "Permintaan Belum Dapat Diproses"
    : locked
      ? (prevWasContinue ? "Tidak Bisa Berhenti" : "Tidak Bisa Lanjutkan")
      : isContinue
        ? "Terkonfirmasi"
        : "Terkonfirmasi Berhenti";
  const summaryText = !ok
    ? escapeHtml(result.errorMessage || "Terjadi kendala saat menyimpan keputusan Anda.")
    : locked
      ? (prevWasContinue
          ? `Paket <strong>${addonLabel}</strong> <strong>tidak bisa berhenti</strong> karena statusnya sudah <strong>Terkonfirmasi (Lanjutkan Paket)</strong> dan telah masuk ke sistem Panel Admin.`
          : `Paket <strong>${addonLabel}</strong> <strong>tidak bisa dilanjutkan</strong> karena statusnya sudah <strong>Terkonfirmasi Berhenti</strong> di sistem Panel Admin.`)
      : isContinue
        ? `Permintaan perpanjangan <strong>${addonLabel}</strong> telah <strong>Terkonfirmasi</strong> dan otomatis masuk ke Panel Admin untuk segera diaktifkan.`
        : `Layanan <strong>${addonLabel}</strong> pada akun Anda telah <strong>Terkonfirmasi</strong> untuk dihentikan dan otomatis masuk ke Panel Admin agar tidak ditagih lagi pada periode berikutnya.`;

  const statusRowText = locked
    ? (prevWasContinue ? "Terkonfirmasi (Lanjutkan Paket &mdash; Terkunci)" : "Terkonfirmasi Berhenti (Terkunci)")
    : isContinue
      ? "Terkonfirmasi (Lanjutkan Paket &bull; Masuk Panel Admin)"
      : "Terkonfirmasi (Berhenti Paket &bull; Masuk Panel Admin)";

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(headline)} — Ashtatic Internet Solution</title>
  <style>
    body { margin: 0; font-family: Arial, Helvetica, sans-serif; background: #040816; color: #e2e8f0; display: flex; min-height: 100vh; align-items: center; justify-content: center; padding: 20px; box-sizing: border-box; }
    .card { width: 100%; max-width: 480px; background: #0f172a; border: 1px solid #1e293b; border-radius: 18px; overflow: hidden; box-shadow: 0 20px 50px rgba(0,0,0,0.45); }
    .header { background: #020617; padding: 22px 24px; text-align: center; border-bottom: 2px solid #00f0ff; }
    .brand { font-size: 18px; font-weight: 900; color: #ffffff; }
    .tag { font-size: 10px; color: #38bdf8; letter-spacing: 1.5px; text-transform: uppercase; margin-top: 4px; font-weight: 700; }
    .body { padding: 26px 24px; text-align: center; }
    .icon { width: 64px; height: 64px; border-radius: 999px; margin: 0 auto 14px; display: flex; align-items: center; justify-content: center; font-size: 30px; font-weight: 900; background: ${accentColor}22; color: ${accentColor}; border: 2px solid ${accentColor}; }
    .pill { display: inline-block; font-size: 11px; font-weight: 900; letter-spacing: 0.6px; padding: 5px 12px; border-radius: 999px; background: ${accentColor}22; color: ${accentColor}; border: 1px solid ${accentColor}66; margin-bottom: 12px; }
    h1 { margin: 0 0 10px; font-size: 22px; color: #ffffff; line-height: 1.3; }
    p { margin: 0 0 18px; font-size: 13px; color: #cbd5e1; line-height: 1.65; }
    .box { background: #020617; border: 1px solid #1e293b; border-radius: 12px; padding: 14px 16px; text-align: left; font-size: 12px; margin-bottom: 12px; }
    .row { display: flex; justify-content: space-between; gap: 10px; padding: 7px 0; border-bottom: 1px solid #1e293b; }
    .row:last-child { border-bottom: none; }
    .lbl { color: #94a3b8; }
    .val { color: #ffffff; font-weight: 700; text-align: right; }
    .foot { font-size: 11px; color: #64748b; margin-top: 10px; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <div class="brand">Ashtatic Internet Solution</div>
      <div class="tag">Status Konfirmasi Layanan</div>
    </div>
    <div class="body">
      <div class="icon">${!ok || locked ? "!" : "&#10004;"}</div>
      <div class="pill">${badgeText}</div>
      <h1>${headline}</h1>
      <p>${summaryText}</p>
      ${ok ? `
      <div class="box">
        <div class="row"><span class="lbl">Nama Pelanggan</span><span class="val">${fullName}</span></div>
        <div class="row"><span class="lbl">ID Langganan</span><span class="val" style="font-family: monospace; color: #38bdf8;">${subId}</span></div>
        <div class="row"><span class="lbl">Paket</span><span class="val">${addonLabel}</span></div>
        <div class="row"><span class="lbl">Tarif Paket</span><span class="val">${addonPrice}</span></div>
        <div class="row"><span class="lbl">Status</span><span class="val" style="color: ${accentColor};">${statusRowText}</span></div>
      </div>
      ` : ""}
      <div class="foot">Halaman ini bersifat final (tanpa tombol pilihan lagi). Bapak/Ibu dapat langsung menutup halaman ini.</div>
    </div>
  </div>
</body>
</html>`;
}
