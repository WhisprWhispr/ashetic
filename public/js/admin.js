// Ashtatic Internet Solution - Admin Dashboard Script
import { 
  getAdminRegistrations, 
  submitRegistration,
  updateRegistrationStatus, 
  deleteRegistrationPermanently, 
  saveWifiDevices,
  fetchLiveNetworkDevices,
  filterOutMockDevices,
  getAdminNetworkReports,
  updateReportStatus,
  deleteReportPermanently,
  getAdminPayments,
  updatePaymentTransaction,
  sendBillingReminderEmail,
  runScheduledAutoReminder,
  getNetflixChargeForMonth,
  getExtraAddonChargeForMonth,
  saveNetflixLockerCredentials,
  updateCustomerIsolationStatus,
  loginAdminWithEmailPassword,
  logoutAdminAuth,
  subscribeAdminAuthState,
  getCurrentAdminToken,
  requestAdminPasswordReset,
  getNetworkStatus,
  saveNetworkStatus,
  getCoverageAreas,
  saveCoverageAreas,
  resolvePackageChangeRequest,
  grantReferralReward,
  getCustomerReferralCode,
  LATE_FEE_AMOUNT,
  DUE_DAY_OF_MONTH,
  calculateDailyLateFee,
  getMultiMonthPromoConfig,
  saveMultiMonthPromoConfig,
  getPromoVouchersConfig,
  savePromoVouchersConfig,
  subscribeAllAdminCsChats,
  sendCsChatMessage,
  markCsChatRead,
  endCsConversation,
  triggerCsWatchdog,
  CS_TWO_MINUTE_MS,
  CS_FIVE_MINUTE_MS,
  parseCoordinatesString,
  buildTechnicianMapsRouteUrl,
  evaluateGpsCoverage,
  getBroadcastAnnouncements,
  saveBroadcastAnnouncements,
  doesBroadcastMatchCustomer,
  sendBroadcastEmailNotification,
  resolveCustomerTurboBoost,
  computeCustomerLoyaltyWallet,
  SLA_COMPENSATION_AMOUNT,
  getDefaultSlaTargetMonth,
  doesCustomerMatchNetworkArea,
  grantMassOutageSlaCompensation,
  computeCustomerSlaUptimeStats
} from "./firebase-config.js";
import { showToast, showCustomConfirm } from "./toast.js";

let adminRegistrations = [];
let currentFilter = "all";
let currentSearch = "";
let selectedTicketForModal = null;
let activeAdminWifiTicket = null;
let activeAdminWifiDevices = [];

// State untuk Laporan Gangguan
let adminNetworkReports = [];
let currentReportFilter = "all";
let currentReportSearch = "";
let selectedReportForModal = null;

let currentAdminUser = null;
let currentAdminToken = "";
let dashboardBootstrapped = false;

async function getAdminAuthToken() {
  const fresh = await getCurrentAdminToken();
  if (fresh) {
    currentAdminToken = fresh;
    return fresh;
  }
  return currentAdminToken || "";
}

document.addEventListener("DOMContentLoaded", () => {
  setupAdminAuth();
  setupFilterTabs();
  setupSearch();
  setupModalEvents();
  setupExport();
  setupManualAdd();
  setupAdminWifiModalEvents();
  setupAdminReportsEvents();
  setupAdminPaymentsEvents();
  setupAdminOperationsEvents();
});

// Autentikasi Admin Wajib Menggunakan Email & Kata Sandi Terdaftar di Firebase Authentication
function setupAdminAuth() {
  const loginModal = document.getElementById("adminLoginModal");
  const adminMain = document.getElementById("adminMainContent");
  const loginForm = document.getElementById("adminLoginForm");
  const emailInput = document.getElementById("adminEmailInput");
  const passInput = document.getElementById("adminPasswordInput");
  const togglePassBtn = document.getElementById("btnToggleAdminPass");
  const forgotPassBtn = document.getElementById("btnAdminForgotPass");
  const submitBtn = document.getElementById("btnSubmitAdminLogin");
  const logoutBtn = document.getElementById("btnLogoutAdmin");
  const errorMsg = document.getElementById("loginErrorMsg");
  const loggedEmailEl = document.getElementById("adminLoggedEmail");

  showLoginModal();

  subscribeAdminAuthState((user, idToken) => {
    if (user && idToken) {
      currentAdminUser = user;
      currentAdminToken = idToken;
      if (loggedEmailEl) loggedEmailEl.innerText = user.email || "Admin";
      showDashboard();
    } else {
      currentAdminUser = null;
      currentAdminToken = "";
      dashboardBootstrapped = false;
      if (loggedEmailEl) loggedEmailEl.innerText = "";
      showLoginModal();
    }
  });

  if (togglePassBtn && passInput) {
    togglePassBtn.addEventListener("click", () => {
      const hidden = passInput.type === "password";
      passInput.type = hidden ? "text" : "password";
      togglePassBtn.innerHTML = hidden
        ? `<i class="fa-regular fa-eye-slash"></i>`
        : `<i class="fa-regular fa-eye"></i>`;
    });
  }

  if (forgotPassBtn && emailInput) {
    forgotPassBtn.addEventListener("click", async () => {
      const email = emailInput.value.trim();
      const res = await requestAdminPasswordReset(email);
      if (res.success) {
        showToast(res.message, "success", 5000);
      } else {
        showToast(res.message, "warning", 4000);
      }
    });
  }

  if (loginForm) {
    loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = (emailInput?.value || "").trim();
      const password = passInput?.value || "";
      if (!email || !password) {
        showToast("Masukkan email dan kata sandi admin.", "warning");
        return;
      }

      const origHtml = submitBtn ? submitBtn.innerHTML : "";
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Memverifikasi Akun...`;
      }
      if (errorMsg) errorMsg.classList.add("hidden");

      try {
        const res = await loginAdminWithEmailPassword(email, password);
        if (res.success) {
          currentAdminUser = res.user;
          currentAdminToken = res.idToken;
          if (loggedEmailEl) loggedEmailEl.innerText = res.user.email || email;
          showToast(`Selamat datang, ${res.user.email}!`, "success");
          showDashboard();
        } else {
          if (errorMsg) {
            errorMsg.innerText = res.message || "Email atau kata sandi tidak valid.";
            errorMsg.classList.remove("hidden");
          }
          showToast(res.message || "Login Admin gagal.", "error");
        }
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = origHtml;
        }
      }
    });
  }

  if (logoutBtn) {
    logoutBtn.addEventListener("click", async () => {
      await logoutAdminAuth();
      showToast("Anda telah keluar dari Panel Admin.", "info");
    });
  }

  function showLoginModal() {
    if (loginModal) loginModal.classList.remove("hidden");
    if (adminMain) adminMain.classList.add("hidden");
    stopAdminCsLiveChat();
  }

  function showDashboard() {
    if (loginModal) loginModal.classList.add("hidden");
    if (adminMain) adminMain.classList.remove("hidden");
    if (!dashboardBootstrapped) {
      dashboardBootstrapped = true;
      loadRegistrations();
      loadAdminReports();
      loadAdminPayments();
      initAdminCsLiveChat();
    }
  }
}

// Memuat data pendaftaran
async function loadRegistrations() {
  const token = await getAdminAuthToken();
  const refreshBtn = document.getElementById("btnRefreshData");
  if (refreshBtn) refreshBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-1"></i> Memuat...`;

  try {
    adminRegistrations = await getAdminRegistrations(token);
    renderMetrics(adminRegistrations);
    renderTable();
    loadAdminReports();
    updateAdminOperationsBadges();
  } catch (err) {
    console.error("Gagal memuat pendaftaran:", err);
    showToast("Gagal memuat data pendaftaran dari database.", "error");
  } finally {
    if (refreshBtn) refreshBtn.innerHTML = `<i class="fa-solid fa-rotate-right mr-1"></i> Segarkan Data`;
  }
}

// Render Kartu Metrik / KPI
function renderMetrics(data) {
  const total = data.length;
  const pending = data.filter(d => d.status === "menunggu_verifikasi" || d.status === "pending").length;
  const inProgress = data.filter(d => ["survey", "verifikasi", "jadwal_teknisi", "scheduled", "pemasangan", "in_progress"].includes(d.status)).length;
  const completed = data.filter(d => d.status === "selesai" || d.status === "aktif").length;
  const totalOmzet = data.filter(d => d.status === "selesai" || d.status === "aktif")
                         .reduce((acc, curr) => acc + (curr.packagePrice || 0), 0);

  const elTotal = document.getElementById("metricTotal");
  const elPending = document.getElementById("metricPending");
  const elInProgress = document.getElementById("metricInProgress");
  const elCompleted = document.getElementById("metricCompleted");
  const elOmzet = document.getElementById("metricOmzet");

  if (elTotal) elTotal.innerText = total;
  if (elPending) elPending.innerText = pending;
  if (elInProgress) elInProgress.innerText = inProgress;
  if (elCompleted) elCompleted.innerText = completed;
  if (elOmzet) elOmzet.innerText = `Rp ${totalOmzet.toLocaleString('id-ID')}`;
}

// Setup Filter Tabs
function setupFilterTabs() {
  const tabs = document.querySelectorAll(".filter-tab");
  tabs.forEach(tab => {
    tab.addEventListener("click", () => {
      tabs.forEach(t => {
        t.classList.remove("bg-cyan-500", "text-black", "font-bold");
        t.classList.add("text-slate-400", "hover:text-white");
      });
      tab.classList.remove("text-slate-400", "hover:text-white");
      tab.classList.add("bg-cyan-500", "text-black", "font-bold");

      currentFilter = tab.getAttribute("data-filter") || "all";
      renderTable();
    });
  });

  const refreshBtn = document.getElementById("btnRefreshData");
  if (refreshBtn) {
    refreshBtn.addEventListener("click", () => {
      showToast("Menyegarkan data registrasi...", "info", 1500);
      loadRegistrations();
    });
  }
}

// Setup Search
function setupSearch() {
  const searchInput = document.getElementById("adminSearchInput");
  if (searchInput) {
    searchInput.addEventListener("input", (e) => {
      currentSearch = e.target.value.toLowerCase().trim();
      renderTable();
    });
  }
}

// Render Tabel Pendaftar (Desktop & Mobile)
function renderTable() {
  const tbody = document.getElementById("adminTableBody");
  const mobileContainer = document.getElementById("adminMobileCards");
  const emptyState = document.getElementById("tableEmptyState");

  let filtered = adminRegistrations;

  // Filter Status
  if (currentFilter !== "all") {
    if (currentFilter === "pending") {
      filtered = filtered.filter(d => d.status === "menunggu_verifikasi" || d.status === "pending");
    } else if (currentFilter === "terverifikasi") {
      filtered = filtered.filter(d => d.status === "terverifikasi");
    } else if (currentFilter === "survey") {
      filtered = filtered.filter(d => d.status === "survey" || d.status === "verifikasi");
    } else if (currentFilter === "scheduled") {
      filtered = filtered.filter(d => d.status === "jadwal_teknisi" || d.status === "scheduled");
    } else if (currentFilter === "in_progress") {
      filtered = filtered.filter(d => d.status === "pemasangan" || d.status === "in_progress");
    } else if (currentFilter === "completed") {
      filtered = filtered.filter(d => d.status === "selesai" || d.status === "aktif");
    } else if (currentFilter === "cancelled") {
      filtered = filtered.filter(d => d.status === "ditolak" || d.status === "batal");
    }
  }

  // Filter Search
  if (currentSearch) {
    filtered = filtered.filter(d => 
      (d.ticketId && d.ticketId.toLowerCase().includes(currentSearch)) ||
      (d.fullName && d.fullName.toLowerCase().includes(currentSearch)) ||
      (d.phone && d.phone.toLowerCase().includes(currentSearch)) ||
      (d.address && d.address.toLowerCase().includes(currentSearch)) ||
      (d.packageName && d.packageName.toLowerCase().includes(currentSearch))
    );
  }

  if (filtered.length === 0) {
    if (tbody) tbody.innerHTML = "";
    if (mobileContainer) mobileContainer.innerHTML = "";
    if (emptyState) emptyState.classList.remove("hidden");
    return;
  }

  if (emptyState) emptyState.classList.add("hidden");

  let desktopHtml = "";
  let mobileHtml = "";

  filtered.forEach(item => {
    const statusBadge = getStatusBadge(item.status);
    const dateFormatted = item.createdAtReadable || (item.createdAt ? new Date(item.createdAt).toLocaleDateString('id-ID') : "-");

    // WhatsApp Direct Link
    const cleanPhone = (item.phone || "").replace(/\D/g, "");
    const waPhone = cleanPhone.startsWith("0") ? "62" + cleanPhone.slice(1) : cleanPhone;
    const waMessage = encodeURIComponent(
      `Halo Bapak/Ibu ${item.fullName},\n\nKami dari Ashtatic Internet Solution menginformasikan status pendaftaran Anda:\n` +
      `Nomor Tiket: ${item.ticketId}\n` +
      `Paket: ${item.packageName || item.packageSpeed}\n` +
      `Status Terkini: ${getStatusText(item.status)}\n` +
      (item.technician ? `Teknisi: ${item.technician}\n` : '') +
      (item.adminNotes ? `Catatan: ${item.adminNotes}\n` : '') +
      `\nAda yang dapat kami bantu lebih lanjut?`
    );

    const routeUrl = buildTechnicianMapsRouteUrl(item.coordinates, item.address);

    // Desktop Table Row (7 columns matching admin.html thead)
    desktopHtml += `
      <tr class="border-b border-slate-800/80 hover:bg-slate-900/60 transition align-top">
        <td class="px-3.5 py-3 whitespace-nowrap">
          <div class="font-mono font-bold text-cyan-400 text-xs">${item.ticketId}</div>
          ${item.subscriptionId ? `<div class="text-[10px] font-mono text-emerald-400 mt-0.5">${item.subscriptionId}</div>` : ''}
          <div class="text-[11px] text-slate-400 mt-1">${dateFormatted}</div>
        </td>
        <td class="px-3.5 py-3 max-w-[230px]">
          <div class="font-bold text-white text-xs truncate" title="${item.fullName}">${item.fullName}</div>
          <div class="text-[11px] text-slate-400 truncate" title="${item.email || '-'}">${item.email || '-'}</div>
          <div class="text-[11px] text-slate-300/90 truncate mt-0.5" title="${item.address || '-'}">
            <i class="fa-solid fa-location-dot text-[10px] text-cyan-400 mr-1"></i>${item.address || '-'}
          </div>
          ${routeUrl ? `<a href="${routeUrl}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded bg-emerald-950/75 hover:bg-emerald-900 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold transition"><i class="fa-solid fa-diamond-turn-right text-[9px]"></i> Rute Maps</a>` : ''}
        </td>
        <td class="px-3.5 py-3 whitespace-nowrap">
          <a href="https://wa.me/${waPhone}?text=${waMessage}" target="_blank" class="inline-flex items-center gap-1.5 text-xs text-emerald-400 hover:text-emerald-300 font-semibold bg-emerald-950/40 px-2.5 py-1 rounded-lg border border-emerald-500/30">
            <i class="fa-brands fa-whatsapp text-sm"></i> ${item.phone}
          </a>
          <div class="text-[10px] font-mono mt-1 ${item.accountPin ? "text-amber-300 font-bold" : "text-slate-500"}">
            <i class="fa-solid fa-key mr-1"></i>PIN: ${item.accountPin || "Belum dibuat"}
          </div>
        </td>
        <td class="px-3.5 py-3 whitespace-nowrap">
          <span class="inline-block px-2 py-0.5 rounded text-[11px] font-bold ${item.packageId === '150mbps' ? 'bg-purple-950/70 border border-purple-500/50 text-purple-300' : 'bg-cyan-950/70 border border-cyan-500/50 text-cyan-300'}">
            ${item.packageName || 'Paket'}
          </span>
          <div class="text-[11px] text-slate-400 mt-0.5">Rp ${(item.packagePrice || 0).toLocaleString('id-ID')}/bln</div>
          ${item.netflixBonus && item.netflixBonus.status === 'active' ? `<div class="text-[10px] font-bold text-rose-300 mt-0.5">+ ${item.netflixBonus.label}</div>` : ''}
          ${item.netflixBonus && item.netflixBonus.status === 'cancelled' ? `<div class="text-[10px] font-semibold text-amber-300/90 mt-0.5"><i class="fa-solid fa-ban mr-1"></i>Stop: ${item.netflixBonus.label || 'Netflix'}</div>` : ''}
          ${item.extraAddon && item.extraAddon.status === 'active' ? `<div class="text-[10px] font-bold text-purple-300 mt-0.5">+ ${item.extraAddon.label}</div>` : ''}
          ${item.extraAddon && item.extraAddon.status === 'cancelled' ? `<div class="text-[10px] font-semibold text-amber-300/90 mt-0.5"><i class="fa-solid fa-ban mr-1"></i>Stop: ${item.extraAddon.label || 'Add-on'}</div>` : ''}
        </td>
        <td class="px-3.5 py-3 whitespace-nowrap">
          ${statusBadge}
        </td>
        <td class="px-3.5 py-3 max-w-[175px]">
          ${item.wifiSSID ? `
            <div class="space-y-0.5">
              <div class="font-mono text-cyan-300 font-bold text-xs flex items-center gap-1.5 truncate" title="${item.wifiSSID}">
                <i class="fa-solid fa-wifi text-cyan-400 text-[10px] shrink-0"></i> <span class="truncate">${item.wifiSSID}</span>
              </div>
              <div class="font-mono text-amber-300 text-[11px] flex items-center gap-1 truncate" title="${item.wifiPassword || '-'}">
                <i class="fa-solid fa-key text-[9px] text-amber-400 shrink-0"></i> <span class="truncate">${item.wifiPassword || '-'}</span>
              </div>
            </div>
          ` : `
            <span class="text-slate-500 text-[11px] italic flex items-center gap-1 whitespace-nowrap">
              <i class="fa-solid fa-clock text-[10px]"></i> Belum disetel
            </span>
          `}
        </td>
        <td class="px-3.5 py-3 whitespace-nowrap text-right">
          <div class="flex items-center justify-end gap-1">
            <button class="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-400 hover:text-cyan-300 transition text-xs btn-view-detail" data-ticket="${item.ticketId}" title="Lihat Detail Lengkap">
              <i class="fa-solid fa-eye"></i>
            </button>
            <button class="px-2 py-1.5 rounded-lg bg-indigo-950/70 hover:bg-indigo-900 border border-indigo-500/40 text-indigo-300 hover:text-white transition text-xs font-semibold btn-manage-wifi" data-ticket="${item.ticketId}" title="Kelola Pengguna WiFi">
              <i class="fa-solid fa-users-gear mr-1"></i>WiFi
            </button>
            <button class="px-2 py-1.5 rounded-lg bg-cyan-950/60 hover:bg-cyan-900 border border-cyan-500/40 text-cyan-300 transition text-xs font-semibold btn-edit-status" data-ticket="${item.ticketId}" title="Update Status Pendaftaran">
              <i class="fa-solid fa-pen-to-square mr-1"></i>Ubah
            </button>
            <button class="p-1.5 rounded-lg bg-red-950/40 hover:bg-red-900/60 border border-red-500/30 text-red-400 transition text-xs btn-delete-reg" data-ticket="${item.ticketId}" title="Hapus Data">
              <i class="fa-regular fa-trash-can"></i>
            </button>
          </div>
        </td>
      </tr>
    `;

    // Mobile & Tablet Card Layout
    mobileHtml += `
      <div class="p-3.5 sm:p-4 rounded-xl bg-slate-900/80 border border-slate-800 flex flex-col justify-between gap-3 min-w-0">
        <div class="space-y-2.5 min-w-0">
          <div class="flex items-start justify-between gap-2 min-w-0">
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="font-mono font-bold text-cyan-400 text-xs">${item.ticketId}</span>
                <span class="text-[10px] text-slate-400">${dateFormatted}</span>
              </div>
              <div class="font-bold text-white text-sm truncate mt-0.5" title="${item.fullName}">${item.fullName}</div>
              ${item.email ? `<div class="text-[11px] text-slate-400 truncate" title="${item.email}">${item.email}</div>` : ''}
            </div>
            <div class="shrink-0">${statusBadge}</div>
          </div>

          <div class="text-xs text-slate-300 space-y-1.5 bg-slate-950/60 p-2.5 rounded-lg border border-slate-800/80 min-w-0">
            <div class="flex items-center justify-between gap-2 min-w-0">
              <span class="text-slate-400 shrink-0">Paket:</span>
              <span class="font-semibold text-cyan-300 text-right truncate">${item.packageName || 'Paket'} (Rp ${(item.packagePrice || 0).toLocaleString('id-ID')})</span>
            </div>
            <div class="flex items-center justify-between gap-2 min-w-0">
              <span class="text-slate-400 shrink-0">PIN Akun:</span>
              <span class="font-mono font-bold ${item.accountPin ? "text-amber-300" : "text-slate-500"} text-right">${item.accountPin || "Belum dibuat"}</span>
            </div>
            <div class="text-slate-300 text-[11px] flex items-start justify-between gap-2 leading-snug min-w-0">
              <div class="flex items-start gap-1.5 min-w-0">
                <i class="fa-solid fa-location-dot text-[11px] text-cyan-400 mt-0.5 shrink-0"></i>
                <span class="break-words min-w-0 line-clamp-2">${item.address || '-'}</span>
              </div>
              ${routeUrl ? `<a href="${routeUrl}" target="_blank" rel="noopener noreferrer" class="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold"><i class="fa-solid fa-diamond-turn-right text-[9px]"></i> Rute</a>` : ''}
            </div>
          </div>

          ${item.wifiSSID ? `
            <div class="p-2.5 rounded-lg bg-cyan-950/60 border border-cyan-500/40 text-xs space-y-1 min-w-0">
              <div class="text-[10px] uppercase font-bold text-cyan-400 flex items-center gap-1.5">
                <i class="fa-solid fa-wifi"></i> WiFi Pelanggan (AirPro):
              </div>
              <div class="grid grid-cols-2 gap-2 text-[11px] font-mono pt-0.5 min-w-0">
                <div class="min-w-0"><span class="text-slate-400 text-[10px] block">SSID:</span> <span class="text-white font-bold block truncate">${item.wifiSSID}</span></div>
                <div class="min-w-0"><span class="text-slate-400 text-[10px] block">Sandi:</span> <span class="text-amber-300 font-bold block truncate">${item.wifiPassword || '-'}</span></div>
              </div>
            </div>
          ` : `
            <div class="text-[11px] text-slate-500 italic flex items-center gap-1.5 px-1">
              <i class="fa-solid fa-wifi text-[10px] text-slate-600"></i> WiFi: Belum diatur pelanggan
            </div>
          `}
        </div>

        <div class="flex flex-wrap items-center justify-between pt-2 border-t border-slate-800/70 gap-2">
          <a href="https://wa.me/${waPhone}?text=${waMessage}" target="_blank" class="inline-flex items-center gap-1.5 text-xs text-emerald-400 font-semibold bg-emerald-950/60 px-2.5 py-1.5 rounded-lg border border-emerald-500/30 shrink-0">
            <i class="fa-brands fa-whatsapp text-sm"></i> Chat WA
          </a>

          <div class="flex items-center gap-1.5 shrink-0">
            <button class="p-2 rounded-lg bg-slate-800 text-cyan-400 text-xs btn-view-detail" data-ticket="${item.ticketId}" title="Detail">
              <i class="fa-solid fa-eye"></i>
            </button>
            <button class="p-2 rounded-lg bg-indigo-950/80 border border-indigo-500/40 text-indigo-300 hover:text-white text-xs btn-manage-wifi" data-ticket="${item.ticketId}" title="Kelola Pengguna WiFi">
              <i class="fa-solid fa-users-gear"></i>
            </button>
            <button class="px-2.5 py-1.5 rounded-lg bg-cyan-950/80 border border-cyan-500/40 text-cyan-300 text-xs font-semibold btn-edit-status" data-ticket="${item.ticketId}" title="Ubah Status">
              <i class="fa-solid fa-pen-to-square mr-1"></i>Ubah
            </button>
            <button class="p-2 rounded-lg bg-red-950/40 border border-red-500/20 text-red-400 text-xs btn-delete-reg" data-ticket="${item.ticketId}" title="Hapus">
              <i class="fa-regular fa-trash-can"></i>
            </button>
          </div>
        </div>
      </div>
    `;
  });

  if (tbody) tbody.innerHTML = desktopHtml;
  if (mobileContainer) mobileContainer.innerHTML = mobileHtml;
  bindTableActions();
}

function getStatusBadge(status) {
  switch (status) {
    case "menunggu_verifikasi":
    case "pending":
      return `<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-950/70 text-amber-300 border border-amber-500/50 flex items-center gap-1.5 w-fit"><span class="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse"></span> Verifikasi Baru</span>`;
    case "terverifikasi":
      return `<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-cyan-950/90 text-cyan-300 border border-cyan-400 flex items-center gap-1.5 w-fit shadow-[0_0_12px_rgba(0,240,255,0.4)]"><i class="fa-solid fa-circle-check text-cyan-400 text-[10px]"></i> Terverifikasi</span>`;
    case "survey":
    case "verifikasi":
      return `<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-950/70 text-blue-300 border border-blue-500/50 flex items-center gap-1.5 w-fit"><i class="fa-solid fa-satellite-dish text-[10px]"></i> Survey</span>`;
    case "jadwal_teknisi":
    case "scheduled":
      return `<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-950/70 text-indigo-300 border border-indigo-500/50 flex items-center gap-1.5 w-fit"><i class="fa-solid fa-calendar-check text-[10px]"></i> Jadwal Dibuat</span>`;
    case "pemasangan":
    case "in_progress":
      return `<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-purple-950/70 text-purple-300 border border-purple-500/50 flex items-center gap-1.5 w-fit"><i class="fa-solid fa-wrench text-[10px]"></i> Sedang Pasang</span>`;
    case "selesai":
    case "aktif":
      return `<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-950/70 text-emerald-300 border border-emerald-500/50 flex items-center gap-1.5 w-fit"><i class="fa-solid fa-circle-check text-[10px]"></i> Selesai & Internet Aktif</span>`;
    case "ditolak":
    case "batal":
      return `<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-red-950/70 text-red-300 border border-red-500/50 flex items-center gap-1.5 w-fit"><i class="fa-solid fa-ban text-[10px]"></i> Dibatalkan</span>`;
    default:
      return `<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-800 text-slate-300">${status}</span>`;
  }
}

function getStatusText(status) {
  switch (status) {
    case "menunggu_verifikasi": case "pending": return "Menunggu Verifikasi Data";
    case "terverifikasi": return "Data Terverifikasi & Disetujui (Silakan Atur WiFi)";
    case "survey": case "verifikasi": return "Survey & Cek Sinyal Wifi AirPro";
    case "jadwal_teknisi": case "scheduled": return "Jadwal Kunjungan Teknisi Ditentukan";
    case "pemasangan": case "in_progress": return "Sedang Dilakukan Pemasangan Modem di Lokasi";
    case "selesai": case "aktif": return "Selesai & Internet Aktif";
    case "ditolak": case "batal": return "Pendaftaran Dibatalkan";
    default: return status;
  }
}

// Setup Event Listeners untuk Tombol di Setiap Baris Tabel & Kartu Mobile
function bindTableActions() {
  // Detail button
  document.querySelectorAll(".btn-view-detail").forEach(btn => {
    btn.addEventListener("click", () => {
      const ticket = btn.getAttribute("data-ticket");
      const item = adminRegistrations.find(d => d.ticketId === ticket);
      if (item) showDetailModal(item);
    });
  });

  // Manage WiFi Devices button
  document.querySelectorAll(".btn-manage-wifi").forEach(btn => {
    btn.addEventListener("click", () => {
      const ticket = btn.getAttribute("data-ticket");
      openAdminWifiModal(ticket);
    });
  });

  // Edit status button
  document.querySelectorAll(".btn-edit-status").forEach(btn => {
    btn.addEventListener("click", () => {
      const ticket = btn.getAttribute("data-ticket");
      const item = adminRegistrations.find(d => d.ticketId === ticket);
      if (item) showEditStatusModal(item);
    });
  });

  // Delete button dengan Custom Confirmation Dialog (Hapus Permanen)
  document.querySelectorAll(".btn-delete-reg").forEach(btn => {
    btn.addEventListener("click", async () => {
      const ticket = btn.getAttribute("data-ticket");
      const confirmed = await showCustomConfirm(
        "Hapus Data Permanen?",
        `Apakah Anda yakin ingin menghapus tiket ${ticket} secara PERMANEN? Data ini akan langsung dimusnahkan dari sistem database selamanya.`,
        "Ya, Hapus Permanen",
        "Batal"
      );

      if (confirmed) {
        await deleteRegistration(ticket);
      }
    });
  });
}

// Modal Detail Pendaftar
function showDetailModal(item) {
  const modal = document.getElementById("detailModal");
  if (!modal) return;

  document.getElementById("modalDetTicket").innerText = item.ticketId;
  document.getElementById("modalDetName").innerText = item.fullName;
  document.getElementById("modalDetPhone").innerText = item.phone;
  document.getElementById("modalDetEmail").innerText = item.email || "-";
  const backupPhoneEl = document.getElementById("modalDetBackupPhone");
  if (backupPhoneEl) backupPhoneEl.innerText = item.backupPhone || "Belum ditambahkan";
  const pinEl = document.getElementById("modalDetAccountPin");
  if (pinEl) {
    pinEl.innerText = item.accountPin || "Belum dibuat pelanggan";
    pinEl.className = item.accountPin
      ? "font-mono font-bold text-amber-300 text-sm tracking-widest mt-0.5"
      : "text-slate-500 italic text-xs mt-0.5";
  }
  const nfDetail = item.netflixBonus && item.netflixBonus.status === "active"
    ? ` + ${item.netflixBonus.label} (+Rp ${Number(item.netflixBonus.price || 0).toLocaleString("id-ID")})`
    : "";
  document.getElementById("modalDetPackage").innerText = `${item.packageName} (${item.packageSpeed}) - Rp ${(item.packagePrice || 0).toLocaleString('id-ID')}/bln${nfDetail}`;
  document.getElementById("modalDetAddress").innerText = item.address;
  document.getElementById("modalDetCoords").innerText = item.coordinates || "Tidak disertakan";
  const detRouteBtn = document.getElementById("btnModalDetMapsRoute");
  const detBtsEl = document.getElementById("modalDetBtsDistance");
  const detRouteUrl = buildTechnicianMapsRouteUrl(item.coordinates, item.address);
  if (detRouteBtn) {
    if (detRouteUrl) {
      detRouteBtn.href = detRouteUrl;
      detRouteBtn.classList.remove("hidden");
    } else {
      detRouteBtn.classList.add("hidden");
    }
  }
  if (detBtsEl) {
    const parsedCoords = parseCoordinatesString(item.coordinates);
    if (parsedCoords) {
      const covEval = evaluateGpsCoverage(parsedCoords.lat, parsedCoords.lng, adminCoverageList);
      detBtsEl.innerText = covEval?.nearestArea
        ? `BTS terdekat: ${covEval.nearestArea.areaName} (${covEval.distanceKm} km)`
        : "";
    } else {
      detBtsEl.innerText = "";
    }
  }
  document.getElementById("modalDetProperty").innerText = item.propertyType || "Rumah Pribadi";
  document.getElementById("modalDetSchedule").innerText = item.preferredSchedule || "Secepatnya";
  document.getElementById("modalDetNotes").innerText = item.notes || "Tidak ada catatan pemesan";
  document.getElementById("modalDetStatus").innerHTML = getStatusBadge(item.status);
  document.getElementById("modalDetTech").innerText = item.technician || "Belum ditugaskan";
  document.getElementById("modalDetAdminNotes").innerText = item.adminNotes || "Tidak ada";

  const ssidEl = document.getElementById("modalDetSSID");
  const passEl = document.getElementById("modalDetPass");
  if (ssidEl) ssidEl.innerText = item.wifiSSID || "Belum diatur oleh pelanggan";
  if (passEl) passEl.innerText = item.wifiPassword || "Belum diatur";

  const subBox = document.getElementById("modalDetSubBox");
  const subEl = document.getElementById("modalDetSubId");
  if (item.status === "selesai" || item.status === "aktif") {
    const subId = item.subscriptionId || `ASH-SUB-${(item.ticketId || '').replace(/[^0-9]/g, '')}`;
    if (subEl) subEl.innerText = subId;
    if (subBox) subBox.classList.remove("hidden");
  } else {
    if (subBox) subBox.classList.add("hidden");
  }

  // Render Audit Timeline Akun (#4)
  const timelineEl = document.getElementById("modalDetTimeline");
  if (timelineEl) {
    const logs = Array.isArray(item.activityLog) && item.activityLog.length > 0
      ? item.activityLog
      : [{
          action: "registered",
          label: "Pendaftaran Layanan Dibuat",
          detail: `${item.packageName || "Paket WiFi"} (${item.packageSpeed || "-"})`,
          actor: "Pelanggan",
          timestamp: item.createdAt || new Date().toISOString()
        }];
    timelineEl.innerHTML = logs.map(ev => {
      const ts = ev.timestamp
        ? new Date(ev.timestamp).toLocaleString("id-ID", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
        : "-";
      return `
        <div class="p-2 rounded-lg bg-slate-900/90 border border-slate-800/80 flex items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="font-bold text-slate-200">${ev.label || ev.action}</div>
            ${ev.detail ? `<div class="text-slate-400 break-words">${ev.detail}</div>` : ""}
          </div>
          <div class="text-right shrink-0 text-[10px] font-mono text-slate-500">
            <div>${ev.actor || "System"}</div>
            <div>${ts}</div>
          </div>
        </div>
      `;
    }).join("");
  }

  modal.classList.remove("hidden");
  modal.classList.add("flex");
}

// Template Catatan Standar Berdasarkan Kategori Status Pemasangan
const STATUS_NOTE_TEMPLATES = {
  menunggu_verifikasi: "Menunggu verifikasi identitas dan validasi jangkauan area oleh tim CS.",
  pending: "Menunggu verifikasi identitas dan validasi jangkauan area oleh tim CS.",
  terverifikasi: "Data pendaftaran telah terverifikasi & disetujui. Pelanggan dapat mengatur Nama WiFi (SSID) & Kata Sandi melalui menu Tracking Tiket.",
  survey: "Tim lapangan sedang melakukan validasi jangkauan frekuensi dan uji kuat sinyal Wifi AirPro di sekitar titik koordinat lokasi.",
  verifikasi: "Tim lapangan sedang melakukan validasi jangkauan frekuensi dan uji kuat sinyal Wifi AirPro di sekitar titik koordinat lokasi.",
  jadwal_teknisi: "Jadwal kunjungan teknisi telah ditentukan. Teknisi membawa unit Modem Wifi AirPro dan perlengkapan instalasi.",
  scheduled: "Jadwal kunjungan teknisi telah ditentukan. Teknisi membawa unit Modem Wifi AirPro dan perlengkapan instalasi.",
  pemasangan: "Teknisi sedang berada di lokasi untuk melakukan proses instalasi dan aktivasi perangkat Modem Wifi AirPro.",
  in_progress: "Teknisi sedang berada di lokasi untuk melakukan proses instalasi dan aktivasi perangkat Modem Wifi AirPro.",
  selesai: "Instalasi modem Wifi AirPro selesai, redaman sinyal sangat bagus dan koneksi internet telah aktif normal. Pelanggan puas.",
  aktif: "Instalasi modem Wifi AirPro selesai, redaman sinyal sangat bagus dan koneksi internet telah aktif normal. Pelanggan puas.",
  ditolak: "Pendaftaran dibatalkan atau ditunda sementara dikarenakan kendala jangkauan sinyal atau permohonan pelanggan.",
  batal: "Pendaftaran dibatalkan atau ditunda sementara dikarenakan kendala jangkauan sinyal atau permohonan pelanggan."
};

// Modal Edit Status
function showEditStatusModal(item) {
  selectedTicketForModal = item.ticketId;
  const modal = document.getElementById("editStatusModal");
  if (!modal) return;

  document.getElementById("editModalTicket").innerText = item.ticketId;
  document.getElementById("editModalCustomer").innerText = item.fullName;
  
  const selectStatus = document.getElementById("selectNewStatus");
  selectStatus.value = item.status;
  
  document.getElementById("inputTechnician").value = item.technician || "";
  const visitDateInput = document.getElementById("inputVisitDate");
  const visitSlotSel = document.getElementById("inputVisitSlot");
  if (visitDateInput) visitDateInput.value = item.technicianVisitDate || "";
  if (visitSlotSel) visitSlotSel.value = item.technicianVisitSlot || "";
  
  // Tampilkan data WiFi Pelanggan di Modal Ubah Status
  const editSSID = document.getElementById("editModalSSID");
  const editPass = document.getElementById("editModalPass");
  const editBadge = document.getElementById("editModalWifiBadge");

  if (item.wifiSSID) {
    if (editSSID) editSSID.innerText = item.wifiSSID;
    if (editPass) editPass.innerText = item.wifiPassword || "-";
    if (editBadge) editBadge.innerHTML = `<span class="inline-flex items-center gap-1 text-emerald-400 font-bold bg-emerald-950/70 border border-emerald-500/40 px-2 py-0.5 rounded-full"><i class="fa-solid fa-circle-check text-[10px]"></i> Sudah Dikonfigurasi</span>`;
  } else {
    if (editSSID) editSSID.innerText = "Belum diatur oleh pelanggan";
    if (editPass) editPass.innerText = "Belum diatur";
    if (editBadge) editBadge.innerHTML = `<span class="inline-flex items-center gap-1 text-amber-400 font-bold bg-amber-950/70 border border-amber-500/40 px-2 py-0.5 rounded-full"><i class="fa-solid fa-clock text-[10px]"></i> Belum Diatur</span>`;
  }

  const noteInput = document.getElementById("inputAdminNotes");
  // Tampilkan catatan yang tersimpan, atau jika kosong otomatis isi sesuai statusnya
  noteInput.value = item.adminNotes || STATUS_NOTE_TEMPLATES[item.status] || "";

  modal.classList.remove("hidden");
  modal.classList.add("flex");
}

// Setup Event Handlers untuk Modal
function setupModalEvents() {
  // Tutup Modal Detail
  const btnCloseDet = document.getElementById("btnCloseDetailModal");
  const detModal = document.getElementById("detailModal");
  if (btnCloseDet && detModal) {
    btnCloseDet.onclick = () => {
      detModal.classList.add("hidden");
      detModal.classList.remove("flex");
    };
  }

  // Tutup Modal Edit
  const btnCloseEdit = document.getElementById("btnCloseEditModal");
  const editModal = document.getElementById("editStatusModal");
  if (btnCloseEdit && editModal) {
    btnCloseEdit.onclick = () => {
      editModal.classList.add("hidden");
      editModal.classList.remove("flex");
    };
  }

  // SINKRONISASI OTOMATIS: Catatan Internal Menyesuaikan Kategori Status yang Dipilih
  const selectStatus = document.getElementById("selectNewStatus");
  const noteInput = document.getElementById("inputAdminNotes");
  const btnApplyTemplate = document.getElementById("btnApplyTemplateNote");

  if (selectStatus && noteInput) {
    selectStatus.addEventListener("change", () => {
      const selected = selectStatus.value;
      if (STATUS_NOTE_TEMPLATES[selected]) {
        noteInput.value = STATUS_NOTE_TEMPLATES[selected];

        // Efek visual highlight pada textarea
        noteInput.classList.add("border-cyan-400", "bg-cyan-950/40");
        setTimeout(() => {
          noteInput.classList.remove("border-cyan-400", "bg-cyan-950/40");
        }, 600);
      }
    });
  }

  if (btnApplyTemplate && selectStatus && noteInput) {
    btnApplyTemplate.addEventListener("click", () => {
      const selected = selectStatus.value;
      if (STATUS_NOTE_TEMPLATES[selected]) {
        noteInput.value = STATUS_NOTE_TEMPLATES[selected];
        showToast("Catatan berhasil disesuaikan dengan kategori status!", "info");
      }
    });
  }

  // Submit Form Edit Status
  const editForm = document.getElementById("editStatusForm");
  if (editForm) {
    editForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!selectedTicketForModal) return;

      const newStatus = document.getElementById("selectNewStatus").value;
      const technician = document.getElementById("inputTechnician").value.trim();
      const notes = document.getElementById("inputAdminNotes").value.trim();
      const technicianVisitDate = document.getElementById("inputVisitDate")?.value?.trim() || "";
      const technicianVisitSlot = document.getElementById("inputVisitSlot")?.value?.trim() || "";
      const token = await getAdminAuthToken();

      const saveBtn = editForm.querySelector("button[type='submit']");
      const origText = saveBtn.innerHTML;
      saveBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-1"></i> Menyimpan...`;
      saveBtn.disabled = true;

      try {
        await updateRegistrationStatus(selectedTicketForModal, newStatus, technician, notes, token, {
          technicianVisitDate,
          technicianVisitSlot
        });

        // Update local state
        const item = adminRegistrations.find(d => d.ticketId === selectedTicketForModal);
        if (item) {
          item.status = newStatus;
          item.technician = technician;
          item.adminNotes = notes;
          item.technicianVisitDate = technicianVisitDate;
          item.technicianVisitSlot = technicianVisitSlot;
        }

        editModal.classList.add("hidden");
        editModal.classList.remove("flex");
        renderMetrics(adminRegistrations);
        renderTable();
        showToast(`Status tiket ${selectedTicketForModal} berhasil diperbarui!`, "success");
      } catch (err) {
        console.error("Gagal update status:", err);
        showToast("Gagal memperbarui status. Periksa jaringan Anda.", "error");
      } finally {
        saveBtn.innerHTML = origText;
        saveBtn.disabled = false;
      }
    });
  }
}

