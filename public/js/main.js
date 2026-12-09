// Ashtatic Internet Solution - Main Client Script
import {
  submitRegistration,
  getCoverageAreas,
  getPublicReviews,
  OFFICIAL_PACKAGES,
  captureReferralCodeFromUrl,
  getSavedReferralInviteCode,
  clearSavedReferralInviteCode
} from "./firebase-config.js";
import { showToast, showCustomAlert } from "./toast.js";

// Data Paket Internet Sesuai Poster
export const PACKAGES = {
  "100mbps": {
    id: "100mbps",
    name: "Paket 100 Mbps",
    speed: "100 Mbps",
    price: 105000,
    priceFormatted: "Rp 105.000 / Bulan",
    color: "#00f0ff",
    badge: "Hemat & Terlaris",
    devices: "3 - 5 Perangkat",
    features: [
      "Kecepatan Simetris hingga 100 Mbps",
      "Unlimited Kuota Tanpa FUP Ketat",
      "Termasuk Modem Wifi AirPro Tanpa Kabel",
      "Bulan Pertama GRATIS!",
      "Gratis Biaya Instalasi Pemasangan",
      "Ideal untuk Streaming HD & Browsing"
    ]
  },
  "150mbps": {
    id: "150mbps",
    name: "Paket 150 Mbps",
    speed: "150 Mbps",
    price: 180000,
    priceFormatted: "Rp 180.000 / Bulan",
    color: "#a855f7",
    badge: "Paling Favorit Keluarga",
    devices: "5 - 8 Perangkat",
    features: [
      "Kecepatan Tinggi hingga 150 Mbps",
      "Unlimited Kuota Bebas Hambatan",
      "Termasuk Modem Wifi AirPro Dual Band",
      "Bulan Pertama GRATIS!",
      "Gratis Biaya Instalasi Pemasangan",
      "Optimal untuk Streaming 4K & Online Meeting",
      "Low Latency Gaming Support"
    ]
  },
  "200mbps": {
    id: "200mbps",
    name: "Paket 200 Mbps",
    speed: "200 Mbps",
    price: 205000,
    priceFormatted: "Rp 205.000 / Bulan",
    color: "#0072ff",
    badge: "Ultra Speed Bisnis & Gamer",
    devices: "10+ Perangkat",
    features: [
      "Kecepatan Maksimum hingga 200 Mbps",
      "Unlimited Kuota Tanpa Batas",
      "Termasuk Modem Wifi AirPro High-Gain",
      "Bulan Pertama GRATIS!",
      "Gratis Biaya Instalasi Pemasangan",
      "Prioritas Jaringan & CS Fast Response",
      "Ideal untuk Konten Kreator, Gamers & Usaha"
    ]
  }
};

// Generate Unique Ticket ID: ASH-YYMM-XXXX
function generateTicketId() {
  const date = new Date();
  const year = date.getFullYear().toString().slice(-2);
  const month = (date.getMonth() + 1).toString().padStart(2, '0');
  const random = Math.floor(1000 + Math.random() * 9000);
  return `ASH-${year}${month}-${random}`;
}

// Inisialisasi saat DOM siap
document.addEventListener("DOMContentLoaded", () => {
  setupNavigation();
  setupPackageRecommender();
  setupPublicTestimonials();
  setupRegistrationModal();
  setupPosterLightbox();
  setupGeolocation();
  setupCoverageChecker();
});

