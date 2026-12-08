// Ashtatic Internet Solution - Layanan Live Chat Customer Service, Timer 2m/5m & Notifikasi Email
import { fetchFirestoreRegistration } from "./addon-decision-service.js";
import {
  sendCsNewMessageAdminEmail,
  sendCsUnrepliedReminderEmail,
  sendCsConversationEndedEmail
} from "./resend-mailer.js";

export const DEFAULT_FIREBASE_PROJECT_ID = "ashetic-93d32";
export function resolveCsAdminNotifyEmail(options = {}) {
  return String(
    options.csAdminEmail ||
    options.adminEmail ||
    process.env.CS_ADMIN_EMAIL ||
    process.env.ADMIN_NOTIFY_EMAIL ||
    ""
  ).trim();
}
export const CS_TWO_MIN_MS = 2 * 60 * 1000;
export const CS_FIVE_MIN_MS = 5 * 60 * 1000;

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

function decodeFirestoreDoc(doc) {
  if (!doc || typeof doc !== "object") return null;
  const out = {};
  for (const [k, v] of Object.entries(doc.fields || {})) {
    out[k] = decodeFirestoreValue(v);
  }
  const docId = String(doc.name || "").split("/").pop() || "";
  if (!out.ticketId && docId) out.ticketId = docId;
  out._docId = docId;
  out._updateTime = doc.updateTime || "";
  return out;
}

export async function fetchAllCsChatsFirestore(projectId = DEFAULT_FIREBASE_PROJECT_ID) {
  if (process.env.CS_LOCAL_ONLY === "1") return [];
  const pid = projectId || DEFAULT_FIREBASE_PROJECT_ID;
  const chats = [];
  let pageToken = "";
  for (let page = 0; page < 5; page += 1) {
    const qs = new URLSearchParams({ pageSize: "200" });
    if (pageToken) qs.set("pageToken", pageToken);
    const url = `https://firestore.googleapis.com/v1/projects/${pid}/databases/(default)/documents/cs_chats?${qs.toString()}`;
    try {
      const res = await fetch(url);
      if (!res.ok) break;
      const json = await res.json();
      for (const doc of json.documents || []) {
        const parsed = decodeFirestoreDoc(doc);
        if (parsed) chats.push(parsed);
      }
      if (!json.nextPageToken) break;
      pageToken = json.nextPageToken;
    } catch {
      break;
    }
  }
  return chats;
}

export async function fetchSingleCsChatFirestore(ticketId, projectId = DEFAULT_FIREBASE_PROJECT_ID) {
  if (process.env.CS_LOCAL_ONLY === "1") return null;
  const cleanTicket = String(ticketId || "").trim().toUpperCase();
  if (!cleanTicket) return null;
  const pid = projectId || DEFAULT_FIREBASE_PROJECT_ID;
  const url = `https://firestore.googleapis.com/v1/projects/${pid}/databases/(default)/documents/cs_chats/${encodeURIComponent(cleanTicket)}`;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const doc = await res.json();
    return decodeFirestoreDoc(doc);
  } catch {
    return null;
  }
}

export async function patchCsChatFirestore(ticketId, patchObj, { projectId = DEFAULT_FIREBASE_PROJECT_ID, updateTime = "", authToken = "" } = {}) {
  if (process.env.CS_LOCAL_ONLY === "1") return { ok: false, status: 503 };
  const cleanTicket = String(ticketId || "").trim().toUpperCase();
  if (!cleanTicket || !patchObj || typeof patchObj !== "object") return { ok: false, status: 400 };
  const pid = projectId || DEFAULT_FIREBASE_PROJECT_ID;
  const keys = Object.keys(patchObj).filter(k => patchObj[k] !== undefined);
  if (keys.length === 0) return { ok: false, status: 400 };

  const params = keys.map(k => `updateMask.fieldPaths=${encodeURIComponent(k)}`);
  if (updateTime) {
    params.push(`currentDocument.updateTime=${encodeURIComponent(updateTime)}`);
  }
  const url = `https://firestore.googleapis.com/v1/projects/${pid}/databases/(default)/documents/cs_chats/${encodeURIComponent(cleanTicket)}?${params.join("&")}`;
  const fields = {};
  for (const k of keys) {
    fields[k] = encodeFirestoreValue(patchObj[k]);
  }
  const headers = { "Content-Type": "application/json" };
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  try {
    const res = await fetch(url, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ fields })
    });
    return { ok: res.ok, status: res.status };
  } catch {
    return { ok: false, status: 500 };
  }
}