// Hapus Registrasi Secara Permanen
async function deleteRegistration(ticketId) {
  const token = await getAdminAuthToken();
  showToast(`Menghapus data tiket ${ticketId} secara permanen...`, "info", 2000);

  try {
    const res = await deleteRegistrationPermanently(ticketId, token);
    if (res.success) {
      adminRegistrations = adminRegistrations.filter(d => d.ticketId !== ticketId);
      renderMetrics(adminRegistrations);
      renderTable();
      showToast(`Data tiket ${ticketId} telah terhapus PERMANEN dari sistem database!`, "success", 4000);
    } else {
      showToast("Gagal menghapus data tiket secara permanen.", "error");
    }
  } catch (err) {
    console.error("Gagal menghapus permanen:", err);
    showToast("Terjadi kendala saat menghapus data permanen.", "error");
  }
}

// Export ke format CSV
function setupExport() {
  const exportBtn = document.getElementById("btnExportCsv");
  if (exportBtn) {
    exportBtn.addEventListener("click", () => {
      if (adminRegistrations.length === 0) {
        showToast("Belum ada data registrasi untuk diexport.", "warning");
        return;
      }

      let csvContent = "data:text/csv;charset=utf-8,";
      csvContent += "Nomor Tiket,Nama Lengkap,No WhatsApp,Email,Paket,Harga,Alamat,Status,Teknisi,Catatan,Tanggal\n";

      adminRegistrations.forEach(r => {
        const row = [
          `"${r.ticketId || ''}"`,
          `"${r.fullName || ''}"`,
          `"${r.phone || ''}"`,
          `"${r.email || ''}"`,
          `"${r.packageName || ''}"`,
          `"${r.packagePrice || ''}"`,
          `"${(r.address || '').replace(/"/g, '""')}"`,
          `"${r.status || ''}"`,
          `"${r.technician || ''}"`,
          `"${(r.adminNotes || r.notes || '').replace(/"/g, '""')}"`,
          `"${r.createdAt || ''}"`
        ];
        csvContent += row.join(",") + "\n";
      });

      const encodedUri = encodeURI(csvContent);
      const link = document.createElement("a");
      link.setAttribute("href", encodedUri);
      link.setAttribute("download", `pendaftaran_ashtatic_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showToast("Data pendaftaran berhasil diexport ke CSV!", "success");
    });
  }
}

// Tambah Manual Registrasi oleh Admin
function setupManualAdd() {
  const openBtn = document.getElementById("btnOpenManualAdd");
  const modal = document.getElementById("manualAddModal");
  const closeBtn = document.getElementById("btnCloseManualModal");
  const form = document.getElementById("manualAddForm");

  if (openBtn && modal) {
    openBtn.addEventListener("click", () => {
      const manStatus = document.getElementById("manStatus");
      const manNotes = document.getElementById("manNotes");
      if (manStatus && manNotes && !manNotes.value) {
        manNotes.value = STATUS_NOTE_TEMPLATES[manStatus.value] || "";
      }
      modal.classList.remove("hidden");
      modal.classList.add("flex");
    });
  }

  const manStatus = document.getElementById("manStatus");
  const manNotes = document.getElementById("manNotes");
  if (manStatus && manNotes) {
    manStatus.addEventListener("change", () => {
      manNotes.value = STATUS_NOTE_TEMPLATES[manStatus.value] || "";
    });
  }

  if (closeBtn && modal) {
    closeBtn.addEventListener("click", () => {
      modal.classList.add("hidden");
      modal.classList.remove("flex");
    });
  }

  if (form) {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const date = new Date();
      const ticketId = `ASH-${date.getFullYear().toString().slice(-2)}${(date.getMonth() + 1).toString().padStart(2, '0')}-${Math.floor(1000 + Math.random() * 9000)}`;

      const pkg = document.getElementById("manPackage").value;
      let pkgName = "Paket 150 Mbps";
      let pkgPrice = 180000;
      let pkgSpeed = "150 Mbps";

      if (pkg === "100mbps") {
        pkgName = "Paket 100 Mbps";
        pkgPrice = 105000;
        pkgSpeed = "100 Mbps";
      } else if (pkg === "200mbps") {
        pkgName = "Paket 200 Mbps";
        pkgPrice = 205000;
        pkgSpeed = "200 Mbps";
      }

      const selectedStatus = document.getElementById("manStatus").value;
      const subId = `ASH-SUB-${ticketId.replace(/[^0-9]/g, '')}`;

      const newEntry = {
        ticketId: ticketId,
        subscriptionId: subId,
        fullName: document.getElementById("manName").value.trim(),
        phone: document.getElementById("manPhone").value.trim(),
        email: document.getElementById("manEmail").value.trim() || "-",
        packageId: pkg,
        packageName: pkgName,
        packageSpeed: pkgSpeed,
        packagePrice: pkgPrice,
        address: document.getElementById("manAddress").value.trim(),
        status: selectedStatus,
        statusLabel: getStatusText(selectedStatus),
        technician: document.getElementById("manTechnician").value.trim(),
        adminNotes: document.getElementById("manNotes").value.trim(),
        createdAt: new Date().toISOString(),
        createdAtReadable: new Date().toLocaleDateString('id-ID', {
          weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit'
        })
      };

      const submitBtn = form.querySelector("button[type='submit']");
      const origText = submitBtn ? submitBtn.innerHTML : "";
      if (submitBtn) {
        submitBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-1"></i> Menyimpan ke Database...`;
        submitBtn.disabled = true;
      }

      try {
        // Simpan langsung ke Firebase Firestore & Server Node.js
        const res = await submitRegistration(newEntry);

        if (res.success || res.firestore || res.server) {
          adminRegistrations.unshift(newEntry);
          renderMetrics(adminRegistrations);
          renderTable();

          form.reset();
          modal.classList.add("hidden");
          modal.classList.remove("flex");
          showToast(`Registrasi manual ${ticketId} berhasil disimpan ke database!`, "success", 4000);
        } else {
          showToast("Gagal menyimpan ke database. Periksa koneksi internet Anda.", "error");
        }
      } catch (err) {
        console.error("Gagal simpan registrasi manual:", err);
        showToast("Terjadi kendala saat menambahkan registrasi manual.", "error");
      } finally {
        if (submitBtn) {
          submitBtn.innerHTML = origText;
          submitBtn.disabled = false;
        }
      }
    });
  }
}

