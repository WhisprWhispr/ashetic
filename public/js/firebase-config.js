// Ashtatic Internet Solution - Firebase Modular SDK Configuration & Firestore Helper
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getAnalytics, isSupported } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-analytics.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { 
  getFirestore, 
  collection, 
  doc, 
  setDoc, 
  getDoc, 
  getDocs, 
  updateDoc, 
  deleteDoc,
  query, 
  where, 
  orderBy, 
  onSnapshot,
  serverTimestamp 
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

// Konfigurasi Firebase Resmi Ashtatic
export const firebaseConfig = {
  apiKey: "AIzaSyC01LisaEqLel1EN1Z39ECTvayuDUObO70",
  authDomain: "ashetic-93d32.firebaseapp.com",
  projectId: "ashetic-93d32",
  storageBucket: "ashetic-93d32.firebasestorage.app",
  messagingSenderId: "844269135935",
  appId: "1:844269135935:web:5e531b3d07aaf094ce308a",
  measurementId: "G-9VZM6F81SQ"
};

// Inisialisasi Firebase App
let app;
let db;
let auth = null;
let analytics = null;
let isFirestoreAvailable = false;

try {
  app = initializeApp(firebaseConfig);
  db = getFirestore(app);
  auth = getAuth(app);
  isFirestoreAvailable = true;
  console.log("✅ Firebase initialized successfully for Ashtatic!");

  // Inisialisasi Analytics jika didukung di browser
  isSupported().then(supported => {
    if (supported) {
      analytics = getAnalytics(app);
      console.log("📊 Firebase Analytics initialized:", firebaseConfig.measurementId);
    }
  }).catch(e => {
    console.log("Analytics note:", e.message);
  });
} catch (err) {
  console.warn("⚠️ Firebase init warning, fallback mode active:", err);
  isFirestoreAvailable = false;
}

export { app, db, auth, analytics, isFirestoreAvailable };

function translateAuthError(err) {
  const code = String(err?.code || "").toLowerCase();
  if (code === "auth/invalid-email") return "Format email tidak valid.";
  if (code === "auth/user-disabled") return "Akun admin ini telah dinonaktifkan.";
  if (code === "auth/user-not-found" || code === "auth/wrong-password" || code === "auth/invalid-credential") {
    return "Email atau kata sandi salah, atau akun belum terdaftar.";
  }
  if (code === "auth/too-many-requests") return "Terlalu banyak percobaan login gagal. Coba beberapa menit lagi.";
  if (code === "auth/operation-not-allowed") return "Login Email & Kata Sandi belum diaktifkan pada sistem autentikasi.";
  if (code === "auth/network-request-failed") return "Koneksi internet bermasalah saat menghubungi server autentikasi.";
  return err?.message || "Gagal melakukan autentikasi.";
}

/**
 * Login Admin wajib menggunakan Email & Kata Sandi yang terdaftar di Firebase Authentication
 */
export async function loginAdminWithEmailPassword(email, password) {
  if (!auth) {
    return { success: false, message: "Layanan autentikasi belum siap." };
  }
  try {
    const cred = await signInWithEmailAndPassword(auth, String(email || "").trim(), String(password || ""));
    const idToken = await cred.user.getIdToken();
    return {
      success: true,
      user: {
        uid: cred.user.uid,
        email: cred.user.email || String(email || "").trim()
      },
      idToken
    };
  } catch (err) {
    return {
      success: false,
      code: err?.code || "",
      message: translateAuthError(err)
    };
  }
}

export async function logoutAdminAuth() {
  if (!auth) return;
  try {
    await signOut(auth);
  } catch (err) {
    console.warn("Logout auth warning:", err.message);
  }
}

export function subscribeAdminAuthState(callback) {
  if (!auth || typeof callback !== "function") return () => {};
  return onAuthStateChanged(auth, async (user) => {
    if (user) {
      let idToken = "";
      try {
        idToken = await user.getIdToken();
      } catch {}
      callback({ uid: user.uid, email: user.email || "" }, idToken);
    } else {
      callback(null, "");
    }
  });
}

export async function getCurrentAdminToken() {
  if (!auth || !auth.currentUser) return "";
  try {
    return await auth.currentUser.getIdToken();
  } catch {
    return "";
  }
}

export async function requestAdminPasswordReset(email) {
  if (!auth) return { success: false, message: "Layanan autentikasi belum siap." };
  const cleanEmail = String(email || "").trim();
  if (!cleanEmail) return { success: false, message: "Masukkan alamat email admin terlebih dahulu." };
  try {
    await sendPasswordResetEmail(auth, cleanEmail);
    return { success: true, message: `Link reset kata sandi telah dikirim ke ${cleanEmail}.` };
  } catch (err) {
    return { success: false, message: translateAuthError(err) };
  }
}

/**
 * Menyimpan data pendaftaran baru ke Firestore (dengan sinkronisasi ke server Node.js)
 */
export async function submitRegistration(registrationData) {
  const result = {
    success: false,
    ticketId: registrationData.ticketId,
    firestore: false,
    server: false,
    message: ""
  };

  const ticketDigits = String(registrationData.ticketId || "").replace(/[^0-9]/g, "");
  const cleanPayload = {
    ...registrationData,
    subscriptionId: registrationData.subscriptionId || (ticketDigits ? `ASH-SUB-${ticketDigits}` : ""),
    referralCode: registrationData.referralCode || (ticketDigits ? `ASH-REF-${ticketDigits}` : ""),
    referredByCode: String(registrationData.referredByCode || "").trim().toUpperCase(),
    referralRewardCount: Number(registrationData.referralRewardCount || 0)
  };

  // 1. Coba simpan ke Firebase Firestore
  if (isFirestoreAvailable && db) {
    try {
      const docRef = doc(db, "registrations", cleanPayload.ticketId);
      await setDoc(docRef, {
        ...cleanPayload,
        createdAtFirestore: serverTimestamp()
      });
      result.firestore = true;
      console.log("✅ Data pendaftaran berhasil disimpan di Firebase Firestore:", cleanPayload.ticketId);
    } catch (fsError) {
      console.warn("⚠️ Gagal simpan ke Firestore (mungkin rules/database belum dibuat di Firebase Console):", fsError.message);
    }
  }

  // 2. Selalu simpan juga ke Server Backend Node.js sebagai backup / database sinkron
  try {
    const response = await fetch("/api/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cleanPayload)
    });
    const serverRes = await response.json();
    if (serverRes.success) {
      result.server = true;
      console.log("✅ Data pendaftaran berhasil disinkronkan ke Node.js Server:", serverRes.data.ticketId);
    }
  } catch (srvError) {
    console.warn("⚠️ Gagal sinkron ke server Node.js:", srvError.message);
  }

  // 3. Fallback notifikasi email di hosting cloud (Netlify) jika server lokal tidak aktif
  if (!result.server && result.firestore) {
    try {
      await fetch("/api/notify/registration", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cleanPayload)
      });
    } catch {}
  }

  if (result.firestore || result.server) {
    result.success = true;
    result.message = "Pendaftaran berhasil dikirim!";
  } else {
    result.message = "Gagal menyimpan data pendaftaran.";
  }

  return result;
}

/**
 * Melacak status pendaftaran berdasarkan Ticket ID atau Nomor WhatsApp
 */
export async function trackRegistration(searchQuery) {
  searchQuery = searchQuery.trim().toUpperCase();
  
  // 1. Coba lacak dari Firebase Firestore
  if (isFirestoreAvailable && db) {
    try {
      // Cari by Document ID (Ticket ID)
      const docRef = doc(db, "registrations", searchQuery);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        console.log("✅ Data ditemukan di Firestore by Doc ID:", searchQuery);
        return { success: true, data: docSnap.data(), source: "firestore" };
      }

      // Jika bukan Doc ID, coba query by phone atau email
      const regCol = collection(db, "registrations");
      const qPhone = query(regCol, where("phone", "==", searchQuery));
      const qSnap = await getDocs(qPhone);
      if (!qSnap.empty) {
        return { success: true, data: qSnap.docs[0].data(), source: "firestore" };
      }
    } catch (fsError) {
      console.warn("⚠️ Firestore query error, falling back to server API:", fsError.message);
    }
  }

  // 2. Fallback / Sync ke Server Node.js API
  try {
    const res = await fetch(`/api/track/${encodeURIComponent(searchQuery)}`);
    const data = await res.json();
    if (data.success && data.registration) {
      return { success: true, data: data.registration, source: "server" };
    }
  } catch (err) {
    console.warn("⚠️ Server tracking error:", err);
  }

  return { success: false, message: "Data pendaftaran tidak ditemukan. Pastikan Nomor Tiket sudah sesuai." };
}

/**
 * Mengambil seluruh data pendaftaran untuk Panel Admin
 * UTAMA: Mengambil data real langsung dari Cloud Firestore!
 */
export async function getAdminRegistrations(adminToken = "") {
  let list = [];

  // 1. PRIORITAS UTAMA: Ambil langsung dari Firebase Firestore
  if (isFirestoreAvailable && db) {
    try {
      const colRef = collection(db, "registrations");
      let snapshot;
      try {
        const q = query(colRef, orderBy("createdAt", "desc"));
        snapshot = await getDocs(q);
      } catch (qErr) {
        // Fallback jika index belum dibuat
        snapshot = await getDocs(colRef);
      }

      snapshot.forEach(docSnap => {
        list.push(docSnap.data());
      });

      console.log(`✅ Dimuat ${list.length} data pendaftaran langsung dari Firebase Firestore.`);
      return list;
    } catch (fsErr) {
      console.warn("⚠️ Firestore admin fetch error:", fsErr);
    }
  }

  // 2. Fallback cadangan dari Server Node.js (jika Firestore offline)
  try {
    const res = await fetch("/api/admin/registrations", {
      headers: { "Authorization": `Bearer ${adminToken}` }
    });
    const resData = await res.json();
    if (resData.success && Array.isArray(resData.registrations)) {
      list = resData.registrations;
    }
  } catch (err) {
    console.warn("⚠️ Server admin fetch failed:", err);
  }

  return list;
}

/**
 * AUDIT TIMELINE: Catat log perubahan akun pelanggan (maksimal 40 aktivitas terbaru)
 */
export async function appendCustomerActivityLog(ticketId, entry = {}) {
  const cleanTicket = String(ticketId || "").trim().toUpperCase();
  if (!cleanTicket || !isFirestoreAvailable || !db) return;
  try {
    const docRef = doc(db, "registrations", cleanTicket);
    const snap = await getDoc(docRef);
    if (!snap.exists()) return;
    const prev = Array.isArray(snap.data()?.activityLog) ? snap.data().activityLog : [];
    const nextEntry = {
      action: String(entry.action || "update"),
      label: String(entry.label || "Perubahan Akun"),
      detail: String(entry.detail || ""),
      actor: String(entry.actor || "System"),
      timestamp: entry.timestamp || new Date().toISOString()
    };
    await updateDoc(docRef, {
      activityLog: [nextEntry, ...prev].slice(0, 40),
      updatedAt: nextEntry.timestamp
    });
  } catch {
    // Abaikan jika log gagal ditulis agar alur utama tidak terganggu
  }
}

/**
 * QR CODE WIFI SIAP SCAN (WPA/WPA2) & GENERATOR KARTU WIFI PNG
 */
export function buildWifiQrString(ssid = "Ashtatic-AirPro", password = "") {
  const esc = (v) => String(v || "").replace(/([\\;,:"])/g, "\\$1");
  return password
    ? `WIFI:T:WPA;S:${esc(ssid)};P:${esc(password)};;`
    : `WIFI:T:nopass;S:${esc(ssid)};;`;
}

export function renderWifiQrToElement(container, ssid, password, size = 148) {
  if (!container || typeof window === "undefined" || typeof window.QRCode === "undefined") return false;
  container.innerHTML = "";
  new window.QRCode(container, {
    text: buildWifiQrString(ssid, password),
    width: size,
    height: size,
    colorDark: "#040814",
    colorLight: "#ffffff",
    correctLevel: window.QRCode.CorrectLevel.M
  });
  return true;
}

export function downloadWifiQrCardPng({ ssid = "Ashtatic-AirPro", password = "", subId = "" } = {}) {
  if (typeof document === "undefined" || typeof window.QRCode === "undefined") return false;
  const temp = document.createElement("div");
  temp.style.position = "fixed";
  temp.style.left = "-9999px";
  document.body.appendChild(temp);

  renderWifiQrToElement(temp, ssid, password, 260);
  const qrCanvas = temp.querySelector("canvas");
  const qrImg = temp.querySelector("img");

  const card = document.createElement("canvas");
  card.width = 560;
  card.height = 700;
  const ctx = card.getContext("2d");

  const drawCard = (qrSource) => {
    ctx.fillStyle = "#060b19";
    ctx.fillRect(0, 0, card.width, card.height);
    ctx.strokeStyle = "#00f0ff";
    ctx.lineWidth = 4;
    ctx.strokeRect(14, 14, card.width - 28, card.height - 28);

    ctx.fillStyle = "#00f0ff";
    ctx.font = "bold 24px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("ASHTATIC INTERNET SOLUTION", card.width / 2, 68);

    ctx.fillStyle = "#94a3b8";
    ctx.font = "15px sans-serif";
    ctx.fillText("Scan QR dengan Kamera HP untuk Terhubung WiFi", card.width / 2, 98);

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(130, 126, 300, 300);
    if (qrSource) {
      ctx.drawImage(qrSource, 150, 146, 260, 260);
    }

    ctx.fillStyle = "#0f172a";
    ctx.fillRect(46, 456, card.width - 92, 174);
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 2;
    ctx.strokeRect(46, 456, card.width - 92, 174);

    ctx.fillStyle = "#38bdf8";
    ctx.font = "bold 16px sans-serif";
    ctx.fillText("NAMA WIFI (SSID)", card.width / 2, 492);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 24px monospace";
    ctx.fillText(String(ssid || "Ashtatic-AirPro").slice(0, 28), card.width / 2, 524);

    ctx.fillStyle = "#fbbf24";
    ctx.font = "bold 16px sans-serif";
    ctx.fillText("KATA SANDI", card.width / 2, 566);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 22px monospace";
    ctx.fillText(String(password || "-").slice(0, 28), card.width / 2, 598);

    ctx.fillStyle = "#64748b";
    ctx.font = "13px monospace";
    ctx.fillText(subId ? `ID Pelanggan: ${subId}` : "Wifi AirPro • Koneksi Cepat Tanpa Batas", card.width / 2, 662);

    const a = document.createElement("a");
    a.href = card.toDataURL("image/png");
    a.download = `Kartu-WiFi-${String(ssid || "Ashtatic").replace(/[^a-zA-Z0-9_-]/g, "_")}.png`;
    a.click();
    temp.remove();
  };

  if (qrCanvas) {
    drawCard(qrCanvas);
  } else if (qrImg) {
    qrImg.onload = () => drawCard(qrImg);
    if (qrImg.complete) drawCard(qrImg);
  } else {
    temp.remove();
    return false;
  }
  return true;
}

/**
 * UNDUH KARTU MEMBER DIGITAL ASHTATIC (PNG HD) + QR REFERRAL / PORTAL
 */
export function downloadCustomerMemberCardPng({
  fullName = "Pelanggan Ashtatic",
  subId = "-",
  packageName = "Paket WiFi AirPro",
  packageSpeed = "150 Mbps",
  referralCode = "",
  activeSinceReadable = "",
  portalUrl = "https://ashtatic.netlify.app"
} = {}) {
  if (typeof document === "undefined" || typeof window.QRCode === "undefined") return false;
  const cleanOrigin = String(portalUrl || "https://ashtatic.netlify.app").replace(/\/+$/, "");
  const qrTarget = referralCode ? `${cleanOrigin}/?ref=${encodeURIComponent(referralCode)}` : `${cleanOrigin}/akun`;

  const temp = document.createElement("div");
  temp.style.position = "fixed";
  temp.style.left = "-9999px";
  document.body.appendChild(temp);

  try {
    temp.innerHTML = "";
    new window.QRCode(temp, {
      text: qrTarget,
      width: 190,
      height: 190,
      colorDark: "#040816",
      colorLight: "#ffffff",
      correctLevel: window.QRCode.CorrectLevel ? window.QRCode.CorrectLevel.M : 0
    });
  } catch {
    temp.remove();
    return false;
  }

  const qrCanvas = temp.querySelector("canvas");
  const qrImg = temp.querySelector("img");
  const card = document.createElement("canvas");
  card.width = 960;
  card.height = 560;
  const ctx = card.getContext("2d");

  const drawMemberCard = (qrSource) => {
    const bgGrad = ctx.createLinearGradient(0, 0, card.width, card.height);
    bgGrad.addColorStop(0, "#040816");
    bgGrad.addColorStop(0.55, "#0a1738");
    bgGrad.addColorStop(1, "#041b2d");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, card.width, card.height);

    // Border neon cyan + emerald
    ctx.strokeStyle = "#00f0ff";
    ctx.lineWidth = 4;
    ctx.strokeRect(18, 18, card.width - 36, card.height - 36);

    // Header
    ctx.textAlign = "left";
    ctx.fillStyle = "#00f0ff";
    ctx.font = "bold 28px sans-serif";
    ctx.fillText("ASHTATIC INTERNET SOLUTION", 52, 74);

    ctx.fillStyle = "#94a3b8";
    ctx.font = "16px sans-serif";
    ctx.fillText("KARTU MEMBER RESMI • WIFI AIRPRO TANPA KABEL", 52, 102);

    // Badge verified top-right inside card frame
    ctx.fillStyle = "rgba(16, 185, 129, 0.2)";
    ctx.fillRect(684, 48, 224, 40);
    ctx.strokeStyle = "#10b981";
    ctx.lineWidth = 2;
    ctx.strokeRect(684, 48, 224, 40);
    ctx.fillStyle = "#34d399";
    ctx.font = "bold 15px monospace";
    ctx.textAlign = "center";
    ctx.fillText("MEMBER AKTIF RESMI", 796, 74);

    // Divider line
    ctx.strokeStyle = "rgba(56, 189, 248, 0.25)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(52, 126);
    ctx.lineTo(card.width - 52, 126);
    ctx.stroke();

    // Customer details left column
    ctx.textAlign = "left";
    ctx.fillStyle = "#64748b";
    ctx.font = "bold 14px sans-serif";
    ctx.fillText("NAMA PELANGGAN", 52, 174);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 32px sans-serif";
    ctx.fillText(String(fullName || "Pelanggan").slice(0, 26), 52, 212);

    ctx.fillStyle = "#64748b";
    ctx.font = "bold 14px sans-serif";
    ctx.fillText("ID LANGGANAN", 52, 264);
    ctx.fillStyle = "#22d3ee";
    ctx.font = "bold 24px monospace";
    ctx.fillText(String(subId || "-"), 52, 296);

    ctx.fillStyle = "#64748b";
    ctx.font = "bold 14px sans-serif";
    ctx.fillText("PAKET LAYANAN", 52, 346);
    ctx.fillStyle = "#34d399";
    ctx.font = "bold 22px sans-serif";
    ctx.fillText(`${packageName} (${packageSpeed})`.slice(0, 34), 52, 378);

    // Referral pill box
    ctx.fillStyle = "rgba(6, 78, 59, 0.45)";
    ctx.fillRect(52, 412, 560, 86);
    ctx.strokeStyle = "rgba(16, 185, 129, 0.5)";
    ctx.lineWidth = 2;
    ctx.strokeRect(52, 412, 560, 86);
    ctx.fillStyle = "#6ee7b7";
    ctx.font = "bold 13px sans-serif";
    ctx.fillText("KODE UNDANGAN / REFERRAL (DISKON RP 20.000)", 70, 442);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 26px monospace";
    ctx.fillText(String(referralCode || subId), 70, 478);

    // QR Code right side
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(684, 166, 224, 224);
    if (qrSource) {
      ctx.drawImage(qrSource, 701, 183, 190, 190);
    }
    ctx.textAlign = "center";
    ctx.fillStyle = "#bae6fd";
    ctx.font = "bold 13px sans-serif";
    ctx.fillText("Scan QR untuk Daftar / Cek Akun", 796, 420);

    if (activeSinceReadable) {
      ctx.fillStyle = "#94a3b8";
      ctx.font = "13px monospace";
      ctx.fillText(`Aktif sejak: ${activeSinceReadable}`, 796, 448);
    }
    ctx.fillStyle = "#38bdf8";
    ctx.font = "bold 13px sans-serif";
    ctx.fillText("ashtatic.netlify.app", 796, 482);

    const a = document.createElement("a");
    a.href = card.toDataURL("image/png");
    a.download = `Kartu-Member-${String(subId || "Ashtatic").replace(/[^a-zA-Z0-9_-]/g, "_")}.png`;
    a.click();
    temp.remove();
  };

  if (qrCanvas) {
    drawMemberCard(qrCanvas);
  } else if (qrImg) {
    qrImg.onload = () => drawMemberCard(qrImg);
    if (qrImg.complete) drawMemberCard(qrImg);
  } else {
    temp.remove();
    return false;
  }
  return true;
}

/**
 * ADMIN: KIRIM EMAIL NOTIFIKASI UPDATE KE PELANGGAN (REQUEST WIFI / LAPORAN / UPGRADE)
 */
export async function notifyCustomerUpdateEmail(payload = {}, adminToken = "") {
  try {
    const res = await fetch("/api/notify/customer-update", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${adminToken}`
      },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    return { success: Boolean(res.ok && data.success), ...data };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

/**
 * Update Status Pendaftaran oleh Admin
 */
export async function updateRegistrationStatus(ticketId, newStatus, technician = "", notes = "", adminToken = "", visitOptions = {}) {
  let updated = false;
  const technicianVisitDate = String(visitOptions?.technicianVisitDate || "").trim();
  const technicianVisitSlot = String(visitOptions?.technicianVisitSlot || "").trim();
  const nowIso = new Date().toISOString();
  const normalizedNewStatus = String(newStatus || "").trim().toLowerCase();
  const isNowActive = normalizedNewStatus === "selesai" || normalizedNewStatus === "aktif";
  let resolvedActivatedAt = "";

  // 1. Update ke Server Backend
  try {
    const res = await fetch(`/api/admin/update-status/${ticketId}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${adminToken}`
      },
      body: JSON.stringify({ status: newStatus, technician, notes, technicianVisitDate, technicianVisitSlot })
    });
    const data = await res.json();
    if (data.success) {
      updated = true;
      if (data.data?.activatedAt) {
        resolvedActivatedAt = data.data.activatedAt;
      }
    }
  } catch (err) {
    console.warn("⚠️ Gagal update status di server:", err);
  }

  // 2. Update di Firestore
  if (isFirestoreAvailable && db) {
    try {
      const docRef = doc(db, "registrations", ticketId);
      const fsUpdate = {
        status: newStatus,
        technician: technician || "",
        notes: notes || "",
        technicianVisitDate,
        technicianVisitSlot,
        updatedAt: nowIso
      };
      if (isNowActive) {
        let existingActivatedAt = resolvedActivatedAt;
        if (!existingActivatedAt) {
          try {
            const snap = await getDoc(docRef);
            if (snap.exists()) {
              existingActivatedAt = snap.data()?.activatedAt || snap.data()?.completedAt || "";
            }
          } catch {}
        }
        const activeTs = existingActivatedAt || nowIso;
        fsUpdate.activatedAt = activeTs;
        fsUpdate.completedAt = activeTs;
      }
      await updateDoc(docRef, fsUpdate);
      updated = true;
    } catch (fsErr) {
      console.warn("⚠️ Gagal update status di Firestore:", fsErr);
    }
  }

  if (updated) {
    const visitTxt = technicianVisitDate ? ` • Jadwal: ${technicianVisitDate}${technicianVisitSlot ? ` (${technicianVisitSlot})` : ""}` : "";
    appendCustomerActivityLog(ticketId, {
      action: "status_update",
      label: `Status Layanan: ${newStatus}`,
      detail: `${notes ? notes : ""}${technician ? ` (Teknisi: ${technician})` : ""}${visitTxt}`.trim(),
      actor: "Admin",
      timestamp: nowIso
    });
  }

  return updated;
}

/**
 * HAPUS DATA REGISTRASI SECARA PERMANEN
 * Menghapus dokumen dari Cloud Firestore dan menghapus data dari Server Backend Node.js
 */
export async function deleteRegistrationPermanently(ticketId, adminToken = "") {
  let deletedServer = false;
  let deletedFirestore = false;

  // 1. Hapus permanen dari Server Node.js (data/registrations.json)
  try {
    const res = await fetch(`/api/admin/delete/${ticketId}`, {
      method: "DELETE",
      headers: { "Authorization": `Bearer ${adminToken}` }
    });
    const data = await res.json();
    if (data.success) {
      deletedServer = true;
      console.log(`[PERMANENT DELETE] Tiket ${ticketId} terhapus permanen dari server.`);
    }
  } catch (err) {
    console.error("Gagal hapus dari server:", err);
  }

  // 2. Hapus permanen dari Cloud Firestore Database
  if (isFirestoreAvailable && db) {
    try {
      const docRef = doc(db, "registrations", ticketId);
      await deleteDoc(docRef);
      deletedFirestore = true;
      console.log(`[PERMANENT DELETE] Dokumen ${ticketId} terhapus permanen dari Firebase Firestore.`);
    } catch (fsErr) {
      console.warn("⚠️ Gagal hapus dari Firestore (mungkin rules/koleksi belum aktif):", fsErr.message);
    }
  }

  return { success: deletedServer || deletedFirestore, deletedServer, deletedFirestore };
}

/**
 * SIMPAN PENGATURAN NAMA WIFI (SSID) & PASSWORD OLEH USER
 * Menyimpan ke Firebase Firestore & Sinkronisasi ke Server Node.js
 */
export async function saveWifiConfiguration(ticketId, wifiSSID, wifiPassword) {
  let savedFirestore = false;
  let savedServer = false;

  // 1. Simpan ke Firebase Firestore
  if (isFirestoreAvailable && db) {
    try {
      const docRef = doc(db, "registrations", ticketId);
      await updateDoc(docRef, {
        wifiSSID: wifiSSID.trim(),
        wifiPassword: wifiPassword,
        wifiConfiguredAt: new Date().toISOString()
      });
      savedFirestore = true;
      console.log(`✅ SSID & Password WiFi tersimpan di Firestore untuk tiket: ${ticketId}`);
    } catch (fsErr) {
      console.warn("⚠️ Gagal simpan WiFi ke Firestore:", fsErr.message);
    }
  }

  // 2. Simpan ke Server Backend Node.js
  try {
    const res = await fetch(`/api/tracking/wifi-config/${ticketId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ wifiSSID, wifiPassword })
    });
    const resData = await res.json();
    if (resData.success) {
      savedServer = true;
      console.log(`✅ SSID & Password WiFi tersinkron ke Server: ${ticketId}`);
    }
  } catch (err) {
    console.warn("⚠️ Gagal sinkron WiFi ke server:", err);
  }

  if (savedFirestore || savedServer) {
    appendCustomerActivityLog(ticketId, {
      action: "wifi_config",
      label: "Pengaturan WiFi Diperbarui Pelanggan",
      detail: `SSID baru: ${wifiSSID.trim()}`,
      actor: "Pelanggan"
    });
  }

  return {
    success: savedFirestore || savedServer,
    savedFirestore,
    savedServer
  };
}