export async function upsertCsChatFirestore(ticketId, chatData, projectId = DEFAULT_FIREBASE_PROJECT_ID) {
  const cleanTicket = String(ticketId || "").trim().toUpperCase();
  if (!cleanTicket || !chatData || typeof chatData !== "object") return { ok: false };
  const pid = projectId || DEFAULT_FIREBASE_PROJECT_ID;
  const cleanPayload = { ...chatData };
  delete cleanPayload._docId;
  delete cleanPayload._updateTime;
  const fields = {};
  for (const [k, v] of Object.entries(cleanPayload)) {
    if (v !== undefined) fields[k] = encodeFirestoreValue(v);
  }
  const url = `https://firestore.googleapis.com/v1/projects/${pid}/databases/(default)/documents/cs_chats/${encodeURIComponent(cleanTicket)}`;
  try {
    const res = await fetch(url, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fields })
    });
    return { ok: res.ok, status: res.status };
  } catch {
    return { ok: false, status: 500 };
  }
}

export async function deleteCsChatFirestore(ticketId, { projectId = DEFAULT_FIREBASE_PROJECT_ID, updateTime = "", authToken = "" } = {}) {
  if (process.env.CS_LOCAL_ONLY === "1") return { ok: false, status: 503 };
  const cleanTicket = String(ticketId || "").trim().toUpperCase();
  if (!cleanTicket) return { ok: false, status: 400 };
  const pid = projectId || DEFAULT_FIREBASE_PROJECT_ID;
  const qs = updateTime ? `?currentDocument.updateTime=${encodeURIComponent(updateTime)}` : "";
  const url = `https://firestore.googleapis.com/v1/projects/${pid}/databases/(default)/documents/cs_chats/${encodeURIComponent(cleanTicket)}${qs}`;
  const headers = {};
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  try {
    const res = await fetch(url, { method: "DELETE", headers });
    return { ok: res.ok, status: res.status };
  } catch {
    return { ok: false, status: 500 };
  }
}

async function resolveCustomerEmailForChat(chat, projectId, localStore) {
  const existing = String(chat?.customerEmail || "").trim();
  if (existing && existing.includes("@")) return existing;
  const cleanTicket = String(chat?.ticketId || "").trim().toUpperCase();
  if (!cleanTicket) return "";
  if (localStore && typeof localStore.findRegistration === "function") {
    const localReg = await localStore.findRegistration(cleanTicket);
    if (localReg?.email && String(localReg.email).includes("@")) return String(localReg.email).trim();
  }
  const remoteReg = await fetchFirestoreRegistration(cleanTicket, projectId);
  return remoteReg?.email ? String(remoteReg.email).trim() : "";
}

/**
 * Notifikasi email langsung saat ada pesan baru masuk dari pelanggan.
 */
export async function handleCsNewMessageNotify(payload = {}, options = {}) {
  const sender = String(payload.sender || "customer").toLowerCase();
  if (sender !== "customer") {
    return { success: true, skipped: true, reason: "Only customer messages notify admin immediately" };
  }
  return sendCsNewMessageAdminEmail({
    ticketId: payload.ticketId || "",
    subscriptionId: payload.subscriptionId || payload.ticketId || "",
    customerName: payload.customerName || "Pelanggan",
    customerPhone: payload.customerPhone || "-",
    customerEmail: payload.customerEmail || "-",
    messageText: payload.messageText || payload.text || "",
    replyTo: payload.replyTo || null,
    baseSiteUrl: payload.baseSiteUrl || options.baseSiteUrl
  }, {
    ...options.mailerConfig,
    csAdminEmail: resolveCsAdminNotifyEmail(options.mailerConfig)
  });
}