// ========================================================
// MANAJEMEN PENGGUNA & PERANGKAT WIFI PELANGGAN OLEH ADMIN
// ========================================================
function setupAdminWifiModalEvents() {
  const btnOpenGlobal = document.getElementById("btnOpenGlobalWifiModal");
  const modal = document.getElementById("adminWifiModal");
  const btnClose = document.getElementById("btnCloseAdminWifiModal");
  const btnCancel = document.getElementById("btnCancelAdminWifi");
  const selectCustomer = document.getElementById("selectWifiCustomer");
  const formAdd = document.getElementById("formAddWifiDevice");
  const btnPullLive = document.getElementById("btnPullPcLiveWifi");
  const btnToggleCloudSync = document.getElementById("btnToggleCloudWifiSync");
  const btnSave = document.getElementById("btnSaveAdminWifiDevices");

  if (btnOpenGlobal) {
    btnOpenGlobal.addEventListener("click", () => {
      if (adminRegistrations.length === 0) {
        showToast("Belum ada data pelanggan untuk dikelola.", "warning");
        return;
      }
      openAdminWifiModal(adminRegistrations[0].ticketId);
    });
  }

  const closeModal = () => {
    if (modal) {
      modal.classList.add("hidden");
      modal.classList.remove("flex");
    }
  };

  if (btnClose) btnClose.addEventListener("click", closeModal);
  if (btnCancel) btnCancel.addEventListener("click", closeModal);

  // Ganti Pelanggan Terpilih
  if (selectCustomer) {
    selectCustomer.addEventListener("change", (e) => {
      const ticket = e.target.value;
      if (ticket) loadCustomerWifiData(ticket);
    });
  }

  // Tarik Scan WiFi Real-Time dari Server PC Lokal
  if (btnPullLive) {
    btnPullLive.addEventListener("click", async () => {
      if (!activeAdminWifiTicket) {
        showToast("Pilih pelanggan terlebih dahulu.", "warning");
        return;
      }
      const orig = btnPullLive.innerHTML;
      btnPullLive.disabled = true;
      btnPullLive.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Memindai...`;
      try {
        const scan = await fetchLiveNetworkDevices(true);
        if (!scan.supported) {
          showToast("Pemindai jaringan lokal hanya tersedia saat membuka Admin lewat server PC lokal (localhost:3000).", "warning", 4500);
          return;
        }
        const prevMap = new Map();
        activeAdminWifiDevices.forEach(d => {
          if (d?.mac) prevMap.set(String(d.mac).toUpperCase(), d);
        });
        activeAdminWifiDevices = (scan.devices || []).map(d => {
          const prev = prevMap.get(String(d.mac || "").toUpperCase());
          const blocked = Boolean(prev && (prev.status === "Diblokir" || prev.blocked));
          return {
            ...d,
            status: blocked ? "Diblokir" : "Aktif",
            blocked,
            isLiveDetected: true
          };
        });
        renderAdminDevicesTable();
        showToast(`Berhasil mendeteksi ${activeAdminWifiDevices.length} perangkat nyata dari WiFi PC! Klik Simpan untuk sinkron.`, "success", 4000);
      } finally {
        btnPullLive.disabled = false;
        btnPullLive.innerHTML = orig;
      }
    });
  }

  // Aktifkan / Matikan Auto-Sync Real-Time PC Lokal -> Cloud Firestore (Netlify Live)
  if (btnToggleCloudSync) {
    btnToggleCloudSync.addEventListener("click", async () => {
      if (!activeAdminWifiTicket) {
        showToast("Pilih pelanggan terlebih dahulu.", "warning");
        return;
      }
      const token = await getAdminAuthToken();
      const item = adminRegistrations.find(d => d.ticketId === activeAdminWifiTicket);
      const subId = item?.subscriptionId || `ASH-SUB-${String(activeAdminWifiTicket).replace(/[^0-9]/g, "")}`;
      const orig = btnToggleCloudSync.innerHTML;
      btnToggleCloudSync.disabled = true;
      btnToggleCloudSync.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Memproses...`;
      try {
        const currentRes = await fetch("/api/wifi/cloud-sync");
        if (!currentRes.ok || !(currentRes.headers.get("content-type") || "").includes("application/json")) {
          showToast("Auto-Sync PC -> Cloud hanya dapat diaktifkan dari server PC lokal (localhost:3000).", "warning", 4500);
          return;
        }
        const currentJson = await currentRes.json();
        const prevCfg = currentJson?.config || {};
        const isCurrentlySameAndEnabled = Boolean(prevCfg.enabled && prevCfg.ticketId === activeAdminWifiTicket);
        const nextEnabled = !isCurrentlySameAndEnabled;

        const saveRes = await fetch("/api/wifi/cloud-sync", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${token}`
          },
          body: JSON.stringify({
            enabled: nextEnabled,
            ticketId: activeAdminWifiTicket,
            subscriptionId: subId,
            syncNow: nextEnabled
          })
        });
        const saveData = await saveRes.json();
        if (saveData.success) {
          await refreshCloudWifiSyncBanner(activeAdminWifiTicket);
          if (nextEnabled) {
            const cnt = saveData.syncResult?.count ?? 0;
            showToast(`Auto-Sync Real-Time aktif untuk ${subId} (${cnt} perangkat terkirim ke Cloud)!`, "success", 4500);
          } else {
            showToast("Auto-Sync Cloud dimatikan.", "info");
          }
        } else {
          showToast(saveData.message || "Gagal memperbarui Auto-Sync.", "error");
        }
      } catch {
        showToast("Auto-Sync PC hanya berjalan saat membuka admin di server lokal.", "warning", 4000);
      } finally {
        btnToggleCloudSync.disabled = false;
        btnToggleCloudSync.innerHTML = orig;
        refreshCloudWifiSyncBanner(activeAdminWifiTicket);
      }
    });
  }

  // Tambah Perangkat Nyata Manual
  if (formAdd) {
    formAdd.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!activeAdminWifiTicket) {
        showToast("Pilih pelanggan terlebih dahulu.", "warning");
        return;
      }

      const name = document.getElementById("devInputName").value.trim();
      const type = document.getElementById("devInputType").value;
      const ip = document.getElementById("devInputIP").value.trim();
      const mac = document.getElementById("devInputMAC").value.trim().toUpperCase();
      const note = document.getElementById("devInputBandwidth").value.trim() || "Terhubung";
      const frequency = document.getElementById("devInputFreq").value;

      if (!ip || !mac) {
        showToast("IP Address dan MAC Address nyata wajib diisi.", "warning");
        return;
      }

      const newDev = {
        id: `dev-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        name,
        type,
        ip,
        mac,
        bandwidth: note,
        frequency,
        status: "Aktif",
        isLiveDetected: true,
        lastSeen: new Date().toISOString()
      };

      activeAdminWifiDevices.push(newDev);
      renderAdminDevicesTable();
      formAdd.reset();
      showToast(`Perangkat "${name}" ditambahkan ke daftar!`, "success");
    });
  }

  // Simpan Daftar Perangkat ke Database Firestore & Server Node.js
  if (btnSave) {
    btnSave.addEventListener("click", async () => {
      if (!activeAdminWifiTicket) {
        showToast("Pilih pelanggan terlebih dahulu.", "warning");
        return;
      }

      const origText = btnSave.innerHTML;
      btnSave.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-1"></i> Menyimpan...`;
      btnSave.disabled = true;

      try {
        const token = await getAdminAuthToken();
        const res = await saveWifiDevices(activeAdminWifiTicket, activeAdminWifiDevices, token);

        if (res.success) {
          // Update data di memori admin
          const item = adminRegistrations.find(d => d.ticketId === activeAdminWifiTicket);
          if (item) item.wifiDevices = activeAdminWifiDevices;

          showToast(`Berhasil menyimpan ${activeAdminWifiDevices.length} daftar pengguna WiFi!`, "success");
          renderTable();
          closeModal();
        } else {
          showToast("Gagal menyimpan data perangkat pengguna WiFi.", "error");
        }
      } catch (err) {
        console.error("Save WiFi devices error:", err);
        showToast("Terjadi kesalahan saat menyimpan perangkat.", "error");
      } finally {
        btnSave.innerHTML = origText;
        btnSave.disabled = false;
      }
    });
  }
}

// Buka Modal Kelola WiFi untuk Tiket Tertentu
function openAdminWifiModal(ticketId) {
  const modal = document.getElementById("adminWifiModal");
  const selectCustomer = document.getElementById("selectWifiCustomer");
  if (!modal || !selectCustomer) return;

  // Isi dropdown pilihan pelanggan
  selectCustomer.innerHTML = adminRegistrations.map(item => {
    const subId = item.subscriptionId || `ASH-SUB-${(item.ticketId || '').replace(/[^0-9]/g, '')}`;
    const devCount = Array.isArray(item.wifiDevices) ? item.wifiDevices.length : 0;
    return `<option value="${item.ticketId}" ${item.ticketId === ticketId ? 'selected' : ''}>${subId} - ${item.fullName} (${devCount} Perangkat)</option>`;
  }).join("");

  const targetTicket = ticketId || (adminRegistrations[0] ? adminRegistrations[0].ticketId : null);
  if (targetTicket) {
    selectCustomer.value = targetTicket;
    loadCustomerWifiData(targetTicket);
  }

  modal.classList.remove("hidden");
  modal.classList.add("flex");
}

// Muat Data WiFi Pelanggan ke Modal
function loadCustomerWifiData(ticketId) {
  activeAdminWifiTicket = ticketId;
  const item = adminRegistrations.find(d => d.ticketId === ticketId);
  if (!item) return;

  const elName = document.getElementById("adminWifiCustName");
  const elSSID = document.getElementById("adminWifiCustSSID");
  const elPass = document.getElementById("adminWifiCustPass");

  if (elName) elName.innerText = item.fullName || "-";
  if (elSSID) elSSID.innerText = item.wifiSSID || "Ashtatic-AirPro";
  if (elPass) elPass.innerText = item.wifiPassword || "ashtatic2026";

  activeAdminWifiDevices = filterOutMockDevices(Array.isArray(item.wifiDevices) ? JSON.parse(JSON.stringify(item.wifiDevices)) : []);
  renderAdminDevicesTable();
  refreshCloudWifiSyncBanner(ticketId);
}

async function refreshCloudWifiSyncBanner(ticketId) {
  const statusEl = document.getElementById("adminWifiCloudSyncStatus");
  const labelEl = document.getElementById("btnToggleCloudWifiSyncLabel");
  if (!statusEl && !labelEl) return;

  try {
    const res = await fetch("/api/wifi/cloud-sync");
    if (!res.ok || !(res.headers.get("content-type") || "").includes("application/json")) {
      if (statusEl) statusEl.innerText = "Mode Hosting Cloud: Auto-Sync otomatis hanya dapat dinyalakan dari server PC lokal (localhost:3000).";
      if (labelEl) labelEl.innerText = "Perlu Server PC Lokal";
      return;
    }
    const data = await res.json();
    const cfg = data?.config || {};
    const isSameEnabled = Boolean(cfg.enabled && cfg.ticketId === String(ticketId || "").toUpperCase());
    if (statusEl) {
      if (isSameEnabled) {
        const t = cfg.lastSyncedAt ? new Date(cfg.lastSyncedAt).toLocaleTimeString("id-ID") : "baru aktif";
        statusEl.innerHTML = `<span class="text-emerald-300 font-bold">Auto-Sync AKTIF</span> untuk akun ini → Cloud (${cfg.lastDeviceCount || 0} perangkat • update ${t}).`;
      } else if (cfg.enabled && cfg.ticketId) {
        statusEl.innerText = `Auto-Sync sedang aktif ke tiket lain (${cfg.ticketId}). Klik tombol di kanan untuk mengalihkan ke akun ini.`;
      } else {
        statusEl.innerText = "Auto-Sync ke Cloud masih nonaktif. Aktifkan agar website Netlify menerima jumlah perangkat real-time setiap 10 detik.";
      }
    }
    if (labelEl) {
      labelEl.innerText = isSameEnabled ? "Matikan Auto-Sync" : "Aktifkan Auto-Sync Akun Ini";
    }
  } catch {
    if (statusEl) statusEl.innerText = "Buka Admin dari server PC lokal untuk mengaktifkan Auto-Sync Real-Time ke Netlify.";
  }
}

// Render Tabel Perangkat di Modal Admin
function renderAdminDevicesTable() {
  const container = document.getElementById("adminDevicesTableBody");
  const countEl = document.getElementById("adminDevCount");
  if (!container) return;

  if (countEl) countEl.innerText = activeAdminWifiDevices.length;

  if (activeAdminWifiDevices.length === 0) {
    container.innerHTML = `
      <div class="p-6 text-center text-xs text-slate-500 italic">
        Belum ada perangkat nyata terdaftar. Klik <strong>Scan Live PC Sekarang</strong> di server lokal atau input perangkat terverifikasi secara manual.
      </div>
    `;
    return;
  }

  let html = "";
  activeAdminWifiDevices.forEach((dev, idx) => {
    const isBlocked = (dev.status === "Diblokir");
    const icon = getAdminDeviceIcon(dev.type);

    html += `
      <div class="p-3 flex items-center justify-between gap-3 text-xs ${isBlocked ? 'bg-red-950/20' : 'hover:bg-slate-900/60'} transition">
        <div class="flex items-center gap-2.5 min-w-0">
          <div class="w-8 h-8 rounded-lg ${isBlocked ? 'bg-red-500/20 text-red-400 border border-red-500/30' : 'bg-cyan-500/20 text-cyan-400 border border-cyan-400/30'} flex items-center justify-center shrink-0">
            <i class="${icon}"></i>
          </div>
          <div class="min-w-0">
            <div class="font-bold text-white truncate flex items-center gap-1.5">
              <span>${dev.name}</span>
              <span class="text-[9px] px-1.5 py-0.2 rounded font-mono font-bold ${isBlocked ? 'bg-red-900 text-red-200' : 'bg-emerald-900 text-emerald-200'}">${dev.status || 'Aktif'}</span>
            </div>
            <div class="text-[11px] text-slate-400 font-mono flex items-center gap-2 mt-0.5">
              <span>${dev.ip || '-'}</span>
              <span>•</span>
              <span>${dev.mac || '-'}</span>
              <span>•</span>
              <span class="text-cyan-400 font-semibold">${dev.bandwidth || '15 Mbps'}</span>
            </div>
          </div>
        </div>

        <div class="flex items-center gap-1.5 shrink-0">
          <button type="button" class="btn-toggle-dev-status p-1.5 rounded-lg text-xs font-semibold ${isBlocked ? 'bg-emerald-950 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-900' : 'bg-amber-950/80 text-amber-300 border border-amber-500/40 hover:bg-amber-900'}" data-index="${idx}" title="${isBlocked ? 'Buka Blokir' : 'Blokir'}">
            <i class="${isBlocked ? 'fa-solid fa-unlock' : 'fa-solid fa-lock'}"></i>
          </button>
          <button type="button" class="btn-delete-dev p-1.5 rounded-lg bg-red-950/60 text-red-400 border border-red-500/30 hover:bg-red-900 text-xs" data-index="${idx}" title="Hapus Perangkat">
            <i class="fa-regular fa-trash-can"></i>
          </button>
        </div>
      </div>
    `;
  });

  container.innerHTML = html;

  // Listener Toggle Status & Hapus
  container.querySelectorAll(".btn-toggle-dev-status").forEach(btn => {
    btn.addEventListener("click", (e) => {
      const idx = parseInt(e.currentTarget.getAttribute("data-index"), 10);
      if (activeAdminWifiDevices[idx]) {
        activeAdminWifiDevices[idx].status = (activeAdminWifiDevices[idx].status === "Diblokir") ? "Aktif" : "Diblokir";
        renderAdminDevicesTable();
      }
    });
  });

  container.querySelectorAll(".btn-delete-dev").forEach(btn => {
    btn.addEventListener("click", (e) => {
      const idx = parseInt(e.currentTarget.getAttribute("data-index"), 10);
      if (activeAdminWifiDevices[idx]) {
        const removed = activeAdminWifiDevices.splice(idx, 1);
        renderAdminDevicesTable();
        showToast(`Perangkat "${removed[0].name}" dihapus dari daftar.`, "info", 1500);
      }
    });
  });
}

function getAdminDeviceIcon(type) {
  switch ((type || "").toLowerCase()) {
    case "laptop": return "fa-solid fa-laptop";
    case "tv": case "smart_tv": return "fa-solid fa-tv";
    case "tablet": return "fa-solid fa-tablet-screen-button";
    case "desktop": case "pc": return "fa-solid fa-desktop";
    case "iot": case "cctv": return "fa-solid fa-microchip";
    case "console": return "fa-solid fa-gamepad";
    default: return "fa-solid fa-mobile-screen";
  }
}

// ========================================================
// PENGELOLAAN LAPORAN GANGGUAN JARINGAN (ADMIN)
// ========================================================

async function applyReportStatusAndWifiSync(reportItem, { status, technician, adminNotes, applyWifiChange, technicianVisitDate = "", technicianVisitSlot = "" }) {
  if (!reportItem) return { success: false };
  const token = await getAdminAuthToken();
  const res = await updateReportStatus(reportItem.reportId, status, technician, adminNotes, token, {
    reportItem,
    applyWifiChange,
    technicianVisitDate,
    technicianVisitSlot
  });
  if (!res.success) return res;

  reportItem.status = status;
  reportItem.technician = technician;
  reportItem.adminNotes = adminNotes;
  reportItem.technicianVisitDate = technicianVisitDate;
  reportItem.technicianVisitSlot = technicianVisitSlot;
  reportItem.updatedAt = new Date().toISOString();

  if (res.wifiUpdated) {
    reportItem.wifiApplied = true;
    reportItem.wifiAppliedAt = reportItem.updatedAt;
    if (res.updatedCustomer) {
      reportItem.appliedWifiSSID = res.updatedCustomer.wifiSSID || reportItem.customSSID || "";
      const targetTid = String(res.updatedCustomer.ticketId || "").toUpperCase();
      const regIdx = adminRegistrations.findIndex(r => String(r.ticketId || "").toUpperCase() === targetTid);
      if (regIdx !== -1) {
        adminRegistrations[regIdx] = {
          ...adminRegistrations[regIdx],
          wifiSSID: res.updatedCustomer.wifiSSID,
          wifiPassword: res.updatedCustomer.wifiPassword,
          wifiConfiguredAt: res.updatedCustomer.wifiConfiguredAt,
          updatedAt: res.updatedCustomer.updatedAt
        };
        renderTable();
        renderMetrics(adminRegistrations);
      }
    }
  }

  renderAdminReportsTable();
  updateReportBadgeCounter();
  return res;
}

function setupAdminReportsEvents() {
  const btnOpenModal = document.getElementById("btnOpenReportsModal");
  const modal = document.getElementById("adminReportsModal");
  const btnClose = document.getElementById("btnCloseReportsModal");
  const btnRefresh = document.getElementById("btnRefreshAdminReports");
  const searchInput = document.getElementById("repSearchInput");
  const filterTabs = document.querySelectorAll(".rep-filter-tab");

  // Buka Modal Laporan
  if (btnOpenModal && modal) {
    btnOpenModal.addEventListener("click", () => {
      modal.classList.remove("hidden");
      modal.classList.add("flex");
      loadAdminReports();
    });
  }

  // Tutup Modal Laporan
  if (btnClose && modal) {
    btnClose.addEventListener("click", () => {
      modal.classList.add("hidden");
      modal.classList.remove("flex");
    });
  }

  // Refresh Laporan
  if (btnRefresh) {
    btnRefresh.addEventListener("click", () => {
      loadAdminReports();
      showToast("Data laporan gangguan disegarkan.", "info", 1500);
    });
  }

  // Filter Tabs Laporan
  filterTabs.forEach(tab => {
    tab.addEventListener("click", () => {
      filterTabs.forEach(t => {
        t.className = "rep-filter-tab px-3 py-1.5 rounded-lg text-slate-400 hover:text-white whitespace-nowrap transition";
      });
      tab.className = "rep-filter-tab px-3 py-1.5 rounded-lg bg-rose-500 text-black font-bold whitespace-nowrap transition";
      currentReportFilter = tab.getAttribute("data-rep-filter") || "all";
      renderAdminReportsTable();
    });
  });

  // Search Laporan
  if (searchInput) {
    searchInput.addEventListener("input", (e) => {
      currentReportSearch = e.target.value.toLowerCase().trim();
      renderAdminReportsTable();
    });
  }

  // Sub-modal Edit Status Laporan
  const editModal = document.getElementById("editReportStatusModal");
  const btnCloseEdit = document.getElementById("btnCloseEditReportModal");
  const btnCancelEdit = document.getElementById("btnCancelEditReport");
  const editForm = document.getElementById("editReportForm");
  const editStatusSel = document.getElementById("editRepStatus");
  const editApplyWifiChk = document.getElementById("editRepApplyWifiCheckbox");
  const editWifiBox = document.getElementById("editRepWifiRequestBox");

  if (btnCloseEdit && editModal) {
    btnCloseEdit.onclick = () => editModal.classList.add("hidden");
  }
  if (btnCancelEdit && editModal) {
    btnCancelEdit.onclick = () => editModal.classList.add("hidden");
  }
  if (editStatusSel && editApplyWifiChk) {
    editStatusSel.addEventListener("change", () => {
      if (
        editStatusSel.value === "selesai" &&
        selectedReportForModal &&
        (selectedReportForModal.customSSID || selectedReportForModal.customPassword) &&
        !selectedReportForModal.wifiApplied
      ) {
        editApplyWifiChk.checked = true;
      }
    });
  }

  if (editForm) {
    editForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!selectedReportForModal) return;

      const status = document.getElementById("editRepStatus").value;
      const technician = document.getElementById("editRepTechnician").value.trim();
      const adminNotes = document.getElementById("editRepNotes").value.trim();
      const technicianVisitDate = document.getElementById("editRepVisitDate")?.value?.trim() || "";
      const technicianVisitSlot = document.getElementById("editRepVisitSlot")?.value?.trim() || "";
      const applyWifiChange = Boolean(
        editWifiBox &&
        !editWifiBox.classList.contains("hidden") &&
        editApplyWifiChk &&
        editApplyWifiChk.checked
      );

      const submitBtn = editForm.querySelector("button[type='submit']");
      const origText = submitBtn.innerHTML;
      submitBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-1"></i> Menyimpan...`;
      submitBtn.disabled = true;

      try {
        const res = await applyReportStatusAndWifiSync(selectedReportForModal, {
          status,
          technician,
          adminNotes,
          applyWifiChange,
          technicianVisitDate,
          technicianVisitSlot
        });
        if (res.success) {
          editModal.classList.add("hidden");
          showToast(
            res.wifiUpdated
              ? `Disetujui! Nama & sandi WiFi baru otomatis tampil di profil ${selectedReportForModal.customerName}.`
              : `Status laporan ${selectedReportForModal.reportId} diperbarui!`,
            "success"
          );
        } else {
          showToast(res.message || "Gagal memperbarui status laporan.", "error");
        }
      } catch (err) {
        console.error("Gagal simpan status laporan:", err);
        showToast("Terjadi kendala saat update status laporan.", "error");
      } finally {
        submitBtn.innerHTML = origText;
        submitBtn.disabled = false;
      }
    });
  }
}

// Muat Semua Laporan Gangguan dari Firebase / Server
async function loadAdminReports() {
  const token = await getAdminAuthToken();
  try {
    const res = await getAdminNetworkReports(token);
    if (res.success && Array.isArray(res.data)) {
      adminNetworkReports = res.data;
      updateReportBadgeCounter();
      renderAdminReportsTable();
    }
  } catch (err) {
    console.warn("Gagal load admin reports:", err);
  }
}

// Update Badge Counter di Header Navbar
function updateReportBadgeCounter() {
  const badge = document.getElementById("adminReportBadgeCount");
  const totalCountElem = document.getElementById("modalReportTotalCount");

  const waitingCount = adminNetworkReports.filter(r => r.status === "menunggu").length;

  if (badge) {
    if (waitingCount > 0) {
      badge.innerText = waitingCount;
      badge.classList.remove("hidden");
    } else {
      badge.classList.add("hidden");
    }
  }

  if (totalCountElem) {
    totalCountElem.innerText = `${adminNetworkReports.length} Laporan`;
  }

  const avgRatingEl = document.getElementById("modalReportAvgRating");
  if (avgRatingEl) {
    const rated = adminNetworkReports.filter(r => Number(r.customerRating || 0) >= 1);
    if (rated.length === 0) {
      avgRatingEl.innerText = "★ Belum ada rating";
    } else {
      const avg = (rated.reduce((sum, r) => sum + Number(r.customerRating || 0), 0) / rated.length).toFixed(1);
      avgRatingEl.innerText = `★ ${avg}/5 (${rated.length} ulasan)`;
    }
  }
}