/**
 * AMBIL PENGGUNA & PERANGKAT WIFI BERDASARKAN ID LANGGANAN / NOMOR TIKET
 */
export async function getWifiDevicesBySubscription(queryId) {
  const clean = (queryId || "").trim().toUpperCase();
  if (!clean) return { success: false, message: "ID Langganan tidak boleh kosong." };

  // 1. Cek langsung ke Firebase Firestore
  if (isFirestoreAvailable && db) {
    try {
      // Coba jika query adalah Ticket ID (Doc ID)
      const docRef = doc(db, "registrations", clean);
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        const item = snap.data();
        if (!item.subscriptionId) item.subscriptionId = `ASH-SUB-${item.ticketId.replace(/[^0-9]/g, '')}`;
        return { success: true, registration: item, source: "firestore" };
      }

      // Coba query berdasarkan field subscriptionId
      const regCol = collection(db, "registrations");
      const qSub = query(regCol, where("subscriptionId", "==", clean));
      const qSnap = await getDocs(qSub);
      if (!qSnap.empty) {
        return { success: true, registration: qSnap.docs[0].data(), source: "firestore" };
      }

      // Coba scan collection jika formatnya variasi (misal tiket tanpa prefix atau subId)
      const allDocs = await getDocs(regCol);
      for (const d of allDocs.docs) {
        const data = d.data();
        const tId = (data.ticketId || "").toUpperCase();
        const sId = (data.subscriptionId || `ASH-SUB-${tId.replace(/[^0-9]/g, '')}`).toUpperCase();
        if (tId === clean || sId === clean || (clean.length >= 4 && (sId.includes(clean) || tId.includes(clean)))) {
          if (!data.subscriptionId) data.subscriptionId = sId;
          return { success: true, registration: data, source: "firestore" };
        }
      }
    } catch (fsErr) {
      console.warn("⚠️ Firestore WiFi fetch error, fallback to API:", fsErr.message);
    }
  }

  // 2. Fallback ke API Server Node.js
  try {
    const res = await fetch(`/api/wifi/devices/${encodeURIComponent(clean)}`);
    const data = await res.json();
    if (data.success && data.registration) {
      return { success: true, registration: data.registration, source: "server" };
    }
    return { success: false, message: data.message || "Data tidak ditemukan." };
  } catch (err) {
    console.warn("⚠️ Server WiFi fetch error:", err);
  }

  return { success: false, message: "ID Langganan atau Nomor Tiket tidak ditemukan." };
}

/**
 * SIMPAN DAFTAR PENGGUNA WIFI OLEH ADMIN
 */
export async function saveWifiDevices(ticketId, wifiDevices, adminToken = "") {
  let savedFirestore = false;
  let savedServer = false;

  // 1. Simpan ke Firestore
  if (isFirestoreAvailable && db) {
    try {
      const docRef = doc(db, "registrations", ticketId);
      await updateDoc(docRef, {
        wifiDevices: wifiDevices,
        updatedAt: new Date().toISOString()
      });
      savedFirestore = true;
      console.log(`✅ ${wifiDevices.length} Perangkat WiFi berhasil disimpan di Firestore: ${ticketId}`);
    } catch (fsErr) {
      console.warn("⚠️ Gagal simpan wifiDevices ke Firestore:", fsErr.message);
    }
  }

  // 2. Simpan ke Server Node.js
  try {
    const res = await fetch(`/api/admin/wifi-devices/${encodeURIComponent(ticketId)}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${adminToken}`
      },
      body: JSON.stringify({ wifiDevices })
    });
    const data = await res.json();
    if (data.success) {
      savedServer = true;
      console.log(`✅ ${wifiDevices.length} Perangkat WiFi berhasil disinkronkan ke server: ${ticketId}`);
    }
  } catch (err) {
    console.warn("⚠️ Gagal sinkron wifiDevices ke server:", err);
  }

  if (savedFirestore || savedServer) {
    appendCustomerActivityLog(ticketId, {
      action: "wifi_devices_sync",
      label: "Daftar Perangkat WiFi Diperbarui",
      detail: `${Array.isArray(wifiDevices) ? wifiDevices.length : 0} perangkat tersimpan`,
      actor: adminToken ? "Admin" : "Pelanggan"
    });
  }

  return {
    success: savedFirestore || savedServer,
    savedFirestore,
    savedServer
  };
}

/**
 * GANTI NAMA WIFI & SANDI OLEH PELANGGAN
 */
export async function updateWifiCredentials(queryId, wifiSSID, wifiPassword) {
  let savedFirestore = false;
  let savedServer = false;

  // 1. Simpan ke Server
  try {
    const res = await fetch("/api/wifi/update-credentials", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: queryId, wifiSSID, wifiPassword })
    });
    const data = await res.json();
    if (data.success) {
      savedServer = true;
    }
  } catch (err) {
    console.warn("⚠️ Gagal update wifi credentials ke server:", err);
  }

  // 2. Simpan ke Firestore jika ada ticketId
  if (isFirestoreAvailable && db) {
    try {
      // Cari dokumen yang cocok
      const clean = (queryId || "").toUpperCase();
      let targetTicket = clean;
      
      const docRef = doc(db, "registrations", targetTicket);
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        await updateDoc(docRef, {
          wifiSSID: wifiSSID.trim(),
          wifiPassword: wifiPassword,
          wifiConfiguredAt: new Date().toISOString()
        });
        savedFirestore = true;
      } else {
        // Query by subscriptionId
        const regCol = collection(db, "registrations");
        const qSub = query(regCol, where("subscriptionId", "==", clean));
        const qSnap = await getDocs(qSub);
        if (!qSnap.empty) {
          await updateDoc(doc(db, "registrations", qSnap.docs[0].id), {
            wifiSSID: wifiSSID.trim(),
            wifiPassword: wifiPassword,
            wifiConfiguredAt: new Date().toISOString()
          });
          savedFirestore = true;
        }
      }
    } catch (fsErr) {
      console.warn("⚠️ Gagal simpan WiFi credentials ke Firestore:", fsErr.message);
    }
  }

  if (savedFirestore || savedServer) {
    appendCustomerActivityLog(queryId, {
      action: "wifi_config",
      label: "SSID & Sandi WiFi Diperbarui",
      detail: `SSID baru: ${wifiSSID.trim()}`,
      actor: "Pelanggan"
    });
  }

  return { success: savedFirestore || savedServer };
}

// ========================================================
// FITUR LAPOR GANGGUAN JARINGAN (CUSTOMER SUPPORT TICKETING)
// ========================================================

/**
 * KIRIM LAPORAN KENDALA JARINGAN OLEH PELANGGAN
 */
export async function submitNetworkReport(reportData) {
  const yy = new Date().getFullYear().toString().slice(-2);
  const mm = (new Date().getMonth() + 1).toString().padStart(2, "0");
  const rand = Math.floor(1000 + Math.random() * 9000);
  const reportId = reportData.reportId || `ASH-LPR-${yy}${mm}-${rand}`;

  const payload = {
    reportId,
    subscriptionId: reportData.subscriptionId || "-",
    ticketId: reportData.ticketId || "-",
    customerName: reportData.customerName || "Pelanggan Ashtatic",
    phone: reportData.phone || "-",
    category: reportData.category || "lainnya",
    categoryLabel: reportData.categoryLabel || "Kendala Jaringan",
    description: reportData.description || "Tidak ada deskripsi tambahan",
    urgency: reportData.urgency || "sedang",
    status: "menunggu", // menunggu | proses | selesai
    technician: "",
    adminNotes: "",
    customSSID: reportData.customSSID || "",
    customPassword: reportData.customPassword || "",
    speedTestResult: reportData.speedTestResult || null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  let savedFirestore = false;
  let savedServer = false;

  // 1. Simpan ke Firestore
  if (isFirestoreAvailable && db) {
    try {
      const docRef = doc(db, "network_reports", reportId);
      await setDoc(docRef, payload);
      savedFirestore = true;
      console.log(`✅ Laporan kendala tersimpan di Firestore: ${reportId}`);
    } catch (fsErr) {
      console.warn("⚠️ Gagal simpan laporan ke Firestore:", fsErr.message);
    }
  }

  // 2. Simpan ke Server Backend
  try {
    const res = await fetch("/api/reports/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (data.success) {
      savedServer = true;
      console.log(`✅ Laporan kendala tersinkron ke Server: ${reportId}`);
    }
  } catch (err) {
    console.warn("⚠️ Gagal sinkron laporan ke server:", err);
  }

  // 3. Fallback notifikasi email di hosting cloud (Netlify)
  if (!savedServer && savedFirestore) {
    try {
      await fetch("/api/notify/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
    } catch {}
  }

  return {
    success: savedFirestore || savedServer,
    reportId,
    data: payload
  };
}

/**
 * AMBIL RIWAYAT LAPORAN BERDASARKAN ID LANGGANAN / NOMOR TIKET / NO LAPORAN
 */
export async function getReportsBySubscription(queryStr) {
  const clean = (queryStr || "").trim().toUpperCase();
  if (!clean) return { success: true, data: [] };

  const results = [];
  const seenIds = new Set();

  // 1. Ambil dari Firestore
  if (isFirestoreAvailable && db) {
    try {
      // Coba jika query adalah Report ID
      const directRef = doc(db, "network_reports", clean);
      const directSnap = await getDoc(directRef);
      if (directSnap.exists()) {
        const item = directSnap.data();
        results.push(item);
        seenIds.add(item.reportId);
      }

      // Query berdasarkan subscriptionId
      const repCol = collection(db, "network_reports");
      const qSub = query(repCol, where("subscriptionId", "==", clean));
      const qSubSnap = await getDocs(qSub);
      qSubSnap.forEach(d => {
        const item = d.data();
        if (!seenIds.has(item.reportId)) {
          results.push(item);
          seenIds.add(item.reportId);
        }
      });

      // Query berdasarkan ticketId
      const qTick = query(repCol, where("ticketId", "==", clean));
      const qTickSnap = await getDocs(qTick);
      qTickSnap.forEach(d => {
        const item = d.data();
        if (!seenIds.has(item.reportId)) {
          results.push(item);
          seenIds.add(item.reportId);
        }
      });

      // Jika belum ada hasil, scan semua koleksi (untuk pencocokan partial atau phone)
      if (results.length === 0) {
        const allSnap = await getDocs(repCol);
        allSnap.forEach(d => {
          const item = d.data();
          const repId = (item.reportId || "").toUpperCase();
          const subId = (item.subscriptionId || "").toUpperCase();
          const tId = (item.ticketId || "").toUpperCase();
          const ph = (item.phone || "").replace(/[^0-9]/g, "");
          const cleanQ = clean.replace(/[^0-9]/g, "");

          if (
            repId.includes(clean) ||
            subId.includes(clean) ||
            tId.includes(clean) ||
            (cleanQ.length >= 8 && ph.includes(cleanQ))
          ) {
            if (!seenIds.has(item.reportId)) {
              results.push(item);
              seenIds.add(item.reportId);
            }
          }
        });
      }
    } catch (fsErr) {
      console.warn("⚠️ Gagal mengambil laporan dari Firestore:", fsErr.message);
    }
  }

  // 2. Fallback / Tambahan dari Server API
  try {
    const res = await fetch(`/api/reports/${encodeURIComponent(clean)}`);
    const sData = await res.json();
    if (sData.success && Array.isArray(sData.data)) {
      sData.data.forEach(item => {
        if (!seenIds.has(item.reportId)) {
          results.push(item);
          seenIds.add(item.reportId);
        }
      });
    }
  } catch (err) {
    console.warn("⚠️ Gagal ambil laporan dari server:", err);
  }

  // Urutkan laporan dari yang paling baru
  results.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

  return {
    success: true,
    data: results
  };
}

/**
 * ADMIN: AMBIL SEMUA LAPORAN GANGGUAN
 */
export async function getAdminNetworkReports(adminToken = "") {
  const reports = [];
  const seenIds = new Set();

  // 1. Coba Firestore
  if (isFirestoreAvailable && db) {
    try {
      const repCol = collection(db, "network_reports");
      const snap = await getDocs(repCol);
      snap.forEach(d => {
        const item = d.data();
        reports.push(item);
        seenIds.add(item.reportId);
      });
      console.log(`✅ Loaded ${reports.length} laporan dari Firestore.`);
    } catch (fsErr) {
      console.warn("⚠️ Gagal ambil laporan admin dari Firestore:", fsErr.message);
    }
  }

  // 2. Ambil dari API Server
  try {
    const res = await fetch("/api/admin/reports", {
      headers: { "Authorization": `Bearer ${adminToken}` }
    });
    const sData = await res.json();
    if (sData.success && Array.isArray(sData.data)) {
      sData.data.forEach(item => {
        if (!seenIds.has(item.reportId)) {
          reports.push(item);
          seenIds.add(item.reportId);
        }
      });
    }
  } catch (err) {
    console.warn("⚠️ Gagal ambil laporan admin dari server:", err);
  }

  // Urutkan dari yang terbaru
  reports.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  return { success: true, data: reports };
}

async function findCustomerRegistrationDoc(report = {}) {
  if (!isFirestoreAvailable || !db) return null;
  const regCol = collection(db, "registrations");
  const tId = String(report.ticketId || "").trim().toUpperCase();
  if (tId && tId !== "-") {
    const directRef = doc(db, "registrations", tId);
    const directSnap = await getDoc(directRef);
    if (directSnap.exists()) return { id: directSnap.id, data: directSnap.data() };
  }

  const subId = String(report.subscriptionId || "").trim().toUpperCase();
  if (subId && subId !== "-") {
    const qSub = query(regCol, where("subscriptionId", "==", subId));
    const qSubSnap = await getDocs(qSub);
    if (!qSubSnap.empty) return { id: qSubSnap.docs[0].id, data: qSubSnap.docs[0].data() };
  }

  const repPhone = normalizePhone(report.phone || "");
  if (subId !== "" && subId !== "-" || repPhone.length >= 9) {
    const allSnap = await getDocs(regCol);
    for (const d of allSnap.docs) {
      const data = d.data();
      const docSub = String(data.subscriptionId || `ASH-SUB-${String(d.id).replace(/[^0-9]/g, "")}`).trim().toUpperCase();
      if ((subId && subId !== "-" && docSub === subId) || (repPhone.length >= 9 && normalizePhone(data.phone || "") === repPhone)) {
        return { id: d.id, data };
      }
    }
  }
  return null;
}

/**
 * ADMIN: UPDATE STATUS LAPORAN (Menunggu -> Proses -> Selesai)
 * Jika laporan adalah permintaan ganti WiFi dan disetujui (selesai / applyWifiChange),
 * otomatis perbarui Nama WiFi (SSID) & Kata Sandi di profil pelanggan.
 */
export async function updateReportStatus(reportId, status, technician = "", adminNotes = "", adminToken = "", options = {}) {
  let updatedFirestore = false;
  let updatedServer = false;
  let wifiUpdated = false;
  let updatedCustomer = null;

  const nowIso = new Date().toISOString();
  const { reportItem = null, applyWifiChange = undefined, technicianVisitDate = "", technicianVisitSlot = "" } = options || {};

  let reportData = reportItem ? { ...reportItem } : null;
  if (!reportData && isFirestoreAvailable && db) {
    try {
      const repSnap = await getDoc(doc(db, "network_reports", reportId));
      if (repSnap.exists()) reportData = repSnap.data();
    } catch {
      // Lanjut ke update status standar
    }
  }

  const reqSSID = String(reportData?.customSSID || "").trim();
  const reqPass = String(reportData?.customPassword || "");
  const hasWifiPayload = Boolean(reqSSID || reqPass);
  const shouldApplyWifi = hasWifiPayload && (
    applyWifiChange === true ||
    (status === "selesai" && applyWifiChange !== false && !reportData?.wifiApplied)
  );

  if (shouldApplyWifi) {
    if (reqSSID && reqSSID.length < 3) {
      return { success: false, message: "Nama WiFi (SSID) baru minimal 3 karakter." };
    }
    if (reqPass && reqPass.length < 8) {
      return { success: false, message: "Kata sandi WiFi baru minimal 8 karakter." };
    }
  }

  const updatePayload = {
    status,
    technician,
    adminNotes,
    technicianVisitDate: String(technicianVisitDate || "").trim(),
    technicianVisitSlot: String(technicianVisitSlot || "").trim(),
    updatedAt: nowIso
  };

  // 1. Firestore (update profil WiFi pelanggan dulu jika disetujui, lalu status laporan)
  if (isFirestoreAvailable && db) {
    try {
      if (shouldApplyWifi && reportData) {
        const custDoc = await findCustomerRegistrationDoc(reportData);
        if (custDoc) {
          const nextSSID = reqSSID || custDoc.data.wifiSSID || "Ashtatic-AirPro";
          const nextPass = reqPass || custDoc.data.wifiPassword || "ashtatic2026";
          const wifiFields = {
            wifiSSID: nextSSID,
            wifiPassword: nextPass,
            wifiConfiguredAt: nowIso,
            updatedAt: nowIso
          };
          await updateDoc(doc(db, "registrations", custDoc.id), wifiFields);
          updatedCustomer = { ...custDoc.data, ticketId: custDoc.id, ...wifiFields };
          wifiUpdated = true;
          updatePayload.wifiApplied = true;
          updatePayload.wifiAppliedAt = nowIso;
          updatePayload.appliedWifiSSID = nextSSID;
          appendCustomerActivityLog(custDoc.id, {
            action: "wifi_approved",
            label: "Request Ganti WiFi Disetujui Admin",
            detail: `SSID baru: ${nextSSID}`,
            actor: technician || "Admin",
            timestamp: nowIso
          });
        }
      }

      const docRef = doc(db, "network_reports", reportId);
      await updateDoc(docRef, updatePayload);
      updatedFirestore = true;
    } catch (fsErr) {
      console.warn("⚠️ Gagal update status laporan di Firestore:", fsErr.message);
    }
  }

  // 2. Server API
  try {
    const res = await fetch(`/api/admin/reports/${encodeURIComponent(reportId)}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${adminToken}`
      },
      body: JSON.stringify({
        ...updatePayload,
        applyWifiChange: shouldApplyWifi ? true : applyWifiChange
      })
    });
    const sData = await res.json();
    if (sData.success) {
      updatedServer = true;
      if (sData.updatedCustomer) {
        wifiUpdated = true;
        updatedCustomer = updatedCustomer || sData.updatedCustomer;
      }
    }
  } catch (err) {
    console.warn("⚠️ Gagal update status laporan di server:", err);
  }

  const finalSuccess = updatedFirestore || updatedServer;
  if (finalSuccess && (wifiUpdated || status === "proses" || status === "selesai")) {
    notifyCustomerUpdateEmail({
      type: "report_status",
      toEmail: updatedCustomer?.email || reportData?.email || "",
      customerName: updatedCustomer?.fullName || reportData?.customerName || "Pelanggan",
      reportId,
      subscriptionId: updatedCustomer?.subscriptionId || reportData?.subscriptionId || reportData?.ticketId || "-",
      categoryLabel: reportData?.categoryLabel || reportData?.category || "Layanan WiFi",
      status,
      technician,
      adminNotes,
      wifiUpdated,
      appliedWifiSSID: updatedCustomer?.wifiSSID || updatePayload.appliedWifiSSID || "",
      appliedWifiPassword: updatedCustomer?.wifiPassword || "",
      technicianVisitDate: updatePayload.technicianVisitDate,
      technicianVisitSlot: updatePayload.technicianVisitSlot
    }, adminToken).catch(() => {});
  }

  return {
    success: finalSuccess,
    wifiUpdated,
    updatedCustomer,
    appliedFields: updatePayload
  };
}