async function setupPublicTestimonials() {
  const grid = document.getElementById("publicReviewsGrid");
  if (!grid) return;

  const FALLBACK_REVIEWS = [
    {
      customerName: "Rizky Pratama",
      packageName: "Paket 150 Mbps",
      area: "Pelanggan Rumah",
      rating: 5,
      comment: "Pasangnya cepat tanpa tarik kabel tiang, sinyal stabil buat streaming TV 4K dan meeting Zoom kerja harian."
    },
    {
      customerName: "Sari Wulandari",
      packageName: "Paket 100 Mbps",
      area: "Pelanggan UMKM",
      rating: 5,
      comment: "Dipakai kasir toko dan 4 HP tetap lancar. Fitur cek pengguna WiFi dan ganti sandi dari HP sangat membantu."
    },
    {
      customerName: "Dimas Anggara",
      packageName: "Paket 200 Mbps",
      area: "Gamers & Kreator",
      rating: 5,
      comment: "Ping rendah stabil, upload konten cepet, dan CS di portal akun langsung tanggap kalau butuh bantuan teknis."
    }
  ];

  let list = [];
  try {
    const remote = await getPublicReviews();
    list = (Array.isArray(remote) ? remote : []).filter(r => r.published !== false && r.comment);
  } catch {}

  const items = (list.length > 0 ? list : FALLBACK_REVIEWS).slice(0, 6);
  const esc = (s) => String(s || "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));

  grid.innerHTML = items.map(r => `
    <div class="p-4 sm:p-5 rounded-2xl glass-card border border-slate-800/90 flex flex-col justify-between gap-3">
      <div class="space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <div class="text-amber-400 text-xs tracking-wide">${"★".repeat(Math.max(1, Math.min(5, Number(r.rating || 5))))}</div>
          <span class="px-2 py-0.5 rounded-full bg-emerald-950/80 border border-emerald-500/35 text-emerald-300 text-[10px] font-bold">Terverifikasi</span>
        </div>
        <p class="text-xs sm:text-sm text-slate-200 leading-relaxed">"${esc(r.comment)}"</p>
      </div>
      <div class="pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2 text-xs">
        <div class="min-w-0">
          <div class="font-bold text-white truncate">${esc(r.customerName)}</div>
          <div class="text-[11px] text-slate-400 truncate">${esc(r.area || "Pelanggan Aktif")}</div>
        </div>
        <span class="px-2 py-1 rounded-lg bg-cyan-950/70 border border-cyan-500/35 text-cyan-300 font-mono text-[10px] font-bold shrink-0">${esc(r.packageName || "WiFi AirPro")}</span>
      </div>
    </div>
  `).join("");
}

// Kalkulator Rekomendasi Paket Otomatis
function setupPackageRecommender() {
  const devBtns = document.querySelectorAll(".pkg-calc-dev");
  const useBtns = document.querySelectorAll(".pkg-calc-use");
  const nameEl = document.getElementById("pkgCalcResultName");
  const priceEl = document.getElementById("pkgCalcResultPrice");
  const reasonEl = document.getElementById("pkgCalcResultReason");
  const chooseBtn = document.getElementById("btnPkgCalcChoose");
  if (!nameEl || !chooseBtn) return;

  let selDev = "medium";
  let selUse = "family";

  const RECS = {
    "100mbps": {
      name: "Paket 100 Mbps",
      price: "Rp 105.000/bln",
      reason: "Hemat & stabil untuk 1–4 perangkat browsing, media sosial, dan streaming HD harian."
    },
    "150mbps": {
      name: "Paket 150 Mbps",
      price: "Rp 180.000/bln",
      reason: "Pas untuk 5–9 perangkat sekaligus dengan meeting online, streaming TV, dan unduhan cepat tanpa lag."
    },
    "200mbps": {
      name: "Paket 200 Mbps",
      price: "Rp 205.000/bln",
      reason: "Performa ultra-tinggi untuk 10+ perangkat, gaming kompetitif latensi rendah, streaming 4K & kebutuhan usaha."
    }
  };

  function resolveRecommendation() {
    let key = "150mbps";
    if (selDev === "large" || selUse === "heavy") {
      key = "200mbps";
    } else if (selDev === "small" && selUse === "basic") {
      key = "100mbps";
    }
    const info = RECS[key];
    nameEl.innerText = info.name;
    if (priceEl) priceEl.innerText = info.price;
    if (reasonEl) reasonEl.innerText = info.reason;
    chooseBtn.setAttribute("data-package", key);

    devBtns.forEach(b => {
      const active = b.getAttribute("data-calc-devices") === selDev;
      b.className = active
        ? "pkg-calc-dev px-2.5 py-2 rounded-xl bg-cyan-500 text-slate-950 font-black transition"
        : "pkg-calc-dev px-2.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 hover:text-white font-bold transition";
    });
    useBtns.forEach(b => {
      const active = b.getAttribute("data-calc-usage") === selUse;
      b.className = active
        ? "pkg-calc-use px-3 py-2 rounded-xl bg-cyan-500 text-slate-950 font-black transition"
        : "pkg-calc-use px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 hover:text-white font-bold transition";
    });
  }

  devBtns.forEach(btn => {
    btn.addEventListener("click", () => {
      selDev = btn.getAttribute("data-calc-devices") || "medium";
      resolveRecommendation();
    });
  });

  useBtns.forEach(btn => {
    btn.addEventListener("click", () => {
      selUse = btn.getAttribute("data-calc-usage") || "family";
      resolveRecommendation();
    });
  });

  resolveRecommendation();
}

// Mobile navigation
function setupNavigation() {
  const mobileMenuBtn = document.getElementById("mobileMenuBtn");
  const mobileMenu = document.getElementById("mobileMenu");

  if (mobileMenuBtn && mobileMenu) {
    mobileMenuBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const isClosed = mobileMenu.classList.contains("hidden");
      mobileMenu.classList.toggle("hidden");
      
      const icon = mobileMenuBtn.querySelector("i");
      if (icon) {
        if (isClosed) {
          icon.className = "fa-solid fa-xmark";
        } else {
          icon.className = "fa-solid fa-bars";
        }
      }
    });

    // Tutup menu saat link diklik
    const links = mobileMenu.querySelectorAll("a, button");
    links.forEach(l => {
      l.addEventListener("click", () => {
        mobileMenu.classList.add("hidden");
        const icon = mobileMenuBtn.querySelector("i");
        if (icon) icon.className = "fa-solid fa-bars";
      });
    });

    // Tutup menu saat klik di luar
    document.addEventListener("click", (e) => {
      if (!mobileMenu.contains(e.target) && !mobileMenuBtn.contains(e.target)) {
        if (!mobileMenu.classList.contains("hidden")) {
          mobileMenu.classList.add("hidden");
          const icon = mobileMenuBtn.querySelector("i");
          if (icon) icon.className = "fa-solid fa-bars";
        }
      }
    });
  }
}