/**
 * Akhiri percakapan, kirim email transkrip, & hapus dokumen secara permanen dari Firebase.
 */
export async function endCsConversationAndDelete({
  ticketId,
  endedBy = "admin",
  chatSnapshot = null,
  projectId = DEFAULT_FIREBASE_PROJECT_ID,
  authToken = "",
  baseSiteUrl = "https://ashtatic.netlify.app",
  localStore = null,
  mailerConfig = {}
} = {}) {
  const cleanTicket = String(ticketId || chatSnapshot?.ticketId || "").trim().toUpperCase();
  if (!cleanTicket) {
    return { success: false, status: 400, message: "ticketId wajib diisi." };
  }

  let chat = await fetchSingleCsChatFirestore(cleanTicket, projectId);
  if (!chat && localStore && typeof localStore.getChat === "function") {
    chat = await localStore.getChat(cleanTicket);
  }
  if (!chat && chatSnapshot && Array.isArray(chatSnapshot.messages)) {
    chat = { ...chatSnapshot, ticketId: cleanTicket };
  }
  if (!chat) {
    return { success: true, alreadyDeleted: true, message: "Percakapan sudah berakhir dan terhapus." };
  }

  const endReason = endedBy === "timeout_5m"
    ? "timeout_5m"
    : endedBy === "customer"
      ? "customer_closed"
      : "admin_closed";

  // Jika dihapus oleh customer/sistem tanpa token admin, tandai customerCloseRequested sebelum delete
  let currentUpdateTime = chat._updateTime || "";
  if (chat._docId && !authToken && endReason !== "timeout_5m") {
    await patchCsChatFirestore(cleanTicket, {
      customerCloseRequested: true,
      updatedAt: new Date().toISOString()
    }, { projectId });
    const refreshed = await fetchSingleCsChatFirestore(cleanTicket, projectId);
    if (refreshed?._updateTime) currentUpdateTime = refreshed._updateTime;
  }

  let deletedRemote = true;
  if (chat._docId) {
    const delRes = await deleteCsChatFirestore(cleanTicket, {
      projectId,
      updateTime: currentUpdateTime,
      authToken
    });
    deletedRemote = delRes.ok;
    if (!deletedRemote && delRes.status === 404) {
      return { success: true, alreadyDeleted: true };
    }
    if (!deletedRemote && (delRes.status === 409 || delRes.status === 412)) {
      return { success: true, lostRace: true };
    }
  }

  if (localStore && typeof localStore.deleteChat === "function") {
    await localStore.deleteChat(cleanTicket);
  }

  const customerEmail = await resolveCustomerEmailForChat(chat, projectId, localStore);
  const emailRes = await sendCsConversationEndedEmail({
    ticketId: cleanTicket,
    subscriptionId: chat.subscriptionId || cleanTicket,
    customerName: chat.customerName || "Pelanggan",
    customerEmail,
    endReason,
    messages: Array.isArray(chat.messages) ? chat.messages : [],
    baseSiteUrl
  }, {
    ...mailerConfig,
    csAdminEmail: resolveCsAdminNotifyEmail(mailerConfig)
  });

  return {
    success: Boolean(deletedRemote),
    deletedRemote,
    emailSent: Boolean(emailRes.success),
    emailRes
  };
}

/**
 * Watchdog otomatis CS:
 * - >= 2 menit belum dibalas Admin   -> email pengingat ke ADMIN_NOTIFY_EMAIL
 * - >= 2 menit belum dibalas Pelanggan -> email pengingat ke email pelanggan
 * - >= 5 menit pelanggan tidak membalas -> akhiri percakapan, email transkrip, hapus permanen dari Firebase
 */