/**
 * PELANGGAN: BERI RATING & ULASAN TEKNISI SETELAH LAPORAN SELESAI
 */
export async function submitReportRating(reportId, rating, feedback = "") {
  const cleanRating = Math.min(5, Math.max(1, Math.round(Number(rating) || 0)));
  const cleanFeedback = String(feedback || "").trim().slice(0, 400);
  const nowIso = new Date().toISOString();
  let fsOk = false;
  let srvOk = false;

  if (isFirestoreAvailable && db && reportId) {
    try {
      await updateDoc(doc(db, "network_reports", reportId), {
        customerRating: cleanRating,
        customerFeedback: cleanFeedback,
        ratedAt: nowIso,
        updatedAt: nowIso
      });
      fsOk = true;
    } catch (fsErr) {
      console.warn("⚠️ Gagal simpan rating laporan Firestore:", fsErr.message);
    }
  }

  try {
    const res = await fetch(`/api/reports/${encodeURIComponent(reportId)}/rate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rating: cleanRating, feedback: cleanFeedback })
    });
    const data = await res.json();
    if (res.ok && data.success) srvOk = true;
  } catch (err) {
    console.warn("⚠️ Gagal simpan rating laporan server:", err);
  }

  return {
    success: fsOk || srvOk,
    customerRating: cleanRating,
    customerFeedback: cleanFeedback,
    ratedAt: nowIso
  };
}

/**
 * ADMIN: HAPUS LAPORAN PERMANEN
 */
export async function deleteReportPermanently(reportId, adminToken = "") {
  let deletedFirestore = false;
  let deletedServer = false;

  // 1. Firestore
  if (isFirestoreAvailable && db) {
    try {
      const docRef = doc(db, "network_reports", reportId);
      await deleteDoc(docRef);
      deletedFirestore = true;
    } catch (fsErr) {
      console.warn("⚠️ Gagal hapus laporan di Firestore:", fsErr.message);
    }
  }

  // 2. Server
  try {
    const res = await fetch(`/api/admin/reports/${encodeURIComponent(reportId)}`, {
      method: "DELETE",
      headers: { "Authorization": `Bearer ${adminToken}` }
    });
    const sData = await res.json();
    if (sData.success) deletedServer = true;
  } catch (err) {
    console.warn("⚠️ Gagal hapus laporan di server:", err);
  }

  return { success: deletedFirestore || deletedServer };
}

/**
 * CEK APAKAH STATUS PELANGGAN SUDAH AKTIF BERLANGGANAN (SELESAI / AKTIF)
 */
export function isSubscriptionStatusActive(status) {
  const st = String(status || "").trim().toLowerCase();
  return st === "selesai" || st === "aktif";
}

/**
 * AMBIL TIMESTAMP MULAI BERLANGGANAN (BERBEDA DARI WAKTU REGISTRASI)
 * Memprioritaskan waktu aktivasi/pemasangan selesai sebelum fallback data lama.
 */
export function getSubscriptionStartInput(recordOrDate) {
  if (!recordOrDate) return null;
  const isPlainRecord =
    typeof recordOrDate === "object" &&
    !(recordOrDate instanceof Date) &&
    typeof recordOrDate.toDate !== "function" &&
    recordOrDate.seconds === undefined &&
    ("status" in recordOrDate || "ticketId" in recordOrDate || "createdAt" in recordOrDate || "activatedAt" in recordOrDate || "completedAt" in recordOrDate);
  if (!isPlainRecord) return recordOrDate;
  return (
    recordOrDate.activatedAt ||
    recordOrDate.installedAt ||
    recordOrDate.completedAt ||
    recordOrDate.subscriptionStartedAt ||
    recordOrDate.updatedAt ||
    recordOrDate.createdAt ||
    null
  );
}

/**
 * KALKULASI DURASI BERLANGGANAN SECARA REAL TIME
 * Format: "Baru X Hari" atau "X Bulan Y Hari" dengan jam/menit jika hari ini.
 * Jika menerima objek data pelanggan yang statusnya belum "selesai"/"aktif",
 * durasi dikembalikan kosong ("-") agar terpisah dari waktu registrasi.
 */
export function calculateSubscriptionDuration(dateInputOrRecord, ticketIdFallback = "") {
  let startDate = null;
  let resolvedTicketId = ticketIdFallback;
  let dateInput = dateInputOrRecord;

  const isPlainRecord =
    dateInputOrRecord &&
    typeof dateInputOrRecord === "object" &&
    !(dateInputOrRecord instanceof Date) &&
    typeof dateInputOrRecord.toDate !== "function" &&
    dateInputOrRecord.seconds === undefined &&
    ("status" in dateInputOrRecord || "ticketId" in dateInputOrRecord || "createdAt" in dateInputOrRecord || "activatedAt" in dateInputOrRecord || "completedAt" in dateInputOrRecord);

  if (isPlainRecord) {
    if (!resolvedTicketId && dateInputOrRecord.ticketId) {
      resolvedTicketId = dateInputOrRecord.ticketId;
    }
    if ("status" in dateInputOrRecord && !isSubscriptionStatusActive(dateInputOrRecord.status)) {
      return {
        isActive: false,
        label: "-",
        badge: "Belum Aktif",
        days: 0,
        hours: 0,
        minutes: 0,
        seconds: 0,
        startReadable: "-",
        fullText: "Belum Aktif (Menunggu instalasi selesai)"
      };
    }
    dateInput = getSubscriptionStartInput(dateInputOrRecord);
  }

  if (dateInput) {
    if (typeof dateInput.toDate === "function") {
      startDate = dateInput.toDate();
    } else if (dateInput.seconds) {
      startDate = new Date(dateInput.seconds * 1000);
    } else if (typeof dateInput === "string" || typeof dateInput === "number") {
      const parsed = new Date(dateInput);
      if (!isNaN(parsed.getTime())) startDate = parsed;
    } else if (dateInput instanceof Date && !isNaN(dateInput.getTime())) {
      startDate = dateInput;
    }
  }

  // Fallback dari Ticket ID (misal: ASH-2611-1024 -> Nov 2026) jika tanggal tidak valid
  if (!startDate && resolvedTicketId) {
    const m = String(resolvedTicketId).match(/ASH-(?:SUB-)?([0-9]{2})([0-9]{2})/i);
    if (m) {
      const yy = parseInt("20" + m[1], 10);
      const mm = parseInt(m[2], 10) - 1;
      startDate = new Date(yy, mm, 1);
    }
  }

  if (!startDate) {
    return {
      isActive: true,
      label: "Baru Aktif",
      badge: "Baru Aktif",
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      startReadable: "-",
      fullText: "Status Aktif (Baru Berlangganan)"
    };
  }

  const now = new Date();
  const diffMs = Math.max(0, now.getTime() - startDate.getTime());
  const diffSeconds = Math.floor(diffMs / 1000);
  const diffMinutes = Math.floor(diffSeconds / 60);
  const diffHours = Math.floor(diffMinutes / 60);
  const diffDays = Math.floor(diffHours / 24);

  const startReadable = startDate.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });

  let label = "";
  let badge = "";

  if (diffDays === 0) {
    if (diffHours < 1) {
      label = diffMinutes <= 1 ? "Baru Saja Aktif (< 1 Menit)" : `Baru ${diffMinutes} Menit`;
      badge = `Baru ${diffMinutes} Menit`;
    } else {
      label = `Baru Hari Ini (${diffHours} Jam)`;
      badge = `Baru ${diffHours} Jam`;
    }
  } else if (diffDays === 1) {
    label = "Baru 1 Hari";
    badge = "1 Hari";
  } else if (diffDays < 30) {
    label = `Baru ${diffDays} Hari`;
    badge = `${diffDays} Hari`;
  } else {
    const months = Math.floor(diffDays / 30);
    const remDays = diffDays % 30;
    if (months < 12) {
      label = remDays > 0 ? `${months} Bulan ${remDays} Hari` : `${months} Bulan`;
      badge = `${diffDays} Hari`;
    } else {
      const years = Math.floor(diffDays / 365);
      const remMonths = Math.floor((diffDays % 365) / 30);
      label = remMonths > 0 ? `${years} Tahun ${remMonths} Bulan` : `${years} Tahun`;
      badge = `${diffDays} Hari`;
    }
  }

  return {
    isActive: true,
    label,          // Contoh: "Baru 10 Hari", "Baru Hari Ini (2 Jam)"
    badge,          // Contoh: "10 Hari", "Baru 2 Jam"
    days: diffDays,
    hours: diffHours,
    minutes: diffMinutes,
    seconds: diffSeconds,
    startReadable,  // Contoh: "20 Nov 2026"
    fullText: `${label} (Sejak ${startReadable})`
  };
}

// ============================================================================
// FITUR AKUN PELANGGAN, TAGIHAN BULANAN, DENDA TGL 15 & TRANSAKSI QRIS BORDERPAY
// ============================================================================

export const LATE_FEE_AMOUNT = 5000;
export const DUE_DAY_OF_MONTH = 15;
export const ISOLATION_DAY_OF_MONTH = 27;
export const MAX_LATE_FEE_DAYS_BEFORE_ISOLATION = ISOLATION_DAY_OF_MONTH - DUE_DAY_OF_MONTH; // 12 hari (Rp 60.000 maks)
export const QRIS_ACTIVE_START_MONTH = "2027-03";
export const QRIS_ACTIVE_START_DATE = new Date(2027, 2, 1, 0, 0, 0, 0); // 1 Maret 2027

/**
 * Hitung denda harian keterlambatan: jatuh tempo tgl 15, mulai tgl 16 (+Rp 5.000/hari),
 * dan berhenti pada tgl 27 (otomatis terisolir jika belum bayar).
 */
export function calculateDailyLateFee(dueYear, dueMonthIdx, now = new Date()) {
  const dueDayUtc = Date.UTC(dueYear, dueMonthIdx, DUE_DAY_OF_MONTH);
  const nowDayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((nowDayUtc - dueDayUtc) / (1000 * 60 * 60 * 24));
  const rawDaysOverdue = Math.max(0, diffDays);
  const daysOverdue = Math.min(rawDaysOverdue, MAX_LATE_FEE_DAYS_BEFORE_ISOLATION);
  const daysRemaining = diffDays >= 0 ? 0 : Math.abs(diffDays);
  const shouldAutoIsolate = rawDaysOverdue >= MAX_LATE_FEE_DAYS_BEFORE_ISOLATION;
  return {
    daysOverdue,
    rawDaysOverdue,
    daysRemaining,
    isLate: daysOverdue > 0,
    isLateFeeCapped: shouldAutoIsolate,
    shouldAutoIsolate,
    lateFee: daysOverdue * LATE_FEE_AMOUNT
  };
}

/**
 * Cek apakah fitur pembayaran QRIS sudah dibuka (Mulai aktif Maret 2027)
 */
export function getQrisActivationStatus(now = new Date()) {
  const isActive = now.getTime() >= QRIS_ACTIVE_START_DATE.getTime();
  const daysUntilActive = isActive
    ? 0
    : Math.max(1, Math.ceil((QRIS_ACTIVE_START_DATE.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));

  return {
    isActive,
    activeMonth: QRIS_ACTIVE_START_MONTH,
    activeMonthLabel: "Maret 2027",
    activeDateReadable: "1 Maret 2027",
    daysUntilActive
  };
}

/**
 * Normalisasi nomor telepon Indonesia agar 08xx, 628xx, +628xx bisa cocok
 */
export function normalizePhone(phone) {
  let digits = String(phone || "").replace(/[^0-9]/g, "");
  if (!digits) return "";
  if (digits.startsWith("62")) {
    digits = "0" + digits.slice(2);
  } else if (digits.startsWith("8")) {
    digits = "0" + digits;
  }
  return digits;
}

/**
 * Login Pelanggan menggunakan Nomor Telepon yang terdaftar di Firebase / Server
 */
export async function loginCustomerByPhone(phoneInput) {
  const normTarget = normalizePhone(phoneInput);
  if (!normTarget || normTarget.length < 9) {
    return {
      success: false,
      message: "Masukkan nomor telepon/WhatsApp yang valid (minimal 9 digit)."
    };
  }

  let matchedAccounts = [];

  // 1. Cek langsung ke Firebase Firestore (Prioritas Utama)
  if (isFirestoreAvailable && db) {
    try {
      const regCol = collection(db, "registrations");
      const allSnap = await getDocs(regCol);
      allSnap.forEach(d => {
        const item = d.data();
        if (
          normalizePhone(item.phone) === normTarget ||
          (item.backupPhone && normalizePhone(item.backupPhone) === normTarget)
        ) {
          if (!item.subscriptionId && item.ticketId) {
            item.subscriptionId = `ASH-SUB-${item.ticketId.replace(/[^0-9]/g, "")}`;
          }
          matchedAccounts.push(item);
        }
      });
    } catch (fsErr) {
      console.warn("⚠️ Firestore login query warning:", fsErr.message);
    }
  }

  // 2. Fallback / gabung dari Server Node.js API jika ada
  try {
    const res = await fetch(`/api/account/login/${encodeURIComponent(phoneInput.trim())}`);
    if (res.ok) {
      const serverData = await res.json();
      if (serverData.success && Array.isArray(serverData.accounts)) {
        const existingTickets = new Set(matchedAccounts.map(a => a.ticketId));
        for (const acc of serverData.accounts) {
          if (!existingTickets.has(acc.ticketId)) {
            matchedAccounts.push(acc);
          }
        }
      }
    }
  } catch (apiErr) {
    console.warn("⚠️ Server login fallback warning:", apiErr.message);
  }

  if (matchedAccounts.length === 0) {
    return {
      success: false,
      message: "Nomor telepon tidak ditemukan. Pastikan nomor sama dengan yang didaftarkan saat pemasangan WiFi."
    };
  }

  // Urutkan agar akun berstatus aktif/selesai & terbaru berada di urutan teratas
  matchedAccounts.sort((a, b) => {
    const score = s => (s === "selesai" || s === "aktif" ? 2 : s === "menunggu_verifikasi" ? 0 : 1);
    const diff = score(b.status) - score(a.status);
    if (diff !== 0) return diff;
    return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
  });

  return {
    success: true,
    accounts: matchedAccounts
  };
}

/**
 * Simpan Transaksi Pembayaran Baru (QRIS Pending atau Lunas) ke Firestore & Server
 */
export async function savePaymentTransaction(txData) {
  const result = {
    success: false,
    firestore: false,
    server: false,
    referenceId: txData.referenceId
  };

  // 1. Simpan ke Firestore koleksi `payments`
  if (isFirestoreAvailable && db) {
    try {
      const docRef = doc(db, "payments", txData.referenceId);
      await setDoc(docRef, {
        ...txData,
        updatedAtFirestore: serverTimestamp()
      }, { merge: true });
      result.firestore = true;
    } catch (fsErr) {
      console.warn("⚠️ Gagal simpan pembayaran ke Firestore:", fsErr.message);
    }
  }

  // 2. Simpan ke Server API (data/payments.json)
  try {
    const res = await fetch("/api/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(txData)
    });
    const sData = await res.json();
    if (sData.success) result.server = true;
  } catch (srvErr) {
    console.warn("⚠️ Gagal simpan pembayaran ke server:", srvErr.message);
  }

  result.success = result.firestore || result.server;
  return result;
}

/**
 * Perbarui Status Transaksi Pembayaran (misal Pending -> paid / expired)
 */
export async function updatePaymentTransaction(referenceId, updateData) {
  let updatedFirestore = false;
  let updatedServer = false;
  const payload = {
    ...updateData,
    updatedAt: new Date().toISOString()
  };

  if (isFirestoreAvailable && db) {
    try {
      const docRef = doc(db, "payments", referenceId);
      await setDoc(docRef, payload, { merge: true });
      updatedFirestore = true;
    } catch (fsErr) {
      console.warn("⚠️ Gagal update pembayaran di Firestore:", fsErr.message);
    }
  }

  try {
    const res = await fetch(`/api/payments/${encodeURIComponent(referenceId)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const sData = await res.json();
    if (sData.success) updatedServer = true;
  } catch (srvErr) {
    console.warn("⚠️ Gagal update pembayaran di server:", srvErr.message);
  }

  // Jika berjalan di hosting cloud tanpa Node server lokal, panggil fungsi notifikasi email saat lunas
  if (!updatedServer && String(updateData?.status || "").toLowerCase() === "paid") {
    try {
      await fetch("/api/payment/notify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ referenceId, ...payload })
      });
    } catch (mailErr) {
      console.warn("⚠️ Email notify fallback warning:", mailErr.message);
    }
  }

  return { success: updatedFirestore || updatedServer };
}

/**
 * Ambil Semua Riwayat Transaksi untuk Pelanggan (by phone, subscriptionId, ticketId)
 */
export async function getPaymentHistory(customer) {
  if (!customer) return [];

  const targetPhone = normalizePhone(customer.phone);
  const targetSubId = (customer.subscriptionId || "").toUpperCase();
  const targetTicketId = (customer.ticketId || "").toUpperCase();
  const txMap = new Map();

  // 1. Dari Firestore
  if (isFirestoreAvailable && db) {
    try {
      const snap = await getDocs(collection(db, "payments"));
      snap.forEach(d => {
        const p = d.data();
        const pSub = (p.subscriptionId || "").toUpperCase();
        const pTicket = (p.ticketId || "").toUpperCase();
        const pPhone = normalizePhone(p.phone);

        if (
          (targetSubId && pSub === targetSubId) ||
          (targetTicketId && pTicket === targetTicketId) ||
          (targetPhone && pPhone === targetPhone)
        ) {
          txMap.set(p.referenceId, p);
        }
      });
    } catch (fsErr) {
      console.warn("⚠️ Firestore payment history error:", fsErr.message);
    }
  }

  // 2. Gabung dari Server API
  const queryKey = targetTicketId || targetSubId || targetPhone;
  if (queryKey) {
    try {
      const res = await fetch(`/api/payments/${encodeURIComponent(queryKey)}`);
      if (res.ok) {
        const sData = await res.json();
        if (sData.success && Array.isArray(sData.data)) {
          for (const item of sData.data) {
            if (!txMap.has(item.referenceId)) {
              txMap.set(item.referenceId, item);
            } else {
              // Prioritaskan status paid jika salah satu sudah paid
              const existing = txMap.get(item.referenceId);
              if (item.status === "paid" && existing.status !== "paid") {
                txMap.set(item.referenceId, item);
              }
            }
          }
        }
      }
    } catch (srvErr) {
      console.warn("⚠️ Server payment history error:", srvErr.message);
    }
  }

  const results = Array.from(txMap.values());
  results.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  return results;
}

/**
 * Ambil Semua Transaksi Pembayaran untuk Panel Admin
 */
export async function getAdminPayments(adminToken = "") {
  const txMap = new Map();

  if (isFirestoreAvailable && db) {
    try {
      const snap = await getDocs(collection(db, "payments"));
      snap.forEach(d => {
        const p = d.data();
        txMap.set(p.referenceId || d.id, p);
      });
    } catch (fsErr) {
      console.warn("⚠️ Firestore admin payments error:", fsErr.message);
    }
  }

  try {
    const res = await fetch("/api/admin/payments", {
      headers: { "Authorization": `Bearer ${adminToken}` }
    });
    if (res.ok) {
      const sData = await res.json();
      if (sData.success && Array.isArray(sData.data)) {
        for (const p of sData.data) {
          if (!txMap.has(p.referenceId)) {
            txMap.set(p.referenceId, p);
          } else if (p.status === "paid" && txMap.get(p.referenceId).status !== "paid") {
            txMap.set(p.referenceId, p);
          }
        }
      }
    }
  } catch (srvErr) {
    console.warn("⚠️ Server admin payments error:", srvErr.message);
  }

  const list = Array.from(txMap.values());
  list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  return list;
}

/**
 * Generate Daftar Tagihan Bulanan Pelanggan Otomatis
 * - Setiap bulan tagihan muncul otomatis
 * - Jatuh tempo setiap tanggal 15 bulan berjalan
 * - Jika melewati tanggal 15 dan belum dibayar, otomatis kena denda Rp 5.000
 */
export function generateMonthlyBills(customer, transactions = [], now = new Date(), options = {}) {
  if (!customer) return [];

  const MONTH_NAMES = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember"
  ];

  const baseAmount = Number(customer.packagePrice) || 180000;

  // Tentukan tanggal mulai berlangganan
  let startDate = null;
  if (customer.createdAt) {
    if (typeof customer.createdAt.toDate === "function") {
      startDate = customer.createdAt.toDate();
    } else if (customer.createdAt.seconds) {
      startDate = new Date(customer.createdAt.seconds * 1000);
    } else {
      const d = new Date(customer.createdAt);
      if (!isNaN(d.getTime())) startDate = d;
    }
  }
  if (!startDate && customer.ticketId) {
    const m = String(customer.ticketId).match(/ASH-(?:SUB-)?([0-9]{2})([0-9]{2})/i);
    if (m) {
      startDate = new Date(parseInt("20" + m[1], 10), parseInt(m[2], 10) - 1, 1);
    }
  }
  if (!startDate) {
    startDate = new Date(now.getFullYear(), now.getMonth(), 1);
  }

  // Mulai periode tagihan: jika daftar setelah tgl 15 pada bulan daftar, periode penuh mulai bulan berikutnya
  // Namun bulan berjalan saat ini SELALU ditampilkan agar pelanggan dapat langsung membayar tagihan aktif.
  let startYear = startDate.getFullYear();
  let startMonth = startDate.getMonth();
  if (startDate.getDate() > DUE_DAY_OF_MONTH) {
    startMonth += 1;
    if (startMonth > 11) {
      startMonth = 0;
      startYear += 1;
    }
  }

  // Pembayaran QRIS & penagihan bulanan dimulai pada Maret 2027 (2027-03)
  const qrisStatus = getQrisActivationStatus(now);
  const netStatusOpt = options?.networkStatus || null;
  if (!qrisStatus.isActive) {
    const lockedNf = getNetflixChargeForMonth(customer, QRIS_ACTIVE_START_MONTH);
    const lockedExtra = getExtraAddonChargeForMonth(customer, QRIS_ACTIVE_START_MONTH);
    const lockedGross = baseAmount + lockedNf.netflixAmount + lockedExtra.extraAddonAmount;
    const lockedSla = evaluateSlaCompensationForMonth(customer, QRIS_ACTIVE_START_MONTH, netStatusOpt, now);
    const lockedSlaDisc = lockedSla.eligible ? Math.min(lockedSla.amount, Math.max(0, lockedGross - 1000)) : 0;
    return [
      {
        billingMonth: QRIS_ACTIVE_START_MONTH,
        monthLabel: "Maret 2027",
        dueDateReadable: "15 Maret 2027",
        dueDateISO: new Date(2027, 2, DUE_DAY_OF_MONTH, 23, 59, 59, 999).toISOString(),
        baseAmount,
        netflixAmount: lockedNf.netflixAmount,
        netflixLabel: lockedNf.netflixLabel,
        netflixStatusNote: lockedNf.netflixStatusNote,
        extraAddonAmount: lockedExtra.extraAddonAmount,
        extraAddonLabel: lockedExtra.extraAddonLabel,
        extraAddonStatusNote: lockedExtra.extraAddonStatusNote,
        lateFee: 0,
        referralDiscount: 0,
        slaCompensationDiscount: lockedSlaDisc,
        slaCompensationReason: lockedSla.reason || "",
        totalAmount: Math.max(0, lockedGross - lockedSlaDisc),
        isLate: false,
        isLockedBeforeLaunch: true,
        daysUntilActive: qrisStatus.daysUntilActive,
        daysOverdue: 0,
        daysRemaining: qrisStatus.daysUntilActive,
        status: "locked",
        statusLabel: "Dibuka Mulai Maret 2027",
        pendingTransaction: null
      }
    ];
  }

  // Mulai minimal dari Maret 2027 (tidak menagih mundur sebelum fitur QRIS aktif)
  if (startYear < 2027 || (startYear === 2027 && startMonth < 2)) {
    startYear = 2027;
    startMonth = 2; // Maret (0-indexed)
  }

  const currYear = now.getFullYear();
  const currMonth = now.getMonth();

  // Jika startDate berada di masa depan/setelah bulan berjalan, set ke bulan berjalan
  if (startYear > currYear || (startYear === currYear && startMonth > currMonth)) {
    startYear = currYear;
    startMonth = currMonth;
  }

  // Kumpulkan daftar bulan YYYY-MM dari start s/d currMonth (maksimal 24 bulan terakhir)
  const months = [];
  let y = startYear;
  let m = startMonth;
  let guard = 0;
  while ((y < currYear || (y === currYear && m <= currMonth)) && guard < 24) {
    months.push({ year: y, monthIdx: m });
    m += 1;
    if (m > 11) {
      m = 0;
      y += 1;
    }
    guard += 1;
  }

  // Map transaksi by billingMonth (termasuk transaksi promo bayar sekaligus multi-bulan)
  const paidByMonth = new Map();
  const pendingByMonth = new Map();
  let maxCoveredPaidYm = "";
  for (const tx of transactions) {
    if (!tx.billingMonth) continue;
    const st = String(tx.status || "").toLowerCase();
    const isPaidTx = st === "paid" || st === "lunas" || st === "settlement" || st === "completed";
    const notExpired = !tx.expiredAtISO || new Date(tx.expiredAtISO).getTime() > now.getTime();
    const isPendingTx = st === "pending" && notExpired;
    if (!isPaidTx && !isPendingTx) continue;

    const coveredList = Array.isArray(tx.coveredBillingMonths) && tx.coveredBillingMonths.length > 0
      ? tx.coveredBillingMonths
      : [tx.billingMonth];

    for (let i = 0; i < coveredList.length; i += 1) {
      const mKey = String(coveredList[i] || "").trim();
      if (!mKey) continue;
      const taggedTx = coveredList.length > 1
        ? {
            ...tx,
            _isBundleMonth: true,
            _bundleIndex: i,
            _isFreePromoMonth: i >= Math.max(1, Number(tx.paidMonthsCount || 1))
          }
        : tx;
      if (isPaidTx) {
        if (!paidByMonth.has(mKey)) paidByMonth.set(mKey, taggedTx);
        if (mKey > maxCoveredPaidYm) maxCoveredPaidYm = mKey;
      } else if (isPendingTx) {
        if (!pendingByMonth.has(mKey)) pendingByMonth.set(mKey, taggedTx);
      }
    }
  }

  // Jika ada pembayaran sekaligus ke bulan depan, sertakan bulan lunas tersebut ke daftar bulan
  if (maxCoveredPaidYm) {
    const [maxYStr, maxMStr] = maxCoveredPaidYm.split("-");
    const maxY = parseInt(maxYStr, 10);
    const maxMIdx = parseInt(maxMStr, 10) - 1;
    while ((y < maxY || (y === maxY && m <= maxMIdx)) && guard < 36) {
      months.push({ year: y, monthIdx: m });
      m += 1;
      if (m > 11) {
        m = 0;
        y += 1;
      }
      guard += 1;
    }
  }

  // Hitung sisa kredit kupon diskon referral Rp 20.000 yang dimiliki pelanggan
  // Diskon bersifat 1x PAKAI per tetangga berhasil diajak (bukan berulang setiap bulan).
  const earnedRefCredits = Number(customer.referralRewardCount || 0);
  const usedRefCredits = transactions.filter(t => {
    const st = String(t.status || "").toLowerCase();
    const hasDisc = Number(t.referralDiscount || 0) > 0;
    if (!hasDisc) return false;
    if (["paid", "lunas", "settlement", "completed"].includes(st)) return true;
    // Jangan izinkan 1 kupon yang sedang dipakai di QRIS pending aktif ikut terpakai di bulan lain
    if (st === "pending") {
      return !t.expiredAtISO || new Date(t.expiredAtISO).getTime() > now.getTime();
    }
    return false;
  }).length;
  let availableRefCredits = Math.max(0, earnedRefCredits - usedRefCredits);

  const bills = months.map(({ year, monthIdx }) => {
    const monthStr = String(monthIdx + 1).padStart(2, "0");
    const ymKey = `${year}-${monthStr}`;
    const monthLabel = `${MONTH_NAMES[monthIdx]} ${year}`;
    const dueDate = new Date(year, monthIdx, DUE_DAY_OF_MONTH, 23, 59, 59, 999);
    const dueDateReadable = `${DUE_DAY_OF_MONTH} ${MONTH_NAMES[monthIdx]} ${year}`;

    const paidTx = paidByMonth.get(ymKey);
    const pendingTx = pendingByMonth.get(ymKey);
    const nf = getNetflixChargeForMonth(customer, ymKey);
    const ex = getExtraAddonChargeForMonth(customer, ymKey);

    if (paidTx) {
      const paidLateFee = Number(paidTx.lateFee || 0);
      const paidRefDisc = Number(paidTx.referralDiscount || 0);
      const paidSlaDisc = Number(paidTx.slaCompensationDiscount || 0);
      const isBundleMonth = Boolean(paidTx._isBundleMonth);
      const isFreePromoMonth = Boolean(paidTx._isFreePromoMonth);
      const paidNfAmt = isBundleMonth && paidTx._bundleIndex > 0 ? 0 : Number(paidTx.netflixAmount ?? nf.netflixAmount ?? 0);
      const paidExAmt = isBundleMonth && paidTx._bundleIndex > 0 ? 0 : Number(paidTx.extraAddonAmount ?? ex.extraAddonAmount ?? 0);
      const paidTotal = isFreePromoMonth
        ? 0
        : isBundleMonth
          ? (paidTx._bundleIndex === 0 ? Number(paidTx.amount || baseAmount) : Number(customer.basePackagePrice || customer.packagePrice || baseAmount))
          : Number(paidTx.amount || Math.max(0, baseAmount + paidNfAmt + paidExAmt + paidLateFee - paidRefDisc - paidSlaDisc));
      return {
        billingMonth: ymKey,
        monthLabel,
        dueDateReadable,
        dueDateISO: dueDate.toISOString(),
        baseAmount: isFreePromoMonth ? 0 : Number(customer.basePackagePrice || paidTx.baseAmount || baseAmount),
        netflixAmount: paidNfAmt,
        netflixLabel: paidTx.netflixLabel || nf.netflixLabel || "",
        netflixStatusNote: nf.netflixStatusNote || "",
        extraAddonAmount: paidExAmt,
        extraAddonLabel: paidTx.extraAddonLabel || ex.extraAddonLabel || "",
        extraAddonStatusNote: ex.extraAddonStatusNote || "",
        lateFee: isBundleMonth && paidTx._bundleIndex > 0 ? 0 : paidLateFee,
        referralDiscount: isBundleMonth && paidTx._bundleIndex > 0 ? 0 : paidRefDisc,
        slaCompensationDiscount: isBundleMonth && paidTx._bundleIndex > 0 ? 0 : paidSlaDisc,
        slaCompensationReason: paidTx.slaCompensationReason || "",
        totalAmount: paidTotal,
        isLate: isBundleMonth && paidTx._bundleIndex > 0 ? false : paidLateFee > 0,
        isBundleMonth,
        isFreePromoMonth,
        promoBundleLabel: paidTx.promoBundleLabel || "",
        status: "paid",
        statusLabel: isFreePromoMonth ? "LUNAS (GRATIS PROMO)" : isBundleMonth ? "LUNAS (Bayar Sekaligus)" : "LUNAS",
        transaction: paidTx
      };
    }

    // Lewat tanggal 15 -> otomatis denda Rp 5.000 per hari keterlambatan hingga batas isolir tanggal 27 (maks. Rp 60.000)
    const { daysOverdue, daysRemaining, isLate, isLateFeeCapped, shouldAutoIsolate, lateFee } = calculateDailyLateFee(year, monthIdx, now);
    const netflixAmount = Number(pendingTx?.netflixAmount ?? nf.netflixAmount ?? 0);
    const extraAddonAmount = Number(pendingTx?.extraAddonAmount ?? ex.extraAddonAmount ?? 0);
    const grossSubtotal = baseAmount + netflixAmount + extraAddonAmount;
    let referralDiscount = 0;
    if (pendingTx && Number(pendingTx.referralDiscount || 0) > 0) {
      // Gunakan nilai diskon yang sudah terkunci pada transaksi QRIS pending ini (sudah dihitung di usedRefCredits)
      referralDiscount = Number(pendingTx.referralDiscount);
    } else if (!pendingTx && availableRefCredits > 0) {
      referralDiscount = Math.min(REFERRAL_DISCOUNT_AMOUNT, grossSubtotal);
      availableRefCredits -= 1;
    }

    let slaCompensationDiscount = 0;
    let slaCompensationReason = "";
    if (pendingTx && Number(pendingTx.slaCompensationDiscount || 0) > 0) {
      slaCompensationDiscount = Number(pendingTx.slaCompensationDiscount);
      slaCompensationReason = pendingTx.slaCompensationReason || "Kompensasi Gangguan Massal SLA";
    } else if (!pendingTx) {
      const slaEval = evaluateSlaCompensationForMonth(customer, ymKey, netStatusOpt, now);
      if (slaEval.eligible) {
        const roomAfterRef = Math.max(0, grossSubtotal - referralDiscount - 1000);
        slaCompensationDiscount = Math.min(slaEval.amount, roomAfterRef);
        slaCompensationReason = slaEval.reason || "Kompensasi Gangguan Massal SLA";
      }
    }

    const totalAmount = Math.max(0, grossSubtotal + lateFee - referralDiscount - slaCompensationDiscount);

    return {
      billingMonth: ymKey,
      monthLabel,
      dueDateReadable,
      dueDateISO: dueDate.toISOString(),
      baseAmount,
      netflixAmount,
      netflixLabel: pendingTx?.netflixLabel || nf.netflixLabel || "",
      netflixStatusNote: nf.netflixStatusNote || "",
      extraAddonAmount,
      extraAddonLabel: pendingTx?.extraAddonLabel || ex.extraAddonLabel || "",
      extraAddonStatusNote: ex.extraAddonStatusNote || "",
      lateFee,
      referralDiscount,
      slaCompensationDiscount,
      slaCompensationReason,
      totalAmount,
      isLate,
      isLateFeeCapped,
      shouldAutoIsolate,
      daysOverdue,
      daysRemaining,
      status: pendingTx ? "pending" : isLate ? "overdue" : "unpaid",
      statusLabel: shouldAutoIsolate ? "Terisolir (Melewati Tgl 27)" : isLate ? "Terlambat (Melewati Tgl 15)" : "Belum Dibayar",
      pendingTransaction: pendingTx || null
    };
  });

  // Urutkan: Belum Lunas / Terlambat di atas (terbaru/paling mendesak dulu), lalu Lunas di bawah
  bills.sort((a, b) => {
    const aPaid = a.status === "paid" ? 1 : 0;
    const bPaid = b.status === "paid" ? 1 : 0;
    if (aPaid !== bPaid) return aPaid - bPaid;
    return b.billingMonth.localeCompare(a.billingMonth);
  });

  return bills;
}