// Modal Pendaftaran Pasang Baru
function setupRegistrationModal() {
  const modal = document.getElementById("registerModal");
  const openButtons = document.querySelectorAll(".btn-open-register");
  const closeButtons = document.querySelectorAll(".btn-close-register");
  const packageSelect = document.getElementById("regPackage");
  const form = document.getElementById("registrationForm");
  const refInput = document.getElementById("regReferralCode");
  const refAutoNotice = document.getElementById("regReferralAutoNotice");
  const refAutoText = document.getElementById("regReferralAutoText");

  function syncReferralCodeInput() {
    if (!refInput) return "";
    const inviteCode = getSavedReferralInviteCode();
    if (inviteCode && !refInput.value.trim()) {
      refInput.value = inviteCode;
    }
    const activeVal = (refInput.value || "").trim().toUpperCase();
    if (refAutoNotice && refAutoText) {
      if (inviteCode && activeVal === inviteCode) {
        refAutoText.innerText = `Kode undangan ${inviteCode} terisi otomatis dari link undangan Anda.`;
        refAutoNotice.classList.remove("hidden");
      } else {
        refAutoNotice.classList.add("hidden");
      }
    }
    return inviteCode;
  }

  // Tangkap kode referral langsung dari link (?ref= / ?referral= / ?kode= / #ref=) dan simpan sementara
  const directUrlRef = captureReferralCodeFromUrl();
  syncReferralCodeInput();
  if (refInput) {
    refInput.addEventListener("input", () => {
      if (!refInput.value.trim() && refAutoNotice) {
        refAutoNotice.classList.add("hidden");
      }
    });
  }

  // Jika user mengklik langsung link kode undangan, buka formulir agar kode terlihat otomatis terisi
  if (directUrlRef && modal) {
    setTimeout(() => {
      openModal();
      showToast(`Kode undangan ${directUrlRef} otomatis terisi! Silakan lengkapi pendaftaran Anda.`, "success", 4200);
    }, 250);
  }

  // Buka modal dari tombol
  openButtons.forEach(btn => {
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      const selectedPkg = btn.getAttribute("data-package") || "150mbps";
      if (packageSelect) {
        packageSelect.value = selectedPkg;
      }
      openModal();
    });
  });

  // Tutup modal
  closeButtons.forEach(btn => {
    btn.addEventListener("click", () => closeModal());
  });

  if (modal) {
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeModal();
    });
  }

  function openModal() {
    syncReferralCodeInput();
    if (modal) {
      modal.classList.remove("hidden");
      modal.classList.add("flex");
      document.body.style.overflow = "hidden";
    }
  }

  function closeModal() {
    if (modal) {
      modal.classList.add("hidden");
      modal.classList.remove("flex");
      document.body.style.overflow = "auto";
    }
  }

  // Handle Form Submit
  if (form) {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const submitBtn = form.querySelector("button[type='submit']");
      const originalText = submitBtn.innerHTML;

      // Disable button & loading spinner
      submitBtn.disabled = true;
      submitBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-2"></i> Mengirim Pendaftaran...`;

      try {
        const ticketId = generateTicketId();
        const pkgKey = packageSelect ? packageSelect.value : "150mbps";
        const pkgInfo = PACKAGES[pkgKey] || PACKAGES["150mbps"];

        const formData = {
          ticketId: ticketId,
          fullName: document.getElementById("regName").value.trim(),
          phone: document.getElementById("regPhone").value.trim(),
          email: document.getElementById("regEmail").value.trim(),
          packageId: pkgKey,
          packageName: pkgInfo.name,
          packageSpeed: pkgInfo.speed,
          packagePrice: pkgInfo.price,
          address: document.getElementById("regAddress").value.trim(),
          city: document.getElementById("regCity")?.value?.trim() || "Area Layanan Ashtatic",
          coordinates: document.getElementById("regCoords")?.value?.trim() || "",
          propertyType: document.getElementById("regPropertyType")?.value || "Rumah Pribadi",
          preferredSchedule: document.getElementById("regSchedule")?.value || "Secepatnya",
          notes: document.getElementById("regNotes")?.value?.trim() || "",
          referredByCode: (document.getElementById("regReferralCode")?.value || "").trim().toUpperCase(),
          status: "menunggu_verifikasi",
          statusLabel: "Menunggu Verifikasi Tim Ashtatic",
          technician: "",
          adminNotes: "",
          createdAt: new Date().toISOString(),
          createdAtReadable: new Date().toLocaleDateString('id-ID', {
            weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit'
          })
        };

        // Kirim ke Firebase & Server
        const res = await submitRegistration(formData);

        if (res.success) {
          clearSavedReferralInviteCode();
          form.reset();
          if (refAutoNotice) refAutoNotice.classList.add("hidden");
          closeModal();
          showToast("Pendaftaran berhasil disimpan ke sistem!", "success");
          showSuccessModal(formData);
        } else {
          showToast(res.message || "Gagal mengirim data. Silakan coba kembali.", "error");
        }
      } catch (err) {
        console.error("Submission error:", err);
        showToast("Terjadi kendala saat memproses pendaftaran. Silakan coba lagi.", "error");
      } finally {
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalText;
      }
    });
  }
}

