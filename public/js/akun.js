// Ashtatic Internet Solution - Akun Pelanggan, Tagihan Bulanan, Lapor Gangguan & Kelola WiFi
import {
  loginCustomerByPhone,
  trackRegistration,
  getPaymentHistory,
  savePaymentTransaction,
  updatePaymentTransaction,
  generateMonthlyBills,
  getQrisActivationStatus,
  calculateSubscriptionDuration,
  submitNetworkReport,
  getReportsBySubscription,
  submitReportRating,
  saveWifiConfiguration,
  saveWifiDevices,
  subscribeCustomerRecord,
  fetchLiveNetworkDevices,
  mergeLiveWithSavedDevices,
  isCloudWifiSyncFresh,
  runNetworkSpeedTest,
  mountNetworkStatusBanner,
  renderWifiQrToElement,
  downloadWifiQrCardPng,
  downloadCustomerMemberCardPng,
  evaluateSpeedDiagnostics,
  saveCustomerSpeedTestHistory,
  OFFICIAL_PACKAGES,
  NETFLIX_BONUS_PLANS,
  getNetflixBonusPlan,
  EXTRA_ENTERTAINMENT_PLANS,
  getExtraAddonPlan,
  submitPackageChangeRequest,
  updateCustomerAccountEmail,
  stopCustomerAddon,
  notifyAddonExpiryH3Email,
  notifyAdminAddonDecisionEmail,
  getMultiMonthPromoConfig,
  buildMultiMonthPromoBundle,
  getPromoVouchersConfig,
  evaluateVoucherDiscount,
  updateCustomerBackupPhone,
  saveCustomerAccountPin,
  syncAutoIsolationStatus,
  subscribeCustomerCsChat,
  getCustomerCsChatSnapshot,
  sendCsChatMessage,
  markCsChatRead,
  endCsConversation,
  triggerCsWatchdog,
  CS_TWO_MINUTE_MS,
  CS_FIVE_MINUTE_MS,
  getCustomerReferralCode,
  getCustomerReferralCredits,
  REFERRAL_DISCOUNT_AMOUNT,
  LATE_FEE_AMOUNT,
  subscribeBroadcastAnnouncements,
  doesBroadcastMatchCustomer,
  triggerBrowserPwaNotification,
  computeCustomerLoyaltyWallet,
  getMergedCustomerVouchers,
  redeemCustomerLoyaltyReward,
  LOYALTY_REWARDS,
  getNetworkStatus,
  subscribeNetworkStatus,
  computeCustomerSlaUptimeStats,
  SLA_COMPENSATION_AMOUNT
} from "./firebase-config.js";
import { showToast } from "./toast.js";

const OFFICIAL_CS_PHONE = "62895393903656";

const SESSION_PHONE_KEY = "ashtatic_account_phone";
const SESSION_TICKET_KEY = "ashtatic_account_ticket";
const SESSION_ACCOUNTS_CACHE_KEY = "ashtatic_account_cache";
const SESSION_PIN_VERIFIED_KEY = "ashtatic_account_pin_verified_v1";
const ONE_HOUR_MS = 60 * 60 * 1000;