/**
 * REAL-TIME LISTENER DATA PELANGGAN & PERANGKAT WIFI (onSnapshot)
 */
export function subscribeCustomerRecord(ticketId, onUpdate) {
  if (!isFirestoreAvailable || !db || !ticketId) return () => {};
  try {
    const docRef = doc(db, "registrations", ticketId);
    return onSnapshot(
      docRef,
      (snap) => {
        if (snap.exists() && typeof onUpdate === "function") {
          onUpdate(snap.data());
        }
      },
      (err) => {
        console.warn("⚠️ Realtime subscription listener note:", err.message);
      }
    );
  } catch (err) {
    console.warn("⚠️ Cannot start realtime listener:", err.message);
    return () => {};
  }
}

/**
 * PEMINDAIAN REAL-TIME PERANGKAT WIFI DARI SERVER JARINGAN LOKAL (ARP NYATA)
 */
export async function fetchLiveNetworkDevices(forceRefresh = false) {
  try {
    const res = await fetch(`/api/wifi/live-scan?refresh=${forceRefresh ? "1" : "0"}`);
    if (!res.ok) return { supported: false, devices: [] };
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) return { supported: false, devices: [] };
    const data = await res.json();
    if (data && data.success && Array.isArray(data.devices)) {
      return {
        supported: true,
        devices: data.devices,
        gateway: data.gateway || null,
        hostIp: data.hostIp || "",
        clientIp: data.clientIp || "",
        subnet: data.subnet || "",
        scannedAt: data.scannedAt || new Date().toISOString()
      };
    }
  } catch {
    // Hosting statis atau offline -> tidak ada scanner lokal
  }
  return { supported: false, devices: [], gateway: null };
}

// Daftar MAC & nama sampel demo lama yang dulu tersimpan otomatis (abaikan selalu)
const LEGACY_MOCK_MACS = new Set([
  "48:2C:6A:11:24:9F",
  "D4:9E:3B:55:A1:02",
  "8C:55:4A:99:32:1E",
  "BC:D1:1F:44:88:67",
  "B4:8C:9D:12:34:56",
  "3C:77:E6:AA:BB:CC",
  "D0:03:DF:44:55:66",
  "00:E0:4C:77:88:99"
]);

const LEGACY_MOCK_NAMES = new Set([
  "iPhone 14 Pro - Ruang Tamu",
  "Samsung Galaxy A54 - Dapur",
  "Smart TV Samsung 55\" - Ruang Keluarga",
  "Laptop ASUS ROG - Kamar Kerja"
]);

export function filterOutMockDevices(list = []) {
  return (Array.isArray(list) ? list : []).filter(d => {
    const mac = String(d?.mac || "").trim().toUpperCase();
    const id = String(d?.id || "").trim();
    const name = String(d?.name || "").trim();
    if (LEGACY_MOCK_MACS.has(mac)) return false;
    if (LEGACY_MOCK_NAMES.has(name)) return false;
    if (/^dev-[1-4]$/.test(id) && String(d?.ip || "").startsWith("192.168.1.")) return false;
    return true;
  });
}

/**
 * Cek apakah data sinkronisasi cloud WiFi masih aktif real-time (maksimal 2 menit terakhir)
 */
export function isCloudWifiSyncFresh(syncMeta, maxAgeMs = 120000) {
  const ts = syncMeta?.wifiSyncUpdatedAt || syncMeta?.wifiSyncedAt;
  if (!ts) return false;
  const parsed = new Date(ts).getTime();
  if (isNaN(parsed)) return false;
  return (Date.now() - parsed) <= maxAgeMs;
}

/**
 * GABUNGKAN PERANGKAT LIVE JARINGAN DENGAN STATUS BLOKIR TERSIMPAN
 * Mengembalikan hanya perangkat nyata dari Local ARP Scanner atau Cloud Sync Real-Time yang masih aktif (< 2 menit).
 */
export function mergeLiveWithSavedDevices(liveDevices = [], savedDevices = [], liveMode = false, syncMeta = null) {
  const cleanSaved = filterOutMockDevices(savedDevices);
  const savedByMac = new Map();
  const savedByIp = new Map();

  for (const s of cleanSaved) {
    const macKey = String(s.mac || "").trim().toUpperCase();
    const ipKey = String(s.ip || "").trim();
    if (macKey) savedByMac.set(macKey, s);
    if (ipKey) savedByIp.set(ipKey, s);
  }

  if (liveMode) {
    return (Array.isArray(liveDevices) ? liveDevices : [])
      .filter(live => !live.isGateway)
      .map(live => {
        const macKey = String(live.mac || "").trim().toUpperCase();
        const ipKey = String(live.ip || "").trim();
        const saved = (macKey && savedByMac.get(macKey)) || (ipKey && savedByIp.get(ipKey));
        const isBlocked = saved && (saved.status === "Diblokir" || saved.status === "blocked" || saved.blocked === true);

        return {
          ...live,
          id: saved?.id || live.id,
          name: saved?.customName || (saved?.name && !saved.name.startsWith("Perangkat ") ? saved.name : live.name),
          status: isBlocked ? "Diblokir" : "Aktif",
          blocked: Boolean(isBlocked)
        };
      });
  }

  // Pada Netlify / hosting cloud: tampilkan hanya jika berasal dari sinkronisasi real-time PC/Router yang aktif baru-baru ini
  if (isCloudWifiSyncFresh(syncMeta)) {
    return cleanSaved
      .filter(d => !d.isGateway)
      .map(d => ({ ...d, isCloudLiveSynced: true }));
  }

  return [];
}

/**
 * ADMIN: KIRIM EMAIL PENGINGAT TAGIHAN VIA RESEND (TANPA WHATSAPP)
 */
export async function sendBillingReminderEmail(reminderPayload, adminToken = "") {
  try {
    const res = await fetch("/api/billing/send-reminder", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${adminToken}`
      },
      body: JSON.stringify(reminderPayload)
    });
    const data = await res.json();
    return {
      success: Boolean(res.ok && data.success),
      ...data
    };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function runScheduledAutoReminder(force = false, adminToken = "") {
  try {
    const res = await fetch("/api/billing/auto-reminder-run", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${adminToken}`
      },
      body: JSON.stringify({ force: Boolean(force) })
    });
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) return { supported: false, success: false };
    const data = await res.json();
    return { supported: true, ...data };
  } catch {
    return { supported: false, success: false };
  }
}

export async function saveCustomerAccountPin(ticketId, pin, relatedTickets = [], options = {}) {
  const cleanPin = String(pin || "").trim();
  const cleanTicket = String(ticketId || "").trim().toUpperCase();
  if (!cleanTicket || !/^\d{6}$/.test(cleanPin)) {
    return { success: false, message: "PIN harus terdiri dari tepat 6 angka." };
  }

  const targetTickets = Array.from(new Set([
    cleanTicket,
    ...(Array.isArray(relatedTickets) ? relatedTickets : []).map(t => String(t || "").trim().toUpperCase()).filter(Boolean)
  ]));
  const nowIso = new Date().toISOString();
  let fsOk = false;
  let srvOk = false;

  if (isFirestoreAvailable && db) {
    for (const tId of targetTickets) {
      try {
        await updateDoc(doc(db, "registrations", tId), {
          accountPin: cleanPin,
          accountPinUpdatedAt: nowIso,
          updatedAt: nowIso
        });
        fsOk = true;
      } catch {}
    }
  }

  try {
    const res = await fetch("/api/account/set-pin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ticketId: cleanTicket,
        ticketIds: targetTickets,
        pin: cleanPin
      })
    });
    if (res.ok) srvOk = true;
  } catch {}

  if (fsOk || srvOk) {
    appendCustomerActivityLog(cleanTicket, {
      action: "account_pin_updated",
      label: options?.isUpdate ? "PIN Keamanan Akun Diperbarui" : "PIN Keamanan Akun (6 Angka) Dibuat",
      detail: "PIN 6 angka aktif untuk perlindungan login akun pelanggan",
      actor: "Pelanggan",
      timestamp: nowIso
    });
  }

  return {
    success: fsOk || srvOk,
    accountPin: cleanPin,
    accountPinUpdatedAt: nowIso
  };
}

export async function syncAutoIsolationStatus(ticketId, isolated, meta = {}) {
  const cleanTicket = String(ticketId || "").trim().toUpperCase();
  if (!cleanTicket) return { success: false };

  const nowIso = new Date().toISOString();
  const isIso = Boolean(isolated);
  const fsPayload = isIso
    ? {
        isolated: true,
        isolationReason: String(meta.reason || "Tagihan melewati batas tanggal 27 (denda dihentikan)"),
        autoIsolatedMonth: String(meta.autoIsolatedMonth || ""),
        autoIsolatedReason: "unpaid_past_day_27",
        autoIsolatedAt: nowIso,
        isolationUpdatedAt: nowIso,
        updatedAt: nowIso
      }
    : {
        isolated: false,
        isolationReason: "",
        autoIsolatedReason: "",
        isolationLiftedAt: nowIso,
        isolationUpdatedAt: nowIso,
        updatedAt: nowIso
      };

  let fsOk = false;
  let srvOk = false;

  if (isFirestoreAvailable && db) {
    try {
      await updateDoc(doc(db, "registrations", cleanTicket), fsPayload);
      fsOk = true;
    } catch {}
  }

  try {
    const res = await fetch("/api/account/auto-isolate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ticketId: cleanTicket,
        isolated: isIso,
        reason: fsPayload.isolationReason,
        autoIsolatedMonth: meta.autoIsolatedMonth || "",
        referenceId: meta.referenceId || ""
      })
    });
    if (res.ok) srvOk = true;
  } catch {}

  if (fsOk || srvOk) {
    appendCustomerActivityLog(cleanTicket, {
      action: isIso ? "auto_isolated_day27" : "auto_unisolated_paid",
      label: isIso ? "Akun Terisolir Otomatis (Lewat Tgl 27)" : "Isolir Otomatis Dibuka (QRIS Lunas)",
      detail: isIso
        ? "Pembayaran belum diterima sampai tanggal 27. Denda harian otomatis dihentikan."
        : `Pembayaran QRIS${meta.referenceId ? ` (${meta.referenceId})` : ""} lunas, layanan aktif kembali.`,
      actor: "Sistem",
      timestamp: nowIso
    });
  }

  return { success: fsOk || srvOk, isolated: isIso, ...fsPayload };
}

/**
 * ADMIN: UBAH STATUS ISOLIR SEMENTARA PELANGGAN
 */
