import express from "express";
import cors from "cors";
import path from "path";
import fs from "fs/promises";
import os from "os";
import dgram from "dgram";
import dns from "dns/promises";
import { exec } from "child_process";
import { promisify } from "util";
import { fileURLToPath } from "url";
import crypto from "crypto";
import dotenv from "dotenv";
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
} from "./lib/resend-mailer.js";
import { verifyFirebaseIdToken } from "./lib/firebase-auth.js";
import { applyOneClickAddonDecision, buildAddonDecisionResultHtml, patchFirestoreRegistration } from "./lib/addon-decision-service.js";
import { handleCsNewMessageNotify, endCsConversationAndDelete, runCsWatchdogSweep } from "./lib/cs-chat-service.js";

const execAsync = promisify(exec);

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_PIN = process.env.ADMIN_PIN || "ashtatic2026";
const BORDERPAY_API_KEY = process.env.BORDERPAY_API_KEY || "";
const BORDERPAY_WEBHOOK_TOKEN = process.env.BORDERPAY_WEBHOOK_TOKEN || "";
const BORDERPAY_BASE_URL = "https://borderpay.id/api/v1";
const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "ashetic-93d32";
const QRIS_OPEN_TIMESTAMP = new Date("2027-03-01T00:00:00+07:00").getTime();
const DATA_FILE = path.join(__dirname, "data", "registrations.json");
const REPORTS_FILE = path.join(__dirname, "data", "reports.json");
const PAYMENTS_FILE = path.join(__dirname, "data", "payments.json");
const WIFI_SYNC_CONFIG_FILE = path.join(__dirname, "data", "wifi-cloud-sync.json");
const NETWORK_STATUS_FILE = path.join(__dirname, "data", "network-status.json");
const CS_CHATS_FILE = path.join(__dirname, "data", "cs-chats.json");
const COVERAGE_AREAS_FILE = path.join(__dirname, "data", "coverage-areas.json");
const BROADCAST_ANNOUNCEMENTS_FILE = path.join(__dirname, "data", "broadcast-announcements.json");
const MULTI_MONTH_PROMO_FILE = path.join(__dirname, "data", "multi-month-promo.json");
const PROMO_VOUCHERS_FILE = path.join(__dirname, "data", "promo-vouchers.json");
const DEFAULT_MULTI_MONTH_PROMO = {
  enabled: false,
  title: "Promo Bayar Sekaligus Hemat",
  payMonths: 2,
  freeMonths: 1,
  updatedAt: null
};

// Middlewares
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static assets from public/
app.use(express.static(path.join(__dirname, "public")));

// Helper: Membaca data registrasi dari file JSON
async function readRegistrations() {
  try {
    const raw = await fs.readFile(DATA_FILE, "utf-8");
    return JSON.parse(raw);
  } catch (err) {
    if (err.code === "ENOENT") {
      await fs.writeFile(DATA_FILE, JSON.stringify([], null, 2));
      return [];
    }
    console.error("Error reading registrations:", err);
    return [];
  }
}

// Helper: Menyimpan data registrasi ke file JSON
async function saveRegistrations(data) {
  try {
    await fs.writeFile(DATA_FILE, JSON.stringify(data, null, 2), "utf-8");
    return true;
  } catch (err) {
    console.error("Error saving registrations:", err);
    return false;
  }
}

// Helper: Membaca data laporan gangguan dari file JSON
async function readReports() {
  try {
    const raw = await fs.readFile(REPORTS_FILE, "utf-8");
    return JSON.parse(raw);
  } catch (err) {
    if (err.code === "ENOENT") {
      await fs.writeFile(REPORTS_FILE, JSON.stringify([], null, 2));
      return [];
    }
    console.error("Error reading reports:", err);
    return [];
  }
}

// Helper: Menyimpan data laporan gangguan ke file JSON
async function saveReports(data) {
  try {
    await fs.writeFile(REPORTS_FILE, JSON.stringify(data, null, 2), "utf-8");
    return true;
  } catch (err) {
    console.error("Error saving reports:", err);
    return false;
  }
}

// Helper: Membaca data transaksi & pembayaran dari file JSON
async function readPayments() {
  try {
    const raw = await fs.readFile(PAYMENTS_FILE, "utf-8");
    return JSON.parse(raw);
  } catch (err) {
    if (err.code === "ENOENT") {
      await fs.writeFile(PAYMENTS_FILE, JSON.stringify([], null, 2));
      return [];
    }
    console.error("Error reading payments:", err);
    return [];
  }
}

// Helper: Menyimpan data transaksi & pembayaran ke file JSON
async function savePayments(data) {
  try {
    await fs.writeFile(PAYMENTS_FILE, JSON.stringify(data, null, 2), "utf-8");
    return true;
  } catch (err) {
    console.error("Error saving payments:", err);
    return false;
  }
}

// Helper: Normalisasi nomor HP Indonesia agar 08xx / 628xx / +628xx cocok
function normalizePhoneDigits(phone) {
  let digits = String(phone || "").replace(/[^0-9]/g, "");
  if (!digits) return "";
  if (digits.startsWith("62")) {
    digits = "0" + digits.slice(2);
  } else if (digits.startsWith("8")) {
    digits = "0" + digits;
  }
  return digits;
}

function appendActivityLog(record, { action, label, detail = "", actor = "System", timestamp = new Date().toISOString() }) {
  if (!record) return [];
  const prev = Array.isArray(record.activityLog) ? record.activityLog : [];
  const entry = { action, label, detail, actor, timestamp };
  record.activityLog = [entry, ...prev].slice(0, 40);
  return record.activityLog;
}

// Helper: Validasi Admin Token (Wajib Login Email/Sandi Terdaftar atau Token Admin)
async function verifyAdmin(req, res, next) {
  const authHeader = req.headers.authorization;
  const token = authHeader ? authHeader.replace("Bearer ", "").trim() : "";

  if (!token) {
    return res.status(401).json({ success: false, message: "Akses ditolak: Silakan login Admin dengan Email & Kata Sandi terdaftar." });
  }

  const verifiedUser = await verifyFirebaseIdToken(token);
  if (verifiedUser) {
    req.adminUser = verifiedUser;
    return next();
  }

  if (ADMIN_PIN && token === ADMIN_PIN) {
    return next();
  }

  return res.status(401).json({ success: false, message: "Akses ditolak: Sesi login Admin tidak valid atau sudah kedaluwarsa." });
}

// ========================================================
// API ROUTES
// ========================================================

// 1. Simpan Pendaftaran Baru (POST /api/register)
app.post("/api/register", async (req, res) => {
  try {
    const {
      ticketId,
      subscriptionId,
      fullName,
      phone,
      email,
      packageId,
      packageName,
      packageSpeed,
      packagePrice,
      address,
      city,
      coordinates,
      propertyType,
      preferredSchedule,
      notes,
      status,
      statusLabel,
      technician,
      adminNotes,
      referralCode,
      referredByCode
    } = req.body;

    if (!fullName || !phone || !address) {
      return res.status(400).json({
        success: false,
        message: "Nama, nomor telepon/WhatsApp, dan alamat wajib diisi."
      });
    }

    const newTicketId = ticketId || `ASH-${new Date().getFullYear().toString().slice(-2)}${(new Date().getMonth() + 1).toString().padStart(2, '0')}-${Math.floor(1000 + Math.random() * 9000)}`;
    const ticketDigits = newTicketId.replace(/[^0-9]/g, "");

    const newRecord = {
      ticketId: newTicketId,
      subscriptionId: subscriptionId || `ASH-SUB-${ticketDigits}`,
      referralCode: referralCode || `ASH-REF-${ticketDigits}`,
      referredByCode: String(referredByCode || "").trim().toUpperCase(),
      referralRewardCount: 0,
      referralRewardGrantedFor: false,
      fullName,
      phone,
      email: email || "-",
      packageId: packageId || "150mbps",
      packageName: packageName || "Paket 150 Mbps",
      packageSpeed: packageSpeed || "150 Mbps",
      packagePrice: packagePrice ? Number(packagePrice) : 180000,
      address,
      city: city || "Area Layanan Ashtatic",
      coordinates: coordinates || "",
      propertyType: propertyType || "Rumah Pribadi",
      preferredSchedule: preferredSchedule || "Secepatnya",
      notes: notes || "",
      status: status || "menunggu_verifikasi",
      statusLabel: statusLabel || (status === "selesai" ? "Selesai & Internet Aktif" : status === "terverifikasi" ? "Data Terverifikasi & Disetujui" : "Menunggu Verifikasi Data"),
      technician: technician || "",
      adminNotes: adminNotes || "",
      createdAt: new Date().toISOString(),
      createdAtReadable: new Date().toLocaleDateString('id-ID', {
        weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit'
      })
    };

    const currentList = await readRegistrations();
    // Prepend to top
    currentList.unshift(newRecord);
    await saveRegistrations(currentList);

    // Kirim notifikasi email ke Admin via Resend secara non-blocking
    sendNewRegistrationEmail(newRecord).catch(e => console.warn("Reg email warn:", e.message));

    console.log(`[REGISTRASI BARU] Tiket: ${newTicketId} | Pemohon: ${fullName} | Telp: ${phone}`);

    return res.status(201).json({
      success: true,
      message: "Pendaftaran berhasil disimpan ke sistem.",
      data: newRecord
    });
  } catch (error) {
    console.error("API Register error:", error);
    return res.status(500).json({
      success: false,
      message: "Terjadi kesalahan internal pada server."
    });
  }
});

// 2. Lacak Status Registrasi (GET /api/track/:query)
app.get("/api/track/:query", async (req, res) => {
  try {
    const rawQuery = decodeURIComponent(req.params.query).trim();
    const query = rawQuery.toUpperCase();
    const cleanPhone = rawQuery.replace(/\D/g, "");

    const list = await readRegistrations();

    // Cari by Ticket ID, Phone, atau Email
    const matched = list.find(item => {
      const itemTicket = (item.ticketId || "").toUpperCase();
      const itemPhoneClean = (item.phone || "").replace(/\D/g, "");
      const itemEmail = (item.email || "").toUpperCase();

      return itemTicket === query || 
             (cleanPhone.length >= 8 && itemPhoneClean.endsWith(cleanPhone.slice(-8))) ||
             (itemEmail.length > 3 && itemEmail === query);
    });

    if (matched) {
      return res.json({
        success: true,
        registration: matched
      });
    }

    return res.status(404).json({
      success: false,
      message: "Nomor tiket atau nomor telepon tidak ditemukan di data pendaftaran."
    });
  } catch (error) {
    console.error("API Track error:", error);
    return res.status(500).json({ success: false, message: "Terjadi kesalahan pada server." });
  }
});

// 2b. Simpan Pengaturan WiFi SSID & Password oleh User (POST /api/tracking/wifi-config/:ticketId)
app.post("/api/tracking/wifi-config/:ticketId", async (req, res) => {
  try {
    const ticketId = req.params.ticketId;
    const { wifiSSID, wifiPassword } = req.body;

    if (!wifiSSID || !wifiPassword) {
      return res.status(400).json({
        success: false,
        message: "Nama WiFi (SSID) dan Kata Sandi (Password) wajib diisi."
      });
    }

    if (wifiPassword.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Kata sandi WiFi minimal harus 8 karakter."
      });
    }

    const list = await readRegistrations();
    const index = list.findIndex(d => (d.ticketId || "").toUpperCase() === ticketId.toUpperCase());

    if (index === -1) {
      return res.status(404).json({ success: false, message: "Tiket tidak ditemukan." });
    }

    list[index].wifiSSID = wifiSSID.trim();
    list[index].wifiPassword = wifiPassword;
    list[index].wifiConfiguredAt = new Date().toISOString();
    list[index].updatedAt = new Date().toISOString();

    await saveRegistrations(list);
    console.log(`[WIFI CONFIG] Tiket ${ticketId} mengatur SSID: "${wifiSSID}"`);

    return res.json({
      success: true,
      message: "Nama WiFi (SSID) dan Kata Sandi berhasil disimpan!",
      data: list[index]
    });
  } catch (error) {
    console.error("API WiFi Config error:", error);
    return res.status(500).json({ success: false, message: "Terjadi kesalahan internal pada server." });
  }
});

// 2c. Cek Pengguna WiFi berdasarkan ID Langganan / Tiket (GET /api/wifi/devices/:query)
app.get("/api/wifi/devices/:query", async (req, res) => {
  try {
    const rawQuery = decodeURIComponent(req.params.query).trim().toUpperCase();
    const cleanNumbers = rawQuery.replace(/[^0-9]/g, "");

    const list = await readRegistrations();
    const matched = list.find(item => {
      const itemTicket = (item.ticketId || "").toUpperCase();
      const itemSubId = (item.subscriptionId || `ASH-SUB-${itemTicket.replace(/[^0-9]/g, '')}`).toUpperCase();
      const itemTicketNum = itemTicket.replace(/[^0-9]/g, "");

      return itemTicket === rawQuery ||
             itemSubId === rawQuery ||
             (cleanNumbers.length >= 4 && (itemSubId.includes(cleanNumbers) || itemTicketNum.endsWith(cleanNumbers)));
    });

    if (matched) {
      // Pastikan ID Langganan ada
      if (!matched.subscriptionId) {
        matched.subscriptionId = `ASH-SUB-${(matched.ticketId || '').replace(/[^0-9]/g, '')}`;
      }
      return res.json({
        success: true,
        registration: {
          ticketId: matched.ticketId,
          subscriptionId: matched.subscriptionId,
          fullName: matched.fullName,
          phone: matched.phone || "",
          packageName: matched.packageName || "Paket AirPro",
          packageSpeed: matched.packageSpeed || "150 Mbps",
          wifiSSID: matched.wifiSSID || "Ashtatic-AirPro",
          wifiPassword: matched.wifiPassword || "ashtatic2026",
          status: matched.status,
          createdAt: matched.createdAt || new Date().toISOString(),
          createdAtReadable: matched.createdAtReadable || "",
          wifiDevices: matched.wifiDevices || []
        }
      });
    }

    return res.status(404).json({
      success: false,
      message: "ID Langganan atau Nomor Tiket tidak ditemukan. Silakan periksa kembali."
    });
  } catch (error) {
    console.error("API Get WiFi Devices error:", error);
    return res.status(500).json({ success: false, message: "Terjadi kesalahan pada server." });
  }
});