// Render Tabel Laporan Gangguan
function renderAdminReportsTable() {
  const tbody = document.getElementById("adminReportsTableBody");
  const emptyState = document.getElementById("adminReportsEmpty");
  if (!tbody) return;

  let filtered = adminNetworkReports;

  // Filter Kategori Status
  if (currentReportFilter !== "all") {
    filtered = filtered.filter(r => r.status === currentReportFilter);
  }

  // Filter Pencarian
  if (currentReportSearch) {
    filtered = filtered.filter(r => {
      const repId = (r.reportId || "").toLowerCase();
      const subId = (r.subscriptionId || "").toLowerCase();
      const name = (r.customerName || "").toLowerCase();
      const ph = (r.phone || "").toLowerCase();
      const cat = (r.categoryLabel || r.category || "").toLowerCase();
      return repId.includes(currentReportSearch) || 
             subId.includes(currentReportSearch) || 
             name.includes(currentReportSearch) || 
             ph.includes(currentReportSearch) || 
             cat.includes(currentReportSearch);
    });
  }

  if (filtered.length === 0) {
    tbody.innerHTML = "";
    if (emptyState) emptyState.classList.remove("hidden");
    return;
  }

  if (emptyState) emptyState.classList.add("hidden");

  let html = "";
  filtered.forEach(item => {
    // Badge Status
    let statusBadge = "";
    if (item.status === "selesai") {
      statusBadge = `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-950/90 text-emerald-300 border border-emerald-400/50 flex items-center gap-1 w-fit"><i class="fa-solid fa-circle-check"></i> Selesai</span>`;
    } else if (item.status === "proses") {
      statusBadge = `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-950/90 text-cyan-300 border border-cyan-400/50 flex items-center gap-1 w-fit"><i class="fa-solid fa-screwdriver-wrench"></i> Ditangani</span>`;
    } else {
      statusBadge = `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-950/90 text-amber-300 border border-amber-400/50 flex items-center gap-1 w-fit"><i class="fa-solid fa-clock"></i> Menunggu</span>`;
    }

    // Urgency Badge
    let urgBadge = "";
    if (item.urgency === "mendesak") {
      urgBadge = `<span class="text-[10px] text-rose-400 font-bold bg-rose-950/60 border border-rose-500/30 px-1.5 py-0.2 rounded">🔴 Mendesak</span>`;
    } else if (item.urgency === "sedang") {
      urgBadge = `<span class="text-[10px] text-amber-300 font-bold bg-amber-950/60 border border-amber-500/30 px-1.5 py-0.2 rounded">🟡 Sedang</span>`;
    } else {
      urgBadge = `<span class="text-[10px] text-emerald-300 font-bold bg-emerald-950/60 border border-emerald-500/30 px-1.5 py-0.2 rounded">🟢 Standar</span>`;
    }

    const cleanPhone = (item.phone || "").replace(/[^0-9]/g, "");
    const waPhone = cleanPhone.startsWith("0") ? "62" + cleanPhone.slice(1) : cleanPhone;
    const waText = encodeURIComponent(
      `Halo Bapak/Ibu ${item.customerName},\n` +
      `Kami dari Tim Support Ashtatic Internet Solution menindaklanjuti laporan kendala #${item.reportId}.\n` +
      `Kategori: ${item.categoryLabel || item.category}\n` +
      `Status: ${item.status === 'proses' ? 'Sedang kami tangani' : item.status === 'selesai' ? 'Sudah normal & selesai' : 'Akan segera ditangani'}.\n` +
      `Apakah saat ini kendala sudah membaik?`
    );

    const dateStr = item.createdAt ? new Date(item.createdAt).toLocaleDateString("id-ID", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "-";

    const custMatch = adminRegistrations.find(c =>
      String(c.subscriptionId || "").toUpperCase() === String(item.subscriptionId || "").toUpperCase() ||
      String(c.ticketId || "").toUpperCase() === String(item.subscriptionId || "").toUpperCase()
    );
    const repRouteUrl = buildTechnicianMapsRouteUrl(custMatch?.coordinates || item.coordinates, custMatch?.address || item.address);

    html += `
      <tr class="hover:bg-slate-900/50 transition">
        <td class="px-3.5 py-3 whitespace-nowrap font-mono font-bold text-rose-300">
          <div>${item.reportId}</div>
          <span class="text-[10px] text-slate-500 font-normal">${dateStr}</span>
        </td>
        <td class="px-3.5 py-3">
          <div class="font-bold text-white text-xs">${item.customerName}</div>
          <div class="text-[11px] font-mono text-cyan-300">${item.subscriptionId}</div>
          <div class="flex flex-wrap items-center gap-1.5 mt-0.5">
            <a href="https://wa.me/${waPhone}?text=${waText}" target="_blank" class="text-[10px] text-emerald-400 hover:underline flex items-center gap-1">
              <i class="fa-brands fa-whatsapp"></i> ${item.phone}
            </a>
            ${repRouteUrl ? `<a href="${repRouteUrl}" target="_blank" rel="noopener noreferrer" class="text-[10px] text-cyan-300 hover:underline flex items-center gap-1"><i class="fa-solid fa-diamond-turn-right"></i> Rute</a>` : ""}
          </div>
        </td>
        <td class="px-3.5 py-3">
          <div class="font-semibold text-white text-xs">${item.categoryLabel || item.category}</div>
          <div class="mt-1">${urgBadge}</div>
        </td>
        <td class="px-3.5 py-3 max-w-xs">
          <p class="text-slate-300 text-xs italic line-clamp-2">"${item.description || '-'}"</p>
          ${item.customSSID || item.customPassword ? `
            <div class="text-[10px] font-mono text-purple-300 mt-1 bg-purple-950/40 p-1.5 rounded border border-purple-500/30 space-y-0.5">
              <div>WiFi Baru: <strong>${item.customSSID || "(Tetap)"}</strong> / Sandi: <strong>${item.customPassword || "(Tetap)"}</strong></div>
              ${item.wifiApplied ? `<div class="text-emerald-300 font-sans font-bold"><i class="fa-solid fa-check-double mr-1"></i>Sudah diterapkan ke profil pelanggan</div>` : ""}
            </div>
          ` : ''}
        </td>
        <td class="px-3.5 py-3 whitespace-nowrap">
          ${statusBadge}
          <div class="text-[11px] text-slate-400 mt-1">
            <i class="fa-solid fa-user-gear text-[10px] text-slate-500"></i> ${item.technician || 'Belum ditugaskan'}
          </div>
          ${item.technicianVisitDate ? `<div class="text-[10px] text-amber-300 font-semibold mt-0.5"><i class="fa-regular fa-calendar-check mr-1"></i>${item.technicianVisitDate}${item.technicianVisitSlot ? ` (${item.technicianVisitSlot})` : ""}</div>` : ""}
          ${item.customerRating ? `
            <div class="mt-1 px-1.5 py-0.5 rounded bg-amber-950/60 border border-amber-500/30 text-amber-300 text-[10px] font-bold max-w-[180px] whitespace-normal">
              ${"★".repeat(Number(item.customerRating))}${"☆".repeat(5 - Number(item.customerRating))} ${item.customerFeedback ? `<span class="text-slate-300 font-normal italic">- "${item.customerFeedback}"</span>` : ""}
            </div>
          ` : ""}
        </td>
        <td class="px-3.5 py-3 whitespace-nowrap text-right">
          <div class="flex items-center justify-end gap-1.5">
            ${(item.customSSID || item.customPassword) && item.status !== "selesai" ? `
              <button type="button" class="btn-approve-wifi-rep p-1.5 px-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black" data-id="${item.reportId}" title="Setujui & Terapkan WiFi Baru ke Profil Pelanggan">
                <i class="fa-solid fa-check mr-1"></i>Setujui WiFi
              </button>
            ` : ""}
            <button type="button" class="btn-edit-rep-status p-1.5 px-2 rounded-lg bg-cyan-950/60 hover:bg-cyan-900 border border-cyan-500/40 text-cyan-300 text-xs font-semibold" data-id="${item.reportId}" title="Ubah Status & Teknisi">
              <i class="fa-solid fa-pen-to-square"></i> Status
            </button>
            <a href="https://wa.me/${waPhone}?text=${waText}" target="_blank" class="p-1.5 px-2 rounded-lg bg-emerald-950/60 hover:bg-emerald-900 border border-emerald-500/40 text-emerald-400 text-xs" title="Chat WhatsApp Pelanggan">
              <i class="fa-brands fa-whatsapp"></i>
            </a>
            <button type="button" class="btn-delete-rep p-1.5 px-2 rounded-lg bg-red-950/40 hover:bg-red-900 border border-red-500/30 text-red-400 text-xs" data-id="${item.reportId}" title="Hapus Laporan">
              <i class="fa-regular fa-trash-can"></i>
            </button>
          </div>
        </td>
      </tr>
    `;
  });

  tbody.innerHTML = html;

  // Pasang Listener Setujui WiFi Baru (1-Klik)
  tbody.querySelectorAll(".btn-approve-wifi-rep").forEach(btn => {
    btn.addEventListener("click", async () => {
      const repId = btn.getAttribute("data-id");
      const item = adminNetworkReports.find(r => r.reportId === repId);
      if (!item) return;

      const ssidPreview = item.customSSID ? `Nama WiFi: "${item.customSSID}"` : "Nama WiFi tetap";
      const passPreview = item.customPassword ? `Sandi: "${item.customPassword}"` : "Sandi tetap";
      const confirmed = await showCustomConfirm(
        "Setujui Perubahan WiFi?",
        `Setujui permintaan ${item.customerName} (${ssidPreview}, ${passPreview}) dan terapkan ke profil & Atur WiFi pelanggan sekarang?`,
        "Ya, Setujui & Terapkan",
        "Batal"
      );
      if (!confirmed) return;

      const origHtml = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i>`;
      try {
        const res = await applyReportStatusAndWifiSync(item, {
          status: "selesai",
          technician: item.technician || "Admin / Tim WiFi",
          adminNotes: item.adminNotes || "Permintaan ganti Nama/Sandi WiFi disetujui dan telah diterapkan ke profil akun Anda.",
          applyWifiChange: true
        });
        if (res.success) {
          showToast(
            res.wifiUpdated
              ? `Disetujui! WiFi baru ${item.customerName} sudah berubah di profil & Atur WiFi.`
              : `Status laporan ${item.reportId} ditandai selesai!`,
            res.wifiUpdated ? "success" : "info"
          );
        } else {
          showToast(res.message || "Gagal menyetujui perubahan WiFi.", "error");
        }
      } catch (err) {
        console.error("Gagal menyetujui WiFi laporan:", err);
        showToast("Terjadi kendala saat menyetujui perubahan WiFi.", "error");
      } finally {
        btn.disabled = false;
        btn.innerHTML = origHtml;
      }
    });
  });

  // Pasang Listener Ubah Status
  tbody.querySelectorAll(".btn-edit-rep-status").forEach(btn => {
    btn.addEventListener("click", () => {
      const repId = btn.getAttribute("data-id");
      const item = adminNetworkReports.find(r => r.reportId === repId);
      if (item) showEditReportModal(item);
    });
  });

  // Pasang Listener Hapus Laporan
  tbody.querySelectorAll(".btn-delete-rep").forEach(btn => {
    btn.addEventListener("click", async () => {
      const repId = btn.getAttribute("data-id");
      const confirmed = await showCustomConfirm(
        "Hapus Tiket Laporan?",
        `Apakah Anda yakin ingin menghapus tiket laporan "${repId}" secara permanen?`,
        "Ya, Hapus",
        "Batal"
      );
      if (!confirmed) return;

      const token = await getAdminAuthToken();
      const res = await deleteReportPermanently(repId, token);
      if (res.success) {
        adminNetworkReports = adminNetworkReports.filter(r => r.reportId !== repId);
        renderAdminReportsTable();
        updateReportBadgeCounter();
        showToast(`Laporan ${repId} berhasil dihapus.`, "success");
      } else {
        showToast("Gagal menghapus laporan.", "error");
      }
    });
  });
}

// Buka Modal Edit Status Laporan
function showEditReportModal(item) {
  selectedReportForModal = item;
  const editModal = document.getElementById("editReportStatusModal");
  if (!editModal) return;

  document.getElementById("editRepModalId").innerText = item.reportId;
  document.getElementById("editRepStatus").value = item.status || "menunggu";
  document.getElementById("editRepTechnician").value = item.technician || "";
  document.getElementById("editRepNotes").value = item.adminNotes || "";
  const repVisitDate = document.getElementById("editRepVisitDate");
  const repVisitSlot = document.getElementById("editRepVisitSlot");
  if (repVisitDate) repVisitDate.value = item.technicianVisitDate || "";
  if (repVisitSlot) repVisitSlot.value = item.technicianVisitSlot || "";

  const wifiBox = document.getElementById("editRepWifiRequestBox");
  const reqSSIDEl = document.getElementById("editRepReqSSID");
  const reqPassEl = document.getElementById("editRepReqPass");
  const applyChk = document.getElementById("editRepApplyWifiCheckbox");
  const hasWifiReq = Boolean(item.customSSID || item.customPassword || item.category === "ganti_wifi");

  if (wifiBox) {
    if (hasWifiReq && (item.customSSID || item.customPassword)) {
      wifiBox.classList.remove("hidden");
      if (reqSSIDEl) reqSSIDEl.innerText = item.customSSID || "(Tetap seperti sekarang)";
      if (reqPassEl) reqPassEl.innerText = item.customPassword || "(Tetap seperti sekarang)";
      if (applyChk) applyChk.checked = Boolean(item.status === "selesai" && !item.wifiApplied);
    } else {
      wifiBox.classList.add("hidden");
      if (applyChk) applyChk.checked = false;
    }
  }

  editModal.classList.remove("hidden");
  editModal.classList.add("flex");
}

// ========================================================
// ADMIN: REKAP KEUANGAN BULANAN, PENGINGAT EMAIL, ISOLIR & QRIS
// ========================================================
let adminPaymentsList = [];
let adminPaySearchQuery = "";
let adminFinanceMonth = "";
let adminFinanceView = "customers";
let adminPayStatusFilter = "all";

const FINANCE_MONTH_NAMES = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember"
];
const BILLING_START_MONTH = "2027-03";

function getDefaultFinanceMonth() {
  const now = new Date();
  const currYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  return currYm < BILLING_START_MONTH ? BILLING_START_MONTH : currYm;
}

function formatMonthLabel(ym) {
  const parts = String(ym || "").split("-");
  if (parts.length !== 2) return ym || "-";
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  if (isNaN(y) || isNaN(m) || m < 1 || m > 12) return ym;
  return `${FINANCE_MONTH_NAMES[m - 1]} ${y}`;
}

function normalizePhoneMatch(phone) {
  let digits = String(phone || "").replace(/[^0-9]/g, "");
  if (digits.startsWith("62")) digits = "0" + digits.slice(2);
  else if (digits.startsWith("8")) digits = "0" + digits;
  return digits;
}

function buildMonthlyFinanceRows(monthKey) {
  const cleanMonthKey = String(monthKey || getDefaultFinanceMonth()).trim();
  // Penagihan resmi baru dimulai pada Maret 2027; bulan sebelumnya tidak memunculkan tagihan
  if (!cleanMonthKey || cleanMonthKey < BILLING_START_MONTH) {
    return [];
  }

  const activeCusts = adminRegistrations.filter(r => {
    const st = String(r.status || "").toLowerCase();
    return st === "selesai" || st === "aktif";
  });

  const parts = cleanMonthKey.split("-");
  const yr = parseInt(parts[0], 10) || 2027;
  const mo = (parseInt(parts[1], 10) || 3) - 1;
  const now = new Date();
  const lateInfo = calculateDailyLateFee(yr, mo, now);
  const isMonthPastDue = lateInfo.isLate;
  const isBillingLive = cleanMonthKey >= BILLING_START_MONTH && now.getTime() >= new Date(2027, 2, 1).getTime();

  return activeCusts.map(cust => {
    const tId = String(cust.ticketId || "").toUpperCase();
    const sId = String(cust.subscriptionId || `ASH-SUB-${tId.replace(/[^0-9]/g, "")}`).toUpperCase();
    const ph = normalizePhoneMatch(cust.phone);

    const monthTxs = adminPaymentsList.filter(p => {
      const covered = Array.isArray(p.coveredBillingMonths) && p.coveredBillingMonths.includes(monthKey);
      if (!covered && String(p.billingMonth || "") !== monthKey) return false;
      const pT = String(p.ticketId || "").toUpperCase();
      const pS = String(p.subscriptionId || "").toUpperCase();
      const pPh = normalizePhoneMatch(p.phone);
      return (tId && pT === tId) || (sId && pS === sId) || (ph.length >= 8 && pPh === ph);
    });

    const paidTx = monthTxs.find(t => {
      const st = String(t.status || "").toLowerCase();
      return st === "paid" || st === "lunas" || st === "settlement" || st === "completed";
    });
    const pendingTx = monthTxs.find(t => String(t.status || "").toLowerCase() === "pending");

    const coveredList = paidTx && Array.isArray(paidTx.coveredBillingMonths) && paidTx.coveredBillingMonths.length > 0
      ? paidTx.coveredBillingMonths
      : (paidTx?.billingMonth ? [String(paidTx.billingMonth)] : []);
    const bundleIdx = paidTx ? coveredList.indexOf(monthKey) : -1;
    const isBundleMonth = Boolean(paidTx && coveredList.length > 1);
    const paidMonthsCount = paidTx ? Math.max(1, Number(paidTx.paidMonthsCount || 1)) : 1;
    const isFreePromoMonth = Boolean(isBundleMonth && bundleIdx >= paidMonthsCount);
    const isPrepaidSubsequentMonth = Boolean(isBundleMonth && bundleIdx > 0 && bundleIdx < paidMonthsCount);

    const isPaid = Boolean(paidTx);
    const baseAmount = isFreePromoMonth ? 0 : (Number(cust.basePackagePrice || cust.packagePrice) || 180000);
    const nf = getNetflixChargeForMonth(cust, monthKey);
    const ex = getExtraAddonChargeForMonth(cust, monthKey);
    const netflixAmount = isFreePromoMonth || isPrepaidSubsequentMonth
      ? 0
      : isPaid
        ? Number(paidTx.netflixAmount ?? nf.netflixAmount ?? 0)
        : Number(nf.netflixAmount || 0);
    const extraAddonAmount = isFreePromoMonth || isPrepaidSubsequentMonth
      ? 0
      : isPaid
        ? Number(paidTx.extraAddonAmount ?? ex.extraAddonAmount ?? 0)
        : Number(ex.extraAddonAmount || 0);
    const lateFee = isFreePromoMonth || isPrepaidSubsequentMonth
      ? 0
      : isPaid
        ? Number(paidTx.lateFee || 0)
        : lateInfo.lateFee;
    const revenueAmount = isFreePromoMonth || isPrepaidSubsequentMonth
      ? 0
      : isPaid
        ? Number(paidTx.amount || (baseAmount + netflixAmount + extraAddonAmount + lateFee))
        : 0;
    const totalAmount = isFreePromoMonth || isPrepaidSubsequentMonth
      ? 0
      : isPaid
        ? revenueAmount
        : (baseAmount + netflixAmount + extraAddonAmount + lateFee);

    const isAutoIsolatedPast27 = Boolean(!isPaid && isBillingLive && lateInfo.shouldAutoIsolate);

    return {
      customer: cust,
      ticketId: tId,
      subscriptionId: sId,
      fullName: cust.fullName || "-",
      phone: cust.phone || "-",
      email: cust.email || "",
      packageName: cust.packageName || "Paket Wifi AirPro",
      packageSpeed: cust.packageSpeed || "150 Mbps",
      billingMonth: monthKey,
      monthLabel: formatMonthLabel(monthKey),
      dueDateReadable: `${DUE_DAY_OF_MONTH} ${formatMonthLabel(monthKey)}`,
      baseAmount,
      netflixAmount,
      netflixLabel: isFreePromoMonth ? "" : (isPaid ? (paidTx.netflixLabel || nf.netflixLabel || "") : (nf.netflixLabel || "")),
      extraAddonAmount,
      extraAddonLabel: isFreePromoMonth ? "" : (isPaid ? (paidTx.extraAddonLabel || ex.extraAddonLabel || "") : (ex.extraAddonLabel || "")),
      lateFee,
      revenueAmount,
      totalAmount,
      isPaid,
      isBundleMonth,
      isFreePromoMonth,
      isPrepaidSubsequentMonth,
      isLateFeeCapped: Boolean(!isPaid && lateInfo.isLateFeeCapped),
      isAutoIsolatedPast27,
      promoBundleLabel: paidTx?.promoBundleLabel || "",
      bundleOriginMonth: paidTx?.billingMonth || "",
      isLate: isPaid ? lateFee > 0 : isMonthPastDue,
      isBillingLive,
      hasPending: Boolean(pendingTx),
      isolated: Boolean(cust.isolated || isAutoIsolatedPast27),
      paidTx: paidTx || null
    };
  });
}

async function loadAdminPayments() {
  const token = await getAdminAuthToken();
  try {
    adminPaymentsList = await getAdminPayments(token);
    updateAdminPaymentsBadge();
    renderAdminFinanceDashboard();
    renderAdminPaymentsTable();
  } catch (err) {
    console.warn("Gagal memuat transaksi admin:", err);
  }
}

function updateAdminPaymentsBadge() {
  const badge = document.getElementById("adminPaymentBadgeCount");
  if (!badge) return;
  const paidCount = adminPaymentsList.filter(p => String(p.billingMonth || "") >= BILLING_START_MONTH && String(p.status || "").toLowerCase() === "paid").length;
  if (paidCount > 0) {
    badge.innerText = paidCount;
    badge.classList.remove("hidden");
  } else {
    badge.classList.add("hidden");
  }
}

function setupAdminPaymentsEvents() {
  const btnOpen = document.getElementById("btnOpenPaymentsModal");
  const btnClose = document.getElementById("btnCloseAdminPaymentsModal");
  const modal = document.getElementById("adminPaymentsModal");
  const btnRefresh = document.getElementById("btnRefreshAdminPayments");
  const searchInput = document.getElementById("adminPaySearch");
  const monthInput = document.getElementById("adminFinanceMonth");
  const statusSelect = document.getElementById("adminPayStatusFilter");
  const btnExport = document.getElementById("btnExportFinanceCsv");
  const btnBulkEmail = document.getElementById("btnBulkEmailReminder");
  const viewTabs = document.querySelectorAll(".fin-view-tab");

  if (!adminFinanceMonth || adminFinanceMonth < BILLING_START_MONTH) adminFinanceMonth = getDefaultFinanceMonth();
  if (monthInput) {
    monthInput.min = BILLING_START_MONTH;
    monthInput.value = adminFinanceMonth;
    monthInput.addEventListener("change", (e) => {
      let chosen = e.target.value || getDefaultFinanceMonth();
      if (chosen < BILLING_START_MONTH) {
        chosen = BILLING_START_MONTH;
        e.target.value = BILLING_START_MONTH;
        showToast("Tagihan resmi baru dimulai pada bulan Maret 2027.", "info", 3500);
      }
      adminFinanceMonth = chosen;
      renderAdminFinanceDashboard();
      renderAdminPaymentsTable();
    });
  }

  if (statusSelect) {
    statusSelect.addEventListener("change", (e) => {
      adminPayStatusFilter = e.target.value || "all";
      renderAdminFinanceDashboard();
      renderAdminPaymentsTable();
    });
  }

  viewTabs.forEach(tab => {
    tab.addEventListener("click", () => {
      adminFinanceView = tab.getAttribute("data-fin-view") || "customers";
      viewTabs.forEach(t => {
        const active = t.getAttribute("data-fin-view") === adminFinanceView;
        t.className = active
          ? "fin-view-tab px-3 py-1.5 rounded-xl bg-emerald-500 text-slate-950 font-black transition"
          : "fin-view-tab px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 hover:text-white font-bold transition";
      });
      document.getElementById("adminFinanceCustomersPane")?.classList.toggle("hidden", adminFinanceView !== "customers");
      document.getElementById("adminFinanceTransactionsPane")?.classList.toggle("hidden", adminFinanceView !== "transactions");
    });
  });

  if (btnOpen && modal) {
    btnOpen.addEventListener("click", () => {
      modal.classList.remove("hidden");
      modal.classList.add("flex");
      loadAdminPayments();
    });
  }

  if (btnClose && modal) {
    btnClose.addEventListener("click", () => {
      modal.classList.add("hidden");
      modal.classList.remove("flex");
    });
  }

  if (btnRefresh) {
    btnRefresh.addEventListener("click", () => loadAdminPayments());
  }

  if (searchInput) {
    searchInput.addEventListener("input", (e) => {
      adminPaySearchQuery = (e.target.value || "").trim().toLowerCase();
      renderAdminFinanceDashboard();
      renderAdminPaymentsTable();
    });
  }

  if (btnExport) {
    btnExport.addEventListener("click", () => {
      const monthKey = adminFinanceMonth || getDefaultFinanceMonth();
      const rows = buildMonthlyFinanceRows(monthKey);
      if (rows.length === 0 && adminPaymentsList.length === 0) {
        showToast("Belum ada data keuangan untuk diexport.", "warning");
        return;
      }

      const header = [
        "ID Langganan",
        "No Tiket",
        "Nama Pelanggan",
        "No HP",
        "Email",
        "Paket",
        "Periode",
        "Tagihan Pokok (Rp)",
        "Denda Tgl 15 (Rp)",
        "Total Tagihan (Rp)",
        "Status Pembayaran",
        "Status Layanan",
        "Tanggal Lunas",
        "ID Referensi QRIS"
      ];

      const csvLines = [header.join(",")];
      rows.forEach(r => {
        const line = [
          r.subscriptionId,
          r.ticketId,
          r.fullName,
          r.phone,
          r.email || "-",
          `${r.packageName} (${r.packageSpeed})`,
          r.monthLabel,
          r.baseAmount,
          r.lateFee,
          r.totalAmount,
          r.isFreePromoMonth
            ? "LUNAS (GRATIS PROMO - NON PENDAPATAN)"
            : r.isPrepaidSubsequentMonth
              ? `LUNAS (BAYAR SEKALIGUS ${r.bundleOriginMonth})`
              : r.isPaid ? "LUNAS" : (r.hasPending ? "Menunggu QRIS" : "Belum Bayar"),
          r.isolated ? "Terisolir Sementara" : "Aktif",
          r.paidTx?.paidAt ? new Date(r.paidTx.paidAt).toLocaleString("id-ID") : "-",
          r.paidTx?.referenceId || "-"
        ].map(v => `"${String(v ?? "").replace(/"/g, '""')}"`);
        csvLines.push(line.join(","));
      });

      const blob = new Blob(["\uFEFF" + csvLines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `rekap_keuangan_ashtatic_${monthKey}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast(`Rekap keuangan periode ${formatMonthLabel(monthKey)} berhasil diexport ke Excel CSV!`, "success");
    });
  }

  if (btnBulkEmail) {
    btnBulkEmail.addEventListener("click", async () => {
      const monthKey = adminFinanceMonth || getDefaultFinanceMonth();
      const unpaidRows = buildMonthlyFinanceRows(monthKey).filter(r => !r.isPaid);
      if (unpaidRows.length === 0) {
        showToast(`Semua pelanggan aktif periode ${formatMonthLabel(monthKey)} sudah LUNAS.`, "success");
        return;
      }

      const confirmed = await showCustomConfirm(
        "Kirim Email Pengingat Massal?",
        `Kirim email pengingat tagihan periode ${formatMonthLabel(monthKey)} ke ${unpaidRows.length} pelanggan yang belum bayar (via Resend Email)?`,
        "Ya, Kirim Email",
        "Batal"
      );
      if (!confirmed) return;

      const token = await getAdminAuthToken();
      const orig = btnBulkEmail.innerHTML;
      btnBulkEmail.disabled = true;
      btnBulkEmail.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Mengirim...`;

      let okCount = 0;
      let failCount = 0;
      for (const row of unpaidRows) {
        const res = await sendBillingReminderEmail({
          ticketId: row.ticketId,
          subscriptionId: row.subscriptionId,
          fullName: row.fullName,
          phone: row.phone,
          toEmail: row.email,
          packageName: row.packageName,
          packageSpeed: row.packageSpeed,
          billingMonth: row.billingMonth,
          monthLabel: row.monthLabel,
          dueDateReadable: row.dueDateReadable,
          baseAmount: row.baseAmount,
          netflixAmount: row.netflixAmount || 0,
          netflixLabel: row.netflixLabel || "",
          extraAddonAmount: row.extraAddonAmount || 0,
          extraAddonLabel: row.extraAddonLabel || "",
          lateFee: row.lateFee,
          totalAmount: row.totalAmount,
          isLate: row.isLate,
          isolated: row.isolated
        }, token);
        if (res.success) okCount += 1;
        else failCount += 1;
      }

      btnBulkEmail.disabled = false;
      btnBulkEmail.innerHTML = orig;
      showToast(`Pengingat email selesai dikirim: ${okCount} berhasil${failCount > 0 ? `, ${failCount} gagal` : ""}.`, okCount > 0 ? "success" : "error", 4500);
    });
  }

  const btnAutoReminder = document.getElementById("btnRunAutoReminderNow");
  if (btnAutoReminder) {
    btnAutoReminder.addEventListener("click", async () => {
      const monthKey = getDefaultFinanceMonth();
      const unpaidRows = buildMonthlyFinanceRows(monthKey).filter(r => !r.isPaid);
      const confirmed = await showCustomConfirm(
        "Jalankan Auto-Reminder Sekarang?",
        `Jadwal otomatis aktif tiap tanggal 12 (H-3) & 14 (H-1) pukul 09:00 WIB.\nIngin kirim pengingat otomatis sekarang ke ${unpaidRows.length} pelanggan belum lunas bulan ${formatMonthLabel(monthKey)}?`,
        "Ya, Jalankan Sekarang",
        "Batal"
      );
      if (!confirmed) return;

      const token = await getAdminAuthToken();
      const orig = btnAutoReminder.innerHTML;
      btnAutoReminder.disabled = true;
      btnAutoReminder.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Mengirim...`;
      try {
        const srvRes = await runScheduledAutoReminder(true, token);
        if (srvRes.supported && srvRes.success && !srvRes.skipped) {
          showToast(`Auto-Reminder selesai: ${srvRes.sent || 0} email terkirim${srvRes.failed ? `, ${srvRes.failed} gagal` : ""}.`, "success", 4500);
        } else {
          let ok = 0;
          let fail = 0;
          for (const row of unpaidRows) {
            const r = await sendBillingReminderEmail({
              ticketId: row.ticketId,
              subscriptionId: row.subscriptionId,
              fullName: row.fullName,
              phone: row.phone,
              toEmail: row.email,
              packageName: row.packageName,
              packageSpeed: row.packageSpeed,
              billingMonth: row.billingMonth,
              monthLabel: row.monthLabel,
              dueDateReadable: row.dueDateReadable,
              baseAmount: row.baseAmount,
              netflixAmount: row.netflixAmount || 0,
              netflixLabel: row.netflixLabel || "",
              extraAddonAmount: row.extraAddonAmount || 0,
              extraAddonLabel: row.extraAddonLabel || "",
              lateFee: row.lateFee,
              totalAmount: row.totalAmount,
              isLate: row.isLate,
              isolated: row.isolated
            }, token);
            if (r.success) ok += 1;
            else fail += 1;
          }
          showToast(`Auto-Reminder Cloud selesai: ${ok} terkirim${fail > 0 ? `, ${fail} gagal` : ""}.`, ok > 0 ? "success" : "info", 4500);
        }
      } finally {
        btnAutoReminder.disabled = false;
        btnAutoReminder.innerHTML = orig;
      }
    });
  }
}

function renderAdminFinanceDashboard() {
  const monthKey = adminFinanceMonth || getDefaultFinanceMonth();
  const rows = buildMonthlyFinanceRows(monthKey);

  // KPI Bulan Terpilih (tagihan bulan gratis promo tidak dihitung ke pendapatan)
  const paidRows = rows.filter(r => r.isPaid);
  const freePromoRows = rows.filter(r => r.isFreePromoMonth);
  const unpaidRows = rows.filter(r => !r.isPaid);
  const isTxPaidStatus = (tx) => ["paid", "lunas", "settlement", "completed"].includes(String(tx?.status || "").toLowerCase());
  const isOfficialBillingTx = (tx) => {
    const bm = String(tx?.billingMonth || "");
    const cov = Array.isArray(tx?.coveredBillingMonths) ? tx.coveredBillingMonths.some(m => String(m) >= BILLING_START_MONTH) : false;
    return bm >= BILLING_START_MONTH || cov;
  };
  const monthPaidTxs = adminPaymentsList.filter(p => isOfficialBillingTx(p) && isTxPaidStatus(p) && p.billingMonth === monthKey && !p.isFreePromoMonth);
  const allTimePaidSum = adminPaymentsList
    .filter(p => isOfficialBillingTx(p) && isTxPaidStatus(p) && !p.isFreePromoMonth)
    .reduce((acc, p) => acc + Number(p.amount || 0), 0);

  const monthPaidFromRows = paidRows.reduce((acc, r) => acc + Number(r.revenueAmount || 0), 0);
  const monthPaidFromTxs = monthPaidTxs.reduce((acc, p) => acc + Number(p.amount || 0), 0);
  const displayMonthPaid = Math.max(monthPaidFromRows, monthPaidFromTxs);

  const totalTarget = rows.reduce((acc, r) => acc + (r.isFreePromoMonth || r.isPrepaidSubsequentMonth ? 0 : r.totalAmount), 0);
  const totalLateFee = rows.reduce((acc, r) => acc + (r.isPaid ? r.lateFee : 0), 0);
  const isolatedCount = rows.filter(r => r.isolated).length;
  const pendingCnt = adminPaymentsList.filter(p => isOfficialBillingTx(p) && String(p.status || "").toLowerCase() === "pending").length;

  const elFinPaid = document.getElementById("finTotalPaid");
  const elAllTime = document.getElementById("finAllTimePaid");
  const elTarget = document.getElementById("finTotalTarget");
  const elActive = document.getElementById("finActiveCount");
  const elRatio = document.getElementById("finPaidVsUnpaid");
  const elPending = document.getElementById("adminPayCountPending");
  const elLate = document.getElementById("finTotalLateFee");
  const elIsolir = document.getElementById("finIsolatedCount");

  if (elFinPaid) elFinPaid.innerText = `Rp ${displayMonthPaid.toLocaleString("id-ID")}`;
  if (elAllTime) elAllTime.innerText = `Total seluruh bulan: Rp ${allTimePaidSum.toLocaleString("id-ID")}`;
  if (elTarget) elTarget.innerText = `Rp ${totalTarget.toLocaleString("id-ID")}`;
  if (elActive) elActive.innerText = `${rows.length} pelanggan aktif (${formatMonthLabel(monthKey)})`;
  if (elRatio) elRatio.innerText = freePromoRows.length > 0
    ? `${paidRows.length} Lunas (${freePromoRows.length} Gratis) / ${unpaidRows.length} Belum`
    : `${paidRows.length} Lunas / ${unpaidRows.length} Belum`;
  if (elPending) elPending.innerText = `${pendingCnt} QRIS menunggu`;
  if (elLate) elLate.innerText = `Rp ${totalLateFee.toLocaleString("id-ID")}`;
  if (elIsolir) elIsolir.innerText = `${isolatedCount} terisolir sementara`;

  // Filter tabel pelanggan
  const tbody = document.getElementById("adminFinanceCustomersBody");
  const emptyState = document.getElementById("adminFinanceCustomersEmpty");
  if (!tbody) return;

  const filtered = rows.filter(r => {
    if (adminPayStatusFilter === "paid" && !r.isPaid) return false;
    if (adminPayStatusFilter === "unpaid" && r.isPaid) return false;
    if (adminPaySearchQuery) {
      const hay = `${r.fullName} ${r.phone} ${r.email} ${r.subscriptionId} ${r.ticketId}`.toLowerCase();
      if (!hay.includes(adminPaySearchQuery)) return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = "";
    if (emptyState) emptyState.classList.remove("hidden");
    return;
  }
  if (emptyState) emptyState.classList.add("hidden");

  tbody.innerHTML = filtered.map(r => {
    const payBadge = r.isFreePromoMonth
      ? `
        <div class="flex flex-col items-start gap-1">
          <span class="px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/50 text-[10px] font-black uppercase inline-flex items-center gap-1">
            <i class="fa-solid fa-gift"></i> GRATIS PROMO
          </span>
          <span class="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[9px] font-bold uppercase">
            LUNAS &bull; NON-PENDAPATAN
          </span>
        </div>
      `
      : r.isPrepaidSubsequentMonth
        ? `
          <div class="flex flex-col items-start gap-1">
            <span class="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-black uppercase">LUNAS</span>
            <span class="px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 text-[9px] font-bold inline-flex items-center gap-1">
              <i class="fa-solid fa-bolt"></i> Bayar Sekaligus (${r.bundleOriginMonth})
            </span>
          </div>
        `
        : r.isPaid && r.isBundleMonth
          ? `
            <div class="flex flex-col items-start gap-1">
              <span class="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-black uppercase">LUNAS</span>
              <span class="px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/40 text-[9px] font-bold inline-flex items-center gap-1">
                <i class="fa-solid fa-layer-group"></i> ${r.promoBundleLabel || "Bayar Sekaligus"}
              </span>
            </div>
          `
          : r.isPaid
            ? `<span class="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-black uppercase">LUNAS</span>`
            : r.isLate
              ? `<span class="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40 text-[10px] font-bold uppercase">Terlambat</span>`
              : `<span class="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-bold uppercase">Belum Bayar</span>`;

    const svcBadge = r.isolated
      ? `<span class="px-2 py-0.5 rounded-full bg-rose-950 text-rose-300 border border-rose-500/50 text-[10px] font-black uppercase">${r.isAutoIsolatedPast27 ? "Terisolir (Tgl 27)" : "Terisolir"}</span>`
      : `<span class="px-2 py-0.5 rounded-full bg-cyan-950 text-cyan-300 border border-cyan-500/40 text-[10px] font-bold uppercase">Aktif</span>`;

    const amountCellHtml = r.isFreePromoMonth
      ? `
        <div class="font-bold text-amber-300">Rp 0 <span class="text-[10px] font-normal text-amber-200/80">(Gratis Promo)</span></div>
        <div class="text-[10px] text-slate-400">Bonus ${r.promoBundleLabel || "Bayar Sekaligus"} &bull; Tidak masuk pendapatan</div>
      `
      : r.isPrepaidSubsequentMonth
        ? `
          <div class="font-bold text-emerald-300">Rp 0 <span class="text-[10px] font-normal text-emerald-200/80">(Lunas Awal)</span></div>
          <div class="text-[10px] text-slate-400">Sudah dibayar sekaligus di periode ${r.bundleOriginMonth}</div>
        `
        : `
          <div class="font-bold text-white">Rp ${r.totalAmount.toLocaleString("id-ID")}</div>
          <div class="text-[10px] ${r.lateFee > 0 ? "text-rose-400 font-bold" : "text-slate-500"}">
            Pokok Rp ${r.baseAmount.toLocaleString("id-ID")}${r.netflixAmount > 0 ? ` + Netflix Rp ${r.netflixAmount.toLocaleString("id-ID")}` : ""}${r.extraAddonAmount > 0 ? ` + Add-on Rp ${r.extraAddonAmount.toLocaleString("id-ID")}` : ""}${r.lateFee > 0 ? ` + Denda Rp ${r.lateFee.toLocaleString("id-ID")}` : ""}
          </div>
        `;

    return `
      <tr class="hover:bg-slate-900/50 transition">
        <td class="px-3.5 py-3">
          <div class="font-bold text-white">${r.fullName}</div>
          <div class="text-[10px] text-cyan-300 font-mono">${r.subscriptionId} • ${r.phone}</div>
          <div class="text-[10px] text-slate-400 truncate max-w-[200px]">${r.email || "Email belum diisi"}</div>
        </td>
        <td class="px-3.5 py-3">
          <div class="font-semibold text-slate-200">${r.packageName}</div>
          <div class="text-[10px] text-slate-400 font-mono">${r.packageSpeed}</div>
        </td>
        <td class="px-3.5 py-3 font-mono">
          ${amountCellHtml}
        </td>
        <td class="px-3.5 py-3">${payBadge}</td>
        <td class="px-3.5 py-3">${svcBadge}</td>
        <td class="px-3.5 py-3 text-right">
          <div class="flex items-center justify-end gap-1.5 flex-wrap">
            ${!r.isPaid ? `<button type="button" data-send-reminder="${r.ticketId}" class="px-2.5 py-1 rounded-lg bg-amber-950/80 hover:bg-amber-900 border border-amber-500/40 text-amber-300 text-[10px] font-bold flex items-center gap-1 transition" title="Kirim Pengingat Tagihan via Email"><i class="fa-solid fa-envelope"></i> Email</button>` : ""}
            <button type="button" data-toggle-isolir="${r.ticketId}" class="px-2.5 py-1 rounded-lg ${r.isolated ? "bg-emerald-950/80 hover:bg-emerald-900 border-emerald-500/40 text-emerald-300" : "bg-rose-950/80 hover:bg-rose-900 border-rose-500/40 text-rose-300"} border text-[10px] font-bold flex items-center gap-1 transition" title="${r.isolated ? "Aktifkan kembali layanan" : "Isolir sementara karena menunggak"}">
              <i class="fa-solid ${r.isolated ? "fa-wifi" : "fa-ban"}"></i> ${r.isolated ? "Buka Isolir" : "Isolir"}
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join("");

  // Bind tombol kirim email pengingat
  tbody.querySelectorAll("button[data-send-reminder]").forEach(btn => {
    btn.addEventListener("click", async () => {
      const ticketId = btn.getAttribute("data-send-reminder");
      const row = rows.find(x => x.ticketId === ticketId);
      if (!row) return;
      const token = await getAdminAuthToken();
      const orig = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i>`;
      const res = await sendBillingReminderEmail({
        ticketId: row.ticketId,
        subscriptionId: row.subscriptionId,
        fullName: row.fullName,
        phone: row.phone,
        toEmail: row.email,
        packageName: row.packageName,
        packageSpeed: row.packageSpeed,
        billingMonth: row.billingMonth,
        monthLabel: row.monthLabel,
        dueDateReadable: row.dueDateReadable,
        baseAmount: row.baseAmount,
        netflixAmount: row.netflixAmount || 0,
        netflixLabel: row.netflixLabel || "",
        extraAddonAmount: row.extraAddonAmount || 0,
        extraAddonLabel: row.extraAddonLabel || "",
        lateFee: row.lateFee,
        totalAmount: row.totalAmount,
        isLate: row.isLate,
        isolated: row.isolated
      }, token);
      btn.disabled = false;
      btn.innerHTML = orig;

      if (res.success) {
        if (res.routedToAdminFallback) {
          showToast(`Pengingat email untuk ${row.fullName} terkirim ke email Admin (domain pengirim masih mode uji coba).`, "info", 4500);
        } else {
          showToast(`Email pengingat tagihan berhasil dikirim ke ${res.to || row.email || "Admin"}!`, "success", 3500);
        }
      } else {
        showToast(`Gagal mengirim email: ${res.error || "Periksa API Resend"}`, "error");
      }
    });
  });

  // Bind tombol toggle isolir sementara
  tbody.querySelectorAll("button[data-toggle-isolir]").forEach(btn => {
    btn.addEventListener("click", async () => {
      const ticketId = btn.getAttribute("data-toggle-isolir");
      const cust = adminRegistrations.find(c => String(c.ticketId || "").toUpperCase() === ticketId);
      if (!cust) return;
      const nextIsolir = !Boolean(cust.isolated);
      const confirmed = await showCustomConfirm(
        nextIsolir ? "Isolir Sementara Layanan?" : "Aktifkan Layanan Kembali?",
        nextIsolir
          ? `Tandai akun "${cust.fullName}" sebagai TERISOLIR SEMENTARA karena tunggakan tagihan?`
          : `Buka status isolir untuk akun "${cust.fullName}" agar kembali aktif normal?`,
        nextIsolir ? "Ya, Isolir" : "Ya, Aktifkan",
        "Batal"
      );
      if (!confirmed) return;

      const token = await getAdminAuthToken();
      const res = await updateCustomerIsolationStatus(cust.ticketId, nextIsolir, "", token);
      if (res.success) {
        cust.isolated = nextIsolir;
        showToast(`Status layanan "${cust.fullName}" kini: ${nextIsolir ? "TERISOLIR SEMENTARA" : "AKTIF KEMBALI"}.`, "success");
        renderAdminFinanceDashboard();
        renderTable();
      } else {
        showToast("Gagal memperbarui status isolir.", "error");
      }
    });
  });
}

function renderAdminPaymentsTable() {
  const tbody = document.getElementById("adminPaymentsTableBody");
  const emptyState = document.getElementById("adminPaymentsEmpty");
  if (!tbody) return;

  const filtered = adminPaymentsList.filter(p => {
    if (String(p.billingMonth || "") < BILLING_START_MONTH && !(Array.isArray(p.coveredBillingMonths) && p.coveredBillingMonths.some(m => String(m) >= BILLING_START_MONTH))) {
      return false;
    }
    const st = String(p.status || "").toLowerCase();
    if (adminPayStatusFilter === "paid" && st !== "paid") return false;
    if (adminPayStatusFilter === "unpaid" && st === "paid") return false;
    if (adminPaySearchQuery) {
      const text = `${p.referenceId || ""} ${p.fullName || ""} ${p.phone || ""} ${p.subscriptionId || ""} ${p.monthLabel || ""}`.toLowerCase();
      if (!text.includes(adminPaySearchQuery)) return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = "";
    if (emptyState) emptyState.classList.remove("hidden");
    return;
  }
  if (emptyState) emptyState.classList.add("hidden");

  tbody.innerHTML = filtered.map(p => {
    const st = String(p.status || "pending").toLowerCase();
    let badge = `<span class="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-bold uppercase">Menunggu</span>`;
    if (st === "paid") {
      badge = `<span class="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-black uppercase">LUNAS</span>`;
    } else if (st === "expired") {
      badge = `<span class="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40 text-[10px] font-bold uppercase">Kadaluarsa</span>`;
    }

    const denda = Number(p.lateFee || 0);
    const dateStr = (p.paidAt || p.createdAt)
      ? new Date(p.paidAt || p.createdAt).toLocaleString("id-ID", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })
      : "-";

    const markPaidBtn = st !== "paid"
      ? `<button type="button" data-mark-paid="${p.referenceId}" class="px-2.5 py-1 rounded-lg bg-emerald-950/70 hover:bg-emerald-900 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold transition">Tandai Lunas</button>`
      : `<span class="text-[10px] text-emerald-400 font-mono"><i class="fa-solid fa-check-double"></i> Terverifikasi</span>`;

    return `
      <tr class="hover:bg-slate-900/50 transition">
        <td class="px-3.5 py-3 font-mono">
          <div class="font-bold text-cyan-300">${p.referenceId}</div>
          <div class="text-[10px] text-slate-500">${dateStr}</div>
        </td>
        <td class="px-3.5 py-3">
          <div class="font-bold text-white">${p.fullName || "-"}</div>
          <div class="text-[10px] text-slate-400 font-mono">${p.phone || "-"} • ${p.subscriptionId || "-"}</div>
        </td>
        <td class="px-3.5 py-3 font-semibold text-slate-200">
          ${p.monthLabel || p.billingMonth || "-"}
          ${p.freeMonthsCount > 0 ? `<div class="mt-0.5"><span class="px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-300 border border-amber-400/40 text-[9px] font-bold inline-flex items-center gap-1"><i class="fa-solid fa-gift"></i> +${p.freeMonthsCount} Bln Gratis (Non-Pendapatan)</span></div>` : ""}
        </td>
        <td class="px-3.5 py-3 font-mono">
          <div class="font-bold text-white">Rp ${Number(p.amount || 0).toLocaleString("id-ID")}</div>
          <div class="text-[10px] ${denda > 0 ? "text-rose-400 font-bold" : "text-slate-500"}">
            ${denda > 0 ? `Termasuk denda Rp ${denda.toLocaleString("id-ID")}` : "Tanpa denda"}
          </div>
        </td>
        <td class="px-3.5 py-3">${badge}</td>
        <td class="px-3.5 py-3 text-right">${markPaidBtn}</td>
      </tr>
    `;
  }).join("");

  tbody.querySelectorAll("button[data-mark-paid]").forEach(btn => {
    btn.addEventListener("click", async () => {
      const refId = btn.getAttribute("data-mark-paid");
      const txObj = adminPaymentsList.find(x => x.referenceId === refId) || {};
      const confirmed = await showCustomConfirm(
        "Konfirmasi Pembayaran Manual?",
        `Tandai transaksi "${refId}" sebagai LUNAS secara manual dan kirim email notifikasi?`,
        "Ya, Tandai Lunas",
        "Batal"
      );
      if (!confirmed) return;

      const res = await updatePaymentTransaction(refId, {
        ...txObj,
        status: "paid",
        paidAt: new Date().toISOString(),
        paymentMethod: "Konfirmasi Admin"
      });
      if (res.success) {
        const custTarget = adminRegistrations.find(c =>
          String(c.ticketId || "").toUpperCase() === String(txObj.ticketId || "").toUpperCase()
        );
        if (custTarget && custTarget.isolated) {
          const token = await getAdminAuthToken();
          const liftRes = await updateCustomerIsolationStatus(custTarget.ticketId, false, "", token);
          if (liftRes.success) {
            custTarget.isolated = false;
            renderTable();
          }
        }
        showToast(`Transaksi ${refId} ditandai LUNAS & status isolir diperbarui!`, "success");
        await loadAdminPayments();
      } else {
        showToast("Gagal memperbarui transaksi.", "error");
      }
    });
  });
}

// ========================================================
// ADMIN: STATUS JARINGAN (#1), UPGRADE PAKET (#3), COVERAGE (#6) & REFERRAL (#7)
// ========================================================
let adminCoverageList = [];
let adminBroadcastList = [];
let currentAdminNetworkStatus = null;

function getRecentStoppedAddonEvents(daysWindow = 7) {
  const cutoff = Date.now() - Math.max(1, daysWindow) * 24 * 60 * 60 * 1000;
  const events = [];
  adminRegistrations.forEach(r => {
    if (r.netflixBonus?.status === "cancelled") {
      const ts = r.netflixBonus.cancelledAt ? new Date(r.netflixBonus.cancelledAt).getTime() : 0;
      if (!cutoff || ts >= cutoff) events.push({ cust: r, addonType: "netflix", addon: r.netflixBonus, ts });
    }
    if (r.extraAddon?.status === "cancelled") {
      const ts = r.extraAddon.cancelledAt ? new Date(r.extraAddon.cancelledAt).getTime() : 0;
      if (!cutoff || ts >= cutoff) events.push({ cust: r, addonType: "extra", addon: r.extraAddon, ts });
    }
  });
  return events;
}

function updateAdminOperationsBadges() {
  const pendingUpgrades = adminRegistrations.filter(r => r.pendingPackageChange?.status === "pending");
  const recentStops = getRecentStoppedAddonEvents(7);
  const pendingReferrals = adminRegistrations.filter(r => Boolean(r.referredByCode) && !r.referralRewardGrantedFor);
  const pendingTurbos = adminRegistrations.filter(r => r.turboBoostRequest?.status === "pending");
  const total = pendingUpgrades.length + recentStops.length + pendingReferrals.length + pendingTurbos.length;

  const mainBadge = document.getElementById("adminOpsBadgeCount");
  const upgBadge = document.getElementById("opsUpgradeCount");
  const refBadge = document.getElementById("opsReferralPendingCount");
  const bcBadge = document.getElementById("opsBroadcastCountBadge");

  if (mainBadge) {
    mainBadge.innerText = total;
    mainBadge.classList.toggle("hidden", total === 0);
  }
  if (upgBadge) upgBadge.innerText = pendingUpgrades.length + recentStops.length;
  if (refBadge) refBadge.innerText = pendingReferrals.length + pendingTurbos.length;
  if (bcBadge) bcBadge.innerText = adminBroadcastList.filter(b => b.active !== false).length;
}

function setupAdminOperationsEvents() {
  const btnOpen = document.getElementById("btnOpenOperationsModal");
  const btnClose = document.getElementById("btnCloseOperationsModal");
  const modal = document.getElementById("adminOperationsModal");
  const tabBtns = document.querySelectorAll(".ops-tab-btn");
  const netForm = document.getElementById("adminNetworkStatusForm");
  const covForm = document.getElementById("adminAddCoverageForm");

  if (btnOpen && modal) {
    btnOpen.addEventListener("click", async () => {
      modal.classList.remove("hidden");
      modal.classList.add("flex");
      await loadOperationsModalData();
    });
  }

  if (btnClose && modal) {
    btnClose.addEventListener("click", () => {
      modal.classList.add("hidden");
      modal.classList.remove("flex");
    });
  }

  tabBtns.forEach(btn => {
    btn.addEventListener("click", () => {
      const target = btn.getAttribute("data-ops-tab");
      tabBtns.forEach(b => {
        const active = b.getAttribute("data-ops-tab") === target;
        b.className = active
          ? "ops-tab-btn px-3.5 py-2 rounded-xl bg-amber-500 text-slate-950 font-black transition"
          : "ops-tab-btn px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 font-bold transition";
      });
      document.getElementById("opsPaneStatus")?.classList.toggle("hidden", target !== "status");
      document.getElementById("opsPaneUpgrades")?.classList.toggle("hidden", target !== "upgrades");
      document.getElementById("opsPaneCoverage")?.classList.toggle("hidden", target !== "coverage");
      document.getElementById("opsPaneReferrals")?.classList.toggle("hidden", target !== "referrals");
      document.getElementById("opsPanePromo")?.classList.toggle("hidden", target !== "promo");
      document.getElementById("opsPaneVouchers")?.classList.toggle("hidden", target !== "vouchers");
      document.getElementById("opsPaneBroadcast")?.classList.toggle("hidden", target !== "broadcast");
    });
  });

  const promoForm = document.getElementById("adminMultiMonthPromoForm");
  const promoEnabledEl = document.getElementById("opsPromoEnabled");
  const promoPayEl = document.getElementById("opsPromoPayMonths");
  const promoFreeEl = document.getElementById("opsPromoFreeMonths");
  const promoPreviewEl = document.getElementById("opsPromoPreviewBox");

  function refreshOpsPromoPreview() {
    if (!promoPreviewEl) return;
    const enabled = Boolean(promoEnabledEl?.checked);
    const payM = Math.max(1, Math.round(Number(promoPayEl?.value || 2)));
    const freeM = Math.max(0, Math.round(Number(promoFreeEl?.value || 0)));
    const totalM = payM + freeM;
    const sampleRate = 180000;
    const totalBayar = (payM * sampleRate).toLocaleString("id-ID");
    const totalHemat = (freeM * sampleRate).toLocaleString("id-ID");
    promoPreviewEl.innerHTML = enabled
      ? `<strong class="text-emerald-300">PROMO AKTIF:</strong> Pelanggan bayar <strong>${payM} bulan</strong>, langsung dapat <strong>+${freeM} bulan GRATIS</strong> (Total <strong>${totalM} bulan</strong> lunas).<br><span class="text-[11px] text-slate-300">Simulasi Paket 150 Mbps (Rp 180.000/bln): Bayar Rp ${totalBayar} &rarr; Hemat gratis senilai <strong class="text-amber-300">Rp ${totalHemat}</strong>.</span>`
      : `<span class="text-slate-400">Promo sedang <strong>NONAKTIF</strong>. Centang kotak di atas untuk menampilkan penawaran <strong>Bayar ${payM} Bulan + Gratis ${freeM} Bulan</strong> di akun pelanggan.</span>`;
    const badge = document.getElementById("opsPromoStatusBadge");
    if (badge) {
      badge.innerText = enabled ? `${payM}+${freeM}` : "OFF";
      badge.className = enabled
        ? "ml-1 px-1.5 py-0.2 rounded-full bg-emerald-950 text-emerald-300 font-mono text-[10px]"
        : "ml-1 px-1.5 py-0.2 rounded-full bg-slate-800 text-slate-400 font-mono text-[10px]";
    }
  }

  [promoEnabledEl, promoPayEl, promoFreeEl].forEach(el => {
    if (el) el.addEventListener("input", refreshOpsPromoPreview);
    if (el) el.addEventListener("change", refreshOpsPromoPreview);
  });

  if (promoForm) {
    promoForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const token = await getAdminAuthToken();
      const saveBtn = document.getElementById("btnSaveMultiMonthPromo");
      const orig = saveBtn ? saveBtn.innerHTML : "";
      if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-1"></i> Menyimpan...`;
      }
      try {
        const payload = {
          enabled: Boolean(promoEnabledEl?.checked),
          title: document.getElementById("opsPromoTitle")?.value?.trim() || "Promo Bayar Sekaligus Hemat",
          payMonths: Math.max(1, Math.round(Number(promoPayEl?.value || 2))),
          freeMonths: Math.max(0, Math.round(Number(promoFreeEl?.value || 0)))
        };
        const res = await saveMultiMonthPromoConfig(payload, token);
        if (res.success) {
          refreshOpsPromoPreview();
          showToast(
            res.promo.enabled
              ? `Promo aktif! Pelanggan bayar ${res.promo.payMonths} bln gratis ${res.promo.freeMonths} bln.`
              : "Promo bayar sekaligus dinonaktifkan.",
            "success",
            4000
          );
        } else {
          showToast("Gagal menyimpan promo bayar sekaligus.", "error");
        }
      } finally {
        if (saveBtn) {
          saveBtn.disabled = false;
          saveBtn.innerHTML = orig;
        }
      }
    });
  }

  const refreshOpsSlaMatchPreview = () => {
    const prevEl = document.getElementById("opsNetSlaMatchPreview");
    if (!prevEl) return;
    const areaVal = document.getElementById("opsNetArea")?.value?.trim() || "Seluruh Area";
    const ymVal = document.getElementById("opsNetSlaCompMonth")?.value || getDefaultSlaTargetMonth(new Date());
    const matchedCount = adminRegistrations.filter(c => doesCustomerMatchNetworkArea(c, areaVal)).length;
    const alreadyCount = adminRegistrations.filter(c => Boolean(c?.slaCompensations?.[ymVal])).length;
    prevEl.innerText = `Area "${areaVal}" cocok dengan ${matchedCount} pelanggan • Sudah menerima kupon Rp 5.000 (${ymVal}): ${alreadyCount} akun`;
  };
  document.getElementById("opsNetArea")?.addEventListener("input", refreshOpsSlaMatchPreview);
  document.getElementById("opsNetSlaCompMonth")?.addEventListener("change", refreshOpsSlaMatchPreview);

  if (netForm) {
    netForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const token = await getAdminAuthToken();
      const cleanStatus = document.getElementById("opsNetStatusSelect")?.value || "normal";
      const area = document.getElementById("opsNetArea")?.value?.trim() || "Seluruh Area";
      const title = document.getElementById("opsNetTitle")?.value?.trim() || "Informasi Status Jaringan";
      const eta = document.getElementById("opsNetEta")?.value?.trim() || "";
      const message = document.getElementById("opsNetMessage")?.value?.trim() || "";
      const compEnabled = Boolean(document.getElementById("opsNetSlaCompEnabled")?.checked);
      const compMonth = document.getElementById("opsNetSlaCompMonth")?.value || getDefaultSlaTargetMonth(new Date());
      const thresholdHours = Math.max(1, Math.min(168, Number(document.getElementById("opsNetSlaThresholdHours")?.value || 24)));

      const prevOutageStart = currentAdminNetworkStatus?.status === "outage" ? currentAdminNetworkStatus.outageStartedAt : "";
      const nowIso = new Date().toISOString();
      const payload = {
        status: cleanStatus,
        area,
        title,
        eta,
        message,
        outageStartedAt: cleanStatus === "outage" ? (prevOutageStart || nowIso) : "",
        slaThresholdHours: thresholdHours,
        slaCompensation: compEnabled
          ? {
              enabled: true,
              amount: SLA_COMPENSATION_AMOUNT,
              area,
              billingMonth: compMonth,
              reason: title || `Kompensasi Gangguan Massal SLA (${area})`,
              grantedAt: nowIso
            }
          : null
      };

      const btnPub = document.getElementById("btnPublishNetworkStatus");
      const origPub = btnPub ? btnPub.innerHTML : "";
      if (btnPub) {
        btnPub.disabled = true;
        btnPub.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Memproses...`;
      }

      try {
        const res = await saveNetworkStatus(payload, token);
        let compToast = "";
        if (res.success) {
          currentAdminNetworkStatus = res.data;
          if (compEnabled) {
            const grantRes = await grantMassOutageSlaCompensation({
              area,
              billingMonth: compMonth,
              reason: `Kompensasi Gangguan Massal SLA: ${title || area}`,
              registrations: adminRegistrations
            }, token);
            if (grantRes.success) {
              compToast = ` + Kompensasi Rp 5.000 otomatis diberikan ke ${grantRes.grantedCount} pelanggan (${compMonth}).`;
            }
          }
          renderOpsSlaMonitorSummary(currentAdminNetworkStatus);
          refreshOpsSlaMatchPreview();
          showToast(`Status jaringan berhasil dipublikasikan!${compToast}`, "success", 4500);
        } else {
          showToast("Gagal memperbarui status jaringan.", "error");
        }
      } finally {
        if (btnPub) {
          btnPub.disabled = false;
          btnPub.innerHTML = origPub;
        }
      }
    });
  }

  if (covForm) {
    covForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const areaName = document.getElementById("covNewAreaName")?.value?.trim();
      const status = document.getElementById("covNewStatus")?.value || "tersedia";
      const note = document.getElementById("covNewNote")?.value?.trim() || "";
      const rawLat = document.getElementById("covNewLat")?.value?.trim() || "";
      const rawLng = document.getElementById("covNewLng")?.value?.trim() || "";
      const rawRad = Number(document.getElementById("covNewRadiusKm")?.value || 8);
      if (!areaName) return;

      const latNum = rawLat !== "" && Number.isFinite(Number(rawLat)) ? Number(rawLat) : null;
      const lngNum = rawLng !== "" && Number.isFinite(Number(rawLng)) ? Number(rawLng) : null;
      const covItem = {
        id: `cov-${Date.now()}`,
        areaName,
        status,
        note: note || (status === "tersedia" ? "Siap Pasang" : status === "terbatas" ? "Slot Terbatas" : "Segera Hadir"),
        radiusKm: Math.max(1, Math.min(50, Math.round(rawRad) || 8))
      };
      if (latNum !== null && lngNum !== null) {
        covItem.lat = latNum;
        covItem.lng = lngNum;
      }

      adminCoverageList.unshift(covItem);
      const token = await getAdminAuthToken();
      const res = await saveCoverageAreas(adminCoverageList, token);
      if (res.success) {
        covForm.reset();
        const radEl = document.getElementById("covNewRadiusKm");
        if (radEl) radEl.value = "8";
        renderOpsCoverageList();
        showToast(`Wilayah "${areaName}" ditambahkan ke daftar cakupan!`, "success");
      } else {
        showToast("Gagal menyimpan cakupan area.", "error");
      }
    });
  }

  const bcForm = document.getElementById("adminBroadcastForm");
  if (bcForm) {
    bcForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const title = document.getElementById("opsBcTitle")?.value?.trim() || "";
      const category = document.getElementById("opsBcCategory")?.value || "info";
      const targetType = document.getElementById("opsBcTargetType")?.value || "all";
      const targetValue = document.getElementById("opsBcTargetValue")?.value?.trim() || "";
      const message = document.getElementById("opsBcMessage")?.value?.trim() || "";
      const active = Boolean(document.getElementById("opsBcActiveBanner")?.checked);
      const sendEmail = Boolean(document.getElementById("opsBcSendEmail")?.checked);
      if (!title || !message) {
        showToast("Judul dan isi pengumuman wajib diisi.", "warning");
        return;
      }

      const btnSubmit = document.getElementById("btnSendAdminBroadcast");
      const origHtml = btnSubmit ? btnSubmit.innerHTML : "";
      if (btnSubmit) {
        btnSubmit.disabled = true;
        btnSubmit.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Mengirim...`;
      }

      try {
        const targetLabel = targetType === "all"
          ? "Semua Pelanggan"
          : targetType === "active"
            ? "Pelanggan Aktif"
            : `${targetType === "package" ? "Paket" : "Wilayah"}: ${targetValue || "Semua"}`;

        const item = {
          id: `bc-${Date.now()}`,
          title,
          category,
          targetType,
          targetValue,
          targetLabel,
          message,
          active,
          createdAt: new Date().toISOString()
        };

        adminBroadcastList.unshift(item);
        const token = await getAdminAuthToken();
        const saveRes = await saveBroadcastAnnouncements(adminBroadcastList, token);

        let emailSent = 0;
        let emailFail = 0;
        if (sendEmail) {
          const recipients = adminRegistrations.filter(c =>
            c.email && String(c.email).includes("@") && doesBroadcastMatchCustomer({ ...item, active: true }, c)
          );
          for (const cust of recipients) {
            const emRes = await sendBroadcastEmailNotification({
              toEmail: cust.email,
              customerName: cust.fullName || "Pelanggan",
              subscriptionId: cust.subscriptionId || cust.ticketId,
              ticketId: cust.ticketId,
              title,
              category,
              message,
              targetLabel
            }, token);
            if (emRes?.success) emailSent += 1;
            else emailFail += 1;
          }
        }

        if (saveRes.success) {
          bcForm.reset();
          const activeChk = document.getElementById("opsBcActiveBanner");
          if (activeChk) activeChk.checked = true;
          renderOpsBroadcastList();
          updateAdminOperationsBadges();
          const emailNote = sendEmail ? ` Email terkirim: ${emailSent}${emailFail > 0 ? `, gagal: ${emailFail}` : ""}.` : "";
          showToast(`Broadcast dipublikasikan ke Portal Akun!${emailNote}`, "success", 4500);
        } else {
          showToast("Gagal menyimpan pengumuman broadcast.", "error");
        }
      } finally {
        if (btnSubmit) {
          btnSubmit.disabled = false;
          btnSubmit.innerHTML = origHtml;
        }
      }
    });
  }

  const voucherForm = document.getElementById("adminAddVoucherForm");
  if (voucherForm) {
    voucherForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const rawCode = document.getElementById("voucherNewCode")?.value?.trim() || "";
      const code = rawCode.toUpperCase().replace(/[^A-Z0-9_-]/g, "");
      const title = document.getElementById("voucherNewTitle")?.value?.trim() || "Voucher Diskon Ashtatic";
      const discountType = document.getElementById("voucherNewType")?.value === "percent" ? "percent" : "fixed";
      const discountValue = Math.max(1, Math.round(Number(document.getElementById("voucherNewValue")?.value || 0)));
      const minSubtotal = Math.max(0, Math.round(Number(document.getElementById("voucherNewMinSub")?.value || 0)));
      const expiresAt = document.getElementById("voucherNewExpires")?.value || "";
      const perCustomerOnce = Boolean(document.getElementById("voucherNewOncePerCust")?.checked);

      if (!code || discountValue <= 0) {
        showToast("Kode voucher dan nilai potongan wajib diisi.", "warning");
        return;
      }
      if (adminVouchersList.some(v => String(v.code || "").toUpperCase() === code)) {
        showToast(`Kode voucher "${code}" sudah ada.`, "warning");
        return;
      }

      adminVouchersList.unshift({
        id: `v_${Date.now()}`,
        code,
        title,
        discountType,
        discountValue,
        minSubtotal,
        maxDiscount: discountType === "percent" ? 150000 : 0,
        expiresAt,
        perCustomerOnce,
        active: true,
        createdAt: new Date().toISOString()
      });

      const token = await getAdminAuthToken();
      const res = await savePromoVouchersConfig(adminVouchersList, token);
      if (res.success) {
        adminVouchersList = res.vouchers;
        voucherForm.reset();
        const onceCb = document.getElementById("voucherNewOncePerCust");
        if (onceCb) onceCb.checked = true;
        renderOpsVouchersList();
        showToast(`Voucher "${code}" berhasil dibuat & aktif!`, "success");
      } else {
        showToast("Gagal menyimpan voucher promo.", "error");
      }
    });
  }
}