export async function updateCustomerIsolationStatus(ticketId, isolated, isolationReason = "", adminToken = "") {
  let updatedFirestore = false;
  let updatedServer = false;
  const nowIso = new Date().toISOString();
  const payload = {
    isolated: Boolean(isolated),
    isolationReason: isolated ? (isolationReason || "Tunggakan melewati jatuh tempo tanggal 15") : "",
    isolationUpdatedAt: nowIso,
    updatedAt: nowIso
  };

  if (isFirestoreAvailable && db && ticketId) {
    try {
      await updateDoc(doc(db, "registrations", ticketId), payload);
      updatedFirestore = true;
    } catch (fsErr) {
      console.warn("⚠️ Gagal update status isolir Firestore:", fsErr.message);
    }
  }

  try {
    const res = await fetch(`/api/admin/isolation/${encodeURIComponent(ticketId)}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${adminToken}`
      },
      body: JSON.stringify(payload)
    });
    if (res.ok) {
      const sData = await res.json();
      if (sData.success) updatedServer = true;
    }
  } catch (err) {
    console.warn("⚠️ Gagal update status isolir server:", err.message);
  }

  if (updatedFirestore || updatedServer) {
    appendCustomerActivityLog(ticketId, {
      action: isolated ? "isolated" : "unisolated",
      label: isolated ? "Layanan Diisolir Sementara" : "Isolir Layanan Dibuka Kembali",
      detail: isolated ? payload.isolationReason : "Koneksi dipulihkan normal",
      actor: "Admin",
      timestamp: nowIso
    });
  }

  return { success: updatedFirestore || updatedServer, isolated: Boolean(isolated) };
}

/**
 * SPEED TEST MINI & PING MONITOR REAL-TIME (TIDAK MEMAKAI DATA PALSU)
 * Mengukur latensi ping/jitter ke server aktif & throughput download aktual (Mbps)
 */
export async function runNetworkSpeedTest(onProgress = null) {
  const reportStep = (stage, payload) => {
    if (typeof onProgress === "function") {
      try { onProgress(stage, payload); } catch {}
    }
  };

  // 1. Ping & Jitter Probe (5 kali probe tanpa cache)
  const samples = [];
  for (let i = 0; i < 5; i++) {
    const t0 = performance.now();
    try {
      const res = await fetch(`/api/network/ping?t=${Date.now()}-${i}`, { cache: "no-store" });
      if (res.ok) await res.text();
      else await fetch(`/favicon.svg?t=${Date.now()}-${i}`, { cache: "no-store" });
    } catch {
      // Fallback ke favicon jika fungsi ping tidak terjangkau
      try {
        await fetch(`/favicon.svg?t=${Date.now()}-${i}`, { cache: "no-store" });
      } catch {}
    }
    const rtt = Math.max(1, Math.round(performance.now() - t0));
    samples.push(rtt);
    reportStep("ping", { attempt: i + 1, totalAttempts: 5, latestMs: rtt });
  }

  const avgPing = Math.round(samples.reduce((a, b) => a + b, 0) / Math.max(1, samples.length));
  let jitterSum = 0;
  for (let i = 1; i < samples.length; i++) {
    jitterSum += Math.abs(samples[i] - samples[i - 1]);
  }
  const jitterMs = samples.length > 1 ? Math.round(jitterSum / (samples.length - 1)) : 0;

  // 2. Download Throughput Test (~1.5 MB payload uncached)
  const targetBytes = 1572864;
  let bytesDownloaded = 0;
  const dlStart = performance.now();
  try {
    const dlRes = await fetch(`/api/network/speedtest?bytes=${targetBytes}&t=${Date.now()}`, { cache: "no-store" });
    if (dlRes.ok) {
      if (dlRes.body && typeof dlRes.body.getReader === "function") {
        const reader = dlRes.body.getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          bytesDownloaded += value ? value.byteLength : 0;
          const elapsedSec = Math.max(0.05, (performance.now() - dlStart) / 1000);
          const instantMbps = Number(((bytesDownloaded * 8) / elapsedSec / 1_000_000).toFixed(2));
          reportStep("download", {
            progress: Math.min(100, Math.round((bytesDownloaded / targetBytes) * 100)),
            instantMbps,
            bytesDownloaded
          });
        }
      } else {
        const buf = await dlRes.arrayBuffer();
        bytesDownloaded = buf.byteLength;
      }
    }
  } catch (dlErr) {
    console.warn("Speedtest endpoint warning:", dlErr.message);
  }

  // Fallback jika endpoint download kosong: ukur beberapa file statis nyata di public/images
  if (bytesDownloaded === 0) {
    const fallbackAssets = ["/images/poster-panduan-lapor.png", "/images/poster.jpg"];
    for (const asset of fallbackAssets) {
      try {
        const res = await fetch(`${asset}?t=${Date.now()}`, { cache: "no-store" });
        if (res.ok) {
          const buf = await res.arrayBuffer();
          bytesDownloaded += buf.byteLength;
        }
      } catch {}
    }
  }

  const durationSec = Math.max(0.02, (performance.now() - dlStart) / 1000);
  const downloadMbps = bytesDownloaded > 0
    ? Number(((bytesDownloaded * 8) / durationSec / 1_000_000).toFixed(2))
    : 0;

  const finalResult = {
    pingMs: avgPing,
    minPingMs: Math.min(...samples),
    jitterMs,
    downloadMbps,
    bytesDownloaded,
    durationSec: Number(durationSec.toFixed(2)),
    testedAt: new Date().toISOString()
  };

  reportStep("done", finalResult);
  return finalResult;
}

// ============================================================================
// KATALOG PAKET RESMI, REFERRAL, STATUS JARINGAN, COVERAGE & UPGRADE PAKET
// ============================================================================

export const OFFICIAL_PACKAGES = {
  "100mbps": {
    id: "100mbps",
    name: "Paket 100 Mbps",
    speed: "100 Mbps",
    price: 105000,
    priceFormatted: "Rp 105.000 / Bulan",
    badge: "Hemat & Terlaris",
    devices: "3 - 5 Perangkat"
  },
  "150mbps": {
    id: "150mbps",
    name: "Paket 150 Mbps",
    speed: "150 Mbps",
    price: 180000,
    priceFormatted: "Rp 180.000 / Bulan",
    badge: "Paling Favorit Keluarga",
    devices: "5 - 8 Perangkat"
  },
  "200mbps": {
    id: "200mbps",
    name: "Paket 200 Mbps",
    speed: "200 Mbps",
    price: 205000,
    priceFormatted: "Rp 205.000 / Bulan",
    badge: "Ultra Speed Bisnis & Gamer",
    devices: "10+ Perangkat"
  }
};

export const REFERRAL_DISCOUNT_AMOUNT = 20000;

export const NETFLIX_BONUS_PLANS = {
  none: {
    key: "none",
    categoryLabel: "Tanpa Bonus Netflix",
    durationMonths: 0,
    durationLabel: "-",
    price: 0,
    label: "Tanpa Bonus Netflix"
  },
  p1u_1m: {
    key: "p1u_1m",
    categoryLabel: "Netflix 1 Profile 1 User",
    durationMonths: 1,
    durationLabel: "1 Bulan",
    price: 46000,
    label: "Netflix 1 Profile 1 User (1 Bulan)"
  },
  p1u_3m: {
    key: "p1u_3m",
    categoryLabel: "Netflix 1 Profile 1 User",
    durationMonths: 3,
    durationLabel: "3 Bulan",
    price: 105000,
    label: "Netflix 1 Profile 1 User (3 Bulan)"
  },
  private_1m: {
    key: "private_1m",
    categoryLabel: "Netflix Private",
    durationMonths: 1,
    durationLabel: "1 Bulan",
    price: 176000,
    label: "Netflix Private (1 Bulan)"
  }
};

export const EXTRA_ENTERTAINMENT_PLANS = {
  none: {
    key: "none",
    categoryLabel: "Tanpa Add-on Tambahan",
    durationMonths: 0,
    durationLabel: "-",
    price: 0,
    label: "Tanpa Add-on Tambahan"
  },
  yt_1m: {
    key: "yt_1m",
    categoryLabel: "YouTube Premium",
    durationMonths: 1,
    durationLabel: "1 Bulan",
    price: 25000,
    label: "YouTube Premium (1 Bulan)"
  },
  vidio_1m: {
    key: "vidio_1m",
    categoryLabel: "Vidio Premier Platinum",
    durationMonths: 1,
    durationLabel: "1 Bulan",
    price: 39000,
    label: "Vidio Premier Platinum (1 Bulan)"
  },
  gaming_1m: {
    key: "gaming_1m",
    categoryLabel: "Prioritas Gaming Low Ping",
    durationMonths: 1,
    durationLabel: "1 Bulan",
    price: 30000,
    label: "Prioritas Gaming Low Ping (1 Bulan)"
  },
  gaming_3m: {
    key: "gaming_3m",
    categoryLabel: "Prioritas Gaming Low Ping",
    durationMonths: 3,
    durationLabel: "3 Bulan",
    price: 75000,
    label: "Prioritas Gaming Low Ping (3 Bulan)"
  }
};

export function getNetflixBonusPlan(key = "none") {
  return NETFLIX_BONUS_PLANS[key] || NETFLIX_BONUS_PLANS.none;
}

export function getExtraAddonPlan(key = "none") {
  return EXTRA_ENTERTAINMENT_PLANS[key] || EXTRA_ENTERTAINMENT_PLANS.none;
}

export function getTimedAddonChargeForMonth(addonObj, billingMonth = "", defaultLabel = "Add-on") {
  if (!addonObj || !addonObj.key || addonObj.key === "none" || addonObj.status === "cancelled") {
    return { amount: 0, label: "", statusNote: "", durationMonths: 0 };
  }
  const startMonth = String(addonObj.startBillingMonth || QRIS_ACTIVE_START_MONTH || "2027-03");
  const m1 = startMonth.match(/^(\d{4})-(\d{2})$/);
  const m2 = String(billingMonth || "").match(/^(\d{4})-(\d{2})$/);
  if (!m1 || !m2) return { amount: 0, label: "", statusNote: "", durationMonths: 0 };

  const diff = (parseInt(m2[1], 10) - parseInt(m1[1], 10)) * 12 + (parseInt(m2[2], 10) - parseInt(m1[2], 10));
  const durationMonths = Math.max(1, Number(addonObj.durationMonths || 1));
  const price = Number(addonObj.price || 0);
  const label = addonObj.label || addonObj.categoryLabel || defaultLabel;

  if (diff === 0) {
    return {
      amount: price,
      label,
      statusNote: durationMonths > 1
        ? `Aktif ${durationMonths} Bulan (Bulan 1/${durationMonths})`
        : "Aktif 1 Bulan",
      durationMonths
    };
  }
  if (diff > 0 && diff < durationMonths) {
    return {
      amount: 0,
      label,
      statusNote: `Aktif (Bulan ${diff + 1}/${durationMonths} • Sudah Dibayar di Awal)`,
      durationMonths
    };
  }
  return { amount: 0, label: "", statusNote: "", durationMonths: 0 };
}

export function getNetflixChargeForMonth(customer, billingMonth = "") {
  const res = getTimedAddonChargeForMonth(customer?.netflixBonus, billingMonth, "Bonus Netflix");
  return {
    netflixAmount: res.amount,
    netflixLabel: res.label,
    netflixStatusNote: res.statusNote,
    durationMonths: res.durationMonths
  };
}

export function getExtraAddonChargeForMonth(customer, billingMonth = "") {
  const res = getTimedAddonChargeForMonth(customer?.extraAddon, billingMonth, "Add-on Hiburan / Gaming");
  return {
    extraAddonAmount: res.amount,
    extraAddonLabel: res.label,
    extraAddonStatusNote: res.statusNote,
    durationMonths: res.durationMonths
  };
}

export function getCustomerReferralCode(customer) {
  if (!customer) return "-";
  if (customer.referralCode) return String(customer.referralCode).toUpperCase();
  const digits = String(customer.ticketId || customer.subscriptionId || "").replace(/[^0-9]/g, "");
  return digits ? `ASH-REF-${digits}` : "ASH-REF-VIP";
}

export function getCustomerReferralCredits(customer, transactions = []) {
  if (!customer) return { earned: 0, used: 0, remaining: 0, remainingRp: 0 };
  const earned = Number(customer.referralRewardCount || 0);
  const used = (Array.isArray(transactions) ? transactions : []).filter(
    t => ["paid", "lunas", "settlement", "completed"].includes(String(t.status || "").toLowerCase()) && Number(t.referralDiscount || 0) > 0
  ).length;
  const remaining = Math.max(0, earned - used);
  return {
    earned,
    used,
    remaining,
    remainingRp: remaining * REFERRAL_DISCOUNT_AMOUNT
  };
}

export const DEFAULT_COVERAGE_AREAS = [
  { id: "cov-mataram", areaName: "Mataram & Selaparang", status: "tersedia", note: "Sinyal Penuh AirPro • Pasang 1x24 Jam", lat: -8.5833, lng: 116.1167, radiusKm: 8 },
  { id: "cov-ampenan", areaName: "Ampenan & Sekarbela", status: "tersedia", note: "Tercover Pemancar Utama", lat: -8.5758, lng: 116.0772, radiusKm: 7 },
  { id: "cov-cakra", areaName: "Cakranegara & Sandubaya", status: "tersedia", note: "Tersedia Paket 100-200 Mbps", lat: -8.5875, lng: 116.1365, radiusKm: 8 },
  { id: "cov-batulayar", areaName: "Batu Layar & Senggigi", status: "terbatas", note: "Slot Pemancar Terbatas", lat: -8.5236, lng: 116.0686, radiusKm: 9 },
  { id: "cov-gerung", areaName: "Gerung & Kediri (Lobar)", status: "terbatas", note: "Survey Titik Lokasi Cepat", lat: -8.6852, lng: 116.1258, radiusKm: 9 },
  { id: "cov-praya", areaName: "Praya & Sekitarnya", status: "segera", note: "Pemasangan Tower Baru Segera Hadir", lat: -8.7058, lng: 116.2703, radiusKm: 10 }
];

const DEFAULT_NET_STATUS = {
  status: "normal",
  title: "Semua Area Beroperasi Normal",
  area: "Seluruh Area Ashtatic",
  message: "Jaringan Wifi AirPro dalam kondisi optimal dan stabil.",
  eta: "",
  outageStartedAt: "",
  outageEndedAt: "",
  slaThresholdHours: 24,
  slaCompensation: null
};

export async function getNetworkStatus() {
  if (isFirestoreAvailable && db) {
    try {
      const snap = await getDoc(doc(db, "settings", "network_status"));
      if (snap.exists()) return { ...DEFAULT_NET_STATUS, ...snap.data() };
    } catch {}
  }
  try {
    const res = await fetch("/api/network-status");
    if (res.ok && (res.headers.get("content-type") || "").includes("application/json")) {
      const json = await res.json();
      if (json?.success && json.data) return { ...DEFAULT_NET_STATUS, ...json.data };
    }
  } catch {}
  return { ...DEFAULT_NET_STATUS };
}

export async function saveNetworkStatus(statusObj, adminToken = "") {
  const cleanStatus = ["normal", "maintenance", "outage"].includes(statusObj?.status) ? statusObj.status : "normal";
  const nowIso = new Date().toISOString();
  const slaCompRaw = statusObj?.slaCompensation;
  const slaCompClean = slaCompRaw && slaCompRaw.enabled
    ? {
        enabled: true,
        amount: SLA_COMPENSATION_AMOUNT,
        area: String(slaCompRaw.area || statusObj?.area || "Seluruh Area"),
        billingMonth: String(slaCompRaw.billingMonth || QRIS_ACTIVE_START_MONTH),
        reason: String(slaCompRaw.reason || statusObj?.title || "Kompensasi Gangguan Massal SLA"),
        grantedAt: slaCompRaw.grantedAt || nowIso
      }
    : (slaCompRaw && slaCompRaw.billingMonth ? { ...slaCompRaw, enabled: false } : null);

  const payload = {
    status: cleanStatus,
    title: String(statusObj?.title || "Informasi Jaringan"),
    area: String(statusObj?.area || "Seluruh Area"),
    message: String(statusObj?.message || ""),
    eta: String(statusObj?.eta || ""),
    outageStartedAt: cleanStatus === "outage"
      ? (statusObj?.outageStartedAt || nowIso)
      : (cleanStatus === "normal" ? "" : (statusObj?.outageStartedAt || "")),
    outageEndedAt: cleanStatus === "normal" ? nowIso : "",
    slaThresholdHours: Math.max(1, Math.min(168, Number(statusObj?.slaThresholdHours || 24))),
    slaCompensation: slaCompClean,
    updatedAt: nowIso
  };

  let fsOk = false;
  let srvOk = false;
  if (isFirestoreAvailable && db) {
    try {
      await setDoc(doc(db, "settings", "network_status"), payload, { merge: true });
      fsOk = true;
    } catch {}
  }
  try {
    const res = await fetch("/api/admin/network-status", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${adminToken}`
      },
      body: JSON.stringify(payload)
    });
    if (res.ok) srvOk = true;
  } catch {}
  return { success: fsOk || srvOk, data: payload };
}

export function subscribeNetworkStatus(onChange) {
  getNetworkStatus().then(st => {
    if (typeof onChange === "function") onChange(st);
  });
  if (isFirestoreAvailable && db) {
    try {
      return onSnapshot(doc(db, "settings", "network_status"), (snap) => {
        if (snap.exists() && typeof onChange === "function") {
          onChange({ ...DEFAULT_NET_STATUS, ...snap.data() });
        }
      });
    } catch {}
  }
  return () => {};
}

export function mountNetworkStatusBanner(containerId) {
  const el = document.getElementById(containerId);
  if (!el) return () => {};
  return subscribeNetworkStatus((st) => {
    const mode = String(st?.status || "normal").toLowerCase();
    if (mode === "normal") {
      el.classList.add("hidden");
      el.innerHTML = "";
      return;
    }
    const isOutage = mode === "outage";
    const borderCls = isOutage ? "bg-rose-950/80 border-rose-500 text-rose-100" : "bg-amber-950/75 border-amber-500 text-amber-100";
    const badgeCls = isOutage ? "bg-rose-500 text-white" : "bg-amber-400 text-slate-950";
    const iconCls = isOutage ? "fa-triangle-exclamation text-rose-400" : "fa-screwdriver-wrench text-amber-400";
    const esc = (v) => String(v || "").replace(/[&<>"']/g, s => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[s]));

    el.className = `p-3.5 sm:p-4 rounded-2xl border-2 ${borderCls} flex items-start gap-3 text-xs shadow-lg mb-5 animate-fade-in`;
    el.innerHTML = `
      <div class="w-9 h-9 rounded-xl bg-black/30 border border-white/15 flex items-center justify-center text-base shrink-0 mt-0.5">
        <i class="fa-solid ${iconCls}"></i>
      </div>
      <div class="space-y-1 flex-grow min-w-0">
        <div class="flex flex-wrap items-center gap-2">
          <span class="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${badgeCls}">${isOutage ? "Gangguan Massal" : "Pemeliharaan Jaringan"}</span>
          <span class="font-bold text-white">${esc(st.title)}</span>
        </div>
        <div class="text-[11px] opacity-90 leading-relaxed">${esc(st.message)}</div>
        <div class="text-[10px] font-mono opacity-80 flex flex-wrap gap-3 pt-0.5">
          <span><i class="fa-solid fa-location-dot mr-1"></i>Area: ${esc(st.area || "Semua Area")}</span>
          ${st.eta ? `<span><i class="fa-regular fa-clock mr-1"></i>Estimasi Selesai: ${esc(st.eta)}</span>` : ""}
          ${st?.slaCompensation?.enabled ? `<span class="text-emerald-300 font-bold"><i class="fa-solid fa-hand-holding-dollar mr-1"></i>Kompensasi SLA Rp 5.000 Aktif (${esc(st.slaCompensation.billingMonth || "-")})</span>` : ""}
        </div>
      </div>
    `;
    el.classList.remove("hidden");
  });
}

export async function getCoverageAreas() {
  if (isFirestoreAvailable && db) {
    try {
      const snap = await getDoc(doc(db, "settings", "coverage_areas"));
      if (snap.exists() && Array.isArray(snap.data()?.areas)) {
        return snap.data().areas;
      }
    } catch {}
  }
  try {
    const res = await fetch("/api/coverage");
    if (res.ok && (res.headers.get("content-type") || "").includes("application/json")) {
      const json = await res.json();
      if (json?.success && Array.isArray(json.areas)) return json.areas;
    }
  } catch {}
  return [...DEFAULT_COVERAGE_AREAS];
}

export async function saveCoverageAreas(areas, adminToken = "") {
  const cleanAreas = Array.isArray(areas) ? areas : [];
  let fsOk = false;
  let srvOk = false;
  if (isFirestoreAvailable && db) {
    try {
      await setDoc(doc(db, "settings", "coverage_areas"), {
        areas: cleanAreas,
        updatedAt: new Date().toISOString()
      }, { merge: true });
      fsOk = true;
    } catch {}
  }
  try {
    const res = await fetch("/api/admin/coverage", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${adminToken}`
      },
      body: JSON.stringify({ areas: cleanAreas })
    });
    if (res.ok) srvOk = true;
  } catch {}
  return { success: fsOk || srvOk, areas: cleanAreas };
}

export const DEFAULT_MULTI_MONTH_PROMO = {
  enabled: false,
  title: "Promo Bayar Sekaligus Hemat",
  payMonths: 2,
  freeMonths: 1,
  updatedAt: null
};

export async function getMultiMonthPromoConfig() {
  if (isFirestoreAvailable && db) {
    try {
      const snap = await getDoc(doc(db, "settings", "multi_month_promo"));
      if (snap.exists()) {
        return { ...DEFAULT_MULTI_MONTH_PROMO, ...snap.data() };
      }
    } catch {}
  }
  try {
    const res = await fetch("/api/promo/multi-month");
    if (res.ok && (res.headers.get("content-type") || "").includes("application/json")) {
      const json = await res.json();
      if (json?.success && json.promo) {
        return { ...DEFAULT_MULTI_MONTH_PROMO, ...json.promo };
      }
    }
  } catch {}
  return { ...DEFAULT_MULTI_MONTH_PROMO };
}