// 2d. Update Nama WiFi & Password via ID Langganan (POST /api/wifi/update-credentials)
app.post("/api/wifi/update-credentials", async (req, res) => {
  try {
    const { query, wifiSSID, wifiPassword } = req.body;
    if (!query || !wifiSSID || !wifiPassword) {
      return res.status(400).json({ success: false, message: "ID Langganan, Nama WiFi, dan Kata Sandi wajib diisi." });
    }
    if (wifiPassword.length < 8) {
      return res.status(400).json({ success: false, message: "Kata sandi WiFi minimal harus 8 karakter." });
    }

    const cleanQuery = query.trim().toUpperCase();
    const list = await readRegistrations();
    const index = list.findIndex(item => {
      const itemTicket = (item.ticketId || "").toUpperCase();
      const itemSubId = (item.subscriptionId || `ASH-SUB-${itemTicket.replace(/[^0-9]/g, '')}`).toUpperCase();
      return itemTicket === cleanQuery || itemSubId === cleanQuery;
    });

    if (index === -1) {
      return res.status(404).json({ success: false, message: "Data langganan tidak ditemukan." });
    }

    list[index].wifiSSID = wifiSSID.trim();
    list[index].wifiPassword = wifiPassword;
    list[index].wifiConfiguredAt = new Date().toISOString();
    list[index].updatedAt = new Date().toISOString();

    await saveRegistrations(list);
    return res.json({
      success: true,
      message: "Nama WiFi (SSID) & Kata Sandi berhasil diperbarui!",
      data: {
        ticketId: list[index].ticketId,
        subscriptionId: list[index].subscriptionId,
        wifiSSID: list[index].wifiSSID,
        wifiPassword: list[index].wifiPassword
      }
    });
  } catch (error) {
    console.error("API Update WiFi Credentials error:", error);
    return res.status(500).json({ success: false, message: "Gagal memperbarui data WiFi." });
  }
});

// 2e. Toggle Blokir / Putuskan Perangkat oleh Pelanggan (POST /api/wifi/toggle-block-device)
app.post("/api/wifi/toggle-block-device", async (req, res) => {
  try {
    const { query, deviceId } = req.body;
    if (!query || !deviceId) {
      return res.status(400).json({ success: false, message: "Parameter tidak lengkap." });
    }

    const cleanQuery = query.trim().toUpperCase();
    const list = await readRegistrations();
    const index = list.findIndex(item => {
      const itemTicket = (item.ticketId || "").toUpperCase();
      const itemSubId = (item.subscriptionId || `ASH-SUB-${itemTicket.replace(/[^0-9]/g, '')}`).toUpperCase();
      return itemTicket === cleanQuery || itemSubId === cleanQuery;
    });

    if (index === -1) {
      return res.status(404).json({ success: false, message: "Data tidak ditemukan." });
    }

    const devices = list[index].wifiDevices || [];
    const devIndex = devices.findIndex(d => d.id === deviceId);
    if (devIndex === -1) {
      return res.status(404).json({ success: false, message: "Perangkat tidak ditemukan di daftar." });
    }

    devices[devIndex].status = (devices[devIndex].status === "Diblokir") ? "Aktif" : "Diblokir";
    list[index].wifiDevices = devices;
    list[index].updatedAt = new Date().toISOString();

    await saveRegistrations(list);
    return res.json({
      success: true,
      message: `Status perangkat "${devices[devIndex].name}" berhasil diubah menjadi ${devices[devIndex].status}.`,
      devices
    });
  } catch (error) {
    console.error("API Toggle Block error:", error);
    return res.status(500).json({ success: false, message: "Gagal mengubah status perangkat." });
  }
});

// 2f. Admin: Simpan / Kelola Daftar Pengguna WiFi Pelanggan (POST /api/admin/wifi-devices/:ticketId)
app.post("/api/admin/wifi-devices/:ticketId", verifyAdmin, async (req, res) => {
  try {
    const ticketId = req.params.ticketId;
    const { wifiDevices } = req.body;

    if (!Array.isArray(wifiDevices)) {
      return res.status(400).json({ success: false, message: "Daftar perangkat harus berupa array." });
    }

    const list = await readRegistrations();
    const index = list.findIndex(d => (d.ticketId || "").toUpperCase() === ticketId.toUpperCase());

    if (index === -1) {
      return res.status(404).json({ success: false, message: "Tiket pelanggan tidak ditemukan." });
    }

    list[index].wifiDevices = wifiDevices;
    list[index].updatedAt = new Date().toISOString();

    await saveRegistrations(list);
    console.log(`[ADMIN WIFI DEVICES] Diperbarui ${wifiDevices.length} perangkat untuk tiket ${ticketId}`);

    return res.json({
      success: true,
      message: `Berhasil menyimpan ${wifiDevices.length} daftar pengguna WiFi untuk tiket ${ticketId}.`,
      wifiDevices: list[index].wifiDevices
    });
  } catch (error) {
    console.error("API Admin WiFi Devices error:", error);
    return res.status(500).json({ success: false, message: "Gagal menyimpan data perangkat pengguna." });
  }
});

// ========================================================
// REAL-TIME WIFI / LAN DEVICE SCANNER (ARP & OS NETWORK)
// ========================================================
let lastLiveScanCache = { timestamp: 0, devices: [], hostIp: "", subnet: "" };

function isLocallyAdministeredMac(mac) {
  if (!mac || mac.length < 2) return false;
  const firstByte = parseInt(mac.slice(0, 2), 16);
  if (isNaN(firstByte)) return false;
  // Bit ke-2 (0x02) menandakan Locally Administered / Private Wi-Fi Address (umum dipakai HP Android/iOS)
  return (firstByte & 0x02) !== 0;
}

async function resolveHostnameFast(ip) {
  try {
    const res = await Promise.race([
      dns.reverse(ip),
      new Promise(resolve => setTimeout(() => resolve(null), 250))
    ]);
    if (Array.isArray(res) && res.length > 0 && res[0]) {
      return res[0].replace(/\.local$/i, "");
    }
  } catch {
    // Abaikan jika DNS lokal tidak memiliki PTR record
  }
  return null;
}

async function triggerSubnetArpDiscovery(subnetPrefix) {
  return new Promise(resolve => {
    try {
      const sock = dgram.createSocket("udp4");
      const emptyBuf = Buffer.alloc(0);
      for (let i = 1; i <= 254; i++) {
        sock.send(emptyBuf, 0, 0, 9, `${subnetPrefix}.${i}`, () => {});
      }
      setTimeout(() => {
        try { sock.close(); } catch {}
        resolve();
      }, 650);
    } catch {
      resolve();
    }
  });
}

async function pingVerifyIps(ipList) {
  const pingCmd = os.platform() === "win32"
    ? (ip) => `ping -n 1 -w 300 ${ip}`
    : (ip) => `ping -c 1 -W 1 ${ip}`;
  const results = new Map();
  await Promise.all(
    ipList.map(ip =>
      execAsync(pingCmd(ip))
        .then(() => results.set(ip, true))
        .catch(() => results.set(ip, false))
    )
  );
  return results;
}

function parseArpTable(stdout, subnetPrefix, gatewayIp) {
  const entries = new Map();
  const lines = String(stdout || "").split(/\r?\n/);
  for (const line of lines) {
    const mWin = line.match(/^\s*(\d+\.\d+\.\d+\.\d+)\s+([0-9a-fA-F:-]{17})\s+(dynamic|static)/i);
    const mUnix = !mWin ? line.match(/\((\d+\.\d+\.\d+\.\d+)\)\s+at\s+([0-9a-fA-F:]{17})/i) : null;
    const ip = mWin ? mWin[1] : (mUnix ? mUnix[1] : null);
    const rawMac = mWin ? mWin[2] : (mUnix ? mUnix[2] : null);
    const type = mWin ? mWin[3].toLowerCase() : "dynamic";

    if (!ip || !rawMac) continue;
    if (!ip.startsWith(`${subnetPrefix}.`)) continue;
    if (ip === `${subnetPrefix}.255` || ip === "255.255.255.255") continue;

    const lastOctet = parseInt(ip.split(".")[3], 10);
    if (lastOctet <= 0 || lastOctet >= 255) continue;

    const macNorm = rawMac.replace(/-/g, ":").toUpperCase();
    if (macNorm === "FF:FF:FF:FF:FF:FF" || macNorm === "00:00:00:00:00:00") continue;
    if (type === "static" && ip !== gatewayIp) continue;

    entries.set(ip, { ip, mac: macNorm });
  }
  return entries;
}

async function scanLocalNetworkDevices(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && lastLiveScanCache.devices.length > 0 && (now - lastLiveScanCache.timestamp) < 2000) {
    return lastLiveScanCache;
  }

  // 1. Cari interface jaringan IPv4 utama host saat ini
  const interfaces = os.networkInterfaces();
  let hostInterface = null;
  for (const ifName of Object.keys(interfaces)) {
    for (const addr of interfaces[ifName] || []) {
      if (addr.family === "IPv4" && !addr.internal) {
        if (!hostInterface || addr.address.startsWith("192.168.")) {
          hostInterface = { ...addr, ifName };
        }
      }
    }
  }

  if (!hostInterface) {
    return { timestamp: now, devices: [], gateway: null, hostIp: "", subnet: "" };
  }

  const hostIp = hostInterface.address;
  const hostMac = (hostInterface.mac || "").toUpperCase();
  const subnetPrefix = hostIp.split(".").slice(0, 3).join(".");
  const gatewayIp = `${subnetPrefix}.1`;

  // 2. Picu pembaruan tabel ARP subnet lokal agar perangkat yang baru masuk langsung terbaca
  await triggerSubnetArpDiscovery(subnetPrefix);

  // 3. Baca kandidat ARP, lalu ping-probe kandidat secara paralel agar entri stale langsung tervalidasi
  let arpEntries = new Map();
  let pingMap = new Map();
  try {
    const firstRead = await execAsync("arp -a");
    const candidates = parseArpTable(firstRead.stdout, subnetPrefix, gatewayIp);
    const candidateIps = Array.from(candidates.keys()).filter(ip => ip !== hostIp);
    if (candidateIps.length > 0) {
      pingMap = await pingVerifyIps(candidateIps);
    }
    const freshRead = await execAsync("arp -a");
    arpEntries = parseArpTable(freshRead.stdout, subnetPrefix, gatewayIp);
  } catch (err) {
    console.warn("ARP scan warning:", err.message);
  }

  // Pastikan host server sendiri termasuk
  arpEntries.set(hostIp, {
    ip: hostIp,
    mac: hostMac || "LOCAL-HOST",
    isHost: true
  });

  // 4. Resolve hostname nyata secara paralel (timeout 250ms per IP)
  const ipList = Array.from(arpEntries.keys()).sort((a, b) => {
    return parseInt(a.split(".")[3], 10) - parseInt(b.split(".")[3], 10);
  });

  const resolvedNames = await Promise.all(ipList.map(ip => resolveHostnameFast(ip)));
  const scannedAt = new Date().toISOString();

  let gatewayDevice = null;
  const clientDevices = [];

  ipList.forEach((ip, idx) => {
    const entry = arpEntries.get(ip);
    const mac = entry.mac;
    const dnsName = resolvedNames[idx];
    const isHost = Boolean(entry.isHost);
    const isGateway = ip === gatewayIp;
    const isPrivateMac = isLocallyAdministeredMac(mac);
    const pingAlive = isHost ? true : Boolean(pingMap.get(ip));

    let detectedName = dnsName || "";
    let type = "smartphone";
    let detectionNote = isPrivateMac ? "Private Wi-Fi MAC (HP/Mobile)" : "Hardware NIC MAC";

    if (isHost) {
      detectedName = dnsName || os.hostname() || "Komputer Server WiFi";
      type = "laptop";
      detectionNote = `Host Server (${hostInterface.ifName})`;
    } else if (isGateway) {
      detectedName = dnsName || "Router / Gateway WiFi Utama";
      type = "router";
      detectionNote = "Gateway Jaringan Lokal";
    } else if (!detectedName) {
      detectedName = isPrivateMac
        ? `Perangkat Mobile (${ip})`
        : `Perangkat Jaringan (${ip})`;
      type = isPrivateMac ? "smartphone" : "laptop";
    } else {
      const lower = detectedName.toLowerCase();
      if (lower.includes("iphone") || lower.includes("android") || lower.includes("galaxy") || lower.includes("redmi") || lower.includes("oppo") || lower.includes("vivo")) {
        type = "smartphone";
      } else if (lower.includes("tv")) {
        type = "tv";
      } else if (lower.includes("ipad") || lower.includes("tab")) {
        type = "tablet";
      } else {
        type = "laptop";
      }
    }

    const deviceObj = {
      id: `live-${mac.replace(/:/g, "").toLowerCase()}`,
      name: detectedName,
      type,
      ip,
      mac,
      frequency: detectionNote,
      pingAlive,
      status: "Aktif",
      isHost,
      isGateway,
      isLiveDetected: true,
      lastSeen: scannedAt
    };

    if (isGateway) {
      gatewayDevice = deviceObj;
    } else {
      clientDevices.push(deviceObj);
    }
  });

  lastLiveScanCache = {
    timestamp: now,
    scannedAt,
    hostIp,
    subnet: `${subnetPrefix}.0/24`,
    gateway: gatewayDevice,
    devices: clientDevices
  };

  return lastLiveScanCache;
}