let adminVouchersList = [];

function renderOpsVouchersList() {
  const el = document.getElementById("opsVouchersList");
  const badge = document.getElementById("opsVoucherCountBadge");
  const activeCount = adminVouchersList.filter(v => v.active).length;
  if (badge) badge.innerText = String(activeCount);
  if (!el) return;

  if (adminVouchersList.length === 0) {
    el.innerHTML = `<div class="p-6 rounded-xl bg-slate-950/70 border border-slate-800 text-center text-slate-400">Belum ada kode voucher promo yang dibuat.</div>`;
    return;
  }

  el.innerHTML = adminVouchersList.map((v, idx) => {
    const valStr = v.discountType === "percent"
      ? `${v.discountValue}%`
      : `Rp ${Number(v.discountValue || 0).toLocaleString("id-ID")}`;
    return `
      <div class="p-3.5 rounded-xl bg-slate-950/85 border ${v.active ? "border-amber-500/40" : "border-slate-800 opacity-75"} flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div class="space-y-1 min-w-0">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="px-2.5 py-0.5 rounded-lg bg-amber-950 text-amber-300 border border-amber-500/50 font-mono font-black text-xs">${escapeAdminHtml(v.code)}</span>
            <span class="font-bold text-white">${escapeAdminHtml(v.title || "Promo")}</span>
            <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${v.active ? "bg-emerald-950 text-emerald-300 border border-emerald-500/40" : "bg-slate-800 text-slate-400"}">${v.active ? "AKTIF" : "NONAKTIF"}</span>
          </div>
          <div class="text-[11px] text-slate-300">
            Potongan: <strong class="text-emerald-300 font-mono">${valStr}</strong>
            ${v.minSubtotal > 0 ? ` • Min. Tagihan Rp ${Number(v.minSubtotal).toLocaleString("id-ID")}` : ""}
            ${v.expiresAt ? ` • Berlaku s/d ${escapeAdminHtml(v.expiresAt)}` : " • Tanpa batas tanggal"}
            • ${v.perCustomerOnce !== false ? "1x/pelanggan" : "Berkali-kali"}
          </div>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <button type="button" data-voucher-toggle="${idx}" class="px-3 py-1.5 rounded-lg ${v.active ? "bg-slate-800 text-amber-300 border border-slate-700" : "bg-emerald-950 text-emerald-300 border border-emerald-500/40"} font-bold text-[11px] transition">
            ${v.active ? "Nonaktifkan" : "Aktifkan"}
          </button>
          <button type="button" data-voucher-del="${idx}" class="px-3 py-1.5 rounded-lg bg-rose-950/80 hover:bg-rose-900 border border-rose-500/40 text-rose-300 font-bold text-[11px] transition">
            Hapus
          </button>
        </div>
      </div>
    `;
  }).join("");

  el.querySelectorAll("[data-voucher-toggle]").forEach(btn => {
    btn.addEventListener("click", async () => {
      const i = parseInt(btn.getAttribute("data-voucher-toggle"), 10);
      if (Number.isNaN(i) || !adminVouchersList[i]) return;
      adminVouchersList[i].active = !adminVouchersList[i].active;
      const token = await getAdminAuthToken();
      const res = await savePromoVouchersConfig(adminVouchersList, token);
      if (res.success) {
        adminVouchersList = res.vouchers;
        renderOpsVouchersList();
        showToast(`Status voucher ${adminVouchersList[i].code} diperbarui.`, "info");
      }
    });
  });

  el.querySelectorAll("[data-voucher-del]").forEach(btn => {
    btn.addEventListener("click", async () => {
      const i = parseInt(btn.getAttribute("data-voucher-del"), 10);
      if (Number.isNaN(i) || !adminVouchersList[i]) return;
      adminVouchersList.splice(i, 1);
      const token = await getAdminAuthToken();
      const res = await savePromoVouchersConfig(adminVouchersList, token);
      if (res.success) {
        adminVouchersList = res.vouchers;
        renderOpsVouchersList();
        showToast("Voucher dihapus.", "info");
      }
    });
  });
}