// Menampilkan Modal Sukses Pendaftaran
function showSuccessModal(data) {
  const successModal = document.getElementById("successModal");
  if (!successModal) return;

  const ticketElem = document.getElementById("successTicketId");
  const nameElem = document.getElementById("successName");
  const pkgElem = document.getElementById("successPackage");
  const trackBtn = document.getElementById("btnSuccessTrack");

  if (ticketElem) ticketElem.innerText = data.ticketId;
  if (nameElem) nameElem.innerText = data.fullName;
  if (pkgElem) pkgElem.innerText = `${data.packageName} (${data.packageSpeed} - Rp ${data.packagePrice.toLocaleString('id-ID')}/bln)`;

  // Link ke Lacak Status
  if (trackBtn) {
    trackBtn.href = `/tracking?ticket=${data.ticketId}`;
  }

  // Setup tombol copy
  const copyBtn = document.getElementById("btnCopyTicket");
  if (copyBtn) {
    copyBtn.onclick = () => {
      navigator.clipboard.writeText(data.ticketId).then(() => {
        showToast(`Nomor Tiket ${data.ticketId} berhasil disalin!`, "success");
        copyBtn.innerHTML = `<i class="fa-solid fa-check text-green-400 mr-1"></i> Tersalin!`;
        setTimeout(() => {
          copyBtn.innerHTML = `<i class="fa-regular fa-copy mr-1"></i> Salin Tiket`;
        }, 2000);
      });
    };
  }

  successModal.classList.remove("hidden");
  successModal.classList.add("flex");
  document.body.style.overflow = "hidden";

  const closeSuccessBtn = document.getElementById("btnCloseSuccessModal");
  if (closeSuccessBtn) {
    closeSuccessBtn.onclick = () => {
      successModal.classList.add("hidden");
      successModal.classList.remove("flex");
      document.body.style.overflow = "auto";
    };
  }
}