document.addEventListener("DOMContentLoaded", () => {
  mountNetworkStatusBanner("globalNetworkStatusBanner");
  // Sections
  const loginSection = document.getElementById("accountLoginSection");
  const dashboardSection = document.getElementById("accountDashboardSection");

  // Login Elements
  const loginForm = document.getElementById("accountLoginForm");
  const loginPhoneInput = document.getElementById("loginPhoneInput");
  const btnLoginAccount = document.getElementById("btnLoginAccount");
  const loginErrorBox = document.getElementById("loginErrorBox");
  const loginErrorText = document.getElementById("loginErrorText");

  // Account Controls
  const multiAccountSelect = document.getElementById("multiAccountSelect");
  const btnRefreshAccount = document.getElementById("btnRefreshAccount");
  const btnLogoutAccount = document.getElementById("btnLogoutAccount");

  // Tabs & Panels
  const tabBtns = document.querySelectorAll(".acc-tab-btn");
  const panelMonthlyBills = document.getElementById("panelMonthlyBills");
  const panelTransactionHistory = document.getElementById("panelTransactionHistory");
  const panelReportNetwork = document.getElementById("panelReportNetwork");
  const panelWifiManager = document.getElementById("panelWifiManager");
  const panelAccountProfile = document.getElementById("panelAccountProfile");
  const panelCustomerService = document.getElementById("panelCustomerService");
  const btnQuickTabCs = document.getElementById("btnQuickTabCs");
  const btnQuickTabWifi = document.getElementById("btnQuickTabWifi");
  const btnQuickTabLapor = document.getElementById("btnQuickTabLapor");

  // QRIS Modal Elements
  const qrisModal = document.getElementById("qrisPaymentModal");
  const btnCloseQrisModal = document.getElementById("btnCloseQrisModal");
  const qrisActiveView = document.getElementById("qrisActiveView");
  const qrisExpiredView = document.getElementById("qrisExpiredView");
  const qrisSuccessView = document.getElementById("qrisSuccessView");
  const btnCheckQrisStatus = document.getElementById("btnCheckQrisStatus");
  const btnDoneSuccessModal = document.getElementById("btnDoneSuccessModal");
  const btnViewReceiptFromSuccess = document.getElementById("btnViewReceiptFromSuccess");
  const btnCreateNewQrisFromExpired = document.getElementById("btnCreateNewQrisFromExpired");
  const btnCloseExpiredModal = document.getElementById("btnCloseExpiredModal");

  // Receipt Modal Elements
  const receiptModal = document.getElementById("receiptModal");
  const btnCloseReceiptModal = document.getElementById("btnCloseReceiptModal");

  // App State
  let allAccounts = [];
  let activeAccount = null;
  let allTransactions = [];
  let monthlyBills = [];
  let accLiveWifiDevices = [];
  let accLiveModeSupported = false;
  let accUnsubscribeWifi = null;
  let accWifiScanInterval = null;
  let currentTxFilter = "all";
  let activePollInterval = null;
  let activeCountdownInterval = null;
  let currentActiveTx = null;
  let currentBillForModal = null;
  let currentMultiMonthPromo = null;
  let adminBasePromoVouchers = [];
  let availablePromoVouchers = [];
  let appliedVoucherCode = "";
  let unsubBroadcasts = null;
  let latestBroadcastList = [];
  let latestNetworkStatus = null;
  let unsubNetStatus = null;
  let accReportsList = [];

  // Helpers
  const formatRp = (num) => `Rp ${Number(num || 0).toLocaleString("id-ID")}`;
  const cleanMethodLabel = (method) => {
    const clean = String(method || "QRIS").replace(/\s*BorderPay/gi, "").trim();
    return clean || "QRIS";
  };
  const isTxExpired = (tx) => {
    if (!tx) return true;
    const st = String(tx.status || "").toLowerCase();
    if (st === "expired" || st === "failed" || st === "cancelled") return true;
    if (st === "paid") return false;
    if (tx.expiredAtISO) {
      return Date.now() >= new Date(tx.expiredAtISO).getTime();
    }
    if (tx.createdAt) {
      return Date.now() >= (new Date(tx.createdAt).getTime() + ONE_HOUR_MS);
    }
    return false;
  };

  // ==========================================================
  // 1. AUTO LOGIN PERMANEN SELAMA BELUM LOGOUT
  // ==========================================================
  const urlParams = new URLSearchParams(window.location.search);
  const paramPhone = urlParams.get("phone") || urlParams.get("hp");
  const paramAddonDecision = String(urlParams.get("addonDecision") || "").trim().toLowerCase();
  const paramAddonType = urlParams.get("addonType") === "extra" ? "extra" : "netflix";
  const paramAddonTicket = String(urlParams.get("ticket") || "").trim().toUpperCase();
  const paramAddonKey = String(urlParams.get("addonKey") || "").trim();
  let pendingEmailAddonAction = (
    (paramAddonDecision === "continue" || paramAddonDecision === "stop") &&
    paramAddonTicket
  )
    ? {
        decision: paramAddonDecision,
        addonType: paramAddonType,
        ticketId: paramAddonTicket,
        addonKey: paramAddonKey,
        source: "email_h3_button"
      }
    : null;

  if (pendingEmailAddonAction) {
    try {
      localStorage.setItem(SESSION_TICKET_KEY, pendingEmailAddonAction.ticketId);
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete("addonDecision");
      cleanUrl.searchParams.delete("addonType");
      cleanUrl.searchParams.delete("ticket");
      cleanUrl.searchParams.delete("addonKey");
      window.history.replaceState({}, document.title, cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
    } catch {}
  }

  const savedPhone = paramPhone || localStorage.getItem(SESSION_PHONE_KEY);

  let pendingPinAuthContext = null;

  function normalizePinPhone(phone) {
    let digits = String(phone || "").replace(/[^0-9]/g, "");
    if (digits.startsWith("62")) digits = "0" + digits.slice(2);
    else if (digits.startsWith("8")) digits = "0" + digits;
    return digits;
  }

  function getExistingAccountPin(accounts = []) {
    const found = (Array.isArray(accounts) ? accounts : []).find(a => /^\d{6}$/.test(String(a?.accountPin || "").trim()));
    return found ? String(found.accountPin).trim() : "";
  }

  function isPinSessionVerified(accounts = [], phone = "") {
    const existingPin = getExistingAccountPin(accounts);
    if (!existingPin) return false;
    try {
      const saved = localStorage.getItem(SESSION_PIN_VERIFIED_KEY) || "";
      return saved === `${normalizePinPhone(phone)}:${existingPin}`;
    } catch {
      return false;
    }
  }

  function markPinSessionVerified(phone, pin) {
    try {
      localStorage.setItem(SESSION_PIN_VERIFIED_KEY, `${normalizePinPhone(phone)}:${String(pin || "").trim()}`);
    } catch {}
  }

  if (savedPhone) {
    if (loginPhoneInput) loginPhoneInput.value = savedPhone;

    // Cek cache akun & verifikasi PIN terlebih dahulu agar tetap aman
    let restoredFromCache = false;
    if (!paramPhone && !pendingEmailAddonAction) {
      try {
        const cachedRaw = localStorage.getItem(SESSION_ACCOUNTS_CACHE_KEY);
        if (cachedRaw) {
          const cachedAccounts = JSON.parse(cachedRaw);
          if (Array.isArray(cachedAccounts) && cachedAccounts.length > 0 && isPinSessionVerified(cachedAccounts, savedPhone)) {
            allAccounts = cachedAccounts;
            const savedTicket = localStorage.getItem(SESSION_TICKET_KEY);
            activeAccount = allAccounts.find(a => a.ticketId === savedTicket) || allAccounts[0];
            setupMultiAccountSelector();
            showDashboard();
            restoredFromCache = true;
          }
        }
      } catch (e) {
        console.warn("Cache session warning:", e);
      }
    }

    if (restoredFromCache) {
      // Refresh tagihan & sinkronisasi data terbaru di background
      refreshBillingAndHistory();
      syncSessionInBackground(savedPhone);
    } else {
      performLogin(savedPhone, true);
    }
  } else if (pendingEmailAddonAction) {
    (async () => {
      try {
        showToast("Membuka akun Anda & memproses konfirmasi paket H-3...", "info", 3500);
        const regRes = await trackRegistration(pendingEmailAddonAction.ticketId);
        if (regRes?.success && regRes?.data) {
          const reg = regRes.data;
          if (reg.phone) {
            localStorage.setItem(SESSION_TICKET_KEY, reg.ticketId || pendingEmailAddonAction.ticketId);
            await performLogin(reg.phone, true);
            return;
          }
          await completeAuthenticatedLogin(reg.phone || "", [reg], true);
        } else {
          showToast("Akun tidak ditemukan. Silakan masuk dengan nomor HP terdaftar Anda.", "error", 5000);
          pendingEmailAddonAction = null;
        }
      } catch {
        showToast("Gagal memuat akun otomatis. Silakan login manual.", "error");
        pendingEmailAddonAction = null;
      }
    })();
  }

  async function completeAuthenticatedLogin(phone, accounts, isAuto = false) {
    allAccounts = accounts;
    const savedTicket = localStorage.getItem(SESSION_TICKET_KEY);
    activeAccount = allAccounts.find(a => a.ticketId === savedTicket) || allAccounts[0];

    const validPin = getExistingAccountPin(allAccounts);
    if (validPin && phone) {
      markPinSessionVerified(phone, validPin);
    }

    if (phone) localStorage.setItem(SESSION_PHONE_KEY, phone);
    localStorage.setItem(SESSION_TICKET_KEY, activeAccount.ticketId);
    localStorage.setItem(SESSION_ACCOUNTS_CACHE_KEY, JSON.stringify(allAccounts));

    setupMultiAccountSelector();
    showDashboard();
    await refreshBillingAndHistory();

    if (!isAuto) {
      showToast(`Selamat datang, ${activeAccount.fullName}!`, "success");
    }
    checkAccountEntryModals();
  }

  async function syncSessionInBackground(phone) {
    try {
      const res = await loginCustomerByPhone(phone);
      if (res.success && Array.isArray(res.accounts) && res.accounts.length > 0) {
        const existingPin = getExistingAccountPin(res.accounts);
        if (!existingPin || !isPinSessionVerified(res.accounts, phone)) {
          if (dashboardSection) dashboardSection.classList.add("hidden");
          if (loginSection) loginSection.classList.remove("hidden");
          pendingPinAuthContext = { phone, accounts: res.accounts, isAuto: true };
          openAccountPinModal({
            mode: existingPin ? "verify" : "setup",
            phone,
            accounts: res.accounts
          });
          return;
        }
        allAccounts = res.accounts;
        const savedTicket = localStorage.getItem(SESSION_TICKET_KEY);
        activeAccount = allAccounts.find(a => a.ticketId === savedTicket) || allAccounts[0];
        localStorage.setItem(SESSION_ACCOUNTS_CACHE_KEY, JSON.stringify(allAccounts));
        localStorage.setItem(SESSION_TICKET_KEY, activeAccount.ticketId);
        setupMultiAccountSelector();
        renderAccountProfile();
        await refreshBillingAndHistory();
      }
    } catch (err) {
      // Biarkan sesi lokal tetap login meski jaringan sempat lambat
      console.warn("Background session sync skipped:", err);
    } finally {
      if (!pendingPinAuthContext) {
        checkAccountEntryModals();
      }
    }
  }

  // ==========================================================
  // 2. LOGIN FORM SUBMIT
  // ==========================================================
  if (loginForm) {
    loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const phone = loginPhoneInput.value.trim();
      await performLogin(phone, false);
    });
  }

  async function performLogin(phone, isAuto = false) {
    if (!phone) return;
    if (loginErrorBox) loginErrorBox.classList.add("hidden");

    const origBtnHtml = btnLoginAccount ? btnLoginAccount.innerHTML : "";
    if (btnLoginAccount) {
      btnLoginAccount.disabled = true;
      btnLoginAccount.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> <span>Memeriksa Akun...</span>`;
    }

    try {
      const res = await loginCustomerByPhone(phone);
      if (!res.success || !res.accounts || res.accounts.length === 0) {
        if (isAuto) {
          if (loginSection) loginSection.classList.remove("hidden");
          if (dashboardSection) dashboardSection.classList.add("hidden");
          return;
        }
        if (loginErrorBox && loginErrorText) {
          loginErrorText.innerText = res.message || "Nomor telepon tidak terdaftar di sistem.";
          loginErrorBox.classList.remove("hidden");
        }
        showToast("Nomor telepon tidak ditemukan di data pelanggan.", "error");
        return;
      }

      const existingPin = getExistingAccountPin(res.accounts);
      if (isAuto && existingPin && isPinSessionVerified(res.accounts, phone)) {
        await completeAuthenticatedLogin(phone, res.accounts, true);
        return;
      }

      // Wajib masukkan PIN 6 angka (atau buat PIN baru jika belum punya) sebelum masuk dashboard
      if (dashboardSection) dashboardSection.classList.add("hidden");
      if (loginSection) loginSection.classList.remove("hidden");
      pendingPinAuthContext = { phone, accounts: res.accounts, isAuto };
      openAccountPinModal({
        mode: existingPin ? "verify" : "setup",
        phone,
        accounts: res.accounts
      });
    } catch (err) {
      console.error("Login akun error:", err);
      if (isAuto) {
        if (loginSection) loginSection.classList.remove("hidden");
      } else {
        showToast("Gagal terhubung ke server. Coba beberapa saat lagi.", "error");
      }
    } finally {
      if (btnLoginAccount) {
        btnLoginAccount.disabled = false;
        btnLoginAccount.innerHTML = origBtnHtml;
      }
    }
  }

  function setupMultiAccountSelector() {
    if (!multiAccountSelect) return;
    if (allAccounts.length > 1) {
      multiAccountSelect.innerHTML = allAccounts
        .map(acc => {
          const subId = acc.subscriptionId || acc.ticketId;
          return `<option value="${acc.ticketId}" ${acc.ticketId === activeAccount.ticketId ? "selected" : ""}>${subId} (${acc.packageSpeed || "WiFi"})</option>`;
        })
        .join("");
      multiAccountSelect.classList.remove("hidden");
    } else {
      multiAccountSelect.classList.add("hidden");
    }
  }

  if (multiAccountSelect) {
    multiAccountSelect.addEventListener("change", async (e) => {
      const selectedTicket = e.target.value;
      const found = allAccounts.find(a => a.ticketId === selectedTicket);
      if (found) {
        activeAccount = found;
        localStorage.setItem(SESSION_TICKET_KEY, activeAccount.ticketId);
        renderAccountProfile();
        startAccWifiRealtimeMonitoring(activeAccount.ticketId);
        await refreshBillingAndHistory();
        checkAccountEntryModals();
      }
    });
  }

  function showDashboard() {
    if (loginSection) loginSection.classList.add("hidden");
    if (dashboardSection) dashboardSection.classList.remove("hidden");
    renderAccountProfile();
    updateAccTabSwipeHint();
    if (activeAccount && activeAccount.ticketId) {
      startAccWifiRealtimeMonitoring(activeAccount.ticketId);
    }
  }

  const accTabScroller = document.getElementById("accTabScroller");
  const accTabsSwipeHint = document.getElementById("accTabsSwipeHint");
  const btnTabScrollLeft = document.getElementById("btnTabScrollLeft");
  const btnTabScrollRight = document.getElementById("btnTabScrollRight");

  function updateAccTabSwipeHint() {
    if (!accTabScroller || !accTabsSwipeHint) return;
    const hasOverflow = accTabScroller.scrollWidth > accTabScroller.clientWidth + 4;
    accTabsSwipeHint.classList.toggle("hidden", !hasOverflow);
    if (btnTabScrollLeft) {
      btnTabScrollLeft.disabled = accTabScroller.scrollLeft <= 2;
      btnTabScrollLeft.classList.toggle("opacity-40", accTabScroller.scrollLeft <= 2);
    }
    if (btnTabScrollRight) {
      const atEnd = accTabScroller.scrollLeft + accTabScroller.clientWidth >= accTabScroller.scrollWidth - 2;
      btnTabScrollRight.disabled = atEnd;
      btnTabScrollRight.classList.toggle("opacity-40", atEnd);
    }
  }

  if (btnTabScrollLeft && accTabScroller) {
    btnTabScrollLeft.addEventListener("click", () => {
      accTabScroller.scrollBy({ left: -180, behavior: "smooth" });
    });
  }
  if (btnTabScrollRight && accTabScroller) {
    btnTabScrollRight.addEventListener("click", () => {
      accTabScroller.scrollBy({ left: 180, behavior: "smooth" });
    });
  }
  if (accTabScroller) {
    accTabScroller.addEventListener("scroll", updateAccTabSwipeHint, { passive: true });
    window.addEventListener("resize", updateAccTabSwipeHint);
  }

  function renderAccountProfile() {
    if (!activeAccount) return;
    const subId = activeAccount.subscriptionId || `ASH-SUB-${(activeAccount.ticketId || "").replace(/[^0-9]/g, "")}`;
    activeAccount.subscriptionId = subId;

    const dur = calculateSubscriptionDuration(activeAccount, activeAccount.ticketId);
    const price = Number(activeAccount.packagePrice) || 180000;

    document.getElementById("accFullName").innerText = activeAccount.fullName || "Pelanggan Ashtatic";
    document.getElementById("accPhone").innerText = activeAccount.phone || "-";
    document.getElementById("accSubId").innerText = subId;
    document.getElementById("accDurationBadge").innerText = dur.isActive ? `Aktif ${dur.label}` : "Belum Aktif";
    document.getElementById("accPackageInfo").innerText = `${activeAccount.packageName || "Paket Wifi AirPro"} (${activeAccount.packageSpeed || "150 Mbps"})`;
    document.getElementById("accPackagePrice").innerText = `${formatRp(price)} / bulan`;
    document.getElementById("accAddress").innerText = activeAccount.address || "-";

    const statusBadge = document.getElementById("accStatusBadge");
    const isoBanner = document.getElementById("accountIsolatedBanner");
    const isoReason = document.getElementById("accountIsolatedReason");
    const isIsolated = Boolean(activeAccount.isolated);

    if (isoBanner) {
      if (isIsolated) {
        isoBanner.classList.remove("hidden");
        if (isoReason) {
          isoReason.innerText = activeAccount.isolationReason || "Koneksi internet sementara dibatasi karena tagihan telah melewati jatuh tempo tanggal 15. Silakan lunasi tagihan untuk mengaktifkan kembali koneksi secara normal.";
        }
      } else {
        isoBanner.classList.add("hidden");
      }
    }

    if (statusBadge) {
      const st = (activeAccount.status || "").toLowerCase();
      if (isIsolated) {
        statusBadge.innerText = "TERISOLIR SEMENTARA";
        statusBadge.className = "px-2.5 py-0.5 rounded text-[10px] font-black uppercase bg-rose-500 text-white font-mono";
      } else if (st === "selesai" || st === "aktif") {
        statusBadge.innerText = "LAYANAN AKTIF";
        statusBadge.className = "px-2.5 py-0.5 rounded text-[10px] font-black uppercase bg-emerald-400 text-black font-mono";
      } else {
        statusBadge.innerText = activeAccount.statusLabel || activeAccount.status || "TERDAFTAR";
        statusBadge.className = "px-2.5 py-0.5 rounded text-[10px] font-black uppercase bg-cyan-400 text-black font-mono";
      }
    }

    const upgBadge = document.getElementById("accUpgradeStatusBadge");
    if (upgBadge) {
      const req = activeAccount.pendingPackageChange;
      if (!req || !req.status) {
        upgBadge.classList.add("hidden");
      } else if (req.status === "pending") {
        const nfTag = req.netflixBonus && req.netflixBonus.key !== "none" ? ` + ${req.netflixBonus.label}` : "";
        upgBadge.className = "text-[10px] font-bold px-2 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-500/40";
        upgBadge.innerText = `Ajukan -> ${req.targetPackageSpeed}${nfTag} (Menunggu Admin)`;
      } else if (req.status === "approved") {
        upgBadge.className = "text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-500/40";
        upgBadge.innerText = `Paket ${req.targetPackageSpeed} Disetujui`;
      } else {
        upgBadge.className = "text-[10px] font-bold px-2 py-0.5 rounded bg-rose-950 text-rose-300 border border-rose-500/40";
        upgBadge.innerText = `Pengajuan Ubah Paket Ditolak`;
      }
    }

    const nfBadge = document.getElementById("accNetflixActiveBadge");
    const nfText = document.getElementById("accNetflixActiveText");
    if (nfBadge && nfText) {
      const nb = activeAccount.netflixBonus;
      if (nb && nb.key && nb.key !== "none" && nb.status !== "cancelled") {
        nfText.innerText = `${nb.label} (+${formatRp(nb.price || 0)})`;
        nfBadge.classList.remove("hidden");
      } else {
        nfBadge.classList.add("hidden");
      }
    }

    const exBadge = document.getElementById("accExtraAddonBadge");
    const exText = document.getElementById("accExtraAddonText");
    if (exBadge && exText) {
      const ex = activeAccount.extraAddon;
      if (ex && ex.key && ex.key !== "none" && ex.status !== "cancelled") {
        exText.innerText = `${ex.label} (+${formatRp(ex.price || 0)})`;
        exBadge.classList.remove("hidden");
      } else {
        exBadge.classList.add("hidden");
      }
    }

    renderAccountWifiSection();
    renderFullProfileSection();
  }

  // Logout eksplisit (baru hapus sesi jika pelanggan menekan tombol Keluar)
  if (btnLogoutAccount) {
    btnLogoutAccount.addEventListener("click", () => {
      stopPaymentTimers();
      stopAccWifiRealtimeMonitoring();
      stopCustomerCsLiveChat();
      localStorage.removeItem(SESSION_PHONE_KEY);
      localStorage.removeItem(SESSION_TICKET_KEY);
      localStorage.removeItem(SESSION_ACCOUNTS_CACHE_KEY);
      localStorage.removeItem(SESSION_PIN_VERIFIED_KEY);
      allAccounts = [];
      activeAccount = null;
      allTransactions = [];
      monthlyBills = [];
      if (dashboardSection) dashboardSection.classList.add("hidden");
      if (loginSection) loginSection.classList.remove("hidden");
      if (loginPhoneInput) {
        loginPhoneInput.value = "";
        loginPhoneInput.focus();
      }
      showToast("Anda telah keluar dari akun.", "info");
    });
  }

  // Refresh Data
  if (btnRefreshAccount) {
    btnRefreshAccount.addEventListener("click", async () => {
      const orig = btnRefreshAccount.innerHTML;
      btnRefreshAccount.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> <span>Memuat...</span>`;
      btnRefreshAccount.disabled = true;
      await refreshBillingAndHistory();
      btnRefreshAccount.innerHTML = orig;
      btnRefreshAccount.disabled = false;
      showToast("Tagihan & riwayat transaksi diperbarui.", "success");
    });
  }

  // ==========================================================
  // 3. LOAD TAGIHAN BULANAN, RIWAYAT TRANSAKSI & LAPORAN AKUN
  // ==========================================================
  async function refreshBillingAndHistory() {
    if (!activeAccount) return;

    try {
      const latestRes = await trackRegistration(activeAccount.ticketId);
      if (latestRes && latestRes.success && latestRes.data) {
        activeAccount = { ...activeAccount, ...latestRes.data };
        const idx = allAccounts.findIndex(a => a.ticketId === activeAccount.ticketId);
        if (idx !== -1) allAccounts[idx] = activeAccount;
        localStorage.setItem(SESSION_ACCOUNTS_CACHE_KEY, JSON.stringify(allAccounts));
        renderAccountProfile();
      }
    } catch {
      // Tetap lanjutkan pakai data cache jika jaringan sedang melambat
    }

    const [txList, promoCfg, voucherList, netStatusSnap] = await Promise.all([
      getPaymentHistory(activeAccount),
      getMultiMonthPromoConfig().catch(() => null),
      getPromoVouchersConfig().catch(() => []),
      getNetworkStatus().catch(() => null)
    ]);
    if (netStatusSnap) latestNetworkStatus = netStatusSnap;
    allTransactions = (Array.isArray(txList) ? txList : []).filter(t => {
      const bm = String(t.billingMonth || "");
      const hasCoveredOfficial = Array.isArray(t.coveredBillingMonths) && t.coveredBillingMonths.some(m => String(m) >= "2027-03");
      return bm >= "2027-03" || hasCoveredOfficial;
    });
    currentMultiMonthPromo = promoCfg;
    adminBasePromoVouchers = Array.isArray(voucherList) ? voucherList : [];
    availablePromoVouchers = getMergedCustomerVouchers(adminBasePromoVouchers, activeAccount, allTransactions, new Date());
    monthlyBills = generateMonthlyBills(activeAccount, allTransactions, new Date(), { networkStatus: latestNetworkStatus });

    if (!unsubNetStatus) {
      unsubNetStatus = subscribeNetworkStatus((st) => {
        latestNetworkStatus = st;
        if (activeAccount) {
          monthlyBills = generateMonthlyBills(activeAccount, allTransactions, new Date(), { networkStatus: latestNetworkStatus });
          renderKpiSummary();
          renderMultiMonthPromoBanner();
          renderCustomerVoucherBox();
          renderMonthlyBills();
          renderSpeedTestHistoryChart();
        }
      });
    }

    // Otomatis isolir jika ada tagihan aktif yang melewati tanggal 27 (denda dihentikan)
    const past27Bill = monthlyBills.find(b => (b.status === "unpaid" || b.status === "pending") && !b.isLockedBeforeLaunch && b.shouldAutoIsolate);
    if (past27Bill && !activeAccount.isolated) {
      activeAccount.isolated = true;
      activeAccount.isolationReason = "Tagihan melewati batas tanggal 27 (denda harian dihentikan)";
      const mIdx = allAccounts.findIndex(a => a.ticketId === activeAccount.ticketId);
      if (mIdx !== -1) allAccounts[mIdx].isolated = true;
      try { localStorage.setItem(SESSION_ACCOUNTS_CACHE_KEY, JSON.stringify(allAccounts)); } catch {}
      renderAccountProfile();
      syncAutoIsolationStatus(activeAccount.ticketId, true, { autoIsolatedMonth: past27Bill.billingMonth }).catch(() => {});
    } else if (activeAccount.isolated && allTransactions.some(t => String(t.status || "").toLowerCase() === "paid") && !monthlyBills.some(b => b.status !== "paid" && !b.isLockedBeforeLaunch)) {
      activeAccount.isolated = false;
      activeAccount.isolationReason = "";
      const mIdx = allAccounts.findIndex(a => a.ticketId === activeAccount.ticketId);
      if (mIdx !== -1) {
        allAccounts[mIdx].isolated = false;
        allAccounts[mIdx].isolationReason = "";
      }
      try { localStorage.setItem(SESSION_ACCOUNTS_CACHE_KEY, JSON.stringify(allAccounts)); } catch {}
      renderAccountProfile();
      syncAutoIsolationStatus(activeAccount.ticketId, false, { reason: "auto_unisolated_paid_fallback" }).catch(() => {});
    }

    renderKpiSummary();
    renderMultiMonthPromoBanner();
    renderCustomerVoucherBox();
    renderMonthlyBills();
    renderTransactionHistory();
    renderFullProfileSection();
    mountAccountBroadcasts();
    bindCustomerCsLiveChat(activeAccount.ticketId);
    await loadAccountReports();
  }

  function renderKpiSummary() {
    const qrisStatus = getQrisActivationStatus(new Date());
    const payableBills = monthlyBills.filter(b => b.status !== "paid" && !b.isLockedBeforeLaunch);
    const paidBills = monthlyBills.filter(b => b.status === "paid");

    const unpaidTotal = payableBills.reduce((acc, b) => acc + b.totalAmount, 0);
    const lateFeeTotal = payableBills.reduce((acc, b) => acc + b.lateFee, 0);
    const paidTxList = allTransactions.filter(t => String(t.status || "").toLowerCase() === "paid");
    const paidTotal = paidTxList.reduce((acc, t) => acc + Number(t.amount || 0), 0);

    document.getElementById("kpiUnpaidTotal").innerText = formatRp(unpaidTotal);
    document.getElementById("kpiUnpaidCount").innerText = !qrisStatus.isActive
      ? `Pembayaran QRIS dibuka ${qrisStatus.activeMonthLabel}`
      : `${payableBills.length} bulan belum dibayar`;
    document.getElementById("kpiLateFeeTotal").innerText = formatRp(lateFeeTotal);
    document.getElementById("kpiPaidTotal").innerText = formatRp(paidTotal);
    document.getElementById("kpiPaidCount").innerText = `${paidTxList.length} transaksi berhasil (${paidBills.length} bulan lunas)`;

    document.getElementById("tabBillsBadge").innerText = payableBills.length;
    document.getElementById("tabHistoryBadge").innerText = allTransactions.length;

    const noticeBox = document.getElementById("billingNoticeBox");
    const noticeIcon = document.getElementById("billingNoticeIcon");
    const noticeTitle = document.getElementById("billingNoticeTitle");
    const noticeBody = document.getElementById("billingNoticeBody");

    if (noticeBox && noticeTitle && noticeBody) {
      if (!qrisStatus.isActive) {
        noticeBox.className = "p-3.5 sm:p-4 rounded-2xl bg-cyan-950/35 border border-cyan-500/40 flex items-start gap-3 text-xs text-cyan-100";
        if (noticeIcon) noticeIcon.className = "fa-solid fa-lock text-cyan-300";
        noticeTitle.className = "font-bold text-cyan-300";
        noticeTitle.innerText = `Pembayaran QRIS Mulai Aktif Maret 2027 (${qrisStatus.daysUntilActive} Hari Lagi)`;
        noticeBody.innerHTML = `Fitur pembayaran tagihan WiFi menggunakan QRIS akan otomatis terbuka mulai <strong>${qrisStatus.activeDateReadable}</strong>. Saat fitur aktif, jatuh tempo berada di setiap <strong>tanggal 15</strong> dengan denda keterlambatan <strong class="text-rose-400 font-mono">Rp 5.000/hari</strong> mulai tgl 16, 17, dst. hingga lunas.`;
      } else {
        noticeBox.className = "p-3.5 sm:p-4 rounded-2xl bg-amber-950/30 border border-amber-500/40 flex items-start gap-3 text-xs text-amber-200";
        if (noticeIcon) noticeIcon.className = "fa-solid fa-circle-info";
        noticeTitle.className = "font-bold text-amber-300";
        noticeTitle.innerText = "Ketentuan Tagihan Bulanan & Denda Keterlambatan";
        noticeBody.innerHTML = `Tagihan WiFi muncul otomatis setiap bulan dengan batas jatuh tempo setiap <strong>tanggal 15</strong>. Mulai tanggal 16, 17, dan seterusnya apabila belum lunas, sistem otomatis menambahkan denda keterlambatan harian <strong class="text-rose-400 font-mono">Rp 5.000/hari</strong> (tgl 16 +Rp 5.000, tgl 17 +Rp 10.000, dst.).`;
      }
    }
  }

  function renderMultiMonthPromoBanner() {
    const box = document.getElementById("multiMonthPromoContainer");
    if (!box) return;
    if (!activeAccount || !currentMultiMonthPromo || !currentMultiMonthPromo.enabled) {
      box.classList.add("hidden");
      box.innerHTML = "";
      return;
    }

    const qrisStatus = getQrisActivationStatus(new Date());
    const bundle = buildMultiMonthPromoBundle(activeAccount, monthlyBills, currentMultiMonthPromo, new Date());
    if (!bundle) {
      box.classList.add("hidden");
      box.innerHTML = "";
      return;
    }

    const pendingBundleTx = allTransactions.find(t =>
      String(t.status || "").toLowerCase() === "pending" &&
      !isTxExpired(t) &&
      Array.isArray(t.coveredBillingMonths) &&
      t.coveredBillingMonths.length > 1
    );

    const savingsBadge = bundle.freeMonthsCount > 0
      ? `<span class="px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 font-black text-[10px] uppercase">+ GRATIS ${bundle.freeMonthsCount} BULAN (${formatRp(bundle.freeBonusSavings)})</span>`
      : "";

    const actionHtml = !qrisStatus.isActive
      ? `<button type="button" disabled class="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-slate-900/90 border border-slate-700 text-slate-400 font-bold text-xs cursor-not-allowed">
           <i class="fa-solid fa-lock text-amber-400 mr-1.5"></i> Aktif Mulai 1 Maret 2027
         </button>`
      : pendingBundleTx
        ? `<button type="button" id="btnPayMultiMonthPromo" class="w-full sm:w-auto px-5 py-2.5 rounded-xl btn-neon-cyan text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition">
             <i class="fa-solid fa-qrcode"></i> Scan QRIS Bayar Sekaligus Aktif
           </button>`
        : `<button type="button" id="btnPayMultiMonthPromo" class="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-slate-950 text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg transition">
             <i class="fa-solid fa-bolt"></i> Bayar ${bundle.paidMonthsCount} Bln Sekaligus (${formatRp(bundle.totalAmount)})
           </button>`;

    box.innerHTML = `
      <div class="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-emerald-950/60 via-slate-900 to-cyan-950/50 border-2 border-emerald-400/50 shadow-[0_0_25px_rgba(16,185,129,0.2)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div class="space-y-1.5 min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <span class="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 font-black text-[10px] uppercase">
              <i class="fa-solid fa-calendar-check mr-1"></i> ${bundle.promoTitle}
            </span>
            ${savingsBadge}
          </div>
          <h4 class="text-sm sm:text-base font-black text-white">
            Bayar ${bundle.paidMonthsCount} Bulan Sekaligus${bundle.freeMonthsCount > 0 ? `, Gratis Tambahan ${bundle.freeMonthsCount} Bulan!` : "!"}
          </h4>
          <p class="text-xs text-slate-300 leading-relaxed">
            Cakupan lunas langsung <strong class="text-cyan-300">${bundle.monthLabel}</strong>.
            ${bundle.freeMonthsRangeLabel ? `Bulan gratis Anda: <strong class="text-amber-300">${bundle.freeMonthsRangeLabel}</strong>.` : ""}
            Total bayar hanya <strong class="text-emerald-300 font-mono">${formatRp(bundle.totalAmount)}</strong> (bebas denda harian selama masa lunas).
          </p>
        </div>
        <div class="shrink-0">
          ${actionHtml}
        </div>
      </div>
    `;
    box.classList.remove("hidden");

    const btnPromo = document.getElementById("btnPayMultiMonthPromo");
    if (btnPromo && qrisStatus.isActive) {
      btnPromo.addEventListener("click", () => {
        if (pendingBundleTx) {
          openExistingQrisModal(pendingBundleTx);
        } else {
          startQrisPayment(bundle);
        }
      });
    }
  }

  function renderMonthlyBills() {
    const container = document.getElementById("monthlyBillsList");
    if (!container) return;

    const qrisStatus = getQrisActivationStatus(new Date());
    const visibleBills = monthlyBills.filter(b => !b.isLockedBeforeLaunch);

    if (!visibleBills.length) {
      if (!qrisStatus.isActive && currentMultiMonthPromo?.enabled) {
        container.innerHTML = "";
        return;
      }
      container.innerHTML = `
        <div class="col-span-full p-8 rounded-2xl glass-card border border-slate-800 text-center text-xs text-slate-400">
          ${!qrisStatus.isActive ? "Belum ada tagihan aktif. Tagihan bulanan otomatis muncul mulai 1 Maret 2027." : "Belum ada tagihan bulanan untuk akun ini."}
        </div>
      `;
      return;
    }

    container.innerHTML = visibleBills.map(bill => {
      const isPaid = bill.status === "paid";
      const isLocked = bill.status === "locked" || bill.isLockedBeforeLaunch;
      const isLate = bill.isLate;
      const pendingValid = bill.status === "pending" && bill.pendingTransaction && !isTxExpired(bill.pendingTransaction);

      let cardBorder = "border-cyan-500/40";
      let statusBadge = `<span class="px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 font-bold text-[10px] uppercase">Menunggu Bayar</span>`;

      if (isLocked) {
        cardBorder = "border-slate-700/80 bg-slate-900/40";
        statusBadge = `<span class="px-2.5 py-1 rounded-full bg-slate-800 border border-cyan-500/40 text-cyan-300 font-bold text-[10px] uppercase"><i class="fa-solid fa-lock mr-1"></i>Dibuka Maret 2027</span>`;
      } else if (isPaid) {
        cardBorder = bill.isFreePromoMonth
          ? "border-amber-400/50 bg-amber-950/15"
          : "border-emerald-500/40 bg-emerald-950/15";
        statusBadge = bill.isFreePromoMonth
          ? `<span class="px-2.5 py-1 rounded-full bg-amber-500/25 border border-amber-400/60 text-amber-300 font-black text-[10px] uppercase"><i class="fa-solid fa-gift mr-1"></i>LUNAS (GRATIS PROMO)</span>`
          : bill.isBundleMonth
            ? `<span class="px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 font-black text-[10px] uppercase"><i class="fa-solid fa-check-double mr-1"></i>LUNAS SEKALIGUS</span>`
            : `<span class="px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 font-black text-[10px] uppercase"><i class="fa-solid fa-check mr-1"></i>LUNAS</span>`;
      } else if (isLate) {
        cardBorder = "border-rose-500/60 bg-rose-950/15";
        statusBadge = `<span class="px-2.5 py-1 rounded-full bg-rose-500/25 border border-rose-400/60 text-rose-300 font-black text-[10px] uppercase animate-pulse"><i class="fa-solid fa-triangle-exclamation mr-1"></i>Terlambat (&gt; Tgl 15)</span>`;
      } else if (pendingValid) {
        cardBorder = "border-amber-400/60";
        statusBadge = `<span class="px-2.5 py-1 rounded-full bg-cyan-500/20 border border-cyan-400/50 text-cyan-300 font-bold text-[10px] uppercase">QRIS Menunggu Bayar</span>`;
      }

      const dueNotice = isLocked
        ? `<span class="text-cyan-300"><i class="fa-regular fa-clock mr-1"></i>Pembayaran QRIS baru dibuka mulai <strong>1 Maret 2027</strong> (${bill.daysUntilActive} hari lagi)</span>`
        : isPaid
          ? (bill.isFreePromoMonth
              ? `<span class="text-amber-300 font-semibold"><i class="fa-solid fa-gift mr-1"></i>Bonus Gratis Promo Bayar Sekaligus (${bill.promoBundleLabel || "Gratis Bulan"})</span>`
              : `<span class="text-emerald-400"><i class="fa-solid fa-circle-check mr-1"></i>Dibayar Lunas</span>`)
          : isLate
            ? (bill.isLateFeeCapped
                ? `<span class="text-rose-400 font-semibold"><i class="fa-solid fa-ban mr-1"></i>Melewati Tgl 27 &bull; Denda berhenti di ${formatRp(bill.lateFee)} (Status Terisolir)</span>`
                : `<span class="text-rose-400 font-semibold"><i class="fa-solid fa-clock mr-1"></i>Lewat jatuh tempo ${bill.daysOverdue} hari (+Denda ${formatRp(bill.lateFee)} &bull; ${formatRp(LATE_FEE_AMOUNT)}/hari)</span>`)
            : `<span class="text-cyan-300"><i class="fa-regular fa-calendar mr-1"></i>Jatuh tempo ${bill.dueDateReadable}</span>`;

      let actionBtnHtml = "";
      if (isLocked) {
        actionBtnHtml = `
          <button type="button" disabled
            class="w-full py-3 rounded-xl bg-slate-900/90 border border-slate-700 text-slate-400 font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-not-allowed opacity-80">
            <i class="fa-solid fa-lock text-amber-400"></i> QRIS Aktif Mulai Maret 2027
          </button>
        `;
      } else if (isPaid) {
        actionBtnHtml = `
          <button type="button" data-action="receipt" data-ref="${bill.transaction.referenceId}"
            class="w-full py-3 rounded-xl bg-emerald-950/70 hover:bg-emerald-900 border border-emerald-500/40 text-emerald-300 font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition">
            <i class="fa-solid fa-receipt"></i> Lihat Struk Pembayaran
          </button>
        `;
      } else if (pendingValid) {
        actionBtnHtml = `
          <div class="flex gap-2">
            <button type="button" data-action="resume" data-ref="${bill.pendingTransaction.referenceId}"
              class="flex-1 py-3 rounded-xl btn-neon-cyan text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition">
              <i class="fa-solid fa-qrcode"></i> Scan QRIS Aktif
            </button>
            <button type="button" data-action="pay" data-month="${bill.billingMonth}"
              class="px-3.5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs font-bold transition" title="Buat Kode QRIS Baru">
              <i class="fa-solid fa-rotate"></i>
            </button>
          </div>
        `;
      } else {
        actionBtnHtml = `
          <button type="button" data-action="pay" data-month="${bill.billingMonth}"
            class="w-full py-3 rounded-xl ${isLate ? "bg-gradient-to-r from-rose-500 to-amber-500 text-slate-950 hover:from-rose-400 hover:to-amber-400 shadow-[0_0_20px_rgba(244,63,94,0.35)]" : "btn-neon-cyan"} text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition">
            <i class="fa-solid fa-qrcode"></i> Bayar Tagihan via QRIS
          </button>
        `;
      }

      const shareBtnHtml = !isPaid
        ? `<button type="button" data-action="share" data-month="${bill.billingMonth}" class="w-full py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-cyan-300 text-[11px] font-bold flex items-center justify-center gap-1.5 transition" title="Salin atau bagikan ringkasan tagihan ke keluarga / penghuni kos">
             <i class="fa-solid fa-share-nodes text-cyan-400"></i> Bagikan Ringkasan Tagihan
           </button>`
        : "";

      return `
        <div class="p-4 sm:p-5 rounded-2xl glass-card border ${cardBorder} flex flex-col justify-between space-y-4">
          <div class="space-y-3">
            <div class="flex items-start justify-between gap-2">
              <div>
                <span class="text-[10px] font-mono uppercase tracking-wider text-slate-400">Periode Tagihan</span>
                <h3 class="text-base sm:text-lg font-black text-white">${bill.monthLabel}</h3>
              </div>
              ${statusBadge}
            </div>

            <div class="text-[11px]">${dueNotice}</div>

            <div class="p-3 rounded-xl bg-slate-950/80 border border-slate-800/90 space-y-1.5 text-xs">
              <div class="flex justify-between text-slate-400">
                <span>Tagihan Paket (${activeAccount.packageSpeed || "WiFi AirPro"})</span>
                <span class="font-mono text-slate-200">${formatRp(bill.baseAmount)}</span>
              </div>
              ${Number(bill.netflixAmount || 0) > 0 ? `
              <div class="flex justify-between text-rose-300 font-bold">
                <span>${bill.netflixLabel || "Tambahan Bonus Netflix"}</span>
                <span class="font-mono">+ ${formatRp(bill.netflixAmount)}</span>
              </div>` : bill.netflixStatusNote ? `
              <div class="flex justify-between text-rose-300/90 text-[11px]">
                <span>${bill.netflixLabel || "Bonus Netflix"}</span>
                <span class="font-mono text-emerald-300">${bill.netflixStatusNote}</span>
              </div>` : ""}
              ${Number(bill.extraAddonAmount || 0) > 0 ? `
              <div class="flex justify-between text-purple-300 font-bold">
                <span>${bill.extraAddonLabel || "Add-on Hiburan / Gaming"}</span>
                <span class="font-mono">+ ${formatRp(bill.extraAddonAmount)}</span>
              </div>` : bill.extraAddonStatusNote ? `
              <div class="flex justify-between text-purple-300/90 text-[11px]">
                <span>${bill.extraAddonLabel || "Add-on Hiburan / Gaming"}</span>
                <span class="font-mono text-emerald-300">${bill.extraAddonStatusNote}</span>
              </div>` : ""}
              <div class="flex justify-between ${bill.lateFee > 0 ? "text-rose-400 font-bold" : "text-slate-400"}">
                <span>Denda Keterlambatan ${bill.daysOverdue > 0 ? `(${bill.daysOverdue} hr × ${formatRp(LATE_FEE_AMOUNT)})` : "(Tgl 16+ • 5rb/hr)"}</span>
                <span class="font-mono">${bill.lateFee > 0 ? "+ " + formatRp(bill.lateFee) : "Rp 0"}</span>
              </div>
              ${Number(bill.referralDiscount || 0) > 0 ? `
              <div class="flex justify-between text-emerald-400 font-bold">
                <span>Diskon Referral (1x Pakai)</span>
                <span class="font-mono">- ${formatRp(bill.referralDiscount)}</span>
              </div>` : ""}
              ${Number(bill.slaCompensationDiscount || 0) > 0 ? `
              <div class="flex justify-between text-emerald-300 font-bold">
                <span title="${escapeHtml(bill.slaCompensationReason || "Kompensasi Gangguan Massal SLA")}">Kompensasi Gangguan Massal (SLA)</span>
                <span class="font-mono">- ${formatRp(bill.slaCompensationDiscount)}</span>
              </div>` : ""}
              <div class="pt-1.5 border-t border-slate-800 flex justify-between items-center">
                <span class="font-bold text-slate-200">Total Tagihan</span>
                <span class="text-base font-black font-mono ${isPaid ? "text-emerald-400" : isLate ? "text-rose-400" : "text-cyan-400"}">${formatRp(bill.totalAmount)}</span>
              </div>
            </div>
          </div>

          <div class="space-y-2">
            ${actionBtnHtml}
            ${shareBtnHtml}
          </div>
        </div>
      `;
    }).join("");

    // Bind Bill Buttons
    container.querySelectorAll("button[data-action]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const action = btn.getAttribute("data-action");
        if (action === "pay") {
          const monthKey = btn.getAttribute("data-month");
          const bill = monthlyBills.find(b => b.billingMonth === monthKey);
          if (bill) startQrisPayment(bill);
        } else if (action === "resume") {
          const refId = btn.getAttribute("data-ref");
          const tx = allTransactions.find(t => t.referenceId === refId);
          if (tx) openExistingQrisModal(tx);
        } else if (action === "receipt") {
          const refId = btn.getAttribute("data-ref");
          const tx = allTransactions.find(t => t.referenceId === refId);
          if (tx) openReceiptModal(tx);
        } else if (action === "share") {
          const monthKey = btn.getAttribute("data-month");
          const bill = monthlyBills.find(b => b.billingMonth === monthKey);
          if (bill) await shareMonthlyBillSummary(bill);
        }
      });
    });
  }

  async function shareMonthlyBillSummary(bill) {
    if (!activeAccount || !bill) return;
    const subId = activeAccount.subscriptionId || activeAccount.ticketId || "-";
    const shareUrl = `${window.location.origin}/akun?tab=bills`;
    const lines = [
      `Tagihan WiFi Ashtatic (${bill.monthLabel})`,
      `Nama: ${activeAccount.fullName || "-"}`,
      `ID Langganan: ${subId}`,
      `No. HP Login: ${activeAccount.phone || "-"}`,
      `Jatuh Tempo: ${bill.dueDateReadable || "Tanggal 15"}`,
      `- Paket (${activeAccount.packageSpeed || "WiFi AirPro"}): ${formatRp(bill.baseAmount)}`
    ];
    if (Number(bill.netflixAmount || 0) > 0) lines.push(`- ${bill.netflixLabel || "Bonus Netflix"}: +${formatRp(bill.netflixAmount)}`);
    if (Number(bill.extraAddonAmount || 0) > 0) lines.push(`- ${bill.extraAddonLabel || "Add-on Tambahan"}: +${formatRp(bill.extraAddonAmount)}`);
    if (Number(bill.lateFee || 0) > 0) lines.push(`- Denda Telat: +${formatRp(bill.lateFee)}`);
    if (Number(bill.referralDiscount || 0) > 0) lines.push(`- Diskon Referral (1x): -${formatRp(bill.referralDiscount)}`);
    if (Number(bill.slaCompensationDiscount || 0) > 0) lines.push(`- Kompensasi Gangguan Massal (SLA): -${formatRp(bill.slaCompensationDiscount)}`);
    lines.push(`Total Tagihan: ${formatRp(bill.totalAmount)}`);
    lines.push(`Bayar / Cek di: ${shareUrl}`);

    const text = lines.join("\n");
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Tagihan WiFi ${bill.monthLabel} - ${activeAccount.fullName || "Ashtatic"}`,
          text
        });
        return;
      } catch (err) {
        if (err && err.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      showToast("Ringkasan & tautan tagihan disalin! Siap dibagikan ke keluarga/penghuni kos.", "success", 4000);
    } catch {
      showToast("Gagal menyalin ringkasan tagihan.", "error");
    }
  }

  // ==========================================================
  // 4. NAVIGASI TABS & RIWAYAT TRANSAKSI
  // ==========================================================
  function switchAccountTab(tabName) {
    const panels = {
      bills: panelMonthlyBills,
      history: panelTransactionHistory,
      lapor: panelReportNetwork,
      wifi: panelWifiManager,
      profile: panelAccountProfile,
      cs: panelCustomerService
    };

    Object.entries(panels).forEach(([key, panel]) => {
      if (!panel) return;
      if (key === tabName) panel.classList.remove("hidden");
      else panel.classList.add("hidden");
    });

    tabBtns.forEach(btn => {
      const t = btn.getAttribute("data-tab");
      if (t === tabName) {
        if (t === "lapor") {
          btn.className = "acc-tab-btn px-3.5 sm:px-4 py-2.5 rounded-xl bg-rose-500 text-white font-black text-xs uppercase tracking-wider flex items-center gap-1.5 shadow-[0_0_15px_rgba(244,63,94,0.4)] transition shrink-0";
        } else if (t === "cs") {
          btn.className = "acc-tab-btn px-3.5 sm:px-4 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center gap-1.5 shadow-[0_0_15px_rgba(16,185,129,0.4)] transition shrink-0";
        } else {
          btn.className = "acc-tab-btn px-3.5 sm:px-4 py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center gap-1.5 shadow-[0_0_15px_rgba(0,240,255,0.4)] transition shrink-0";
        }
      } else {
        const textTone = t === "lapor" ? "text-rose-300" : t === "wifi" ? "text-cyan-300" : t === "cs" ? "text-emerald-300" : "text-slate-300";
        btn.className = `acc-tab-btn px-3.5 sm:px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 ${textTone} hover:text-white font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 transition shrink-0`;
      }
    });

    if (tabName === "cs") {
      onCustomerCsTabOpened();
    }
  }

  tabBtns.forEach(btn => {
    btn.addEventListener("click", () => {
      const targetTab = btn.getAttribute("data-tab");
      if (targetTab) switchAccountTab(targetTab);
    });
  });

  if (btnQuickTabCs) {
    btnQuickTabCs.addEventListener("click", () => {
      switchAccountTab("cs");
      panelCustomerService?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }
  const btnQuickOpenCsFromProfile = document.getElementById("btnQuickOpenCsFromProfile");
  if (btnQuickOpenCsFromProfile) {
    btnQuickOpenCsFromProfile.addEventListener("click", () => {
      switchAccountTab("cs");
      panelCustomerService?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }
  if (btnQuickTabWifi) {
    btnQuickTabWifi.addEventListener("click", () => {
      switchAccountTab("wifi");
      panelWifiManager?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }
  if (btnQuickTabLapor) {
    btnQuickTabLapor.addEventListener("click", () => {
      switchAccountTab("lapor");
      panelReportNetwork?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  const paramTab = urlParams.get("tab");
  if (paramTab && ["bills", "history", "lapor", "wifi", "profile", "cs"].includes(paramTab)) {
    switchAccountTab(paramTab);
  }

  document.querySelectorAll(".tx-filter-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      currentTxFilter = btn.getAttribute("data-filter") || "all";
      document.querySelectorAll(".tx-filter-btn").forEach(b => {
        b.className = "tx-filter-btn px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-400 hover:text-white";
      });
      btn.className = "tx-filter-btn px-3 py-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400 text-cyan-300";
      renderTransactionHistory();
    });
  });

  function renderTransactionHistory() {
    const container = document.getElementById("txHistoryList");
    if (!container) return;

    const filtered = allTransactions.filter(tx => {
      let st = String(tx.status || "pending").toLowerCase();
      if (st === "pending" && isTxExpired(tx)) {
        st = "expired";
      }
      if (currentTxFilter === "all") return true;
      return st === currentTxFilter;
    });

    if (!filtered.length) {
      container.innerHTML = `
        <div class="p-8 rounded-2xl glass-card border border-slate-800 text-center space-y-2">
          <i class="fa-solid fa-receipt text-2xl text-slate-600"></i>
          <p class="text-xs text-slate-400">Belum ada riwayat transaksi untuk kategori ini.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = filtered.map(tx => {
      let st = String(tx.status || "pending").toLowerCase();
      if (st === "pending" && isTxExpired(tx)) {
        st = "expired";
      }

      let badgeHtml = `<span class="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 text-[10px] font-bold uppercase">Menunggu</span>`;
      if (st === "paid") {
        badgeHtml = `<span class="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 text-[10px] font-black uppercase">LUNAS</span>`;
      } else if (st === "expired") {
        badgeHtml = `<span class="px-2.5 py-0.5 rounded-full bg-rose-500/20 border border-rose-400/50 text-rose-300 text-[10px] font-bold uppercase">Kadaluarsa (&gt; 1 Jam)</span>`;
      }

      const dateStr = (tx.paidAt || tx.createdAt)
        ? new Date(tx.paidAt || tx.createdAt).toLocaleString("id-ID", {
            day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit"
          })
        : "-";

      const lateFeeInfo = Number(tx.lateFee || 0) > 0
        ? `<span class="text-rose-400 font-semibold">(Termasuk Denda ${formatRp(tx.lateFee)})</span>`
        : "";

      const billForMonth = monthlyBills.find(b => b.billingMonth === tx.billingMonth);
      const monthStillUnpaid = billForMonth && billForMonth.status !== "paid";

      let actionBtn = "";
      if (st === "paid") {
        actionBtn = `
          <button type="button" data-tx-action="receipt" data-ref="${tx.referenceId}"
            class="px-3 py-1.5 rounded-lg bg-emerald-950/70 hover:bg-emerald-900 border border-emerald-500/40 text-emerald-300 text-[11px] font-bold flex items-center gap-1.5 transition shrink-0">
            <i class="fa-solid fa-receipt"></i> Struk
          </button>
        `;
      } else if (st === "pending") {
        actionBtn = `
          <button type="button" data-tx-action="resume" data-ref="${tx.referenceId}"
            class="px-3 py-1.5 rounded-lg btn-neon-cyan text-[11px] font-black flex items-center gap-1.5 transition shrink-0">
            <i class="fa-solid fa-qrcode"></i> Bayar QRIS
          </button>
        `;
      } else if (st === "expired" && monthStillUnpaid) {
        actionBtn = `
          <button type="button" data-tx-action="recreate" data-month="${tx.billingMonth}"
            class="px-3 py-1.5 rounded-lg btn-neon-cyan text-[11px] font-black flex items-center gap-1.5 transition shrink-0">
            <i class="fa-solid fa-rotate"></i> Buat QRIS Baru
          </button>
        `;
      }

      return `
        <div class="p-4 rounded-2xl glass-card border border-slate-800 hover:border-cyan-500/40 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="space-y-1">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="font-mono font-bold text-cyan-300 text-xs">${tx.referenceId}</span>
              ${badgeHtml}
              <span class="text-[11px] text-slate-400">• ${tx.monthLabel || tx.billingMonth}</span>
            </div>
            <div class="text-xs text-slate-300">
              Paket ${tx.packageName || "WiFi AirPro"} • Metode: <strong class="text-white">${cleanMethodLabel(tx.paymentMethod)}</strong> ${lateFeeInfo}
            </div>
            <div class="text-[11px] text-slate-500 font-mono">
              ${st === "paid" ? "Lunas pada:" : st === "expired" ? "Kadaluarsa (dibuat:" : "Dibuat:"} ${dateStr}${st === "expired" ? ")" : ""}
            </div>
          </div>

          <div class="flex items-center justify-between sm:justify-end gap-3 border-t sm:border-t-0 border-slate-800 pt-2.5 sm:pt-0">
            <div class="text-left sm:text-right">
              <span class="text-[10px] text-slate-400 block">Total</span>
              <span class="font-mono font-black text-sm sm:text-base ${st === "paid" ? "text-emerald-400" : st === "expired" ? "text-slate-400 line-through" : "text-white"}">${formatRp(tx.amount)}</span>
            </div>
            ${actionBtn}
          </div>
        </div>
      `;
    }).join("");

    container.querySelectorAll("button[data-tx-action]").forEach(btn => {
      btn.addEventListener("click", () => {
        const act = btn.getAttribute("data-tx-action");
        if (act === "recreate") {
          const monthKey = btn.getAttribute("data-month");
          const bill = monthlyBills.find(b => b.billingMonth === monthKey);
          if (bill) startQrisPayment(bill);
          return;
        }
        const refId = btn.getAttribute("data-ref");
        const tx = allTransactions.find(t => t.referenceId === refId);
        if (!tx) return;
        if (act === "receipt") openReceiptModal(tx);
        if (act === "resume") openExistingQrisModal(tx);
      });
    });
  }

  // ==========================================================
  // 5. INTEGRASI PEMBAYARAN QRIS (BATAS WAKTU 1 JAM)
  // ==========================================================
  async function startQrisPayment(bill) {
    if (!activeAccount || !bill) return;

    const qrisStatus = getQrisActivationStatus(new Date());
    if (!qrisStatus.isActive || bill.isLockedBeforeLaunch) {
      showToast("Pembayaran QRIS belum dibuka. Fitur ini mulai aktif pada bulan Maret 2027.", "info", 4500);
      return;
    }

    currentBillForModal = bill;
    let appliedVoucherEval = null;
    const chipsEl = document.getElementById("loyaltyVoucherQuickChips");
    if (chipsEl) {
      const loyaltyVouchers = (Array.isArray(availablePromoVouchers) ? availablePromoVouchers : []).filter(v => {
        if (!v.isLoyaltyVoucher || !v.active) return false;
        const ev = evaluateVoucherDiscount(v.code, 9999999, availablePromoVouchers, allTransactions, new Date());
        return ev.valid;
      });
      if (loyaltyVouchers.length > 0) {
        chipsEl.classList.remove("hidden");
        chipsEl.innerHTML = `<span class="text-[11px] text-amber-300 font-semibold mr-1">Kupon Loyalti Anda:</span>` + loyaltyVouchers.map(v => `
          <button type="button" data-pick-loyalty-voucher="${escapeHtml(v.code)}" class="px-2.5 py-1 rounded-lg bg-amber-950/75 hover:bg-amber-900 border border-amber-500/45 text-amber-200 text-[11px] font-bold transition">
            <i class="fa-solid fa-ticket mr-1"></i>${escapeHtml(v.code)} (-${formatRp(v.discountValue)})
          </button>
        `).join("");
        chipsEl.querySelectorAll("[data-pick-loyalty-voucher]").forEach(btn => {
          btn.addEventListener("click", () => {
            const code = btn.getAttribute("data-pick-loyalty-voucher");
            const inp = document.getElementById("voucherCodeInput");
            if (inp) inp.value = code;
            appliedVoucherCode = code;
            renderCustomerVoucherBox();
            showToast(`Kupon Loyalti ${code} dipasang ke tagihan!`, "success");
          });
        });
      } else {
        chipsEl.classList.add("hidden");
        chipsEl.innerHTML = "";
      }
    }

    if (appliedVoucherCode) {
      const checkV = evaluateVoucherDiscount(appliedVoucherCode, bill.totalAmount, availablePromoVouchers, allTransactions, new Date());
      if (checkV.valid) {
        appliedVoucherEval = checkV;
      } else {
        appliedVoucherCode = "";
        renderCustomerVoucherBox();
      }
    }
    const finalPayAmount = appliedVoucherEval ? appliedVoucherEval.finalTotal : bill.totalAmount;
    const appliedVoucherDisc = appliedVoucherEval ? appliedVoucherEval.discountAmount : 0;
    const appliedVoucherTag = appliedVoucherEval ? appliedVoucherEval.code : "";

    const randomCode = Math.random().toString(36).substring(2, 7).toUpperCase();
    const ymClean = bill.billingMonth.replace("-", "");
    const referenceId = bill.isMultiMonthBundle
      ? `ASH-BND-${ymClean}-${randomCode}`
      : `ASH-PAY-${ymClean}-${randomCode}`;

    openQrisModalShell({
      referenceId,
      monthLabel: bill.monthLabel,
      baseAmount: bill.baseAmount,
      netflixAmount: bill.netflixAmount || 0,
      netflixLabel: bill.netflixLabel || "",
      extraAddonAmount: bill.extraAddonAmount || 0,
      extraAddonLabel: bill.extraAddonLabel || "",
      lateFee: bill.lateFee,
      referralDiscount: bill.referralDiscount || 0,
      slaCompensationDiscount: bill.slaCompensationDiscount || 0,
      slaCompensationReason: bill.slaCompensationReason || "",
      voucherCode: appliedVoucherTag,
      voucherDiscount: appliedVoucherDisc,
      totalAmount: finalPayAmount,
      isLoading: true
    });

    try {
      const res = await fetch("/api/payment/qris", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: finalPayAmount,
          reference_id: referenceId,
          customer_name: activeAccount.fullName || "Pelanggan Ashtatic"
        })
      });

      const result = await res.json();

      if (!res.ok || !result.success) {
        throw new Error(result.details || result.error || "Gagal menghubungi layanan pembayaran QRIS.");
      }

      const qrisData = result.data;
      const nowMs = Date.now();
      // Paksa batas berlaku tepat 1 jam (60 menit)
      const expiryMs = nowMs + ONE_HOUR_MS;
      const expiredAtISO = new Date(expiryMs).toISOString();

      const txRecord = {
        referenceId: qrisData.referenceId || referenceId,
        ticketId: activeAccount.ticketId,
        subscriptionId: activeAccount.subscriptionId,
        fullName: activeAccount.fullName || "Pelanggan Ashtatic",
        phone: activeAccount.phone || "",
        packageName: activeAccount.packageName || "Paket Wifi AirPro",
        packageSpeed: activeAccount.packageSpeed || "150 Mbps",
        billingMonth: bill.billingMonth,
        monthLabel: bill.monthLabel,
        ...(bill.isMultiMonthBundle ? {
          isMultiMonthBundle: true,
          coveredBillingMonths: bill.coveredBillingMonths,
          paidMonthsCount: bill.paidMonthsCount,
          freeMonthsCount: bill.freeMonthsCount,
          promoBundleLabel: bill.promoBundleLabel
        } : {}),
        baseAmount: bill.baseAmount,
        netflixAmount: bill.netflixAmount || 0,
        netflixLabel: bill.netflixLabel || "",
        extraAddonAmount: bill.extraAddonAmount || 0,
        extraAddonLabel: bill.extraAddonLabel || "",
        lateFee: bill.lateFee,
        referralDiscount: bill.referralDiscount || 0,
        slaCompensationDiscount: bill.slaCompensationDiscount || 0,
        slaCompensationReason: bill.slaCompensationReason || "",
        voucherCode: appliedVoucherTag,
        voucherDiscount: appliedVoucherDisc,
        amount: finalPayAmount,
        paymentMethod: "QRIS",
        status: "pending",
        qrString: qrisData.qrString || "",
        qrImageUrl: qrisData.qrImageUrl || "",
        payUrl: qrisData.payUrl || "",
        expiredAt: qrisData.expiredAt || "",
        expiredAtISO,
        createdAt: new Date(nowMs).toISOString()
      };

      await savePaymentTransaction(txRecord);
      currentActiveTx = txRecord;

      renderQrisCode(txRecord);
      startQrisPollingAndCountdown(txRecord);
      await refreshBillingAndHistory();
    } catch (err) {
      console.error("QRIS creation error:", err);
      const wrap = document.getElementById("qrisCodeWrapper");
      if (wrap) {
        wrap.innerHTML = `
          <div class="p-4 text-center space-y-2 text-rose-600">
            <i class="fa-solid fa-circle-exclamation text-3xl"></i>
            <div class="font-bold text-xs">Gagal Membuat Kode QRIS</div>
            <p class="text-[11px] text-slate-600">${err.message}</p>
          </div>
        `;
      }
      showToast(`Gagal membuat QRIS: ${err.message}`, "error", 5000);
    }
  }

  async function openExistingQrisModal(tx) {
    currentActiveTx = tx;
    currentBillForModal = monthlyBills.find(b => b.billingMonth === tx.billingMonth) || {
      billingMonth: tx.billingMonth,
      monthLabel: tx.monthLabel || tx.billingMonth,
      baseAmount: tx.baseAmount || tx.amount,
      lateFee: tx.lateFee || 0,
      totalAmount: tx.amount
    };

    openQrisModalShell({
      referenceId: tx.referenceId,
      monthLabel: tx.monthLabel || tx.billingMonth,
      baseAmount: tx.baseAmount || tx.amount,
      netflixAmount: tx.netflixAmount || 0,
      netflixLabel: tx.netflixLabel || "",
      extraAddonAmount: tx.extraAddonAmount || 0,
      extraAddonLabel: tx.extraAddonLabel || "",
      lateFee: tx.lateFee || 0,
      referralDiscount: tx.referralDiscount || 0,
      slaCompensationDiscount: tx.slaCompensationDiscount || 0,
      slaCompensationReason: tx.slaCompensationReason || "",
      voucherCode: tx.voucherCode || "",
      voucherDiscount: tx.voucherDiscount || 0,
      totalAmount: tx.amount,
      isLoading: false
    });

    // Jika sudah lewat 1 jam -> tolak pembayaran QRIS lama dan tampilkan opsi Buat QRIS Baru
    if (isTxExpired(tx)) {
      await handleQrisExpired(tx);
      return;
    }

    renderQrisCode(tx);
    startQrisPollingAndCountdown(tx);
  }

  function openQrisModalShell({ referenceId, monthLabel, baseAmount, netflixAmount = 0, netflixLabel = "", extraAddonAmount = 0, extraAddonLabel = "", lateFee, referralDiscount = 0, slaCompensationDiscount = 0, slaCompensationReason = "", voucherCode = "", voucherDiscount = 0, totalAmount, isLoading }) {
    stopPaymentTimers();

    document.getElementById("qrisPeriodLabel").innerText = monthLabel;
    document.getElementById("qrisBaseAmount").innerText = formatRp(baseAmount);
    document.getElementById("qrisTotalAmount").innerText = formatRp(totalAmount);
    document.getElementById("qrisRefId").innerText = referenceId;

    const nfRow = document.getElementById("qrisNetflixRow");
    const nfLbl = document.getElementById("qrisNetflixLabel");
    const nfAmt = document.getElementById("qrisNetflixAmount");
    if (nfRow && nfAmt) {
      if (Number(netflixAmount) > 0) {
        nfRow.classList.remove("hidden");
        if (nfLbl) nfLbl.innerText = netflixLabel || "Tambahan Bonus Netflix";
        nfAmt.innerText = `+ ${formatRp(netflixAmount)}`;
      } else {
        nfRow.classList.add("hidden");
      }
    }

    const exRow = document.getElementById("qrisExtraAddonRow");
    const exLbl = document.getElementById("qrisExtraAddonLabel");
    const exAmt = document.getElementById("qrisExtraAddonAmount");
    if (exRow && exAmt) {
      if (Number(extraAddonAmount) > 0) {
        exRow.classList.remove("hidden");
        if (exLbl) exLbl.innerText = extraAddonLabel || "Add-on Hiburan / Gaming";
        exAmt.innerText = `+ ${formatRp(extraAddonAmount)}`;
      } else {
        exRow.classList.add("hidden");
      }
    }

    const lateFeeRow = document.getElementById("qrisLateFeeRow");
    const lateFeeAmountEl = document.getElementById("qrisLateFeeAmount");
    if (Number(lateFee) > 0) {
      lateFeeRow.classList.remove("hidden");
      lateFeeAmountEl.innerText = `+ ${formatRp(lateFee)}`;
    } else {
      lateFeeRow.classList.add("hidden");
    }

    const refDiscRow = document.getElementById("qrisRefDiscountRow");
    const refDiscEl = document.getElementById("qrisRefDiscountAmount");
    if (refDiscRow && refDiscEl) {
      if (Number(referralDiscount) > 0) {
        refDiscRow.classList.remove("hidden");
        refDiscEl.innerText = `- ${formatRp(referralDiscount)}`;
      } else {
        refDiscRow.classList.add("hidden");
      }
    }

    const slaRow = document.getElementById("qrisSlaCompRow");
    const slaLbl = document.getElementById("qrisSlaCompLabel");
    const slaAmt = document.getElementById("qrisSlaCompAmount");
    if (slaRow && slaAmt) {
      if (Number(slaCompensationDiscount) > 0) {
        slaRow.classList.remove("hidden");
        if (slaLbl) slaLbl.innerText = slaCompensationReason || "Kompensasi Gangguan Massal (SLA)";
        slaAmt.innerText = `- ${formatRp(slaCompensationDiscount)}`;
      } else {
        slaRow.classList.add("hidden");
      }
    }

    const vRow = document.getElementById("qrisVoucherRow");
    const vLbl = document.getElementById("qrisVoucherLabel");
    const vAmt = document.getElementById("qrisVoucherAmount");
    if (vRow && vAmt) {
      if (Number(voucherDiscount) > 0) {
        vRow.classList.remove("hidden");
        if (vLbl) vLbl.innerText = voucherCode ? `Voucher (${voucherCode})` : "Voucher Promo";
        vAmt.innerText = `- ${formatRp(voucherDiscount)}`;
      } else {
        vRow.classList.add("hidden");
      }
    }

    const openUrlBtn = document.getElementById("btnOpenPaymentUrl");
    if (openUrlBtn) openUrlBtn.classList.add("hidden");

    if (isLoading) {
      document.getElementById("qrisCodeWrapper").innerHTML = `
        <div class="text-slate-500 text-xs flex flex-col items-center gap-2 py-8">
          <i class="fa-solid fa-spinner fa-spin text-2xl text-cyan-600"></i>
          <span>Membuat tagihan QRIS...</span>
        </div>
      `;
    }

    qrisActiveView.classList.remove("hidden");
    if (qrisExpiredView) qrisExpiredView.classList.add("hidden");
    qrisSuccessView.classList.add("hidden");
    qrisModal.classList.remove("hidden");
    document.body.style.overflow = "hidden";
  }

  function renderQrisCode(tx) {
    const wrap = document.getElementById("qrisCodeWrapper");
    if (!wrap) return;
    wrap.innerHTML = "";

    if (tx.qrString && typeof window.QRCode !== "undefined") {
      try {
        const qrDiv = document.createElement("div");
        qrDiv.className = "flex items-center justify-center";
        wrap.appendChild(qrDiv);
        new window.QRCode(qrDiv, {
          text: tx.qrString,
          width: 215,
          height: 215,
          colorDark: "#000000",
          colorLight: "#ffffff",
          correctLevel: window.QRCode.CorrectLevel.M
        });
      } catch (e) {
        if (tx.qrImageUrl) {
          wrap.innerHTML = `<img src="${tx.qrImageUrl}" alt="QRIS Ashtatic" class="w-56 h-56 object-contain rounded-lg">`;
        }
      }
    } else if (tx.qrImageUrl) {
      wrap.innerHTML = `<img src="${tx.qrImageUrl}" alt="QRIS Ashtatic" class="w-56 h-56 object-contain rounded-lg">`;
    } else {
      wrap.innerHTML = `<p class="text-xs text-rose-500">Kode QRIS tidak tersedia. Gunakan Link Bayar di bawah.</p>`;
    }

    const openUrlBtn = document.getElementById("btnOpenPaymentUrl");
    if (openUrlBtn && tx.payUrl) {
      openUrlBtn.href = tx.payUrl;
      openUrlBtn.classList.remove("hidden");
    }
  }

  function startQrisPollingAndCountdown(tx) {
    stopPaymentTimers();

    const countdownEl = document.getElementById("qrisCountdown");
    const expiryMs = tx.expiredAtISO
      ? new Date(tx.expiredAtISO).getTime()
      : ((tx.createdAt ? new Date(tx.createdAt).getTime() : Date.now()) + ONE_HOUR_MS);

    const updateTimer = async () => {
      const rem = Math.max(0, expiryMs - Date.now());
      const mins = Math.floor(rem / 60000);
      const secs = Math.floor((rem % 60000) / 1000);
      if (countdownEl) {
        countdownEl.innerText = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
      }
      if (rem <= 0) {
        await handleQrisExpired(tx);
      }
    };
    updateTimer();
    activeCountdownInterval = setInterval(updateTimer, 1000);

    // Polling setiap 5 detik selama belum lewat 1 jam
    activePollInterval = setInterval(async () => {
      if (Date.now() >= expiryMs) {
        await handleQrisExpired(tx);
        return;
      }
      await checkQrisStatus(tx.referenceId, true);
    }, 5000);
  }

  async function handleQrisExpired(tx) {
    stopPaymentTimers();

    if (tx && tx.status !== "expired" && tx.status !== "paid") {
      tx.status = "expired";
      await updatePaymentTransaction(tx.referenceId, { status: "expired" });
      await refreshBillingAndHistory();
    }

    const wrap = document.getElementById("qrisCodeWrapper");
    if (wrap) wrap.innerHTML = "";

    const expPeriodText = document.getElementById("expPeriodText");
    if (expPeriodText) {
      expPeriodText.innerText = (tx && (tx.monthLabel || tx.billingMonth)) || "-";
    }

    qrisActiveView.classList.add("hidden");
    qrisSuccessView.classList.add("hidden");
    if (qrisExpiredView) qrisExpiredView.classList.remove("hidden");
  }

  async function checkQrisStatus(referenceId, isAutoPoll = false) {
    if (!referenceId) return;

    // Blokir pembayaran jika transaksi QRIS sudah lewat 1 jam
    if (currentActiveTx && currentActiveTx.referenceId === referenceId && isTxExpired(currentActiveTx)) {
      await handleQrisExpired(currentActiveTx);
      if (!isAutoPoll) {
        showToast("Kode QRIS sudah melewati 1 jam. Silakan buat pembayaran QRIS baru.", "warning");
      }
      return;
    }

    if (!isAutoPoll && btnCheckQrisStatus) {
      btnCheckQrisStatus.disabled = true;
      btnCheckQrisStatus.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> <span>Memeriksa...</span>`;
    }

    try {
      const res = await fetch(`/api/payment/status/${encodeURIComponent(referenceId)}`);
      const result = await res.json();

      if (result.success && result.data) {
        const st = String(result.data.status || "").toUpperCase();
        const isPaid = result.data.isPaid || ["PAID", "SUCCESS", "SETTLEMENT", "COMPLETED"].includes(st);

        if (isPaid) {
          stopPaymentTimers();
          const paidAt = result.data.paid_at || new Date().toISOString();
          await updatePaymentTransaction(referenceId, {
            ...(currentActiveTx || {}),
            status: "paid",
            paidAt
          });

          if (currentActiveTx) {
            currentActiveTx.status = "paid";
            currentActiveTx.paidAt = paidAt;
          }

          showQrisPaidSuccess(currentActiveTx || {
            referenceId,
            monthLabel: "-",
            amount: result.data.amount || 0
          });
          await refreshBillingAndHistory();
          // Fitur #1: Auto-Buka Isolir Instan Saat QRIS Lunas
          if (activeAccount?.isolated) {
            const stillOverdue = monthlyBills.some(b =>
              b.status !== "paid" &&
              !b.isLockedBeforeLaunch &&
              (b.shouldAutoIsolate || b.isLate)
            );
            if (!stillOverdue) {
              const liftRes = await syncAutoIsolationStatus(activeAccount.ticketId, false, {
                reason: "qris_paid_auto_unisolate",
                referenceId
              });
              if (liftRes.success) {
                activeAccount.isolated = false;
                activeAccount.isolationReason = "";
                const mIdx = allAccounts.findIndex(a => a.ticketId === activeAccount.ticketId);
                if (mIdx !== -1) {
                  allAccounts[mIdx].isolated = false;
                  allAccounts[mIdx].isolationReason = "";
                }
                try { localStorage.setItem(SESSION_ACCOUNTS_CACHE_KEY, JSON.stringify(allAccounts)); } catch {}
                if (isolationNoticeModal) isolationNoticeModal.classList.add("hidden");
                renderAccountProfile();
                showToast("Pembayaran QRIS Lunas! Status isolir layanan Anda otomatis dibuka kembali.", "success", 6000);
                return;
              }
            }
          }
          showToast("Pembayaran QRIS berhasil dikonfirmasi LUNAS!", "success", 5000);
          return;
        }

        if (st === "EXPIRED" || st === "FAILED" || st === "CANCELLED") {
          await handleQrisExpired(currentActiveTx || { referenceId });
          if (!isAutoPoll) showToast("Transaksi QRIS telah kadaluarsa. Silakan buat kode QRIS baru.", "warning");
          return;
        }

        if (!isAutoPoll) {
          showToast("Pembayaran masih menunggu konfirmasi. Pastikan transfer QRIS sudah selesai.", "info");
        }
      }
    } catch (err) {
      if (!isAutoPoll) {
        showToast("Gagal mengecek status pembayaran. Coba lagi sebentar.", "warning");
      }
    } finally {
      if (!isAutoPoll && btnCheckQrisStatus) {
        btnCheckQrisStatus.disabled = false;
        btnCheckQrisStatus.innerHTML = `<i class="fa-solid fa-arrows-rotate"></i> <span>Cek Status Bayar</span>`;
      }
    }
  }

  function showQrisPaidSuccess(tx) {
    document.getElementById("succPeriodText").innerText = tx.monthLabel || tx.billingMonth || "-";
    document.getElementById("succRefText").innerText = tx.referenceId;
    document.getElementById("succAmountText").innerText = formatRp(tx.amount);
    qrisActiveView.classList.add("hidden");
    if (qrisExpiredView) qrisExpiredView.classList.add("hidden");
    qrisSuccessView.classList.remove("hidden");
  }

  function stopPaymentTimers() {
    if (activePollInterval) {
      clearInterval(activePollInterval);
      activePollInterval = null;
    }
    if (activeCountdownInterval) {
      clearInterval(activeCountdownInterval);
      activeCountdownInterval = null;
    }
  }

  function closeQrisModal() {
    stopPaymentTimers();
    qrisModal.classList.add("hidden");
    document.body.style.overflow = "auto";
  }

  if (btnCheckQrisStatus) {
    btnCheckQrisStatus.addEventListener("click", () => {
      if (currentActiveTx) checkQrisStatus(currentActiveTx.referenceId, false);
    });
  }
  if (btnCreateNewQrisFromExpired) {
    btnCreateNewQrisFromExpired.addEventListener("click", async () => {
      await refreshBillingAndHistory();
      const targetMonth = currentBillForModal?.billingMonth || currentActiveTx?.billingMonth;
      const latestBill = monthlyBills.find(b => b.billingMonth === targetMonth) || currentBillForModal;
      if (latestBill && latestBill.status !== "paid") {
        await startQrisPayment(latestBill);
      } else {
        closeQrisModal();
        showToast("Tagihan untuk periode ini sudah berstatus LUNAS.", "success");
      }
    });
  }
  if (btnCloseExpiredModal) btnCloseExpiredModal.addEventListener("click", closeQrisModal);
  if (btnCloseQrisModal) btnCloseQrisModal.addEventListener("click", closeQrisModal);
  if (btnDoneSuccessModal) btnDoneSuccessModal.addEventListener("click", closeQrisModal);
  if (btnViewReceiptFromSuccess) {
    btnViewReceiptFromSuccess.addEventListener("click", () => {
      closeQrisModal();
      if (currentActiveTx) openReceiptModal(currentActiveTx);
    });
  }

  // ==========================================================
  // 6. MODAL STRUK / BUKTI PEMBAYARAN
  // ==========================================================
  function openReceiptModal(tx) {
    if (!receiptModal || !tx) return;

    const paidDate = (tx.paidAt || tx.createdAt)
      ? new Date(tx.paidAt || tx.createdAt).toLocaleString("id-ID", {
          weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit"
        })
      : "-";

    document.getElementById("rcpTotalAmount").innerText = formatRp(tx.amount);
    document.getElementById("rcpPaidDate").innerText = paidDate;
    document.getElementById("rcpRefId").innerText = tx.referenceId || "-";
    document.getElementById("rcpSubId").innerText = tx.subscriptionId || "-";
    document.getElementById("rcpCustomerName").innerText = tx.fullName || (activeAccount?.fullName || "-");
    document.getElementById("rcpPhone").innerText = tx.phone || (activeAccount?.phone || "-");
    document.getElementById("rcpPackage").innerText = `${tx.packageName || "Wifi AirPro"} (${tx.packageSpeed || "150 Mbps"})`;
    document.getElementById("rcpPeriod").innerText = tx.monthLabel || tx.billingMonth || "-";
    document.getElementById("rcpBaseAmount").innerText = formatRp(tx.baseAmount || tx.amount);
    const rcpNfRow = document.getElementById("rcpNetflixRow");
    const rcpNfLbl = document.getElementById("rcpNetflixLabel");
    const rcpNfAmt = document.getElementById("rcpNetflixAmount");
    if (rcpNfRow && rcpNfAmt) {
      const nfAmt = Number(tx.netflixAmount || 0);
      if (nfAmt > 0) {
        rcpNfRow.classList.remove("hidden");
        if (rcpNfLbl) rcpNfLbl.innerText = tx.netflixLabel || "Tambahan Bonus Netflix";
        rcpNfAmt.innerText = `+ ${formatRp(nfAmt)}`;
      } else {
        rcpNfRow.classList.add("hidden");
      }
    }
    const rcpExRow = document.getElementById("rcpExtraAddonRow");
    const rcpExLbl = document.getElementById("rcpExtraAddonLabel");
    const rcpExAmt = document.getElementById("rcpExtraAddonAmount");
    if (rcpExRow && rcpExAmt) {
      const exAmt = Number(tx.extraAddonAmount || 0);
      if (exAmt > 0) {
        rcpExRow.classList.remove("hidden");
        if (rcpExLbl) rcpExLbl.innerText = tx.extraAddonLabel || "Add-on Hiburan / Gaming";
        rcpExAmt.innerText = `+ ${formatRp(exAmt)}`;
      } else {
        rcpExRow.classList.add("hidden");
      }
    }
    document.getElementById("rcpLateFee").innerText = formatRp(tx.lateFee || 0);
    const refDiscRow = document.getElementById("rcpRefDiscountRow");
    const refDiscEl = document.getElementById("rcpRefDiscount");
    if (refDiscRow && refDiscEl) {
      const refDisc = Number(tx.referralDiscount || 0);
      if (refDisc > 0) {
        refDiscRow.classList.remove("hidden");
        refDiscEl.innerText = `- ${formatRp(refDisc)}`;
      } else {
        refDiscRow.classList.add("hidden");
      }
    }
    const rcpSlaRow = document.getElementById("rcpSlaCompRow");
    const rcpSlaEl = document.getElementById("rcpSlaCompAmount");
    if (rcpSlaRow && rcpSlaEl) {
      const slaDisc = Number(tx.slaCompensationDiscount || 0);
      if (slaDisc > 0) {
        rcpSlaRow.classList.remove("hidden");
        rcpSlaEl.innerText = `- ${formatRp(slaDisc)}`;
      } else {
        rcpSlaRow.classList.add("hidden");
      }
    }
    const methodEl = document.getElementById("rcpMethod");
    if (methodEl) methodEl.innerText = cleanMethodLabel(tx.paymentMethod);

    receiptModal.classList.remove("hidden");
    document.body.style.overflow = "hidden";
  }

  if (btnCloseReceiptModal) {
    btnCloseReceiptModal.addEventListener("click", () => {
      receiptModal.classList.add("hidden");
      document.body.style.overflow = "auto";
    });
  }

  // ==========================================================
  // 7. FITUR AKUN: LAPOR GANGGUAN JARINGAN LANGSUNG
  // ==========================================================
  let selectedReportCat = "";
  let selectedReportLabel = "";
  let attachedSpeedTest = null;
  const accCatBtns = document.querySelectorAll(".acc-cat-btn");
  const accReportWifiBox = document.getElementById("accReportWifiBox");
  const accReportForm = document.getElementById("accReportForm");
  const accRepPhone = document.getElementById("accRepPhone");
  const btnRefreshAccReports = document.getElementById("btnRefreshAccReports");
  const btnAccRepSpeedTest = document.getElementById("btnAccRepSpeedTest");
  const accRepSpeedSummary = document.getElementById("accRepSpeedSummary");

  if (btnAccRepSpeedTest) {
    btnAccRepSpeedTest.addEventListener("click", async () => {
      const orig = btnAccRepSpeedTest.innerHTML;
      btnAccRepSpeedTest.disabled = true;
      btnAccRepSpeedTest.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Mengukur...`;
      if (accRepSpeedSummary) accRepSpeedSummary.innerText = "Sedang mengukur ping & download kecepatan koneksi...";
      try {
        const res = await runNetworkSpeedTest((stage, payload) => {
          if (stage === "ping" && accRepSpeedSummary) {
            accRepSpeedSummary.innerText = `Uji Ping (${payload.attempt}/${payload.totalAttempts}): ${payload.latestMs} ms...`;
          } else if (stage === "download" && accRepSpeedSummary) {
            accRepSpeedSummary.innerText = `Uji Download ${payload.progress}%: ${payload.instantMbps} Mbps...`;
          }
        });
        attachedSpeedTest = res;
        if (accRepSpeedSummary) {
          accRepSpeedSummary.innerHTML = `<span class="text-emerald-300 font-bold">Terlampir: Ping ${res.pingMs} ms • Jitter ${res.jitterMs} ms • Download ${res.downloadMbps} Mbps</span>`;
        }
        showToast(`Hasil Speed Test (${res.downloadMbps} Mbps, Ping ${res.pingMs} ms) siap dilampirkan ke laporan!`, "success");
      } finally {
        btnAccRepSpeedTest.disabled = false;
        btnAccRepSpeedTest.innerHTML = orig;
      }
    });
  }

  accCatBtns.forEach(btn => {
    btn.addEventListener("click", () => {
      selectedReportCat = btn.getAttribute("data-cat") || "";
      selectedReportLabel = btn.getAttribute("data-label") || "";

      accCatBtns.forEach(b => {
        b.classList.remove("border-rose-400", "bg-rose-950/40", "ring-1", "ring-rose-400/50");
        b.classList.add("border-slate-800", "bg-slate-950/80");
      });
      btn.classList.remove("border-slate-800", "bg-slate-950/80");
      btn.classList.add("border-rose-400", "bg-rose-950/40", "ring-1", "ring-rose-400/50");

      if (accReportWifiBox) {
        if (selectedReportCat === "ganti_wifi") {
          accReportWifiBox.classList.remove("hidden");
        } else {
          accReportWifiBox.classList.add("hidden");
        }
      }
    });
  });

  // Lapor Cepat 1-Klik + Panduan Cek Awal Router (#2)
  const QUICK_REPORT_PRESETS = {
    mati_los: {
      cat: "mati_los",
      urgency: "darurat",
      defaultDesc: "Lampu modem berkedip merah (LOS) dan koneksi internet mati total.",
      checklist: [
        "1. Periksa kabel fiber optik berwarna kuning/biru di belakang modem, pastikan tidak kendor atau tertekuk patah.",
        "2. Cabut adaptor listrik modem selama 30 detik lalu colok kembali, tunggu 2 menit hingga lampu indikator menyala stabil.",
        "3. Jika lampu LOS masih berkedip merah, langsung klik Kirim Laporan di bawah agar teknisi kami datang."
      ]
    },
    lemot_lag: {
      cat: "lemot_lag",
      urgency: "tinggi",
      defaultDesc: "Koneksi internet terasa sangat lambat, video buffering, atau ping game tinggi.",
      checklist: [
        "1. Restart router 1 kali (matikan 20 detik lalu nyalakan ulang) untuk menyegarkan jalur koneksi.",
        "2. Cek menu Kelola WiFi apakah ada perangkat asing atau unduhan besar yang menyedot bandwidth.",
        "3. Tekan tombol 'Tes & Lampirkan' Speed Test di bawah sebelum mengirim laporan agar teknisi mudah mendiagnosis."
      ]
    },
    ganti_wifi: {
      cat: "ganti_wifi",
      urgency: "sedang",
      defaultDesc: "Mohon bantuannya untuk mengganti Nama WiFi (SSID) dan Kata Sandi sesuai data baru di atas.",
      checklist: [
        "1. Pastikan Nama WiFi baru minimal 3 karakter dan Kata Sandi baru minimal 8 karakter tanpa spasi berlebihan.",
        "2. Anda juga dapat langsung mengubah sendiri lewat menu Kelola WiFi jika sedang tersambung.",
        "3. Setelah Admin menyetujui permintaan ini, Nama & Sandi WiFi baru otomatis muncul di Profil akun Anda."
      ]
    },
    hiburan: {
      cat: "lainnya",
      urgency: "sedang",
      defaultDesc: "Terdapat kendala akses atau login pada layanan tambahan YouTube / Netflix di jaringan WiFi.",
      checklist: [
        "1. Untuk Bonus Netflix, pastikan Anda memakai email, sandi, profile & PIN sesuai Brankas Akun Netflix di tab Profil.",
        "2. Pastikan koneksi utama WiFi berjalan lancar terlebih dahulu lewat uji Speed Test di bawah.",
        "3. Jelaskan pesan error atau screenshot kendala di kolom detail agar tim support cepat membantu."
      ]
    }
  };
  const accRepQuickChecklistBox = document.getElementById("accRepQuickChecklistBox");
  let lastQuickPresetDesc = "";
  document.querySelectorAll(".acc-quick-rep-btn").forEach(qBtn => {
    qBtn.addEventListener("click", () => {
      const presetKey = qBtn.getAttribute("data-quick-preset") || qBtn.getAttribute("data-quick-cat") || "";
      const preset = QUICK_REPORT_PRESETS[presetKey];
      if (!preset) return;

      const targetCatBtn = Array.from(accCatBtns).find(b => b.getAttribute("data-cat") === preset.cat);
      if (targetCatBtn) targetCatBtn.click();

      const urgSel = document.getElementById("accRepUrgency");
      if (urgSel) urgSel.value = preset.urgency;

      const descEl = document.getElementById("accRepDesc");
      if (descEl && (!descEl.value.trim() || descEl.value.trim() === lastQuickPresetDesc)) {
        descEl.value = preset.defaultDesc;
        lastQuickPresetDesc = preset.defaultDesc;
      }

      if (accRepQuickChecklistBox) {
        accRepQuickChecklistBox.innerHTML = `
          <div class="font-bold text-cyan-300 flex items-center gap-1.5">
            <i class="fa-solid fa-list-check"></i> Cek Awal Sebelum Lapor:
          </div>
          ${preset.checklist.map(step => `<div>${step}</div>`).join("")}
        `;
        accRepQuickChecklistBox.classList.remove("hidden");
      }
      showToast("Kategori & panduan cek awal terisi otomatis!", "info", 2200);
    });
  });

  if (accReportForm) {
    accReportForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!activeAccount) return;

      if (!selectedReportCat) {
        showToast("Silakan pilih salah satu kategori kendala terlebih dahulu.", "warning");
        return;
      }

      const desc = (document.getElementById("accRepDesc")?.value || "").trim();
      if (!desc) {
        showToast("Mohon tuliskan detail kendala yang Anda alami.", "warning");
        return;
      }

      const contactPhone = (accRepPhone?.value || activeAccount.phone || "").trim();
      const urgency = document.getElementById("accRepUrgency")?.value || "sedang";
      const customSSID = document.getElementById("accRepNewSSID")?.value?.trim() || "";
      const customPassword = document.getElementById("accRepNewPass")?.value || "";

      if (selectedReportCat === "ganti_wifi") {
        if (!customSSID && !customPassword) {
          showToast("Isi Nama WiFi (SSID) baru atau Sandi baru yang diinginkan.", "warning");
          return;
        }
        if (customSSID && customSSID.length < 3) {
          showToast("Nama WiFi (SSID) baru minimal 3 karakter.", "warning");
          return;
        }
        if (customPassword && customPassword.length < 8) {
          showToast("Kata sandi WiFi baru minimal 8 karakter.", "warning");
          return;
        }
      }

      const submitBtn = document.getElementById("btnAccSubmitReport");
      const origHtml = submitBtn ? submitBtn.innerHTML : "";
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> <span>Mengirim Laporan...</span>`;
      }

      try {
        const speedNote = attachedSpeedTest
          ? `\n[Lampiran Speed Test: Download ${attachedSpeedTest.downloadMbps} Mbps | Ping ${attachedSpeedTest.pingMs} ms | Jitter ${attachedSpeedTest.jitterMs} ms]`
          : "";
        const res = await submitNetworkReport({
          subscriptionId: activeAccount.subscriptionId,
          ticketId: activeAccount.ticketId,
          customerName: activeAccount.fullName || "Pelanggan Ashtatic",
          phone: contactPhone,
          category: selectedReportCat,
          categoryLabel: selectedReportLabel,
          urgency,
          description: `${desc}${speedNote}`,
          customSSID,
          customPassword,
          speedTestResult: attachedSpeedTest
        });

        if (res.success) {
          showToast(`Laporan ${res.reportId} berhasil dikirim ke tim teknisi!`, "success", 4500);

          const createdBox = document.getElementById("accReportCreatedBox");
          const createdIdEl = document.getElementById("accRepCreatedId");
          const waBtn = document.getElementById("btnAccReportWaForward");

          if (createdIdEl) createdIdEl.innerText = res.reportId;
          if (waBtn) {
            const waText =
              `Halo CS & Teknisi Ashtatic,\n` +
              `Saya melaporkan kendala jaringan dari Portal Akun:\n\n` +
              `*No. Tiket Laporan:* ${res.reportId}\n` +
              `*ID Langganan:* ${activeAccount.subscriptionId}\n` +
              `*Nama:* ${activeAccount.fullName}\n` +
              `*No. WA:* ${contactPhone}\n` +
              `*Kategori:* ${selectedReportLabel}\n` +
              `*Urgensi:* ${urgency.toUpperCase()}\n` +
              (customSSID ? `*Req SSID Baru:* ${customSSID}\n` : "") +
              `*Keluhan:* ${desc}\n\n` +
              `Mohon bantuannya untuk segera ditindaklanjuti. Terima kasih!`;
            waBtn.href = `https://wa.me/${OFFICIAL_CS_PHONE}?text=${encodeURIComponent(waText)}`;
          }
          if (createdBox) createdBox.classList.remove("hidden");

          accReportForm.reset();
          if (accRepPhone) accRepPhone.value = activeAccount.phone || "";
          accCatBtns.forEach(b => {
            b.classList.remove("border-rose-400", "bg-rose-950/40", "ring-1", "ring-rose-400/50");
            b.classList.add("border-slate-800", "bg-slate-950/80");
          });
          selectedReportCat = "";
          selectedReportLabel = "";
          attachedSpeedTest = null;
          if (accRepSpeedSummary) accRepSpeedSummary.innerText = "Opsional: lampirkan hasil tes jaringan ke laporan teknisi.";
          if (accReportWifiBox) accReportWifiBox.classList.add("hidden");
          if (accRepQuickChecklistBox) accRepQuickChecklistBox.classList.add("hidden");
          lastQuickPresetDesc = "";

          await loadAccountReports();
        } else {
          showToast("Gagal mengirim laporan gangguan. Silakan coba lagi.", "error");
        }
      } catch (err) {
        console.error("Submit account report error:", err);
        showToast("Terjadi kendala saat mengirim laporan.", "error");
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = origHtml;
        }
      }
    });
  }

  async function loadAccountReports() {
    if (!activeAccount) return;
    if (accRepPhone && !accRepPhone.value) {
      accRepPhone.value = activeAccount.phone || "";
    }

    const listContainer = document.getElementById("accReportsHistoryList");
    const badgeEl = document.getElementById("tabLaporBadge");
    if (!listContainer) return;

    try {
      const queryKey = activeAccount.subscriptionId || activeAccount.ticketId || activeAccount.phone;
      const res = await getReportsBySubscription(queryKey);
      const reports = (res && Array.isArray(res.data)) ? res.data : [];
      accReportsList = reports;
      renderSpeedTestHistoryChart();

      if (badgeEl) badgeEl.innerText = reports.length;

      if (reports.length === 0) {
        listContainer.innerHTML = `
          <div class="p-6 rounded-xl bg-slate-950/60 border border-slate-800 text-center text-xs text-slate-400 space-y-1.5">
            <i class="fa-solid fa-check-double text-emerald-400 text-lg"></i>
            <p>Belum ada riwayat laporan gangguan untuk akun ini.</p>
          </div>
        `;
        return;
      }

      listContainer.innerHTML = reports.map(rep => {
        const st = (rep.status || "menunggu").toLowerCase();
        let stBadge = `<span class="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 text-[10px] font-bold uppercase">Menunggu</span>`;
        if (st === "proses") {
          stBadge = `<span class="px-2 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-400/50 text-cyan-300 text-[10px] font-bold uppercase">Ditangani Teknisi</span>`;
        } else if (st === "selesai") {
          stBadge = `<span class="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 text-[10px] font-black uppercase">Selesai</span>`;
        }

        const dt = rep.createdAt
          ? new Date(rep.createdAt).toLocaleString("id-ID", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
          : "-";

        const techInfo = rep.technician
          ? `<div class="text-[11px] text-cyan-300 font-semibold mt-1"><i class="fa-solid fa-user-gear mr-1"></i>Teknisi: ${rep.technician}</div>`
          : "";
        const visitInfo = rep.technicianVisitDate
          ? `<div class="text-[11px] text-amber-300 font-semibold mt-0.5"><i class="fa-regular fa-calendar-check mr-1"></i>Jadwal Kunjungan: ${rep.technicianVisitDate}${rep.technicianVisitSlot ? ` (${rep.technicianVisitSlot})` : ""}</div>`
          : "";
        const wifiReqInfo = (rep.customSSID || rep.customPassword)
          ? `<div class="text-[11px] font-mono text-purple-200 bg-purple-950/40 p-2 rounded-lg border border-purple-500/30 mt-1.5 space-y-0.5">
              <div>Permintaan WiFi Baru: <strong>${rep.customSSID || "(Tetap)"}</strong> • Sandi: <strong>${rep.customPassword ? "••••••••" : "(Tetap)"}</strong></div>
              ${rep.wifiApplied ? `<div class="text-emerald-300 font-sans font-bold"><i class="fa-solid fa-check-double mr-1"></i>Disetujui &amp; sudah tampil di Profil &amp; Atur WiFi</div>` : ""}
            </div>`
          : "";
        const notesInfo = rep.adminNotes
          ? `<div class="text-[11px] text-emerald-300 bg-emerald-950/40 p-2 rounded-lg border border-emerald-500/30 mt-1.5"><i class="fa-solid fa-comment-dots mr-1"></i>${rep.adminNotes}</div>`
          : "";

        let ratingBlock = "";
        if (st === "selesai") {
          if (rep.customerRating) {
            const stars = Array.from({ length: 5 }, (_, idx) =>
              `<i class="fa-${idx < rep.customerRating ? "solid text-amber-400" : "regular text-slate-600"} fa-star"></i>`
            ).join("");
            ratingBlock = `
              <div class="p-2.5 rounded-lg bg-amber-950/30 border border-amber-500/30 mt-2 space-y-1">
                <div class="flex items-center justify-between gap-2 text-[11px]">
                  <span class="font-bold text-amber-300">Rating Penanganan Anda:</span>
                  <span class="flex items-center gap-0.5">${stars}</span>
                </div>
                ${rep.customerFeedback ? `<div class="text-[11px] text-slate-300 italic">"${rep.customerFeedback}"</div>` : ""}
              </div>
            `;
          } else {
            ratingBlock = `
              <div class="p-2.5 rounded-lg bg-slate-900/90 border border-amber-500/30 mt-2 space-y-2" data-rating-box="${rep.reportId}">
                <div class="flex items-center justify-between gap-2 text-[11px]">
                  <span class="font-bold text-amber-300">Beri Rating Penanganan Teknisi:</span>
                  <div class="flex items-center gap-1" data-star-group="${rep.reportId}">
                    ${[1, 2, 3, 4, 5].map(v => `<button type="button" data-star-val="${v}" data-star-rep="${rep.reportId}" class="text-slate-500 hover:text-amber-400 text-sm transition" title="${v} Bintang"><i class="fa-regular fa-star"></i></button>`).join("")}
                  </div>
                </div>
                <div class="flex gap-1.5">
                  <input type="text" data-rating-input="${rep.reportId}" maxlength="250" placeholder="Komentar singkat (opsional)..." class="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-[11px] text-white focus:border-amber-400 focus:outline-none">
                  <button type="button" data-submit-rating="${rep.reportId}" class="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[11px] shrink-0 transition">Kirim</button>
                </div>
              </div>
            `;
          }
        }

        return `
          <div class="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 space-y-1.5 text-xs">
            <div class="flex items-center justify-between gap-2">
              <span class="font-mono font-bold text-rose-300 text-[11px]">${rep.reportId}</span>
              ${stBadge}
            </div>
            <div class="font-bold text-white">${rep.categoryLabel || rep.category}</div>
            <p class="text-[11px] text-slate-300 leading-relaxed">${rep.description || "-"}</p>
            ${wifiReqInfo}
            <div class="text-[10px] text-slate-500 font-mono">${dt}</div>
            ${techInfo}
            ${visitInfo}
            ${notesInfo}
            ${ratingBlock}
          </div>
        `;
      }).join("");

      // Pasang Event Star Rating & Kirim Feedback Teknisi (#7)
      listContainer.querySelectorAll("[data-star-rep]").forEach(starBtn => {
        starBtn.addEventListener("click", () => {
          const repId = starBtn.getAttribute("data-star-rep");
          const val = Number(starBtn.getAttribute("data-star-val") || 5);
          const group = listContainer.querySelector(`[data-star-group="${repId}"]`);
          if (!group) return;
          group.setAttribute("data-selected-rating", String(val));
          group.querySelectorAll("[data-star-val]").forEach(btn => {
            const bVal = Number(btn.getAttribute("data-star-val"));
            const icon = btn.querySelector("i");
            if (icon) {
              icon.className = bVal <= val ? "fa-solid fa-star text-amber-400" : "fa-regular fa-star text-slate-500";
            }
          });
        });
      });

      listContainer.querySelectorAll("[data-submit-rating]").forEach(submitBtn => {
        submitBtn.addEventListener("click", async () => {
          const repId = submitBtn.getAttribute("data-submit-rating");
          const group = listContainer.querySelector(`[data-star-group="${repId}"]`);
          const rating = Number(group?.getAttribute("data-selected-rating") || 0);
          if (!rating || rating < 1 || rating > 5) {
            showToast("Silakan pilih 1 sampai 5 bintang terlebih dahulu.", "warning");
            return;
          }
          const feedback = listContainer.querySelector(`[data-rating-input="${repId}"]`)?.value?.trim() || "";
          const orig = submitBtn.innerHTML;
          submitBtn.disabled = true;
          submitBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i>`;
          try {
            const res = await submitReportRating(repId, rating, feedback);
            if (res.success) {
              showToast("Terima kasih! Rating penanganan teknisi tersimpan.", "success");
              await loadAccountReports();
            } else {
              showToast("Gagal mengirim rating.", "error");
            }
          } finally {
            submitBtn.disabled = false;
            submitBtn.innerHTML = orig;
          }
        });
      });
    } catch (err) {
      console.warn("Load account reports warning:", err);
    }
  }

  if (btnRefreshAccReports) {
    btnRefreshAccReports.addEventListener("click", async () => {
      const orig = btnRefreshAccReports.innerHTML;
      btnRefreshAccReports.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i>`;
      await loadAccountReports();
      btnRefreshAccReports.innerHTML = orig;
      showToast("Riwayat laporan diperbarui.", "success");
    });
  }

  // ==========================================================
  // 8. FITUR AKUN: KELOLA WIFI REAL-TIME (SSID, SANDI & PERANGKAT)
  // ==========================================================
  let accWifiPassVisible = false;
  let accProfWifiPassVisible = false;
  let isSavingOwnWifi = false;
  let accDisplayedDevices = [];

  function stopAccWifiRealtimeMonitoring() {
    if (typeof accUnsubscribeWifi === "function") {
      accUnsubscribeWifi();
      accUnsubscribeWifi = null;
    }
    if (accWifiScanInterval) {
      clearInterval(accWifiScanInterval);
      accWifiScanInterval = null;
    }
  }

  function startAccWifiRealtimeMonitoring(ticketId) {
    stopAccWifiRealtimeMonitoring();
    if (!ticketId) return;

    accUnsubscribeWifi = subscribeCustomerRecord(ticketId, (updated) => {
      if (!activeAccount) return;
      const prevSSID = activeAccount.wifiSSID || "";
      const prevPass = activeAccount.wifiPassword || "";
      const wifiChanged = Boolean(
        (updated.wifiSSID && updated.wifiSSID !== prevSSID) ||
        (updated.wifiPassword && updated.wifiPassword !== prevPass)
      );

      activeAccount = { ...activeAccount, ...updated };
      const idx = allAccounts.findIndex(a => a.ticketId === activeAccount.ticketId);
      if (idx !== -1) allAccounts[idx] = activeAccount;
      localStorage.setItem(SESSION_ACCOUNTS_CACHE_KEY, JSON.stringify(allAccounts));

      renderAccountWifiSection();
      renderFullProfileSection();

      if (wifiChanged && !isSavingOwnWifi) {
        showToast("Nama WiFi / Kata Sandi Anda telah disetujui dan diperbarui!", "success", 4500);
        loadAccountReports();
      }
    });

    runAccWifiLiveScan(true);
    accWifiScanInterval = setInterval(() => {
      runAccWifiLiveScan(false);
    }, 5000);
  }

  async function runAccWifiLiveScan(forceRefresh = false) {
    if (!activeAccount) return;
    const scanRes = await fetchLiveNetworkDevices(forceRefresh);
    const liveBadge = document.getElementById("accWifiLiveBadge");
    const liveSub = document.getElementById("accWifiLiveSub");

    if (scanRes.supported) {
      accLiveModeSupported = true;
      accLiveWifiDevices = scanRes.devices || [];
      if (liveBadge) liveBadge.classList.remove("hidden");
      if (liveSub) {
        const tStr = scanRes.scannedAt
          ? new Date(scanRes.scannedAt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" })
          : "";
        const routerText = scanRes.gateway ? ` • Router: ${scanRes.gateway.ip}` : "";
        liveSub.innerText = `Live ARP Real-Time (${scanRes.subnet || "LAN"}${routerText}) • Update ${tStr}`;
      }
      renderAccountWifiSection();
    } else {
      accLiveModeSupported = false;
      const cloudFresh = isCloudWifiSyncFresh(activeAccount);
      if (liveBadge) liveBadge.classList.toggle("hidden", !cloudFresh);
      if (liveSub) {
        if (cloudFresh) {
          const syncTs = activeAccount.wifiSyncUpdatedAt || activeAccount.wifiSyncedAt;
          const tStr = syncTs ? new Date(syncTs).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "";
          liveSub.innerText = `Live Cloud Sync PC/Router (${activeAccount.wifiSubnet || "LAN"}) • Update ${tStr}`;
        } else {
          liveSub.innerText = "Mode Cloud — Pemindai WiFi Real-Time Lokal Sedang Offline.";
        }
      }
      renderAccountWifiSection();
    }
  }

  function renderSpeedTestHistoryChart() {
    const barsEl = document.getElementById("accSpeedHistoryBars");
    const statsEl = document.getElementById("accSpeedHistoryStats");
    const diagBox = document.getElementById("accSpeedDiagBox");
    const diagTitle = document.getElementById("accSpeedDiagTitle");
    const diagAdvice = document.getElementById("accSpeedDiagAdvice");

    // Update SLA Uptime & Kompensasi Card
    const slaStats = computeCustomerSlaUptimeStats(activeAccount, latestNetworkStatus, accReportsList || [], new Date());
    const slaPctEl = document.getElementById("accSlaUptimePct");
    const slaTierEl = document.getElementById("accSlaTierBadge");
    const slaPingEl = document.getElementById("accSlaAvgPing");
    const slaJitterEl = document.getElementById("accSlaAvgJitter");
    const slaCompEl = document.getElementById("accSlaCompStatus");
    if (slaPctEl) slaPctEl.innerText = `${slaStats.uptimePercent}%`;
    if (slaTierEl) {
      slaTierEl.innerText = slaStats.slaTier;
      slaTierEl.className = `px-2.5 py-0.5 rounded-full font-bold text-[10px] border ${
        slaStats.slaTone === "rose"
          ? "bg-rose-950 border-rose-500/40 text-rose-300"
          : slaStats.slaTone === "amber"
            ? "bg-amber-950 border-amber-500/40 text-amber-300"
            : "bg-emerald-950 border-emerald-500/40 text-emerald-300"
      }`;
    }
    if (slaPingEl) slaPingEl.innerText = slaStats.avgPingMs > 0 ? `${slaStats.avgPingMs} ms` : "-";
    if (slaJitterEl) slaJitterEl.innerText = slaStats.avgJitterMs > 0 ? `${slaStats.avgJitterMs} ms` : "-";
    if (slaCompEl) {
      const compBill = monthlyBills.find(b => Number(b.slaCompensationDiscount || 0) > 0);
      if (compBill) {
        slaCompEl.innerText = `-Rp 5rb (${compBill.billingMonth})`;
        slaCompEl.className = "text-xs font-black text-emerald-400 font-mono";
      } else {
        slaCompEl.innerText = "Normal (Rp 0)";
        slaCompEl.className = "text-xs font-black text-slate-300 font-mono";
      }
    }

    if (!barsEl) return;

    const history = Array.isArray(activeAccount?.speedTestHistory) ? activeAccount.speedTestHistory.slice(0, 8) : [];
    if (history.length === 0) {
      if (statsEl) statsEl.innerText = "Belum ada riwayat tes";
      if (diagBox) diagBox.classList.add("hidden");
      barsEl.innerHTML = `<div class="w-full text-center text-[11px] text-slate-500 py-6">Klik "Mulai Tes Koneksi" di atas untuk merekam grafik kualitas WiFi Anda.</div>`;
      return;
    }

    const latestDiag = evaluateSpeedDiagnostics(history[0], activeAccount?.packageSpeed || "150 Mbps");
    if (diagBox && diagTitle && diagAdvice) {
      diagBox.classList.remove("hidden");
      const toneBorder = latestDiag.tone === "rose"
        ? "border-rose-500/45 bg-rose-950/35"
        : latestDiag.tone === "amber"
          ? "border-amber-500/45 bg-amber-950/35"
          : "border-emerald-500/45 bg-emerald-950/30";
      const toneText = latestDiag.tone === "rose" ? "text-rose-300" : latestDiag.tone === "amber" ? "text-amber-300" : "text-emerald-300";
      diagBox.className = `p-3 sm:p-3.5 rounded-xl border text-xs space-y-1 ${toneBorder}`;
      diagTitle.className = `font-extrabold ${toneText}`;
      diagTitle.innerText = `${latestDiag.title} (${history[0].downloadMbps} Mbps • Ping ${history[0].pingMs} ms)`;
      diagAdvice.innerText = latestDiag.advice;
    }

    const chronological = [...history].reverse();
    const maxDl = Math.max(10, ...chronological.map(x => Number(x.downloadMbps || 0)));
    const avgDl = Math.round(chronological.reduce((s, x) => s + Number(x.downloadMbps || 0), 0) / chronological.length);
    const bestDl = Math.max(...chronological.map(x => Number(x.downloadMbps || 0)));
    if (statsEl) statsEl.innerText = `Rata-rata ${avgDl} Mbps • Puncak ${bestDl} Mbps`;

    barsEl.innerHTML = chronological.map(item => {
      const dl = Number(item.downloadMbps || 0);
      const pctHeight = Math.max(14, Math.min(100, Math.round((dl / maxDl) * 100)));
      const tLabel = item.testedAt
        ? new Date(item.testedAt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })
        : "-";
      const barTone = dl >= 20 ? "from-emerald-400 to-cyan-400" : dl >= 5 ? "from-amber-400 to-cyan-400" : "from-rose-500 to-amber-400";
      return `
        <div class="flex-1 min-w-[34px] flex flex-col items-center gap-1 text-center">
          <span class="text-[9px] font-mono font-bold text-white">${dl}M</span>
          <div class="w-full max-w-[26px] h-16 rounded-lg bg-slate-900 border border-slate-800 flex items-end overflow-hidden p-0.5">
            <div class="w-full rounded bg-gradient-to-t ${barTone} transition-all" style="height: ${pctHeight}%"></div>
          </div>
          <span class="text-[9px] font-mono text-slate-400">${escapeHtml(tLabel)}</span>
        </div>
      `;
    }).join("");
  }

  const btnAccRunSpeedTest = document.getElementById("btnAccRunSpeedTest");
  if (btnAccRunSpeedTest) {
    btnAccRunSpeedTest.addEventListener("click", async () => {
      const orig = btnAccRunSpeedTest.innerHTML;
      const pingEl = document.getElementById("accSpeedPingVal");
      const jitterEl = document.getElementById("accSpeedJitterVal");
      const dlEl = document.getElementById("accSpeedDownloadVal");
      const statusEl = document.getElementById("accSpeedStatusText");
      const barEl = document.getElementById("accSpeedProgressBar");

      btnAccRunSpeedTest.disabled = true;
      btnAccRunSpeedTest.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Mengukur...`;
      if (pingEl) pingEl.innerText = "... ms";
      if (jitterEl) jitterEl.innerText = "... ms";
      if (dlEl) dlEl.innerText = "... Mbps";
      if (barEl) barEl.style.width = "10%";

      try {
        const res = await runNetworkSpeedTest((stage, payload) => {
          if (stage === "ping") {
            if (pingEl) pingEl.innerText = `${payload.latestMs} ms`;
            if (statusEl) statusEl.innerText = `Menguji latensi ping (${payload.attempt}/${payload.totalAttempts})...`;
            if (barEl) barEl.style.width = `${10 + payload.attempt * 6}%`;
          } else if (stage === "download") {
            if (dlEl) dlEl.innerText = `${payload.instantMbps} Mbps`;
            if (statusEl) statusEl.innerText = `Menguji kecepatan download aktual (${payload.progress}%)...`;
            if (barEl) barEl.style.width = `${40 + Math.round(payload.progress * 0.6)}%`;
          }
        });
        if (pingEl) pingEl.innerText = `${res.pingMs} ms`;
        if (jitterEl) jitterEl.innerText = `${res.jitterMs} ms`;
        if (dlEl) dlEl.innerText = `${res.downloadMbps} Mbps`;
        if (barEl) barEl.style.width = "100%";
        if (statusEl) {
          const quality = res.downloadMbps >= 20 ? "Koneksi Cepat & Stabil" : res.downloadMbps >= 5 ? "Koneksi Normal" : "Koneksi Terdeteksi Lambat";
          statusEl.innerText = `${quality} • Diukur pada ${new Date(res.testedAt).toLocaleTimeString("id-ID")}`;
        }
        attachedSpeedTest = res;
        if (activeAccount?.ticketId) {
          const saved = await saveCustomerSpeedTestHistory(
            activeAccount.ticketId,
            res,
            activeAccount.speedTestHistory || []
          );
          if (saved?.speedTestHistory) {
            activeAccount.speedTestHistory = saved.speedTestHistory;
            const idx = allAccounts.findIndex(a => a.ticketId === activeAccount.ticketId);
            if (idx !== -1) allAccounts[idx].speedTestHistory = saved.speedTestHistory;
            try { localStorage.setItem(SESSION_ACCOUNTS_CACHE_KEY, JSON.stringify(allAccounts)); } catch {}
          }
          renderSpeedTestHistoryChart();
        }
        showToast(`Tes selesai: ${res.downloadMbps} Mbps (Ping ${res.pingMs} ms)`, "success");
      } finally {
        btnAccRunSpeedTest.disabled = false;
        btnAccRunSpeedTest.innerHTML = orig;
      }
    });
  }

  const btnAccScanWifiDevices = document.getElementById("btnAccScanWifiDevices");
  if (btnAccScanWifiDevices) {
    btnAccScanWifiDevices.addEventListener("click", async () => {
      const orig = btnAccScanWifiDevices.innerHTML;
      btnAccScanWifiDevices.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i>`;
      btnAccScanWifiDevices.disabled = true;
      await runAccWifiLiveScan(true);
      btnAccScanWifiDevices.innerHTML = orig;
      btnAccScanWifiDevices.disabled = false;
      showToast("Pemindaian perangkat WiFi real-time selesai.", "success");
    });
  }

  function renderAccountWifiSection() {
    if (!activeAccount) return;

    const ssid = activeAccount.wifiSSID || "Ashtatic-AirPro";
    const pass = activeAccount.wifiPassword || "ashtatic2026";
    const savedDevices = Array.isArray(activeAccount.wifiDevices) ? activeAccount.wifiDevices : [];
    const devices = mergeLiveWithSavedDevices(accLiveWifiDevices, savedDevices, accLiveModeSupported, activeAccount);
    accDisplayedDevices = devices;

    const elSSID = document.getElementById("accCurrWifiSSID");
    const elPass = document.getElementById("accCurrWifiPass");
    const inputSSID = document.getElementById("accEditWifiSSID");
    const inputPass = document.getElementById("accEditWifiPass");
    const badgeDev = document.getElementById("tabWifiDeviceBadge");
    const countText = document.getElementById("accWifiDeviceCountText");
    const devListEl = document.getElementById("accWifiDevicesList");

    if (elSSID) elSSID.innerText = ssid;
    if (elPass) elPass.innerText = accWifiPassVisible ? pass : "••••••••";
    if (inputSSID) inputSSID.value = ssid;
    if (inputPass) inputPass.value = pass;
    if (badgeDev) badgeDev.innerText = devices.length;
    if (countText) countText.innerText = `${devices.length} Perangkat`;
    renderWifiQrToElement(document.getElementById("accWifiQrContainer"), ssid, pass, 94);

    // Info terakhir diubah & pengingat ganti sandi berkala (#7)
    const lastWifiEl = document.getElementById("accWifiLastUpdatedText");
    const passReminderEl = document.getElementById("accWifiPasswordReminderBadge");
    const passReminderTextEl = document.getElementById("accWifiPasswordReminderText");
    const lastWifiTs = activeAccount.wifiConfiguredAt || activeAccount.createdAt || activeAccount.updatedAt || "";
    const lastWifiDate = lastWifiTs ? new Date(lastWifiTs) : null;
    const isValidLastDate = Boolean(lastWifiDate && !Number.isNaN(lastWifiDate.getTime()));

    if (lastWifiEl) {
      const dateTxt = isValidLastDate
        ? lastWifiDate.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" })
        : "Belum pernah diperbarui";
      const sourceTxt = activeAccount.wifiConfiguredAt ? "Tersinkron ke profil" : "Pengaturan awal";
      lastWifiEl.innerHTML = `<i class="fa-regular fa-clock text-cyan-400"></i><span>Terakhir diubah: <strong class="text-slate-200">${dateTxt}</strong> (${sourceTxt})</span>`;
    }

    if (passReminderEl) {
      const isDefaultPass = pass === "ashtatic2026" || pass.length < 8;
      const ageDays = isValidLastDate ? Math.floor((Date.now() - lastWifiDate.getTime()) / (1000 * 60 * 60 * 24)) : 0;
      if (isDefaultPass) {
        if (passReminderTextEl) {
          passReminderTextEl.innerText = "Sandi WiFi masih menggunakan sandi bawaan. Segera ubah demi keamanan agar tetangga tidak ikut menumpang.";
        }
        passReminderEl.classList.remove("hidden");
      } else if (ageDays > 90) {
        if (passReminderTextEl) {
          passReminderTextEl.innerText = `Sandi WiFi belum diganti selama ${ageDays} hari (> 90 hari). Disarankan perbarui sandi secara berkala.`;
        }
        passReminderEl.classList.remove("hidden");
      } else {
        passReminderEl.classList.add("hidden");
      }
    }

    if (devListEl) {
      if (devices.length === 0) {
        const isCloudOffline = !accLiveModeSupported && !isCloudWifiSyncFresh(activeAccount);
        devListEl.innerHTML = `
          <div class="p-6 rounded-xl bg-slate-950/60 border border-slate-800 text-center text-xs text-slate-400 space-y-2">
            <i class="fa-solid ${isCloudOffline ? "fa-cloud-slash text-amber-400" : "fa-laptop text-slate-600"} text-xl"></i>
            <p class="font-semibold text-slate-300">${isCloudOffline ? "Scanner WiFi Real-Time PC Lokal Sedang Offline" : "Belum ada perangkat nyata yang terdeteksi saat ini."}</p>
            <p class="text-[11px] text-slate-500">Hanya perangkat aktif nyata yang tampil di sini (tanpa data dummy). Pastikan perangkat router dalam kondisi online untuk pemantauan live.</p>
          </div>
        `;
      } else {
        devListEl.innerHTML = devices.map((dev, idx) => {
          const isBlocked = dev.blocked === true || dev.status === "blocked" || dev.status === "Diblokir";
          const stBadge = isBlocked
            ? `<span class="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40 text-[10px] font-bold">Diblokir</span>`
            : `<span class="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-bold">${dev.isOfflineSaved ? "Tersimpan" : "Aktif"}</span>`;
          const extraTag = dev.isCurrentDevice
            ? `<span class="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-400/40 text-[9px] font-bold">Perangkat Anda</span>`
            : dev.isGateway
              ? `<span class="px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-400/40 text-[9px] font-bold">Router</span>`
              : "";
          const actionBtn = dev.isGateway
            ? ""
            : `<button type="button" data-acc-block-idx="${idx}" class="px-2 py-1 rounded-lg ${isBlocked ? "bg-emerald-950/80 text-emerald-300 border border-emerald-500/40" : "bg-rose-950/70 text-rose-300 border border-rose-500/40"} text-[10px] font-bold transition">${isBlocked ? "Buka Blokir" : "Blokir"}</button>`;
          return `
            <div class="p-3 rounded-xl bg-slate-950/80 border ${isBlocked ? "border-rose-500/40" : "border-slate-800"} flex items-center justify-between gap-2.5 text-xs">
              <div class="min-w-0">
                <div class="font-bold text-white flex items-center gap-1.5 flex-wrap">
                  <i class="fa-solid ${dev.isGateway ? "fa-wifi" : "fa-mobile-screen"} text-cyan-400"></i>
                  <span class="truncate">${dev.name || dev.deviceName || "Perangkat Terdeteksi"}</span>
                  ${extraTag}
                </div>
                <div class="text-[10px] text-slate-400 font-mono truncate">${dev.ip || "-"} • ${dev.mac || "-"} ${dev.frequency ? `• ${dev.frequency}` : ""}</div>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                ${stBadge}
                ${actionBtn}
              </div>
            </div>
          `;
        }).join("");

        devListEl.querySelectorAll("button[data-acc-block-idx]").forEach(btn => {
          btn.addEventListener("click", async () => {
            const idx = parseInt(btn.getAttribute("data-acc-block-idx"), 10);
            const targetDev = accDisplayedDevices[idx];
            if (!targetDev || !activeAccount) return;

            const willBlock = !(targetDev.blocked === true || targetDev.status === "Diblokir");
            targetDev.status = willBlock ? "Diblokir" : "Aktif";
            targetDev.blocked = willBlock;

            const updatedList = accDisplayedDevices.map(d => ({
              id: d.id,
              name: d.name,
              type: d.type,
              ip: d.ip,
              mac: d.mac,
              frequency: d.frequency,
              status: d.status,
              blocked: Boolean(d.status === "Diblokir"),
              lastSeen: d.lastSeen || new Date().toISOString()
            }));

            const saveRes = await saveWifiDevices(activeAccount.ticketId, updatedList);
            if (saveRes.success) {
              activeAccount.wifiDevices = updatedList;
              localStorage.setItem(SESSION_ACCOUNTS_CACHE_KEY, JSON.stringify(allAccounts));
              renderAccountWifiSection();
              showToast(`Perangkat "${targetDev.name}" ${willBlock ? "diblokir" : "diaktifkan kembali"}!`, "success");
            } else {
              showToast("Gagal memperbarui status perangkat.", "error");
            }
          });
        });
      }
    }
  }

  const btnAccToggleWifiPass = document.getElementById("btnAccToggleWifiPass");
  if (btnAccToggleWifiPass) {
    btnAccToggleWifiPass.addEventListener("click", () => {
      accWifiPassVisible = !accWifiPassVisible;
      const elPass = document.getElementById("accCurrWifiPass");
      if (elPass && activeAccount) {
        elPass.innerText = accWifiPassVisible ? (activeAccount.wifiPassword || "ashtatic2026") : "••••••••";
      }
      btnAccToggleWifiPass.innerHTML = accWifiPassVisible
        ? `<i class="fa-regular fa-eye-slash"></i>`
        : `<i class="fa-regular fa-eye"></i>`;
    });
  }

  const accWifiUpdateForm = document.getElementById("accWifiUpdateForm");
  if (accWifiUpdateForm) {
    accWifiUpdateForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!activeAccount) return;

      const newSSID = (document.getElementById("accEditWifiSSID")?.value || "").trim();
      const newPass = document.getElementById("accEditWifiPass")?.value || "";

      if (newSSID.length < 3 || newPass.length < 8) {
        showToast("Nama WiFi minimal 3 karakter dan Sandi minimal 8 karakter.", "warning");
        return;
      }

      const btn = document.getElementById("btnAccSaveWifi");
      const orig = btn ? btn.innerHTML : "";
      if (btn) {
        btn.disabled = true;
        btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> <span>Menyimpan...</span>`;
      }

      isSavingOwnWifi = true;
      try {
        const res = await saveWifiConfiguration(activeAccount.ticketId, newSSID, newPass);
        if (res.success) {
          activeAccount.wifiSSID = newSSID;
          activeAccount.wifiPassword = newPass;
          const accIdx = allAccounts.findIndex(a => a.ticketId === activeAccount.ticketId);
          if (accIdx !== -1) allAccounts[accIdx] = activeAccount;
          localStorage.setItem(SESSION_ACCOUNTS_CACHE_KEY, JSON.stringify(allAccounts));
          renderAccountWifiSection();
          renderFullProfileSection();
          showToast("Nama WiFi & Kata Sandi berhasil diperbarui!", "success");
        } else {
          showToast("Gagal memperbarui pengaturan WiFi.", "error");
        }
      } catch (err) {
        console.error("Save WiFi from account error:", err);
        showToast("Terjadi kendala saat menyimpan pengaturan WiFi.", "error");
      } finally {
        isSavingOwnWifi = false;
        if (btn) {
          btn.disabled = false;
          btn.innerHTML = orig;
        }
      }
    });
  }

  // ==========================================================
  // 9. FITUR AKUN: PROFIL LENGKAP & DETAIL KONTRAK 2 TAHUN
  // ==========================================================
  function renderFullProfileSection() {
    if (!activeAccount) return;

    const subId = activeAccount.subscriptionId || `ASH-SUB-${(activeAccount.ticketId || "").replace(/[^0-9]/g, "")}`;
    const dur = calculateSubscriptionDuration(activeAccount, activeAccount.ticketId);
    const remainingDays = Math.max(0, 730 - dur.days);

    const setEl = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.innerText = val;
    };

    setEl("profTicketId", activeAccount.ticketId || "-");
    setEl("profSubId", subId);
    setEl("profEmail", activeAccount.email || "-");
    setEl("profBackupPhone", activeAccount.backupPhone || "Belum diatur");
    const hasAccountPin = /^\d{6}$/.test(String(activeAccount.accountPin || "").trim());
    setEl("profAccountPinStatus", hasAccountPin ? "Aktif (••••••)" : "Belum diatur");
    setEl("profStartDate", dur.isActive ? (dur.startReadable || "-") : "Menunggu instalasi selesai");
    setEl("profDurationLive", dur.isActive ? dur.label : "-");
    setEl("profContractRem", dur.isActive ? `${dur.days} hari berjalan • ${remainingDays} hari tersisa` : "Belum dimulai (aktif setelah instalasi selesai)");
    const wifiSSID = activeAccount.wifiSSID || "Ashtatic-AirPro";
    const wifiPass = activeAccount.wifiPassword || "ashtatic2026";
    setEl("profWifiSSID", wifiSSID);
    setEl("profWifiPass", accProfWifiPassVisible ? wifiPass : "••••••••");
    renderWifiQrToElement(document.getElementById("profWifiQrContainer"), wifiSSID, wifiPass, 72);

    const nb = activeAccount.netflixBonus;
    const isNbActive = Boolean(nb && nb.key && nb.key !== "none" && nb.status !== "cancelled");
    setEl(
      "profNetflixStatus",
      isNbActive
        ? `${nb.label} (+Rp ${Number(nb.price || 0).toLocaleString("id-ID")})`
        : "Tidak aktif"
    );

    const ex = activeAccount.extraAddon;
    const isExActive = Boolean(ex && ex.key && ex.key !== "none" && ex.status !== "cancelled");
    setEl(
      "profExtraAddonStatus",
      isExActive
        ? `${ex.label} (+Rp ${Number(ex.price || 0).toLocaleString("id-ID")})`
        : "Tidak aktif"
    );

    const visitRow = document.getElementById("profTechVisitRow");
    const visitTxt = document.getElementById("profTechVisitText");
    if (visitRow && visitTxt) {
      if (activeAccount.technicianVisitDate) {
        visitRow.classList.remove("hidden");
        visitTxt.innerText = `Jadwal Teknisi: ${activeAccount.technicianVisitDate}${activeAccount.technicianVisitSlot ? ` (${activeAccount.technicianVisitSlot})` : ""}${activeAccount.technician ? ` • ${activeAccount.technician}` : ""}`;
      } else {
        visitRow.classList.add("hidden");
      }
    }

    // Brankas Akun Netflix & Hitung Mundur Masa Aktif (#1)
    const nfLockerBox = document.getElementById("profNetflixLockerBox");
    if (nfLockerBox) {
      if (isNbActive) {
        nfLockerBox.classList.remove("hidden");
        setEl("profNetflixPlanName", nb.label || "Bonus Netflix Aktif");

        const cdEl = document.getElementById("profNetflixCountdown");
        if (cdEl) {
          const baseDate = nb.activatedAt ? new Date(nb.activatedAt) : new Date();
          const expDate = nb.expiresAt
            ? new Date(nb.expiresAt)
            : new Date(baseDate.getTime() + Math.max(1, Number(nb.durationMonths || 1)) * 30 * 24 * 60 * 60 * 1000);
          const remDays = Math.ceil((expDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
          const expStr = expDate.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
          if (remDays > 0) {
            cdEl.innerText = `Sisa ${remDays} Hari • s/d ${expStr}`;
            cdEl.className = "px-2.5 py-1 rounded-full bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 font-mono text-[10px] font-bold";
          } else {
            cdEl.innerText = `Masa aktif berakhir (${expStr})`;
            cdEl.className = "px-2.5 py-1 rounded-full bg-amber-950/80 border border-amber-500/40 text-amber-300 font-mono text-[10px] font-bold";
          }
        }

        const cred = nb.credentials;
        const credGrid = document.getElementById("profNetflixCredGrid");
        const pendingMsg = document.getElementById("profNetflixPendingCredMsg");
        if (cred && (cred.email || cred.password || cred.profileName)) {
          credGrid?.classList.remove("hidden");
          pendingMsg?.classList.add("hidden");
          setEl("profNfEmail", cred.email || "-");
          setEl("profNfPass", accNfPassVisible ? (cred.password || "-") : "••••••••");
          setEl("profNfProfile", cred.profileName || "-");
          setEl("profNfPin", cred.pin || "-");
        } else {
          credGrid?.classList.add("hidden");
          pendingMsg?.classList.remove("hidden");
        }
      } else {
        nfLockerBox.classList.add("hidden");
      }
    }

    const btnTrack = document.getElementById("btnProfileOpenTracking");
    if (btnTrack && activeAccount.ticketId) {
      btnTrack.href = `/tracking?q=${encodeURIComponent(activeAccount.ticketId)}`;
    }

    renderProfileActivityLogSection();

    // Render Info Kode Referral & Saldo Diskon (#7) & Kartu Member Digital
    const refCode = getCustomerReferralCode(activeAccount);
    const refCredits = getCustomerReferralCredits(activeAccount, allTransactions);
    setEl("accReferralCodeText", refCode);
    setEl("accReferralCreditsText", `${formatRp(refCredits.remainingRp)} (${refCredits.remaining} Kupon)`);
    setEl("memberCardName", activeAccount.fullName || "Pelanggan Ashtatic");
    setEl("memberCardSubId", subId);
    setEl("memberCardPackage", `${activeAccount.packageName || "WiFi AirPro"} (${activeAccount.packageSpeed || "150 Mbps"})`);
    renderLoyaltyWalletSection();
    renderSpeedTestHistoryChart();
  }

  function renderLoyaltyWalletSection() {
    if (!activeAccount) return;
    const wallet = computeCustomerLoyaltyWallet(activeAccount, allTransactions, new Date());

    const ptsEl = document.getElementById("loyaltyAvailablePoints");
    const streakEl = document.getElementById("loyaltyOnTimeStreak");
    const progTxtEl = document.getElementById("loyaltyProgressText");
    const progBarEl = document.getElementById("loyaltyProgressBar");
    const breakEl = document.getElementById("loyaltyBreakdownText");
    const turboBanner = document.getElementById("loyaltyTurboStatusBanner");
    const turboHeaderBadge = document.getElementById("accTurboBoostBadge");
    const rewardsGrid = document.getElementById("loyaltyRewardsGrid");

    if (ptsEl) ptsEl.innerText = `${wallet.availablePoints} Poin`;
    if (streakEl) streakEl.innerText = `${wallet.onTimeStreak} Bulan`;
    if (progTxtEl) {
      progTxtEl.innerText = wallet.pointsToNext === 0
        ? `Siap tukar ${wallet.nextReward?.title || "Hadiah Utama"}!`
        : `${wallet.availablePoints} / ${wallet.nextReward?.costPoints || 150} Poin menuju ${wallet.nextReward?.badge || "Hadiah"}`;
    }
    if (progBarEl) progBarEl.style.width = `${wallet.progressPercent}%`;
    if (breakEl) {
      breakEl.innerText = `Sumber poin: ${wallet.onTimeCount}x bayar tepat waktu (+${wallet.onTimePoints} Poin) • ${Number(activeAccount.referralRewardCount || 0)}x referral (+${wallet.referralPoints} Poin)${wallet.spentPoints > 0 ? ` • Terpakai -${wallet.spentPoints} Poin` : ""}`;
    }

    const tb = wallet.turboBoost;
    const tbStatus = String(tb?.status || "").toLowerCase();
    if (turboHeaderBadge) {
      if (tb && (tbStatus === "pending" || tbStatus === "active")) {
        turboHeaderBadge.classList.remove("hidden");
        turboHeaderBadge.innerHTML = `<i class="fa-solid fa-bolt mr-1"></i>${tbStatus === "active" ? "TURBO AKTIF" : "TURBO DIPROSES"}`;
      } else {
        turboHeaderBadge.classList.add("hidden");
      }
    }
    if (turboBanner) {
      if (tb && tbStatus === "pending") {
        turboBanner.classList.remove("hidden");
        turboBanner.innerHTML = `<i class="fa-solid fa-bolt text-amber-300 mr-1.5"></i><strong>Permintaan Turbo Boost +${tb.boostMbps || 50} Mbps (${tb.durationDays || 3} Hari)</strong> sedang diproses tim jaringan.`;
      } else if (tb && tbStatus === "active") {
        const expText = tb.expiresAt ? new Date(tb.expiresAt).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }) : "-";
        turboBanner.classList.remove("hidden");
        turboBanner.innerHTML = `<i class="fa-solid fa-bolt text-emerald-300 mr-1.5"></i><strong>Turbo Boost +${tb.boostMbps || 50} Mbps AKTIF!</strong> Nikmati kecepatan ekstra hingga ${expText}.`;
      } else {
        turboBanner.classList.add("hidden");
      }
    }

    if (rewardsGrid) {
      rewardsGrid.innerHTML = LOYALTY_REWARDS.map(r => {
        const canAfford = wallet.availablePoints >= r.costPoints;
        return `
          <div class="p-3 rounded-xl bg-slate-950/90 border ${canAfford ? "border-emerald-500/40" : "border-slate-800"} flex flex-col justify-between gap-2.5">
            <div class="space-y-1">
              <div class="flex items-center justify-between gap-2">
                <span class="px-2 py-0.5 rounded bg-amber-950/80 border border-amber-500/40 text-amber-300 font-mono text-[10px] font-bold">${r.costPoints} Poin</span>
                <i class="fa-solid ${r.icon} text-cyan-400"></i>
              </div>
              <div class="font-bold text-white text-xs">${r.title}</div>
              <p class="text-[11px] text-slate-400 leading-snug">${r.desc}</p>
            </div>
            <button type="button" data-loyalty-redeem="${r.id}" ${canAfford ? "" : "disabled"} class="w-full py-2 rounded-lg text-[11px] font-black uppercase transition ${
              canAfford
                ? "bg-gradient-to-r from-amber-500 to-emerald-500 hover:brightness-110 text-slate-950 cursor-pointer"
                : "bg-slate-900 border border-slate-800 text-slate-500 cursor-not-allowed"
            }">
              ${canAfford ? `Tukar ${r.costPoints} Poin` : `Kurang ${r.costPoints - wallet.availablePoints} Poin`}
            </button>
          </div>
        `;
      }).join("");

      rewardsGrid.querySelectorAll("[data-loyalty-redeem]").forEach(btn => {
        btn.addEventListener("click", async () => {
          const rId = btn.getAttribute("data-loyalty-redeem");
          const reward = LOYALTY_REWARDS.find(x => x.id === rId);
          if (!reward) return;
          if (!window.confirm(`Tukar ${reward.costPoints} Poin Loyalti Anda untuk "${reward.title}"?`)) return;
          btn.disabled = true;
          const res = await redeemCustomerLoyaltyReward(activeAccount, rId, allTransactions);
          if (res.success) {
            activeAccount.loyaltyRedemptions = res.loyaltyRedemptions;
            if (res.turboBoostRequest) activeAccount.turboBoostRequest = res.turboBoostRequest;
            const mIdx = allAccounts.findIndex(a => a.ticketId === activeAccount.ticketId);
            if (mIdx !== -1) allAccounts[mIdx] = activeAccount;
            try { localStorage.setItem(SESSION_ACCOUNTS_CACHE_KEY, JSON.stringify(allAccounts)); } catch {}
            availablePromoVouchers = getMergedCustomerVouchers(adminBasePromoVouchers, activeAccount, allTransactions, new Date());
            if (res.redemption?.voucherCode) {
              appliedVoucherCode = res.redemption.voucherCode;
              const vInp = document.getElementById("voucherCodeInput");
              if (vInp) vInp.value = appliedVoucherCode;
            }
            renderCustomerVoucherBox();
            renderLoyaltyWalletSection();
            showToast(res.message, "success", 4500);
          } else {
            btn.disabled = false;
            showToast(res.message || "Gagal menukar poin.", "error");
          }
        });
      });
    }
  }

  function updatePushNotificationButtonUI() {
    const btn = document.getElementById("btnEnableBroadcastPush");
    if (!btn) return;
    if (!("Notification" in window)) {
      btn.classList.add("hidden");
      return;
    }
    const granted = Notification.permission === "granted";
    btn.className = granted
      ? "px-3 py-2 rounded-xl bg-emerald-950/75 border border-emerald-500/45 text-emerald-300 text-xs font-bold flex items-center gap-1.5 transition"
      : "px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-amber-500/40 text-amber-300 text-xs font-bold flex items-center gap-1.5 transition";
    btn.innerHTML = granted
      ? `<i class="fa-solid fa-bell"></i> <span>Notif Aktif</span>`
      : `<i class="fa-regular fa-bell"></i> <span>Notif</span>`;
  }

  const btnEnableBroadcastPush = document.getElementById("btnEnableBroadcastPush");
  if (btnEnableBroadcastPush) {
    updatePushNotificationButtonUI();
    btnEnableBroadcastPush.addEventListener("click", async () => {
      if (!("Notification" in window)) {
        showToast("Browser ini belum mendukung notifikasi push.", "warning");
        return;
      }
      if (Notification.permission === "granted") {
        await triggerBrowserPwaNotification("Notifikasi Ashtatic Aktif", "Anda akan menerima pengumuman penting & maintenance jaringan langsung di perangkat ini.");
        showToast("Notifikasi pengumuman sudah aktif di perangkat ini.", "success");
        return;
      }
      const perm = await Notification.requestPermission();
      updatePushNotificationButtonUI();
      if (perm === "granted") {
        await triggerBrowserPwaNotification("Notifikasi Ashtatic Diaktifkan!", "Terima kasih! Pengumuman penting & promo akan muncul di perangkat Anda.");
        showToast("Notifikasi pengumuman PWA berhasil diaktifkan!", "success");
      } else {
        showToast("Izin notifikasi ditolak di browser Anda.", "warning");
      }
    });
  }

  function renderCustomerBroadcastBanners() {
    const wrap = document.getElementById("accountBroadcastBannerList");
    if (!wrap || !activeAccount) return;
    let dismissed = [];
    try {
      dismissed = JSON.parse(localStorage.getItem("ashtatic_dismissed_broadcasts") || "[]");
    } catch {}
    let pushed = [];
    try {
      pushed = JSON.parse(localStorage.getItem("ashtatic_pushed_broadcasts") || "[]");
    } catch {}

    const visible = (Array.isArray(latestBroadcastList) ? latestBroadcastList : []).filter(item =>
      doesBroadcastMatchCustomer(item, activeAccount) && !dismissed.includes(item.id)
    );

    if (visible.length === 0) {
      wrap.classList.add("hidden");
      wrap.innerHTML = "";
      return;
    }

    const newestUnpushed = visible.find(item => !pushed.includes(item.id));
    if (newestUnpushed && typeof Notification !== "undefined" && Notification.permission === "granted") {
      pushed.push(newestUnpushed.id);
      try { localStorage.setItem("ashtatic_pushed_broadcasts", JSON.stringify(pushed.slice(-40))); } catch {}
      triggerBrowserPwaNotification(newestUnpushed.title, newestUnpushed.message, "/akun");
    }

    const styles = {
      maintenance: { box: "bg-amber-950/60 border-amber-500/50 text-amber-100", badge: "bg-amber-400 text-slate-950", icon: "fa-screwdriver-wrench text-amber-400", label: "Maintenance" },
      warning: { box: "bg-rose-950/65 border-rose-500/50 text-rose-100", badge: "bg-rose-500 text-white", icon: "fa-triangle-exclamation text-rose-400", label: "Penting" },
      promo: { box: "bg-emerald-950/55 border-emerald-500/50 text-emerald-100", badge: "bg-emerald-400 text-slate-950", icon: "fa-gift text-emerald-400", label: "Promo" },
      info: { box: "bg-cyan-950/55 border-cyan-500/45 text-cyan-100", badge: "bg-cyan-400 text-slate-950", icon: "fa-bullhorn text-cyan-300", label: "Pengumuman" }
    };

    wrap.classList.remove("hidden");
    wrap.innerHTML = visible.map(item => {
      const st = styles[String(item.category || "info").toLowerCase()] || styles.info;
      const dt = item.createdAt ? new Date(item.createdAt).toLocaleString("id-ID", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
      return `
        <div class="p-3.5 sm:p-4 rounded-2xl border ${st.box} flex items-start justify-between gap-3 text-xs shadow-lg">
          <div class="flex items-start gap-2.5 min-w-0 flex-1">
            <div class="w-8 h-8 rounded-xl bg-black/30 border border-white/10 flex items-center justify-center shrink-0 mt-0.5">
              <i class="fa-solid ${st.icon}"></i>
            </div>
            <div class="min-w-0 space-y-1">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${st.badge}">${st.label}</span>
                <strong class="text-white text-xs sm:text-sm">${escapeHtml(item.title)}</strong>
                ${dt ? `<span class="text-[10px] font-mono opacity-75">${escapeHtml(dt)}</span>` : ""}
              </div>
              <p class="text-[11px] sm:text-xs opacity-90 leading-relaxed whitespace-pre-line">${escapeHtml(item.message)}</p>
            </div>
          </div>
          <button type="button" data-dismiss-bc="${escapeHtml(item.id)}" class="px-2.5 py-1 rounded-lg bg-black/30 hover:bg-black/50 border border-white/15 text-[10px] font-bold shrink-0 transition">
            Tutup
          </button>
        </div>
      `;
    }).join("");

    wrap.querySelectorAll("[data-dismiss-bc]").forEach(btn => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-dismiss-bc");
        try {
          const cur = JSON.parse(localStorage.getItem("ashtatic_dismissed_broadcasts") || "[]");
          if (!cur.includes(id)) cur.push(id);
          localStorage.setItem("ashtatic_dismissed_broadcasts", JSON.stringify(cur.slice(-40)));
        } catch {}
        renderCustomerBroadcastBanners();
      });
    });
  }

  function mountAccountBroadcasts() {
    if (typeof unsubBroadcasts === "function") return;
    unsubBroadcasts = subscribeBroadcastAnnouncements((items) => {
      latestBroadcastList = Array.isArray(items) ? items : [];
      renderCustomerBroadcastBanners();
    });
  }

  const btnProfToggleWifiPass = document.getElementById("btnProfToggleWifiPass");
  if (btnProfToggleWifiPass) {
    btnProfToggleWifiPass.addEventListener("click", () => {
      accProfWifiPassVisible = !accProfWifiPassVisible;
      const elPass = document.getElementById("profWifiPass");
      if (elPass && activeAccount) {
        elPass.innerText = accProfWifiPassVisible ? (activeAccount.wifiPassword || "ashtatic2026") : "••••••••";
      }
      btnProfToggleWifiPass.innerHTML = accProfWifiPassVisible
        ? `<i class="fa-regular fa-eye-slash"></i>`
        : `<i class="fa-regular fa-eye"></i>`;
    });
  }

  const btnProfGoToWifi = document.getElementById("btnProfGoToWifi");
  if (btnProfGoToWifi) {
    btnProfGoToWifi.addEventListener("click", () => {
      switchAccountTab("wifi");
      panelWifiManager?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  const handleDownloadAccountWifiQr = () => {
    if (!activeAccount) return;
    const ok = downloadWifiQrCardPng({
      ssid: activeAccount.wifiSSID || "Ashtatic-AirPro",
      password: activeAccount.wifiPassword || "ashtatic2026",
      subId: activeAccount.subscriptionId || activeAccount.ticketId || ""
    });
    if (ok) showToast("Kartu QR WiFi PNG berhasil diunduh!", "success");
  };
  document.getElementById("btnAccDownloadWifiQr")?.addEventListener("click", handleDownloadAccountWifiQr);
  document.getElementById("btnProfDownloadWifiQr")?.addEventListener("click", handleDownloadAccountWifiQr);

  let accNfPassVisible = false;
  document.getElementById("btnToggleNfPass")?.addEventListener("click", () => {
    accNfPassVisible = !accNfPassVisible;
    const passEl = document.getElementById("profNfPass");
    const cred = activeAccount?.netflixBonus?.credentials;
    if (passEl && cred) {
      passEl.innerText = accNfPassVisible ? (cred.password || "-") : "••••••••";
    }
    const btn = document.getElementById("btnToggleNfPass");
    if (btn) btn.innerHTML = accNfPassVisible ? `<i class="fa-regular fa-eye-slash"></i>` : `<i class="fa-regular fa-eye"></i>`;
  });
  document.getElementById("btnCopyNfEmail")?.addEventListener("click", () => {
    const val = activeAccount?.netflixBonus?.credentials?.email;
    if (!val) return;
    navigator.clipboard.writeText(val).then(() => showToast("Email Netflix disalin!", "success"));
  });
  document.getElementById("btnCopyNfPass")?.addEventListener("click", () => {
    const val = activeAccount?.netflixBonus?.credentials?.password;
    if (!val) return;
    navigator.clipboard.writeText(val).then(() => showToast("Kata Sandi Netflix disalin!", "success"));
  });

  // Copy Kode & Link Referral
  const btnCopyRefCode = document.getElementById("btnCopyReferralCode");
  if (btnCopyRefCode) {
    btnCopyRefCode.addEventListener("click", () => {
      if (!activeAccount) return;
      const code = getCustomerReferralCode(activeAccount);
      navigator.clipboard.writeText(code).then(() => {
        showToast(`Kode referral ${code} disalin!`, "success");
      });
    });
  }

  const btnCopyRefLink = document.getElementById("btnCopyReferralLink");
  if (btnCopyRefLink) {
    btnCopyRefLink.addEventListener("click", () => {
      if (!activeAccount) return;
      const code = getCustomerReferralCode(activeAccount);
      const link = `${window.location.origin}/?ref=${encodeURIComponent(code)}`;
      navigator.clipboard.writeText(link).then(() => {
        showToast("Link ajakan tetangga berhasil disalin! Bagikan lewat chat.", "success", 3500);
      });
    });
  }

  function handleShareReferralWhatsApp() {
    if (!activeAccount) return;
    const code = getCustomerReferralCode(activeAccount);
    const link = `${window.location.origin}/?ref=${encodeURIComponent(code)}`;
    const text = `Hai! Yuk pasang WiFi AirPro tanpa kabel dari Ashtatic Internet Solution (Gratis instalasi + Bulan Pertama Gratis). Daftar lewat link saya dan gunakan kode ${code} ya: ${link}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  }

  document.getElementById("btnShareReferralWa")?.addEventListener("click", handleShareReferralWhatsApp);
  document.getElementById("btnShareReferralWaInline")?.addEventListener("click", handleShareReferralWhatsApp);
  document.getElementById("btnDownloadMemberCard")?.addEventListener("click", () => {
    if (!activeAccount) return;
    const subId = activeAccount.subscriptionId || `ASH-SUB-${(activeAccount.ticketId || "").replace(/[^0-9]/g, "")}`;
    const dur = calculateSubscriptionDuration(activeAccount, activeAccount.ticketId);
    const refCode = getCustomerReferralCode(activeAccount);
    const ok = downloadCustomerMemberCardPng({
      fullName: activeAccount.fullName || "Pelanggan Ashtatic",
      subId,
      packageName: activeAccount.packageName || "Paket WiFi AirPro",
      packageSpeed: activeAccount.packageSpeed || "150 Mbps",
      referralCode: refCode,
      activeSinceReadable: dur.isActive ? (dur.startReadable || "") : "Belum Aktif",
      portalUrl: window.location.origin
    });
    if (ok) {
      showToast("Kartu Member Digital PNG berhasil diunduh!", "success");
    } else {
      showToast("Gagal membuat Kartu Member. Coba segarkan halaman.", "error");
    }
  });

  // Modal Pengajuan Upgrade / Update Paket Mbps + Bonus Netflix + Add-on Tambahan (#7)
  const btnOpenUpgrade = document.getElementById("btnOpenUpgradePkg");
  const upgradeModal = document.getElementById("packageUpgradeModal");
  const btnCloseUpg = document.getElementById("btnCloseUpgradeModal");
  const btnCancelUpg = document.getElementById("btnCancelUpgradeModal");
  const upgradeTargetSel = document.getElementById("upgradeTargetPackage");
  const upgradeNetflixSel = document.getElementById("upgradeNetflixAddon");
  const upgradeExtraSel = document.getElementById("upgradeExtraAddon");
  const upgradeForm = document.getElementById("packageUpgradeForm");

  function updateUpgradePriceDiffPreview() {
    if (!activeAccount || !upgradeTargetSel) return;
    const targetPkg = OFFICIAL_PACKAGES[upgradeTargetSel.value];
    const nfPlan = getNetflixBonusPlan(upgradeNetflixSel?.value || "none");
    const exPlan = getExtraAddonPlan(upgradeExtraSel?.value || "none");
    const currPrice = Number(activeAccount.basePackagePrice || activeAccount.packagePrice) || 180000;
    const diffEl = document.getElementById("upgradePriceDiffBox");
    if (!targetPkg || !diffEl) return;

    const totalFirst = targetPkg.price + Number(nfPlan.price || 0) + Number(exPlan.price || 0);
    const diffWifi = targetPkg.price - currPrice;
    const wifiLine = diffWifi === 0
      ? `Paket WiFi tetap (${targetPkg.speed}: ${formatRp(targetPkg.price)}/bln)`
      : diffWifi > 0
        ? `Upgrade WiFi +${formatRp(diffWifi)}/bln → ${formatRp(targetPkg.price)}/bln`
        : `Paket WiFi ${targetPkg.speed} → ${formatRp(targetPkg.price)}/bln`;

    const extraLines = [];
    if (nfPlan.price > 0) extraLines.push(`<span class="text-rose-300 font-bold">+ ${nfPlan.label}: +${formatRp(nfPlan.price)}</span>`);
    if (exPlan.price > 0) extraLines.push(`<span class="text-purple-300 font-bold">+ ${exPlan.label}: +${formatRp(exPlan.price)}</span>`);

    if (extraLines.length > 0) {
      diffEl.innerHTML = `${wifiLine}<br>${extraLines.join("<br>")}<br><span class="text-emerald-300 font-black">Tagihan Aktifasi Pertama: ${formatRp(totalFirst)}</span>`;
    } else {
      diffEl.innerText = wifiLine;
    }
  }

  if (btnOpenUpgrade && upgradeModal) {
    btnOpenUpgrade.addEventListener("click", () => {
      if (!activeAccount) return;
      const currEl = document.getElementById("upgCurrPkgLabel");
      const activeNb = activeAccount.netflixBonus;
      const activeEx = activeAccount.extraAddon;
      const nbTxt = activeNb && activeNb.key && activeNb.key !== "none" ? ` + ${activeNb.label}` : "";
      const exTxt = activeEx && activeEx.key && activeEx.key !== "none" ? ` + ${activeEx.label}` : "";
      if (currEl) currEl.innerText = `${activeAccount.packageName || "Paket WiFi"} (${formatRp(activeAccount.basePackagePrice || activeAccount.packagePrice || 180000)})${nbTxt}${exTxt}`;
      if (upgradeTargetSel) {
        const currId = activeAccount.packageId || "150mbps";
        upgradeTargetSel.value = OFFICIAL_PACKAGES[currId] ? currId : "150mbps";
      }
      if (upgradeNetflixSel) {
        upgradeNetflixSel.value = activeNb?.key && NETFLIX_BONUS_PLANS[activeNb.key] ? activeNb.key : "none";
      }
      if (upgradeExtraSel) {
        upgradeExtraSel.value = activeEx?.key && EXTRA_ENTERTAINMENT_PLANS[activeEx.key] ? activeEx.key : "none";
      }
      updateUpgradePriceDiffPreview();
      upgradeModal.classList.remove("hidden");
    });
  }

  const closeUpgradeModal = () => {
    if (upgradeModal) upgradeModal.classList.add("hidden");
  };
  if (btnCloseUpg) btnCloseUpg.addEventListener("click", closeUpgradeModal);
  if (btnCancelUpg) btnCancelUpg.addEventListener("click", closeUpgradeModal);
  if (upgradeTargetSel) upgradeTargetSel.addEventListener("change", updateUpgradePriceDiffPreview);
  if (upgradeNetflixSel) upgradeNetflixSel.addEventListener("change", updateUpgradePriceDiffPreview);
  if (upgradeExtraSel) upgradeExtraSel.addEventListener("change", updateUpgradePriceDiffPreview);

  if (upgradeForm) {
    upgradeForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!activeAccount || !upgradeTargetSel) return;
      const targetPkg = OFFICIAL_PACKAGES[upgradeTargetSel.value];
      if (!targetPkg) return;

      const nfPlan = getNetflixBonusPlan(upgradeNetflixSel?.value || "none");
      const exPlan = getExtraAddonPlan(upgradeExtraSel?.value || "none");
      const currNfKey = activeAccount.netflixBonus?.key || "none";
      const currExKey = activeAccount.extraAddon?.key || "none";
      const sameWifi = targetPkg.id === activeAccount.packageId && Number(targetPkg.price) === Number(activeAccount.basePackagePrice || activeAccount.packagePrice);
      const sameNetflix = nfPlan.key === currNfKey;
      const sameExtra = exPlan.key === currExKey;
      if (sameWifi && sameNetflix && sameExtra) {
        showToast("Pilih paket Mbps, Bonus Netflix, atau Add-on yang berbeda dari paket saat ini.", "warning");
        return;
      }

      const totalFirst = targetPkg.price + Number(nfPlan.price || 0) + Number(exPlan.price || 0);
      const note = document.getElementById("upgradeNoteInput")?.value?.trim() || "";
      const submitBtn = document.getElementById("btnSubmitUpgradePkg");
      const orig = submitBtn ? submitBtn.innerHTML : "";
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Mengirim...`;
      }

      try {
        const res = await submitPackageChangeRequest(activeAccount.ticketId, {
          currentPackageId: activeAccount.packageId || "",
          currentPackageName: activeAccount.packageName || "Paket Wifi AirPro",
          currentPackageSpeed: activeAccount.packageSpeed || "",
          currentPackagePrice: Number(activeAccount.basePackagePrice || activeAccount.packagePrice || 180000),
          targetPackageId: targetPkg.id,
          targetPackageName: targetPkg.name,
          targetPackageSpeed: targetPkg.speed,
          baseTargetPrice: targetPkg.price,
          targetPackagePrice: targetPkg.price,
          totalNewPrice: totalFirst,
          netflixBonus: {
            key: nfPlan.key,
            label: nfPlan.label,
            categoryLabel: nfPlan.categoryLabel,
            durationMonths: nfPlan.durationMonths,
            durationLabel: nfPlan.durationLabel,
            price: nfPlan.price
          },
          extraAddon: {
            key: exPlan.key,
            label: exPlan.label,
            categoryLabel: exPlan.categoryLabel,
            durationMonths: exPlan.durationMonths,
            durationLabel: exPlan.durationLabel,
            price: exPlan.price
          },
          note
        });
        if (res.success) {
          activeAccount.pendingPackageChange = res.upgradeRequest;
          localStorage.setItem(SESSION_ACCOUNTS_CACHE_KEY, JSON.stringify(allAccounts));
          renderAccountProfile();
          closeUpgradeModal();
          upgradeForm.reset();
          const extras = [nfPlan.price > 0 ? nfPlan.label : "", exPlan.price > 0 ? exPlan.label : ""].filter(Boolean).join(" + ");
          showToast(`Pengajuan ${targetPkg.name}${extras ? ` + ${extras}` : ""} terkirim dan menunggu persetujuan Admin!`, "success", 4500);
        } else {
          showToast("Gagal mengirim pengajuan perubahan paket.", "error");
        }
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = orig;
        }
      }
    });
  }

  // ==========================================================
  // 12. POP-UP KONFIRMASI & PEMBARUAN EMAIL NOTIFIKASI PELANGGAN
  // ==========================================================
  const EMAIL_CONFIRMED_STORAGE_PREFIX = "ashtatic_email_confirmed_v1_";
  const emailPromptShownSessionTickets = new Set();
  let emailModalOpenedFromProfile = false;

  const emailConfirmModal = document.getElementById("emailConfirmModal");
  const emailModalGreeting = document.getElementById("emailModalGreeting");
  const emailModalCurrentVal = document.getElementById("emailModalCurrentVal");
  const emailModalEmptyNotice = document.getElementById("emailModalEmptyNotice");
  const emailModalConfirmActions = document.getElementById("emailModalConfirmActions");
  const emailModalEditForm = document.getElementById("emailModalEditForm");
  const emailModalNewInput = document.getElementById("emailModalNewInput");
  const emailModalErrorMsg = document.getElementById("emailModalErrorMsg");
  const btnConfirmEmailOk = document.getElementById("btnConfirmEmailOk");
  const btnSwitchEditEmail = document.getElementById("btnSwitchEditEmail");
  const btnDismissEmailModal = document.getElementById("btnDismissEmailModal");
  const btnCloseEmailModalX = document.getElementById("btnCloseEmailModalX");
  const btnBackEmailConfirm = document.getElementById("btnBackEmailConfirm");
  const btnSaveNewEmail = document.getElementById("btnSaveNewEmail");
  const btnProfileEditEmail = document.getElementById("btnProfileEditEmail");

  function isValidCustomerEmail(email) {
    const val = String(email || "").trim();
    return val.length >= 5 && val.length <= 160 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val);
  }

  function isCustomerEmailConfirmed(account) {
    if (!account || !account.ticketId) return false;
    const currentEmail = String(account.email || "").trim().toLowerCase();
    if (!isValidCustomerEmail(currentEmail)) return false;
    if (account.emailConfirmedAt) return true;
    try {
      const savedConfirmed = localStorage.getItem(EMAIL_CONFIRMED_STORAGE_PREFIX + account.ticketId);
      return Boolean(savedConfirmed && savedConfirmed.toLowerCase() === currentEmail);
    } catch {
      return false;
    }
  }

  function setEmailModalView(editMode) {
    if (!emailModalConfirmActions || !emailModalEditForm) return;
    if (emailModalErrorMsg) {
      emailModalErrorMsg.classList.add("hidden");
      emailModalErrorMsg.innerText = "";
    }
    const currentEmail = String(activeAccount?.email || "").trim();
    const hasValidEmail = isValidCustomerEmail(currentEmail);

    if (editMode) {
      emailModalConfirmActions.classList.add("hidden");
      emailModalEditForm.classList.remove("hidden");
      if (btnBackEmailConfirm) {
        btnBackEmailConfirm.innerText = emailModalOpenedFromProfile || !hasValidEmail ? "Batal" : "Kembali";
      }
      if (emailModalNewInput) {
        emailModalNewInput.value = hasValidEmail ? currentEmail : "";
        setTimeout(() => emailModalNewInput.focus(), 40);
      }
    } else {
      emailModalEditForm.classList.add("hidden");
      emailModalConfirmActions.classList.remove("hidden");
    }
  }

  function openEmailConfirmModal({ startInEditMode = false, openedFromProfile = false } = {}) {
    if (!emailConfirmModal || !activeAccount) return;
    emailModalOpenedFromProfile = Boolean(openedFromProfile);

    const currentEmail = String(activeAccount.email || "").trim();
    const hasValidEmail = isValidCustomerEmail(currentEmail);

    if (emailModalGreeting) {
      emailModalGreeting.innerText = `Yth. Bapak/Ibu ${activeAccount.fullName || "Pelanggan"},`;
    }
    if (emailModalCurrentVal) {
      emailModalCurrentVal.innerText = hasValidEmail ? currentEmail : "Belum ada alamat email aktif terdaftar";
      emailModalCurrentVal.className = hasValidEmail
        ? "font-mono font-bold text-cyan-300 text-sm break-all"
        : "font-semibold text-amber-300 text-xs";
    }
    if (emailModalEmptyNotice) {
      emailModalEmptyNotice.classList.toggle("hidden", hasValidEmail);
    }

    setEmailModalView(startInEditMode || !hasValidEmail);
    emailConfirmModal.classList.remove("hidden");
  }

  function closeEmailConfirmModal() {
    if (emailConfirmModal) emailConfirmModal.classList.add("hidden");
    setTimeout(() => {
      if (!maybePromptIsolationNoticeModal() && !maybePromptAddonExpiryModal() && !maybePromptBillDueReminderModal()) {
        maybePromptBackupPhoneModal();
      }
    }, 150);
  }

  function applyUpdatedCustomerEmail(nextEmail, confirmedAt) {
    if (!activeAccount) return;
    const cleanEmail = String(nextEmail || "").trim().toLowerCase();
    const nowIso = confirmedAt || new Date().toISOString();

    activeAccount.email = cleanEmail;
    activeAccount.emailConfirmedAt = nowIso;

    const matchIdx = allAccounts.findIndex(a => a.ticketId === activeAccount.ticketId);
    if (matchIdx !== -1) {
      allAccounts[matchIdx].email = cleanEmail;
      allAccounts[matchIdx].emailConfirmedAt = nowIso;
    }

    try {
      localStorage.setItem(SESSION_ACCOUNTS_CACHE_KEY, JSON.stringify(allAccounts));
      localStorage.setItem(EMAIL_CONFIRMED_STORAGE_PREFIX + activeAccount.ticketId, cleanEmail);
    } catch {}

    renderAccountProfile();
    renderFullProfileSection();
  }

  function maybePromptEmailConfirmation(forceOpen = false, startInEditMode = false) {
    if (!activeAccount || !activeAccount.ticketId) return false;
    if (!forceOpen) {
      if (emailPromptShownSessionTickets.has(activeAccount.ticketId)) return false;
      if (isCustomerEmailConfirmed(activeAccount)) return false;
      emailPromptShownSessionTickets.add(activeAccount.ticketId);
    }
    openEmailConfirmModal({
      startInEditMode: startInEditMode || !isValidCustomerEmail(activeAccount.email),
      openedFromProfile: forceOpen
    });
    return true;
  }

  function checkAccountEntryModals() {
    if (maybeHandlePendingEmailAddonAction()) return;
    const emailOpened = maybePromptEmailConfirmation();
    if (emailOpened) return;
    const isoOpened = maybePromptIsolationNoticeModal();
    if (isoOpened) return;
    const addonOpened = maybePromptAddonExpiryModal();
    if (addonOpened) return;
    const dueOpened = maybePromptBillDueReminderModal();
    if (dueOpened) return;
    maybePromptBackupPhoneModal();
  }

  if (btnProfileEditEmail) {
    btnProfileEditEmail.addEventListener("click", () => {
      maybePromptEmailConfirmation(true, true);
    });
  }

  if (btnSwitchEditEmail) {
    btnSwitchEditEmail.addEventListener("click", () => setEmailModalView(true));
  }

  if (btnBackEmailConfirm) {
    btnBackEmailConfirm.addEventListener("click", () => {
      if (emailModalOpenedFromProfile || !isValidCustomerEmail(activeAccount?.email)) {
        closeEmailConfirmModal();
      } else {
        setEmailModalView(false);
      }
    });
  }

  if (btnCloseEmailModalX) btnCloseEmailModalX.addEventListener("click", closeEmailConfirmModal);
  if (btnDismissEmailModal) btnDismissEmailModal.addEventListener("click", closeEmailConfirmModal);

  if (btnConfirmEmailOk) {
    btnConfirmEmailOk.addEventListener("click", async () => {
      if (!activeAccount?.ticketId) return;
      const origHtml = btnConfirmEmailOk.innerHTML;
      btnConfirmEmailOk.disabled = true;
      btnConfirmEmailOk.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-1"></i> Menyimpan konfirmasi...`;
      try {
        const res = await updateCustomerAccountEmail(activeAccount.ticketId, activeAccount.email, {
          confirmOnly: true,
          previousEmail: activeAccount.email
        });
        if (res.success) {
          applyUpdatedCustomerEmail(res.email, res.emailConfirmedAt);
          closeEmailConfirmModal();
          showToast("Terima kasih! Email notifikasi Anda telah dikonfirmasi.", "success", 3800);
        } else {
          showToast(res.message || "Gagal mengonfirmasi email. Silakan coba lagi.", "error");
        }
      } finally {
        btnConfirmEmailOk.disabled = false;
        btnConfirmEmailOk.innerHTML = origHtml;
      }
    });
  }

  if (emailModalEditForm) {
    emailModalEditForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!activeAccount?.ticketId) return;
      const candidate = String(emailModalNewInput?.value || "").trim().toLowerCase();
      if (!isValidCustomerEmail(candidate)) {
        if (emailModalErrorMsg) {
          emailModalErrorMsg.innerText = "Format alamat email belum sesuai. Contoh yang benar: nama@gmail.com";
          emailModalErrorMsg.classList.remove("hidden");
        }
        if (emailModalNewInput) emailModalNewInput.focus();
        return;
      }

      if (emailModalErrorMsg) emailModalErrorMsg.classList.add("hidden");
      const origHtml = btnSaveNewEmail ? btnSaveNewEmail.innerHTML : "";
      if (btnSaveNewEmail) {
        btnSaveNewEmail.disabled = true;
        btnSaveNewEmail.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-1"></i> Menyimpan...`;
      }

      try {
        const prevEmail = String(activeAccount.email || "").trim().toLowerCase();
        const res = await updateCustomerAccountEmail(activeAccount.ticketId, candidate, {
          confirmOnly: false,
          previousEmail: prevEmail
        });
        if (res.success) {
          applyUpdatedCustomerEmail(res.email, res.emailConfirmedAt);
          closeEmailConfirmModal();
          showToast(
            res.updated
              ? `Email berhasil diperbarui menjadi ${res.email}. Notifikasi tagihan & info layanan akan dikirim ke email ini.`
              : `Alamat email (${res.email}) telah terkonfirmasi aktif.`,
            "success",
            4500
          );
        } else {
          if (emailModalErrorMsg) {
            emailModalErrorMsg.innerText = res.message || "Gagal memperbarui alamat email. Silakan coba lagi.";
            emailModalErrorMsg.classList.remove("hidden");
          }
          showToast(res.message || "Gagal memperbarui alamat email.", "error");
        }
      } finally {
        if (btnSaveNewEmail) {
          btnSaveNewEmail.disabled = false;
          btnSaveNewEmail.innerHTML = origHtml;
        }
      }
    });
  }

  // ==========================================================
  // 13. NOTIFIKASI POP-UP H-3 MASA AKTIF NETFLIX / YOUTUBE / ADD-ON
  // ==========================================================
  const ADDON_EXPIRY_DECISION_PREFIX = "ashtatic_addon_expiry_decided_v1_";
  const addonExpiryPromptShownSessionKeys = new Set();
  let currentExpiringAddonContext = null;

  const addonExpiryModal = document.getElementById("addonExpiryModal");
  const addonExpiryModalTitle = document.getElementById("addonExpiryModalTitle");
  const addonExpiryGreeting = document.getElementById("addonExpiryGreeting");
  const addonExpiryDesc = document.getElementById("addonExpiryDesc");
  const addonExpiryCountdownBadge = document.getElementById("addonExpiryCountdownBadge");
  const addonExpiryCurrentLabel = document.getElementById("addonExpiryCurrentLabel");
  const addonExpiryCurrentPrice = document.getElementById("addonExpiryCurrentPrice");
  const addonExpiryPlanSelect = document.getElementById("addonExpiryPlanSelect");
  const btnCloseAddonExpiryModalX = document.getElementById("btnCloseAddonExpiryModalX");
  const btnDismissAddonExpiryModal = document.getElementById("btnDismissAddonExpiryModal");
  const btnAddonExpiryContinue = document.getElementById("btnAddonExpiryContinue");
  const btnAddonExpiryStop = document.getElementById("btnAddonExpiryStop");

  function getAddonCycleSignature(addonObj = {}) {
    return `${String(addonObj.key || "")}|${String(addonObj.expiresAt || addonObj.activatedAt || "")}`;
  }

  function findExpiringAddonCandidate(account) {
    if (!account || !account.ticketId) return null;
    const candidates = [
      { addonType: "netflix", addonObj: account.netflixBonus },
      { addonType: "extra", addonObj: account.extraAddon }
    ];

    for (const item of candidates) {
      const obj = item.addonObj;
      if (!obj || !obj.key || obj.key === "none" || obj.status !== "active") continue;

      const baseDate = obj.activatedAt ? new Date(obj.activatedAt) : new Date();
      const expDate = obj.expiresAt
        ? new Date(obj.expiresAt)
        : new Date(baseDate.getTime() + Math.max(1, Number(obj.durationMonths || 1)) * 30 * 24 * 60 * 60 * 1000);
      if (Number.isNaN(expDate.getTime())) continue;

      const remDays = Math.ceil((expDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
      if (remDays > 3) continue;

      const pendingReq = account.pendingPackageChange;
      if (
        pendingReq &&
        pendingReq.status === "pending" &&
        (pendingReq.requestSource === "addon_expiry_popup" || pendingReq.requestSource === "email_h3_button") &&
        pendingReq.renewalAddonType === item.addonType
      ) {
        continue;
      }

      const cycleSig = getAddonCycleSignature(obj);
      const storageKey = `${ADDON_EXPIRY_DECISION_PREFIX}${account.ticketId}_${item.addonType}`;
      let savedDecision = "";
      try {
        savedDecision = localStorage.getItem(storageKey) || "";
      } catch {}
      if (savedDecision === cycleSig) continue;

      const sessionKey = `${account.ticketId}_${item.addonType}_${cycleSig}`;
      if (addonExpiryPromptShownSessionKeys.has(sessionKey)) continue;

      return {
        addonType: item.addonType,
        addonObj: obj,
        expDate,
        remDays,
        cycleSig,
        storageKey,
        sessionKey
      };
    }
    return null;
  }

  function openAddonExpiryModal(ctx) {
    if (!addonExpiryModal || !activeAccount || !ctx) return;
    currentExpiringAddonContext = ctx;

    const { addonType, addonObj, expDate, remDays } = ctx;
    const expStr = expDate.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
    const isYoutube = addonType === "extra" && (String(addonObj.key || "").startsWith("yt_") || String(addonObj.label || "").toLowerCase().includes("youtube"));
    const serviceName = addonType === "netflix"
      ? "Paket Bonus Netflix"
      : isYoutube
        ? "Paket YouTube Premium"
        : (addonObj.categoryLabel || addonObj.label || "Paket Add-on Hiburan");

    if (addonExpiryModalTitle) {
      addonExpiryModalTitle.innerText = `Masa Aktif ${serviceName} Hampir Habis`;
    }
    if (addonExpiryGreeting) {
      addonExpiryGreeting.innerText = `Yth. Bapak/Ibu ${activeAccount.fullName || "Pelanggan"},`;
    }
    if (addonExpiryDesc) {
      addonExpiryDesc.innerText = remDays > 0
        ? `Masa aktif ${serviceName} pada akun Anda tersisa ${remDays} hari lagi (berakhir ${expStr}). Silakan pilih untuk melanjutkan atau menghentikan layanan ini agar penagihan berikutnya sesuai keinginan Bapak/Ibu.`
        : `Masa aktif ${serviceName} Anda telah mencapai tanggal berakhir (${expStr}). Silakan pilih apakah ingin melanjutkan perpanjangan atau menghentikan layanan ini.`;
    }
    if (addonExpiryCountdownBadge) {
      addonExpiryCountdownBadge.innerText = remDays > 0 ? `Sisa ${remDays} Hari • s/d ${expStr}` : `Berakhir ${expStr}`;
    }
    if (addonExpiryCurrentLabel) {
      addonExpiryCurrentLabel.innerText = addonObj.label || serviceName;
    }
    if (addonExpiryCurrentPrice) {
      addonExpiryCurrentPrice.innerText = `+${formatRp(addonObj.price || 0)} (${addonObj.durationLabel || "Periode Berjalan"})`;
    }

    if (addonExpiryPlanSelect) {
      const plansMap = addonType === "netflix" ? NETFLIX_BONUS_PLANS : EXTRA_ENTERTAINMENT_PLANS;
      const options = Object.values(plansMap).filter(p => p.key !== "none");
      addonExpiryPlanSelect.innerHTML = options
        .map(p => `<option value="${p.key}">${p.label} — ${formatRp(p.price)}</option>`)
        .join("");
      addonExpiryPlanSelect.value = plansMap[addonObj.key] ? addonObj.key : (options[0]?.key || "");
    }

    addonExpiryModal.classList.remove("hidden");
  }

  function closeAddonExpiryModal(checkNextModal = true) {
    if (addonExpiryModal) addonExpiryModal.classList.add("hidden");
    currentExpiringAddonContext = null;
    if (checkNextModal) {
      setTimeout(() => {
        if ((!addonExpiryModal || addonExpiryModal.classList.contains("hidden")) && !maybePromptBillDueReminderModal()) {
          maybePromptBackupPhoneModal();
        }
      }, 150);
    }
  }

  function dispatchAddonExpiryH3EmailOnce(account, ctx) {
    if (!account?.ticketId || !ctx || !isValidCustomerEmail(account.email)) return;
    const emailSentKey = `ashtatic_h3_email_sent_v1_${account.ticketId}_${ctx.addonType}`;
    try {
      if (localStorage.getItem(emailSentKey) === ctx.cycleSig) return;
    } catch {}

    const addonObj = ctx.addonObj || {};
    notifyAddonExpiryH3Email({
      toEmail: account.email,
      customerName: account.fullName || "Pelanggan Ashtatic",
      subscriptionId: account.subscriptionId || account.ticketId,
      ticketId: account.ticketId,
      addonType: ctx.addonType,
      addonKey: addonObj.key || (ctx.addonType === "netflix" ? "p1u_1m" : "yt_1m"),
      addonLabel: addonObj.label || (ctx.addonType === "netflix" ? "Bonus Netflix" : "Add-on YouTube Premium"),
      addonPrice: Number(addonObj.price || 0),
      remainingDays: ctx.remDays,
      expiresAt: ctx.expDate ? ctx.expDate.toISOString() : ""
    }).then(res => {
      if (res?.success) {
        try { localStorage.setItem(emailSentKey, ctx.cycleSig); } catch {}
      }
    }).catch(() => {});
  }

  async function executeAddonDecision(account, opts = {}) {
    if (!account?.ticketId) return { success: false };
    const addonType = opts.addonType === "extra" ? "extra" : "netflix";
    const fieldName = addonType === "extra" ? "extraAddon" : "netflixBonus";
    const addonObj = opts.addonObj || account[fieldName] || {};
    const decision = opts.decision === "stop" ? "stop" : "continue";
    const source = opts.source === "email_h3_button" ? "email_h3_button" : "account_popup";
    const cycleSig = opts.cycleSig || getAddonCycleSignature(addonObj);
    const storageKey = opts.storageKey || `${ADDON_EXPIRY_DECISION_PREFIX}${account.ticketId}_${addonType}`;
    const isFromEmail = source === "email_h3_button";

    if (decision === "continue") {
      const chosenKey = opts.addonKey || addonObj.key || (addonType === "netflix" ? "p1u_1m" : "yt_1m");
      const rawPlan = addonType === "netflix"
        ? getNetflixBonusPlan(chosenKey)
        : getExtraAddonPlan(chosenKey);
      const chosenPlan = (rawPlan && rawPlan.key !== "none")
        ? rawPlan
        : {
            key: chosenKey,
            label: addonObj.label || (addonType === "netflix" ? "Bonus Netflix" : "Add-on YouTube Premium"),
            categoryLabel: addonObj.categoryLabel || "",
            durationMonths: Number(addonObj.durationMonths || 1),
            durationLabel: addonObj.durationLabel || "1 Bulan",
            price: Number(addonObj.price || 0)
          };

      const baseWifiPrice = Number(account.basePackagePrice || account.packagePrice || 180000);
      const nfPayloadPrice = addonType === "netflix" ? Number(chosenPlan.price || 0) : 0;
      const exPayloadPrice = addonType === "extra" ? Number(chosenPlan.price || 0) : 0;
      const totalFirst = baseWifiPrice + nfPayloadPrice + exPayloadPrice;

      const reqPayload = {
        currentPackageId: account.packageId || "",
        currentPackageName: account.packageName || "Paket Wifi AirPro",
        currentPackageSpeed: account.packageSpeed || "",
        currentPackagePrice: baseWifiPrice,
        targetPackageId: account.packageId || "150mbps",
        targetPackageName: account.packageName || "Paket Wifi AirPro",
        targetPackageSpeed: account.packageSpeed || "",
        baseTargetPrice: baseWifiPrice,
        targetPackagePrice: baseWifiPrice,
        totalNewPrice: totalFirst,
        requestSource: source,
        renewalAddonType: addonType,
        note: isFromEmail
          ? `Konfirmasi Email H-3: Pelanggan klik tombol LANJUTKAN ${chosenPlan.label}`
          : `Konfirmasi H-3: Pelanggan memilih LANJUTKAN ${chosenPlan.label}`
      };

      if (addonType === "netflix") {
        reqPayload.netflixBonus = {
          key: chosenPlan.key,
          label: chosenPlan.label,
          categoryLabel: chosenPlan.categoryLabel || "",
          durationMonths: Number(chosenPlan.durationMonths || 1),
          durationLabel: chosenPlan.durationLabel || "",
          price: Number(chosenPlan.price || 0)
        };
      } else {
        reqPayload.extraAddon = {
          key: chosenPlan.key,
          label: chosenPlan.label,
          categoryLabel: chosenPlan.categoryLabel || "",
          durationMonths: Number(chosenPlan.durationMonths || 1),
          durationLabel: chosenPlan.durationLabel || "",
          price: Number(chosenPlan.price || 0)
        };
      }

      const res = await submitPackageChangeRequest(account.ticketId, reqPayload);
      if (res.success) {
        account.pendingPackageChange = res.upgradeRequest;
        const matchIdx = allAccounts.findIndex(a => a.ticketId === account.ticketId);
        if (matchIdx !== -1) allAccounts[matchIdx].pendingPackageChange = res.upgradeRequest;
        try {
          localStorage.setItem(SESSION_ACCOUNTS_CACHE_KEY, JSON.stringify(allAccounts));
          localStorage.setItem(storageKey, cycleSig);
        } catch {}

        notifyAdminAddonDecisionEmail({
          customerName: account.fullName || "Pelanggan",
          subscriptionId: account.subscriptionId || account.ticketId,
          ticketId: account.ticketId,
          phone: account.phone || "",
          addonType,
          addonLabel: chosenPlan.label,
          addonPrice: Number(chosenPlan.price || 0),
          decision: "continue",
          source
        }).catch(() => {});

        renderAccountProfile();
        showToast(
          isFromEmail
            ? `Konfirmasi diterima: Perpanjangan ${chosenPlan.label} telah tercatat & menunggu aktivasi!`
            : `Permintaan lanjutkan ${chosenPlan.label} berhasil dikirim dan menunggu aktivasi!`,
          "success",
          5000
        );
        return { success: true, decision: "continue" };
      }
      showToast("Gagal mengirim permintaan perpanjangan paket.", "error");
      return { success: false };
    }

    if (addonObj?.status === "cancelled") {
      try { localStorage.setItem(storageKey, cycleSig); } catch {}
      showToast(`Layanan ${addonObj.label || "tambahan"} pada akun ini sudah dihentikan sebelumnya.`, "info", 4500);
      return { success: true, alreadyStopped: true };
    }

    const res = await stopCustomerAddon(account.ticketId, addonType, addonObj, {
      reason: isFromEmail ? "customer_stopped_via_email_h3" : "customer_stopped_before_expiry",
      via: source
    });
    if (res.success) {
      account[fieldName] = res[fieldName];
      const matchIdx = allAccounts.findIndex(a => a.ticketId === account.ticketId);
      if (matchIdx !== -1) {
        allAccounts[matchIdx][fieldName] = res[fieldName];
      }
      try {
        localStorage.setItem(SESSION_ACCOUNTS_CACHE_KEY, JSON.stringify(allAccounts));
        localStorage.setItem(storageKey, cycleSig);
      } catch {}

      notifyAdminAddonDecisionEmail({
        customerName: account.fullName || "Pelanggan",
        subscriptionId: account.subscriptionId || account.ticketId,
        ticketId: account.ticketId,
        phone: account.phone || "",
        addonType,
        addonLabel: addonObj.label || (addonType === "netflix" ? "Bonus Netflix" : "Add-on YouTube Premium"),
        addonPrice: Number(addonObj.price || 0),
        decision: "stop",
        source
      }).catch(() => {});

      renderAccountProfile();
      await refreshBillingAndHistory();
      showToast(
        isFromEmail
          ? `Konfirmasi email diterima: Layanan ${addonObj.label || "tambahan"} berhasil dihentikan & diteruskan ke Admin.`
          : `Layanan ${addonObj.label || "tambahan"} telah dihentikan.`,
        "success",
        5000
      );
      return { success: true, decision: "stop" };
    }

    showToast("Gagal menghentikan paket tambahan. Silakan coba lagi.", "error");
    return { success: false };
  }

  function maybeHandlePendingEmailAddonAction() {
    if (!pendingEmailAddonAction) return false;
    const actionObj = pendingEmailAddonAction;
    pendingEmailAddonAction = null;

    (async () => {
      try {
        let targetAcc = allAccounts.find(a => a.ticketId === actionObj.ticketId) || null;
        if (!targetAcc && activeAccount?.ticketId === actionObj.ticketId) {
          targetAcc = activeAccount;
        }
        if (!targetAcc) {
          const regRes = await trackRegistration(actionObj.ticketId);
          if (regRes?.success && regRes?.data) {
            targetAcc = regRes.data;
          }
        }
        if (!targetAcc) {
          showToast(`Data akun ${actionObj.ticketId} tidak ditemukan.`, "error", 4500);
          return;
        }

        if (activeAccount?.ticketId !== targetAcc.ticketId) {
          activeAccount = targetAcc;
          if (multiAccountSelect && allAccounts.some(a => a.ticketId === targetAcc.ticketId)) {
            multiAccountSelect.value = targetAcc.ticketId;
          }
          try { localStorage.setItem(SESSION_TICKET_KEY, targetAcc.ticketId); } catch {}
          renderAccountProfile();
          await refreshBillingAndHistory();
        }

        const fieldName = actionObj.addonType === "extra" ? "extraAddon" : "netflixBonus";
        await executeAddonDecision(targetAcc, {
          addonType: actionObj.addonType,
          addonObj: targetAcc[fieldName] || {},
          addonKey: actionObj.addonKey,
          decision: actionObj.decision,
          source: "email_h3_button"
        });
      } finally {
        setTimeout(() => {
          checkAccountEntryModals();
        }, 300);
      }
    })();

    return true;
  }

  function maybePromptAddonExpiryModal() {
    if (!activeAccount || !activeAccount.ticketId) return false;
    if (emailConfirmModal && !emailConfirmModal.classList.contains("hidden")) return false;
    if (addonExpiryModal && !addonExpiryModal.classList.contains("hidden")) return false;

    const candidate = findExpiringAddonCandidate(activeAccount);
    if (!candidate) return false;

    dispatchAddonExpiryH3EmailOnce(activeAccount, candidate);
    addonExpiryPromptShownSessionKeys.add(candidate.sessionKey);
    openAddonExpiryModal(candidate);
    return true;
  }

  if (btnCloseAddonExpiryModalX) btnCloseAddonExpiryModalX.addEventListener("click", () => closeAddonExpiryModal(true));
  if (btnDismissAddonExpiryModal) btnDismissAddonExpiryModal.addEventListener("click", () => closeAddonExpiryModal(true));

  if (btnAddonExpiryContinue) {
    btnAddonExpiryContinue.addEventListener("click", async () => {
      if (!activeAccount?.ticketId || !currentExpiringAddonContext) return;
      const ctx = currentExpiringAddonContext;
      const chosenKey = addonExpiryPlanSelect?.value || ctx.addonObj.key;

      const origHtml = btnAddonExpiryContinue.innerHTML;
      btnAddonExpiryContinue.disabled = true;
      btnAddonExpiryContinue.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-1"></i> Mengirim perpanjangan...`;

      try {
        const res = await executeAddonDecision(activeAccount, {
          addonType: ctx.addonType,
          addonObj: ctx.addonObj,
          addonKey: chosenKey,
          decision: "continue",
          source: "account_popup",
          storageKey: ctx.storageKey,
          cycleSig: ctx.cycleSig
        });
        if (res.success) {
          closeAddonExpiryModal(false);
          setTimeout(() => {
            if (!maybePromptAddonExpiryModal() && !maybePromptBillDueReminderModal()) {
              maybePromptBackupPhoneModal();
            }
          }, 200);
        }
      } finally {
        btnAddonExpiryContinue.disabled = false;
        btnAddonExpiryContinue.innerHTML = origHtml;
      }
    });
  }

  if (btnAddonExpiryStop) {
    btnAddonExpiryStop.addEventListener("click", async () => {
      if (!activeAccount?.ticketId || !currentExpiringAddonContext) return;
      const ctx = currentExpiringAddonContext;
      const origHtml = btnAddonExpiryStop.innerHTML;
      btnAddonExpiryStop.disabled = true;
      btnAddonExpiryStop.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-1"></i> Memproses penghentian...`;

      try {
        const res = await executeAddonDecision(activeAccount, {
          addonType: ctx.addonType,
          addonObj: ctx.addonObj,
          decision: "stop",
          source: "account_popup",
          storageKey: ctx.storageKey,
          cycleSig: ctx.cycleSig
        });
        if (res.success) {
          closeAddonExpiryModal(false);
          setTimeout(() => {
            if (!maybePromptAddonExpiryModal() && !maybePromptBillDueReminderModal()) {
              maybePromptBackupPhoneModal();
            }
          }, 200);
        }
      } finally {
        btnAddonExpiryStop.disabled = false;
        btnAddonExpiryStop.innerHTML = origHtml;
      }
    });
  }

  // ==========================================================
  // 14. POP-UP PENGINGAT JATUH TEMPO (TGL 12-15) & DENDA HARIAN (TGL 16+)
  // ==========================================================
  const billDuePromptShownSessionKeys = new Set();
  let currentDueReminderTargetBill = null;

  const billDueReminderModal = document.getElementById("billDueReminderModal");
  const billDueModalCard = document.getElementById("billDueModalCard");
  const billDueIconBox = document.getElementById("billDueIconBox");
  const billDueModalTitle = document.getElementById("billDueModalTitle");
  const billDueGreeting = document.getElementById("billDueGreeting");
  const billDueStatusBadge = document.getElementById("billDueStatusBadge");
  const billDueDesc = document.getElementById("billDueDesc");
  const billDueSummaryCard = document.getElementById("billDueSummaryCard");
  const billDuePeriodLabel = document.getElementById("billDuePeriodLabel");
  const billDueBasePlusAddon = document.getElementById("billDueBasePlusAddon");
  const billDueDiscountRow = document.getElementById("billDueDiscountRow");
  const billDueDiscountVal = document.getElementById("billDueDiscountVal");
  const billDueLateFeeLabel = document.getElementById("billDueLateFeeLabel");
  const billDueLateFeeVal = document.getElementById("billDueLateFeeVal");
  const billDueTotalAmount = document.getElementById("billDueTotalAmount");
  const billDueMultiCountNote = document.getElementById("billDueMultiCountNote");
  const btnCloseBillDueModalX = document.getElementById("btnCloseBillDueModalX");
  const btnDismissBillDueModal = document.getElementById("btnDismissBillDueModal");
  const btnPayFromDueModal = document.getElementById("btnPayFromDueModal");

  function findDueReminderCandidate() {
    if (!activeAccount || !Array.isArray(monthlyBills) || monthlyBills.length === 0) return null;
    const payableBills = monthlyBills.filter(b => b.status === "unpaid" || b.status === "pending");
    if (payableBills.length === 0) return null;

    const urgentBills = payableBills.filter(b =>
      (b.isLate && Number(b.daysOverdue || 0) > 0) ||
      (typeof b.daysRemaining === "number" && b.daysRemaining <= 3)
    );
    if (urgentBills.length === 0) return null;

    urgentBills.sort((a, b) => {
      if (Boolean(a.isLate) !== Boolean(b.isLate)) return a.isLate ? -1 : 1;
      return String(a.billingMonth || "").localeCompare(String(b.billingMonth || ""));
    });

    return {
      targetBill: urgentBills[0],
      totalUnpaidMonths: payableBills.length,
      totalUnpaidAmount: payableBills.reduce((sum, b) => sum + Number(b.totalAmount || 0), 0)
    };
  }

  function openBillDueReminderModal(info) {
    if (!billDueReminderModal || !activeAccount || !info?.targetBill) return;
    const { targetBill, totalUnpaidMonths, totalUnpaidAmount } = info;
    currentDueReminderTargetBill = targetBill;
    const isOverdue = Boolean(targetBill.isLate && Number(targetBill.daysOverdue || 0) > 0);
    const remDays = Number(targetBill.daysRemaining || 0);

    if (billDueModalCard) {
      billDueModalCard.className = isOverdue
        ? "bg-slate-900 border border-rose-500/50 rounded-3xl max-w-md w-full max-h-[92dvh] shadow-2xl flex flex-col overflow-hidden relative"
        : "bg-slate-900 border border-amber-500/45 rounded-3xl max-w-md w-full max-h-[92dvh] shadow-2xl flex flex-col overflow-hidden relative";
    }
    if (billDueIconBox) {
      billDueIconBox.className = isOverdue
        ? "w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/40 flex items-center justify-center text-rose-300 text-base shrink-0"
        : "w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center text-amber-300 text-base shrink-0";
    }
    if (billDueModalTitle) {
      billDueModalTitle.innerText = isOverdue ? "Tagihan Melewati Jatuh Tempo" : "Pengingat Jatuh Tempo Tagihan";
    }
    if (billDueGreeting) {
      billDueGreeting.innerText = `Yth. Bapak/Ibu ${activeAccount.fullName || "Pelanggan"},`;
    }
    if (billDueStatusBadge) {
      if (isOverdue) {
        billDueStatusBadge.innerText = `Terlambat ${targetBill.daysOverdue} Hari`;
        billDueStatusBadge.className = "px-2.5 py-0.5 rounded-full bg-rose-950/90 border border-rose-500/50 text-rose-300 font-mono text-[10px] font-bold";
      } else if (remDays === 0) {
        billDueStatusBadge.innerText = "Jatuh Tempo Hari Ini (Tgl 15)";
        billDueStatusBadge.className = "px-2.5 py-0.5 rounded-full bg-amber-950/90 border border-amber-500/55 text-amber-300 font-mono text-[10px] font-bold";
      } else {
        billDueStatusBadge.innerText = `${remDays} Hari Lagi • Tgl 15`;
        billDueStatusBadge.className = "px-2.5 py-0.5 rounded-full bg-amber-950/90 border border-amber-500/45 text-amber-300 font-mono text-[10px] font-bold";
      }
    }
    if (billDueDesc) {
      if (isOverdue) {
        billDueDesc.innerHTML = `Tagihan WiFi periode <strong>${targetBill.monthLabel}</strong> telah melewati batas jatuh tempo tanggal 15 (${targetBill.daysOverdue} hari). Saat ini dikenakan denda harian sebesar <strong class="text-rose-300">${formatRp(targetBill.lateFee)}</strong> (Rp 5.000/hari) dan terus bertambah setiap hari sampai lunas.`;
      } else {
        billDueDesc.innerHTML = `Tagihan WiFi periode <strong>${targetBill.monthLabel}</strong> akan jatuh tempo pada <strong>${targetBill.dueDateReadable}</strong>. Mohon lakukan pembayaran tepat waktu agar tidak terkena denda harian <strong>Rp 5.000/hari</strong> mulai tanggal 16, 17, dan seterusnya.`;
      }
    }
    if (billDueSummaryCard) {
      billDueSummaryCard.className = isOverdue
        ? "p-4 rounded-2xl bg-rose-950/20 border border-rose-500/35 space-y-2 text-xs"
        : "p-4 rounded-2xl bg-amber-950/20 border border-amber-500/35 space-y-2 text-xs";
    }
    if (billDuePeriodLabel) billDuePeriodLabel.innerText = targetBill.monthLabel || "-";

    const basePlusAddon = Number(targetBill.baseAmount || 0) + Number(targetBill.netflixAmount || 0) + Number(targetBill.extraAddonAmount || 0);
    if (billDueBasePlusAddon) billDueBasePlusAddon.innerText = formatRp(basePlusAddon);

    const refDisc = Number(targetBill.referralDiscount || 0);
    if (billDueDiscountRow && billDueDiscountVal) {
      billDueDiscountRow.classList.toggle("hidden", refDisc <= 0);
      billDueDiscountVal.innerText = `- ${formatRp(refDisc)}`;
    }
    if (billDueLateFeeLabel) {
      billDueLateFeeLabel.innerText = isOverdue
        ? `Denda Harian (${targetBill.daysOverdue} hr × ${formatRp(LATE_FEE_AMOUNT)})`
        : "Denda Keterlambatan (Tgl 16+)";
    }
    if (billDueLateFeeVal) {
      billDueLateFeeVal.innerText = Number(targetBill.lateFee || 0) > 0 ? `+ ${formatRp(targetBill.lateFee)}` : "Rp 0";
    }
    if (billDueTotalAmount) {
      billDueTotalAmount.innerText = formatRp(targetBill.totalAmount || 0);
      billDueTotalAmount.className = isOverdue
        ? "text-base font-black font-mono text-rose-400"
        : "text-base font-black font-mono text-amber-300";
    }
    if (billDueMultiCountNote) {
      if (totalUnpaidMonths > 1) {
        billDueMultiCountNote.innerText = `Terdapat ${totalUnpaidMonths} bulan tagihan belum lunas (Total keseluruhan: ${formatRp(totalUnpaidAmount)}).`;
        billDueMultiCountNote.classList.remove("hidden");
      } else {
        billDueMultiCountNote.classList.add("hidden");
      }
    }

    billDueReminderModal.classList.remove("hidden");
  }

  function closeBillDueReminderModal(checkNextModal = true) {
    if (billDueReminderModal) billDueReminderModal.classList.add("hidden");
    currentDueReminderTargetBill = null;
    if (checkNextModal) {
      setTimeout(() => {
        if (!billDueReminderModal || billDueReminderModal.classList.contains("hidden")) {
          maybePromptBackupPhoneModal();
        }
      }, 150);
    }
  }

  function maybePromptBillDueReminderModal() {
    if (!activeAccount || !activeAccount.ticketId) return false;
    if (emailConfirmModal && !emailConfirmModal.classList.contains("hidden")) return false;
    if (addonExpiryModal && !addonExpiryModal.classList.contains("hidden")) return false;
    if (billDueReminderModal && !billDueReminderModal.classList.contains("hidden")) return false;

    const candidate = findDueReminderCandidate();
    if (!candidate) return false;

    const todayKey = new Date().toISOString().slice(0, 10);
    const sessionKey = `${activeAccount.ticketId}_${candidate.targetBill.billingMonth}_${todayKey}`;
    if (billDuePromptShownSessionKeys.has(sessionKey)) return false;

    billDuePromptShownSessionKeys.add(sessionKey);
    openBillDueReminderModal(candidate);
    return true;
  }

  if (btnCloseBillDueModalX) btnCloseBillDueModalX.addEventListener("click", () => closeBillDueReminderModal(true));
  if (btnDismissBillDueModal) btnDismissBillDueModal.addEventListener("click", () => closeBillDueReminderModal(true));

  if (btnPayFromDueModal) {
    btnPayFromDueModal.addEventListener("click", () => {
      const target = currentDueReminderTargetBill;
      closeBillDueReminderModal(false);
      if (!target) return;
      if (target.pendingTransaction && !isTxExpired(target.pendingTransaction)) {
        resumeQrisModal(target.pendingTransaction);
      } else {
        startQrisPayment(target);
      }
    });
  }

  // ==========================================================
  // 15. SALIN & BAGIKAN INFO WIFI KE WHATSAPP KELUARGA (#3)
  // ==========================================================
  function copyWifiCredentials() {
    if (!activeAccount) return;
    const ssid = activeAccount.wifiSSID || "Ashtatic-AirPro";
    const pass = activeAccount.wifiPassword || "ashtatic2026";
    const text = `Nama WiFi: ${ssid}\nKata Sandi: ${pass}`;
    navigator.clipboard.writeText(text).then(() => {
      showToast(`Nama WiFi "${ssid}" & kata sandi berhasil disalin!`, "success", 3200);
    }).catch(() => {
      showToast("Gagal menyalin otomatis. Silakan salin manual.", "warning");
    });
  }

  function shareWifiCredentialsToWa() {
    if (!activeAccount) return;
    const ssid = activeAccount.wifiSSID || "Ashtatic-AirPro";
    const pass = activeAccount.wifiPassword || "ashtatic2026";
    const msg =
      `Halo! Berikut info akses WiFi rumah kita (Ashtatic WiFi AirPro):\n\n` +
      `*Nama WiFi (SSID):* ${ssid}\n` +
      `*Kata Sandi:* ${pass}\n\n` +
      `Silakan pilih nama WiFi di atas lalu masukkan kata sandinya.`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
  }

  document.getElementById("btnAccCopyWifiCreds")?.addEventListener("click", copyWifiCredentials);
  document.getElementById("btnAccShareWifiWa")?.addEventListener("click", shareWifiCredentialsToWa);
  document.getElementById("btnProfCopyWifiCreds")?.addEventListener("click", copyWifiCredentials);
  document.getElementById("btnProfShareWifiWa")?.addEventListener("click", shareWifiCredentialsToWa);

  // ==========================================================
  // 16. NOMOR WHATSAPP CADANGAN / KELUARGA (#6) & AUTO-PROMPT JIKA KOSONG
  // ==========================================================
  const backupPhonePromptShownSessionTickets = new Set();
  const backupPhoneModal = document.getElementById("backupPhoneModal");
  const backupPhoneGreeting = document.getElementById("backupPhoneGreeting");
  const backupPhoneForm = document.getElementById("backupPhoneForm");
  const backupPhoneInput = document.getElementById("backupPhoneInput");
  const backupPhoneErrorMsg = document.getElementById("backupPhoneErrorMsg");
  const btnProfileEditBackupPhone = document.getElementById("btnProfileEditBackupPhone");
  const btnCloseBackupPhoneModalX = document.getElementById("btnCloseBackupPhoneModalX");
  const btnDismissBackupPhoneModal = document.getElementById("btnDismissBackupPhoneModal");
  const btnClearBackupPhone = document.getElementById("btnClearBackupPhone");
  const btnSaveBackupPhone = document.getElementById("btnSaveBackupPhone");

  function openBackupPhoneModal() {
    if (!backupPhoneModal || !activeAccount) return;
    if (backupPhoneGreeting) {
      backupPhoneGreeting.innerText = `Yth. Bapak/Ibu ${activeAccount.fullName || "Pelanggan"},`;
    }
    const existingPhone = String(activeAccount.backupPhone || "").trim();
    if (btnClearBackupPhone) {
      btnClearBackupPhone.classList.toggle("hidden", !existingPhone);
    }
    if (backupPhoneErrorMsg) {
      backupPhoneErrorMsg.classList.add("hidden");
      backupPhoneErrorMsg.innerText = "";
    }
    if (backupPhoneInput) {
      backupPhoneInput.value = existingPhone;
      setTimeout(() => backupPhoneInput.focus(), 40);
    }
    backupPhoneModal.classList.remove("hidden");
  }

  function closeBackupPhoneModal() {
    if (backupPhoneModal) backupPhoneModal.classList.add("hidden");
  }

  function maybePromptBackupPhoneModal(forceOpen = false) {
    if (!activeAccount || !activeAccount.ticketId) return false;
    if (!forceOpen) {
      if (accountPinModal && !accountPinModal.classList.contains("hidden")) return false;
      if (isolationNoticeModal && !isolationNoticeModal.classList.contains("hidden")) return false;
      if (emailConfirmModal && !emailConfirmModal.classList.contains("hidden")) return false;
      if (addonExpiryModal && !addonExpiryModal.classList.contains("hidden")) return false;
      if (billDueReminderModal && !billDueReminderModal.classList.contains("hidden")) return false;
      if (backupPhoneModal && !backupPhoneModal.classList.contains("hidden")) return false;

      const hasBackup = Boolean(String(activeAccount.backupPhone || "").trim());
      if (hasBackup) return false;
      if (backupPhonePromptShownSessionTickets.has(activeAccount.ticketId)) return false;
      backupPhonePromptShownSessionTickets.add(activeAccount.ticketId);
    }
    openBackupPhoneModal();
    return true;
  }

  async function saveBackupPhoneValue(rawPhone) {
    if (!activeAccount?.ticketId) return;
    const cleanPhone = String(rawPhone || "").trim();
    const digits = cleanPhone.replace(/[^0-9]/g, "");
    if (cleanPhone && (digits.length < 9 || digits.length > 16)) {
      if (backupPhoneErrorMsg) {
        backupPhoneErrorMsg.innerText = "Format nomor WhatsApp belum valid (minimal 9 digit angka, contoh: 081234567890).";
        backupPhoneErrorMsg.classList.remove("hidden");
      }
      backupPhoneInput?.focus();
      return;
    }
    if (backupPhoneErrorMsg) backupPhoneErrorMsg.classList.add("hidden");

    const origHtml = btnSaveBackupPhone ? btnSaveBackupPhone.innerHTML : "";
    if (btnSaveBackupPhone) {
      btnSaveBackupPhone.disabled = true;
      btnSaveBackupPhone.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-1"></i> Menyimpan...`;
    }
    try {
      const res = await updateCustomerBackupPhone(
        activeAccount.ticketId,
        cleanPhone,
        activeAccount.backupPhone || ""
      );
      if (res.success) {
        activeAccount.backupPhone = res.backupPhone;
        const matchIdx = allAccounts.findIndex(a => a.ticketId === activeAccount.ticketId);
        if (matchIdx !== -1) allAccounts[matchIdx].backupPhone = res.backupPhone;
        try {
          localStorage.setItem(SESSION_ACCOUNTS_CACHE_KEY, JSON.stringify(allAccounts));
        } catch {}
        renderFullProfileSection();
        closeBackupPhoneModal();
        showToast(
          res.backupPhone
            ? `No. WA cadangan (${res.backupPhone}) tersimpan & bisa dipakai login akun keluarga.`
            : "Nomor WA cadangan berhasil dihapus.",
          "success",
          4000
        );
      } else {
        if (backupPhoneErrorMsg) {
          backupPhoneErrorMsg.innerText = res.message || "Gagal menyimpan nomor WA cadangan.";
          backupPhoneErrorMsg.classList.remove("hidden");
        }
        showToast(res.message || "Gagal menyimpan nomor WA cadangan.", "error");
      }
    } finally {
      if (btnSaveBackupPhone) {
        btnSaveBackupPhone.disabled = false;
        btnSaveBackupPhone.innerHTML = origHtml;
      }
    }
  }

  if (btnProfileEditBackupPhone) btnProfileEditBackupPhone.addEventListener("click", () => maybePromptBackupPhoneModal(true));
  if (btnCloseBackupPhoneModalX) btnCloseBackupPhoneModalX.addEventListener("click", closeBackupPhoneModal);
  if (btnDismissBackupPhoneModal) btnDismissBackupPhoneModal.addEventListener("click", closeBackupPhoneModal);
  if (btnClearBackupPhone) {
    btnClearBackupPhone.addEventListener("click", () => {
      if (backupPhoneInput) backupPhoneInput.value = "";
      saveBackupPhoneValue("");
    });
  }
  if (backupPhoneForm) {
    backupPhoneForm.addEventListener("submit", (e) => {
      e.preventDefault();
      saveBackupPhoneValue(backupPhoneInput?.value || "");
    });
  }

  // ==========================================================
  // 16. PIN KEAMANAN AKUN (6 ANGKA) & POP-UP STATUS TERISOLIR TGL 27
  // ==========================================================
  const accountPinModal = document.getElementById("accountPinModal");
  const btnCloseAccountPinModalX = document.getElementById("btnCloseAccountPinModalX");
  const accountPinModalTitle = document.getElementById("accountPinModalTitle");
  const accountPinModalSubtitle = document.getElementById("accountPinModalSubtitle");
  const accountPinGreeting = document.getElementById("accountPinGreeting");
  const accountPinDesc = document.getElementById("accountPinDesc");
  const accountPinVerifyForm = document.getElementById("accountPinVerifyForm");
  const pinVerifyInput = document.getElementById("pinVerifyInput");
  const btnTogglePinVerifyVis = document.getElementById("btnTogglePinVerifyVis");
  const pinVerifyErrorMsg = document.getElementById("pinVerifyErrorMsg");
  const btnPinSwitchPhone = document.getElementById("btnPinSwitchPhone");
  const btnForgotPinWa = document.getElementById("btnForgotPinWa");
  const accountPinSetupForm = document.getElementById("accountPinSetupForm");
  const pinSetupInput = document.getElementById("pinSetupInput");
  const btnTogglePinSetupVis = document.getElementById("btnTogglePinSetupVis");
  const pinSetupConfirmInput = document.getElementById("pinSetupConfirmInput");
  const btnTogglePinSetupConfirmVis = document.getElementById("btnTogglePinSetupConfirmVis");
  const pinSetupErrorMsg = document.getElementById("pinSetupErrorMsg");
  const btnSaveAccountPin = document.getElementById("btnSaveAccountPin");
  const btnProfileEditPin = document.getElementById("btnProfileEditPin");
  const pinVerifyDots = document.getElementById("pinVerifyDots");
  const pinVerifyCounterText = document.getElementById("pinVerifyCounterText");
  const pinSetupMatchBadge = document.getElementById("pinSetupMatchBadge");

  let pinModalFromProfile = false;

  function updatePinVerifyProgressUi() {
    const len = String(pinVerifyInput?.value || "").length;
    if (pinVerifyCounterText) pinVerifyCounterText.innerText = `${len} / 6`;
    if (pinVerifyDots) {
      Array.from(pinVerifyDots.children).forEach((dot, idx) => {
        if (idx < len) {
          dot.className = "h-1.5 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.65)] transition-all";
        } else {
          dot.className = "h-1.5 rounded-full bg-slate-800 border border-slate-700/70 transition-all";
        }
      });
    }
  }

  function updatePinSetupMatchUi() {
    if (!pinSetupMatchBadge) return;
    const p1 = String(pinSetupInput?.value || "");
    const p2 = String(pinSetupConfirmInput?.value || "");
    if (!p1 && !p2) {
      pinSetupMatchBadge.classList.add("hidden");
      return;
    }
    pinSetupMatchBadge.classList.remove("hidden");
    if (p1.length === 6 && p1 === p2) {
      pinSetupMatchBadge.className = "px-3 py-2 rounded-xl bg-emerald-950/75 border border-emerald-500/45 text-emerald-300 text-[11px] font-semibold text-center";
      pinSetupMatchBadge.innerHTML = `<i class="fa-solid fa-circle-check mr-1"></i> PIN 6 angka cocok &amp; siap disimpan`;
    } else if (p2.length > 0 && p1 !== p2) {
      pinSetupMatchBadge.className = "px-3 py-2 rounded-xl bg-amber-950/70 border border-amber-500/40 text-amber-300 text-[11px] font-semibold text-center";
      pinSetupMatchBadge.innerText = "Ulangi PIN harus sama persis dengan PIN baru.";
    } else {
      pinSetupMatchBadge.className = "px-3 py-2 rounded-xl bg-slate-950/80 border border-slate-800 text-slate-400 text-[11px] font-semibold text-center";
      pinSetupMatchBadge.innerText = `Terisi ${p1.length}/6 angka`;
    }
  }

  function enforceDigitsOnly(inputEl, onChange) {
    if (!inputEl) return;
    inputEl.addEventListener("input", () => {
      inputEl.value = inputEl.value.replace(/[^0-9]/g, "").slice(0, 6);
      if (typeof onChange === "function") onChange();
    });
  }
  enforceDigitsOnly(pinVerifyInput, updatePinVerifyProgressUi);
  enforceDigitsOnly(pinSetupInput, updatePinSetupMatchUi);
  enforceDigitsOnly(pinSetupConfirmInput, updatePinSetupMatchUi);

  function openAccountPinModal({ mode = "verify", phone = "", accounts = [], fromProfile = false } = {}) {
    if (!accountPinModal) return;
    pinModalFromProfile = Boolean(fromProfile);
    const primaryAcc = (Array.isArray(accounts) && accounts[0]) || activeAccount || {};
    const custName = primaryAcc.fullName || "Pelanggan";
    const isSetup = mode === "setup";

    if (accountPinGreeting) {
      accountPinGreeting.innerText = `Yth. Bapak/Ibu ${custName},`;
    }
    if (btnForgotPinWa) {
      const msg = encodeURIComponent(`Halo CS Ashtatic, saya lupa PIN akun (${primaryAcc.subscriptionId || primaryAcc.ticketId || phone}). Mohon bantuannya.`);
      btnForgotPinWa.href = `https://wa.me/${OFFICIAL_CS_PHONE}?text=${msg}`;
    }

    if (isSetup) {
      const isUpdatingExisting = Boolean(getExistingAccountPin(accounts));
      if (accountPinModalTitle) accountPinModalTitle.innerText = isUpdatingExisting ? "Ganti PIN Keamanan (6 Angka)" : "Buat PIN Akun (6 Angka)";
      if (accountPinModalSubtitle) accountPinModalSubtitle.innerText = "Wajib untuk keamanan akses tagihan & WiFi Anda";
      if (accountPinDesc) {
        accountPinDesc.innerHTML = isUpdatingExisting
          ? "Masukkan <strong>6 angka PIN baru</strong> untuk mengganti PIN keamanan akun Anda."
          : "Akun Anda belum memiliki PIN keamanan. Silakan buat <strong>PIN 6 angka</strong> terlebih dahulu untuk melindungi data akun &amp; tagihan Anda.";
      }
      if (accountPinVerifyForm) accountPinVerifyForm.classList.add("hidden");
      if (accountPinSetupForm) accountPinSetupForm.classList.remove("hidden");
      if (pinSetupErrorMsg) pinSetupErrorMsg.classList.add("hidden");
      resetPinVisibility(btnTogglePinSetupVis, pinSetupInput);
      resetPinVisibility(btnTogglePinSetupConfirmVis, pinSetupConfirmInput);
      if (pinSetupInput) pinSetupInput.value = "";
      if (pinSetupConfirmInput) pinSetupConfirmInput.value = "";
      updatePinSetupMatchUi();
      setTimeout(() => pinSetupInput?.focus(), 50);
    } else {
      if (accountPinModalTitle) accountPinModalTitle.innerText = "Masukkan PIN Akun (6 Angka)";
      if (accountPinModalSubtitle) accountPinModalSubtitle.innerText = `Akun ${primaryAcc.subscriptionId || phone || "Pelanggan"}`;
      if (accountPinDesc) {
        accountPinDesc.innerHTML = "Masukkan <strong>6 angka PIN keamanan</strong> akun Anda untuk melanjutkan ke dashboard tagihan &amp; WiFi.";
      }
      if (accountPinSetupForm) accountPinSetupForm.classList.add("hidden");
      if (accountPinVerifyForm) accountPinVerifyForm.classList.remove("hidden");
      if (pinVerifyErrorMsg) pinVerifyErrorMsg.classList.add("hidden");
      resetPinVisibility(btnTogglePinVerifyVis, pinVerifyInput);
      if (pinVerifyInput) {
        pinVerifyInput.value = "";
        updatePinVerifyProgressUi();
        setTimeout(() => pinVerifyInput.focus(), 50);
      }
    }

    accountPinModal.classList.remove("hidden");
  }

  function closeAccountPinModal() {
    if (accountPinModal) accountPinModal.classList.add("hidden");
  }

  /** Setel ulang tampilan input PIN ke mode tersensor (ikon mata disilang). */
  function resetPinVisibility(btnEl, inputEl) {
    if (inputEl) inputEl.type = "password";
    if (btnEl) {
      btnEl.innerHTML = `<i class="fa-regular fa-eye-slash"></i>`;
      btnEl.setAttribute("aria-pressed", "false");
    }
  }

  /** Hubungkan tombol ikon mata: silang = tersensor, terbuka = terlihat. */
  function bindPinVisibilityToggle(btnEl, inputEl) {
    if (!btnEl || !inputEl) return;
    btnEl.addEventListener("click", () => {
      const unmask = inputEl.type === "password";
      inputEl.type = unmask ? "text" : "password";
      btnEl.innerHTML = unmask
        ? `<i class="fa-regular fa-eye"></i>`
        : `<i class="fa-regular fa-eye-slash"></i>`;
      btnEl.setAttribute("aria-pressed", unmask ? "true" : "false");
    });
  }

  bindPinVisibilityToggle(btnTogglePinVerifyVis, pinVerifyInput);
  bindPinVisibilityToggle(btnTogglePinSetupVis, pinSetupInput);
  bindPinVisibilityToggle(btnTogglePinSetupConfirmVis, pinSetupConfirmInput);

  function resetToPhoneLoginFromPin() {
    closeAccountPinModal();
    pendingPinAuthContext = null;
    if (!pinModalFromProfile) {
      localStorage.removeItem(SESSION_PHONE_KEY);
      localStorage.removeItem(SESSION_PIN_VERIFIED_KEY);
      if (dashboardSection) dashboardSection.classList.add("hidden");
      if (loginSection) loginSection.classList.remove("hidden");
      loginPhoneInput?.focus();
    }
  }

  if (btnCloseAccountPinModalX) btnCloseAccountPinModalX.addEventListener("click", resetToPhoneLoginFromPin);
  if (btnPinSwitchPhone) btnPinSwitchPhone.addEventListener("click", resetToPhoneLoginFromPin);

  if (accountPinVerifyForm) {
    accountPinVerifyForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!pendingPinAuthContext) return;
      const entered = String(pinVerifyInput?.value || "").trim();
      const expected = getExistingAccountPin(pendingPinAuthContext.accounts);
      if (!/^\d{6}$/.test(entered)) {
        if (pinVerifyErrorMsg) {
          pinVerifyErrorMsg.innerText = "Masukkan tepat 6 angka PIN keamanan.";
          pinVerifyErrorMsg.classList.remove("hidden");
        }
        return;
      }
      if (entered !== expected) {
        if (pinVerifyErrorMsg) {
          pinVerifyErrorMsg.innerText = "PIN yang Anda masukkan salah. Silakan periksa kembali atau hubungi CS jika lupa.";
          pinVerifyErrorMsg.classList.remove("hidden");
        }
        if (pinVerifyInput) {
          pinVerifyInput.value = "";
          updatePinVerifyProgressUi();
          pinVerifyInput.focus();
        }
        return;
      }
      if (pinVerifyErrorMsg) pinVerifyErrorMsg.classList.add("hidden");
      const ctx = pendingPinAuthContext;
      pendingPinAuthContext = null;
      markPinSessionVerified(ctx.phone, expected);
      closeAccountPinModal();
      await completeAuthenticatedLogin(ctx.phone, ctx.accounts, ctx.isAuto);
    });
  }

  if (accountPinSetupForm) {
    accountPinSetupForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const p1 = String(pinSetupInput?.value || "").trim();
      const p2 = String(pinSetupConfirmInput?.value || "").trim();
      if (!/^\d{6}$/.test(p1)) {
        if (pinSetupErrorMsg) {
          pinSetupErrorMsg.innerText = "PIN harus terdiri dari tepat 6 angka (0-9).";
          pinSetupErrorMsg.classList.remove("hidden");
        }
        return;
      }
      if (p1 !== p2) {
        if (pinSetupErrorMsg) {
          pinSetupErrorMsg.innerText = "Konfirmasi PIN tidak sama. Pastikan kedua input 6 angka identik.";
          pinSetupErrorMsg.classList.remove("hidden");
        }
        return;
      }
      if (pinSetupErrorMsg) pinSetupErrorMsg.classList.add("hidden");

      const targetAccounts = pinModalFromProfile ? allAccounts : (pendingPinAuthContext?.accounts || []);
      const primaryTicket = activeAccount?.ticketId || targetAccounts[0]?.ticketId;
      const phone = pinModalFromProfile ? (activeAccount?.phone || localStorage.getItem(SESSION_PHONE_KEY) || "") : (pendingPinAuthContext?.phone || "");
      const allTickets = targetAccounts.map(a => a.ticketId).filter(Boolean);
      const isUpdate = Boolean(getExistingAccountPin(targetAccounts));

      const origHtml = btnSaveAccountPin ? btnSaveAccountPin.innerHTML : "";
      if (btnSaveAccountPin) {
        btnSaveAccountPin.disabled = true;
        btnSaveAccountPin.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-1"></i> Menyimpan PIN...`;
      }
      try {
        const res = await saveCustomerAccountPin(primaryTicket, p1, allTickets, { isUpdate });
        if (!res.success) {
          if (pinSetupErrorMsg) {
            pinSetupErrorMsg.innerText = res.message || "Gagal menyimpan PIN. Silakan coba lagi.";
            pinSetupErrorMsg.classList.remove("hidden");
          }
          return;
        }
        targetAccounts.forEach(a => {
          a.accountPin = res.accountPin;
          a.accountPinUpdatedAt = res.accountPinUpdatedAt;
        });
        if (phone) markPinSessionVerified(phone, res.accountPin);
        closeAccountPinModal();
        showToast(isUpdate ? "PIN keamanan berhasil diperbarui!" : "PIN 6 angka berhasil dibuat & aktif!", "success", 4000);

        if (pinModalFromProfile) {
          try { localStorage.setItem(SESSION_ACCOUNTS_CACHE_KEY, JSON.stringify(allAccounts)); } catch {}
          renderFullProfileSection();
        } else if (pendingPinAuthContext) {
          const ctx = pendingPinAuthContext;
          pendingPinAuthContext = null;
          await completeAuthenticatedLogin(ctx.phone, ctx.accounts, ctx.isAuto);
        }
      } finally {
        if (btnSaveAccountPin) {
          btnSaveAccountPin.disabled = false;
          btnSaveAccountPin.innerHTML = origHtml;
        }
      }
    });
  }

  if (btnProfileEditPin) {
    btnProfileEditPin.addEventListener("click", () => {
      if (!activeAccount) return;
      openAccountPinModal({
        mode: "setup",
        phone: activeAccount.phone || "",
        accounts: allAccounts,
        fromProfile: true
      });
    });
  }

  // POP-UP NOTIFIKASI TERISOLIR TGL 27
  const isolationNoticeModal = document.getElementById("isolationNoticeModal");
  const btnCloseIsolationModalX = document.getElementById("btnCloseIsolationModalX");
  const btnDismissIsolationModal = document.getElementById("btnDismissIsolationModal");
  const btnPayFromIsolationModal = document.getElementById("btnPayFromIsolationModal");
  const isolationGreeting = document.getElementById("isolationGreeting");
  const isolationPeriodText = document.getElementById("isolationPeriodText");
  const isolationTotalText = document.getElementById("isolationTotalText");
  const isolationPromptShownSessionTickets = new Set();

  function maybePromptIsolationNoticeModal() {
    if (!activeAccount || !activeAccount.ticketId || !activeAccount.isolated) return false;
    if (emailConfirmModal && !emailConfirmModal.classList.contains("hidden")) return false;
    if (isolationNoticeModal && !isolationNoticeModal.classList.contains("hidden")) return false;
    if (isolationPromptShownSessionTickets.has(activeAccount.ticketId)) return false;

    const unpaidBills = monthlyBills.filter(b => b.status !== "paid" && !b.isLockedBeforeLaunch);
    const totalUnpaid = unpaidBills.reduce((s, b) => s + Number(b.totalAmount || 0), 0);
    const periodsText = unpaidBills.length > 0
      ? unpaidBills.map(b => b.monthLabel).join(", ")
      : "Tagihan Tertunggak";

    if (isolationGreeting) {
      isolationGreeting.innerText = `Yth. Bapak/Ibu ${activeAccount.fullName || "Pelanggan"},`;
    }
    if (isolationPeriodText) isolationPeriodText.innerText = periodsText;
    if (isolationTotalText) isolationTotalText.innerText = formatRp(totalUnpaid);

    isolationPromptShownSessionTickets.add(activeAccount.ticketId);
    if (isolationNoticeModal) isolationNoticeModal.classList.remove("hidden");
    return true;
  }

  function closeIsolationNoticeModal() {
    if (isolationNoticeModal) isolationNoticeModal.classList.add("hidden");
    setTimeout(() => {
      if (!maybePromptAddonExpiryModal() && !maybePromptBillDueReminderModal()) {
        maybePromptBackupPhoneModal();
      }
    }, 150);
  }

  if (btnCloseIsolationModalX) btnCloseIsolationModalX.addEventListener("click", closeIsolationNoticeModal);
  if (btnDismissIsolationModal) btnDismissIsolationModal.addEventListener("click", closeIsolationNoticeModal);
  if (btnPayFromIsolationModal) {
    btnPayFromIsolationModal.addEventListener("click", () => {
      if (isolationNoticeModal) isolationNoticeModal.classList.add("hidden");
      const targetBill = monthlyBills.find(b => b.status !== "paid" && !b.isLockedBeforeLaunch);
      if (targetBill) {
        if (targetBill.status === "pending" && targetBill.pendingTransaction && !isTxExpired(targetBill.pendingTransaction)) {
          openExistingQrisModal(targetBill.pendingTransaction);
        } else {
        startQrisPayment(targetBill);
        }
      } else {
        showToast("Tidak ada tagihan QRIS aktif saat ini.", "info");
      }
    });
  }

  // ==========================================================
  // 17. LIVE CHAT CUSTOMER SERVICE (WHATSAPP STYLE + REPLY + AUTO-DELETE 5M)
  // ==========================================================
  const csChatBoxContainer = document.getElementById("csChatBoxContainer");
  const csCustomerMessagesList = document.getElementById("csCustomerMessagesList");
  const csHeaderStatusSub = document.getElementById("csHeaderStatusSub");
  const csCountdownBadge = document.getElementById("csCountdownBadge");
  const btnCustomerEndCsChat = document.getElementById("btnCustomerEndCsChat");
  const btnToggleCsFullscreen = document.getElementById("btnToggleCsFullscreen");
  const btnCloseCsFullscreen = document.getElementById("btnCloseCsFullscreen");
  const csCustomerReplyBar = document.getElementById("csCustomerReplyBar");
  const csCustomerReplySender = document.getElementById("csCustomerReplySender");
  const csCustomerReplyText = document.getElementById("csCustomerReplyText");
  const btnCancelCustomerReply = document.getElementById("btnCancelCustomerReply");
  const csCustomerForm = document.getElementById("csCustomerForm");
  const csCustomerInput = document.getElementById("csCustomerInput");
  const btnCustomerSendCs = document.getElementById("btnCustomerSendCs");
  const tabCsUnreadBadge = document.getElementById("tabCsUnreadBadge");

  let unsubCsChat = null;
  let csBoundTicketId = "";
  let currentCsChatData = null;
  let customerReplyTarget = null;
  let csSessionEndedBannerShown = false;
  let csTickInterval = null;
  let lastCustomerWatchdogPingAt = 0;
  let isCsFullscreen = false;

  function renderCustomerVoucherBox() {
    const box = document.getElementById("customerVoucherBox");
    const banner = document.getElementById("voucherAppliedBanner");
    const bannerText = document.getElementById("voucherAppliedText");
    const errEl = document.getElementById("voucherErrorMsg");
    if (!box) return;

    const hasActiveVoucher = availablePromoVouchers.some(v => v.active);
    const hasPayableBill = monthlyBills.some(b => b.status !== "paid" && !b.isLockedBeforeLaunch);
    const bundleActive = currentMultiMonthPromo?.enabled;
    if (!hasActiveVoucher || (!hasPayableBill && !bundleActive)) {
      box.classList.add("hidden");
      return;
    }

    box.classList.remove("hidden");
    if (errEl) errEl.classList.add("hidden");

    const chipsEl = document.getElementById("loyaltyVoucherQuickChips");
    if (chipsEl) {
      const loyaltyVouchers = (Array.isArray(availablePromoVouchers) ? availablePromoVouchers : []).filter(v => {
        if (!v.isLoyaltyVoucher || !v.active) return false;
        const ev = evaluateVoucherDiscount(v.code, 9999999, availablePromoVouchers, allTransactions, new Date());
        return ev.valid;
      });
      if (loyaltyVouchers.length > 0) {
        chipsEl.classList.remove("hidden");
        chipsEl.innerHTML = `<span class="text-[11px] text-amber-300 font-semibold mr-1">Kupon Loyalti Anda:</span>` + loyaltyVouchers.map(v => `
          <button type="button" data-pick-loyalty-voucher="${escapeHtml(v.code)}" class="px-2.5 py-1 rounded-lg bg-amber-950/75 hover:bg-amber-900 border border-amber-500/45 text-amber-200 text-[11px] font-bold transition">
            <i class="fa-solid fa-ticket mr-1"></i>${escapeHtml(v.code)} (-${formatRp(v.discountValue)})
          </button>
        `).join("");
        chipsEl.querySelectorAll("[data-pick-loyalty-voucher]").forEach(btn => {
          btn.addEventListener("click", () => {
            const code = btn.getAttribute("data-pick-loyalty-voucher");
            const inp = document.getElementById("voucherCodeInput");
            if (inp) inp.value = code;
            appliedVoucherCode = code;
            renderCustomerVoucherBox();
            showToast(`Kupon Loyalti ${code} dipasang ke tagihan!`, "success");
          });
        });
      } else {
        chipsEl.classList.add("hidden");
        chipsEl.innerHTML = "";
      }
    }

    if (appliedVoucherCode) {
      const sampleBill = monthlyBills.find(b => b.status !== "paid" && !b.isLockedBeforeLaunch);
      const sampleAmount = sampleBill?.totalAmount || Number(activeAccount?.basePackagePrice || 180000);
      const res = evaluateVoucherDiscount(appliedVoucherCode, sampleAmount, availablePromoVouchers, allTransactions, new Date());
      if (res.valid) {
        if (bannerText) bannerText.innerText = `Voucher ${res.code} aktif: ${res.title} (-${formatRp(res.discountAmount)})`;
        banner?.classList.remove("hidden");
      } else {
        appliedVoucherCode = "";
        banner?.classList.add("hidden");
      }
    } else {
      banner?.classList.add("hidden");
    }
  }

  const customerVoucherForm = document.getElementById("customerVoucherForm");
  const voucherCodeInput = document.getElementById("voucherCodeInput");
  const btnClearVoucherCode = document.getElementById("btnClearVoucherCode");
  if (customerVoucherForm) {
    customerVoucherForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const raw = String(voucherCodeInput?.value || "").trim().toUpperCase();
      const errEl = document.getElementById("voucherErrorMsg");
      const sampleBill = monthlyBills.find(b => b.status !== "paid" && !b.isLockedBeforeLaunch);
      const sampleAmount = sampleBill?.totalAmount || Number(activeAccount?.basePackagePrice || 180000);
      const res = evaluateVoucherDiscount(raw, sampleAmount, availablePromoVouchers, allTransactions, new Date());
      if (!res.valid) {
        if (errEl) {
          errEl.innerText = res.reason || "Kode voucher tidak valid.";
          errEl.classList.remove("hidden");
        }
        return;
      }
      appliedVoucherCode = res.code;
      if (voucherCodeInput) voucherCodeInput.value = res.code;
      renderCustomerVoucherBox();
      showToast(`Voucher ${res.code} dipasang (-${formatRp(res.discountAmount)})!`, "success");
    });
  }
  if (btnClearVoucherCode) {
    btnClearVoucherCode.addEventListener("click", () => {
      appliedVoucherCode = "";
      if (voucherCodeInput) voucherCodeInput.value = "";
      renderCustomerVoucherBox();
      showToast("Voucher dilepas.", "info");
    });
  }

  function renderProfileActivityLogSection() {
    if (!activeAccount) return;
    const logListEl = document.getElementById("profActivityLogList");
    const logCountEl = document.getElementById("profActivityLogCount");
    const logs = Array.isArray(activeAccount.activityLog) ? activeAccount.activityLog.slice(0, 15) : [];
    if (logCountEl) logCountEl.innerText = String(logs.length);
    if (logListEl) {
      if (logs.length === 0) {
        logListEl.innerHTML = `<div class="p-4 rounded-xl bg-slate-900/60 border border-slate-800 text-center text-slate-400">Belum ada catatan aktivitas keamanan akun.</div>`;
      } else {
        logListEl.innerHTML = logs.map(item => {
          const ts = item.timestamp
            ? new Date(item.timestamp).toLocaleString("id-ID", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
            : "-";
          const actorBadge = item.actor === "Admin"
            ? "bg-purple-950 text-purple-300 border-purple-500/40"
            : item.actor === "Sistem"
              ? "bg-amber-950 text-amber-300 border-amber-500/40"
              : "bg-cyan-950 text-cyan-300 border-cyan-500/40";
          return `
            <div class="p-3 rounded-xl bg-slate-900/75 border border-slate-800/90 flex flex-col xs:flex-row xs:items-center justify-between gap-2">
              <div class="min-w-0 space-y-0.5">
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="font-bold text-white">${escapeHtml(item.label || item.action || "Aktivitas")}</span>
                  <span class="px-1.5 py-0.5 rounded border text-[9px] font-bold uppercase ${actorBadge}">${escapeHtml(item.actor || "Akun")}</span>
                </div>
                ${item.detail ? `<div class="text-[11px] text-slate-300 break-words">${escapeHtml(item.detail)}</div>` : ""}
              </div>
              <div class="text-[10px] font-mono text-slate-400 shrink-0">${escapeHtml(ts)}</div>
            </div>
          `;
        }).join("");
      }
    }
  }

  function escapeHtml(str) {
    return String(str ?? "").replace(/[&<>"']/g, s => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[s]));
  }

  function formatCountdownMs(ms) {
    const safeSec = Math.max(0, Math.floor(ms / 1000));
    const m = Math.floor(safeSec / 60);
    const s = safeSec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function syncCustomerCsViewportHeight() {
    if (!csChatBoxContainer || !isCsFullscreen) return;
    if (window.visualViewport) {
      csChatBoxContainer.style.height = `${window.visualViewport.height}px`;
    } else {
      csChatBoxContainer.style.height = "";
    }
  }

  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", () => {
      if (isCsFullscreen) {
        syncCustomerCsViewportHeight();
        if (csCustomerMessagesList) csCustomerMessagesList.scrollTop = csCustomerMessagesList.scrollHeight;
      }
    });
  }

  function setCustomerCsFullscreen(nextState) {
    isCsFullscreen = Boolean(nextState);
    if (!csChatBoxContainer) return;
    if (isCsFullscreen) {
      csChatBoxContainer.className = "fixed inset-0 z-50 flex flex-col h-[100dvh] w-full max-w-full min-w-0 bg-[#0b141a] overflow-hidden";
      btnCloseCsFullscreen?.classList.remove("hidden");
      if (btnToggleCsFullscreen) btnToggleCsFullscreen.innerHTML = `<i class="fa-solid fa-compress text-xs"></i>`;
      document.body.style.overflow = "hidden";
      syncCustomerCsViewportHeight();
    } else {
      csChatBoxContainer.className = "flex flex-col w-full max-w-full min-w-0 h-[min(74dvh,640px)] min-h-[400px] rounded-2xl border border-emerald-500/35 bg-[#0b141a] shadow-[0_0_35px_rgba(16,185,129,0.14)] overflow-hidden";
      csChatBoxContainer.style.height = "";
      btnCloseCsFullscreen?.classList.add("hidden");
      if (btnToggleCsFullscreen) btnToggleCsFullscreen.innerHTML = `<i class="fa-solid fa-expand text-xs"></i>`;
      document.body.style.overflow = "";
    }
    setTimeout(() => {
      if (csCustomerMessagesList) csCustomerMessagesList.scrollTop = csCustomerMessagesList.scrollHeight;
    }, 60);
  }

  if (btnToggleCsFullscreen) {
    btnToggleCsFullscreen.addEventListener("click", () => setCustomerCsFullscreen(!isCsFullscreen));
  }
  if (btnCloseCsFullscreen) {
    btnCloseCsFullscreen.addEventListener("click", () => setCustomerCsFullscreen(false));
  }

  function setCustomerReplyPreview(msgObj) {
    customerReplyTarget = msgObj ? {
      id: msgObj.id || "",
      sender: msgObj.sender || "",
      senderName: msgObj.senderName || (msgObj.sender === "admin" ? "Customer Service" : "Anda"),
      text: msgObj.text || ""
    } : null;
    if (!csCustomerReplyBar) return;
    if (!customerReplyTarget) {
      csCustomerReplyBar.classList.add("hidden");
      return;
    }
    if (csCustomerReplySender) csCustomerReplySender.innerText = customerReplyTarget.senderName;
    if (csCustomerReplyText) csCustomerReplyText.innerText = customerReplyTarget.text;
    csCustomerReplyBar.classList.remove("hidden");
    csCustomerInput?.focus();
  }

  if (btnCancelCustomerReply) {
    btnCancelCustomerReply.addEventListener("click", () => setCustomerReplyPreview(null));
  }

  function onCustomerCsTabOpened() {
    if (currentCsChatData && Number(currentCsChatData.unreadByCustomer || 0) > 0 && activeAccount?.ticketId) {
      markCsChatRead(activeAccount.ticketId, "customer");
    }
    if (csCustomerMessagesList) {
      setTimeout(() => {
        csCustomerMessagesList.scrollTop = csCustomerMessagesList.scrollHeight;
      }, 60);
    }
  }

  function updateCustomerCsHeaderTimers() {
    if (!currentCsChatData) {
      if (csCountdownBadge) csCountdownBadge.classList.add("hidden");
      if (btnCustomerEndCsChat) btnCustomerEndCsChat.classList.add("hidden");
      if (csHeaderStatusSub) {
        csHeaderStatusSub.innerHTML = `<span class="inline-block w-1.5 h-1.5 rounded-full bg-emerald-400"></span><span>Online • Siap membantu Anda</span>`;
      }
      return;
    }

    if (btnCustomerEndCsChat) btnCustomerEndCsChat.classList.remove("hidden");
    const lastMs = Number(currentCsChatData.lastMessageAtMs || 0);
    const lastSender = String(currentCsChatData.lastMessageSender || "").toLowerCase();
    const nowMs = Date.now();
    const elapsedMs = Math.max(0, nowMs - lastMs);

    if (lastSender === "admin" && lastMs > 0) {
      const remMs = Math.max(0, CS_FIVE_MINUTE_MS - elapsedMs);
      if (csCountdownBadge) {
        csCountdownBadge.innerText = `Sisa ${formatCountdownMs(remMs)}`;
        csCountdownBadge.className = `px-2.5 py-1 rounded-full font-mono text-[10px] font-bold whitespace-nowrap ${
          remMs <= 60000
            ? "bg-rose-950/90 border border-rose-500/60 text-rose-300 animate-pulse"
            : "bg-amber-950/90 border border-amber-500/50 text-amber-300"
        }`;
      }
      if (csHeaderStatusSub) {
        csHeaderStatusSub.innerHTML = `<span class="inline-block w-1.5 h-1.5 rounded-full bg-amber-400"></span><span>Menunggu balasan Anda • Auto-tutup dalam ${formatCountdownMs(remMs)}</span>`;
      }
      if ((elapsedMs >= CS_TWO_MINUTE_MS && currentCsChatData.twoMinReminderSentForTurn !== currentCsChatData.turnId) || elapsedMs >= CS_FIVE_MINUTE_MS) {
        if (nowMs - lastCustomerWatchdogPingAt > 15000) {
          lastCustomerWatchdogPingAt = nowMs;
          triggerCsWatchdog().then(() => refreshCustomerCsFallbackSnapshot());
        }
      }
    } else {
      if (csCountdownBadge) csCountdownBadge.classList.add("hidden");
      if (csHeaderStatusSub) {
        csHeaderStatusSub.innerHTML = `<span class="inline-block w-1.5 h-1.5 rounded-full bg-emerald-400"></span><span>Pesan terkirim • Tim CS segera membalas</span>`;
      }
      if (elapsedMs >= CS_TWO_MINUTE_MS && currentCsChatData.twoMinReminderSentForTurn !== currentCsChatData.turnId) {
        if (nowMs - lastCustomerWatchdogPingAt > 15000) {
          lastCustomerWatchdogPingAt = nowMs;
          triggerCsWatchdog().then(() => refreshCustomerCsFallbackSnapshot());
        }
      }
    }
  }

  async function refreshCustomerCsFallbackSnapshot() {
    if (!csBoundTicketId) return;
    const fresh = await getCustomerCsChatSnapshot(csBoundTicketId);
    applyCustomerCsSnapshot(fresh);
  }

  function applyCustomerCsSnapshot(chatObj) {
    const hadPrev = Boolean(currentCsChatData && Array.isArray(currentCsChatData.messages) && currentCsChatData.messages.length > 0);
    if (!chatObj) {
      if (hadPrev) {
        csSessionEndedBannerShown = true;
        setCustomerReplyPreview(null);
      }
      currentCsChatData = null;
    } else {
      csSessionEndedBannerShown = false;
      currentCsChatData = chatObj;
    }

    const unread = Number(currentCsChatData?.unreadByCustomer || 0);
    if (tabCsUnreadBadge) {
      tabCsUnreadBadge.innerText = String(unread);
      tabCsUnreadBadge.classList.toggle("hidden", unread <= 0);
    }

    if (panelCustomerService && !panelCustomerService.classList.contains("hidden") && unread > 0 && csBoundTicketId) {
      markCsChatRead(csBoundTicketId, "customer");
    }

    renderCustomerCsMessages();
    updateCustomerCsHeaderTimers();
  }

  function renderCustomerCsMessages() {
    if (!csCustomerMessagesList) return;
    const messages = Array.isArray(currentCsChatData?.messages) ? currentCsChatData.messages : [];
    if (messages.length === 0) {
      csCustomerMessagesList.innerHTML = `
        <div class="max-w-md mx-auto my-4 space-y-3">
          ${csSessionEndedBannerShown ? `
            <div class="p-3.5 rounded-2xl bg-cyan-950/75 border border-cyan-500/45 text-xs text-cyan-100 leading-relaxed text-center shadow">
              <div class="font-extrabold text-cyan-300 mb-1"><i class="fa-solid fa-envelope-circle-check mr-1"></i> Sesi Percakapan Diakhiri</div>
              Percakapan sebelumnya telah berakhir, riwayat chat dihapus permanen dari sistem, dan transkrip lengkap sudah dikirim ke email Anda.
            </div>
          ` : ""}
          <div class="p-4 sm:p-5 rounded-2xl bg-[#182229] border border-emerald-500/30 text-center space-y-2.5 shadow-lg">
            <div class="w-12 h-12 mx-auto rounded-full bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300 text-xl">
              <i class="fa-solid fa-comments"></i>
            </div>
            <h4 class="text-sm font-black text-white">Customer Service Ashtatic</h4>
            <p class="text-xs text-slate-300 leading-relaxed">
              Ada pertanyaan tagihan, WiFi, atau kendala layanan? Kirim pesan langsung di sini seperti WhatsApp. Setiap pesan baru langsung diberitahukan ke email Customer Service kami.
            </p>
            <div class="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800 text-[11px] text-slate-400 text-left space-y-1">
              <div><i class="fa-solid fa-reply text-emerald-400 mr-1.5"></i> Klik tombol <strong>Balas</strong> di gelembung chat untuk membalas pesan tertentu.</div>
              <div><i class="fa-solid fa-bell text-amber-400 mr-1.5"></i> Pengingat email otomatis terkirim bila <strong>2 menit</strong> belum dibalas.</div>
              <div><i class="fa-solid fa-clock text-rose-400 mr-1.5"></i> Bila pelanggan tidak membalas selama <strong>5 menit</strong>, sesi otomatis berakhir &amp; transkrip dikirim ke email Anda.</div>
            </div>
          </div>
        </div>
      `;
      return;
    }

    const html = messages.map((m) => {
      const isMe = String(m.sender || "").toLowerCase() !== "admin";
      const timeText = m.createdAtIso
        ? new Date(m.createdAtIso).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })
        : "";
      const quoteBlock = m.replyTo && m.replyTo.text
        ? `<div class="mb-1.5 px-2.5 py-1.5 rounded-lg bg-black/25 border-l-4 ${isMe ? "border-emerald-300" : "border-cyan-400"} text-[11px] min-w-0">
             <div class="font-bold ${isMe ? "text-emerald-200" : "text-cyan-300"} truncate">${escapeHtml(m.replyTo.senderName || "Pesan")}</div>
             <div class="text-slate-200/90 line-clamp-2 break-words [overflow-wrap:anywhere]">${escapeHtml(m.replyTo.text)}</div>
           </div>`
        : "";

      return `
        <div class="flex min-w-0 ${isMe ? "justify-end" : "justify-start"} group">
          <div class="max-w-[88%] sm:max-w-[75%] min-w-0 rounded-2xl px-3.5 py-2.5 shadow ${
            isMe
              ? "bg-[#005c4b] text-white rounded-tr-sm border border-emerald-400/20"
              : "bg-[#202c33] text-slate-100 rounded-tl-sm border border-slate-700/70"
          }">
            <div class="flex items-center justify-between gap-3 mb-1">
              <span class="text-[10px] font-bold truncate ${isMe ? "text-emerald-200" : "text-cyan-300"}">
                ${isMe ? "Anda" : "Admin CS Ashtatic"}
              </span>
              <button type="button" data-cs-reply-id="${escapeHtml(m.id || "")}" class="text-[10px] font-semibold text-slate-300/80 hover:text-white px-1.5 py-0.5 rounded bg-black/15 flex items-center gap-1 shrink-0 touch-manipulation transition" title="Balas pesan ini">
                <i class="fa-solid fa-reply text-[9px]"></i> Balas
              </button>
            </div>
            ${quoteBlock}
            <div class="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">${escapeHtml(m.text || "")}</div>
            <div class="mt-1 text-right text-[10px] text-slate-300/75 font-mono">
              ${escapeHtml(timeText)} ${isMe ? `<i class="fa-solid fa-check-double text-cyan-300 ml-0.5"></i>` : ""}
            </div>
          </div>
        </div>
      `;
    }).join("");

    csCustomerMessagesList.innerHTML = html;
    csCustomerMessagesList.querySelectorAll("[data-cs-reply-id]").forEach(btn => {
      btn.addEventListener("click", () => {
        const targetId = btn.getAttribute("data-cs-reply-id");
        const found = messages.find(x => String(x.id) === String(targetId));
        if (found) {
          setCustomerReplyPreview({
            ...found,
            senderName: found.sender === "admin" ? "Admin CS Ashtatic" : "Anda"
          });
        }
      });
    });

    csCustomerMessagesList.scrollTop = csCustomerMessagesList.scrollHeight;
  }

  function bindCustomerCsLiveChat(ticketId) {
    const cleanTicket = String(ticketId || "").trim().toUpperCase();
    if (!cleanTicket) return;
    if (csBoundTicketId === cleanTicket && unsubCsChat) return;

    stopCustomerCsLiveChat();
    csBoundTicketId = cleanTicket;
    unsubCsChat = subscribeCustomerCsChat(cleanTicket, (docData) => {
      applyCustomerCsSnapshot(docData);
    });
    refreshCustomerCsFallbackSnapshot();
    csTickInterval = setInterval(updateCustomerCsHeaderTimers, 1000);
  }

  function stopCustomerCsLiveChat() {
    if (typeof unsubCsChat === "function") {
      try { unsubCsChat(); } catch {}
    }
    unsubCsChat = null;
    csBoundTicketId = "";
    currentCsChatData = null;
    customerReplyTarget = null;
    if (csTickInterval) {
      clearInterval(csTickInterval);
      csTickInterval = null;
    }
    if (isCsFullscreen) setCustomerCsFullscreen(false);
  }

  const autoResizeCustomerInput = () => {
    if (!csCustomerInput) return;
    csCustomerInput.style.height = "auto";
    csCustomerInput.style.height = `${Math.min(csCustomerInput.scrollHeight, 112)}px`;
  };

  if (csCustomerInput) {
    csCustomerInput.addEventListener("input", autoResizeCustomerInput);
    csCustomerInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        csCustomerForm?.requestSubmit();
      }
    });
  }

  if (csCustomerForm) {
    csCustomerForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!activeAccount || !activeAccount.ticketId) return;
      const text = String(csCustomerInput?.value || "").trim();
      if (!text) return;

      const replySnapshot = customerReplyTarget ? { ...customerReplyTarget } : null;
      if (csCustomerInput) {
        csCustomerInput.value = "";
        csCustomerInput.style.height = "auto";
      }
      setCustomerReplyPreview(null);
      if (btnCustomerSendCs) btnCustomerSendCs.disabled = true;

      try {
        const res = await sendCsChatMessage({
          ticketId: activeAccount.ticketId,
          subscriptionId: activeAccount.subscriptionId || activeAccount.ticketId,
          customerName: activeAccount.fullName || "Pelanggan",
          customerPhone: activeAccount.phone || "-",
          customerEmail: activeAccount.email || "",
          packageName: activeAccount.packageName || "-",
          sender: "customer",
          senderName: activeAccount.fullName || "Pelanggan",
          text,
          replyTo: replySnapshot,
          existingChat: currentCsChatData
        });
        if (res?.success && res.data) {
          applyCustomerCsSnapshot(res.data);
        } else {
          if (csCustomerInput) {
            csCustomerInput.value = text;
            autoResizeCustomerInput();
          }
          showToast("Gagal mengirim pesan CS. Coba lagi.", "error");
        }
      } finally {
        if (btnCustomerSendCs) btnCustomerSendCs.disabled = false;
        csCustomerInput?.focus();
      }
    });
  }

  if (btnCustomerEndCsChat) {
    btnCustomerEndCsChat.addEventListener("click", async () => {
      if (!activeAccount?.ticketId || !currentCsChatData) return;
      if (!window.confirm("Akhiri percakapan Customer Service? Transkrip lengkap akan dikirim ke email Anda dan riwayat chat akan dihapus permanen.")) {
        return;
      }
      btnCustomerEndCsChat.disabled = true;
      const snap = { ...currentCsChatData };
      const res = await endCsConversation({
        ticketId: activeAccount.ticketId,
        endedBy: "customer",
        chatSnapshot: snap
      });
      btnCustomerEndCsChat.disabled = false;
      if (res?.success) {
        csSessionEndedBannerShown = true;
        applyCustomerCsSnapshot(null);
        showToast("Percakapan diakhiri & transkrip dikirim ke email.", "success", 4000);
      } else {
        showToast("Gagal mengakhiri percakapan.", "error");
      }
    });
  }
});