async function loadOperationsModalData() {
  const net = await getNetworkStatus();
  currentAdminNetworkStatus = net;
  const sel = document.getElementById("opsNetStatusSelect");
  const area = document.getElementById("opsNetArea");
  const title = document.getElementById("opsNetTitle");
  const eta = document.getElementById("opsNetEta");
  const msg = document.getElementById("opsNetMessage");
  const compEnabledEl = document.getElementById("opsNetSlaCompEnabled");
  const compMonthEl = document.getElementById("opsNetSlaCompMonth");
  const thresholdEl = document.getElementById("opsNetSlaThresholdHours");
  const durBadge = document.getElementById("opsNetDurationBadge");

  if (sel) sel.value = net.status || "normal";
  if (area) area.value = net.area || "";
  if (title) title.value = net.title || "";
  if (eta) eta.value = net.eta || "";
  if (msg) msg.value = net.message || "";
  if (compEnabledEl) compEnabledEl.checked = Boolean(net?.slaCompensation?.enabled);
  if (compMonthEl) compMonthEl.value = net?.slaCompensation?.billingMonth || getDefaultSlaTargetMonth(new Date());
  if (thresholdEl) thresholdEl.value = Number(net?.slaThresholdHours || 24);
  if (durBadge) {
    if (net.status === "outage" && net.outageStartedAt) {
      const hrs = Math.max(0, ((Date.now() - new Date(net.outageStartedAt).getTime()) / 3600000)).toFixed(1);
      durBadge.innerText = `Gangguan Berjalan: ${hrs} Jam`;
      durBadge.classList.remove("hidden");
    } else {
      durBadge.classList.add("hidden");
    }
  }
  if (area) area.dispatchEvent(new Event("input"));
  renderOpsSlaMonitorSummary(net);

  adminCoverageList = await getCoverageAreas();
  adminVouchersList = await getPromoVouchersConfig();
  adminBroadcastList = await getBroadcastAnnouncements();
  const promo = await getMultiMonthPromoConfig();
  const pEn = document.getElementById("opsPromoEnabled");
  const pTitle = document.getElementById("opsPromoTitle");
  const pPay = document.getElementById("opsPromoPayMonths");
  const pFree = document.getElementById("opsPromoFreeMonths");
  if (pEn) pEn.checked = Boolean(promo.enabled);
  if (pTitle) pTitle.value = promo.title || "Promo Bayar Sekaligus Hemat";
  if (pPay) pPay.value = Number(promo.payMonths || 2);
  if (pFree) pFree.value = Number(promo.freeMonths ?? 1);
  if (pEn) pEn.dispatchEvent(new Event("change"));

  renderOpsUpgradesList();
  renderOpsCoverageList();
  renderOpsReferralsList();
  renderOpsVouchersList();
  renderOpsBroadcastList();
  updateAdminOperationsBadges();
}