// Fitur Geolocation / GPS Otomatis
function setupGeolocation() {
  const geoBtn = document.getElementById("btnGetLocation");
  const coordsInput = document.getElementById("regCoords");

  if (geoBtn && coordsInput) {
    geoBtn.addEventListener("click", () => {
      if (!navigator.geolocation) {
        showToast("Peramban Anda tidak mendukung deteksi lokasi otomatis.", "warning");
        return;
      }

      const origText = geoBtn.innerHTML;
      geoBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-1"></i> Mendeteksi...`;

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos.coords.latitude.toFixed(6);
          const lng = pos.coords.longitude.toFixed(6);
          coordsInput.value = `${lat}, ${lng} (https://maps.google.com/?q=${lat},${lng})`;
          geoBtn.innerHTML = `<i class="fa-solid fa-check text-green-400 mr-1"></i> Lokasi Terkunci`;
          showToast("Koordinat lokasi pemasangan berhasil didapatkan!", "success");
        },
        (err) => {
          console.warn("Geolocation error:", err);
          showToast("Izin lokasi tidak dapat diakses. Anda dapat mengisi alamat secara manual.", "warning");
          geoBtn.innerHTML = origText;
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
    });
  }
}

// Lightbox untuk Poster Resmi
function setupPosterLightbox() {
  const posterThumb = document.getElementById("posterThumbnail");
  const posterModal = document.getElementById("posterModal");
  const closePoster = document.getElementById("btnClosePosterModal");

  if (posterThumb && posterModal) {
    posterThumb.addEventListener("click", () => {
      posterModal.classList.remove("hidden");
      posterModal.classList.add("flex");
      document.body.style.overflow = "hidden";
    });

    if (closePoster) {
      closePoster.addEventListener("click", () => {
        posterModal.classList.add("hidden");
        posterModal.classList.remove("flex");
        document.body.style.overflow = "auto";
      });
    }

    posterModal.addEventListener("click", (e) => {
      if (e.target === posterModal) {
        posterModal.classList.add("hidden");
        posterModal.classList.remove("flex");
        document.body.style.overflow = "auto";
      }
    });
  }
}

