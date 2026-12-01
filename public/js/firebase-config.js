// Ashtatic Internet Solution - Firebase Modular SDK Configuration & Firestore Helper
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getAnalytics, isSupported } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-analytics.js";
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
let analytics = null;
let isFirestoreAvailable = false;

try {
  app = initializeApp(firebaseConfig);
  db = getFirestore(app);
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

export { app, db, analytics, isFirestoreAvailable };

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

  // 1. Coba simpan ke Firebase Firestore
  if (isFirestoreAvailable && db) {
    try {
      const docRef = doc(db, "registrations", registrationData.ticketId);
      await setDoc(docRef, {
        ...registrationData,
        createdAtFirestore: serverTimestamp()
      });
      result.firestore = true;
      console.log("✅ Data pendaftaran berhasil disimpan di Firebase Firestore:", registrationData.ticketId);
    } catch (fsError) {
      console.warn("⚠️ Gagal simpan ke Firestore (mungkin rules/database belum dibuat di Firebase Console):", fsError.message);
    }
  }

  // 2. Selalu simpan juga ke Server Backend Node.js sebagai backup / database sinkron
  try {
    const response = await fetch("/api/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(registrationData)
    });
    const serverRes = await response.json();
    if (serverRes.success) {
      result.server = true;
      console.log("✅ Data pendaftaran berhasil disinkronkan ke Node.js Server:", serverRes.data.ticketId);
    }
  } catch (srvError) {
    console.warn("⚠️ Gagal sinkron ke server Node.js:", srvError.message);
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
 * Update Status Pendaftaran oleh Admin
 */
export async function updateRegistrationStatus(ticketId, newStatus, technician = "", notes = "", adminToken = "") {
  let updated = false;

  // 1. Update ke Server Backend
  try {
    const res = await fetch(`/api/admin/update-status/${ticketId}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${adminToken}`
      },
      body: JSON.stringify({ status: newStatus, technician, notes })
    });
    const data = await res.json();
    if (data.success) {
      updated = true;
    }
  } catch (err) {
    console.warn("⚠️ Gagal update status di server:", err);
  }

  // 2. Update di Firestore
  if (isFirestoreAvailable && db) {
    try {
      const docRef = doc(db, "registrations", ticketId);
      await updateDoc(docRef, {
        status: newStatus,
        technician: technician || "",
        notes: notes || "",
        updatedAt: new Date().toISOString()
      });
      updated = true;
    } catch (fsErr) {
      console.warn("⚠️ Gagal update status di Firestore:", fsErr);
    }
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

/**
 * ADMIN: UPDATE STATUS LAPORAN (Menunggu -> Proses -> Selesai)
 */
export async function updateReportStatus(reportId, status, technician = "", adminNotes = "", adminToken = "") {
  let updatedFirestore = false;
  let updatedServer = false;

  const updatePayload = {
    status,
    technician,
    adminNotes,
    updatedAt: new Date().toISOString()
  };

  // 1. Firestore
  if (isFirestoreAvailable && db) {
    try {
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
      body: JSON.stringify(updatePayload)
    });
    const sData = await res.json();
    if (sData.success) updatedServer = true;
  } catch (err) {
    console.warn("⚠️ Gagal update status laporan di server:", err);
  }

  return { success: updatedFirestore || updatedServer };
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
 * KALKULASI DURASI BERLANGGANAN SECARA REAL TIME
 * Format: "Baru X Hari" atau "X Bulan Y Hari" dengan jam/menit jika hari ini.
 */
export function calculateSubscriptionDuration(dateInput, ticketIdFallback = "") {
  let startDate = null;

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
  if (!startDate && ticketIdFallback) {
    const m = String(ticketIdFallback).match(/ASH-(?:SUB-)?([0-9]{2})([0-9]{2})/i);
    if (m) {
      const yy = parseInt("20" + m[1], 10);
      const mm = parseInt(m[2], 10) - 1;
      startDate = new Date(yy, mm, 1);
    }
  }

  if (!startDate) {
    return {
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
export const QRIS_ACTIVE_START_MONTH = "2027-03";
export const QRIS_ACTIVE_START_DATE = new Date(2027, 2, 1, 0, 0, 0, 0); // 1 Maret 2027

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
        if (normalizePhone(item.phone) === normTarget) {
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
export function generateMonthlyBills(customer, transactions = [], now = new Date()) {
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
  if (!qrisStatus.isActive) {
    return [
      {
        billingMonth: QRIS_ACTIVE_START_MONTH,
        monthLabel: "Maret 2027",
        dueDateReadable: "15 Maret 2027",
        dueDateISO: new Date(2027, 2, DUE_DAY_OF_MONTH, 23, 59, 59, 999).toISOString(),
        baseAmount,
        lateFee: 0,
        totalAmount: baseAmount,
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

  // Map transaksi by billingMonth
  const paidByMonth = new Map();
  const pendingByMonth = new Map();
  for (const tx of transactions) {
    if (!tx.billingMonth) continue;
    const st = String(tx.status || "").toLowerCase();
    if (st === "paid" || st === "lunas" || st === "settlement" || st === "completed") {
      if (!paidByMonth.has(tx.billingMonth)) paidByMonth.set(tx.billingMonth, tx);
    } else if (st === "pending") {
      // Cek belum kadaluarsa
      const notExpired = !tx.expiredAtISO || new Date(tx.expiredAtISO).getTime() > now.getTime();
      if (notExpired && !pendingByMonth.has(tx.billingMonth)) {
        pendingByMonth.set(tx.billingMonth, tx);
      }
    }
  }

  const bills = months.map(({ year, monthIdx }) => {
    const monthStr = String(monthIdx + 1).padStart(2, "0");
    const ymKey = `${year}-${monthStr}`;
    const monthLabel = `${MONTH_NAMES[monthIdx]} ${year}`;
    const dueDate = new Date(year, monthIdx, DUE_DAY_OF_MONTH, 23, 59, 59, 999);
    const dueDateReadable = `${DUE_DAY_OF_MONTH} ${MONTH_NAMES[monthIdx]} ${year}`;

    const paidTx = paidByMonth.get(ymKey);
    const pendingTx = pendingByMonth.get(ymKey);

    if (paidTx) {
      const paidLateFee = Number(paidTx.lateFee || 0);
      const paidTotal = Number(paidTx.amount || baseAmount + paidLateFee);
      return {
        billingMonth: ymKey,
        monthLabel,
        dueDateReadable,
        dueDateISO: dueDate.toISOString(),
        baseAmount,
        lateFee: paidLateFee,
        totalAmount: paidTotal,
        isLate: paidLateFee > 0,
        status: "paid",
        statusLabel: "LUNAS",
        transaction: paidTx
      };
    }

    // Lewat tanggal 15 -> otomatis denda Rp 5.000
    const isLate = now.getTime() > dueDate.getTime();
    const lateFee = isLate ? LATE_FEE_AMOUNT : 0;
    const totalAmount = baseAmount + lateFee;

    // Hitung selisih hari keterlambatan atau sisa hari sebelum jatuh tempo
    let daysOverdue = 0;
    let daysRemaining = 0;
    if (isLate) {
      daysOverdue = Math.max(1, Math.ceil((now.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24)));
    } else {
      daysRemaining = Math.max(0, Math.ceil((dueDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));
    }

    return {
      billingMonth: ymKey,
      monthLabel,
      dueDateReadable,
      dueDateISO: dueDate.toISOString(),
      baseAmount,
      lateFee,
      totalAmount,
      isLate,
      daysOverdue,
      daysRemaining,
      status: pendingTx ? "pending" : isLate ? "overdue" : "unpaid",
      statusLabel: isLate ? "Terlambat (Melewati Tgl 15)" : "Belum Dibayar",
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

// Daftar MAC mock lama yang dulu sempat tersimpan otomatis (abaikan selalu)
const LEGACY_MOCK_MACS = new Set([
  "48:2C:6A:11:24:9F",
  "D4:9E:3B:55:A1:02",
  "8C:55:4A:99:32:1E",
  "BC:D1:1F:44:88:67"
]);

export function filterOutMockDevices(list = []) {
  return (Array.isArray(list) ? list : []).filter(d => {
    const mac = String(d?.mac || "").trim().toUpperCase();
    const id = String(d?.id || "").trim();
    if (LEGACY_MOCK_MACS.has(mac)) return false;
    if (/^dev-[1-4]$/.test(id) && String(d?.ip || "").startsWith("192.168.1.")) return false;
    return true;
  });
}

/**
 * GABUNGKAN PERANGKAT LIVE JARINGAN DENGAN STATUS BLOKIR TERSIMPAN
 * Saat mode Live Scanner aktif, HANYA perangkat yang benar-benar aktif saat ini yang dihitung.
 */
export function mergeLiveWithSavedDevices(liveDevices = [], savedDevices = [], liveMode = false) {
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

  return cleanSaved.filter(d => !d.isGateway);
}