function renderOpsUpgradesList() {
  const el = document.getElementById("opsUpgradesList");
  if (!el) return;

  const list = adminRegistrations.filter(r => Boolean(r.pendingPackageChange));
  const stoppedEvents = [];
  adminRegistrations.forEach(cust => {
    if (cust.netflixBonus?.status === "cancelled") {
      stoppedEvents.push({
        cust,
        addonType: "netflix",
        addon: cust.netflixBonus,
        ts: cust.netflixBonus.cancelledAt ? new Date(cust.netflixBonus.cancelledAt).getTime() : 0
      });
    }
    if (cust.extraAddon?.status === "cancelled") {
      stoppedEvents.push({
        cust,
        addonType: "extra",
        addon: cust.extraAddon,
        ts: cust.extraAddon.cancelledAt ? new Date(cust.extraAddon.cancelledAt).getTime() : 0
      });
    }
  });
  stoppedEvents.sort((a, b) => b.ts - a.ts);

  if (list.length === 0 && stoppedEvents.length === 0) {
    el.innerHTML = `<div class="p-6 rounded-xl bg-slate-950/70 border border-slate-800 text-center text-slate-400">Belum ada pengajuan ubah/upgrade atau keputusan add-on H-3 dari pelanggan.</div>`;
    return;
  }

  // Pending di atas
  list.sort((a, b) => (a.pendingPackageChange.status === "pending" ? -1 : 1) - (b.pendingPackageChange.status === "pending" ? -1 : 1));

  const upgradesHtml = list.map(cust => {
    const req = cust.pendingPackageChange;
    const isPending = req.status === "pending";
    const isApproved = req.status === "approved";
    const hasNetflixReq = Boolean((req.netflixBonus && req.netflixBonus.key && req.netflixBonus.key !== "none") || (cust.netflixBonus && cust.netflixBonus.status === "active"));
    const savedCred = cust.netflixBonus?.credentials || req.netflixCredentials || {};
    const badge = isPending
      ? `<span class="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-bold uppercase">Menunggu Persetujuan</span>`
      : isApproved
        ? `<span class="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-black uppercase">Disetujui</span>`
        : `<span class="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40 text-[10px] font-bold uppercase">Ditolak</span>`;
    const sourceBadge = req.requestSource === "email_h3_button"
      ? `<span class="px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 text-[10px] font-bold"><i class="fa-solid fa-envelope mr-1"></i>Via Email H-3</span>`
      : req.requestSource === "addon_expiry_popup"
        ? `<span class="px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 text-[10px] font-bold"><i class="fa-solid fa-window-restore mr-1"></i>Via Pop-up H-3</span>`
        : "";

    return `
      <div class="p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-3">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="space-y-1">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="font-bold text-white">${cust.fullName}</span>
              <span class="text-[10px] font-mono text-cyan-300">${cust.subscriptionId || cust.ticketId}</span>
              ${badge}
              ${sourceBadge}
            </div>
            <div class="text-slate-300">
              Dari <strong class="text-slate-200">${req.currentPackageName || cust.packageName}</strong>
              &rarr; <strong class="text-emerald-300">${req.targetPackageName} (Rp ${Number(req.baseTargetPrice || req.targetPackagePrice || 0).toLocaleString("id-ID")}/bln)</strong>
              ${req.netflixBonus && req.netflixBonus.key && req.netflixBonus.key !== "none" ? `<div class="text-rose-300 font-bold text-[11px] mt-0.5"><i class="fa-solid fa-film mr-1"></i>+ ${req.netflixBonus.label} (+Rp ${Number(req.netflixBonus.price || 0).toLocaleString("id-ID")})</div>` : ""}
              ${req.extraAddon && req.extraAddon.key && req.extraAddon.key !== "none" ? `<div class="text-purple-300 font-bold text-[11px] mt-0.5"><i class="fa-solid fa-gamepad mr-1"></i>+ ${req.extraAddon.label} (+Rp ${Number(req.extraAddon.price || 0).toLocaleString("id-ID")})</div>` : ""}
              ${(req.netflixBonus?.price || req.extraAddon?.price) ? `<div class="text-[11px] text-emerald-300 font-mono mt-0.5">Total Bulan Pertama: Rp ${Number(req.totalNewPrice || req.targetPackagePrice || 0).toLocaleString("id-ID")}</div>` : ""}
            </div>
            ${req.note ? `<div class="text-[11px] text-slate-400">Catatan: "${req.note}"</div>` : ""}
          </div>
          ${isPending ? `
          <div class="flex items-center gap-2 shrink-0">
            <button type="button" data-upg-approve="${cust.ticketId}" class="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black uppercase text-[11px] transition">Setujui</button>
            <button type="button" data-upg-reject="${cust.ticketId}" class="px-3 py-1.5 rounded-lg bg-rose-950/80 hover:bg-rose-900 border border-rose-500/40 text-rose-300 font-bold text-[11px] transition">Tolak</button>
          </div>` : ""}
        </div>

        ${hasNetflixReq ? `
        <div class="p-3 rounded-xl bg-rose-950/25 border border-rose-500/30 space-y-2">
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <span class="text-[10px] font-bold uppercase tracking-wider text-rose-300"><i class="fa-solid fa-key mr-1"></i> Brankas Akun Netflix Pelanggan</span>
            ${!isPending && cust.netflixBonus?.status === "active" ? `<button type="button" data-save-nf-locker="${cust.ticketId}" class="px-2.5 py-1 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-[10px] font-black transition">Simpan Detail Netflix</button>` : `<span class="text-[10px] text-slate-400">Isi opsional sebelum klik Setujui</span>`}
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
            <input type="text" data-nf-field="${cust.ticketId}:email" value="${savedCred.email || ""}" placeholder="Email Akun Netflix" class="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono">
            <input type="text" data-nf-field="${cust.ticketId}:password" value="${savedCred.password || ""}" placeholder="Kata Sandi" class="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono">
            <input type="text" data-nf-field="${cust.ticketId}:profileName" value="${savedCred.profileName || ""}" placeholder="Nama Profil (e.g. User 1)" class="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white">
            <input type="text" data-nf-field="${cust.ticketId}:pin" value="${savedCred.pin || ""}" placeholder="PIN (4 digit)" class="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono">
          </div>
        </div>` : ""}
      </div>
    `;
  }).join("");

  const stoppedHtml = stoppedEvents.length > 0 ? `
    <div class="pt-3 border-t border-slate-800/80 space-y-2.5">
      <div class="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
        <i class="fa-solid fa-circle-stop"></i> Keputusan H-3 Pelanggan: Berhenti Netflix / YouTube (${stoppedEvents.length})
      </div>
      ${stoppedEvents.map(({ cust, addonType, addon }) => {
        const isEmail = addon.cancelledVia === "email_h3_button" || String(addon.cancelReason || "").includes("email");
        const viaLabel = isEmail ? "Tombol Email H-3" : "Pop-up Akun H-3";
        const cancelledAtStr = addon.cancelledAt
          ? new Date(addon.cancelledAt).toLocaleString("id-ID", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
          : "-";
        const cleanPhone = String(cust.phone || "").replace(/^0/, "62");
        return `
          <div class="p-3.5 rounded-xl bg-amber-950/20 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div class="space-y-1">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="font-bold text-white text-xs">${cust.fullName || "Pelanggan"}</span>
                <span class="text-[10px] font-mono text-cyan-300">${cust.subscriptionId || cust.ticketId}</span>
                <span class="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40 text-[10px] font-bold uppercase">Berhenti (${addonType === "extra" ? "YouTube / Add-on" : "Netflix"})</span>
                <span class="px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700 text-[10px] font-semibold">${viaLabel}</span>
              </div>
              <div class="text-xs text-slate-300">
                Paket: <strong class="text-amber-300">${addon.label || (addonType === "extra" ? "Add-on YouTube" : "Bonus Netflix")}</strong>
                ${addon.price ? `<span class="text-slate-400"> (Rp ${Number(addon.price).toLocaleString("id-ID")})</span>` : ""}
              </div>
              <div class="text-[11px] text-slate-400">Dihentikan otomatis pada: ${cancelledAtStr} • Status layanan: <strong class="text-emerald-300">Tidak Ditagih Lagi</strong></div>
            </div>
            ${cleanPhone ? `
              <a href="https://wa.me/${cleanPhone}" target="_blank" class="inline-flex items-center gap-1.5 text-[11px] text-emerald-300 hover:text-emerald-200 font-semibold bg-emerald-950/60 px-2.5 py-1.5 rounded-lg border border-emerald-500/30 shrink-0">
                <i class="fa-brands fa-whatsapp"></i> Hubungi
              </a>
            ` : ""}
          </div>
        `;
      }).join("")}
    </div>
  ` : "";

  el.innerHTML = (upgradesHtml || `<div class="p-4 rounded-xl bg-slate-950/70 border border-slate-800 text-center text-slate-400 text-xs">Belum ada pengajuan perpanjangan / upgrade paket aktif.</div>`) + stoppedHtml;

  const readNetflixLockerInputs = (ticketId) => {
    const getVal = (field) => el.querySelector(`[data-nf-field="${ticketId}:${field}"]`)?.value?.trim() || "";
    const email = getVal("email");
    const password = getVal("password");
    const profileName = getVal("profileName");
    const pin = getVal("pin");
    if (!email && !password && !profileName && !pin) return null;
    return { email, password, profileName, pin };
  };

  el.querySelectorAll("button[data-upg-approve], button[data-upg-reject]").forEach(btn => {
    btn.addEventListener("click", async () => {
      const approve = btn.hasAttribute("data-upg-approve");
      const ticketId = btn.getAttribute(approve ? "data-upg-approve" : "data-upg-reject");
      const cust = adminRegistrations.find(r => r.ticketId === ticketId);
      if (!cust) return;
      const token = await getAdminAuthToken();
      const netflixCredentials = approve ? readNetflixLockerInputs(ticketId) : null;
      const res = await resolvePackageChangeRequest(ticketId, cust.pendingPackageChange, approve, "", token, {
        customerEmail: cust.email || "",
        customerName: cust.fullName || "Pelanggan",
        subscriptionId: cust.subscriptionId || cust.ticketId,
        netflixCredentials
      });
      if (res.success) {
        Object.assign(cust, res.fsUpdate);
        renderOpsUpgradesList();
        updateAdminOperationsBadges();
        renderMetrics(adminRegistrations);
        renderTable();
        showToast(`Pengajuan paket "${cust.fullName}" ${approve ? "DISETUJUI & paket diperbarui!" : "ditolak."}`, approve ? "success" : "info");
      } else {
        showToast("Gagal memproses pengajuan paket.", "error");
      }
    });
  });

  el.querySelectorAll("button[data-save-nf-locker]").forEach(btn => {
    btn.addEventListener("click", async () => {
      const ticketId = btn.getAttribute("data-save-nf-locker");
      const cust = adminRegistrations.find(r => r.ticketId === ticketId);
      if (!cust) return;
      const creds = readNetflixLockerInputs(ticketId);
      if (!creds) {
        showToast("Isi minimal Email atau Nama Profil Netflix terlebih dahulu.", "warning");
        return;
      }
      const token = await getAdminAuthToken();
      const res = await saveNetflixLockerCredentials(ticketId, cust.netflixBonus, creds, token);
      if (res.success) {
        cust.netflixBonus = res.netflixBonus;
        showToast(`Brankas Akun Netflix ${cust.fullName} berhasil disimpan!`, "success");
      } else {
        showToast("Gagal menyimpan detail akun Netflix.", "error");
      }
    });
  });
}

function renderOpsCoverageList() {
  const el = document.getElementById("opsCoverageList");
  if (!el) return;
  if (adminCoverageList.length === 0) {
    el.innerHTML = `<div class="p-6 rounded-xl bg-slate-950/70 border border-slate-800 text-center text-slate-400">Belum ada data wilayah cakupan.</div>`;
    return;
  }

  el.innerHTML = adminCoverageList.map((cov, idx) => `
    <div class="p-3 rounded-xl bg-slate-950/80 border border-slate-800 flex flex-wrap items-center justify-between gap-2">
      <div class="min-w-0">
        <div class="font-bold text-white">${cov.areaName}</div>
        <div class="text-[11px] text-slate-400">${cov.note || "-"}</div>
        ${Number.isFinite(Number(cov.lat)) && Number.isFinite(Number(cov.lng))
          ? `<div class="text-[10px] font-mono text-cyan-300/90 mt-0.5"><i class="fa-solid fa-tower-broadcast mr-1"></i>BTS: ${Number(cov.lat).toFixed(4)}, ${Number(cov.lng).toFixed(4)} • Radius ${cov.radiusKm || 8} km</div>`
          : ""}
      </div>
      <div class="flex items-center gap-2">
        <select data-cov-status="${idx}" class="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-white">
          <option value="tersedia" ${cov.status === "tersedia" ? "selected" : ""}>🟢 Tersedia</option>
          <option value="terbatas" ${cov.status === "terbatas" ? "selected" : ""}>🟡 Terbatas</option>
          <option value="segera" ${cov.status === "segera" ? "selected" : ""}>🔵 Segera Hadir</option>
        </select>
        <button type="button" data-cov-del="${idx}" class="p-1.5 rounded-lg bg-rose-950/70 border border-rose-500/40 text-rose-300 hover:bg-rose-900">
          <i class="fa-regular fa-trash-can"></i>
        </button>
      </div>
    </div>
  `).join("");

  el.querySelectorAll("select[data-cov-status]").forEach(sel => {
    sel.addEventListener("change", async () => {
      const idx = parseInt(sel.getAttribute("data-cov-status"), 10);
      if (!adminCoverageList[idx]) return;
      adminCoverageList[idx].status = sel.value;
      const token = await getAdminAuthToken();
      await saveCoverageAreas(adminCoverageList, token);
      showToast(`Status area "${adminCoverageList[idx].areaName}" diperbarui!`, "success");
    });
  });

  el.querySelectorAll("button[data-cov-del]").forEach(btn => {
    btn.addEventListener("click", async () => {
      const idx = parseInt(btn.getAttribute("data-cov-del"), 10);
      adminCoverageList.splice(idx, 1);
      const token = await getAdminAuthToken();
      await saveCoverageAreas(adminCoverageList, token);
      renderOpsCoverageList();
      showToast("Wilayah dihapus dari daftar cakupan.", "info");
    });
  });
}

function renderOpsReferralsList() {
  const boostEl = document.getElementById("opsLoyaltyBoostList");
  if (boostEl) {
    const turboRequests = adminRegistrations.filter(r => Boolean(r.turboBoostRequest));
    if (turboRequests.length === 0) {
      boostEl.innerHTML = "";
    } else {
      boostEl.innerHTML = `
        <div class="text-[11px] font-bold text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
          <i class="fa-solid fa-bolt"></i> Permintaan Turbo Boost (+50 Mbps / 3 Hari)
        </div>
        ${turboRequests.map(cust => {
          const tb = cust.turboBoostRequest || {};
          const st = String(tb.status || "pending").toLowerCase();
          const wallet = computeCustomerLoyaltyWallet(cust, []);
          return `
            <div class="p-3.5 rounded-xl bg-amber-950/25 border border-amber-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div class="min-w-0 space-y-1">
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="font-bold text-white">${cust.fullName}</span>
                  <span class="text-[10px] font-mono text-cyan-300">${cust.subscriptionId || cust.ticketId}</span>
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${st === "active" ? "bg-emerald-950 text-emerald-300 border border-emerald-500/40" : st === "completed" ? "bg-slate-800 text-slate-300" : "bg-amber-500 text-slate-950"}">${st === "active" ? "Turbo Aktif" : st === "completed" ? "Selesai" : "Menunggu Aktivasi"}</span>
                </div>
                <div class="text-[11px] text-slate-300">
                  Paket: <strong>${cust.packageSpeed || "-"}</strong> &rarr; +${tb.boostMbps || 50} Mbps (${tb.durationDays || 3} Hari) • Poin Terkini: <strong>${wallet.availablePoints}</strong>
                </div>
              </div>
              <div class="flex items-center gap-2 shrink-0">
                ${st === "pending"
                  ? `<button type="button" data-turbo-activate="${cust.ticketId}" class="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-[11px] uppercase transition"><i class="fa-solid fa-bolt mr-1"></i>Aktifkan 3 Hari</button>`
                  : st === "active"
                    ? `<button type="button" data-turbo-complete="${cust.ticketId}" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 font-bold text-[11px] transition">Tandai Selesai</button>`
                    : ""}
              </div>
            </div>
          `;
        }).join("")}
      `;

      boostEl.querySelectorAll("[data-turbo-activate]").forEach(btn => {
        btn.addEventListener("click", async () => {
          const ticket = btn.getAttribute("data-turbo-activate");
          const cust = adminRegistrations.find(c => c.ticketId === ticket);
          if (!cust) return;
          const token = await getAdminAuthToken();
          const res = await resolveCustomerTurboBoost(ticket, "active", cust.turboBoostRequest, token);
          if (res.success) {
            cust.turboBoostRequest = res.turboBoostRequest;
            renderOpsReferralsList();
            updateAdminOperationsBadges();
            showToast(`Turbo Boost +50 Mbps untuk ${cust.fullName} diaktifkan selama 3 hari!`, "success");
          } else {
            showToast("Gagal mengaktifkan Turbo Boost.", "error");
          }
        });
      });

      boostEl.querySelectorAll("[data-turbo-complete]").forEach(btn => {
        btn.addEventListener("click", async () => {
          const ticket = btn.getAttribute("data-turbo-complete");
          const cust = adminRegistrations.find(c => c.ticketId === ticket);
          if (!cust) return;
          const token = await getAdminAuthToken();
          const res = await resolveCustomerTurboBoost(ticket, "completed", cust.turboBoostRequest, token);
          if (res.success) {
            cust.turboBoostRequest = res.turboBoostRequest;
            renderOpsReferralsList();
            updateAdminOperationsBadges();
            showToast(`Turbo Boost ${cust.fullName} ditandai selesai.`, "info");
          }
        });
      });
    }
  }

  const el = document.getElementById("opsReferralsList");
  if (!el) return;
  const refChildren = adminRegistrations.filter(r => Boolean(r.referredByCode));

  if (refChildren.length === 0) {
    el.innerHTML = `<div class="p-6 rounded-xl bg-slate-950/70 border border-slate-800 text-center text-slate-400">Belum ada pendaftar baru yang menggunakan kode referral pelanggan.</div>`;
    return;
  }

  el.innerHTML = refChildren.map(child => {
    const codeUpper = String(child.referredByCode || "").toUpperCase();
    const referrer = adminRegistrations.find(c => getCustomerReferralCode(c) === codeUpper);
    const granted = Boolean(child.referralRewardGrantedFor);

    return `
      <div class="p-3.5 sm:p-4 rounded-xl bg-slate-950/80 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div class="space-y-1 min-w-0">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="font-bold text-white">${child.fullName}</span>
            <span class="text-[10px] font-mono text-cyan-300">${child.ticketId}</span>
            <span class="px-2 py-0.5 rounded bg-purple-950 text-purple-300 border border-purple-500/40 font-mono text-[10px] font-bold">Kode: ${codeUpper}</span>
          </div>
          <div class="text-[11px] text-slate-300 break-words">
            Pengajak: <strong class="text-emerald-300">${referrer ? `${referrer.fullName} (${referrer.subscriptionId || referrer.ticketId})` : "Kode pengajak tidak ditemukan"}</strong>
          </div>
        </div>
        <div class="shrink-0">
          ${granted
            ? `<span class="inline-flex items-center px-3 py-1.5 rounded-lg bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 font-bold text-[11px]"><i class="fa-solid fa-check mr-1.5"></i>Diskon 1x Rp 20.000 Diberikan</span>`
            : referrer
              ? `<button type="button" data-grant-ref="${child.ticketId}" data-referrer="${referrer.ticketId}" class="w-full sm:w-auto px-3 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-[11px] uppercase transition">Beri Diskon 1x Rp 20.000 ke Pengajak</button>`
              : `<span class="text-[11px] text-rose-400">Pengajak invalid</span>`
          }
        </div>
      </div>
    `;
  }).join("");

  el.querySelectorAll("button[data-grant-ref]").forEach(btn => {
    btn.addEventListener("click", async () => {
      const childTicket = btn.getAttribute("data-grant-ref");
      const referrerTicket = btn.getAttribute("data-referrer");
      const referrer = adminRegistrations.find(c => c.ticketId === referrerTicket);
      const child = adminRegistrations.find(c => c.ticketId === childTicket);
      if (!referrer || !child) return;

      const token = await getAdminAuthToken();
      const res = await grantReferralReward(childTicket, referrer, token);
      if (res.success) {
        referrer.referralRewardCount = res.nextCount;
        child.referralRewardGrantedFor = true;
        renderOpsReferralsList();
        updateAdminOperationsBadges();
        showToast(`Kupon diskon Rp 20.000 berhasil diberikan ke ${referrer.fullName}!`, "success", 4000);
      } else {
        showToast("Gagal memberikan bonus referral.", "error");
      }
    });
  });
}