export async function saveMultiMonthPromoConfig(promoObj = {}, adminToken = "") {
  const payload = {
    enabled: Boolean(promoObj.enabled),
    title: String(promoObj.title || "Promo Bayar Sekaligus Hemat").trim().slice(0, 80) || "Promo Bayar Sekaligus Hemat",
    payMonths: Math.max(1, Math.min(24, Math.round(Number(promoObj.payMonths) || 2))),
    freeMonths: Math.max(0, Math.min(12, Math.round(Number(promoObj.freeMonths) || 0))),
    updatedAt: new Date().toISOString()
  };
  let fsOk = false;
  let srvOk = false;
  if (isFirestoreAvailable && db) {
    try {
      await setDoc(doc(db, "settings", "multi_month_promo"), payload, { merge: true });
      fsOk = true;
    } catch {}
  }
  try {
    const res = await fetch("/api/admin/promo/multi-month", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${adminToken}`
      },
      body: JSON.stringify(payload)
    });
    if (res.ok) srvOk = true;
  } catch {}
  return { success: fsOk || srvOk, promo: payload };
}

/**
 * KODE VOUCHER / KUPON PROMO FLEKSIBEL (settings/promo_vouchers)
 */
export async function getPromoVouchersConfig() {
  if (isFirestoreAvailable && db) {
    try {
      const snap = await getDoc(doc(db, "settings", "promo_vouchers"));
      if (snap.exists() && Array.isArray(snap.data()?.vouchers)) {
        return snap.data().vouchers;
      }
    } catch {}
  }
  try {
    const res = await fetch("/api/promo/vouchers");
    if (res.ok && (res.headers.get("content-type") || "").includes("application/json")) {
      const json = await res.json();
      if (json?.success && Array.isArray(json.vouchers)) {
        return json.vouchers;
      }
    }
  } catch {}
  return [];
}

export async function savePromoVouchersConfig(vouchersList = [], adminToken = "") {
  const sanitized = (Array.isArray(vouchersList) ? vouchersList : [])
    .map(v => ({
      id: String(v.id || `v_${Date.now()}`),
      code: String(v.code || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 24),
      title: String(v.title || "Potongan Promo").trim().slice(0, 80),
      discountType: v.discountType === "percent" ? "percent" : "fixed",
      discountValue: Math.max(1, Math.round(Number(v.discountValue || 0))),
      minSubtotal: Math.max(0, Math.round(Number(v.minSubtotal || 0))),
      maxDiscount: Math.max(0, Math.round(Number(v.maxDiscount || 0))),
      expiresAt: String(v.expiresAt || "").trim().slice(0, 10),
      perCustomerOnce: v.perCustomerOnce !== false,
      active: Boolean(v.active),
      createdAt: v.createdAt || new Date().toISOString()
    }))
    .filter(v => Boolean(v.code));

  const payload = { vouchers: sanitized, updatedAt: new Date().toISOString() };
  let fsOk = false;
  let srvOk = false;

  if (isFirestoreAvailable && db) {
    try {
      await setDoc(doc(db, "settings", "promo_vouchers"), payload, { merge: true });
      fsOk = true;
    } catch {}
  }
  try {
    const res = await fetch("/api/admin/promo/vouchers", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${adminToken}`
      },
      body: JSON.stringify({ vouchers: sanitized })
    });
    if (res.ok) srvOk = true;
  } catch {}
  return { success: fsOk || srvOk, vouchers: sanitized };
}

export function evaluateVoucherDiscount(rawCode, totalBeforeVoucher, vouchers = [], customerTransactions = [], now = new Date()) {
  const code = String(rawCode || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
  if (!code) return { valid: false, reason: "Masukkan kode voucher terlebih dahulu." };

  const voucher = (Array.isArray(vouchers) ? vouchers : []).find(
    v => String(v.code || "").trim().toUpperCase() === code
  );
  if (!voucher) return { valid: false, reason: `Kode voucher "${code}" tidak ditemukan.` };
  if (!voucher.active) return { valid: false, reason: `Kode voucher "${code}" sedang nonaktif.` };

  if (voucher.expiresAt) {
    const expEnd = new Date(`${voucher.expiresAt}T23:59:59+07:00`);
    if (!Number.isNaN(expEnd.getTime()) && now.getTime() > expEnd.getTime()) {
      return { valid: false, reason: `Kode voucher "${code}" sudah melewati batas berlaku (${voucher.expiresAt}).` };
    }
  }

  const amount = Math.max(0, Number(totalBeforeVoucher || 0));
  const minSub = Math.max(0, Number(voucher.minSubtotal || 0));
  if (minSub > 0 && amount < minSub) {
    return { valid: false, reason: `Minimal tagihan Rp ${minSub.toLocaleString("id-ID")} untuk kode ${code}.` };
  }

  if (voucher.perCustomerOnce !== false) {
    const usedTx = (Array.isArray(customerTransactions) ? customerTransactions : []).some(tx => {
      const txCode = String(tx.voucherCode || "").trim().toUpperCase();
      if (txCode !== code) return false;
      const st = String(tx.status || "").toLowerCase();
      const notExpiredPending = st === "pending" && (!tx.expiredAtISO || new Date(tx.expiredAtISO).getTime() > now.getTime());
      return st === "paid" || st === "lunas" || st === "settlement" || st === "completed" || notExpiredPending;
    });
    if (usedTx) {
      return { valid: false, reason: `Voucher "${code}" sudah pernah Anda gunakan.` };
    }
  }

  let rawDiscount = 0;
  if (voucher.discountType === "percent") {
    const pct = Math.min(90, Math.max(1, Number(voucher.discountValue || 0)));
    rawDiscount = Math.round((amount * pct) / 100);
    if (Number(voucher.maxDiscount || 0) > 0) {
      rawDiscount = Math.min(rawDiscount, Number(voucher.maxDiscount));
    }
  } else {
    rawDiscount = Math.max(0, Number(voucher.discountValue || 0));
  }

  // Minimal QRIS adalah Rp 1.000
  const maxAllowed = Math.max(0, amount - 1000);
  const discountAmount = Math.min(rawDiscount, maxAllowed);
  const finalTotal = Math.max(0, amount - discountAmount);

  return {
    valid: discountAmount > 0,
    voucher,
    code,
    title: voucher.title || "Voucher Promo",
    discountAmount,
    finalTotal,
    reason: discountAmount > 0 ? "" : "Potongan tidak dapat diterapkan pada nominal ini."
  };
}

export function buildMultiMonthPromoBundle(customer, bills = [], promoConfig = {}, now = new Date()) {
  if (!customer || !promoConfig || !promoConfig.enabled) return null;
  const MONTH_NAMES_SHORT = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  const payMonths = Math.max(1, Math.round(Number(promoConfig.payMonths || 2)));
  const freeMonths = Math.max(0, Math.round(Number(promoConfig.freeMonths || 0)));
  const totalCovered = payMonths + freeMonths;

  const basePerMonth = Number(customer.basePackagePrice || customer.packagePrice || 180000);
  const openBill = bills.find(b => b.status === "unpaid" || b.status === "pending");
  const fallbackYm = `${Math.max(2027, now.getFullYear())}-${String((now.getFullYear() < 2027 || (now.getFullYear() === 2027 && now.getMonth() < 2)) ? 3 : (now.getMonth() + 1)).padStart(2, "0")}`;
  const startYm = openBill?.billingMonth || fallbackYm;
  const parts = startYm.split("-");
  let y = parseInt(parts[0], 10) || 2027;
  let mIdx = Math.max(0, (parseInt(parts[1], 10) || 3) - 1);

  const paidSet = new Set(bills.filter(b => b.status === "paid").map(b => b.billingMonth));
  const coveredBillingMonths = [];
  let safety = 0;
  while (coveredBillingMonths.length < totalCovered && safety < 48) {
    const ym = `${y}-${String(mIdx + 1).padStart(2, "0")}`;
    if (!paidSet.has(ym)) {
      coveredBillingMonths.push(ym);
    }
    mIdx += 1;
    if (mIdx > 11) {
      mIdx = 0;
      y += 1;
    }
    safety += 1;
  }

  const fmtYmShort = (ym) => {
    const [yy, mm] = String(ym || "").split("-");
    const idx = Math.max(0, Math.min(11, (parseInt(mm, 10) || 1) - 1));
    return `${MONTH_NAMES_SHORT[idx]} ${yy}`;
  };

  const firstLateFee = Number(openBill?.lateFee || 0);
  const firstNetflix = Number(openBill?.netflixAmount || 0);
  const firstExtra = Number(openBill?.extraAddonAmount || 0);
  const firstRefDisc = Number(openBill?.referralDiscount || 0);

  const paidMonthsBaseTotal = payMonths * basePerMonth;
  const freeBonusSavings = freeMonths * basePerMonth;
  const totalAmount = Math.max(0, paidMonthsBaseTotal + firstLateFee + firstNetflix + firstExtra - firstRefDisc);

  const startLabel = fmtYmShort(coveredBillingMonths[0]);
  const endLabel = fmtYmShort(coveredBillingMonths[coveredBillingMonths.length - 1]);
  const firstFreeYm = freeMonths > 0 ? coveredBillingMonths[payMonths] : "";
  const lastFreeYm = freeMonths > 0 ? coveredBillingMonths[coveredBillingMonths.length - 1] : "";
  const freeMonthsRangeLabel = freeMonths > 0
    ? (firstFreeYm === lastFreeYm ? fmtYmShort(firstFreeYm) : `${fmtYmShort(firstFreeYm)} – ${fmtYmShort(lastFreeYm)}`)
    : "";

  return {
    isMultiMonthBundle: true,
    billingMonth: coveredBillingMonths[0],
    coveredBillingMonths,
    paidMonthsCount: payMonths,
    freeMonthsCount: freeMonths,
    totalMonthsCovered: totalCovered,
    promoTitle: promoConfig.title || "Promo Bayar Sekaligus Hemat",
    promoBundleLabel: freeMonths > 0
      ? `Bayar ${payMonths} Bln + Gratis ${freeMonths} Bln`
      : `Bayar ${payMonths} Bulan Sekaligus`,
    monthLabel: `${startLabel} – ${endLabel} (${totalCovered} Bln)`,
    freeMonthsRangeLabel,
    baseAmount: paidMonthsBaseTotal,
    netflixAmount: firstNetflix,
    netflixLabel: openBill?.netflixLabel || "",
    extraAddonAmount: firstExtra,
    extraAddonLabel: openBill?.extraAddonLabel || "",
    lateFee: firstLateFee,
    referralDiscount: firstRefDisc,
    freeBonusSavings,
    totalAmount,
    dueDateReadable: openBill?.dueDateReadable || `15 ${startLabel}`
  };
}

export async function updateCustomerBackupPhone(ticketId, backupPhone, previousBackupPhone = "") {
  const cleanTicket = String(ticketId || "").trim().toUpperCase();
  const cleanPhone = String(backupPhone || "").trim();
  const digits = cleanPhone.replace(/[^0-9]/g, "");
  if (!cleanTicket) {
    return { success: false, message: "ID tiket tidak ditemukan." };
  }
  if (cleanPhone && (digits.length < 9 || digits.length > 16)) {
    return { success: false, message: "Nomor WA cadangan tidak valid (minimal 9 digit angka)." };
  }

  const nowIso = new Date().toISOString();
  let fsOk = false;
  let srvOk = false;

  if (isFirestoreAvailable && db) {
    try {
      await updateDoc(doc(db, "registrations", cleanTicket), {
        backupPhone: cleanPhone,
        updatedAt: nowIso
      });
      fsOk = true;
    } catch {}
  }

  try {
    const res = await fetch("/api/account/update-backup-phone", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ticketId: cleanTicket, backupPhone: cleanPhone })
    });
    if (res.ok) srvOk = true;
  } catch {}

  if ((fsOk || srvOk) && cleanPhone !== String(previousBackupPhone || "").trim()) {
    appendCustomerActivityLog(cleanTicket, {
      action: "customer_backup_phone_updated",
      label: "Nomor WA Cadangan Diperbarui",
      detail: cleanPhone ? `No. WA cadangan: ${cleanPhone}` : "No. WA cadangan dihapus",
      actor: "Pelanggan",
      timestamp: nowIso
    });
  }

  return {
    success: fsOk || srvOk,
    backupPhone: cleanPhone,
    updatedAt: nowIso
  };
}

export async function submitPackageChangeRequest(ticketId, upgradeObj) {
  const cleanTicket = String(ticketId || "").toUpperCase();
  if (!cleanTicket || !upgradeObj) return { success: false };
  const payload = {
    ...upgradeObj,
    status: "pending",
    requestedAt: new Date().toISOString()
  };

  let fsOk = false;
  let srvOk = false;
  if (isFirestoreAvailable && db) {
    try {
      await updateDoc(doc(db, "registrations", cleanTicket), {
        pendingPackageChange: payload,
        updatedAt: new Date().toISOString()
      });
      fsOk = true;
    } catch {}
  }
  try {
    const res = await fetch("/api/account/upgrade-package", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ticketId: cleanTicket, upgradeRequest: payload })
    });
    if (res.ok) srvOk = true;
  } catch {}

  if (fsOk || srvOk) {
    appendCustomerActivityLog(cleanTicket, {
      action: "package_upgrade_requested",
      label: "Pengajuan Ubah Paket / Bonus Netflix",
      detail: `${payload.targetPackageName || ""}${payload.netflixBonus?.label && payload.netflixBonus.key !== "none" ? ` + ${payload.netflixBonus.label}` : ""} (Rp ${Number(payload.targetPackagePrice || 0).toLocaleString("id-ID")}/bln)`,
      actor: "Pelanggan"
    });
  }

  return { success: fsOk || srvOk, upgradeRequest: payload };
}

export async function updateCustomerAccountEmail(ticketId, email, options = {}) {
  const cleanTicket = String(ticketId || "").trim().toUpperCase();
  const confirmOnly = Boolean(options?.confirmOnly);
  const previousEmail = String(options?.previousEmail || "").trim().toLowerCase();
  const normalizedEmail = String(email !== undefined && email !== null ? email : previousEmail).trim().toLowerCase();
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  if (!cleanTicket || !normalizedEmail || normalizedEmail.length < 5 || normalizedEmail.length > 160 || !emailPattern.test(normalizedEmail)) {
    return {
      success: false,
      message: "Format alamat email tidak valid. Contoh: nama@gmail.com"
    };
  }

  const nowIso = new Date().toISOString();
  const isChanged = !confirmOnly || normalizedEmail !== previousEmail;
  const fsPatch = {
    emailConfirmedAt: nowIso,
    updatedAt: nowIso
  };
  if (isChanged) {
    fsPatch.email = normalizedEmail;
  }

  let fsOk = false;
  let srvOk = false;
  let srvMessage = "";

  if (isFirestoreAvailable && db) {
    try {
      await updateDoc(doc(db, "registrations", cleanTicket), fsPatch);
      fsOk = true;
    } catch {}
  }

  try {
    const res = await fetch("/api/account/update-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ticketId: cleanTicket,
        email: normalizedEmail,
        confirmOnly
      })
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json?.success) {
      srvOk = true;
    } else if (json?.message) {
      srvMessage = json.message;
    }
  } catch {}

  if ((fsOk || srvOk) && isChanged) {
    appendCustomerActivityLog(cleanTicket, {
      action: "customer_email_updated",
      label: "Email Pelanggan Diperbarui",
      detail: previousEmail ? `${previousEmail} -> ${normalizedEmail}` : `Ditambahkan: ${normalizedEmail}`,
      actor: "Pelanggan",
      timestamp: nowIso
    });
  }

  return {
    success: fsOk || srvOk,
    email: normalizedEmail,
    emailConfirmedAt: nowIso,
    updated: isChanged,
    message: fsOk || srvOk ? "" : (srvMessage || "Gagal memperbarui alamat email. Silakan coba lagi.")
  };
}

const REFERRAL_INVITE_STORAGE_KEY = "ashtatic_invited_ref_code";

export function extractReferralCodeFromLocation() {
  if (typeof window === "undefined") return "";
  try {
    const params = new URLSearchParams(window.location.search || "");
    const raw =
      params.get("ref") ||
      params.get("referral") ||
      params.get("kode") ||
      params.get("invite") ||
      params.get("code") ||
      "";
    if (raw && raw.trim()) return raw.trim().toUpperCase();
    const hash = String(window.location.hash || "");
    const hashMatch = hash.match(/(?:ref|referral|kode)=([A-Za-z0-9_-]{4,32})/i);
    return hashMatch ? hashMatch[1].trim().toUpperCase() : "";
  } catch {
    return "";
  }
}

export function captureReferralCodeFromUrl() {
  const fromUrl = extractReferralCodeFromLocation();
  if (fromUrl && typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(REFERRAL_INVITE_STORAGE_KEY, fromUrl);
    } catch {}
  }
  return fromUrl;
}

export function getSavedReferralInviteCode() {
  const fromUrl = captureReferralCodeFromUrl();
  if (fromUrl) return fromUrl;
  if (typeof localStorage === "undefined") return "";
  try {
    return String(localStorage.getItem(REFERRAL_INVITE_STORAGE_KEY) || "").trim().toUpperCase();
  } catch {
    return "";
  }
}

export function clearSavedReferralInviteCode() {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.removeItem(REFERRAL_INVITE_STORAGE_KEY);
  } catch {}
}

captureReferralCodeFromUrl();

export async function stopCustomerAddon(ticketId, addonType = "netflix", currentAddonObj = {}, options = {}) {
  const cleanTicket = String(ticketId || "").trim().toUpperCase();
  const resolvedType = addonType === "extra" ? "extra" : "netflix";
  if (!cleanTicket) return { success: false, message: "ID tiket tidak ditemukan." };

  const nowIso = new Date().toISOString();
  const fieldName = resolvedType === "extra" ? "extraAddon" : "netflixBonus";
  const resolvedVia = String(options?.via || "account_popup");
  const nextAddon = {
    ...(currentAddonObj || {}),
    status: "cancelled",
    cancelledAt: nowIso,
    lastDecisionAt: nowIso,
    cancelledVia: resolvedVia,
    cancelReason: String(options?.reason || "customer_stopped_before_expiry")
  };

  let fsOk = false;
  let srvOk = false;

  if (isFirestoreAvailable && db) {
    try {
      await updateDoc(doc(db, "registrations", cleanTicket), {
        [fieldName]: nextAddon,
        updatedAt: nowIso
      });
      fsOk = true;
    } catch {}
  }

  try {
    const res = await fetch("/api/account/addon-decision", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ticketId: cleanTicket,
        addonType: resolvedType,
        action: "stop",
        via: resolvedVia,
        reason: nextAddon.cancelReason
      })
    });
    if (res.ok) srvOk = true;
  } catch {}

  if (fsOk || srvOk) {
    appendCustomerActivityLog(cleanTicket, {
      action: resolvedType === "extra" ? "extra_addon_stopped" : "netflix_addon_stopped",
      label: resolvedType === "extra" ? "Paket Add-on Dihentikan Pelanggan" : "Paket Netflix Dihentikan Pelanggan",
      detail: `${nextAddon.label || (resolvedType === "extra" ? "Add-on Hiburan / YouTube" : "Bonus Netflix")} dihentikan melalui ${resolvedVia === "email_h3_button" ? "tombol Email H-3" : "notifikasi H-3"}`,
      actor: "Pelanggan",
      timestamp: nowIso
    });
  }

  return { success: fsOk || srvOk, addonType: resolvedType, [fieldName]: nextAddon };
}

export async function notifyAddonExpiryH3Email(payload = {}) {
  try {
    const res = await fetch("/api/notify/addon-expiry-h3", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...payload,
        baseSiteUrl: payload.baseSiteUrl || (typeof window !== "undefined" ? window.location.origin : "")
      })
    });
    return await res.json();
  } catch (err) {
    return { success: false, error: err?.message || "network_error" };
  }
}

export async function notifyAdminAddonDecisionEmail(payload = {}) {
  try {
    const res = await fetch("/api/notify/addon-decision", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...payload,
        baseSiteUrl: payload.baseSiteUrl || (typeof window !== "undefined" ? window.location.origin : "")
      })
    });
    return await res.json();
  } catch (err) {
    return { success: false, error: err?.message || "network_error" };
  }
}

