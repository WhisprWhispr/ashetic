// Ashtatic Internet Solution - WiFi Manager & Real-Time Connected Devices Script
import {
  getWifiDevicesBySubscription,
  updateWifiCredentials,
  saveWifiDevices,
  calculateSubscriptionDuration,
  subscribeCustomerRecord,
  fetchLiveNetworkDevices,
  mergeLiveWithSavedDevices,
  isCloudWifiSyncFresh,
  runNetworkSpeedTest,
  mountNetworkStatusBanner,
  renderWifiQrToElement,
  downloadWifiQrCardPng
} from "./firebase-config.js";
import { showToast } from "./toast.js";

document.addEventListener("DOMContentLoaded", () => {
  mountNetworkStatusBanner("globalNetworkStatusBanner");
  const formSearch = document.getElementById("wifiSearchForm");
  const inputSearch = document.getElementById("inputSubscriptionId");
  const loading = document.getElementById("wifiLoading");
  const notFound = document.getElementById("wifiNotFound");
  const resultContainer = document.getElementById("wifiResultContainer");

  // State
  let currentRecord = null;
  let liveDevicesCache = [];
  let isLiveScanSupported = false;
  let unsubscribeRealtime = null;
  let liveScanInterval = null;
  let isPasswordHidden = true;
  let isEditPasswordHidden = true;

  // Cek parameter URL (e.g. /wifi-manager?subId=ASH-SUB-2611-2275 atau ?ticket=ASH-2611-2275)
  const urlParams = new URLSearchParams(window.location.search);
  const paramQuery = urlParams.get("subId") || urlParams.get("ticket") || urlParams.get("id");
  if (paramQuery && inputSearch) {
    inputSearch.value = paramQuery;
    executeWifiSearch(paramQuery);
  }

  // Handle Submit Form Pencarian ID Langganan
  if (formSearch) {
    formSearch.addEventListener("submit", (e) => {
      e.preventDefault();
      const query = inputSearch.value.trim();
      if (!query) {
        showToast("Masukkan ID Langganan atau Nomor Tiket Anda.", "warning");
        return;
      }
      executeWifiSearch(query);
    });
  }

  // Fungsi Eksekusi Pencarian
  async function executeWifiSearch(query) {
    if (loading) loading.classList.remove("hidden");
    if (notFound) notFound.classList.add("hidden");
    if (resultContainer) resultContainer.classList.add("hidden");

    try {
      const res = await getWifiDevicesBySubscription(query);

      if (loading) loading.classList.add("hidden");

      if (res.success && res.registration) {
        currentRecord = res.registration;
        showToast("Data WiFi & Router berhasil terhubung!", "success");
        renderWifiDetails(currentRecord);
        startRealtimeMonitoring(currentRecord.ticketId);
      } else {
        showToast(res.message || "ID Langganan tidak ditemukan.", "error");
        if (notFound) {
          notFound.classList.remove("hidden");
          const msgEl = document.getElementById("wifiNotFoundMsg");
          if (msgEl) msgEl.innerText = res.message || "ID Langganan tidak ditemukan di sistem kami. Pastikan nomor tiket sudah sesuai.";
        }
      }
    } catch (err) {
      console.error("WiFi Search error:", err);
      if (loading) loading.classList.add("hidden");
      showToast("Terjadi kendala saat menghubungkan ke router.", "error");
    }
  }

  // Render Seluruh Informasi WiFi & Perangkat
  function renderWifiDetails(data) {
    if (!resultContainer) return;

    const subId = data.subscriptionId || `ASH-SUB-${(data.ticketId || '').replace(/[^0-9]/g, '')}`;
    
    // Header & Identitas
    const elName = document.getElementById("dispCustomerName");
    const elSub = document.getElementById("dispSubId");
    const elDur = document.getElementById("dispDuration");
    if (elName) elName.innerText = data.fullName || "Pelanggan Wifi AirPro";
    if (elSub) elSub.innerText = subId;
    if (elDur) {
      const dur = calculateSubscriptionDuration(data, data.ticketId);
      elDur.innerText = dur.isActive ? dur.label : "Belum Aktif";
    }

    // WiFi Info Box
    const elSSID = document.getElementById("currWifiSSID");
    const elPass = document.getElementById("currWifiPass");
    const elPkg = document.getElementById("currPackage");

    const activeSSID = data.wifiSSID || "Ashtatic-AirPro";
    const activePass = data.wifiPassword || "ashtatic2026";

    if (elSSID) elSSID.innerText = activeSSID;
    if (elPass) elPass.innerText = isPasswordHidden ? "••••••••" : activePass;
    if (elPkg) elPkg.innerText = `${data.packageName || 'Paket AirPro'} (${data.packageSpeed || '150 Mbps'})`;

    renderWifiQrToElement(document.getElementById("wifiQrContainer"), activeSSID, activePass, 108);

    // Form Update Default Values
    const inputSSID = document.getElementById("editWifiSSID");
    const inputPass = document.getElementById("editWifiPassword");
    if (inputSSID) inputSSID.value = activeSSID;
    if (inputPass) inputPass.value = activePass;

    // Gabungkan data perangkat tersimpan dengan hasil scan jaringan real-time (hanya perangkat live jika scanner/cloud sync aktif)
    const combinedDevices = mergeLiveWithSavedDevices(liveDevicesCache, data.wifiDevices || [], isLiveScanSupported, data);
    renderConnectedDevices(combinedDevices);

    // Tampilkan Hasil
    resultContainer.classList.remove("hidden");
    resultContainer.scrollIntoView({ behavior: "smooth" });
  }

  function stopRealtimeMonitoring() {
    if (typeof unsubscribeRealtime === "function") {
      unsubscribeRealtime();
      unsubscribeRealtime = null;
    }
    if (liveScanInterval) {
      clearInterval(liveScanInterval);
      liveScanInterval = null;
    }
  }

  function startRealtimeMonitoring(ticketId) {
    stopRealtimeMonitoring();

    // 1. Listener Real-Time Database (langsung update jika ada perubahan perangkat/blokir/SSID)
    unsubscribeRealtime = subscribeCustomerRecord(ticketId, (updatedData) => {
      if (!currentRecord) return;
      currentRecord = { ...currentRecord, ...updatedData };
      const combined = mergeLiveWithSavedDevices(liveDevicesCache, currentRecord.wifiDevices || [], isLiveScanSupported, currentRecord);
      renderConnectedDevices(combined);
    });

    // 2. Pemindaian Real-Time Jaringan Lokal WiFi (setiap 5 detik)
    runLiveNetworkScan(true);
    liveScanInterval = setInterval(() => {
      runLiveNetworkScan(false);
    }, 5000);
  }

  async function runLiveNetworkScan(forceRefresh = false) {
    if (!currentRecord) return;
    const scanRes = await fetchLiveNetworkDevices(forceRefresh);
    const liveBadge = document.getElementById("liveScanBadge");
    const liveSub = document.getElementById("liveScanSubtitle");

    if (scanRes.supported) {
      isLiveScanSupported = true;
      liveDevicesCache = scanRes.devices || [];

      if (liveBadge) liveBadge.classList.remove("hidden");
      if (liveSub) {
        const timeStr = scanRes.scannedAt
          ? new Date(scanRes.scannedAt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" })
          : "";
        const routerText = scanRes.gateway ? ` • Router: ${scanRes.gateway.ip}` : "";
        liveSub.innerText = `Live Scan Real-Time (${scanRes.subnet || "LAN"}${routerText}) • Update ${timeStr}`;
      }

      const combined = mergeLiveWithSavedDevices(liveDevicesCache, currentRecord.wifiDevices || [], true, currentRecord);
      renderConnectedDevices(combined);
    } else {
      isLiveScanSupported = false;
      const cloudFresh = isCloudWifiSyncFresh(currentRecord);
      if (liveBadge) liveBadge.classList.toggle("hidden", !cloudFresh);
      if (liveSub) {
        if (cloudFresh) {
          const syncTs = currentRecord.wifiSyncUpdatedAt || currentRecord.wifiSyncedAt;
          const timeStr = syncTs ? new Date(syncTs).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "";
          liveSub.innerText = `Live Cloud Sync PC/Router (${currentRecord.wifiSubnet || "LAN"}) • Update ${timeStr}`;
        } else {
          liveSub.innerText = "Mode Cloud — Scanner WiFi Real-Time Lokal Sedang Offline.";
        }
      }
      const combined = mergeLiveWithSavedDevices([], currentRecord.wifiDevices || [], false, currentRecord);
      renderConnectedDevices(combined);
    }
  }

  let displayedDevices = [];

  // Render List Perangkat Terhubung (HANYA DATA NYATA, TANPA TIPUAN/MOCK)
  function renderConnectedDevices(devices) {
    const listContainer = document.getElementById("devicesListContainer");
    const emptyState = document.getElementById("devicesEmptyState");
    const badgeCount = document.getElementById("badgeDeviceCount");

    if (!listContainer) return;

    displayedDevices = Array.isArray(devices) ? devices : [];
    const count = displayedDevices.length;
    if (badgeCount) badgeCount.innerText = `${count} Perangkat Terhubung`;

    if (count === 0) {
      listContainer.innerHTML = "";
      if (emptyState) emptyState.classList.remove("hidden");
      return;
    }

    if (emptyState) emptyState.classList.add("hidden");

    let html = "";
    displayedDevices.forEach((dev, idx) => {
      const isBlocked = (dev.status === "Diblokir" || dev.blocked === true);
      const iconClass = getDeviceIcon(dev.type || "smartphone");
      const statusBadge = isBlocked
        ? `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-red-950/80 text-red-300 border border-red-500/50"><i class="fa-solid fa-ban text-[9px]"></i> Diblokir</span>`
        : `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-950/80 text-emerald-300 border border-emerald-500/50"><i class="fa-solid fa-circle text-[7px] text-emerald-400 animate-pulse"></i> ${dev.isOfflineSaved ? "Tersimpan (Offline)" : "Aktif Terhubung"}</span>`;

      const tagBadges = [
        dev.isCurrentDevice ? `<span class="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-400/50 text-[10px] font-bold">Perangkat Anda Ini</span>` : "",
        dev.isGateway ? `<span class="px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-400/50 text-[10px] font-bold">Router Utama</span>` : "",
        dev.isLiveDetected ? `<span class="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/40 text-[10px] font-mono">Live ARP</span>` : ""
      ].filter(Boolean).join(" ");

      const lastSeenStr = dev.lastSeen
        ? new Date(dev.lastSeen).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" })
        : "";

      html += `
        <div class="p-3.5 sm:p-4 rounded-xl sm:rounded-2xl bg-slate-950/80 border ${isBlocked ? 'border-red-500/40 bg-red-950/10' : 'border-slate-800'} flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition hover:border-cyan-500/40">
          <div class="flex items-start sm:items-center gap-3">
            <div class="w-10 h-10 rounded-xl ${isBlocked ? 'bg-red-500/20 text-red-400 border border-red-500/40' : 'bg-cyan-500/20 text-cyan-400 border border-cyan-400/40'} flex items-center justify-center text-lg shrink-0">
              <i class="${iconClass}"></i>
            </div>
            <div class="space-y-1">
              <div class="flex items-center gap-2 flex-wrap">
                <h4 class="font-bold text-white text-xs sm:text-sm">${escapeHtml(dev.name || 'Perangkat Terdeteksi')}</h4>
                ${statusBadge}
                ${tagBadges}
              </div>
              <div class="text-[11px] sm:text-xs text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono">
                <span>IP: <strong class="text-slate-200">${escapeHtml(dev.ip || '-')}</strong></span>
                <span class="text-slate-600">•</span>
                <span>MAC: <strong class="text-slate-200">${escapeHtml(dev.mac || '-')}</strong></span>
                ${dev.frequency ? `<span class="text-slate-600">•</span><span class="text-cyan-400 font-semibold">${escapeHtml(dev.frequency)}</span>` : ''}
                ${lastSeenStr ? `<span class="text-slate-600">•</span><span class="text-emerald-400 font-semibold"><i class="fa-regular fa-clock mr-1"></i>${lastSeenStr}</span>` : ''}
              </div>
            </div>
          </div>

          <div class="flex items-center gap-2 self-end sm:self-auto shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-800/80 w-full sm:w-auto justify-end">
            ${dev.isGateway ? `<span class="text-[11px] text-slate-500 font-mono px-2">Gateway</span>` : `
            <button type="button" class="btn-toggle-block w-full sm:w-auto px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 ${isBlocked ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-900/60' : 'bg-red-950/70 text-red-300 border border-red-500/40 hover:bg-red-900/60'}" data-index="${idx}" data-id="${dev.id || idx}">
              <i class="${isBlocked ? 'fa-solid fa-check' : 'fa-solid fa-ban'}"></i>
              <span>${isBlocked ? 'Buka Blokir' : 'Blokir / Putuskan'}</span>
            </button>`}
          </div>
        </div>
      `;
    });

    listContainer.innerHTML = html;

    // Attach Event Listener ke Tombol Blokir / Buka Blokir
    document.querySelectorAll(".btn-toggle-block").forEach(btn => {
      btn.addEventListener("click", handleToggleBlockDevice);
    });
  }

  // Handle Toggle Blokir Perangkat
  async function handleToggleBlockDevice(e) {
    if (!currentRecord) return;
    const btn = e.currentTarget;
    const idx = parseInt(btn.getAttribute("data-index"), 10);
    const dev = displayedDevices[idx];

    if (!dev) return;

    const willBlock = (dev.status !== "Diblokir" && dev.blocked !== true);
    const confirmMsg = willBlock
      ? `Apakah Anda yakin ingin memblokir perangkat "${dev.name}" (${dev.mac}) dari jaringan WiFi Anda?`
      : `Buka blokir untuk perangkat "${dev.name}" agar dapat mengakses internet kembali?`;

    if (!confirm(confirmMsg)) return;

    dev.status = willBlock ? "Diblokir" : "Aktif";
    dev.blocked = willBlock;
    showToast(`Memperbarui status perangkat "${dev.name}"...`, "info", 1500);

    try {
      const updatedList = displayedDevices.map(d => ({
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

      const saveRes = await saveWifiDevices(currentRecord.ticketId, updatedList);
      if (saveRes.success) {
        currentRecord.wifiDevices = updatedList;
        showToast(`Perangkat "${dev.name}" berhasil ${willBlock ? 'diblokir' : 'diaktifkan kembali'}!`, "success");
        renderConnectedDevices(mergeLiveWithSavedDevices(liveDevicesCache, updatedList, isLiveScanSupported, currentRecord));
      } else {
        showToast("Gagal memperbarui status perangkat di server.", "error");
      }
    } catch (err) {
      console.error("Gagal toggle blokir:", err);
      showToast("Terjadi kendala saat mengubah status perangkat.", "error");
    }
  }

  // Speed Test Mini & Ping Monitor Real-Time
  const btnRunWifiSpeedTest = document.getElementById("btnRunWifiSpeedTest");
  if (btnRunWifiSpeedTest) {
    btnRunWifiSpeedTest.addEventListener("click", async () => {
      const orig = btnRunWifiSpeedTest.innerHTML;
      const pingEl = document.getElementById("wifiSpeedPingVal");
      const jitterEl = document.getElementById("wifiSpeedJitterVal");
      const dlEl = document.getElementById("wifiSpeedDownloadVal");
      const statusEl = document.getElementById("wifiSpeedStatusText");
      const barEl = document.getElementById("wifiSpeedProgressBar");

      btnRunWifiSpeedTest.disabled = true;
      btnRunWifiSpeedTest.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Mengukur...`;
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
        showToast(`Tes selesai: ${res.downloadMbps} Mbps (Ping ${res.pingMs} ms)`, "success");
      } finally {
        btnRunWifiSpeedTest.disabled = false;
        btnRunWifiSpeedTest.innerHTML = orig;
      }
    });
  }

  // Form Submit Ganti Nama WiFi & Password
  const formUpdateWifi = document.getElementById("formUpdateWifi");
  if (formUpdateWifi) {
    formUpdateWifi.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!currentRecord) return;

      const newSSID = document.getElementById("editWifiSSID").value.trim();
      const newPass = document.getElementById("editWifiPassword").value;

      if (newSSID.length < 3) {
        showToast("Nama WiFi (SSID) minimal harus 3 karakter.", "warning");
        return;
      }
      if (newPass.length < 8) {
        showToast("Kata sandi WiFi minimal harus 8 karakter.", "warning");
        return;
      }

      const btnSubmit = document.getElementById("btnSubmitChangeWifi");
      const origText = btnSubmit.innerHTML;
      btnSubmit.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-1.5"></i> Menyimpan...`;
      btnSubmit.disabled = true;

      try {
        showToast("Memperbarui Nama WiFi & Kata Sandi ke Router AirPro...", "info", 2500);

        const subId = currentRecord.subscriptionId || currentRecord.ticketId;
        const res = await updateWifiCredentials(subId, newSSID, newPass);

        if (res.success) {
          currentRecord.wifiSSID = newSSID;
          currentRecord.wifiPassword = newPass;

          // Update UI
          const elSSID = document.getElementById("currWifiSSID");
          const elPass = document.getElementById("currWifiPass");
          if (elSSID) elSSID.innerText = newSSID;
          if (elPass) elPass.innerText = isPasswordHidden ? "••••••••" : newPass;
          renderWifiQrToElement(document.getElementById("wifiQrContainer"), newSSID, newPass, 108);

          showToast("Nama WiFi & Kata Sandi berhasil diperbarui!", "success");
        } else {
          showToast("Gagal memperbarui WiFi. Silakan coba kembali.", "error");
        }
      } catch (err) {
        console.error("Update credentials error:", err);
        showToast("Terjadi kesalahan saat menyimpan pengaturan WiFi.", "error");
      } finally {
        btnSubmit.innerHTML = origText;
        btnSubmit.disabled = false;
      }
    });
  }

  // Tombol Refresh / Scan Live Perangkat
  const btnRefresh = document.getElementById("btnRefreshDevices");
  if (btnRefresh) {
    btnRefresh.addEventListener("click", async () => {
      if (!currentRecord) return;
      const orig = btnRefresh.innerHTML;
      btnRefresh.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Scanning...`;
      btnRefresh.disabled = true;
      await runLiveNetworkScan(true);
      btnRefresh.innerHTML = orig;
      btnRefresh.disabled = false;
      showToast("Pemindaian perangkat real-time selesai!", "success");
    });
  }

  // Toggle Password Visibility di Info Box
  const btnToggleShowPass = document.getElementById("btnToggleShowPass");
  if (btnToggleShowPass) {
    btnToggleShowPass.addEventListener("click", () => {
      if (!currentRecord) return;
      isPasswordHidden = !isPasswordHidden;
      const elPass = document.getElementById("currWifiPass");
      if (elPass) elPass.innerText = isPasswordHidden ? "••••••••" : (currentRecord.wifiPassword || "ashtatic2026");
      btnToggleShowPass.innerHTML = isPasswordHidden ? `<i class="fa-regular fa-eye"></i>` : `<i class="fa-regular fa-eye-slash text-amber-400"></i>`;
    });
  }

  // Toggle Password Visibility di Form Edit
  const btnToggleEditPass = document.getElementById("btnToggleEditPass");
  if (btnToggleEditPass) {
    btnToggleEditPass.addEventListener("click", () => {
      const input = document.getElementById("editWifiPassword");
      if (!input) return;
      isEditPasswordHidden = !isEditPasswordHidden;
      input.type = isEditPasswordHidden ? "password" : "text";
      btnToggleEditPass.innerHTML = isEditPasswordHidden ? `<i class="fa-regular fa-eye"></i>` : `<i class="fa-regular fa-eye-slash text-amber-400"></i>`;
    });
  }

  // Copy SSID & Password
  const btnCopySSID = document.getElementById("btnCopyCurrSSID");
  if (btnCopySSID) {
    btnCopySSID.addEventListener("click", () => {
      if (!currentRecord) return;
      navigator.clipboard.writeText(currentRecord.wifiSSID || "Ashtatic-AirPro");
      showToast("Nama WiFi (SSID) berhasil disalin!", "success");
    });
  }

  const btnCopyPass = document.getElementById("btnCopyCurrPass");
  if (btnCopyPass) {
    btnCopyPass.addEventListener("click", () => {
      if (!currentRecord) return;
      navigator.clipboard.writeText(currentRecord.wifiPassword || "ashtatic2026");
      showToast("Kata Sandi WiFi berhasil disalin!", "success");
    });
  }

  const btnDownloadWifiQr = document.getElementById("btnWifiDownloadQr");
  if (btnDownloadWifiQr) {
    btnDownloadWifiQr.addEventListener("click", () => {
      if (!currentRecord) return;
      const ok = downloadWifiQrCardPng({
        ssid: currentRecord.wifiSSID || "Ashtatic-AirPro",
        password: currentRecord.wifiPassword || "ashtatic2026",
        subId: currentRecord.subscriptionId || currentRecord.ticketId || ""
      });
      if (ok) showToast("Kartu QR WiFi PNG berhasil diunduh!", "success");
    });
  }

  // Helpers
  function getDeviceIcon(type) {
    switch ((type || "").toLowerCase()) {
      case "laptop": return "fa-solid fa-laptop";
      case "tv": case "smart_tv": return "fa-solid fa-tv";
      case "tablet": return "fa-solid fa-tablet-screen-button";
      case "desktop": case "pc": return "fa-solid fa-desktop";
      case "iot": case "cctv": return "fa-solid fa-microchip";
      case "console": return "fa-solid fa-gamepad";
      case "router": return "fa-solid fa-wifi";
      default: return "fa-solid fa-mobile-screen";
    }
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, s => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[s]));
  }
});