function renderOpsBroadcastList() {
  const el = document.getElementById("opsBroadcastList");
  if (!el) return;
  if (adminBroadcastList.length === 0) {
    el.innerHTML = `<div class="p-6 rounded-xl bg-slate-950/70 border border-slate-800 text-center text-slate-400">Belum ada pengumuman broadcast. Buat pengumuman di form atas.</div>`;
    return;
  }

  el.innerHTML = adminBroadcastList.map((bc, idx) => {
    const isActive = bc.active !== false;
    const catColors = {
      maintenance: "bg-amber-950 text-amber-300 border-amber-500/40",
      warning: "bg-rose-950 text-rose-300 border-rose-500/40",
      promo: "bg-emerald-950 text-emerald-300 border-emerald-500/40",
      info: "bg-cyan-950 text-cyan-300 border-cyan-500/40"
    };
    const ts = bc.createdAt ? new Date(bc.createdAt).toLocaleString("id-ID", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "-";
    return `
      <div class="p-3.5 rounded-xl bg-slate-950/85 border ${isActive ? "border-cyan-500/35" : "border-slate-800 opacity-70"} space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2 min-w-0">
            <span class="px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${catColors[bc.category] || catColors.info}">${bc.category || "info"}</span>
            <span class="font-bold text-white truncate">${bc.title}</span>
            <span class="px-2 py-0.5 rounded bg-slate-900 text-slate-300 text-[10px] font-mono">${bc.targetLabel || "Semua"}</span>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button type="button" data-bc-toggle="${idx}" class="px-2.5 py-1 rounded-lg ${isActive ? "bg-emerald-950 border-emerald-500/40 text-emerald-300" : "bg-slate-900 border-slate-700 text-slate-400"} border text-[10px] font-bold transition">${isActive ? "Banner Aktif" : "Nonaktif"}</button>
            <button type="button" data-bc-del="${idx}" class="p-1.5 rounded-lg bg-rose-950/70 border border-rose-500/40 text-rose-300 hover:bg-rose-900"><i class="fa-regular fa-trash-can"></i></button>
          </div>
        </div>
        <p class="text-slate-300 leading-relaxed whitespace-pre-line">${bc.message}</p>
        <div class="text-[10px] font-mono text-slate-500">${ts}</div>
      </div>
    `;
  }).join("");

  el.querySelectorAll("[data-bc-toggle]").forEach(btn => {
    btn.addEventListener("click", async () => {
      const idx = parseInt(btn.getAttribute("data-bc-toggle"), 10);
      if (!adminBroadcastList[idx]) return;
      adminBroadcastList[idx].active = !(adminBroadcastList[idx].active !== false);
      const token = await getAdminAuthToken();
      await saveBroadcastAnnouncements(adminBroadcastList, token);
      renderOpsBroadcastList();
      updateAdminOperationsBadges();
      showToast("Status banner broadcast diperbarui.", "info");
    });
  });

  el.querySelectorAll("[data-bc-del]").forEach(btn => {
    btn.addEventListener("click", async () => {
      const idx = parseInt(btn.getAttribute("data-bc-del"), 10);
      adminBroadcastList.splice(idx, 1);
      const token = await getAdminAuthToken();
      await saveBroadcastAnnouncements(adminBroadcastList, token);
      renderOpsBroadcastList();
      updateAdminOperationsBadges();
      showToast("Broadcast dihapus.", "info");
    });
  });
}

function renderOpsSlaMonitorSummary(netStatus = null) {
  const el = document.getElementById("opsSlaMonitorBox");
  if (!el) return;
  const activeCusts = adminRegistrations.filter(c => ["selesai", "aktif", "terverifikasi"].includes(String(c.status || "").toLowerCase()));
  const slaEntries = activeCusts.map(cust => ({
    cust,
    sla: computeCustomerSlaUptimeStats(cust, netStatus, [])
  }));

  const tested = slaEntries.filter(x => x.sla.totalTests > 0);
  const avgUptime = slaEntries.length > 0
    ? (slaEntries.reduce((s, x) => s + x.sla.uptimePercent, 0) / slaEntries.length).toFixed(2)
    : "100.00";
  const avgPing = tested.length > 0
    ? Math.round(tested.reduce((s, x) => s + x.sla.avgPingMs, 0) / tested.length)
    : 0;
  const avgDl = tested.length > 0
    ? (tested.reduce((s, x) => s + x.sla.avgDownloadMbps, 0) / tested.length).toFixed(1)
    : "0";
  const compCount = adminRegistrations.reduce((sum, c) => {
    const map = c?.slaCompensations && typeof c.slaCompensations === "object" ? Object.keys(c.slaCompensations).length : 0;
    return sum + map;
  }, 0);

  el.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2">
      <span class="font-extrabold text-cyan-300 text-xs sm:text-sm flex items-center gap-1.5">
        <i class="fa-solid fa-heart-pulse"></i> Monitor SLA &amp; Uptime Pelanggan Global
      </span>
      <span class="px-2.5 py-0.5 rounded-full bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 font-mono text-[10px] font-bold">Avg Uptime ${avgUptime}%</span>
    </div>
    <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
      <div class="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
        <span class="text-[10px] text-slate-400 block">Rata-rata SLA Uptime</span>
        <strong class="text-sm font-black text-emerald-400 font-mono">${avgUptime}%</strong>
      </div>
      <div class="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
        <span class="text-[10px] text-slate-400 block">Rata-rata Ping Jaringan</span>
        <strong class="text-sm font-black text-cyan-300 font-mono">${avgPing > 0 ? `${avgPing} ms` : "-"}</strong>
      </div>
      <div class="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
        <span class="text-[10px] text-slate-400 block">Rata-rata Speed Terukur</span>
        <strong class="text-sm font-black text-white font-mono">${Number(avgDl) > 0 ? `${avgDl} Mbps` : "-"}</strong>
      </div>
      <div class="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
        <span class="text-[10px] text-slate-400 block">Kupon Kompensasi Rp 5rb</span>
        <strong class="text-sm font-black text-amber-300 font-mono">${compCount} Diterbitkan</strong>
      </div>
    </div>
    ${tested.length > 0 ? `
      <div class="space-y-1.5 pt-1">
        <div class="text-[11px] font-bold text-slate-300">Sampel Kualitas Pelanggan Terbaru:</div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          ${tested.slice(0, 4).map(({ cust, sla }) => `
            <div class="p-2.5 rounded-xl bg-slate-900/70 border border-slate-800 flex items-center justify-between gap-2">
              <div class="min-w-0">
                <div class="font-bold text-white truncate">${cust.fullName}</div>
                <div class="text-[10px] font-mono text-slate-400 truncate">${sla.avgDownloadMbps} Mbps • Ping ${sla.avgPingMs} ms</div>
              </div>
              <span class="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold shrink-0 ${sla.slaTone === "rose" ? "bg-rose-950 text-rose-300" : sla.slaTone === "amber" ? "bg-amber-950 text-amber-300" : "bg-emerald-950 text-emerald-300"}">${sla.uptimePercent}%</span>
            </div>
          `).join("")}
        </div>
      </div>
    ` : `<div class="text-[11px] text-slate-400 italic">Pelanggan dapat mengukur stabilitas harian dari menu Kelola WiFi -> Speed Test &amp; SLA Monitor.</div>`}
  `;
}

// ============================================================================
// 8. FULL-SCREEN LIVE CHAT CUSTOMER SERVICE (WHATSAPP STYLE + REPLY + AUTO 5M)
// ============================================================================
let adminCsChats = [];
let selectedAdminCsTicketId = "";
let adminCsReplyTarget = null;
let unsubAdminCs = null;
let adminCsTimerInterval = null;
let adminCsSearchQuery = "";
let lastAdminWatchdogPingAt = 0;
let lastRenderedAdminCsSignature = "";

function escapeAdminHtml(str) {
  return String(str ?? "").replace(/[&<>"']/g, s => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[s]));
}

function formatAdminCsCountdown(ms) {
  const safeSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(safeSec / 60);
  const s = safeSec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function stopAdminCsLiveChat() {
  if (typeof unsubAdminCs === "function") {
    try { unsubAdminCs(); } catch {}
  }
  unsubAdminCs = null;
  if (adminCsTimerInterval) {
    clearInterval(adminCsTimerInterval);
    adminCsTimerInterval = null;
  }
  adminCsChats = [];
  selectedAdminCsTicketId = "";
  adminCsReplyTarget = null;
}

function initAdminCsLiveChat() {
  if (typeof unsubAdminCs === "function") return;
  unsubAdminCs = subscribeAllAdminCsChats((list) => {
    adminCsChats = Array.isArray(list) ? list : [];
    updateAdminCsBadgesAndTimers();
    renderAdminCsSidebar();
    renderAdminCsActiveConversation();
  });
  if (!adminCsTimerInterval) {
    adminCsTimerInterval = setInterval(updateAdminCsBadgesAndTimers, 1000);
  }
}

function setAdminCsReplyPreview(msgObj) {
  adminCsReplyTarget = msgObj ? {
    id: msgObj.id || "",
    sender: msgObj.sender || "",
    senderName: msgObj.senderName || (msgObj.sender === "admin" ? "Admin CS Ashtatic" : "Pelanggan"),
    text: msgObj.text || ""
  } : null;

  const previewEl = document.getElementById("adminCsReplyPreview");
  const senderEl = document.getElementById("adminCsReplySender");
  const textEl = document.getElementById("adminCsReplyText");
  if (!previewEl) return;

  if (!adminCsReplyTarget) {
    previewEl.classList.add("hidden");
    return;
  }
  if (senderEl) senderEl.innerText = adminCsReplyTarget.senderName;
  if (textEl) textEl.innerText = adminCsReplyTarget.text;
  previewEl.classList.remove("hidden");
  document.getElementById("adminCsReplyInput")?.focus();
}

function updateAdminCsBadgesAndTimers() {
  const badgeBtn = document.getElementById("adminCsBadgeCount");
  const activeTotalBadge = document.getElementById("adminCsActiveTotalBadge");
  const totalUnread = adminCsChats.reduce((acc, c) => acc + Number(c.unreadByAdmin || 0), 0);
  const badgeVal = totalUnread > 0 ? totalUnread : adminCsChats.length;
  if (badgeBtn) {
    badgeBtn.innerText = String(badgeVal);
    badgeBtn.classList.toggle("hidden", badgeVal <= 0);
  }
  if (activeTotalBadge) {
    activeTotalBadge.innerText = `${adminCsChats.length} Aktif`;
  }

  const nowMs = Date.now();
  let needsWatchdog = false;
  for (const chat of adminCsChats) {
    const lastMs = Number(chat.lastMessageAtMs || 0);
    const lastSender = String(chat.lastMessageSender || "").toLowerCase();
    if (!lastMs) continue;
    const elapsed = nowMs - lastMs;
    if (lastSender === "admin" && elapsed >= CS_FIVE_MINUTE_MS) {
      needsWatchdog = true;
      break;
    }
    if (elapsed >= CS_TWO_MINUTE_MS && chat.twoMinReminderSentForTurn !== chat.turnId) {
      needsWatchdog = true;
      break;
    }
  }
  if (needsWatchdog && nowMs - lastAdminWatchdogPingAt > 15000) {
    lastAdminWatchdogPingAt = nowMs;
    triggerCsWatchdog();
  }

  // Update countdown timer di header percakapan aktif
  const activeChat = adminCsChats.find(c => c.ticketId === selectedAdminCsTicketId);
  const timerEl = document.getElementById("adminCsHeaderTimer");
  if (timerEl) {
    if (!activeChat) {
      timerEl.classList.add("hidden");
    } else {
      const lastMs = Number(activeChat.lastMessageAtMs || 0);
      const lastSender = String(activeChat.lastMessageSender || "").toLowerCase();
      const elapsed = Math.max(0, nowMs - lastMs);
      if (lastSender === "admin" && lastMs > 0) {
        const remMs = Math.max(0, CS_FIVE_MINUTE_MS - elapsed);
        timerEl.innerText = `Sisa ${formatAdminCsCountdown(remMs)}`;
        timerEl.className = `px-2 sm:px-2.5 py-1 rounded-full font-mono text-[10px] font-bold whitespace-nowrap shrink-0 ${
          remMs <= 60000
            ? "bg-rose-950/90 border border-rose-500/60 text-rose-300"
            : "bg-amber-950/90 border border-amber-500/50 text-amber-300"
        }`;
      } else {
        timerEl.innerText = `Menunggu ${formatAdminCsCountdown(elapsed)}`;
        timerEl.className = "px-2 sm:px-2.5 py-1 rounded-full bg-cyan-950/90 border border-cyan-500/50 text-cyan-300 font-mono text-[10px] font-bold whitespace-nowrap shrink-0";
      }
    }
  }
}

function renderAdminCsSidebar() {
  const listEl = document.getElementById("adminCsChatList");
  if (!listEl) return;
  const q = adminCsSearchQuery.trim().toLowerCase();
  const filtered = adminCsChats.filter(c => {
    if (!q) return true;
    const hay = `${c.customerName || ""} ${c.subscriptionId || ""} ${c.ticketId || ""} ${c.customerPhone || ""}`.toLowerCase();
    return hay.includes(q);
  });

  if (filtered.length === 0) {
    listEl.innerHTML = `<div class="p-6 text-center text-xs text-slate-400">Belum ada percakapan Customer Service yang sedang aktif.</div>`;
    return;
  }

  listEl.innerHTML = filtered.map(c => {
    const isSelected = c.ticketId === selectedAdminCsTicketId;
    const unread = Number(c.unreadByAdmin || 0);
    const timeLabel = c.lastMessageAtIso
      ? new Date(c.lastMessageAtIso).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })
      : "-";
    const lastPrefix = c.lastMessageSender === "admin" ? "Anda: " : "";
    const statusDot = c.lastMessageSender === "customer"
      ? `<span class="px-1.5 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-500/40 text-[9px] font-bold">Perlu Balas</span>`
      : `<span class="px-1.5 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-500/40 text-[9px] font-bold">Auto 5m</span>`;

    return `
      <button type="button" data-cs-ticket="${escapeAdminHtml(c.ticketId)}" class="w-full text-left px-3.5 py-3 flex items-start justify-between gap-2.5 transition ${isSelected ? "bg-[#2a3942]" : "hover:bg-[#1a262d]"}">
        <div class="w-10 h-10 rounded-full bg-gradient-to-br from-emerald-500 to-cyan-500 text-slate-950 font-black flex items-center justify-center shrink-0 text-sm">
          ${escapeAdminHtml(String(c.customerName || "P").charAt(0).toUpperCase())}
        </div>
        <div class="min-w-0 flex-1">
          <div class="flex items-center justify-between gap-1.5">
            <span class="font-bold text-white text-xs sm:text-sm truncate">${escapeAdminHtml(c.customerName || "Pelanggan")}</span>
            <span class="text-[10px] font-mono text-slate-400 shrink-0">${escapeAdminHtml(timeLabel)}</span>
          </div>
          <div class="text-[10px] text-cyan-300 font-mono truncate">${escapeAdminHtml(c.subscriptionId || c.ticketId)} • ${escapeAdminHtml(c.customerPhone || "-")}</div>
          <div class="flex items-center justify-between gap-1.5 mt-1">
            <span class="text-xs text-slate-300 truncate">${escapeAdminHtml(lastPrefix + (c.lastMessageText || ""))}</span>
            <div class="flex items-center gap-1 shrink-0">
              ${statusDot}
              ${unread > 0 ? `<span class="px-1.5 py-0.5 rounded-full bg-emerald-500 text-slate-950 font-black text-[10px]">${unread}</span>` : ""}
            </div>
          </div>
        </div>
      </button>
    `;
  }).join("");

  listEl.querySelectorAll("[data-cs-ticket]").forEach(btn => {
    btn.addEventListener("click", () => {
      openAdminCsConversation(btn.getAttribute("data-cs-ticket"));
    });
  });
}

function openAdminCsConversation(ticketId) {
  selectedAdminCsTicketId = String(ticketId || "").toUpperCase();
  lastRenderedAdminCsSignature = "";
  setAdminCsReplyPreview(null);

  const sidebar = document.getElementById("adminCsSidebar");
  const chatPane = document.getElementById("adminCsChatPane");
  if (sidebar && window.innerWidth < 768) {
    sidebar.classList.add("hidden");
  }
  if (chatPane) {
    chatPane.classList.remove("hidden");
    chatPane.classList.add("flex");
  }

  markCsChatRead(selectedAdminCsTicketId, "admin");
  renderAdminCsSidebar();
  renderAdminCsActiveConversation();
  updateAdminCsBadgesAndTimers();
}

function renderAdminCsActiveConversation() {
  const emptyEl = document.getElementById("adminCsEmptyState");
  const wrapEl = document.getElementById("adminCsActiveChatWrap");
  const msgArea = document.getElementById("adminCsMessagesArea");
  const chat = adminCsChats.find(c => c.ticketId === selectedAdminCsTicketId);

  if (!chat) {
    lastRenderedAdminCsSignature = "";
    if (emptyEl) emptyEl.classList.remove("hidden");
    if (wrapEl) wrapEl.classList.add("hidden");
    document.getElementById("adminCsSidebar")?.classList.remove("hidden");
    if (window.innerWidth < 768) {
      const chatPane = document.getElementById("adminCsChatPane");
      if (chatPane) chatPane.classList.add("hidden");
    }
    return;
  }

  if (emptyEl) emptyEl.classList.add("hidden");
  if (wrapEl) {
    wrapEl.classList.remove("hidden");
    wrapEl.classList.add("flex");
  }

  const nameEl = document.getElementById("adminCsHeaderName");
  const subEl = document.getElementById("adminCsHeaderSubId");
  const metaEl = document.getElementById("adminCsHeaderMeta");
  if (nameEl) nameEl.innerText = chat.customerName || "Pelanggan";
  if (subEl) subEl.innerText = chat.subscriptionId || chat.ticketId;
  if (metaEl) metaEl.innerText = `${chat.customerPhone || "-"} • ${chat.customerEmail || "Email tidak tersedia"} • ${chat.packageName || "-"}`;

  if (Number(chat.unreadByAdmin || 0) > 0) {
    markCsChatRead(chat.ticketId, "admin");
  }

  const messages = Array.isArray(chat.messages) ? chat.messages : [];
  if (!msgArea) return;

  const sig = `${chat.ticketId}|${messages.length}|${chat.lastMessageId || ""}`;
  if (sig === lastRenderedAdminCsSignature) return;
  lastRenderedAdminCsSignature = sig;

  msgArea.innerHTML = messages.map(m => {
    const isAdminMsg = String(m.sender || "").toLowerCase() === "admin";
    const timeText = m.createdAtIso
      ? new Date(m.createdAtIso).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })
      : "";
    const quoteHtml = m.replyTo && m.replyTo.text
      ? `<div class="mb-1.5 px-2.5 py-1.5 rounded-lg bg-black/25 border-l-4 ${isAdminMsg ? "border-emerald-300" : "border-cyan-400"} text-[11px] min-w-0">
           <div class="font-bold ${isAdminMsg ? "text-emerald-200" : "text-cyan-300"} truncate">${escapeAdminHtml(m.replyTo.senderName || "Pesan")}</div>
           <div class="text-slate-200/90 line-clamp-2 break-words [overflow-wrap:anywhere]">${escapeAdminHtml(m.replyTo.text)}</div>
         </div>`
      : "";

    return `
      <div class="flex min-w-0 ${isAdminMsg ? "justify-end" : "justify-start"}">
        <div class="max-w-[88%] sm:max-w-[72%] min-w-0 rounded-2xl px-3.5 py-2.5 shadow ${
          isAdminMsg
            ? "bg-[#005c4b] text-white rounded-tr-sm border border-emerald-400/25"
            : "bg-[#202c33] text-slate-100 rounded-tl-sm border border-slate-700/80"
        }">
          <div class="flex items-center justify-between gap-3 mb-1">
            <span class="text-[10px] font-bold truncate ${isAdminMsg ? "text-emerald-200" : "text-cyan-300"}">
              ${isAdminMsg ? "Admin CS (Anda)" : escapeAdminHtml(chat.customerName || "Pelanggan")}
            </span>
            <button type="button" data-admin-cs-reply="${escapeAdminHtml(m.id || "")}" class="text-[10px] font-semibold text-slate-300/85 hover:text-white px-1.5 py-0.5 rounded bg-black/15 flex items-center gap-1 shrink-0 touch-manipulation transition">
              <i class="fa-solid fa-reply text-[9px]"></i> Balas
            </button>
          </div>
          ${quoteHtml}
          <div class="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">${escapeAdminHtml(m.text || "")}</div>
          <div class="mt-1 text-right text-[10px] text-slate-300/75 font-mono">${escapeAdminHtml(timeText)}</div>
        </div>
      </div>
    `;
  }).join("");

  msgArea.querySelectorAll("[data-admin-cs-reply]").forEach(btn => {
    btn.addEventListener("click", () => {
      const msgId = btn.getAttribute("data-admin-cs-reply");
      const found = messages.find(x => String(x.id) === String(msgId));
      if (found) {
        setAdminCsReplyPreview({
          ...found,
          senderName: found.sender === "admin" ? "Admin CS Ashtatic" : (chat.customerName || "Pelanggan")
        });
      }
    });
  });

  msgArea.scrollTop = msgArea.scrollHeight;
}

document.addEventListener("DOMContentLoaded", () => {
  const modal = document.getElementById("adminCsModal");
  const btnOpen = document.getElementById("btnOpenCsChatModal");
  const btnClose = document.getElementById("btnCloseAdminCsModal");
  const searchInput = document.getElementById("adminCsSearchInput");
  const btnBackMobile = document.getElementById("btnAdminCsBackToList");
  const btnEndChat = document.getElementById("btnAdminCsEndChat");
  const replyForm = document.getElementById("adminCsReplyForm");
  const replyInput = document.getElementById("adminCsReplyInput");
  const btnSend = document.getElementById("btnAdminCsSend");
  const btnCancelReply = document.getElementById("btnCancelAdminCsReply");

  const syncAdminCsViewportHeight = () => {
    if (!modal || modal.classList.contains("hidden")) return;
    if (window.visualViewport) {
      modal.style.height = `${window.visualViewport.height}px`;
    } else {
      modal.style.height = "";
    }
  };
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", syncAdminCsViewportHeight);
  }

  if (btnOpen && modal) {
    btnOpen.addEventListener("click", () => {
      modal.classList.remove("hidden");
      document.body.style.overflow = "hidden";
      syncAdminCsViewportHeight();
      renderAdminCsSidebar();
      renderAdminCsActiveConversation();
    });
  }

  if (btnClose && modal) {
    btnClose.addEventListener("click", () => {
      modal.classList.add("hidden");
      modal.style.height = "";
      document.body.style.overflow = "";
    });
  }

  if (searchInput) {
    searchInput.addEventListener("input", () => {
      adminCsSearchQuery = searchInput.value || "";
      renderAdminCsSidebar();
    });
  }

  if (btnBackMobile) {
    btnBackMobile.addEventListener("click", () => {
      selectedAdminCsTicketId = "";
      lastRenderedAdminCsSignature = "";
      document.getElementById("adminCsSidebar")?.classList.remove("hidden");
      const chatPane = document.getElementById("adminCsChatPane");
      if (chatPane) chatPane.classList.add("hidden");
      renderAdminCsSidebar();
    });
  }

  if (btnCancelReply) {
    btnCancelReply.addEventListener("click", () => setAdminCsReplyPreview(null));
  }

  const autoResizeAdminInput = () => {
    if (!replyInput) return;
    replyInput.style.height = "auto";
    replyInput.style.height = `${Math.min(replyInput.scrollHeight, 112)}px`;
  };

  if (replyInput) {
    replyInput.addEventListener("input", autoResizeAdminInput);
    replyInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        replyForm?.requestSubmit();
      }
    });
  }

  if (replyForm) {
    replyForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const chat = adminCsChats.find(c => c.ticketId === selectedAdminCsTicketId);
      const text = String(replyInput?.value || "").trim();
      if (!chat || !text) return;

      const replySnap = adminCsReplyTarget ? { ...adminCsReplyTarget } : null;
      if (replyInput) {
        replyInput.value = "";
        replyInput.style.height = "auto";
      }
      setAdminCsReplyPreview(null);
      if (btnSend) btnSend.disabled = true;

      try {
        const res = await sendCsChatMessage({
          ticketId: chat.ticketId,
          subscriptionId: chat.subscriptionId || chat.ticketId,
          customerName: chat.customerName || "Pelanggan",
          customerPhone: chat.customerPhone || "-",
          customerEmail: chat.customerEmail || "",
          packageName: chat.packageName || "-",
          sender: "admin",
          senderName: "Admin CS Ashtatic",
          text,
          replyTo: replySnap,
          existingChat: chat
        });
        if (!res?.success) {
          if (replyInput) {
            replyInput.value = text;
            autoResizeAdminInput();
          }
          showToast("Gagal mengirim balasan CS.", "error");
        }
      } finally {
        if (btnSend) btnSend.disabled = false;
        replyInput?.focus();
      }
    });
  }

  if (btnEndChat) {
    btnEndChat.addEventListener("click", async () => {
      const chat = adminCsChats.find(c => c.ticketId === selectedAdminCsTicketId);
      if (!chat) return;
      const confirmed = await showCustomConfirm({
        title: "Akhiri & Hapus Percakapan CS?",
        message: `Sesi chat ${chat.customerName || "Pelanggan"} (${chat.subscriptionId || chat.ticketId}) akan diakhiri, transkrip lengkap dikirim ke email pelanggan & admin, lalu dihapus permanen dari Firebase.`,
        confirmText: "Ya, Akhiri & Hapus",
        cancelText: "Batal",
        tone: "danger"
      });
      if (!confirmed) return;

      btnEndChat.disabled = true;
      const token = await getAdminAuthToken();
      const res = await endCsConversation({
        ticketId: chat.ticketId,
        endedBy: "admin",
        chatSnapshot: chat,
        authToken: token
      });
      btnEndChat.disabled = false;

      if (res?.success) {
        selectedAdminCsTicketId = "";
        showToast("Percakapan CS diakhiri, transkrip dikirim ke email, & dihapus permanen!", "success", 4500);
      } else {
        showToast("Gagal mengakhiri percakapan CS.", "error");
      }
    });
  }
});