export async function runCsWatchdogSweep({
  projectId = DEFAULT_FIREBASE_PROJECT_ID,
  nowMs = Date.now(),
  baseSiteUrl = "https://ashtatic.netlify.app",
  localStore = null,
  mailerConfig = {}
} = {}) {
  const remoteChats = await fetchAllCsChatsFirestore(projectId);
  const localChats = (localStore && typeof localStore.listChats === "function")
    ? await localStore.listChats()
    : [];

  // Gabungkan remote & local (utamakan remote Firestore jika ada)
  const byTicket = new Map();
  for (const lc of Array.isArray(localChats) ? localChats : []) {
    const key = String(lc?.ticketId || "").toUpperCase();
    if (key) byTicket.set(key, { ...lc, _source: "local" });
  }
  for (const rc of Array.isArray(remoteChats) ? remoteChats : []) {
    const key = String(rc?.ticketId || rc?._docId || "").toUpperCase();
    if (key) byTicket.set(key, { ...rc, _source: "firestore" });
  }

  let twoMinAdminSent = 0;
  let twoMinCustomerSent = 0;
  let closed5mCount = 0;
  const errors = [];

  for (const [ticketId, chat] of byTicket.entries()) {
    const lastMs = Number(chat.lastMessageAtMs || 0);
    if (!lastMs || Number.isNaN(lastMs)) continue;
    const elapsedMs = nowMs - lastMs;
    const lastSender = String(chat.lastMessageSender || "").toLowerCase();
    const turnId = String(chat.turnId || `${lastSender}_${lastMs}`);

    // 1. Cek batas 5 menit pelanggan tidak membalas pesan admin -> akhiri & hapus permanen
    if (lastSender === "admin" && elapsedMs >= CS_FIVE_MIN_MS) {
      const endRes = await endCsConversationAndDelete({
        ticketId,
        endedBy: "timeout_5m",
        chatSnapshot: chat,
        projectId,
        baseSiteUrl,
        localStore,
        mailerConfig
      });
      if (endRes.deletedRemote && !endRes.alreadyDeleted && !endRes.lostRace) {
        closed5mCount += 1;
      } else if (!endRes.success) {
        errors.push({ ticketId, step: "close_5m", error: endRes.message || "Delete failed" });
      }
      continue;
    }

    // 2. Cek batas 2 menit belum dibalas masing-masing pihak
    if (elapsedMs >= CS_TWO_MIN_MS && chat.twoMinReminderSentForTurn !== turnId) {
      const waitingFor = lastSender === "admin" ? "customer" : "admin";
      const nowIso = new Date(nowMs).toISOString();
      let lockAcquired = true;

      if (chat._source === "firestore" && chat._updateTime) {
        const patchRes = await patchCsChatFirestore(ticketId, {
          twoMinReminderSentForTurn: turnId,
          twoMinReminderSentAt: nowIso
        }, {
          projectId,
          updateTime: chat._updateTime
        });
        lockAcquired = patchRes.ok;
      } else if (localStore && typeof localStore.updateChat === "function") {
        await localStore.updateChat(ticketId, {
          twoMinReminderSentForTurn: turnId,
          twoMinReminderSentAt: nowIso
        });
      }

      if (!lockAcquired) continue;

      const customerEmail = waitingFor === "customer"
        ? await resolveCustomerEmailForChat(chat, projectId, localStore)
        : (chat.customerEmail || "");

      const mailRes = await sendCsUnrepliedReminderEmail({
        ticketId,
        subscriptionId: chat.subscriptionId || ticketId,
        customerName: chat.customerName || "Pelanggan",
        customerPhone: chat.customerPhone || "-",
        customerEmail,
        waitingFor,
        lastMessageText: chat.lastMessageText || "",
        baseSiteUrl
      }, {
        ...mailerConfig,
        csAdminEmail: resolveCsAdminNotifyEmail(mailerConfig)
      });

      if (mailRes.success) {
        if (waitingFor === "admin") twoMinAdminSent += 1;
        else twoMinCustomerSent += 1;
      } else if (!mailRes.skipped) {
        errors.push({ ticketId, step: `remind_2m_${waitingFor}`, error: mailRes.error || "Email failed" });
      }
    }
  }

  return {
    success: true,
    checkedChats: byTicket.size,
    twoMinAdminSent,
    twoMinCustomerSent,
    closed5mCount,
    errors
  };
}