export async function resolvePackageChangeRequest(ticketId, upgradeObj, approve, adminNote = "", adminToken = "", options = {}) {
  const cleanTicket = String(ticketId || "").toUpperCase();
  const nowIso = new Date().toISOString();
  const nowDate = new Date();
  const currMonthKey = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, "0")}`;
  const defaultBillingMonth = currMonthKey < QRIS_ACTIVE_START_MONTH ? QRIS_ACTIVE_START_MONTH : currMonthKey;

  const baseWifiPrice = Number(upgradeObj?.baseTargetPrice || upgradeObj?.targetPackagePrice || 180000);
  const addonPrice = Number(upgradeObj?.netflixBonus?.price || 0);
  const extraPrice = Number(upgradeObj?.extraAddon?.price || 0);
  const computedTotal = baseWifiPrice + addonPrice + extraPrice;
  const overridePrice = options?.overridePrice ? Number(options.overridePrice) : 0;
  const finalFirstMonthTotal = overridePrice > 0 ? overridePrice : (upgradeObj?.totalNewPrice ? Number(upgradeObj.totalNewPrice) : computedTotal);
  const startBillingMonth = upgradeObj?.netflixBonus?.startBillingMonth || upgradeObj?.extraAddon?.startBillingMonth || defaultBillingMonth;
  const nfDurationMonths = Math.max(1, Number(upgradeObj?.netflixBonus?.durationMonths || 1));
  const nfExpiresAt = new Date(nowDate.getTime() + nfDurationMonths * 30 * 24 * 60 * 60 * 1000).toISOString();
  const credentials = options?.netflixCredentials || upgradeObj?.netflixCredentials || null;

  const nextReq = {
    ...(upgradeObj || {}),
    baseTargetPrice: baseWifiPrice,
    targetPackagePrice: baseWifiPrice,
    totalNewPrice: finalFirstMonthTotal,
    status: approve ? "approved" : "rejected",
    resolvedAt: nowIso,
    adminNote: String(adminNote || "")
  };

  const fsUpdate = {
    pendingPackageChange: nextReq,
    updatedAt: nowIso
  };
  if (approve && (upgradeObj?.targetPackageId || upgradeObj?.netflixBonus || upgradeObj?.extraAddon)) {
    if (upgradeObj?.targetPackageId) {
      fsUpdate.packageId = upgradeObj.targetPackageId;
      fsUpdate.packageName = upgradeObj.targetPackageName;
      fsUpdate.packageSpeed = upgradeObj.targetPackageSpeed;
    }
    fsUpdate.basePackagePrice = baseWifiPrice;
    // Tarif bulanan pokok WiFi tetap terpisah agar paket Netflix / add-on berdurasi ditagih sesuai durasinya
    fsUpdate.packagePrice = baseWifiPrice;
    if (upgradeObj?.netflixBonus && upgradeObj.netflixBonus.key && upgradeObj.netflixBonus.key !== "none") {
      fsUpdate.netflixBonus = {
        ...upgradeObj.netflixBonus,
        price: addonPrice,
        startBillingMonth,
        status: "active",
        activatedAt: nowIso,
        expiresAt: nfExpiresAt,
        credentials: credentials ? { ...credentials, updatedAt: nowIso } : undefined
      };
      if (!fsUpdate.netflixBonus.credentials) delete fsUpdate.netflixBonus.credentials;
    } else if (upgradeObj?.netflixBonus?.key === "none") {
      fsUpdate.netflixBonus = null;
    }

    if (upgradeObj?.extraAddon && upgradeObj.extraAddon.key && upgradeObj.extraAddon.key !== "none") {
      const exDurationMonths = Math.max(1, Number(upgradeObj.extraAddon.durationMonths || 1));
      fsUpdate.extraAddon = {
        ...upgradeObj.extraAddon,
        price: extraPrice,
        startBillingMonth,
        status: "active",
        activatedAt: nowIso,
        expiresAt: new Date(nowDate.getTime() + exDurationMonths * 30 * 24 * 60 * 60 * 1000).toISOString()
      };
    } else if (upgradeObj?.extraAddon?.key === "none") {
      fsUpdate.extraAddon = null;
    }
  }

  let fsOk = false;
  let srvOk = false;
  if (isFirestoreAvailable && db) {
    try {
      await updateDoc(doc(db, "registrations", cleanTicket), fsUpdate);
      fsOk = true;
    } catch {}
  }
  try {
    const res = await fetch(`/api/admin/upgrades/${encodeURIComponent(cleanTicket)}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${adminToken}`
      },
      body: JSON.stringify({
        approve: Boolean(approve),
        adminNote,
        overridePrice: finalFirstMonthTotal,
        startBillingMonth,
        netflixCredentials: credentials
      })
    });
    if (res.ok) srvOk = true;
  } catch {}

  if (fsOk || srvOk) {
    const netflixLabel = upgradeObj?.netflixBonus && upgradeObj.netflixBonus.key !== "none"
      ? upgradeObj.netflixBonus.label
      : "";
    const extraLabel = upgradeObj?.extraAddon && upgradeObj.extraAddon.key !== "none"
      ? upgradeObj.extraAddon.label
      : "";
    appendCustomerActivityLog(cleanTicket, {
      action: approve ? "package_upgrade_approved" : "package_upgrade_rejected",
      label: approve ? "Ubah Paket / Add-on Disetujui" : "Pengajuan Paket Ditolak",
      detail: `${upgradeObj?.targetPackageName || ""} (Rp ${baseWifiPrice.toLocaleString("id-ID")}/bln)${netflixLabel ? ` + ${netflixLabel}` : ""}${extraLabel ? ` + ${extraLabel}` : ""}`,
      actor: "Admin",
      timestamp: nowIso
    });
    notifyCustomerUpdateEmail({
      type: "package_upgrade",
      toEmail: options?.customerEmail || "",
      customerName: options?.customerName || "Pelanggan",
      subscriptionId: options?.subscriptionId || cleanTicket,
      ticketId: cleanTicket,
      approve: Boolean(approve),
      targetPackageName: upgradeObj?.targetPackageName || "",
      targetPackageSpeed: upgradeObj?.targetPackageSpeed || "",
      targetPackagePrice: finalFirstMonthTotal,
      netflixLabel,
      netflixAddonPrice: addonPrice,
      extraAddonLabel: extraLabel,
      extraAddonPrice: extraPrice,
      netflixCredentials: credentials,
      adminNote
    }, adminToken).catch(() => {});
  }

  return { success: fsOk || srvOk, fsUpdate };
}

/**
 * ADMIN: SIMPAN / PERBARUI DETAIL LOGIN AKUN NETFLIX KE BRANKAS PELANGGAN (NETFLIX LOCKER)
 */
export async function saveNetflixLockerCredentials(ticketId, currentNetflixBonus = {}, credentialsObj = {}, adminToken = "") {
  const cleanTicket = String(ticketId || "").toUpperCase();
  if (!cleanTicket) return { success: false };
  const nowIso = new Date().toISOString();
  const nextBonus = {
    ...(currentNetflixBonus || {}),
    credentials: {
      email: String(credentialsObj.email || "").trim(),
      password: String(credentialsObj.password || "").trim(),
      profileName: String(credentialsObj.profileName || "").trim(),
      pin: String(credentialsObj.pin || "").trim(),
      updatedAt: nowIso
    }
  };

  let fsOk = false;
  let srvOk = false;
  if (isFirestoreAvailable && db) {
    try {
      await updateDoc(doc(db, "registrations", cleanTicket), {
        netflixBonus: nextBonus,
        updatedAt: nowIso
      });
      fsOk = true;
    } catch {}
  }
  try {
    const res = await fetch(`/api/admin/netflix-locker/${encodeURIComponent(cleanTicket)}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${adminToken}`
      },
      body: JSON.stringify({ credentials: nextBonus.credentials })
    });
    if (res.ok) srvOk = true;
  } catch {}

  if (fsOk || srvOk) {
    appendCustomerActivityLog(cleanTicket, {
      action: "netflix_locker_updated",
      label: "Detail Akun Netflix (Brankas) Diperbarui",
      detail: `Profil: ${nextBonus.credentials.profileName || "-"}`,
      actor: "Admin",
      timestamp: nowIso
    });
  }
  return { success: fsOk || srvOk, netflixBonus: nextBonus };
}

export async function grantReferralReward(referredTicketId, referrerCustomer, adminToken = "") {
  const refTicket = String(referrerCustomer?.ticketId || "").toUpperCase();
  const childTicket = String(referredTicketId || "").toUpperCase();
  if (!refTicket || !childTicket) return { success: false };

  const nextCount = Number(referrerCustomer?.referralRewardCount || 0) + 1;
  const nowIso = new Date().toISOString();
  let fsOk = false;
  let srvOk = false;

  if (isFirestoreAvailable && db) {
    try {
      await Promise.all([
        updateDoc(doc(db, "registrations", refTicket), {
          referralRewardCount: nextCount,
          updatedAt: nowIso
        }),
        updateDoc(doc(db, "registrations", childTicket), {
          referralRewardGrantedFor: true,
          updatedAt: nowIso
        })
      ]);
      fsOk = true;
    } catch {}
  }

  try {
    const res = await fetch("/api/admin/referral/grant", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${adminToken}`
      },
      body: JSON.stringify({ referredTicketId: childTicket, referrerTicketId: refTicket })
    });
    if (res.ok) srvOk = true;
  } catch {}

  return { success: fsOk || srvOk, nextCount };
}

// ============================================================================
// FITUR LIVE CHAT CUSTOMER SERVICE (WHATSAPP-STYLE, REAL-TIME, 2M & 5M TIMER)
// ============================================================================

export const CS_TWO_MINUTE_MS = 2 * 60 * 1000;
export const CS_FIVE_MINUTE_MS = 5 * 60 * 1000;

export function subscribeCustomerCsChat(ticketId, callback) {
  const cleanTicket = String(ticketId || "").trim().toUpperCase();
  if (!cleanTicket || typeof callback !== "function") return () => {};
  if (isFirestoreAvailable && db) {
    return onSnapshot(doc(db, "cs_chats", cleanTicket), (snap) => {
      if (!snap.exists()) {
        callback(null);
        return;
      }
      const data = snap.data() || {};
      callback({ ...data, ticketId: data.ticketId || snap.id });
    }, () => {
      // Fallback bila onSnapshot error
    });
  }
  return () => {};
}

export function subscribeAllAdminCsChats(callback) {
  if (typeof callback !== "function") return () => {};
  if (isFirestoreAvailable && db) {
    return onSnapshot(collection(db, "cs_chats"), (snap) => {
      const list = snap.docs.map(d => {
        const data = d.data() || {};
        return { ...data, ticketId: data.ticketId || d.id };
      });
      list.sort((a, b) => Number(b.lastMessageAtMs || 0) - Number(a.lastMessageAtMs || 0));
      callback(list);
    }, () => {
      // Fallback
    });
  }
  return () => {};
}

export async function getCustomerCsChatSnapshot(ticketId) {
  const cleanTicket = String(ticketId || "").trim().toUpperCase();
  if (!cleanTicket) return null;
  if (isFirestoreAvailable && db) {
    try {
      const snap = await getDoc(doc(db, "cs_chats", cleanTicket));
      if (snap.exists()) {
        return { ...(snap.data() || {}), ticketId: cleanTicket };
      }
    } catch {}
  }
  try {
    const res = await fetch(`/api/cs/chats?ticketId=${encodeURIComponent(cleanTicket)}`);
    const json = await res.json();
    if (json?.success && json.data) return json.data;
  } catch {}
  return null;
}

export async function sendCsChatMessage({
  ticketId,
  subscriptionId = "",
  customerName = "",
  customerPhone = "",
  customerEmail = "",
  packageName = "",
  sender = "customer",
  senderName = "",
  text = "",
  replyTo = null,
  existingChat = null
} = {}) {
  const cleanTicket = String(ticketId || "").trim().toUpperCase();
  const cleanText = String(text || "").trim();
  const role = sender === "admin" ? "admin" : "customer";
  if (!cleanTicket || !cleanText) return { success: false, message: "Pesan tidak boleh kosong." };

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const msgId = `msg_${nowMs}_${Math.random().toString(36).slice(2, 6)}`;
  const resolvedSenderName = String(senderName || (role === "admin" ? "Admin CS Ashtatic" : customerName || "Pelanggan")).trim();
  const cleanReply = replyTo && replyTo.text
    ? {
        id: String(replyTo.id || ""),
        sender: String(replyTo.sender || ""),
        senderName: String(replyTo.senderName || ""),
        text: String(replyTo.text || "").slice(0, 220)
      }
    : null;

  const newMessage = {
    id: msgId,
    sender: role,
    senderName: resolvedSenderName,
    text: cleanText,
    replyTo: cleanReply,
    createdAtIso: nowIso,
    createdAtMs: nowMs
  };

  let baseChat = existingChat;
  if (!baseChat && isFirestoreAvailable && db) {
    try {
      const snap = await getDoc(doc(db, "cs_chats", cleanTicket));
      if (snap.exists()) baseChat = snap.data() || null;
    } catch {}
  }

  const prevMessages = Array.isArray(baseChat?.messages) ? baseChat.messages : [];
  const nextMessages = [...prevMessages, newMessage].slice(-250);
  const nextPayload = {
    ticketId: cleanTicket,
    subscriptionId: String(subscriptionId || baseChat?.subscriptionId || cleanTicket),
    customerName: String(customerName || baseChat?.customerName || "Pelanggan"),
    customerPhone: String(customerPhone || baseChat?.customerPhone || "-"),
    customerEmail: String(customerEmail || baseChat?.customerEmail || ""),
    packageName: String(packageName || baseChat?.packageName || "-"),
    status: "active",
    lastMessageId: msgId,
    lastMessageSender: role,
    lastMessageText: cleanText.slice(0, 300),
    lastMessageAtIso: nowIso,
    lastMessageAtMs: nowMs,
    turnId: `${role}_${msgId}`,
    twoMinReminderSentForTurn: "",
    twoMinReminderSentAt: "",
    autoCloseAtMs: role === "admin" ? nowMs + CS_FIVE_MINUTE_MS : 0,
    customerCloseRequested: false,
    unreadByAdmin: role === "customer" ? Number(baseChat?.unreadByAdmin || 0) + 1 : 0,
    unreadByCustomer: role === "admin" ? Number(baseChat?.unreadByCustomer || 0) + 1 : 0,
    startedAt: baseChat?.startedAt || nowIso,
    updatedAt: nowIso,
    messages: nextMessages
  };

  let fsOk = false;
  let srvOk = false;

  if (isFirestoreAvailable && db) {
    try {
      await setDoc(doc(db, "cs_chats", cleanTicket), nextPayload);
      fsOk = true;
    } catch {}
  }

  const syncBody = JSON.stringify({
    ticketId: cleanTicket,
    subscriptionId: nextPayload.subscriptionId,
    customerName: nextPayload.customerName,
    customerPhone: nextPayload.customerPhone,
    customerEmail: nextPayload.customerEmail,
    packageName: nextPayload.packageName,
    sender: role,
    senderName: resolvedSenderName,
    text: cleanText,
    replyTo: cleanReply
  });

  if (fsOk) {
    // Firestore sudah berhasil realtime -> sinkronkan server di background agar tombol kirim instan
    fetch("/api/cs/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: syncBody
    }).catch(() => {});
  } else {
    try {
      const res = await fetch("/api/cs/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: syncBody
      });
      if (res.ok) srvOk = true;
    } catch {}
  }

  if (role === "customer") {
    // Kirim notifikasi email langsung ke Admin CS via Netlify/Express API
    fetch("/api/cs/notify-message", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ticketId: cleanTicket,
        subscriptionId: nextPayload.subscriptionId,
        customerName: nextPayload.customerName,
        customerPhone: nextPayload.customerPhone,
        customerEmail: nextPayload.customerEmail,
        sender: "customer",
        messageText: cleanText,
        replyTo: cleanReply
      })
    }).catch(() => {});
  }

  return { success: fsOk || srvOk, data: nextPayload, message: newMessage };
}

export async function markCsChatRead(ticketId, readerRole = "customer") {
  const cleanTicket = String(ticketId || "").trim().toUpperCase();
  if (!cleanTicket || !isFirestoreAvailable || !db) return;
  const field = readerRole === "admin" ? { unreadByAdmin: 0 } : { unreadByCustomer: 0 };
  try {
    await updateDoc(doc(db, "cs_chats", cleanTicket), field);
  } catch {}
}

export async function endCsConversation({ ticketId, endedBy = "admin", chatSnapshot = null, authToken = "" } = {}) {
  const cleanTicket = String(ticketId || chatSnapshot?.ticketId || "").trim().toUpperCase();
  if (!cleanTicket) return { success: false };

  let snapToSend = chatSnapshot;
  if (!snapToSend && isFirestoreAvailable && db) {
    try {
      const snap = await getDoc(doc(db, "cs_chats", cleanTicket));
      if (snap.exists()) snapToSend = { ...(snap.data() || {}), ticketId: cleanTicket };
    } catch {}
  }

  // Tandai customerCloseRequested sebelum hapus bila ditutup dari sisi pelanggan agar rules mengizinkan delete REST
  if (endedBy === "customer" && !authToken && isFirestoreAvailable && db) {
    try {
      await updateDoc(doc(db, "cs_chats", cleanTicket), {
        customerCloseRequested: true,
        updatedAt: new Date().toISOString()
      });
    } catch {}
  }

  let apiResult = null;
  try {
    const headers = { "Content-Type": "application/json" };
    if (authToken) headers.Authorization = `Bearer ${authToken}`;
    const res = await fetch("/api/cs/end", {
      method: "POST",
      headers,
      body: JSON.stringify({
        ticketId: cleanTicket,
        endedBy,
        chatSnapshot: snapToSend
      })
    });
    apiResult = await res.json().catch(() => null);
  } catch {}

  if (isFirestoreAvailable && db && (!apiResult || !apiResult.deletedRemote)) {
    try {
      await deleteDoc(doc(db, "cs_chats", cleanTicket));
    } catch {}
  }

  return apiResult || { success: true };
}

export async function triggerCsWatchdog() {
  try {
    const res = await fetch("/api/cs/watchdog", { method: "POST" });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

/**
 * DIAGNOSA KONEKSI & SIMPAN RIWAYAT SPEED TEST PELANGGAN (MAKS 12 ENTRI)
 */
export function evaluateSpeedDiagnostics(speedRes = {}, subscribedSpeedStr = "150 Mbps") {
  const ping = Number(speedRes.pingMs || 0);
  const jitter = Number(speedRes.jitterMs || 0);
  const dl = Number(speedRes.downloadMbps || 0);
  const pkgMatch = String(subscribedSpeedStr || "").match(/(\d+)/);
  const pkgMbps = pkgMatch ? Number(pkgMatch[1]) : 150;

  let tone = "emerald";
  let title = "Koneksi Optimal & Stabil";
  let advice = "Latensi rendah dan kecepatan unduh lancar untuk streaming HD/4K, rapat online, serta gaming.";

  if (dl < 5 || ping > 120) {
    tone = "rose";
    title = "Koneksi Terdeteksi Lambat / Latensi Tinggi";
    advice = "Coba dekatkan perangkat ke modem WiFi AirPro, hindari penghalang tembok tebal, atau restart modem 10 detik lalu uji ulang.";
  } else if (dl < 20 || ping > 55 || jitter > 25) {
    tone = "amber";
    title = "Koneksi Normal (Bisa Dioptimalkan)";
    advice = "Koneksi cukup stabil untuk pemakaian harian. Jika terasa tersendat saat ramai perangkat, pertimbangkan cek perangkat aktif di atas.";
  }

  return {
    pingMs: ping,
    jitterMs: jitter,
    downloadMbps: dl,
    packageTargetMbps: pkgMbps,
    tone,
    title,
    advice,
    testedAt: speedRes.testedAt || new Date().toISOString()
  };
}

export async function saveCustomerSpeedTestHistory(ticketId, speedRes = {}, existingHistory = []) {
  const cleanTicket = String(ticketId || "").trim().toUpperCase();
  if (!cleanTicket) return { success: false, speedTestHistory: existingHistory };

  const diag = evaluateSpeedDiagnostics(speedRes);
  const entry = {
    pingMs: diag.pingMs,
    jitterMs: diag.jitterMs,
    downloadMbps: diag.downloadMbps,
    qualityTitle: diag.title,
    testedAt: diag.testedAt
  };
  const nextHistory = [entry, ...(Array.isArray(existingHistory) ? existingHistory : [])].slice(0, 12);
  const nowIso = new Date().toISOString();

  let fsOk = false;
  let srvOk = false;

  if (isFirestoreAvailable && db) {
    try {
      await updateDoc(doc(db, "registrations", cleanTicket), {
        speedTestHistory: nextHistory,
        updatedAt: nowIso
      });
      fsOk = true;
    } catch {}
  }

  try {
    const res = await fetch("/api/account/speedtest", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ticketId: cleanTicket, entry })
    });
    if (res.ok) srvOk = true;
  } catch {}

  if (fsOk || srvOk) {
    appendCustomerActivityLog(cleanTicket, {
      action: "speedtest_recorded",
      label: "Tes Kecepatan & Diagnosa WiFi",
      detail: `Download ${entry.downloadMbps} Mbps • Ping ${entry.pingMs} ms • Jitter ${entry.jitterMs} ms`,
      actor: "Pelanggan",
      timestamp: nowIso
    });
  }

  return { success: fsOk || srvOk, entry, speedTestHistory: nextHistory };
}

// ============================================================================
// FITUR #1: PINPOINT GPS, PETA JANGKAUAN BTS & RUTE TEKNISI GOOGLE MAPS
// ============================================================================

export function parseCoordinatesString(coordStr) {
  const raw = String(coordStr || "").trim();
  if (!raw) return null;
  const m = raw.match(/(-?\d{1,3}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)/);
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  const latFixed = Number(lat.toFixed(6));
  const lngFixed = Number(lng.toFixed(6));
  return {
    lat: latFixed,
    lng: lngFixed,
    coordText: `${latFixed}, ${lngFixed}`,
    mapsPinUrl: `https://maps.google.com/?q=${latFixed},${lngFixed}`,
    mapsDirUrl: `https://www.google.com/maps/dir/?api=1&destination=${latFixed},${lngFixed}`,
    osmEmbedUrl: buildOsmEmbedUrl(latFixed, lngFixed)
  };
}

export function buildOsmEmbedUrl(lat, lng, delta = 0.008) {
  const nLat = Number(lat);
  const nLng = Number(lng);
  if (!Number.isFinite(nLat) || !Number.isFinite(nLng)) return "";
  const minLng = (nLng - delta).toFixed(6);
  const minLat = (nLat - delta).toFixed(6);
  const maxLng = (nLng + delta).toFixed(6);
  const maxLat = (nLat + delta).toFixed(6);
  return `https://www.openstreetmap.org/export/embed.html?bbox=${minLng}%2C${minLat}%2C${maxLng}%2C${maxLat}&layer=mapnik&marker=${nLat.toFixed(6)}%2C${nLng.toFixed(6)}`;
}

export function buildTechnicianMapsRouteUrl(coordinates = "", address = "") {
  const parsed = parseCoordinatesString(coordinates);
  if (parsed) return parsed.mapsDirUrl;
  const cleanAddr = String(address || "").trim();
  if (!cleanAddr) return "";
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(cleanAddr)}`;
}

export function calculateHaversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (Number(deg) * Math.PI) / 180;
  const dLat = toRad(Number(lat2) - Number(lat1));
  const dLng = toRad(Number(lng2) - Number(lng1));
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return 6371 * c;
}

export function evaluateGpsCoverage(lat, lng, areasList = []) {
  const nLat = Number(lat);
  const nLng = Number(lng);
  if (!Number.isFinite(nLat) || !Number.isFinite(nLng)) return null;
  const list = Array.isArray(areasList) && areasList.length > 0 ? areasList : DEFAULT_COVERAGE_AREAS;

  const withCoords = list
    .filter(a => Number.isFinite(Number(a?.lat)) && Number.isFinite(Number(a?.lng)))
    .map(a => {
      const distKm = calculateHaversineKm(nLat, nLng, Number(a.lat), Number(a.lng));
      const radiusKm = Math.max(1, Number(a.radiusKm || 8));
      return {
        ...a,
        radiusKm,
        distanceKm: Number(distKm.toFixed(2)),
        inRadius: distKm <= radiusKm
      };
    })
    .sort((a, b) => a.distanceKm - b.distanceKm);

  if (withCoords.length === 0) return null;
  const nearest = withCoords[0];
  let signalTier = "far";
  if (nearest.status !== "segera" && nearest.distanceKm <= nearest.radiusKm * 0.65) {
    signalTier = "strong";
  } else if (nearest.distanceKm <= nearest.radiusKm) {
    signalTier = "reachable";
  }

  return {
    nearestArea: nearest,
    distanceKm: nearest.distanceKm,
    radiusKm: nearest.radiusKm,
    signalTier,
    allDistances: withCoords.slice(0, 4)
  };
}

// ============================================================================
// FITUR #3: BROADCAST PENGUMUMAN RESMI & NOTIFIKASI PUSH PWA PELANGGAN
// ============================================================================

export async function getBroadcastAnnouncements() {
  if (isFirestoreAvailable && db) {
    try {
      const snap = await getDoc(doc(db, "settings", "broadcast_announcements"));
      if (snap.exists() && Array.isArray(snap.data()?.items)) {
        return snap.data().items;
      }
    } catch {}
  }
  try {
    const res = await fetch("/api/broadcasts");
    if (res.ok && (res.headers.get("content-type") || "").includes("application/json")) {
      const json = await res.json();
      if (json?.success && Array.isArray(json.items)) return json.items;
    }
  } catch {}
  return [];
}

export async function saveBroadcastAnnouncements(items = [], adminToken = "") {
  const cleanItems = (Array.isArray(items) ? items : []).slice(0, 30);
  let fsOk = false;
  let srvOk = false;
  if (isFirestoreAvailable && db) {
    try {
      await setDoc(doc(db, "settings", "broadcast_announcements"), {
        items: cleanItems,
        updatedAt: new Date().toISOString()
      }, { merge: true });
      fsOk = true;
    } catch {}
  }
  try {
    const res = await fetch("/api/admin/broadcasts", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${adminToken}`
      },
      body: JSON.stringify({ items: cleanItems })
    });
    if (res.ok) srvOk = true;
  } catch {}
  return { success: fsOk || srvOk, items: cleanItems };
}

export function subscribeBroadcastAnnouncements(onChange) {
  getBroadcastAnnouncements().then(items => {
    if (typeof onChange === "function") onChange(items);
  });
  if (isFirestoreAvailable && db) {
    try {
      return onSnapshot(doc(db, "settings", "broadcast_announcements"), (snap) => {
        if (snap.exists() && Array.isArray(snap.data()?.items) && typeof onChange === "function") {
          onChange(snap.data().items);
        }
      });
    } catch {}
  }
  return () => {};
}

export function doesBroadcastMatchCustomer(announcement, customer) {
  if (!announcement || announcement.active === false) return false;
  const targetType = String(announcement.targetType || "all").toLowerCase();
  const targetValue = String(announcement.targetValue || "").trim().toLowerCase();
  if (targetType === "all") return true;
  if (!customer) return false;

  const st = String(customer.status || "").toLowerCase();
  if (targetType === "active") return st === "selesai" || st === "aktif";
  if (targetType === "package") {
    const pkgHay = `${customer.packageId || ""} ${customer.packageName || ""} ${customer.packageSpeed || ""}`.toLowerCase();
    return targetValue ? pkgHay.includes(targetValue) : true;
  }
  if (targetType === "area") {
    const addrHay = `${customer.address || ""} ${customer.area || ""}`.toLowerCase();
    return targetValue ? addrHay.includes(targetValue) : true;
  }
  return true;
}