// 2g. Real-Time Scan Perangkat WiFi Lokal (GET /api/wifi/live-scan)
app.get("/api/wifi/live-scan", async (req, res) => {
  try {
    const forceRefresh = req.query.refresh === "1" || req.query.refresh === "true";
    const scanResult = await scanLocalNetworkDevices(forceRefresh);

    // Identifikasi IP perangkat yang sedang membuka browser halaman ini
    let clientIp = (req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").toString();
    clientIp = clientIp.split(",")[0].trim().replace(/^::ffff:/, "");
    if (clientIp === "::1" || clientIp === "127.0.0.1") {
      clientIp = scanResult.hostIp;
    }

    const enrichedDevices = scanResult.devices.map(dev => ({
      ...dev,
      isCurrentDevice: Boolean(clientIp && dev.ip === clientIp)
    }));

    return res.json({
      success: true,
      source: "live-arp-scan",
      hostIp: scanResult.hostIp,
      clientIp,
      subnet: scanResult.subnet,
      scannedAt: scanResult.scannedAt,
      gateway: scanResult.gateway,
      count: enrichedDevices.length,
      devices: enrichedDevices
    });
  } catch (err) {
    console.error("Live WiFi scan error:", err);
    return res.status(500).json({
      success: false,
      message: "Gagal memindai jaringan lokal.",
      devices: []
    });
  }
});

// 2h. Router Sync Endpoint (Untuk MikroTik / OpenWrt / Agen Router Real-Time)
app.post("/api/router/sync-devices", async (req, res) => {
  try {
    const { ticketId, subscriptionId, devices } = req.body || {};
    if ((!ticketId && !subscriptionId) || !Array.isArray(devices)) {
      return res.status(400).json({ success: false, message: "ticketId/subscriptionId dan array devices wajib diisi." });
    }

    const list = await readRegistrations();
    const targetTicket = (ticketId || "").toUpperCase();
    const targetSub = (subscriptionId || "").toUpperCase();

    const index = list.findIndex(d => {
      const tId = (d.ticketId || "").toUpperCase();
      const sId = (d.subscriptionId || `ASH-SUB-${tId.replace(/[^0-9]/g, "")}`).toUpperCase();
      return (targetTicket && tId === targetTicket) || (targetSub && sId === targetSub);
    });

    if (index === -1) {
      return res.status(404).json({ success: false, message: "Pelanggan tidak ditemukan." });
    }

    list[index].wifiDevices = devices.map((dev, i) => ({
      ...dev,
      id: dev.id || `router-${Date.now()}-${i}`,
      lastSeen: dev.lastSeen || new Date().toISOString()
    }));
    list[index].wifiSyncedAt = new Date().toISOString();
    list[index].updatedAt = new Date().toISOString();

    await saveRegistrations(list);
    return res.json({
      success: true,
      count: list[index].wifiDevices.length,
      wifiDevices: list[index].wifiDevices
    });
  } catch (err) {
    console.error("Router sync devices error:", err);
    return res.status(500).json({ success: false, message: "Gagal menyinkronkan perangkat dari router." });
  }
});

// 2i. Sinkronisasi Real-Time Perangkat WiFi Lokal -> Cloud Firestore (Untuk Netlify Live View)
async function readWifiCloudSyncConfig() {
  try {
    const raw = await fs.readFile(WIFI_SYNC_CONFIG_FILE, "utf-8");
    const parsed = JSON.parse(raw);
    return {
      enabled: Boolean(parsed.enabled),
      ticketId: String(parsed.ticketId || "").trim().toUpperCase(),
      subscriptionId: String(parsed.subscriptionId || "").trim().toUpperCase(),
      intervalMs: Math.max(5000, Number(parsed.intervalMs) || 10000),
      lastSyncedAt: parsed.lastSyncedAt || null,
      lastDeviceCount: Number(parsed.lastDeviceCount || 0)
    };
  } catch {
    return { enabled: false, ticketId: "", subscriptionId: "", intervalMs: 10000, lastSyncedAt: null, lastDeviceCount: 0 };
  }
}

async function saveWifiCloudSyncConfig(cfg) {
  await fs.mkdir(path.dirname(WIFI_SYNC_CONFIG_FILE), { recursive: true });
  await fs.writeFile(WIFI_SYNC_CONFIG_FILE, JSON.stringify(cfg, null, 2), "utf-8");
}

function toFirestoreValue(val) {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === "boolean") return { booleanValue: val };
  if (typeof val === "number") {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map(toFirestoreValue) } };
  }
  if (typeof val === "object") {
    const fields = {};
    for (const [k, v] of Object.entries(val)) {
      if (v !== undefined) fields[k] = toFirestoreValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function fromFirestoreValue(v) {
  if (!v || typeof v !== "object") return null;
  if ("stringValue" in v) return v.stringValue;
  if ("booleanValue" in v) return v.booleanValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return Number(v.doubleValue);
  if ("arrayValue" in v) return (v.arrayValue?.values || []).map(fromFirestoreValue);
  if ("mapValue" in v) {
    const out = {};
    for (const [k, fv] of Object.entries(v.mapValue?.fields || {})) {
      out[k] = fromFirestoreValue(fv);
    }
    return out;
  }
  return null;
}

async function fetchExistingSavedDevicesFromCloud(ticketId) {
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/registrations/${encodeURIComponent(ticketId)}`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const docJson = await res.json();
    const rawArr = fromFirestoreValue(docJson?.fields?.wifiDevices);
    return Array.isArray(rawArr) ? rawArr : [];
  } catch {
    return [];
  }
}

let isCloudSyncRunning = false;
async function runWifiCloudSyncOnce(ticketIdOverride = null) {
  if (isCloudSyncRunning) return { skipped: true };
  isCloudSyncRunning = true;
  try {
    const cfg = await readWifiCloudSyncConfig();
    const targetTicket = (ticketIdOverride || cfg.ticketId || "").trim().toUpperCase();
    if (!targetTicket) return { success: false, message: "ticketId target sinkronisasi belum diatur." };

    const scanResult = await scanLocalNetworkDevices(true);
    const liveClients = (scanResult.devices || []).filter(d => !d.isGateway);

    // Ambil status blokir/nama kustom yang sudah ada di Firestore atau lokal agar tidak tertimpa
    const [cloudSaved, localList] = await Promise.all([
      fetchExistingSavedDevicesFromCloud(targetTicket),
      readRegistrations()
    ]);
    const localIdx = localList.findIndex(r => String(r.ticketId || "").toUpperCase() === targetTicket);
    const existingSaved = cloudSaved.length > 0
      ? cloudSaved
      : (localIdx !== -1 && Array.isArray(localList[localIdx].wifiDevices) ? localList[localIdx].wifiDevices : []);

    const byMac = new Map();
    const byIp = new Map();
    for (const s of existingSaved) {
      if (s?.mac) byMac.set(String(s.mac).toUpperCase(), s);
      if (s?.ip) byIp.set(String(s.ip), s);
    }

    const syncedAt = scanResult.scannedAt || new Date().toISOString();
    const mergedDevices = liveClients.map(live => {
      const saved = (live.mac && byMac.get(live.mac.toUpperCase())) || (live.ip && byIp.get(live.ip));
      const isBlocked = Boolean(saved && (saved.status === "Diblokir" || saved.status === "blocked" || saved.blocked === true));
      return {
        id: saved?.id || live.id,
        name: saved?.customName || (saved?.name && !saved.name.startsWith("Perangkat ") ? saved.name : live.name),
        type: live.type || "smartphone",
        ip: live.ip,
        mac: live.mac,
        frequency: live.frequency || "",
        status: isBlocked ? "Diblokir" : "Aktif",
        blocked: isBlocked,
        isHost: Boolean(live.isHost),
        isLiveDetected: true,
        lastSeen: syncedAt
      };
    });

    // Update local registrations.json bila ada tiketnya
    if (localIdx !== -1) {
      localList[localIdx].wifiDevices = mergedDevices;
      localList[localIdx].wifiSyncUpdatedAt = syncedAt;
      localList[localIdx].wifiSyncSource = "local-pc-arp-sync";
      localList[localIdx].updatedAt = syncedAt;
      await saveRegistrations(localList);
    }

    // Push ke Firestore REST API agar Netlify (ashtatic.netlify.app) ikut real-time
    const fsUrl = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/registrations/${encodeURIComponent(targetTicket)}?updateMask.fieldPaths=wifiDevices&updateMask.fieldPaths=wifiSyncUpdatedAt&updateMask.fieldPaths=wifiSyncSource&updateMask.fieldPaths=wifiSubnet`;
    const fsRes = await fetch(fsUrl, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fields: {
          wifiDevices: toFirestoreValue(mergedDevices),
          wifiSyncUpdatedAt: toFirestoreValue(syncedAt),
          wifiSyncSource: toFirestoreValue("local-pc-arp-sync"),
          wifiSubnet: toFirestoreValue(scanResult.subnet || "LAN")
        }
      })
    });

    const cloudSynced = fsRes.ok;
    if (cfg.ticketId === targetTicket) {
      await saveWifiCloudSyncConfig({
        ...cfg,
        lastSyncedAt: syncedAt,
        lastDeviceCount: mergedDevices.length
      });
    }

    return {
      success: true,
      cloudSynced,
      ticketId: targetTicket,
      count: mergedDevices.length,
      syncedAt,
      devices: mergedDevices
    };
  } catch (err) {
    console.warn("⚠️ WiFi Cloud Sync warning:", err.message);
    return { success: false, message: err.message };
  } finally {
    isCloudSyncRunning = false;
  }
}

app.get("/api/wifi/cloud-sync", async (req, res) => {
  const cfg = await readWifiCloudSyncConfig();
  return res.json({ success: true, config: cfg });
});