// Coverage Checker Widget (Real-Time dari Daftar Wilayah Admin)
async function setupCoverageChecker() {
  const checkBtn = document.getElementById("btnCheckCoverage");
  const areaInput = document.getElementById("coverageAreaInput");
  const resultBox = document.getElementById("coverageResult");
  const quickAreasBox = document.getElementById("coverageQuickAreas");

  let areasList = [];
  try {
    areasList = await getCoverageAreas();
  } catch {
    areasList = [];
  }

  const esc = (v) => String(v || "").replace(/[&<>"']/g, s => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[s]));

  if (quickAreasBox && areasList.length > 0) {
    quickAreasBox.innerHTML = areasList.map(cov => {
      const cls = cov.status === "tersedia"
        ? "bg-emerald-950/70 border-emerald-500/40 text-emerald-300"
        : cov.status === "terbatas"
          ? "bg-amber-950/70 border-amber-500/40 text-amber-300"
          : "bg-slate-900 border-slate-700 text-slate-400";
      const label = cov.status === "tersedia" ? "Tersedia" : cov.status === "terbatas" ? "Terbatas" : "Segera";
      return `<button type="button" data-cov-pick="${esc(cov.areaName)}" class="px-2.5 py-1 rounded-full border ${cls} hover:brightness-125 transition">${esc(cov.areaName)} • <strong>${label}</strong></button>`;
    }).join("");

    quickAreasBox.querySelectorAll("button[data-cov-pick]").forEach(btn => {
      btn.addEventListener("click", () => {
        if (areaInput) areaInput.value = btn.getAttribute("data-cov-pick") || "";
        evaluateCoverageQuery();
      });
    });
  }

  function evaluateCoverageQuery() {
    if (!areaInput || !resultBox) return;
    const val = areaInput.value.trim();
    if (!val) {
      showToast("Silakan ketikkan nama kecamatan atau kota Anda terlebih dahulu.", "warning");
      return;
    }

    const qLower = val.toLowerCase();
    const matched = areasList.find(cov => {
      const nameLower = String(cov.areaName || "").toLowerCase();
      return nameLower.includes(qLower) || qLower.split(/[\s,]+/).some(part => part.length >= 3 && nameLower.includes(part));
    });

    resultBox.classList.remove("hidden");
    if (matched && (matched.status === "tersedia" || matched.status === "terbatas")) {
      const isLimited = matched.status === "terbatas";
      resultBox.innerHTML = `
        <div class="p-4 rounded-xl ${isLimited ? "bg-amber-950/40 border-amber-500/40 text-amber-100" : "bg-emerald-950/40 border-emerald-500/40 text-emerald-100"} border flex items-start gap-3">
          <i class="fa-solid ${isLimited ? "fa-signal text-amber-400" : "fa-circle-check text-emerald-400"} text-xl mt-1 shrink-0"></i>
          <div>
            <h4 class="font-bold text-white">${isLimited ? "Wilayah Tercover (Slot Pemancar Terbatas)" : "Wilayah Sudah Tercover Sinyal Wifi AirPro!"}</h4>
            <p class="text-xs sm:text-sm opacity-90 mt-1">Area <strong>${esc(matched.areaName)}</strong>: ${esc(matched.note || "Siap dipasang cepat.")}</p>
            <button type="button" class="mt-3 px-4 py-1.5 rounded-lg btn-neon-cyan text-xs font-bold btn-open-cov-reg">
              Daftar Pasang di Area Ini
            </button>
          </div>
        </div>
      `;
    } else if (matched && matched.status === "segera") {
      resultBox.innerHTML = `
        <div class="p-4 rounded-xl bg-slate-900/90 border border-cyan-500/40 text-slate-200 flex items-start gap-3">
          <i class="fa-solid fa-clock text-cyan-400 text-xl mt-1 shrink-0"></i>
          <div>
            <h4 class="font-bold text-white">Segera Hadir di ${esc(matched.areaName)}</h4>
            <p class="text-xs sm:text-sm text-slate-300 mt-1">${esc(matched.note || "Sedang dalam perluasan jaringan pemancar.")} Anda tetap dapat mendaftar untuk masuk daftar prioritas survey.</p>
            <button type="button" class="mt-3 px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-cyan-500/40 text-cyan-300 text-xs font-bold btn-open-cov-reg">
              Daftar Antrean Survey
            </button>
          </div>
        </div>
      `;
    } else {
      resultBox.innerHTML = `
        <div class="p-4 rounded-xl bg-slate-900/90 border border-slate-700 text-slate-200 flex items-start gap-3">
          <i class="fa-solid fa-magnifying-glass-location text-cyan-400 text-xl mt-1 shrink-0"></i>
          <div>
            <h4 class="font-bold text-white">Cek Titik Sinyal untuk "${esc(val)}"</h4>
            <p class="text-xs sm:text-sm text-slate-300 mt-1">Wilayah ini belum tercatat di daftar area cepat. Ajukan pendaftaran agar tim teknisi kami mengecek sinyal AirPro dari pemancar terdekat secara gratis.</p>
            <button type="button" class="mt-3 px-4 py-1.5 rounded-lg btn-neon-cyan text-xs font-bold btn-open-cov-reg">
              Ajukan Survey Lokasi Gratis
            </button>
          </div>
        </div>
      `;
    }

    const regBtn = resultBox.querySelector(".btn-open-cov-reg");
    if (regBtn) {
      regBtn.addEventListener("click", () => {
        const pkgSelect = document.getElementById("regPackage");
        const addrInput = document.getElementById("regAddress");
        if (pkgSelect) pkgSelect.value = "150mbps";
        if (addrInput && !addrInput.value.trim()) addrInput.value = matched ? matched.areaName : val;
        const modal = document.getElementById("registerModal");
        if (modal) {
          modal.classList.remove("hidden");
          modal.classList.add("flex");
        }
      });
    }
  }

  if (checkBtn && areaInput && resultBox) {
    checkBtn.addEventListener("click", evaluateCoverageQuery);
  }
}