export async function sendBroadcastEmailNotification(payload = {}, adminToken = "") {
  try {
    const res = await fetch("/api/notify/customer-update", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${adminToken}`
      },
      body: JSON.stringify({
        type: "broadcast_announcement",
        ...payload
      })
    });
    return await res.json();
  } catch (err) {
    return { success: false, error: err?.message || "network_error" };
  }
}

export async function triggerBrowserPwaNotification(title, body, urlPath = "/akun") {
  if (typeof window === "undefined" || !("Notification" in window)) return false;
  if (Notification.permission !== "granted") return false;
  try {
    const options = {
      body: String(body || ""),
      icon: "/images/ashtatic-logo.png",
      badge: "/images/ashtatic-logo.png",
      tag: `ashtatic-bc-${Date.now()}`,
      data: { url: urlPath }
    };
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && typeof reg.showNotification === "function") {
        await reg.showNotification(String(title || "Info Ashtatic"), options);
        return true;
      }
    }
    new Notification(String(title || "Info Ashtatic"), options);
    return true;
  } catch {
    return false;
  }
}

// ============================================================================
// FITUR #4: DOMPET KOMISI REFERRAL & POIN LOYALTI "BAYAR TEPAT WAKTU"
// ============================================================================

export const ON_TIME_PAYMENT_POINTS = 100;
export const REFERRAL_LOYALTY_POINTS = 150;

export const LOYALTY_REWARDS = [
  {
    id: "turbo_boost_3d",
    type: "turbo_boost",
    title: "Turbo Boost +50 Mbps (3 Hari)",
    costPoints: 150,
    boostMbps: 50,
    durationDays: 3,
    badge: "+50 Mbps • 3 Hari",
    icon: "fa-bolt",
    desc: "Ajukan upgrade kecepatan sementara +50 Mbps selama 3 hari tanpa biaya tambahan."
  },
  {
    id: "disc_15k",
    type: "bill_discount",
    title: "Kupon Potongan Tagihan Rp 15.000",
    costPoints: 200,
    discountAmount: 15000,
    badge: "Diskon Rp 15.000",
    icon: "fa-ticket",
    desc: "Langsung menjadi voucher potongan Rp 15.000 untuk pembayaran tagihan QRIS."
  },
  {
    id: "disc_30k",
    type: "bill_discount",
    title: "Kupon Potongan Tagihan Rp 30.000",
    costPoints: 350,
    discountAmount: 30000,
    badge: "Diskon Rp 30.000",
    icon: "fa-sack-dollar",
    desc: "Potongan tagihan Rp 30.000 untuk pelanggan setia dengan riwayat bayar tepat waktu."
  }
];

export function computeCustomerLoyaltyWallet(customer, transactions = [], now = new Date()) {
  if (!customer) {
    return {
      onTimeCount: 0,
      onTimeStreak: 0,
      onTimePoints: 0,
      referralPoints: 0,
      bonusPoints: 0,
      totalEarnedPoints: 0,
      spentPoints: 0,
      availablePoints: 0,
      nextReward: LOYALTY_REWARDS[0],
      progressPercent: 0,
      pointsToNext: LOYALTY_REWARDS[0].costPoints,
      activeVouchers: [],
      redemptions: [],
      turboBoost: null
    };
  }

  const txList = Array.isArray(transactions) ? transactions : [];
  const paidSorted = txList
    .filter(t => ["paid", "lunas", "settlement", "completed"].includes(String(t?.status || "").toLowerCase()))
    .sort((a, b) => String(a.billingMonth || "").localeCompare(String(b.billingMonth || "")));

  const seenOnTimeMonth = new Set();
  let onTimeCount = 0;
  let onTimeStreak = 0;

  for (const tx of paidSorted) {
    const bm = String(tx.billingMonth || "");
    const paidAtRaw = tx.paidAt || tx.updatedAt || tx.createdAt;
    const paidDate = paidAtRaw ? new Date(paidAtRaw) : null;
    let isOnTime = Number(tx.lateFee || 0) === 0;
    if (isOnTime && bm && /^\d{4}-\d{2}$/.test(bm) && paidDate && !Number.isNaN(paidDate.getTime())) {
      const [yy, mm] = bm.split("-").map(Number);
      const dueDeadline = new Date(yy, mm - 1, DUE_DAY_OF_MONTH, 23, 59, 59, 999);
      if (paidDate.getTime() > dueDeadline.getTime()) isOnTime = false;
    }
    if (bm && seenOnTimeMonth.has(bm)) continue;
    if (bm) seenOnTimeMonth.add(bm);

    if (isOnTime) {
      onTimeCount += 1;
      onTimeStreak += 1;
    } else {
      onTimeStreak = 0;
    }
  }

  const onTimePoints = onTimeCount * ON_TIME_PAYMENT_POINTS;
  const referralCount = Number(customer.referralRewardCount || 0);
  const referralPoints = referralCount * REFERRAL_LOYALTY_POINTS;
  const bonusPoints = Math.max(0, Number(customer.bonusLoyaltyPoints || 0));
  const totalEarnedPoints = onTimePoints + referralPoints + bonusPoints;

  const redemptions = Array.isArray(customer.loyaltyRedemptions) ? customer.loyaltyRedemptions : [];
  const spentPoints = redemptions.reduce((sum, r) => sum + Math.max(0, Number(r?.costPoints || 0)), 0);
  const availablePoints = Math.max(0, totalEarnedPoints - spentPoints);

  // Hitung voucher loyalti yang masih aktif (belum terpakai pada transaksi lunas/pending aktif)
  const activeVouchers = redemptions
    .filter(r => r && r.type === "bill_discount" && r.voucherCode && Number(r.discountAmount || 0) > 0)
    .map(r => ({
      id: r.id || r.voucherCode,
      code: String(r.voucherCode).toUpperCase(),
      title: r.title || `Kupon Loyalti Rp ${Number(r.discountAmount).toLocaleString("id-ID")}`,
      discountType: "fixed",
      discountValue: Number(r.discountAmount),
      minSubtotal: Math.max(10000, Number(r.discountAmount) + 5000),
      expiresAt: "",
      perCustomerOnce: true,
      active: true,
      isLoyaltyVoucher: true,
      redeemedAt: r.redeemedAt || ""
    }))
    .filter(v => {
      const used = txList.some(tx => {
        if (String(tx.voucherCode || "").toUpperCase() !== v.code) return false;
        const st = String(tx.status || "").toLowerCase();
        const notExpiredPending = st === "pending" && (!tx.expiredAtISO || new Date(tx.expiredAtISO).getTime() > now.getTime());
        return ["paid", "lunas", "settlement", "completed"].includes(st) || notExpiredPending;
      });
      return !used;
    });

  const sortedRewards = [...LOYALTY_REWARDS].sort((a, b) => a.costPoints - b.costPoints);
  const nextReward = sortedRewards.find(r => r.costPoints > availablePoints) || sortedRewards[sortedRewards.length - 1];
  const progressPercent = nextReward ? Math.min(100, Math.round((availablePoints / nextReward.costPoints) * 100)) : 100;
  const pointsToNext = nextReward ? Math.max(0, nextReward.costPoints - availablePoints) : 0;

  return {
    onTimeCount,
    onTimeStreak,
    onTimePoints,
    referralPoints,
    bonusPoints,
    totalEarnedPoints,
    spentPoints,
    availablePoints,
    nextReward,
    progressPercent,
    pointsToNext,
    activeVouchers,
    redemptions,
    turboBoost: customer.turboBoostRequest || null
  };
}

export function getMergedCustomerVouchers(adminVouchers = [], customer, transactions = [], now = new Date()) {
  const wallet = computeCustomerLoyaltyWallet(customer, transactions, now);
  const base = Array.isArray(adminVouchers) ? adminVouchers : [];
  return [...wallet.activeVouchers, ...base];
}

export async function redeemCustomerLoyaltyReward(customer, rewardId, transactions = []) {
  if (!customer || !customer.ticketId) return { success: false, message: "Data pelanggan tidak ditemukan." };
  const reward = LOYALTY_REWARDS.find(r => r.id === rewardId);
  if (!reward) return { success: false, message: "Jenis hadiah tidak valid." };

  const wallet = computeCustomerLoyaltyWallet(customer, transactions, new Date());
  if (wallet.availablePoints < reward.costPoints) {
    return {
      success: false,
      message: `Poin loyalti Anda belum cukup (${wallet.availablePoints} / ${reward.costPoints} Poin).`
    };
  }

  const nowIso = new Date().toISOString();
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  const redemption = {
    id: `LYT-${Date.now()}-${suffix}`,
    rewardId: reward.id,
    type: reward.type,
    title: reward.title,
    costPoints: reward.costPoints,
    discountAmount: reward.discountAmount || 0,
    boostMbps: reward.boostMbps || 0,
    durationDays: reward.durationDays || 0,
    voucherCode: reward.type === "bill_discount" ? `ASH-LYT-${suffix}` : "",
    status: reward.type === "turbo_boost" ? "pending" : "available",
    redeemedAt: nowIso
  };

  const nextRedemptions = [redemption, ...(Array.isArray(customer.loyaltyRedemptions) ? customer.loyaltyRedemptions : [])].slice(0, 50);
  const updatePayload = {
    loyaltyRedemptions: nextRedemptions,
    updatedAt: nowIso
  };

  let nextTurbo = customer.turboBoostRequest || null;
  if (reward.type === "turbo_boost") {
    nextTurbo = {
      status: "pending",
      rewardId: reward.id,
      title: reward.title,
      boostMbps: reward.boostMbps,
      durationDays: reward.durationDays,
      requestedAt: nowIso
    };
    updatePayload.turboBoostRequest = nextTurbo;
  }

  let fsOk = false;
  let srvOk = false;
  const cleanTicket = String(customer.ticketId).trim().toUpperCase();

  if (isFirestoreAvailable && db) {
    try {
      await updateDoc(doc(db, "registrations", cleanTicket), updatePayload);
      fsOk = true;
    } catch {}
  }

  try {
    const res = await fetch("/api/account/loyalty-redeem", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ticketId: cleanTicket,
        redemption,
        turboBoostRequest: reward.type === "turbo_boost" ? nextTurbo : undefined
      })
    });
    if (res.ok) srvOk = true;
  } catch {}

  if (fsOk || srvOk) {
    appendCustomerActivityLog(cleanTicket, {
      action: "loyalty_redeemed",
      label: `Penukaran ${reward.costPoints} Poin Loyalti`,
      detail: `${reward.title}${redemption.voucherCode ? ` (Kode: ${redemption.voucherCode})` : ""}`,
      actor: "Pelanggan",
      timestamp: nowIso
    });
  }

  return {
    success: fsOk || srvOk,
    redemption,
    loyaltyRedemptions: nextRedemptions,
    turboBoostRequest: nextTurbo,
    message: fsOk || srvOk
      ? `${reward.title} berhasil ditukar!`
      : "Gagal menukar poin. Pastikan aturan database & koneksi tersedia."
  };
}

export async function resolveCustomerTurboBoost(ticketId, nextStatus = "active", currentTurbo = {}, adminToken = "") {
  const cleanTicket = String(ticketId || "").trim().toUpperCase();
  if (!cleanTicket) return { success: false };
  const now = new Date();
  const nowIso = now.toISOString();
  const durationDays = Math.max(1, Number(currentTurbo?.durationDays || 3));
  const expiresAt = nextStatus === "active"
    ? new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000).toISOString()
    : currentTurbo?.expiresAt || "";

  const nextTurbo = {
    ...(currentTurbo || {}),
    status: nextStatus,
    activatedAt: nextStatus === "active" ? nowIso : (currentTurbo?.activatedAt || ""),
    expiresAt,
    updatedAt: nowIso
  };

  let fsOk = false;
  let srvOk = false;
  if (isFirestoreAvailable && db) {
    try {
      await updateDoc(doc(db, "registrations", cleanTicket), {
        turboBoostRequest: nextTurbo,
        updatedAt: nowIso
      });
      fsOk = true;
    } catch {}
  }
  try {
    const res = await fetch("/api/admin/loyalty/turbo-boost", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${adminToken}`
      },
      body: JSON.stringify({ ticketId: cleanTicket, turboBoostRequest: nextTurbo })
    });
    if (res.ok) srvOk = true;
  } catch {}

  if (fsOk || srvOk) {
    appendCustomerActivityLog(cleanTicket, {
      action: "turbo_boost_updated",
      label: nextStatus === "active" ? "Turbo Boost +50 Mbps Diaktifkan" : "Status Turbo Boost Diperbarui",
      detail: nextStatus === "active" ? `Aktif selama ${durationDays} hari hingga ${new Date(expiresAt).toLocaleDateString("id-ID")}` : `Status: ${nextStatus}`,
      actor: "Admin",
      timestamp: nowIso
    });
  }
  return { success: fsOk || srvOk, turboBoostRequest: nextTurbo };
}

// ============================================================================
// FITUR #3 (BARU): MONITOR UPTIME / SLA HARIAN & KOMPENSASI GANGGUAN RP 5.000
// ============================================================================

export const SLA_COMPENSATION_AMOUNT = 5000;

export function doesCustomerMatchNetworkArea(customer, targetArea = "") {
  const areaClean = String(targetArea || "").trim().toLowerCase();
  if (!areaClean || areaClean.includes("semua") || areaClean.includes("seluruh") || areaClean === "*") {
    return true;
  }
  if (!customer) return false;
  const custHay = `${customer.address || ""} ${customer.area || ""}`.toLowerCase();
  const tokens = areaClean.split(/[\s,/•|-]+/).filter(t => t.length >= 3);
  if (tokens.length === 0) return custHay.includes(areaClean);
  return tokens.some(tok => custHay.includes(tok));
}

export function getDefaultSlaTargetMonth(now = new Date()) {
  const curYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  return curYm < QRIS_ACTIVE_START_MONTH ? QRIS_ACTIVE_START_MONTH : curYm;
}

export function evaluateSlaCompensationForMonth(customer, ymKey, networkStatus = null, now = new Date()) {
  if (!customer || !ymKey) return { eligible: false, amount: 0, reason: "" };

  // 1. Cek kompensasi SLA tersimpan khusus pada akun pelanggan untuk bulan ini
  const custMap = customer.slaCompensations && typeof customer.slaCompensations === "object"
    ? customer.slaCompensations
    : null;
  if (custMap && custMap[ymKey] && Number(custMap[ymKey].amount || 0) > 0) {
    return {
      eligible: true,
      amount: Math.min(SLA_COMPENSATION_AMOUNT, Number(custMap[ymKey].amount || SLA_COMPENSATION_AMOUNT)),
      reason: String(custMap[ymKey].reason || "Kompensasi Gangguan Massal Pemancar (SLA)"),
      source: "customer_grant"
    };
  }

  // 2. Cek pengumuman Status Jaringan aktif dengan opsi Kompensasi Massal Rp 5.000
  const netComp = networkStatus?.slaCompensation;
  if (netComp && netComp.enabled && String(netComp.billingMonth || "") === String(ymKey)) {
    if (doesCustomerMatchNetworkArea(customer, netComp.area || networkStatus?.area || "")) {
      return {
        eligible: true,
        amount: SLA_COMPENSATION_AMOUNT,
        reason: String(netComp.reason || "Kompensasi Gangguan Massal Pemancar (SLA Rp 5.000)"),
        source: "network_policy"
      };
    }
  }

  // 3. Opsi Otomatis: bila status jaringan 'outage' berlangsung >= slaThresholdHours (default 24 jam)
  if (
    networkStatus &&
    String(networkStatus.status || "").toLowerCase() === "outage" &&
    networkStatus.outageStartedAt &&
    doesCustomerMatchNetworkArea(customer, networkStatus.area || "")
  ) {
    const startMs = new Date(networkStatus.outageStartedAt).getTime();
    const thresholdHours = Math.max(1, Number(networkStatus.slaThresholdHours || 24));
    const targetMonth = String(netComp?.billingMonth || getDefaultSlaTargetMonth(now));
    if (!Number.isNaN(startMs) && targetMonth === String(ymKey) && (now.getTime() - startMs) >= thresholdHours * 3600 * 1000) {
      return {
        eligible: true,
        amount: SLA_COMPENSATION_AMOUNT,
        reason: `Kompensasi Otomatis Gangguan > ${thresholdHours} Jam (SLA)`,
        source: "auto_duration"
      };
    }
  }

  return { eligible: false, amount: 0, reason: "" };
}

export function computeCustomerSlaUptimeStats(customer, networkStatus = null, reports = [], now = new Date()) {
  const history = Array.isArray(customer?.speedTestHistory) ? customer.speedTestHistory : [];
  const totalTests = history.length;

  let avgPingMs = 0;
  let avgJitterMs = 0;
  let avgDownloadMbps = 0;
  let goodTests = 0;

  if (totalTests > 0) {
    avgPingMs = Math.round(history.reduce((s, x) => s + Number(x?.pingMs || 0), 0) / totalTests);
    avgJitterMs = Math.round(history.reduce((s, x) => s + Number(x?.jitterMs || 0), 0) / totalTests);
    avgDownloadMbps = Number(
      (history.reduce((s, x) => s + Number(x?.downloadMbps || 0), 0) / totalTests).toFixed(1)
    );
    goodTests = history.filter(x => Number(x?.downloadMbps || 0) >= 5 && Number(x?.pingMs || 999) <= 120).length;
  }

  let outagePenaltyPct = 0;
  let activeOutageHours = 0;
  const stMode = String(networkStatus?.status || "normal").toLowerCase();
  if ((stMode === "outage" || stMode === "maintenance") && doesCustomerMatchNetworkArea(customer, networkStatus?.area || "")) {
    if (networkStatus?.outageStartedAt) {
      const startMs = new Date(networkStatus.outageStartedAt).getTime();
      if (!Number.isNaN(startMs)) {
        activeOutageHours = Math.max(0, (now.getTime() - startMs) / (3600 * 1000));
        // 720 jam dalam 1 bulan -> proporsi downtime
        outagePenaltyPct = Math.min(15, (activeOutageHours / 720) * 100);
      }
    } else if (stMode === "outage") {
      outagePenaltyPct = 1.5;
    }
  }

  const openReportsCount = (Array.isArray(reports) ? reports : []).filter(r =>
    ["menunggu", "pending", "proses"].includes(String(r?.status || "").toLowerCase()) &&
    String(r?.category || "").toLowerCase() === "mati_los"
  ).length;
  const reportPenaltyPct = Math.min(5, openReportsCount * 1.2);

  const testHealthRatio = totalTests > 0 ? (goodTests / totalTests) : 1;
  const testPenaltyPct = totalTests > 0 ? Math.max(0, (1 - testHealthRatio) * 6) : 0;

  const uptimePercent = Number(Math.max(80, Math.min(100, 100 - outagePenaltyPct - reportPenaltyPct - testPenaltyPct)).toFixed(2));
  let slaTier = "Sangat Stabil (SLA Prima)";
  let slaTone = "emerald";
  if (uptimePercent < 95 || stMode === "outage") {
    slaTone = "rose";
    slaTier = stMode === "outage" ? "Gangguan Area Terdeteksi" : "Perlu Pengecekan Teknisi";
  } else if (uptimePercent < 98.5) {
    slaTone = "amber";
    slaTier = "Stabil (Ada Fluktuasi Ringan)";
  }

  // Sampel harian (maks 7 titik terakhir berurutan lama -> baru)
  const samples = [...history].slice(0, 7).reverse().map((item, idx) => {
    const ping = Number(item?.pingMs || 0);
    const dl = Number(item?.downloadMbps || 0);
    const scorePct = Math.max(35, Math.min(100, Math.round((dl >= 15 ? 98 : dl >= 5 ? 88 : 65) - Math.max(0, (ping - 40) * 0.2))));
    const dateLbl = item?.testedAt
      ? new Date(item.testedAt).toLocaleDateString("id-ID", { day: "2-digit", month: "short" })
      : `Tes ${idx + 1}`;
    return {
      dateLabel: dateLbl,
      pingMs: ping,
      jitterMs: Number(item?.jitterMs || 0),
      downloadMbps: dl,
      uptimeScorePct: scorePct
    };
  });

  return {
    uptimePercent,
    slaTier,
    slaTone,
    totalTests,
    avgPingMs,
    avgJitterMs,
    avgDownloadMbps,
    activeOutageHours: Number(activeOutageHours.toFixed(1)),
    samples
  };
}

export async function grantMassOutageSlaCompensation({
  area = "Seluruh Area",
  billingMonth = "",
  reason = "Kompensasi Gangguan Massal SLA",
  registrations = []
} = {}, adminToken = "") {
  const targetYm = String(billingMonth || getDefaultSlaTargetMonth(new Date())).trim();
  const nowIso = new Date().toISOString();
  const targets = (Array.isArray(registrations) ? registrations : []).filter(cust => {
    const st = String(cust?.status || "").toLowerCase();
    const isCustActive = st === "selesai" || st === "aktif" || !st || st === "terverifikasi";
    if (!isCustActive) return false;
    if (!doesCustomerMatchNetworkArea(cust, area)) return false;
    const existing = cust?.slaCompensations?.[targetYm];
    return !existing || Number(existing.amount || 0) <= 0;
  });

  const grantEntry = {
    amount: SLA_COMPENSATION_AMOUNT,
    billingMonth: targetYm,
    area: String(area || "Seluruh Area"),
    reason: String(reason || "Kompensasi Gangguan Massal SLA"),
    grantedAt: nowIso
  };

  let fsCount = 0;
  const updatedTickets = [];
  if (isFirestoreAvailable && db) {
    for (const cust of targets) {
      const cleanTicket = String(cust.ticketId || "").trim().toUpperCase();
      if (!cleanTicket) continue;
      const nextMap = { ...(cust.slaCompensations || {}), [targetYm]: grantEntry };
      try {
        await updateDoc(doc(db, "registrations", cleanTicket), {
          slaCompensations: nextMap,
          updatedAt: nowIso
        });
        cust.slaCompensations = nextMap;
        fsCount += 1;
        updatedTickets.push(cleanTicket);
        appendCustomerActivityLog(cleanTicket, {
          action: "sla_compensation_granted",
          label: `Kompensasi Gangguan Massal -Rp 5.000 (${targetYm})`,
          detail: grantEntry.reason,
          actor: "Admin",
          timestamp: nowIso
        });
      } catch {}
    }
  }

  let srvOk = false;
  try {
    const res = await fetch("/api/admin/sla-compensation", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${adminToken}`
      },
      body: JSON.stringify({
        area,
        billingMonth: targetYm,
        reason: grantEntry.reason,
        amount: SLA_COMPENSATION_AMOUNT,
        grantedAt: nowIso
      })
    });
    if (res.ok) srvOk = true;
  } catch {}

  return {
    success: fsCount > 0 || srvOk || targets.length === 0,
    grantedCount: fsCount || targets.length,
    billingMonth: targetYm,
    updatedTickets,
    grantEntry
  };
}
