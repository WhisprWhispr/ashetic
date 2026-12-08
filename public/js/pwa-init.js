// PWA Installer & Service Worker Registration for Ashtatic Internet Solution
let deferredInstallPrompt = null;

function isIosSafari() {
  const ua = window.navigator.userAgent || "";
  return /iphone|ipad|ipod/i.test(ua) && !window.navigator.standalone;
}

function isStandaloneMode() {
  return window.matchMedia?.("(display-mode: standalone)").matches || Boolean(window.navigator.standalone);
}

function updateInstallButtonsVisibility() {
  const btns = document.querySelectorAll("[data-pwa-install-btn]");
  const standalone = isStandaloneMode();
  btns.forEach((btn) => {
    if (standalone) {
      btn.classList.add("hidden");
      return;
    }
    if (deferredInstallPrompt || isIosSafari()) {
      btn.classList.remove("hidden");
    }
  });
}

function showIosInstallHintBanner() {
  const existing = document.getElementById("pwaIosHintModal");
  if (existing) {
    existing.classList.remove("hidden");
    return;
  }
  const el = document.createElement("div");
  el.id = "pwaIosHintModal";
  el.className = "fixed inset-0 z-[9998] flex items-end sm:items-center justify-center p-4 bg-black/75 backdrop-blur-sm";
  el.innerHTML = `
    <div class="w-full max-w-sm bg-[#081028] border border-cyan-400/50 rounded-2xl p-5 text-xs text-slate-200 space-y-3 shadow-2xl">
      <div class="flex items-center gap-2.5">
        <button type="button" id="btnCloseIosPwaHint" class="w-8 h-8 rounded-xl bg-slate-800/85 hover:bg-slate-700 border border-slate-700 text-slate-200 hover:text-cyan-300 flex items-center justify-center transition shrink-0" title="Kembali"><i class="fa-solid fa-arrow-left"></i></button>
        <strong class="text-sm text-white">Pasang Aplikasi di iPhone / iPad</strong>
      </div>
      <p class="leading-relaxed text-slate-300">
        1. Ketuk tombol <strong>Bagikan (Share)</strong> <i class="fa-solid fa-arrow-up-from-bracket text-cyan-300"></i> di bilah bawah Safari.<br>
        2. Pilih <strong>Tambahkan ke Layar Utama (Add to Home Screen)</strong>.<br>
        3. Ketuk <strong>Tambah</strong> — ikon Ashtatic langsung muncul di layar HP Anda!
      </p>
    </div>
  `;
  document.body.appendChild(el);
  el.querySelector("#btnCloseIosPwaHint")?.addEventListener("click", () => el.classList.add("hidden"));
  el.addEventListener("click", (e) => {
    if (e.target === el) el.classList.add("hidden");
  });
}

export function initPwaSupport() {
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    });
  }

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    updateInstallButtonsVisibility();
  });

  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    updateInstallButtonsVisibility();
  });

  document.addEventListener("DOMContentLoaded", () => {
    updateInstallButtonsVisibility();
    document.querySelectorAll("[data-pwa-install-btn]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (deferredInstallPrompt) {
          deferredInstallPrompt.prompt();
          await deferredInstallPrompt.userChoice.catch(() => {});
          deferredInstallPrompt = null;
          updateInstallButtonsVisibility();
        } else if (isIosSafari()) {
          showIosInstallHintBanner();
        }
      });
    });
  });
}

initPwaSupport();