app.post("/api/wifi/cloud-sync", verifyAdmin, async (req, res) => {
  try {
    const { enabled, ticketId, subscriptionId, syncNow } = req.body || {};
    const prev = await readWifiCloudSyncConfig();
    const nextCfg = {
      enabled: enabled !== undefined ? Boolean(enabled) : prev.enabled,
      ticketId: ticketId !== undefined ? String(ticketId || "").trim().toUpperCase() : prev.ticketId,
      subscriptionId: subscriptionId !== undefined ? String(subscriptionId || "").trim().toUpperCase() : prev.subscriptionId,
      intervalMs: prev.intervalMs || 10000,
      lastSyncedAt: prev.lastSyncedAt,
      lastDeviceCount: prev.lastDeviceCount || 0
    };
    await saveWifiCloudSyncConfig(nextCfg);

    let syncResult = null;
    if (syncNow || (nextCfg.enabled && nextCfg.ticketId)) {
      syncResult = await runWifiCloudSyncOnce(nextCfg.ticketId);
    }

    const latestCfg = await readWifiCloudSyncConfig();
    return res.json({ success: true, config: latestCfg, syncResult });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// 2j. Speed Test Mini & Ping Probe Real-Time (Untuk Pelanggan di Menu WiFi & Lapor)
app.get("/api/network/ping", (req, res) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.json({ ok: true, serverTime: Date.now() });
});

app.get("/api/network/speedtest", (req, res) => {
  const reqBytes = parseInt(req.query.bytes || "2097152", 10);
  const size = Math.max(262144, Math.min(isNaN(reqBytes) ? 2097152 : reqBytes, 4194304));
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.setHeader("Content-Type", "application/octet-stream");
  res.setHeader("Content-Length", String(size));
  res.send(crypto.randomBytes(size));
});

// 3. Admin: Ambil Semua Registrasi (GET /api/admin/registrations)
app.get("/api/admin/registrations", verifyAdmin, async (req, res) => {
  try {
    const list = await readRegistrations();
    return res.json({
      success: true,
      count: list.length,
      registrations: list
    });
  } catch (error) {
    console.error("API Admin registrations error:", error);
    return res.status(500).json({ success: false, message: "Gagal mengambil data." });
  }
});

// 4. Admin: Update Status Pendaftaran (PUT /api/admin/update-status/:ticketId)
app.put("/api/admin/update-status/:ticketId", verifyAdmin, async (req, res) => {
  try {
    const ticketId = req.params.ticketId;
    const { status, technician, notes, technicianVisitDate, technicianVisitSlot } = req.body;

    const list = await readRegistrations();
    const index = list.findIndex(d => d.ticketId === ticketId);

    if (index === -1) {
      return res.status(404).json({ success: false, message: "Data tidak ditemukan." });
    }

    const nowIso = new Date().toISOString();
    const prevStatus = String(list[index].status || "").trim().toLowerCase();
    const normalizedNewStatus = String(status || "").trim().toLowerCase();
    const isNowActive = normalizedNewStatus === "selesai" || normalizedNewStatus === "aktif";

    if (status) list[index].status = status;
    if (isNowActive) {
      if (!list[index].activatedAt || (prevStatus !== "selesai" && prevStatus !== "aktif")) {
        list[index].activatedAt = list[index].activatedAt || nowIso;
      }
      if (!list[index].completedAt) list[index].completedAt = list[index].activatedAt;
    }
    if (technician !== undefined) list[index].technician = technician;
    if (notes !== undefined) list[index].adminNotes = notes;
    if (technicianVisitDate !== undefined) list[index].technicianVisitDate = String(technicianVisitDate || "").trim();
    if (technicianVisitSlot !== undefined) list[index].technicianVisitSlot = String(technicianVisitSlot || "").trim();
    list[index].updatedAt = nowIso;
    appendActivityLog(list[index], {
      action: "status_update",
      label: `Status Layanan: ${status || list[index].status}`,
      detail: `${notes || ""}${technicianVisitDate ? ` • Jadwal: ${technicianVisitDate}${technicianVisitSlot ? ` (${technicianVisitSlot})` : ""}` : ""}`.trim(),
      actor: "Admin",
      timestamp: nowIso
    });

    await saveRegistrations(list);

    console.log(`[UPDATE STATUS] Tiket: ${ticketId} -> Status: ${status}`);

    return res.json({
      success: true,
      message: "Status pendaftaran berhasil diperbarui.",
      data: list[index]
    });
  } catch (error) {
    console.error("API Update status error:", error);
    return res.status(500).json({ success: false, message: "Gagal memperbarui status." });
  }
});

// 4b. Admin: Update Status Isolir Sementara Pelanggan (PUT /api/admin/isolation/:ticketId)
app.put("/api/admin/isolation/:ticketId", verifyAdmin, async (req, res) => {
  try {
    const ticketId = req.params.ticketId;
    const { isolated, isolationReason } = req.body || {};
    const list = await readRegistrations();
    const index = list.findIndex(d => d.ticketId === ticketId);
    if (index === -1) {
      return res.status(404).json({ success: false, message: "Pelanggan tidak ditemukan." });
    }
    list[index].isolated = Boolean(isolated);
    list[index].isolationReason = isolationReason || (isolated ? "Tunggakan melewati jatuh tempo tanggal 15" : "");
    list[index].isolationUpdatedAt = new Date().toISOString();
    list[index].updatedAt = new Date().toISOString();
    await saveRegistrations(list);
    return res.json({ success: true, data: list[index] });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Gagal memperbarui status isolir." });
  }
});

// 5. Admin: Hapus Registrasi (DELETE /api/admin/delete/:ticketId)
app.delete("/api/admin/delete/:ticketId", verifyAdmin, async (req, res) => {
  try {
    const ticketId = req.params.ticketId;
    let list = await readRegistrations();
    const initialLen = list.length;
    list = list.filter(d => d.ticketId !== ticketId);

    if (list.length === initialLen) {
      return res.status(404).json({ success: false, message: "Data tidak ditemukan." });
    }

    await saveRegistrations(list);
    return res.json({ success: true, message: "Data pendaftaran berhasil dihapus." });
  } catch (error) {
    console.error("API Delete error:", error);
    return res.status(500).json({ success: false, message: "Gagal menghapus data." });
  }
});

// 6. Public Summary Stats (GET /api/stats)
app.get("/api/stats", async (req, res) => {
  try {
    const list = await readRegistrations();
    return res.json({
      success: true,
      total: list.length,
      active: list.filter(d => d.status === "selesai" || d.status === "aktif").length
    });
  } catch (err) {
    return res.json({ success: false, total: 0, active: 0 });
  }
});

// ========================================================
// API ROUTES UNTUK LAPOR GANGGUAN JARINGAN
// ========================================================

// 1. Submit Laporan Baru (POST /api/reports/submit)
app.post("/api/reports/submit", async (req, res) => {
  try {
    const {
      subscriptionId,
      ticketId,
      customerName,
      phone,
      category,
      categoryLabel,
      description,
      urgency,
      customSSID,
      customPassword,
      speedTestResult
    } = req.body;

    if (!phone || !category) {
      return res.status(400).json({
        success: false,
        message: "Nomor WhatsApp dan Kategori Gangguan wajib diisi."
      });
    }

    const yy = new Date().getFullYear().toString().slice(-2);
    const mm = (new Date().getMonth() + 1).toString().padStart(2, "0");
    const rand = Math.floor(1000 + Math.random() * 9000);
    const reportId = req.body.reportId || `ASH-LPR-${yy}${mm}-${rand}`;

    const newReport = {
      reportId,
      subscriptionId: subscriptionId || "-",
      ticketId: ticketId || "-",
      customerName: customerName || "Pelanggan Ashtatic",
      phone: phone || "-",
      category: category || "lainnya",
      categoryLabel: categoryLabel || "Kendala Jaringan",
      description: description || "Tidak ada rincian tambahan",
      urgency: urgency || "sedang",
      status: "menunggu", // menunggu | proses | selesai
      technician: "",
      adminNotes: "",
      customSSID: customSSID || "",
      customPassword: customPassword || "",
      speedTestResult: speedTestResult || null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const reports = await readReports();
    reports.unshift(newReport);
    await saveReports(reports);

    // Kirim notifikasi email ke Admin via Resend secara non-blocking
    sendNetworkReportEmail(newReport).catch(e => console.warn("Report email warn:", e.message));

    return res.status(201).json({
      success: true,
      message: "Laporan gangguan berhasil dibuat dan diteruskan ke teknisi.",
      reportId,
      data: newReport
    });
  } catch (err) {
    console.error("API submit report error:", err);
    return res.status(500).json({ success: false, message: "Terjadi kesalahan pada server saat memproses laporan." });
  }
});

// 2. Cari Laporan Berdasarkan ID Langganan / No Tiket / No Laporan (GET /api/reports/:query)
app.get("/api/reports/:query", async (req, res) => {
  try {
    const query = req.params.query.trim().toUpperCase();
    const reports = await readReports();

    const matches = reports.filter(r => {
      const repId = (r.reportId || "").toUpperCase();
      const subId = (r.subscriptionId || "").toUpperCase();
      const tId = (r.ticketId || "").toUpperCase();
      const ph = (r.phone || "").replace(/[^0-9]/g, "");
      const cleanQ = query.replace(/[^0-9]/g, "");

      return (
        repId === query ||
        subId === query ||
        tId === query ||
        (cleanQ.length >= 8 && ph.includes(cleanQ))
      );
    });

    return res.json({
      success: true,
      data: matches
    });
  } catch (err) {
    console.error("API get reports error:", err);
    return res.status(500).json({ success: false, message: "Gagal mengambil data laporan." });
  }
});

// 3. Admin: Ambil Semua Laporan Gangguan (GET /api/admin/reports)
app.get("/api/admin/reports", verifyAdmin, async (req, res) => {
  try {
    const reports = await readReports();
    return res.json({
      success: true,
      data: reports
    });
  } catch (err) {
    console.error("API admin get reports error:", err);
    return res.status(500).json({ success: false, message: "Gagal memuat laporan admin." });
  }
});

function findRegistrationIndexByReport(list, report) {
  const tId = String(report?.ticketId || "").trim().toUpperCase();
  const subId = String(report?.subscriptionId || "").trim().toUpperCase();
  const repPhone = normalizePhoneDigits(report?.phone || "");

  return list.findIndex(item => {
    const itemTicket = String(item.ticketId || "").trim().toUpperCase();
    const itemSub = String(item.subscriptionId || `ASH-SUB-${itemTicket.replace(/[^0-9]/g, "")}`).trim().toUpperCase();
    const itemPhone = normalizePhoneDigits(item.phone || "");
    return (
      (tId && tId !== "-" && itemTicket === tId) ||
      (subId && subId !== "-" && itemSub === subId) ||
      (repPhone.length >= 9 && itemPhone === repPhone)
    );
  });
}

// 4. Admin: Update Status Laporan Gangguan (PUT /api/admin/reports/:reportId)
app.put("/api/admin/reports/:reportId", verifyAdmin, async (req, res) => {
  try {
    const { reportId } = req.params;
    const { status, technician, adminNotes, applyWifiChange, technicianVisitDate, technicianVisitSlot } = req.body;

    const reports = await readReports();
    const idx = reports.findIndex(r => r.reportId === reportId);
    if (idx === -1) {
      return res.status(404).json({ success: false, message: "Laporan tidak ditemukan." });
    }

    const nowIso = new Date().toISOString();
    const report = reports[idx];
    const reqSSID = String(report.customSSID || "").trim();
    const reqPass = String(report.customPassword || "");
    const hasWifiPayload = Boolean(reqSSID || reqPass);
    const shouldApplyWifi = hasWifiPayload && (
      applyWifiChange === true ||
      (status === "selesai" && applyWifiChange !== false && !report.wifiApplied)
    );

    let updatedCustomer = null;
    if (shouldApplyWifi) {
      if (reqSSID && reqSSID.length < 3) {
        return res.status(400).json({ success: false, message: "Nama WiFi (SSID) baru minimal 3 karakter." });
      }
      if (reqPass && reqPass.length < 8) {
        return res.status(400).json({ success: false, message: "Kata sandi WiFi baru minimal 8 karakter." });
      }

      const regList = await readRegistrations();
      const regIdx = findRegistrationIndexByReport(regList, report);
      if (regIdx !== -1) {
        const nextSSID = reqSSID || regList[regIdx].wifiSSID || "Ashtatic-AirPro";
        const nextPass = reqPass || regList[regIdx].wifiPassword || "ashtatic2026";
        regList[regIdx].wifiSSID = nextSSID;
        regList[regIdx].wifiPassword = nextPass;
        regList[regIdx].wifiConfiguredAt = nowIso;
        regList[regIdx].updatedAt = nowIso;
        appendActivityLog(regList[regIdx], {
          action: "wifi_approved",
          label: "Permintaan Ganti WiFi Disetujui Admin",
          detail: `SSID: ${nextSSID}`,
          actor: technician || "Admin",
          timestamp: nowIso
        });
        await saveRegistrations(regList);
        updatedCustomer = regList[regIdx];
        report.wifiApplied = true;
        report.wifiAppliedAt = nowIso;
        report.appliedWifiSSID = nextSSID;
      }
    }

    if (status) report.status = status;
    if (technician !== undefined) report.technician = technician;
    if (adminNotes !== undefined) report.adminNotes = adminNotes;
    if (technicianVisitDate !== undefined) report.technicianVisitDate = String(technicianVisitDate || "").trim();
    if (technicianVisitSlot !== undefined) report.technicianVisitSlot = String(technicianVisitSlot || "").trim();
    report.updatedAt = nowIso;

    await saveReports(reports);

    return res.json({
      success: true,
      message: updatedCustomer
        ? "Status laporan diperbarui & WiFi baru diterapkan ke profil pelanggan."
        : "Status laporan berhasil diperbarui.",
      data: report,
      updatedCustomer
    });
  } catch (err) {
    console.error("API update report error:", err);
    return res.status(500).json({ success: false, message: "Gagal memperbarui status laporan." });
  }
});

// 5. Admin: Hapus Laporan Gangguan (DELETE /api/admin/reports/:reportId)
app.delete("/api/admin/reports/:reportId", verifyAdmin, async (req, res) => {
  try {
    const { reportId } = req.params;
    let reports = await readReports();
    const initialLen = reports.length;
    reports = reports.filter(r => r.reportId !== reportId);

    if (reports.length === initialLen) {
      return res.status(404).json({ success: false, message: "Laporan tidak ditemukan." });
    }

    await saveReports(reports);
    return res.json({ success: true, message: "Laporan gangguan berhasil dihapus." });
  } catch (err) {
    console.error("API delete report error:", err);
    return res.status(500).json({ success: false, message: "Gagal menghapus laporan." });
  }
});

// 6. Pelanggan: Beri Rating & Ulasan Penanganan Teknisi (POST /api/reports/:reportId/rate)
app.post("/api/reports/:reportId/rate", async (req, res) => {
  try {
    const { reportId } = req.params;
    const ratingNum = Number(req.body?.rating || req.body?.customerRating || 0);
    const feedback = String(req.body?.feedback || req.body?.customerFeedback || "").trim().slice(0, 400);

    if (isNaN(ratingNum) || ratingNum < 1 || ratingNum > 5) {
      return res.status(400).json({ success: false, message: "Rating bintang harus antara 1 sampai 5." });
    }

    const reports = await readReports();
    const idx = reports.findIndex(r => r.reportId === reportId);
    if (idx === -1) {
      return res.status(404).json({ success: false, message: "Tiket laporan tidak ditemukan." });
    }
    if (String(reports[idx].status || "").toLowerCase() !== "selesai") {
      return res.status(400).json({ success: false, message: "Rating hanya dapat diberikan setelah laporan berstatus Selesai." });
    }

    const nowIso = new Date().toISOString();
    reports[idx].customerRating = Math.round(ratingNum);
    reports[idx].customerFeedback = feedback;
    reports[idx].ratedAt = nowIso;
    reports[idx].updatedAt = nowIso;
    await saveReports(reports);

    return res.json({ success: true, message: "Terima kasih atas rating & ulasan Anda!", data: reports[idx] });
  } catch (err) {
    console.error("API rate report error:", err);
    return res.status(500).json({ success: false, message: "Gagal menyimpan rating." });
  }
});

// ========================================================
// ACCOUNT, MONTHLY BILLING & BORDERPAY QRIS PAYMENT ROUTES
// ========================================================

// 6a. Login Pelanggan berdasarkan Nomor Telepon (GET /api/account/login/:phone)
app.get("/api/account/login/:phone", async (req, res) => {
  try {
    const inputNorm = normalizePhoneDigits(decodeURIComponent(req.params.phone));
    if (!inputNorm || inputNorm.length < 8) {
      return res.status(400).json({ success: false, message: "Nomor telepon tidak valid." });
    }

    const list = await readRegistrations();
    const matches = list.filter(item =>
      normalizePhoneDigits(item.phone) === inputNorm ||
      (item.backupPhone && normalizePhoneDigits(item.backupPhone) === inputNorm)
    );

    if (matches.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Nomor telepon tidak ditemukan di database lokal."
      });
    }

    const enriched = matches.map(m => ({
      ...m,
      subscriptionId: m.subscriptionId || `ASH-SUB-${(m.ticketId || "").replace(/[^0-9]/g, "")}`
    }));

    return res.json({
      success: true,
      accounts: enriched
    });
  } catch (err) {
    console.error("API account login error:", err);
    return res.status(500).json({ success: false, message: "Gagal memproses login akun." });
  }
});

// 6b. Buat Transaksi QRIS via BorderPay (POST /api/payment/qris)
app.post("/api/payment/qris", async (req, res) => {
  try {
    if (Date.now() < QRIS_OPEN_TIMESTAMP) {
      return res.status(403).json({
        success: false,
        code: "QRIS_NOT_OPEN_YET",
        error: "Pembayaran QRIS belum dibuka. Fitur pembayaran QRIS mulai aktif pada bulan Maret 2027."
      });
    }

    const { amount, reference_id, customer_name } = req.body;
    const numericAmount = parseInt(amount, 10);

    if (!BORDERPAY_API_KEY) {
      return res.status(500).json({ success: false, error: "Konfigurasi layanan pembayaran QRIS belum diatur di server." });
    }

    if (isNaN(numericAmount) || numericAmount < 1000) {
      return res.status(422).json({ success: false, error: "Minimum pembayaran QRIS adalah Rp 1.000." });
    }

    const refId = reference_id || `ASH-PAY-${Date.now()}`;
    const payload = {
      amount: numericAmount,
      method: "qris",
      reference_id: refId
    };

    const response = await fetch(`${BORDERPAY_BASE_URL}/payments`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${BORDERPAY_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });

    const data = await response.json();

    if (!response.ok) {
      const gwErr = data.message || data.error || data.errors || JSON.stringify(data);
      console.error("QRIS gateway error:", data);
      return res.status(response.status).json({
        success: false,
        error: `Gagal membuat QRIS (HTTP ${response.status})`,
        details: typeof gwErr === "string" ? gwErr : JSON.stringify(gwErr),
        raw: data
      });
    }

    const qrString = data.qr_string || data.qr_code || data.qris_string || "";
    const expiryDate = new Date(Date.now() + 60 * 60 * 1000); // Tepat 1 jam untuk QRIS
    const formattedTotal = new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      minimumFractionDigits: 0
    }).format(numericAmount);

    return res.json({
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
        customerName: customer_name || "Pelanggan Ashtatic",
        raw: data
      }
    });
  } catch (err) {
    console.error("QRIS Exception:", err);
    return res.status(500).json({
      success: false,
      error: "Gagal membuat pembayaran QRIS.",
      details: err.message
    });
  }
});

// 6c. Cek Status Pembayaran QRIS (GET /api/payment/status/:transactionId)
app.get("/api/payment/status/:transactionId", async (req, res) => {
  try {
    const { transactionId } = req.params;
    if (!BORDERPAY_API_KEY) {
      return res.status(500).json({ success: false, error: "Konfigurasi layanan pembayaran QRIS belum diatur." });
    }

    // Cek batas kadaluarsa 1 jam pada catatan lokal lebih dulu
    const payments = await readPayments();
    const localIdx = payments.findIndex(p => p.referenceId === transactionId);
    if (localIdx !== -1 && payments[localIdx].status !== "paid") {
      const expIso = payments[localIdx].expiredAtISO;
      const createdIso = payments[localIdx].createdAt;
      const expTime = expIso
        ? new Date(expIso).getTime()
        : (createdIso ? new Date(createdIso).getTime() + 60 * 60 * 1000 : null);

      if (expTime && Date.now() >= expTime) {
        payments[localIdx].status = "expired";
        payments[localIdx].updatedAt = new Date().toISOString();
        await savePayments(payments);
        return res.json({
          success: true,
          data: {
            status: "EXPIRED",
            isPaid: false,
            reference_id: transactionId,
            amount: payments[localIdx].amount,
            paid_at: null,
            method: "qris"
          }
        });
      }
    }

    const response = await fetch(`${BORDERPAY_BASE_URL}/payments/${encodeURIComponent(transactionId)}`, {
      headers: {
        "Authorization": `Bearer ${BORDERPAY_API_KEY}`
      }
    });

    const data = await response.json();
    if (!response.ok) {
      return res.status(response.status).json({
        success: false,
        error: data.message || `Gagal memeriksa status QRIS (HTTP ${response.status})`
      });
    }

    const statusUpper = String(data.status || "").toUpperCase();
    const isPaid = ["PAID", "SUCCESS", "SETTLEMENT", "COMPLETED"].includes(statusUpper);

    // Sinkronkan status lunas ke data/payments.json & kirim notifikasi email otomatis
    if (isPaid && localIdx !== -1) {
      if (payments[localIdx].status !== "paid") {
        payments[localIdx].status = "paid";
        payments[localIdx].paidAt = data.paid_at || new Date().toISOString();
        payments[localIdx].updatedAt = new Date().toISOString();
        await savePayments(payments);
      }
      await dispatchPaidEmailOnce(payments[localIdx], payments);
    }

    return res.json({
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
    });
  } catch (err) {
    console.error("QRIS Status Exception:", err);
    return res.status(500).json({ success: false, error: "Gagal mengecek status pembayaran QRIS." });
  }
});

// Helper: Kirim Email Pembayaran Berhasil sekali per transaksi agar tidak duplikat
async function dispatchPaidEmailOnce(paymentRecord, paymentsList = null) {
  if (!paymentRecord || paymentRecord.emailNotified) return null;
  const emailRes = await sendPaymentSuccessEmail(paymentRecord);
  if (emailRes && emailRes.success) {
    paymentRecord.emailNotified = true;
    paymentRecord.emailNotifiedAt = new Date().toISOString();
    paymentRecord.resendEmailId = emailRes.emailId || "";
    if (Array.isArray(paymentsList)) {
      await savePayments(paymentsList);
    }
  }
  return emailRes;
}

// 6c-2. Endpoint Kirim Notifikasi Email Pembayaran Lunas (POST /api/payment/notify-email)
app.post("/api/payment/notify-email", async (req, res) => {
  try {
    const payment = req.body || {};
    if (!payment.referenceId) {
      return res.status(400).json({ success: false, error: "referenceId wajib diisi." });
    }
    const payments = await readPayments();
    const idx = payments.findIndex(p => p.referenceId === payment.referenceId);
    if (idx !== -1 && payments[idx].emailNotified) {
      return res.json({ success: true, alreadySent: true });
    }
    const targetRecord = idx !== -1 ? { ...payments[idx], ...payment } : payment;
    if (idx !== -1) payments[idx] = targetRecord;
    const emailRes = await dispatchPaidEmailOnce(targetRecord, idx !== -1 ? payments : null);
    return res.json({ success: Boolean(emailRes?.success), ...(emailRes || {}) });
  } catch (err) {
    console.error("Notify email error:", err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 6c-3. Admin: Kirim Email Pengingat Tagihan via Resend (POST /api/billing/send-reminder)
app.post("/api/billing/send-reminder", verifyAdmin, async (req, res) => {
  try {
    const reminder = req.body || {};
    if (!reminder.fullName) {
      return res.status(400).json({ success: false, error: "Data pelanggan wajib diisi." });
    }
    const emailRes = await sendPaymentReminderEmail(reminder);
    return res.status(emailRes.success ? 200 : 500).json(emailRes);
  } catch (err) {
    console.error("Billing reminder email error:", err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 6c-4. Fallback Email Notifikasi Pendaftaran Baru & Laporan Gangguan (Untuk Mode Cloud)
app.post("/api/notify/registration", async (req, res) => {
  try {
    const reg = req.body || {};
    if (!reg.ticketId) return res.status(400).json({ success: false, error: "ticketId wajib diisi." });
    const emailRes = await sendNewRegistrationEmail(reg);
    return res.status(emailRes.success ? 200 : 500).json(emailRes);
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

app.post("/api/notify/report", async (req, res) => {
  try {
    const rep = req.body || {};
    if (!rep.reportId) return res.status(400).json({ success: false, error: "reportId wajib diisi." });
    const emailRes = await sendNetworkReportEmail(rep);
    return res.status(emailRes.success ? 200 : 500).json(emailRes);
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 6c-5. Admin: Kirim Email ke Pelanggan saat Request WiFi / Laporan / Upgrade Disetujui (POST /api/notify/customer-update)
app.post("/api/notify/customer-update", verifyAdmin, async (req, res) => {
  try {
    const body = req.body || {};
    const type = String(body.type || "").toLowerCase();
    let emailRes;
    if (type === "report_status") {
      emailRes = await sendReportStatusCustomerEmail(body);
    } else if (type === "package_upgrade") {
      emailRes = await sendPackageUpgradeCustomerEmail(body);
    } else if (type === "broadcast_announcement") {
      const reqOrigin = `${req.protocol}://${req.get("host")}`;
      emailRes = await sendBroadcastAnnouncementEmail({
        ...body,
        baseSiteUrl: body.baseSiteUrl || reqOrigin
      });
    } else {
      return res.status(400).json({ success: false, error: "Tipe notifikasi tidak dikenal." });
    }
    return res.status(emailRes.success ? 200 : 500).json(emailRes);
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 6c-5b. Kirim Email H-3 Add-on (Netflix / YouTube) + Notif Keputusan ke Admin
app.post("/api/notify/addon-expiry-h3", async (req, res) => {
  try {
    const body = req.body || {};
    if (!body.ticketId) return res.status(400).json({ success: false, error: "ticketId wajib diisi." });
    const reqOrigin = `${req.protocol}://${req.get("host")}`;
    const emailRes = await sendAddonExpiryH3CustomerEmail({
      ...body,
      baseSiteUrl: body.baseSiteUrl || reqOrigin
    });
    return res.status(emailRes.success ? 200 : 500).json(emailRes);
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

app.post("/api/notify/addon-decision", async (req, res) => {
  try {
    const body = req.body || {};
    if (!body.ticketId || !body.decision) return res.status(400).json({ success: false, error: "ticketId dan decision wajib diisi." });
    const reqOrigin = `${req.protocol}://${req.get("host")}`;
    const emailRes = await sendAddonDecisionAdminEmail({
      ...body,
      baseSiteUrl: body.baseSiteUrl || reqOrigin
    });
    return res.status(emailRes.success ? 200 : 500).json(emailRes);
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 6c-5c. 1-Klik Langsung dari Tombol Email H-3 -> langsung simpan keputusan & kirim ke Panel Admin -> respon OK
app.get("/api/notify/addon-decision-action", async (req, res) => {
  try {
    const ticketId = String(req.query.ticket || "").trim().toUpperCase();
    const decision = String(req.query.decision || "").trim().toLowerCase();
    const addonType = req.query.addonType === "extra" ? "extra" : "netflix";
    const addonKey = String(req.query.addonKey || "").trim();
    const reqOrigin = `${req.protocol}://${req.get("host")}`;
    const list = await readRegistrations();
    const localCustomer = list.find(r => String(r.ticketId || "").toUpperCase() === ticketId) || null;

    const result = await applyOneClickAddonDecision({
      ticketId,
      decision,
      addonType,
      addonKey,
      source: "email_h3_button",
      baseSiteUrl: reqOrigin,
      localCustomer,
      previewCookieHeader: req.headers.cookie || "",
      saveLocalCustomer: async (_cust, patchObj) => {
        const idx = list.findIndex(r => String(r.ticketId || "").toUpperCase() === ticketId);
        if (idx !== -1) {
          list[idx] = { ...list[idx], ...patchObj };
          await saveRegistrations(list);
        }
      }
    });

    if (result.previewLockCookie) {
      res.setHeader("Set-Cookie", result.previewLockCookie);
    }
    const html = buildAddonDecisionResultHtml(result);
    return res.status(result.statusCode || 200).set("Content-Type", "text/html; charset=utf-8").send(html);
  } catch (err) {
    const html = buildAddonDecisionResultHtml({ ok: false, errorMessage: err.message });
    return res.status(500).set("Content-Type", "text/html; charset=utf-8").send(html);
  }
});

// 6c-6. Admin: Jalankan Auto-Reminder Tagihan Sebelum Tanggal 15 (H-3 tgl 12 / H-1 tgl 14 atau manual run)
app.post("/api/billing/auto-reminder-run", verifyAdmin, async (req, res) => {
  try {
    const now = new Date();
    const jakartaNow = new Date(now.toLocaleString("en-US", { timeZone: "Asia/Jakarta" }));
    const dayOfMonth = jakartaNow.getDate();
    const force = Boolean(req.body?.force);
    const shouldRunBilling = force || dayOfMonth === 12 || dayOfMonth === 14;
    const reqOrigin = `${req.protocol}://${req.get("host")}`;

    const [regs, payments] = await Promise.all([readRegistrations(), readPayments()]);
    const activeCustomers = regs.filter(r => {
      const st = String(r.status || "").toLowerCase();
      return st === "aktif" || st === "selesai";
    });

    // Scan H-3 Add-on Netflix / YouTube
    let addonH3Sent = 0;
    let addonH3Failed = 0;
    const nowDayUtc = Date.UTC(jakartaNow.getFullYear(), jakartaNow.getMonth(), jakartaNow.getDate());
    for (const cust of activeCustomers) {
      const ticketId = String(cust.ticketId || "").toUpperCase();
      for (const [addonType, addonObj] of [["netflix", cust.netflixBonus], ["extra", cust.extraAddon]]) {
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

        const mRes = await sendAddonExpiryH3CustomerEmail({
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
          baseSiteUrl: reqOrigin
        });
        if (mRes.success) addonH3Sent += 1;
        else addonH3Failed += 1;
      }
    }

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
      let regsDirty = false;
      for (const cust of activeCustomers) {
        const tId = String(cust.ticketId || "").toUpperCase();
        if (!tId || paidForCurr.has(tId) || cust.isolated) continue;
        const idx = regs.findIndex(r => String(r.ticketId || "").toUpperCase() === tId);
        if (idx !== -1) {
          regs[idx].isolated = true;
          regs[idx].isolationReason = "Tagihan melewati batas tanggal 27 (denda harian dihentikan)";
          regs[idx].autoIsolatedMonth = currYM;
          regs[idx].autoIsolatedReason = "unpaid_past_day_27";
          regs[idx].autoIsolatedAt = nowIso;
          regs[idx].isolationUpdatedAt = nowIso;
          regs[idx].updatedAt = nowIso;
          appendActivityLog(regs[idx], {
            action: "auto_isolated_day27",
            label: "Akun Terisolir Otomatis (Lewat Tgl 27)",
            detail: `Belum ada pembayaran untuk ${currYM} hingga tgl ${dayOfMonth}; denda dihentikan.`,
            actor: "Sistem",
            timestamp: nowIso
          });
          regsDirty = true;
          autoIsolatedCount += 1;
          patchFirestoreRegistration(tId, {
            isolated: true,
            isolationReason: regs[idx].isolationReason,
            autoIsolatedMonth: currYM,
            autoIsolatedReason: "unpaid_past_day_27",
            autoIsolatedAt: nowIso,
            isolationUpdatedAt: nowIso,
            activityLog: regs[idx].activityLog,
            updatedAt: nowIso
          }).catch(() => {});
        }
      }
      if (regsDirty) await saveRegistrations(regs);
    }

    if (currYM < "2027-03") {
      return res.json({
        success: true,
        skipped: true,
        dayOfMonth,
        billingMonth: currYM,
        addonH3Sent,
        addonH3Failed,
        autoIsolatedCount,
        message: `Cek H-3 add-on selesai (${addonH3Sent} terkirim). Penagihan bulanan resmi baru dimulai pada Maret 2027.`
      });
    }
    if (!shouldRunBilling) {
      return res.json({
        success: true,
        skipped: true,
        dayOfMonth,
        addonH3Sent,
        addonH3Failed,
        autoIsolatedCount,
        message: `Cek H-3 add-on selesai (${addonH3Sent} terkirim, ${autoIsolatedCount} terisolir otomatis). Pengingat tagihan dijadwalkan tgl 12 & 14.`
      });
    }
    const MONTH_NAMES = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
    const monthLabel = `${MONTH_NAMES[jakartaNow.getMonth()]} ${jakartaNow.getFullYear()}`;
    const dueDateReadable = `15 ${monthLabel}`;

    const paidKeys = new Set(
      payments
        .filter(p => {
          const covered = Array.isArray(p.coveredBillingMonths) && p.coveredBillingMonths.includes(currYM);
          return (covered || p.billingMonth === currYM) && ["paid", "lunas", "settlement", "completed"].includes(String(p.status || "").toLowerCase());
        })
        .map(p => String(p.ticketId || "").toUpperCase())
    );

    const targets = activeCustomers.filter(r => !paidKeys.has(String(r.ticketId || "").toUpperCase()));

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
      const rRes = await sendPaymentReminderEmail({
        toEmail: cust.email,
        fullName: cust.fullName,
        subscriptionId: cust.subscriptionId || cust.ticketId,
        ticketId: cust.ticketId,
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
      });
      if (rRes.success) sent += 1;
      else failed += 1;
    }

    return res.json({
      success: true,
      skipped: false,
      dayOfMonth,
      billingMonth: currYM,
      totalUnpaidActive: targets.length,
      sent,
      failed
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ========================================================
// FITUR #1, #3, #6, #7: STATUS JARINGAN, COVERAGE AREA, UPGRADE PAKET & REFERRAL
// ========================================================
const DEFAULT_NETWORK_STATUS = {
  status: "normal",
  title: "Semua Area Beroperasi Normal",
  area: "Seluruh Area Ashtatic",
  message: "Jaringan Wifi AirPro dalam kondisi optimal dan stabil.",
  eta: "",
  updatedAt: new Date().toISOString()
};

const DEFAULT_COVERAGE_AREAS = [
  { id: "cov-mataram", areaName: "Mataram & Selaparang", status: "tersedia", note: "Sinyal Penuh AirPro • Pasang 1x24 Jam", lat: -8.5833, lng: 116.1167, radiusKm: 8 },
  { id: "cov-ampenan", areaName: "Ampenan & Sekarbela", status: "tersedia", note: "Tercover Pemancar Utama", lat: -8.5758, lng: 116.0772, radiusKm: 7 },
  { id: "cov-cakra", areaName: "Cakranegara & Sandubaya", status: "tersedia", note: "Tersedia Paket 100-200 Mbps", lat: -8.5875, lng: 116.1365, radiusKm: 8 },
  { id: "cov-batulayar", areaName: "Batu Layar & Senggigi", status: "terbatas", note: "Slot Pemancar Terbatas", lat: -8.5236, lng: 116.0686, radiusKm: 9 },
  { id: "cov-gerung", areaName: "Gerung & Kediri (Lobar)", status: "terbatas", note: "Survey Titik Lokasi Cepat", lat: -8.6852, lng: 116.1258, radiusKm: 9 },
  { id: "cov-prayalobar", areaName: "Praya & Sekitarnya", status: "segera", note: "Pemasangan Tower Baru Segera Hadir", lat: -8.7058, lng: 116.2703, radiusKm: 10 }
];

async function readJsonSafe(filePath, defaultVal) {
  try {
    const raw = await fs.readFile(filePath, "utf-8");
    return JSON.parse(raw);
  } catch {
    return defaultVal;
  }
}

app.get("/api/network-status", async (req, res) => {
  const data = await readJsonSafe(NETWORK_STATUS_FILE, DEFAULT_NETWORK_STATUS);
  return res.json({ success: true, data });
});

app.post("/api/admin/network-status", verifyAdmin, async (req, res) => {
  try {
    const { status, title, area, message, eta, outageStartedAt, outageEndedAt, slaThresholdHours, slaCompensation } = req.body || {};
    const cleanStatus = ["normal", "maintenance", "outage"].includes(status) ? status : "normal";
    const nowIso = new Date().toISOString();
    const payload = {
      status: cleanStatus,
      title: String(title || "Info Status Jaringan"),
      area: String(area || "Seluruh Area"),
      message: String(message || ""),
      eta: String(eta || ""),
      outageStartedAt: outageStartedAt || (cleanStatus === "outage" ? nowIso : ""),
      outageEndedAt: outageEndedAt || (cleanStatus === "normal" ? nowIso : ""),
      slaThresholdHours: Math.max(1, Math.min(168, Number(slaThresholdHours || 24))),
      slaCompensation: slaCompensation || null,
      updatedAt: nowIso
    };
    await fs.mkdir(path.dirname(NETWORK_STATUS_FILE), { recursive: true });
    await fs.writeFile(NETWORK_STATUS_FILE, JSON.stringify(payload, null, 2), "utf-8");
    return res.json({ success: true, data: payload });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.post("/api/admin/sla-compensation", verifyAdmin, async (req, res) => {
  try {
    const { area = "Seluruh Area", billingMonth, reason = "Kompensasi Gangguan Massal SLA", amount = 5000, grantedAt } = req.body || {};
    if (!billingMonth) return res.status(400).json({ success: false, message: "billingMonth wajib diisi." });
    const list = await readRegistrations();
    const nowIso = grantedAt || new Date().toISOString();
    const cleanArea = String(area || "").trim().toLowerCase();
    const areaTokens = cleanArea.split(/[\s,/•|-]+/).filter(t => t.length >= 3);
    let updatedCount = 0;

    list.forEach((cust) => {
      const custHay = `${cust.address || ""} ${cust.area || ""}`.toLowerCase();
      const matchesArea = !cleanArea || cleanArea.includes("semua") || cleanArea.includes("seluruh") || (areaTokens.length > 0 ? areaTokens.some(t => custHay.includes(t)) : custHay.includes(cleanArea));
      if (!matchesArea) return;
      if (!cust.slaCompensations || typeof cust.slaCompensations !== "object") cust.slaCompensations = {};
      if (!cust.slaCompensations[billingMonth]) {
        cust.slaCompensations[billingMonth] = {
          amount: Number(amount || 5000),
          billingMonth,
          area: String(area || "Seluruh Area"),
          reason: String(reason || "Kompensasi Gangguan Massal SLA"),
          grantedAt: nowIso
        };
        cust.updatedAt = nowIso;
        updatedCount += 1;
      }
    });

    await saveRegistrations(list);
    return res.json({ success: true, updatedCount, billingMonth });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.get("/api/coverage", async (req, res) => {
  const areas = await readJsonSafe(COVERAGE_AREAS_FILE, DEFAULT_COVERAGE_AREAS);
  return res.json({ success: true, areas });
});

app.post("/api/admin/coverage", verifyAdmin, async (req, res) => {
  try {
    const { areas } = req.body || {};
    if (!Array.isArray(areas)) return res.status(400).json({ success: false, message: "Array areas wajib diisi." });
    await fs.mkdir(path.dirname(COVERAGE_AREAS_FILE), { recursive: true });
    await fs.writeFile(COVERAGE_AREAS_FILE, JSON.stringify(areas, null, 2), "utf-8");
    return res.json({ success: true, areas });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.get("/api/admin/coverage", verifyAdmin, async (req, res) => {
  const areas = await readJsonSafe(COVERAGE_AREAS_FILE, DEFAULT_COVERAGE_AREAS);
  return res.json({ success: true, areas });
});

app.get("/api/broadcasts", async (req, res) => {
  const items = await readJsonSafe(BROADCAST_ANNOUNCEMENTS_FILE, []);
  return res.json({ success: true, items: Array.isArray(items) ? items : [] });
});

app.post("/api/admin/broadcasts", verifyAdmin, async (req, res) => {
  try {
    const { items } = req.body || {};
    if (!Array.isArray(items)) return res.status(400).json({ success: false, message: "Array items wajib diisi." });
    await fs.mkdir(path.dirname(BROADCAST_ANNOUNCEMENTS_FILE), { recursive: true });
    await fs.writeFile(BROADCAST_ANNOUNCEMENTS_FILE, JSON.stringify(items, null, 2), "utf-8");
    return res.json({ success: true, items });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.post("/api/account/loyalty-redeem", async (req, res) => {
  try {
    const { ticketId, redemption, turboBoostRequest } = req.body || {};
    const cleanTicket = String(ticketId || "").trim().toUpperCase();
    if (!cleanTicket || !redemption) {
      return res.status(400).json({ success: false, message: "ticketId dan redemption wajib diisi." });
    }
    const list = await readRegistrations();
    const idx = list.findIndex(r => String(r.ticketId || "").toUpperCase() === cleanTicket);
    if (idx === -1) return res.status(404).json({ success: false, message: "Pelanggan tidak ditemukan." });

    const existing = Array.isArray(list[idx].loyaltyRedemptions) ? list[idx].loyaltyRedemptions : [];
    list[idx].loyaltyRedemptions = [redemption, ...existing].slice(0, 50);
    if (turboBoostRequest) {
      list[idx].turboBoostRequest = turboBoostRequest;
    }
    list[idx].updatedAt = new Date().toISOString();
    await saveRegistrations(list);
    return res.json({ success: true, data: list[idx] });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.post("/api/admin/loyalty/turbo-boost", verifyAdmin, async (req, res) => {
  try {
    const { ticketId, turboBoostRequest } = req.body || {};
    const cleanTicket = String(ticketId || "").trim().toUpperCase();
    const list = await readRegistrations();
    const idx = list.findIndex(r => String(r.ticketId || "").toUpperCase() === cleanTicket);
    if (idx === -1) return res.status(404).json({ success: false, message: "Pelanggan tidak ditemukan." });
    list[idx].turboBoostRequest = turboBoostRequest || null;
    list[idx].updatedAt = new Date().toISOString();
    await saveRegistrations(list);
    return res.json({ success: true, data: list[idx] });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.get("/api/promo/multi-month", async (req, res) => {
  const promo = await readJsonSafe(MULTI_MONTH_PROMO_FILE, DEFAULT_MULTI_MONTH_PROMO);
  return res.json({ success: true, promo });
});

app.post("/api/admin/promo/multi-month", verifyAdmin, async (req, res) => {
  try {
    const { enabled, title, payMonths, freeMonths } = req.body || {};
    const cleanPay = Math.max(1, Math.min(24, Math.round(Number(payMonths) || 2)));
    const cleanFree = Math.max(0, Math.min(12, Math.round(Number(freeMonths) || 0)));
    const payload = {
      enabled: Boolean(enabled),
      title: String(title || "Promo Bayar Sekaligus Hemat").trim().slice(0, 80) || "Promo Bayar Sekaligus Hemat",
      payMonths: cleanPay,
      freeMonths: cleanFree,
      updatedAt: new Date().toISOString()
    };
    await fs.mkdir(path.dirname(MULTI_MONTH_PROMO_FILE), { recursive: true });
    await fs.writeFile(MULTI_MONTH_PROMO_FILE, JSON.stringify(payload, null, 2), "utf-8");
    return res.json({ success: true, promo: payload });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.get("/api/promo/vouchers", async (req, res) => {
  const vouchers = await readJsonSafe(PROMO_VOUCHERS_FILE, []);
  return res.json({ success: true, vouchers: Array.isArray(vouchers) ? vouchers : [] });
});

app.post("/api/admin/promo/vouchers", verifyAdmin, async (req, res) => {
  try {
    const list = Array.isArray(req.body?.vouchers) ? req.body.vouchers : [];
    await fs.mkdir(path.dirname(PROMO_VOUCHERS_FILE), { recursive: true });
    await fs.writeFile(PROMO_VOUCHERS_FILE, JSON.stringify(list, null, 2), "utf-8");
    return res.json({ success: true, vouchers: list });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.post("/api/account/update-backup-phone", async (req, res) => {
  try {
    const { ticketId, backupPhone } = req.body || {};
    const cleanTicket = String(ticketId || "").trim().toUpperCase();
    if (!cleanTicket) {
      return res.status(400).json({ success: false, message: "ID tiket pelanggan wajib diisi." });
    }
    const cleanPhone = String(backupPhone || "").trim();
    const digits = cleanPhone.replace(/[^0-9]/g, "");
    if (cleanPhone && (digits.length < 9 || digits.length > 16)) {
      return res.status(400).json({ success: false, message: "Nomor WA cadangan tidak valid (minimal 9 digit angka)." });
    }
    const list = await readRegistrations();
    const idx = list.findIndex(r => String(r.ticketId || "").toUpperCase() === cleanTicket);
    if (idx === -1) {
      return res.status(404).json({ success: false, message: "Akun pelanggan tidak ditemukan." });
    }
    const nowIso = new Date().toISOString();
    const prevBackup = String(list[idx].backupPhone || "").trim();
    list[idx].backupPhone = cleanPhone;
    list[idx].updatedAt = nowIso;
    if (cleanPhone !== prevBackup) {
      appendActivityLog(list[idx], {
        action: "customer_backup_phone_updated",
        label: "Nomor WA Cadangan Diperbarui",
        detail: cleanPhone ? `No. WA cadangan: ${cleanPhone}` : "No. WA cadangan dihapus",
        actor: "Pelanggan",
        timestamp: nowIso
      });
    }
    await saveRegistrations(list);
    return res.json({
      success: true,
      data: { ticketId: cleanTicket, backupPhone: cleanPhone, updatedAt: nowIso }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// Simpan PIN Keamanan 6 Angka Pelanggan
app.post("/api/account/set-pin", async (req, res) => {
  try {
    const { ticketId, ticketIds, pin } = req.body || {};
    const cleanPin = String(pin || "").trim();
    const cleanTicket = String(ticketId || "").trim().toUpperCase();
    if (!cleanTicket || !/^\d{6}$/.test(cleanPin)) {
      return res.status(400).json({ success: false, message: "PIN harus terdiri dari tepat 6 angka." });
    }
    const targetSet = new Set([
      cleanTicket,
      ...(Array.isArray(ticketIds) ? ticketIds : []).map(t => String(t || "").trim().toUpperCase()).filter(Boolean)
    ]);
    const list = await readRegistrations();
    const nowIso = new Date().toISOString();
    let updatedCount = 0;
    for (let i = 0; i < list.length; i += 1) {
      const tId = String(list[i].ticketId || "").toUpperCase();
      if (!targetSet.has(tId)) continue;
      list[i].accountPin = cleanPin;
      list[i].accountPinUpdatedAt = nowIso;
      list[i].updatedAt = nowIso;
      appendActivityLog(list[i], {
        action: "account_pin_updated",
        label: "PIN Keamanan Akun (6 Angka) Diatur",
        detail: "Pelanggan mengatur PIN 6 angka untuk akses portal akun",
        actor: "Pelanggan",
        timestamp: nowIso
      });
      updatedCount += 1;
    }
    if (updatedCount === 0) {
      return res.status(404).json({ success: false, message: "Akun pelanggan tidak ditemukan." });
    }
    await saveRegistrations(list);
    return res.json({ success: true, data: { ticketId: cleanTicket, accountPin: cleanPin, accountPinUpdatedAt: nowIso } });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// Sinkronisasi Status Auto-Isolir Tgl 27 / Auto-Buka Isolir Saat Lunas
app.post("/api/account/auto-isolate", async (req, res) => {
  try {
    const { ticketId, isolated, reason, autoIsolatedMonth, referenceId } = req.body || {};
    const cleanTicket = String(ticketId || "").trim().toUpperCase();
    if (!cleanTicket) {
      return res.status(400).json({ success: false, message: "ID tiket pelanggan wajib diisi." });
    }
    const list = await readRegistrations();
    const idx = list.findIndex(r => String(r.ticketId || "").toUpperCase() === cleanTicket);
    if (idx === -1) {
      return res.status(404).json({ success: false, message: "Akun pelanggan tidak ditemukan." });
    }
    const nowIso = new Date().toISOString();
    const isIso = Boolean(isolated);
    list[idx].isolated = isIso;
    list[idx].isolationUpdatedAt = nowIso;
    list[idx].updatedAt = nowIso;
    if (isIso) {
      list[idx].isolationReason = String(reason || "Tagihan melewati batas tanggal 27 (denda harian dihentikan)");
      list[idx].autoIsolatedMonth = String(autoIsolatedMonth || "");
      list[idx].autoIsolatedReason = "unpaid_past_day_27";
      list[idx].autoIsolatedAt = nowIso;
    } else {
      list[idx].isolationReason = "";
      list[idx].autoIsolatedReason = "";
      list[idx].isolationLiftedAt = nowIso;
    }
    appendActivityLog(list[idx], {
      action: isIso ? "auto_isolated_day27" : "auto_unisolated_paid",
      label: isIso ? "Akun Terisolir Otomatis (Lewat Tgl 27)" : "Isolir Otomatis Dibuka (QRIS Lunas)",
      detail: isIso
        ? "Pembayaran belum diterima sampai tanggal 27. Denda harian otomatis dihentikan."
        : `Pembayaran QRIS${referenceId ? ` (${referenceId})` : ""} lunas, layanan aktif kembali.`,
      actor: "Sistem",
      timestamp: nowIso
    });
    await saveRegistrations(list);
    return res.json({ success: true, data: list[idx] });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.post("/api/account/upgrade-package", async (req, res) => {
  try {
    const { ticketId, upgradeRequest } = req.body || {};
    if (!ticketId || !upgradeRequest) {
      return res.status(400).json({ success: false, message: "ticketId dan upgradeRequest wajib diisi." });
    }
    const list = await readRegistrations();
    const idx = list.findIndex(r => String(r.ticketId || "").toUpperCase() === String(ticketId).toUpperCase());
    if (idx === -1) return res.status(404).json({ success: false, message: "Akun pelanggan tidak ditemukan." });
    list[idx].pendingPackageChange = upgradeRequest;
    list[idx].updatedAt = new Date().toISOString();
    await saveRegistrations(list);
    return res.json({ success: true, data: list[idx] });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.post("/api/account/speedtest", async (req, res) => {
  try {
    const { ticketId, entry } = req.body || {};
    const cleanTicket = String(ticketId || "").trim().toUpperCase();
    if (!cleanTicket || !entry || typeof entry !== "object") {
      return res.status(400).json({ success: false, message: "ticketId dan hasil speedtest wajib diisi." });
    }
    const list = await readRegistrations();
    const idx = list.findIndex(r => String(r.ticketId || "").toUpperCase() === cleanTicket);
    if (idx === -1) return res.status(404).json({ success: false, message: "Akun pelanggan tidak ditemukan." });
    const prev = Array.isArray(list[idx].speedTestHistory) ? list[idx].speedTestHistory : [];
    const next = [entry, ...prev].slice(0, 12);
    list[idx].speedTestHistory = next;
    list[idx].updatedAt = new Date().toISOString();
    await saveRegistrations(list);
    return res.json({ success: true, speedTestHistory: next });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.post("/api/account/update-email", async (req, res) => {
  try {
    const { ticketId, email, confirmOnly } = req.body || {};
    const cleanTicket = String(ticketId || "").trim().toUpperCase();
    if (!cleanTicket) {
      return res.status(400).json({ success: false, message: "ID tiket pelanggan wajib diisi." });
    }
    const list = await readRegistrations();
    const idx = list.findIndex(r => String(r.ticketId || "").toUpperCase() === cleanTicket);
    if (idx === -1) {
      return res.status(404).json({ success: false, message: "Akun pelanggan tidak ditemukan." });
    }

    const previousEmail = String(list[idx].email || "").trim().toLowerCase();
    const candidateEmail = String(email !== undefined && email !== null ? email : previousEmail).trim().toLowerCase();
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    if (!candidateEmail || candidateEmail.length < 5 || candidateEmail.length > 160 || !emailPattern.test(candidateEmail)) {
      return res.status(400).json({
        success: false,
        message: "Format alamat email tidak valid. Pastikan menggunakan email aktif (contoh: nama@gmail.com)."
      });
    }

    const nowIso = new Date().toISOString();
    const isChanged = candidateEmail !== previousEmail;
    if (!confirmOnly || isChanged) {
      list[idx].email = candidateEmail;
    }
    list[idx].emailConfirmedAt = nowIso;
    list[idx].updatedAt = nowIso;

    if (isChanged) {
      appendActivityLog(list[idx], {
        action: "customer_email_updated",
        label: "Email Pelanggan Diperbarui",
        detail: previousEmail ? `${previousEmail} -> ${candidateEmail}` : `Ditambahkan: ${candidateEmail}`,
        actor: "Pelanggan",
        timestamp: nowIso
      });
    }

    await saveRegistrations(list);
    return res.json({
      success: true,
      data: {
        ticketId: cleanTicket,
        email: list[idx].email,
        emailConfirmedAt: nowIso,
        updated: isChanged
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

async function handleCustomerAddonStopDecision(req, res, forcedAddonType = "") {
  try {
    const { ticketId, action, reason, addonType, via } = req.body || {};
    const cleanTicket = String(ticketId || "").trim().toUpperCase();
    const resolvedType = (forcedAddonType || addonType || "netflix") === "extra" ? "extra" : "netflix";
    if (!cleanTicket || action !== "stop") {
      return res.status(400).json({ success: false, message: "ticketId dan action='stop' wajib diisi." });
    }
    const list = await readRegistrations();
    const idx = list.findIndex(r => String(r.ticketId || "").toUpperCase() === cleanTicket);
    if (idx === -1) {
      return res.status(404).json({ success: false, message: "Akun pelanggan tidak ditemukan." });
    }
    const nowIso = new Date().toISOString();
    const fieldName = resolvedType === "extra" ? "extraAddon" : "netflixBonus";
    const prevAddon = list[idx][fieldName] || {};
    const resolvedVia = String(via || (reason && reason.includes("email") ? "email_h3_button" : "account_popup"));
    list[idx][fieldName] = {
      ...prevAddon,
      status: "cancelled",
      cancelledAt: nowIso,
      lastDecisionAt: nowIso,
      cancelledVia: resolvedVia,
      cancelReason: String(reason || "customer_stopped_before_expiry")
    };
    list[idx].updatedAt = nowIso;
    appendActivityLog(list[idx], {
      action: resolvedType === "extra" ? "extra_addon_stopped" : "netflix_addon_stopped",
      label: resolvedType === "extra" ? "Paket Add-on Dihentikan Pelanggan" : "Paket Netflix Dihentikan Pelanggan",
      detail: `${prevAddon.label || (resolvedType === "extra" ? "Add-on Hiburan / YouTube" : "Bonus Netflix")} dihentikan melalui ${resolvedVia === "email_h3_button" ? "tombol Email H-3" : "notifikasi masa aktif akun"}`,
      actor: "Pelanggan",
      timestamp: nowIso
    });
    await saveRegistrations(list);
    return res.json({
      success: true,
      addonType: resolvedType,
      data: list[idx],
      [fieldName]: list[idx][fieldName]
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
}

app.post("/api/account/netflix-decision", (req, res) => handleCustomerAddonStopDecision(req, res, "netflix"));
app.post("/api/account/addon-decision", (req, res) => handleCustomerAddonStopDecision(req, res));

app.put("/api/admin/upgrades/:ticketId", verifyAdmin, async (req, res) => {
  try {
    const ticketId = String(req.params.ticketId || "").toUpperCase();
    const { approve, adminNote, overridePrice, startBillingMonth, netflixCredentials } = req.body || {};
    const list = await readRegistrations();
    const idx = list.findIndex(r => String(r.ticketId || "").toUpperCase() === ticketId);
    if (idx === -1) return res.status(404).json({ success: false, message: "Pelanggan tidak ditemukan." });
    const reqObj = list[idx].pendingPackageChange || {};
    const nowDate = new Date();
    const nowIso = nowDate.toISOString();
    const currYM = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, "0")}`;
    const resolvedStartMonth = startBillingMonth || reqObj.netflixBonus?.startBillingMonth || reqObj.extraAddon?.startBillingMonth || (currYM < "2027-03" ? "2027-03" : currYM);
    const baseWifiPrice = Number(reqObj.baseTargetPrice || reqObj.targetPackagePrice || list[idx].packagePrice);
    const addonPrice = Number(reqObj.netflixBonus?.price || 0);
    const extraPrice = Number(reqObj.extraAddon?.price || 0);
    const finalFirstMonthTotal = Number(overridePrice || reqObj.totalNewPrice || (baseWifiPrice + addonPrice + extraPrice));

    if (approve && (reqObj.targetPackageId || reqObj.netflixBonus || reqObj.extraAddon)) {
      if (reqObj.targetPackageId) {
        list[idx].packageId = reqObj.targetPackageId;
        list[idx].packageName = reqObj.targetPackageName;
        list[idx].packageSpeed = reqObj.targetPackageSpeed;
      }
      list[idx].basePackagePrice = baseWifiPrice;
      list[idx].packagePrice = baseWifiPrice;
      if (reqObj.netflixBonus && reqObj.netflixBonus.key && reqObj.netflixBonus.key !== "none") {
        const nfMonths = Math.max(1, Number(reqObj.netflixBonus.durationMonths || 1));
        const keptCreds = list[idx].netflixBonus?.credentials;
        list[idx].netflixBonus = {
          ...reqObj.netflixBonus,
          price: addonPrice,
          startBillingMonth: resolvedStartMonth,
          status: "active",
          activatedAt: nowIso,
          expiresAt: new Date(nowDate.getTime() + nfMonths * 30 * 24 * 60 * 60 * 1000).toISOString(),
          ...(netflixCredentials
            ? { credentials: { ...netflixCredentials, updatedAt: nowIso } }
            : (keptCreds ? { credentials: keptCreds } : {}))
        };
      } else if (reqObj.netflixBonus?.key === "none") {
        list[idx].netflixBonus = null;
      }

      if (reqObj.extraAddon && reqObj.extraAddon.key && reqObj.extraAddon.key !== "none") {
        const exMonths = Math.max(1, Number(reqObj.extraAddon.durationMonths || 1));
        list[idx].extraAddon = {
          ...reqObj.extraAddon,
          price: extraPrice,
          startBillingMonth: resolvedStartMonth,
          status: "active",
          activatedAt: nowIso,
          expiresAt: new Date(nowDate.getTime() + exMonths * 30 * 24 * 60 * 60 * 1000).toISOString()
        };
      } else if (reqObj.extraAddon?.key === "none") {
        list[idx].extraAddon = null;
      }
    }
    list[idx].pendingPackageChange = {
      ...reqObj,
      baseTargetPrice: baseWifiPrice,
      targetPackagePrice: baseWifiPrice,
      totalNewPrice: finalFirstMonthTotal,
      status: approve ? "approved" : "rejected",
      resolvedAt: nowIso,
      adminNote: String(adminNote || "")
    };
    list[idx].updatedAt = nowIso;
    appendActivityLog(list[idx], {
      action: approve ? "package_upgrade_approved" : "package_upgrade_rejected",
      label: approve ? "Perubahan Paket / Add-on Disetujui" : "Pengajuan Perubahan Paket Ditolak",
      detail: `${reqObj.targetPackageName || list[idx].packageName || ""} (Rp ${baseWifiPrice.toLocaleString("id-ID")}/bln)${reqObj.netflixBonus?.label && reqObj.netflixBonus.key !== "none" ? ` + ${reqObj.netflixBonus.label}` : ""}${reqObj.extraAddon?.label && reqObj.extraAddon.key !== "none" ? ` + ${reqObj.extraAddon.label}` : ""}`,
      actor: "Admin",
      timestamp: nowIso
    });
    await saveRegistrations(list);
    return res.json({ success: true, data: list[idx] });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.put("/api/admin/netflix-locker/:ticketId", verifyAdmin, async (req, res) => {
  try {
    const ticketId = String(req.params.ticketId || "").toUpperCase();
    const { credentials } = req.body || {};
    const list = await readRegistrations();
    const idx = list.findIndex(r => String(r.ticketId || "").toUpperCase() === ticketId);
    if (idx === -1) return res.status(404).json({ success: false, message: "Pelanggan tidak ditemukan." });
    const nowIso = new Date().toISOString();
    list[idx].netflixBonus = {
      ...(list[idx].netflixBonus || {}),
      credentials: {
        email: String(credentials?.email || "").trim(),
        password: String(credentials?.password || "").trim(),
        profileName: String(credentials?.profileName || "").trim(),
        pin: String(credentials?.pin || "").trim(),
        updatedAt: nowIso
      }
    };
    list[idx].updatedAt = nowIso;
    appendActivityLog(list[idx], {
      action: "netflix_locker_updated",
      label: "Detail Akun Netflix (Brankas) Diperbarui",
      detail: `Profil: ${list[idx].netflixBonus.credentials.profileName || "-"}`,
      actor: "Admin",
      timestamp: nowIso
    });
    await saveRegistrations(list);
    return res.json({ success: true, data: list[idx] });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.post("/api/admin/referral/grant", verifyAdmin, async (req, res) => {
  try {
    const { referredTicketId, referrerTicketId } = req.body || {};
    const list = await readRegistrations();
    const refIdx = list.findIndex(r => String(r.ticketId || "").toUpperCase() === String(referrerTicketId || "").toUpperCase());
    const childIdx = list.findIndex(r => String(r.ticketId || "").toUpperCase() === String(referredTicketId || "").toUpperCase());
    if (refIdx === -1) return res.status(404).json({ success: false, message: "Akun pengajak referral tidak ditemukan." });
    list[refIdx].referralRewardCount = Number(list[refIdx].referralRewardCount || 0) + 1;
    list[refIdx].updatedAt = new Date().toISOString();
    if (childIdx !== -1) {
      list[childIdx].referralRewardGrantedFor = true;
      list[childIdx].updatedAt = new Date().toISOString();
    }
    await saveRegistrations(list);
    return res.json({ success: true, referrer: list[refIdx] });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

async function applyAutoUnisolateIfEligible(txRecord, allPayments = []) {
  if (!txRecord || String(txRecord.status || "").toLowerCase() !== "paid") return false;
  const list = await readRegistrations();
  const txTicket = String(txRecord.ticketId || "").toUpperCase();
  const txSub = String(txRecord.subscriptionId || "").toUpperCase();
  const txPhone = normalizePhoneDigits(txRecord.phone);

  const idx = list.findIndex(r => {
    const tId = String(r.ticketId || "").toUpperCase();
    const sId = String(r.subscriptionId || "").toUpperCase();
    const ph = normalizePhoneDigits(r.phone);
    return (txTicket && tId === txTicket) || (txSub && sId === txSub) || (txPhone.length >= 8 && ph === txPhone);
  });
  if (idx === -1 || !list[idx].isolated) return false;

  const cust = list[idx];
  const custTicket = String(cust.ticketId || "").toUpperCase();
  const now = new Date();
  const currYM = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const paidMonths = new Set();
  for (const p of allPayments) {
    const st = String(p.status || "").toLowerCase();
    if (!["paid", "lunas", "settlement", "completed"].includes(st)) continue;
    const pT = String(p.ticketId || "").toUpperCase();
    if (pT && custTicket && pT !== custTicket) continue;
    const cov = Array.isArray(p.coveredBillingMonths) && p.coveredBillingMonths.length > 0
      ? p.coveredBillingMonths
      : (p.billingMonth ? [p.billingMonth] : []);
    cov.forEach(m => paidMonths.add(String(m)));
  }

  // Pastikan bulan berjalan >= 2027-03 yang sudah melewati tanggal 27 tidak lagi menunggak
  if (currYM >= "2027-03" && now.getDate() >= 27 && !paidMonths.has(currYM)) {
    return false;
  }

  const nowIso = new Date().toISOString();
  list[idx].isolated = false;
  list[idx].isolationReason = "";
  list[idx].autoIsolatedReason = "";
  list[idx].isolationLiftedAt = nowIso;
  list[idx].isolationUpdatedAt = nowIso;
  list[idx].updatedAt = nowIso;
  appendActivityLog(list[idx], {
    action: "auto_unisolated_paid",
    label: "Isolir Otomatis Dibuka (QRIS Lunas)",
    detail: `Pembayaran ${txRecord.referenceId || "QRIS"} lunas; layanan langsung aktif kembali.`,
    actor: "Sistem",
    timestamp: nowIso
  });
  await saveRegistrations(list);
  patchFirestoreRegistration(custTicket, {
    isolated: false,
    isolationReason: "",
    autoIsolatedReason: "",
    isolationLiftedAt: nowIso,
    isolationUpdatedAt: nowIso,
    activityLog: list[idx].activityLog,
    updatedAt: nowIso
  }).catch(() => {});
  return true;
}

// 6d. Webhook BorderPay (POST /api/payment/webhook)
app.post("/api/payment/webhook", async (req, res) => {
  try {
    const incomingToken = req.headers["x-borderpay-token"];
    if (BORDERPAY_WEBHOOK_TOKEN && incomingToken !== BORDERPAY_WEBHOOK_TOKEN) {
      return res.status(401).json({ error: "Invalid webhook token" });
    }

    const body = req.body || {};
    const paymentData = body.data || body;
    const refId = paymentData.reference_id || paymentData.order_id;
    const statusLower = String(paymentData.status || "").toLowerCase();
    const isPaid = body.event === "payment.paid" || statusLower === "paid" || statusLower === "settlement";

    if (isPaid && refId) {
      const payments = await readPayments();
      const idx = payments.findIndex(p => p.referenceId === refId);
      if (idx !== -1) {
        payments[idx].status = "paid";
        payments[idx].paidAt = paymentData.paid_at || new Date().toISOString();
        payments[idx].updatedAt = new Date().toISOString();
        payments[idx].webhookPayload = body;
        await savePayments(payments);
        await applyAutoUnisolateIfEligible(payments[idx], payments);
        await dispatchPaidEmailOnce(payments[idx], payments);
      } else {
        await sendPaymentSuccessEmail({
          referenceId: refId,
          amount: paymentData.amount || 0,
          paidAt: paymentData.paid_at || new Date().toISOString(),
          paymentMethod: paymentData.method || "QRIS"
        });
      }
      console.log(`✅ [PAYMENT WEBHOOK] Tagihan WiFi LUNAS: ${refId}`);
    }

    return res.json({ received: true, processed: isPaid });
  } catch (err) {
    console.error("Webhook error:", err);
    return res.status(500).json({ error: "Webhook processing failed" });
  }
});

// 6e. Simpan / Update Transaksi Pembayaran Lokal (POST /api/payments)
app.post("/api/payments", async (req, res) => {
  try {
    const tx = req.body;
    if (!tx || !tx.referenceId) {
      return res.status(400).json({ success: false, message: "referenceId transaksi wajib diisi." });
    }

    const payments = await readPayments();
    const idx = payments.findIndex(p => p.referenceId === tx.referenceId);
    let savedRecord;

    if (idx !== -1) {
      payments[idx] = { ...payments[idx], ...tx, updatedAt: new Date().toISOString() };
      savedRecord = payments[idx];
    } else {
      savedRecord = {
        ...tx,
        createdAt: tx.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      payments.unshift(savedRecord);
    }

    await savePayments(payments);

    if (String(savedRecord.status || "").toLowerCase() === "paid") {
      await applyAutoUnisolateIfEligible(savedRecord, payments);
      await dispatchPaidEmailOnce(savedRecord, payments);
    }

    return res.json({ success: true, data: savedRecord });
  } catch (err) {
    console.error("API save payment error:", err);
    return res.status(500).json({ success: false, message: "Gagal menyimpan data transaksi." });
  }
});

// 6f. Update Status Transaksi (PUT /api/payments/:referenceId)
app.put("/api/payments/:referenceId", async (req, res) => {
  try {
    const { referenceId } = req.params;
    const payments = await readPayments();
    let idx = payments.findIndex(p => p.referenceId === referenceId);

    if (idx === -1) {
      payments.unshift({
        referenceId,
        ...req.body,
        createdAt: req.body.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
      idx = 0;
    } else {
      payments[idx] = { ...payments[idx], ...req.body, updatedAt: new Date().toISOString() };
    }

    await savePayments(payments);

    if (String(payments[idx].status || "").toLowerCase() === "paid") {
      await applyAutoUnisolateIfEligible(payments[idx], payments);
      await dispatchPaidEmailOnce(payments[idx], payments);
    }

    return res.json({ success: true, data: payments[idx] });
  } catch (err) {
    console.error("API update payment error:", err);
    return res.status(500).json({ success: false, message: "Gagal memperbarui transaksi." });
  }
});

// 6g. Ambil Riwayat Transaksi Pelanggan (GET /api/payments/:query)
app.get("/api/payments/:query", async (req, res) => {
  try {
    const rawQuery = decodeURIComponent(req.params.query).trim().toUpperCase();
    const normPhone = normalizePhoneDigits(req.params.query);
    const payments = await readPayments();

    const matches = payments.filter(p => {
      const pRef = (p.referenceId || "").toUpperCase();
      const pSub = (p.subscriptionId || "").toUpperCase();
      const pTicket = (p.ticketId || "").toUpperCase();
      const pPhone = normalizePhoneDigits(p.phone);

      return (
        pRef === rawQuery ||
        pSub === rawQuery ||
        pTicket === rawQuery ||
        (normPhone.length >= 8 && pPhone === normPhone)
      );
    });

    matches.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    return res.json({ success: true, data: matches });
  } catch (err) {
    console.error("API get payments error:", err);
    return res.status(500).json({ success: false, message: "Gagal mengambil riwayat transaksi." });
  }
});

// 6h. Admin: Ambil Semua Transaksi Pembayaran (GET /api/admin/payments)
app.get("/api/admin/payments", verifyAdmin, async (req, res) => {
  try {
    const payments = await readPayments();
    return res.json({ success: true, data: payments });
  } catch (err) {
    console.error("API admin get payments error:", err);
    return res.status(500).json({ success: false, message: "Gagal memuat transaksi admin." });
  }
});

// ============================================================================
// 7. LIVE CHAT CUSTOMER SERVICE (EMAIL NOTIF, REPLY-TO, WATCHDOG 2m & AUTO-HAPUS 5m)
// ============================================================================

async function readLocalCsChats() {
  try {
    const raw = await fs.readFile(CS_CHATS_FILE, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function saveLocalCsChats(list) {
  await fs.mkdir(path.dirname(CS_CHATS_FILE), { recursive: true });
  await fs.writeFile(CS_CHATS_FILE, JSON.stringify(list, null, 2), "utf-8");
}

function buildCsLocalStore() {
  return {
    async listChats() {
      return readLocalCsChats();
    },
    async getChat(ticketId) {
      const clean = String(ticketId || "").toUpperCase();
      const list = await readLocalCsChats();
      return list.find(c => String(c.ticketId || "").toUpperCase() === clean) || null;
    },
    async updateChat(ticketId, patchObj) {
      const clean = String(ticketId || "").toUpperCase();
      const list = await readLocalCsChats();
      const idx = list.findIndex(c => String(c.ticketId || "").toUpperCase() === clean);
      if (idx === -1) return false;
      list[idx] = { ...list[idx], ...patchObj };
      await saveLocalCsChats(list);
      return true;
    },
    async deleteChat(ticketId) {
      const clean = String(ticketId || "").toUpperCase();
      const list = await readLocalCsChats();
      const next = list.filter(c => String(c.ticketId || "").toUpperCase() !== clean);
      if (next.length !== list.length) {
        await saveLocalCsChats(next);
      }
      return true;
    },
    async findRegistration(ticketId) {
      const clean = String(ticketId || "").toUpperCase();
      const regs = await readRegistrations();
      return regs.find(r => String(r.ticketId || "").toUpperCase() === clean) || null;
    }
  };
}

function getCsMailerConfig() {
  return {
    apiKey: process.env.RESEND_API_KEY || "",
    fromEmail: process.env.RESEND_FROM_EMAIL || "",
    adminEmail: process.env.ADMIN_NOTIFY_EMAIL || "",
    csAdminEmail: process.env.CS_ADMIN_EMAIL || process.env.ADMIN_NOTIFY_EMAIL || ""
  };
}

app.get("/api/cs/chats", async (req, res) => {
  try {
    const ticketId = String(req.query.ticketId || "").trim().toUpperCase();
    const list = await readLocalCsChats();
    if (ticketId) {
      const item = list.find(c => String(c.ticketId || "").toUpperCase() === ticketId) || null;
      return res.json({ success: true, data: item });
    }
    return res.json({ success: true, data: list });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.post("/api/cs/send", async (req, res) => {
  try {
    const body = req.body || {};
    const ticketId = String(body.ticketId || "").trim().toUpperCase();
    const sender = body.sender === "admin" ? "admin" : "customer";
    const text = String(body.text || "").trim();
    if (!ticketId || !text) {
      return res.status(400).json({ success: false, message: "ticketId dan isi pesan wajib diisi." });
    }
    const list = await readLocalCsChats();
    const idx = list.findIndex(c => String(c.ticketId || "").toUpperCase() === ticketId);
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const msgId = `msg_${nowMs}_${Math.random().toString(36).slice(2, 6)}`;
    const newMsg = {
      id: msgId,
      sender,
      senderName: body.senderName || (sender === "admin" ? "Admin CS Ashtatic" : body.customerName || "Pelanggan"),
      text,
      replyTo: body.replyTo && body.replyTo.text ? body.replyTo : null,
      createdAtIso: nowIso,
      createdAtMs: nowMs
    };
    const existing = idx !== -1 ? list[idx] : {
      ticketId,
      subscriptionId: body.subscriptionId || ticketId,
      customerName: body.customerName || "Pelanggan",
      customerPhone: body.customerPhone || "-",
      customerEmail: body.customerEmail || "",
      packageName: body.packageName || "-",
      status: "active",
      startedAt: nowIso,
      unreadByAdmin: 0,
      unreadByCustomer: 0,
      messages: []
    };
    const nextChat = {
      ...existing,
      subscriptionId: body.subscriptionId || existing.subscriptionId || ticketId,
      customerName: body.customerName || existing.customerName || "Pelanggan",
      customerPhone: body.customerPhone || existing.customerPhone || "-",
      customerEmail: body.customerEmail || existing.customerEmail || "",
      packageName: body.packageName || existing.packageName || "-",
      status: "active",
      lastMessageId: msgId,
      lastMessageSender: sender,
      lastMessageText: text.slice(0, 300),
      lastMessageAtIso: nowIso,
      lastMessageAtMs: nowMs,
      turnId: `${sender}_${msgId}`,
      twoMinReminderSentForTurn: "",
      autoCloseAtMs: sender === "admin" ? nowMs + 5 * 60 * 1000 : 0,
      unreadByAdmin: sender === "customer" ? Number(existing.unreadByAdmin || 0) + 1 : 0,
      unreadByCustomer: sender === "admin" ? Number(existing.unreadByCustomer || 0) + 1 : 0,
      updatedAt: nowIso,
      messages: [...(Array.isArray(existing.messages) ? existing.messages : []), newMsg].slice(-250)
    };
    if (idx !== -1) list[idx] = nextChat;
    else list.push(nextChat);
    await saveLocalCsChats(list);
    return res.json({ success: true, data: nextChat, message: newMsg });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.post("/api/cs/notify-message", async (req, res) => {
  try {
    const result = await handleCsNewMessageNotify(req.body || {}, {
      baseSiteUrl: process.env.URL || "https://ashtatic.netlify.app",
      mailerConfig: getCsMailerConfig()
    });
    return res.json(result);
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.post("/api/cs/end", async (req, res) => {
  try {
    const body = req.body || {};
    const authHeader = req.headers.authorization || "";
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    const result = await endCsConversationAndDelete({
      ticketId: body.ticketId,
      endedBy: body.endedBy || "admin",
      chatSnapshot: body.chatSnapshot || null,
      projectId: FIREBASE_PROJECT_ID,
      authToken: token,
      baseSiteUrl: process.env.URL || "https://ashtatic.netlify.app",
      localStore: buildCsLocalStore(),
      mailerConfig: getCsMailerConfig()
    });
    return res.status(result.status || (result.success ? 200 : 500)).json(result);
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.all("/api/cs/watchdog", async (req, res) => {
  try {
    const nowOverride = Number(req.body?.nowMs || req.query?.nowMs || 0);
    const result = await runCsWatchdogSweep({
      projectId: FIREBASE_PROJECT_ID,
      nowMs: nowOverride > 0 ? nowOverride : Date.now(),
      baseSiteUrl: process.env.URL || "https://ashtatic.netlify.app",
      localStore: buildCsLocalStore(),
      mailerConfig: getCsMailerConfig()
    });
    return res.json(result);
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// Clean Page Routes
app.get(["/akun", "/akun-saya", "/bayar"], (req, res) => {
  res.sendFile(path.join(__dirname, "public", "akun.html"));
});
app.get("/tracking", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "tracking.html"));
});

app.get("/admin", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "admin.html"));
});

app.get(["/wifi", "/wifi-manager"], (req, res) => {
  res.sendFile(path.join(__dirname, "public", "wifi.html"));
});

app.get(["/lapor", "/lapor-jaringan"], (req, res) => {
  res.sendFile(path.join(__dirname, "public", "lapor.html"));
});

app.get(["/poster", "/poster-lapor"], (req, res) => {
  res.sendFile(path.join(__dirname, "public", "poster-lapor.html"));
});

// Catch-all route to index.html for SPA-friendly behavior
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// Start Server
app.listen(PORT, () => {
  console.log(`=======================================================`);
  console.log(`🚀 Ashtatic Internet Solution Web Server Aktif!`);
  console.log(`📡 URL Utama     : http://localhost:${PORT}`);
  console.log(`🔍 Lacak Status  : http://localhost:${PORT}/tracking`);
  console.log(`🔒 Panel Admin   : http://localhost:${PORT}/admin (PIN: ${ADMIN_PIN})`);
  console.log(`⚡ Slogan        : Koneksi Cepat, Aktivitas Tanpa Batas!`);
  console.log(`=======================================================`);

  // Jalankan Sinkronisasi WiFi Live ke Cloud Firestore setiap 10 detik jika diaktifkan admin
  setInterval(async () => {
    try {
      const cfg = await readWifiCloudSyncConfig();
      if (cfg.enabled && cfg.ticketId) {
        await runWifiCloudSyncOnce(cfg.ticketId);
      }
    } catch {
      // Abaikan error periodik agar server tetap stabil
    }
  }, 10000);

  // Jalankan Watchdog Customer Service setiap 20 detik (Reminder 2m & Auto-Hapus 5m)
  setInterval(async () => {
    try {
      await runCsWatchdogSweep({
        projectId: FIREBASE_PROJECT_ID,
        baseSiteUrl: process.env.URL || "https://ashtatic.netlify.app",
        localStore: buildCsLocalStore(),
        mailerConfig: getCsMailerConfig()
      });
    } catch {
      // Abaikan error periodik agar server tetap stabil
    }
  }, 20000);
});
