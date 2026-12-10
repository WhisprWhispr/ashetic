// Ashtatic Internet Solution - Resend Email Notifier (Struk Pembayaran Lunas Berlogo Resmi)

const ASHTATIC_LOGO_URL = "https://ashtatic.netlify.app/images/ashtatic-logo.png";

function formatRupiah(amount) {
  return `Rp ${Number(amount || 0).toLocaleString("id-ID")}`;
}

function formatDateWIB(isoString) {
  const d = isoString ? new Date(isoString) : new Date();
  if (isNaN(d.getTime())) return "-";
  return (
    d.toLocaleString("id-ID", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Jakarta"
    }) + " WIB"
  );
}

function escapeHtml(str) {
  return String(str || "-").replace(/[&<>"']/g, (s) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[s]));
}

/**
 * Wrapper HTML resmi berlogo Ashtatic untuk seluruh email notifikasi transaksi & tagihan
 */
function wrapAshtaticEmailShell({ bannerBg, bannerTitle, bannerSubtitle, bodyHtml }) {
  const yearNow = new Date().getFullYear();
  return `
  <div style="font-family: Arial, Helvetica, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 14px; overflow: hidden; box-shadow: 0 6px 18px rgba(0,0,0,0.06); background: #ffffff;">
    
    <!-- Header Logo Resmi Ashtatic -->
    <div style="background: #040816; padding: 24px 25px 18px; text-align: center; border-bottom: 2px solid #00f0ff;">
      <a href="https://ashtatic.netlify.app" target="_blank" style="text-decoration: none; display: inline-block;">
        <img src="${ASHTATIC_LOGO_URL}" alt="Ashtatic Internet Solution" width="68" height="68" style="display: block; margin: 0 auto 10px; width: 68px; height: 68px; border-radius: 14px; border: 1px solid #00f0ff;" />
      </a>
      <div style="font-size: 20px; font-weight: 900; color: #ffffff; letter-spacing: 0.4px;">Ashtatic Internet Solution</div>
      <div style="font-size: 11px; color: #38bdf8; letter-spacing: 1.5px; text-transform: uppercase; margin-top: 4px; font-weight: 700;">
        Koneksi Cepat, Aktivitas Tanpa Batas!
      </div>
    </div>

    <!-- Banner Status -->
    <div style="${bannerBg} padding: 22px 25px; text-align: center; color: #ffffff;">
      <h2 style="margin: 0; font-size: 22px; letter-spacing: 0.5px;">${bannerTitle}</h2>
      <p style="margin: 6px 0 0; opacity: 0.95; font-size: 13px;">${bannerSubtitle}</p>
    </div>

    <!-- Isi Pesan -->
    <div style="padding: 28px 25px;">
      ${bodyHtml}
      <p style="font-size: 13px; color: #64748b; margin-top: 22px;">
        Hormat kami,<br />
        <strong>Tim Layanan Ashtatic Internet Solution</strong>
      </p>
    </div>

    <!-- Footer Resmi -->
    <div style="background: #f8fafc; border-top: 1px solid #e2e8f0; padding: 18px 25px; text-align: center;">
      <p style="margin: 0 0 8px; font-size: 11px; color: #b91c1c; font-weight: bold; letter-spacing: 0.5px;">
        EMAIL OTOMATIS &mdash; MOHON TIDAK MEMBALAS
      </p>
      <p style="margin: 0 0 8px; font-size: 12px; color: #64748b; line-height: 1.5;">
        Butuh bantuan teknis atau pertanyaan tagihan? Hubungi Customer Service &amp; Teknisi resmi kami via WhatsApp di
        <a href="https://wa.me/62895393903656" target="_blank" style="color: #16a34a; font-weight: bold; text-decoration: none;">+62 895-3939-03656</a>.
      </p>
      <p style="margin: 0; font-size: 11px; color: #94a3b8;">
        &copy; ${yearNow} Ashtatic Internet Solution &bull; <a href="https://ashtatic.netlify.app" target="_blank" style="color: #94a3b8; text-decoration: underline;">ashtatic.netlify.app</a>
      </p>
    </div>

  </div>
  `;
}

/**
 * Bangun HTML email resmi berlogo Ashtatic untuk setiap pembayaran berhasil
 */
export function buildPaymentSuccessEmailHtml(payment = {}) {
  const fullName = escapeHtml(payment.fullName || "Pelanggan Ashtatic");
  const phone = escapeHtml(payment.phone || "-");
  const refId = escapeHtml(payment.referenceId || "-");
  const subId = escapeHtml(payment.subscriptionId || payment.ticketId || "-");
  const pkg = escapeHtml(`${payment.packageName || "Paket Wifi AirPro"}${payment.packageSpeed ? ` (${payment.packageSpeed})` : ""}`);
  const period = escapeHtml(payment.monthLabel || payment.billingMonth || "-");
  const method = escapeHtml(String(payment.paymentMethod || "QRIS").replace(/\s*BorderPay/gi, "").trim() || "QRIS");
  const paidDate = formatDateWIB(payment.paidAt || payment.updatedAt || new Date().toISOString());

  const totalAmount = Number(payment.amount || 0);
  const lateFee = Number(payment.lateFee || 0);
  const referralDiscount = Number(payment.referralDiscount || 0);
  const slaCompensationDiscount = Number(payment.slaCompensationDiscount || 0);
  const netflixAmount = Number(payment.netflixAmount || 0);
  const netflixLabel = escapeHtml(payment.netflixLabel || "Tambahan Bonus Netflix");
  const extraAddonAmount = Number(payment.extraAddonAmount || 0);
  const extraAddonLabel = escapeHtml(payment.extraAddonLabel || "Add-on Hiburan / Gaming");
  const baseAmount = Number(payment.baseAmount || Math.max(0, totalAmount - lateFee - netflixAmount - extraAddonAmount + referralDiscount + slaCompensationDiscount));

  const lateFeeRow = lateFee > 0
    ? `
      <tr style="border-bottom: 1px solid #f1f5f9;">
        <td style="padding: 10px 0; color: #b91c1c; font-weight: 600;">Denda Keterlambatan (&gt; Tgl 15)</td>
        <td style="padding: 10px 0; font-weight: bold; color: #b91c1c; text-align: right;">+ ${formatRupiah(lateFee)}</td>
      </tr>
    `
    : `
      <tr style="border-bottom: 1px solid #f1f5f9;">
        <td style="padding: 10px 0; color: #64748b;">Denda Keterlambatan</td>
        <td style="padding: 10px 0; font-weight: bold; color: #16a34a; text-align: right;">Rp 0 (Tepat Waktu)</td>
      </tr>
    `;

  const bodyHtml = `
    <p style="margin: 0 0 12px; font-size: 14px; color: #1e293b;">
      Halo, transaksi pembayaran atas nama <strong>${fullName}</strong> telah berhasil kami terima!
    </p>
    <p style="margin: 0 0 18px; font-size: 14px; color: #475569; line-height: 1.6;">
      Terima kasih telah melakukan pembayaran tepat waktu untuk menjaga kelancaran koneksi internet <strong>WiFi AirPro Tanpa Kabel</strong> Anda. Pembayaran kini telah tercatat otomatis di sistem Ashtatic dengan status <strong>LUNAS</strong>. Berikut rincian lengkap pembayarannya:
    </p>

    <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 16px; margin: 18px 0;">
      <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 9px 0; color: #64748b; width: 42%;">ID Transaksi</td>
          <td style="padding: 9px 0; font-weight: bold; color: #0f172a; font-family: monospace; text-align: right;">${refId}</td>
        </tr>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 9px 0; color: #64748b;">ID Langganan</td>
          <td style="padding: 9px 0; font-weight: bold; color: #0284c7; font-family: monospace; text-align: right;">${subId}</td>
        </tr>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 9px 0; color: #64748b;">Nama Pelanggan</td>
          <td style="padding: 9px 0; font-weight: bold; color: #0f172a; text-align: right;">${fullName}</td>
        </tr>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 9px 0; color: #64748b;">No. WhatsApp / HP</td>
          <td style="padding: 9px 0; font-weight: bold; color: #0f172a; font-family: monospace; text-align: right;">${phone}</td>
        </tr>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 9px 0; color: #64748b;">Paket Layanan</td>
          <td style="padding: 9px 0; font-weight: bold; color: #0f172a; text-align: right;">${pkg}</td>
        </tr>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 9px 0; color: #64748b;">Periode Tagihan</td>
          <td style="padding: 9px 0; font-weight: bold; color: #0f172a; text-align: right;">${period}</td>
        </tr>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 9px 0; color: #64748b;">Metode Pembayaran</td>
          <td style="padding: 9px 0; font-weight: bold; color: #0f172a; text-align: right;">${method}</td>
        </tr>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 9px 0; color: #64748b;">Tagihan Pokok WiFi</td>
          <td style="padding: 9px 0; font-weight: bold; color: #1e293b; text-align: right;">${formatRupiah(baseAmount)}</td>
        </tr>
        ${netflixAmount > 0 ? `
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 10px 0; color: #dc2626; font-weight: 600;">${netflixLabel}</td>
          <td style="padding: 10px 0; font-weight: bold; color: #dc2626; text-align: right;">+ ${formatRupiah(netflixAmount)}</td>
        </tr>` : ""}
        ${extraAddonAmount > 0 ? `
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 10px 0; color: #7c3aed; font-weight: 600;">${extraAddonLabel}</td>
          <td style="padding: 10px 0; font-weight: bold; color: #7c3aed; text-align: right;">+ ${formatRupiah(extraAddonAmount)}</td>
        </tr>` : ""}
        ${lateFeeRow}
        ${referralDiscount > 0 ? `
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 10px 0; color: #16a34a; font-weight: 600;">Diskon Referral (1x Pakai)</td>
          <td style="padding: 10px 0; font-weight: bold; color: #16a34a; text-align: right;">- ${formatRupiah(referralDiscount)}</td>
        </tr>` : ""}
        ${slaCompensationDiscount > 0 ? `
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 10px 0; color: #059669; font-weight: 600;">Kompensasi Gangguan Massal (SLA)</td>
          <td style="padding: 10px 0; font-weight: bold; color: #059669; text-align: right;">- ${formatRupiah(slaCompensationDiscount)}</td>
        </tr>` : ""}
        <tr style="background-color: #ecfdf5;">
          <td style="padding: 12px 10px; color: #065f46; font-weight: bold; border-radius: 6px 0 0 6px;">Total Dibayar (LUNAS)</td>
          <td style="padding: 12px 10px; font-weight: 900; color: #16a34a; font-size: 16px; text-align: right; border-radius: 0 6px 6px 0;">${formatRupiah(totalAmount)}</td>
        </tr>
        <tr>
          <td style="padding: 12px 0 0; color: #64748b;">Waktu Pembayaran</td>
          <td style="padding: 12px 0 0; font-weight: bold; color: #334155; text-align: right; font-size: 12px;">${paidDate}</td>
        </tr>
        <tr>
          <td style="padding: 8px 0 0; color: #64748b;">Status Pembayaran</td>
          <td style="padding: 8px 0 0; font-weight: bold; color: #16a34a; text-align: right;">Pembayaran Berhasil (LUNAS)</td>
        </tr>
      </table>
    </div>

    <p style="font-size: 13px; color: #475569; line-height: 1.6;">
      Pelanggan dapat melihat struk digital, mencetak bukti pembayaran PDF, maupun mengatur nama &amp; sandi WiFi kapan saja melalui Portal Akun di
      <a href="https://ashtatic.netlify.app/akun" target="_blank" style="color: #0284c7; font-weight: bold; text-decoration: none;">ashtatic.netlify.app/akun</a>.
    </p>
  `;

  return wrapAshtaticEmailShell({
    bannerBg: "background-color: #0284c7; background: linear-gradient(135deg, #16a34a, #0284c7);",
    bannerTitle: "PEMBAYARAN BERHASIL",
    bannerSubtitle: "Notifikasi &amp; Bukti Pembayaran Tagihan WiFi AirPro (LUNAS)",
    bodyHtml
  });
}

/**
 * Bangun HTML email resmi pengingat tagihan sebelum / sesudah jatuh tempo tanggal 15 (tanpa WhatsApp)
 */
export function buildPaymentReminderEmailHtml(reminder = {}) {
  const fullName = escapeHtml(reminder.fullName || "Pelanggan Ashtatic");
  const phone = escapeHtml(reminder.phone || "-");
  const subId = escapeHtml(reminder.subscriptionId || reminder.ticketId || "-");
  const pkg = escapeHtml(`${reminder.packageName || "Paket Wifi AirPro"}${reminder.packageSpeed ? ` (${reminder.packageSpeed})` : ""}`);
  const period = escapeHtml(reminder.monthLabel || reminder.billingMonth || "-");
  const dueDate = escapeHtml(reminder.dueDateReadable || "Tanggal 15");
  const baseAmount = Number(reminder.baseAmount || 0);
  const netflixAmount = Number(reminder.netflixAmount || 0);
  const netflixLabel = escapeHtml(reminder.netflixLabel || "Tambahan Bonus Netflix");
  const extraAddonAmount = Number(reminder.extraAddonAmount || 0);
  const extraAddonLabel = escapeHtml(reminder.extraAddonLabel || "Add-on Hiburan / Gaming");
  const lateFee = Number(reminder.lateFee || 0);
  const totalAmount = Number(reminder.totalAmount || baseAmount + netflixAmount + extraAddonAmount + lateFee);
  const isOverdue = Boolean(reminder.isLate || lateFee > 0);
  const isIsolated = Boolean(reminder.isolated);

  const statusNoteHtml = isIsolated
    ? `<div style="background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; padding: 12px 14px; border-radius: 10px; font-size: 13px; margin-bottom: 16px;">
         <strong>STATUS LAYANAN: TERISOLIR SEMENTARA.</strong> Mohon segera selesaikan tagihan agar koneksi WiFi AirPro Anda kembali aktif normal secara otomatis.
       </div>`
    : isOverdue
      ? `<div style="background: #fff1f2; border: 1px solid #fda4af; color: #9f1239; padding: 12px 14px; border-radius: 10px; font-size: 13px; margin-bottom: 16px;">
           Tagihan periode ini telah melewati batas jatuh tempo <strong>tanggal 15</strong> sehingga dikenakan denda keterlambatan sebesar <strong>${formatRupiah(lateFee)}</strong> (akumulasi Rp 5.000/hari mulai tgl 16, 17, dst.).
         </div>`
      : `<div style="background: #fffbeb; border: 1px solid #fde68a; color: #92400e; padding: 12px 14px; border-radius: 10px; font-size: 13px; margin-bottom: 16px;">
           Mohon lakukan pembayaran sebelum <strong>${dueDate}</strong> untuk menghindari denda keterlambatan <strong>Rp 5.000/hari</strong> (mulai tgl 16, 17, dst.).
         </div>`;

  const bodyHtml = `
    <p style="margin: 0 0 12px; font-size: 14px; color: #1e293b;">
      Halo <strong>${fullName}</strong>,
    </p>
    <p style="margin: 0 0 16px; font-size: 14px; color: #475569; line-height: 1.6;">
      Ini adalah pengingat resmi tagihan layanan internet <strong>Ashtatic WiFi AirPro</strong> untuk periode <strong>${period}</strong>.
    </p>
    ${statusNoteHtml}
    <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 16px; margin: 18px 0;">
      <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 9px 0; color: #64748b; width: 42%;">ID Langganan</td>
          <td style="padding: 9px 0; font-weight: bold; color: #0284c7; font-family: monospace; text-align: right;">${subId}</td>
        </tr>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 9px 0; color: #64748b;">Nama Pelanggan</td>
          <td style="padding: 9px 0; font-weight: bold; color: #0f172a; text-align: right;">${fullName}</td>
        </tr>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 9px 0; color: #64748b;">No. HP Terdaftar</td>
          <td style="padding: 9px 0; font-weight: bold; color: #0f172a; font-family: monospace; text-align: right;">${phone}</td>
        </tr>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 9px 0; color: #64748b;">Paket Layanan</td>
          <td style="padding: 9px 0; font-weight: bold; color: #0f172a; text-align: right;">${pkg}</td>
        </tr>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 9px 0; color: #64748b;">Periode / Jatuh Tempo</td>
          <td style="padding: 9px 0; font-weight: bold; color: #0f172a; text-align: right;">${period} (${dueDate})</td>
        </tr>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 9px 0; color: #64748b;">Tagihan Pokok</td>
          <td style="padding: 9px 0; font-weight: bold; color: #1e293b; text-align: right;">${formatRupiah(baseAmount)}</td>
        </tr>
        ${netflixAmount > 0 ? `
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 9px 0; color: #dc2626; font-weight: 600;">${netflixLabel}</td>
          <td style="padding: 9px 0; font-weight: bold; color: #dc2626; text-align: right;">+ ${formatRupiah(netflixAmount)}</td>
        </tr>` : ""}
        ${extraAddonAmount > 0 ? `
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 9px 0; color: #7c3aed; font-weight: 600;">${extraAddonLabel}</td>
          <td style="padding: 9px 0; font-weight: bold; color: #7c3aed; text-align: right;">+ ${formatRupiah(extraAddonAmount)}</td>
        </tr>` : ""}
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 9px 0; color: ${lateFee > 0 ? "#b91c1c" : "#64748b"};">Denda (&gt; Tgl 15)</td>
          <td style="padding: 9px 0; font-weight: bold; color: ${lateFee > 0 ? "#b91c1c" : "#16a34a"}; text-align: right;">${lateFee > 0 ? "+ " + formatRupiah(lateFee) : "Rp 0"}</td>
        </tr>
        <tr style="background-color: ${isOverdue ? "#fff1f2" : "#eff6ff"};">
          <td style="padding: 12px 10px; color: ${isOverdue ? "#9f1239" : "#1e3a8a"}; font-weight: bold; border-radius: 6px 0 0 6px;">Total Tagihan</td>
          <td style="padding: 12px 10px; font-weight: 900; color: ${isOverdue ? "#e11d48" : "#0284c7"}; font-size: 16px; text-align: right; border-radius: 0 6px 6px 0;">${formatRupiah(totalAmount)}</td>
        </tr>
      </table>
    </div>
    <div style="text-align: center; margin: 22px 0;">
      <a href="https://ashtatic.netlify.app/akun" target="_blank" style="display: inline-block; background: #0284c7; color: #ffffff; text-decoration: none; font-weight: bold; font-size: 13px; padding: 12px 24px; border-radius: 10px;">
        Buka Portal Akun &amp; Cek Tagihan
      </a>
    </div>
  `;

  return wrapAshtaticEmailShell({
    bannerBg: isOverdue || isIsolated
      ? "background-color: #e11d48; background: linear-gradient(135deg, #be123c, #f59e0b);"
      : "background-color: #d97706; background: linear-gradient(135deg, #d97706, #0284c7);",
    bannerTitle: isIsolated ? "PERINGATAN ISOLIR &amp; TAGIHAN" : "PENGINGAT TAGIHAN WIFI",
    bannerSubtitle: `Periode ${period} &bull; Jatuh Tempo ${dueDate}`,
    bodyHtml
  });
}

function resolveMailerConfig(options = {}) {
  const apiKey = options.apiKey || process.env.RESEND_API_KEY || "";
  const rawFrom = options.fromEmail || process.env.RESEND_FROM_EMAIL || "";
  const fromEmail = rawFrom
    ? (rawFrom.includes("<") ? rawFrom : `Ashtatic Internet Solution <${rawFrom}>`)
    : "";
  const adminEmail = options.toEmail || options.adminEmail || process.env.ADMIN_NOTIFY_EMAIL || "";
  return { apiKey, fromEmail, adminEmail };
}

async function dispatchResendApi({ apiKey, fromEmail, toEmail, subject, html }) {
  if (!apiKey || !fromEmail || !toEmail) {
    console.warn("⚠️ Konfigurasi email Resend (.env / Environment Variables) belum lengkap.");
    return { success: false, skipped: true, reason: "Resend environment config missing" };
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [toEmail],
        subject,
        html
      })
    });

    const result = await res.json();
    if (!res.ok) {
      console.error("❌ Gagal kirim email Resend:", result);
      return { success: false, error: result.message || JSON.stringify(result), raw: result };
    }

    return { success: true, emailId: result.id, to: toEmail };
  } catch (err) {
    console.error("❌ Exception kirim email Resend:", err.message);
    return { success: false, error: err.message };
  }
}

/**
 * Kirim Email Notifikasi Pembayaran Berhasil via Resend API
 */
export async function sendPaymentSuccessEmail(payment, options = {}) {
  const { apiKey, fromEmail, adminEmail: toEmail } = resolveMailerConfig(options);

  const refId = payment?.referenceId || "-";
  const customerName = payment?.fullName || "Pelanggan Ashtatic";
  const period = payment?.monthLabel || payment?.billingMonth || "";
  const totalStr = formatRupiah(payment?.amount || 0);

  const subject = `[LUNAS] Pembayaran WiFi ${customerName}${period ? ` (${period})` : ""} - ${totalStr} [${refId}]`;
  const html = buildPaymentSuccessEmailHtml(payment);

  const res = await dispatchResendApi({ apiKey, fromEmail, toEmail, subject, html });
  if (res.success) {
    console.log(`✅ Email notifikasi LUNAS terkirim ke ${toEmail} (ID: ${res.emailId}) untuk ${refId}`);
  }
  return res;
}

async function dispatchCustomerEmailWithFallback({ apiKey, fromEmail, fallbackAdminEmail, requestedEmail, subject, html }) {
  const cleanRequested = String(requestedEmail || "").trim();
  const targetEmail = (cleanRequested && cleanRequested.includes("@")) ? cleanRequested : fallbackAdminEmail;
  const res = await dispatchResendApi({ apiKey, fromEmail, toEmail: targetEmail, subject, html });

  // Jika pengirim masih mode uji coba & Resend membatasi tujuan selain email pemilik akun, kirim salinan ke ADMIN_NOTIFY_EMAIL
  if (!res.success && fallbackAdminEmail && targetEmail !== fallbackAdminEmail && String(res.error || "").toLowerCase().includes("only send testing emails")) {
    const copyRes = await dispatchResendApi({
      apiKey,
      fromEmail,
      toEmail: fallbackAdminEmail,
      subject: `${subject} (Salinan Admin untuk ${targetEmail})`,
      html
    });
    if (copyRes.success) {
      return {
        ...copyRes,
        routedToAdminFallback: true,
        intendedRecipient: targetEmail
      };
    }
  }
  return res;
}

/**
 * Kirim Email Pengingat Tagihan WiFi via Resend API (otomatis fallback ke ADMIN_NOTIFY_EMAIL bila domain pengirim dalam mode uji coba)
 */
export async function sendPaymentReminderEmail(reminder, options = {}) {
  const { apiKey, fromEmail, adminEmail: fallbackAdminEmail } = resolveMailerConfig(options);
  const customerName = reminder?.fullName || "Pelanggan Ashtatic";
  const period = reminder?.monthLabel || reminder?.billingMonth || "";
  const totalStr = formatRupiah(reminder?.totalAmount || reminder?.baseAmount || 0);
  const tag = reminder?.isolated ? "[ISOLIR]" : (reminder?.isLate ? "[JATUH TEMPO]" : "[PENGINGAT TAGIHAN]");

  const subject = `${tag} Tagihan WiFi ${customerName}${period ? ` (${period})` : ""} - ${totalStr}`;
  const html = buildPaymentReminderEmailHtml(reminder);

  return dispatchCustomerEmailWithFallback({
    apiKey,
    fromEmail,
    fallbackAdminEmail,
    requestedEmail: reminder?.toEmail || reminder?.email,
    subject,
    html
  });
}

/**
 * Bangun HTML email resmi notifikasi Pendaftaran Pasang WiFi Baru
 */
export function buildNewRegistrationEmailHtml(reg = {}) {
  const ticketId = escapeHtml(reg.ticketId || "-");
  const fullName = escapeHtml(reg.fullName || "Calon Pelanggan");
  const phone = escapeHtml(reg.phone || "-");
  const email = escapeHtml(reg.email || "-");
  const pkg = escapeHtml(`${reg.packageName || "Paket Wifi AirPro"}${reg.packageSpeed ? ` (${reg.packageSpeed})` : ""}`);
  const priceStr = formatRupiah(reg.packagePrice || 0);
  const address = escapeHtml(reg.address || "-");
  const propertyType = escapeHtml(reg.propertyType || "Rumah Pribadi");
  const schedule = escapeHtml(reg.preferredSchedule || "Secepatnya");
  const refCode = escapeHtml(reg.referredByCode || "-");
  const createdStr = formatDateWIB(reg.createdAt || new Date().toISOString());

  const bodyHtml = `
    <p style="margin: 0 0 12px; font-size: 14px; color: #1e293b;">
      Ada pengajuan <strong>Pendaftaran Pasang Baru WiFi AirPro</strong> dari <strong>${fullName}</strong>!
    </p>
    <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 16px; margin: 16px 0;">
      <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 8px 0; color: #64748b; width: 40%;">Nomor Tiket</td>
          <td style="padding: 8px 0; font-weight: bold; color: #0284c7; font-family: monospace; text-align: right;">${ticketId}</td>
        </tr>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 8px 0; color: #64748b;">Nama Pemohon</td>
          <td style="padding: 8px 0; font-weight: bold; color: #0f172a; text-align: right;">${fullName}</td>
        </tr>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 8px 0; color: #64748b;">No. WhatsApp / HP</td>
          <td style="padding: 8px 0; font-weight: bold; color: #0f172a; font-family: monospace; text-align: right;">${phone}</td>
        </tr>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 8px 0; color: #64748b;">Email</td>
          <td style="padding: 8px 0; font-weight: bold; color: #0f172a; text-align: right;">${email}</td>
        </tr>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 8px 0; color: #64748b;">Paket Pilihan</td>
          <td style="padding: 8px 0; font-weight: bold; color: #0f172a; text-align: right;">${pkg} (${priceStr}/bln)</td>
        </tr>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 8px 0; color: #64748b;">Lokasi &amp; Tipe</td>
          <td style="padding: 8px 0; color: #1e293b; text-align: right;">${propertyType} &mdash; ${address}</td>
        </tr>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 8px 0; color: #64748b;">Jadwal Diinginkan</td>
          <td style="padding: 8px 0; color: #1e293b; text-align: right;">${schedule}</td>
        </tr>
        <tr>
          <td style="padding: 8px 0; color: #64748b;">Kode Referral / Waktu</td>
          <td style="padding: 8px 0; font-size: 12px; color: #334155; text-align: right;">${refCode} &bull; ${createdStr}</td>
        </tr>
      </table>
    </div>
  `;

  return wrapAshtaticEmailShell({
    bannerBg: "background-color: #0284c7; background: linear-gradient(135deg, #0284c7, #7c3aed);",
    bannerTitle: "PENDAFTARAN WIFI BARU",
    bannerSubtitle: `Tiket ${ticketId} &bull; ${pkg}`,
    bodyHtml
  });
}

export async function sendNewRegistrationEmail(reg, options = {}) {
  const { apiKey, fromEmail, adminEmail: toEmail } = resolveMailerConfig(options);

  const ticketId = reg?.ticketId || "-";
  const fullName = reg?.fullName || "Calon Pelanggan";
  const pkgSpeed = reg?.packageSpeed || "WiFi AirPro";
  const subject = `[DAFTAR BARU] ${fullName} - ${pkgSpeed} [${ticketId}]`;
  const html = buildNewRegistrationEmailHtml(reg);

  return dispatchResendApi({ apiKey, fromEmail, toEmail, subject, html });
}

/**
 * Bangun HTML email resmi notifikasi Laporan Gangguan Pelanggan
 */
export function buildNetworkReportEmailHtml(report = {}) {
  const reportId = escapeHtml(report.reportId || "-");
  const subId = escapeHtml(report.subscriptionId || report.ticketId || "-");
  const customerName = escapeHtml(report.customerName || "Pelanggan Ashtatic");
  const phone = escapeHtml(report.phone || "-");
  const categoryLabel = escapeHtml(report.categoryLabel || report.category || "Kendala Jaringan");
  const urgency = escapeHtml(String(report.urgency || "sedang").toUpperCase());
  const description = escapeHtml(report.description || "-");
  const createdStr = formatDateWIB(report.createdAt || new Date().toISOString());
  const isCritical = /darurat|mendesak|tinggi|mati/i.test(`${report.urgency || ""} ${report.category || ""}`);

  const bodyHtml = `
    <p style="margin: 0 0 12px; font-size: 14px; color: #1e293b;">
      Masuk tiket <strong>Laporan Gangguan Jaringan</strong> dari pelanggan <strong>${customerName}</strong>.
    </p>
    <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 16px; margin: 16px 0;">
      <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 8px 0; color: #64748b; width: 40%;">No. Tiket Laporan</td>
          <td style="padding: 8px 0; font-weight: bold; color: #e11d48; font-family: monospace; text-align: right;">${reportId}</td>
        </tr>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 8px 0; color: #64748b;">ID Langganan</td>
          <td style="padding: 8px 0; font-weight: bold; color: #0284c7; font-family: monospace; text-align: right;">${subId}</td>
        </tr>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 8px 0; color: #64748b;">Pelanggan &amp; WA</td>
          <td style="padding: 8px 0; font-weight: bold; color: #0f172a; text-align: right;">${customerName} (${phone})</td>
        </tr>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 8px 0; color: #64748b;">Kategori Kendala</td>
          <td style="padding: 8px 0; font-weight: bold; color: #0f172a; text-align: right;">${categoryLabel}</td>
        </tr>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 8px 0; color: #64748b;">Urgensi</td>
          <td style="padding: 8px 0; font-weight: bold; color: ${isCritical ? "#e11d48" : "#d97706"}; text-align: right;">${urgency}</td>
        </tr>
        <tr>
          <td style="padding: 8px 0; color: #64748b;">Waktu Laporan</td>
          <td style="padding: 8px 0; font-size: 12px; color: #334155; text-align: right;">${createdStr}</td>
        </tr>
      </table>
      <div style="margin-top: 12px; padding-top: 12px; border-top: 1px dashed #cbd5e1; font-size: 13px; color: #1e293b;">
        <strong>Rincian Keluhan:</strong><br />
        <span style="white-space: pre-line;">${description}</span>
      </div>
    </div>
  `;

  return wrapAshtaticEmailShell({
    bannerBg: isCritical
      ? "background-color: #e11d48; background: linear-gradient(135deg, #be123c, #ea580c);"
      : "background-color: #d97706; background: linear-gradient(135deg, #d97706, #e11d48);",
    bannerTitle: "LAPORAN GANGGUAN JARINGAN",
    bannerSubtitle: `${categoryLabel} &bull; Urgensi: ${urgency}`,
    bodyHtml
  });
}

export async function sendNetworkReportEmail(report, options = {}) {
  const { apiKey, fromEmail, adminEmail: toEmail } = resolveMailerConfig(options);

  const reportId = report?.reportId || "-";
  const customerName = report?.customerName || "Pelanggan";
  const cat = report?.categoryLabel || report?.category || "Gangguan";
  const isCritical = /darurat|mendesak|tinggi|mati/i.test(`${report?.urgency || ""} ${report?.category || ""}`);
  const subject = `${isCritical ? "[DARURAT]" : "[LAPORAN]"} ${cat} - ${customerName} [${reportId}]`;
  const html = buildNetworkReportEmailHtml(report);

  return dispatchResendApi({ apiKey, fromEmail, toEmail, subject, html });
}

/**
 * Bangun & Kirim Email Notifikasi ke Pelanggan saat Request WiFi / Laporan Gangguan Ditangani atau Disetujui
 */
export function buildReportStatusCustomerEmailHtml(payload = {}) {
  const customerName = escapeHtml(payload.customerName || "Pelanggan Ashtatic");
  const reportId = escapeHtml(payload.reportId || "-");
  const subId = escapeHtml(payload.subscriptionId || payload.ticketId || "-");
  const categoryLabel = escapeHtml(payload.categoryLabel || payload.category || "Layanan WiFi");
  const st = String(payload.status || "proses").toLowerCase();
  const isDone = st === "selesai";
  const technician = escapeHtml(payload.technician || "Tim Support & Teknisi Ashtatic");
  const visitDate = escapeHtml(payload.technicianVisitDate || "");
  const visitSlot = escapeHtml(payload.technicianVisitSlot || "");
  const adminNotes = escapeHtml(payload.adminNotes || (isDone ? "Penanganan selesai." : "Laporan sedang dalam proses penanganan."));
  const wifiUpdated = Boolean(payload.wifiUpdated);
  const newSSID = escapeHtml(payload.appliedWifiSSID || payload.wifiSSID || "");
  const newPass = escapeHtml(payload.appliedWifiPassword || payload.wifiPassword || "");

  const wifiBlock = wifiUpdated && newSSID
    ? `
      <div style="background: #ecfeff; border: 1px solid #06b6d4; border-radius: 10px; padding: 14px; margin: 14px 0;">
        <div style="font-size: 12px; font-weight: bold; color: #0e7490; text-transform: uppercase; margin-bottom: 6px;">
          Pengaturan WiFi Baru Telah Aktif di Profil &amp; Atur WiFi
        </div>
        <div style="font-size: 13px; color: #0f172a; font-family: monospace;">
          <strong>Nama WiFi (SSID):</strong> ${newSSID}<br />
          ${newPass ? `<strong>Kata Sandi Baru:</strong> ${newPass}` : ""}
        </div>
      </div>`
    : "";

  const bodyHtml = `
    <p style="margin: 0 0 12px; font-size: 15px; color: #1e293b;">
      Halo Bapak/Ibu <strong>${customerName}</strong>,
    </p>
    <p style="margin: 0 0 16px; font-size: 14px; color: #475569; line-height: 1.6;">
      ${wifiUpdated
        ? "Permintaan perubahan Nama/Sandi WiFi Anda telah <strong>disetujui Admin</strong> dan langsung diperbarui pada profil Portal Akun Anda."
        : isDone
          ? "Laporan layanan jaringan Anda telah <strong>selesai ditangani</strong> oleh tim kami."
          : "Laporan Anda saat ini <strong>sedang dalam penanganan</strong> tim teknisi kami."}
    </p>
    <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 16px; margin: 14px 0;">
      <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 8px 0; color: #64748b;">No. Tiket Laporan</td>
          <td style="padding: 8px 0; font-weight: bold; color: #0284c7; font-family: monospace; text-align: right;">${reportId}</td>
        </tr>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 8px 0; color: #64748b;">ID Langganan</td>
          <td style="padding: 8px 0; font-weight: bold; color: #0f172a; font-family: monospace; text-align: right;">${subId}</td>
        </tr>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 8px 0; color: #64748b;">Kategori</td>
          <td style="padding: 8px 0; font-weight: bold; color: #0f172a; text-align: right;">${categoryLabel}</td>
        </tr>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 8px 0; color: #64748b;">Petugas / Teknisi</td>
          <td style="padding: 8px 0; font-weight: bold; color: #0f172a; text-align: right;">${technician}</td>
        </tr>
        ${visitDate ? `
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 8px 0; color: #64748b;">Jadwal Kunjungan</td>
          <td style="padding: 8px 0; font-weight: bold; color: #0284c7; text-align: right;">${visitDate}${visitSlot ? ` (${visitSlot})` : ""}</td>
        </tr>` : ""}
        <tr>
          <td style="padding: 8px 0; color: #64748b;">Catatan Admin / Solusi</td>
          <td style="padding: 8px 0; color: #0f172a; text-align: right;">${adminNotes}</td>
        </tr>
      </table>
    </div>
    ${wifiBlock}
    <div style="text-align: center; margin: 20px 0;">
      <a href="https://ashtatic.netlify.app/akun" target="_blank" style="display: inline-block; background: #0284c7; color: #ffffff; text-decoration: none; font-weight: bold; font-size: 13px; padding: 12px 24px; border-radius: 10px;">
        Buka Portal Akun &amp; Beri Rating Teknisi
      </a>
    </div>
  `;

  return wrapAshtaticEmailShell({
    bannerBg: isDone
      ? "background-color: #16a34a; background: linear-gradient(135deg, #16a34a, #0284c7);"
      : "background-color: #0284c7; background: linear-gradient(135deg, #0284c7, #6366f1);",
    bannerTitle: wifiUpdated ? "PERMINTAAN WIFI DISETUJUI" : isDone ? "LAPORAN SELESAI DITANGANI" : "LAPORAN SEDANG DITANGANI",
    bannerSubtitle: `Tiket ${reportId} &bull; ${categoryLabel}`,
    bodyHtml
  });
}

export async function sendReportStatusCustomerEmail(payload, options = {}) {
  const { apiKey, fromEmail, adminEmail: fallbackAdminEmail } = resolveMailerConfig(options);
  const tag = payload?.wifiUpdated ? "[WIFI DISETUJUI]" : String(payload?.status || "").toLowerCase() === "selesai" ? "[LAPORAN SELESAI]" : "[UPDATE LAPORAN]";
  const subject = `${tag} Tiket ${payload?.reportId || "-"} - ${payload?.customerName || "Pelanggan Ashtatic"}`;
  const html = buildReportStatusCustomerEmailHtml(payload);

  return dispatchCustomerEmailWithFallback({
    apiKey,
    fromEmail,
    fallbackAdminEmail,
    requestedEmail: payload?.toEmail || payload?.email,
    subject,
    html
  });
}

/**
 * Bangun & Kirim Email Notifikasi ke Pelanggan saat Pengajuan Upgrade Paket (+ Bonus Netflix) Disetujui / Ditolak
 */
export function buildPackageUpgradeCustomerEmailHtml(payload = {}) {
  const customerName = escapeHtml(payload.customerName || "Pelanggan Ashtatic");
  const subId = escapeHtml(payload.subscriptionId || payload.ticketId || "-");
  const approve = Boolean(payload.approve);
  const pkgName = escapeHtml(payload.targetPackageName || payload.packageName || "Paket WiFi AirPro");
  const pkgSpeed = escapeHtml(payload.targetPackageSpeed || payload.packageSpeed || "-");
  const totalPrice = formatRupiah(payload.targetPackagePrice || payload.packagePrice || 0);
  const netflixLabel = payload.netflixLabel ? escapeHtml(payload.netflixLabel) : "";
  const netflixPrice = Number(payload.netflixAddonPrice || 0);
  const extraLabel = payload.extraAddonLabel ? escapeHtml(payload.extraAddonLabel) : "";
  const extraPrice = Number(payload.extraAddonPrice || 0);
  const nfCred = payload.netflixCredentials;
  const adminNote = escapeHtml(payload.adminNote || (approve ? "Perubahan paket langsung aktif di akun Anda." : "Silakan hubungi CS untuk informasi lebih lanjut."));

  const netflixRow = netflixLabel
    ? `
      <tr style="border-bottom: 1px solid #f1f5f9;">
        <td style="padding: 8px 0; color: #64748b;">Bonus Add-on Netflix</td>
        <td style="padding: 8px 0; font-weight: bold; color: #dc2626; text-align: right;">${netflixLabel}${netflixPrice > 0 ? ` (+ ${formatRupiah(netflixPrice)})` : ""}</td>
      </tr>`
    : "";
  const extraRow = extraLabel
    ? `
      <tr style="border-bottom: 1px solid #f1f5f9;">
        <td style="padding: 8px 0; color: #64748b;">Add-on Hiburan / Gaming</td>
        <td style="padding: 8px 0; font-weight: bold; color: #7c3aed; text-align: right;">${extraLabel}${extraPrice > 0 ? ` (+ ${formatRupiah(extraPrice)})` : ""}</td>
      </tr>`
    : "";
  const credNote = (approve && nfCred && (nfCred.email || nfCred.profileName))
    ? `<div style="background: #fff1f2; border: 1px solid #fda4af; border-radius: 10px; padding: 12px; margin: 12px 0; font-size: 12px; color: #881337;">
         <strong>Detail Brankas Akun Netflix Anda sudah siap di tab Profil Portal Akun!</strong><br />
         Email: <code>${escapeHtml(nfCred.email || "-")}</code> &bull; Profil: <strong>${escapeHtml(nfCred.profileName || "-")}</strong>
       </div>`
    : "";

  const bodyHtml = `
    <p style="margin: 0 0 12px; font-size: 15px; color: #1e293b;">
      Halo Bapak/Ibu <strong>${customerName}</strong>,
    </p>
    <p style="margin: 0 0 16px; font-size: 14px; color: #475569; line-height: 1.6;">
      Pengajuan perubahan paket WiFi${netflixLabel ? " &amp; Bonus Netflix" : ""} Anda untuk ID Langganan <strong>${subId}</strong> telah <strong>${approve ? "DISETUJUI &amp; DIAKTIFKAN" : "BELUM DAPAT DISETUJUI"}</strong>.
    </p>
    <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 16px; margin: 14px 0;">
      <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 8px 0; color: #64748b;">Paket WiFi Target</td>
          <td style="padding: 8px 0; font-weight: bold; color: #0f172a; text-align: right;">${pkgName} (${pkgSpeed})</td>
        </tr>
        ${netflixRow}
        ${extraRow}
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 8px 0; color: #64748b;">Total Tarif Baru</td>
          <td style="padding: 8px 0; font-weight: 900; color: ${approve ? "#16a34a" : "#0f172a"}; text-align: right;">${totalPrice} / bulan</td>
        </tr>
        <tr>
          <td style="padding: 8px 0; color: #64748b;">Catatan Admin</td>
          <td style="padding: 8px 0; color: #334155; text-align: right;">${adminNote}</td>
        </tr>
      </table>
    </div>
    ${credNote}
    <div style="text-align: center; margin: 20px 0;">
      <a href="https://ashtatic.netlify.app/akun" target="_blank" style="display: inline-block; background: #7c3aed; color: #ffffff; text-decoration: none; font-weight: bold; font-size: 13px; padding: 12px 24px; border-radius: 10px;">
        Lihat Paket Aktif di Portal Akun
      </a>
    </div>
  `;

  return wrapAshtaticEmailShell({
    bannerBg: approve
      ? "background-color: #16a34a; background: linear-gradient(135deg, #16a34a, #7c3aed);"
      : "background-color: #e11d48; background: linear-gradient(135deg, #be123c, #64748b);",
    bannerTitle: approve ? "PERUBAHAN PAKET DISETUJUI" : "PENGAJUAN PAKET DITOLAK",
    bannerSubtitle: `${pkgName}${netflixLabel ? ` + ${netflixLabel}` : ""}`,
    bodyHtml
  });
}

export async function sendPackageUpgradeCustomerEmail(payload, options = {}) {
  const { apiKey, fromEmail, adminEmail: fallbackAdminEmail } = resolveMailerConfig(options);
  const tag = payload?.approve ? "[UPGRADE DISETUJUI]" : "[INFO PENGAJUAN PAKET]";
  const subject = `${tag} ${payload?.customerName || "Pelanggan"} (${payload?.subscriptionId || payload?.ticketId || "-"})`;
  const html = buildPackageUpgradeCustomerEmailHtml(payload);

  return dispatchCustomerEmailWithFallback({
    apiKey,
    fromEmail,
    fallbackAdminEmail,
    requestedEmail: payload?.toEmail || payload?.email,
    subject,
    html
  });
}

/**
 * Bangun & Kirim Email Pengingat H-3 Masa Aktif Netflix / YouTube / Add-on
 * Berisi 2 tombol aksi nyata ("Lanjutkan Paket" & "Berhenti Paket Ini") menuju /akun
 */
export function buildAddonExpiryH3CustomerEmailHtml(payload = {}) {
  const customerName = escapeHtml(payload.customerName || "Pelanggan Ashtatic");
  const subId = escapeHtml(payload.subscriptionId || payload.ticketId || "-");
  const ticketId = encodeURIComponent(String(payload.ticketId || "").toUpperCase());
  const addonType = payload.addonType === "extra" ? "extra" : "netflix";
  const addonKey = encodeURIComponent(String(payload.addonKey || (addonType === "netflix" ? "p1u_1m" : "yt_1m")));
  const addonLabel = escapeHtml(payload.addonLabel || (addonType === "netflix" ? "Bonus Netflix" : "Add-on YouTube Premium"));
  const addonPrice = formatRupiah(payload.addonPrice || 0);
  const remDays = Math.max(0, Number(payload.remainingDays ?? 3));

  let expReadable = "-";
  if (payload.expiresAt) {
    const d = new Date(payload.expiresAt);
    if (!Number.isNaN(d.getTime())) {
      expReadable = d.toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" });
    }
  }

  const rawBase = String(payload.baseSiteUrl || "https://ashtatic.netlify.app").replace(/\/+$/, "");
  const continueUrl = `${rawBase}/api/notify/addon-decision-action?decision=continue&addonType=${addonType}&ticket=${ticketId}&addonKey=${addonKey}`;
  const stopUrl = `${rawBase}/api/notify/addon-decision-action?decision=stop&addonType=${addonType}&ticket=${ticketId}&addonKey=${addonKey}`;

  const countdownLine = remDays > 0
    ? `akan berakhir dalam <strong>${remDays} hari lagi</strong> (berakhir pada <strong>${escapeHtml(expReadable)}</strong>)`
    : `telah memasuki batas akhir masa aktif pada <strong>${escapeHtml(expReadable)}</strong>`;

  const bodyHtml = `
    <p style="margin: 0 0 12px; font-size: 15px; color: #1e293b;">
      Yth. Bapak/Ibu <strong>${customerName}</strong>,
    </p>
    <p style="margin: 0 0 16px; font-size: 14px; color: #475569; line-height: 1.65;">
      Kami informasikan bahwa masa aktif layanan tambahan <strong>${addonLabel}</strong> pada akun WiFi Ashtatic Anda (${subId}) ${countdownLine}.
    </p>
    <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 16px; margin: 14px 0;">
      <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 8px 0; color: #64748b;">ID Langganan</td>
          <td style="padding: 8px 0; font-weight: bold; color: #0284c7; font-family: monospace; text-align: right;">${subId}</td>
        </tr>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 8px 0; color: #64748b;">Paket Layanan Tambahan</td>
          <td style="padding: 8px 0; font-weight: bold; color: #0f172a; text-align: right;">${addonLabel}</td>
        </tr>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 8px 0; color: #64748b;">Biaya Perpanjangan</td>
          <td style="padding: 8px 0; font-weight: bold; color: #0f172a; text-align: right;">${addonPrice}</td>
        </tr>
        <tr>
          <td style="padding: 8px 0; color: #64748b;">Tanggal Berakhir</td>
          <td style="padding: 8px 0; font-weight: bold; color: #e11d48; text-align: right;">${escapeHtml(expReadable)}</td>
        </tr>
      </table>
    </div>
    <p style="margin: 0 0 16px; font-size: 13px; color: #475569; line-height: 1.6;">
      Silakan pilih salah satu keputusan di bawah ini. Pilihan Bapak/Ibu akan <strong>otomatis diproses</strong> oleh sistem layanan Ashtatic:
    </p>
    <div style="text-align: center; margin: 22px 0;">
      <a href="${continueUrl}" target="_blank" style="display: inline-block; background: #10b981; color: #022c22; text-decoration: none; font-weight: 900; font-size: 13px; padding: 13px 22px; border-radius: 10px; margin: 4px 6px;">
        &#10004; Lanjutkan Paket Ini
      </a>
      <a href="${stopUrl}" target="_blank" style="display: inline-block; background: #fff1f2; color: #be123c; border: 1.5px solid #fda4af; text-decoration: none; font-weight: bold; font-size: 13px; padding: 12px 22px; border-radius: 10px; margin: 4px 6px;">
        &#9632; Berhenti Paket Ini
      </a>
    </div>
    <p style="margin: 0; font-size: 12px; color: #64748b; line-height: 1.5; text-align: center;">
      Jika memilih <strong>Berhenti Paket Ini</strong>, layanan tambahan langsung dinonaktifkan dan tagihan bulan berikutnya otomatis tidak menagih paket ini lagi.
    </p>
  `;

  return wrapAshtaticEmailShell({
    bannerBg: addonType === "netflix"
      ? "background-color: #be123c; background: linear-gradient(135deg, #be123c, #0f172a);"
      : "background-color: #7c3aed; background: linear-gradient(135deg, #7c3aed, #0284c7);",
    bannerTitle: addonType === "netflix" ? "PENGINGAT MASA AKTIF NETFLIX (H-3)" : "PENGINGAT MASA AKTIF LAYANAN ADD-ON",
    bannerSubtitle: `${addonLabel} &bull; Konfirmasi Lanjutkan / Berhenti`,
    bodyHtml
  });
}

export async function sendAddonExpiryH3CustomerEmail(payload = {}, options = {}) {
  const { apiKey, fromEmail, adminEmail: fallbackAdminEmail } = resolveMailerConfig(options);
  const serviceLabel = payload?.addonLabel || (payload?.addonType === "extra" ? "YouTube / Add-on" : "Bonus Netflix");
  const subject = `[KONFIRMASI H-3] Masa Aktif ${serviceLabel} (${payload?.customerName || "Pelanggan"})`;
  const html = buildAddonExpiryH3CustomerEmailHtml(payload);

  return dispatchCustomerEmailWithFallback({
    apiKey,
    fromEmail,
    fallbackAdminEmail,
    requestedEmail: payload?.toEmail || payload?.email,
    subject,
    html
  });
}

/**
 * Notifikasi Email ke Admin saat Pelanggan Memilih Lanjutkan atau Berhenti Add-on H-3
 */
export async function sendAddonDecisionAdminEmail(payload = {}, options = {}) {
  const { apiKey, fromEmail, adminEmail } = resolveMailerConfig(options);
  const customerName = escapeHtml(payload.customerName || "Pelanggan");
  const subId = escapeHtml(payload.subscriptionId || payload.ticketId || "-");
  const phone = escapeHtml(payload.phone || "-");
  const addonLabel = escapeHtml(payload.addonLabel || "Paket Tambahan");
  const isContinue = payload.decision === "continue";
  const sourceLabel = payload.source === "email_h3_button" ? "Tombol Email H-3" : "Pop-up Akun H-3";
  const rawBase = String(payload.baseSiteUrl || "https://ashtatic.netlify.app").replace(/\/+$/, "");

  const subject = isContinue
    ? `[LANJUTKAN ADD-ON] ${payload.customerName || "Pelanggan"} - ${payload.addonLabel || "Netflix/YouTube"}`
    : `[BERHENTI ADD-ON] ${payload.customerName || "Pelanggan"} - ${payload.addonLabel || "Netflix/YouTube"}`;

  const bodyHtml = `
    <p style="margin: 0 0 12px; font-size: 14px; color: #1e293b;">
      Pelanggan <strong>${customerName}</strong> (${subId}) baru saja mengonfirmasi pilihan masa aktif layanan tambahan via <strong>${escapeHtml(sourceLabel)}</strong>:
    </p>
    <div style="background: ${isContinue ? "#ecfdf5" : "#fff1f2"}; border: 1px solid ${isContinue ? "#6ee7b7" : "#fda4af"}; border-radius: 10px; padding: 14px; margin: 14px 0; font-size: 13px; color: ${isContinue ? "#065f46" : "#9f1239"};">
      <strong>Keputusan Pelanggan: ${isContinue ? "LANJUTKAN PAKET (Permintaan Perpanjangan Paket)" : "BERHENTI PAKET (Layanan Dinonaktifkan Otomatis)"}</strong><br />
      Paket: <strong>${addonLabel}</strong><br />
      No. WhatsApp: <strong style="font-family: monospace;">${phone}</strong>
    </div>
  `;

  const html = wrapAshtaticEmailShell({
    bannerBg: isContinue
      ? "background-color: #059669; background: linear-gradient(135deg, #059669, #0284c7);"
      : "background-color: #e11d48; background: linear-gradient(135deg, #be123c, #475569);",
    bannerTitle: isContinue ? "KONFIRMASI LANJUTKAN ADD-ON H-3" : "PELANGGAN BERHENTI ADD-ON H-3",
    bannerSubtitle: `${addonLabel} &bull; ${subId}`,
    bodyHtml
  });

  return dispatchResendApi({
    apiKey,
    fromEmail,
    toEmail: adminEmail,
    subject,
    html
  });
}

/**
 * Bangun & Kirim Email Konfirmasi Final ke Pelanggan (tanpa tombol pilihan lagi)
 * setelah pelanggan mengklik Lanjutkan atau Berhenti pada email H-3.
 */
export function buildAddonDecisionReceiptCustomerEmailHtml(payload = {}) {
  const customerName = escapeHtml(payload.customerName || "Pelanggan Ashtatic");
  const subId = escapeHtml(payload.subscriptionId || payload.ticketId || "-");
  const addonLabel = escapeHtml(payload.addonLabel || (payload.addonType === "extra" ? "Add-on YouTube / Hiburan" : "Bonus Netflix"));
  const addonPrice = formatRupiah(payload.addonPrice || 0);
  const isContinue = payload.decision === "continue";
  const rawBase = String(payload.baseSiteUrl || "https://ashtatic.netlify.app").replace(/\/+$/, "");

  const statusText = isContinue
    ? "LANJUTKAN PAKET (Dalam Proses Aktivasi)"
    : "BERHENTI PAKET (Layanan Dinonaktifkan Otomatis)";

  const bodyHtml = `
    <p style="margin: 0 0 12px; font-size: 15px; color: #1e293b;">
      Yth. Bapak/Ibu <strong>${customerName}</strong>,
    </p>
    <p style="margin: 0 0 16px; font-size: 14px; color: #475569; line-height: 1.65;">
      Terima kasih. Konfirmasi Anda untuk layanan tambahan <strong>${addonLabel}</strong> telah kami terima dan <strong>terkunci otomatis</strong> di sistem layanan Ashtatic:
    </p>
    <div style="background: ${isContinue ? "#ecfdf5" : "#fff7ed"}; border: 1px solid ${isContinue ? "#6ee7b7" : "#fdba74"}; border-radius: 10px; padding: 16px; margin: 14px 0;">
      <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
        <tr style="border-bottom: 1px solid rgba(148,163,184,0.25);">
          <td style="padding: 8px 0; color: #64748b;">ID Langganan</td>
          <td style="padding: 8px 0; font-weight: bold; color: #0284c7; font-family: monospace; text-align: right;">${subId}</td>
        </tr>
        <tr style="border-bottom: 1px solid rgba(148,163,184,0.25);">
          <td style="padding: 8px 0; color: #64748b;">Paket Layanan</td>
          <td style="padding: 8px 0; font-weight: bold; color: #0f172a; text-align: right;">${addonLabel}</td>
        </tr>
        <tr style="border-bottom: 1px solid rgba(148,163,184,0.25);">
          <td style="padding: 8px 0; color: #64748b;">Tarif Paket</td>
          <td style="padding: 8px 0; font-weight: bold; color: #0f172a; text-align: right;">${addonPrice}</td>
        </tr>
        <tr>
          <td style="padding: 8px 0; color: #64748b;">Keputusan Final</td>
          <td style="padding: 8px 0; font-weight: bold; color: ${isContinue ? "#047857" : "#b45309"}; text-align: right;">${statusText}</td>
        </tr>
      </table>
    </div>
    <p style="margin: 0 0 16px; font-size: 13px; color: #475569; line-height: 1.6;">
      ${isContinue
        ? "Tim layanan kami akan segera memproses aktivasi perpanjangan paket Anda. Tombol pilihan sebelumnya otomatis sudah dikunci oleh sistem."
        : "Layanan tambahan ini sudah dihentikan dan tagihan periode berikutnya tidak lagi menambahkan biaya paket ini. Tombol pilihan sebelumnya otomatis sudah dikunci oleh sistem."}
    </p>
    <div style="text-align: center; margin: 18px 0;">
      <a href="${rawBase}/akun" target="_blank" style="display: inline-block; background: #0284c7; color: #ffffff; text-decoration: none; font-weight: bold; font-size: 13px; padding: 11px 22px; border-radius: 10px;">
        Lihat Status Akun Saya
      </a>
    </div>
  `;

  return wrapAshtaticEmailShell({
    bannerBg: isContinue
      ? "background-color: #059669; background: linear-gradient(135deg, #059669, #0284c7);"
      : "background-color: #d97706; background: linear-gradient(135deg, #b45309, #334155);",
    bannerTitle: isContinue ? "KONFIRMASI LANJUTKAN PAKET DITERIMA" : "KONFIRMASI BERHENTI PAKET DITERIMA",
    bannerSubtitle: `${addonLabel} &bull; Pilihan Terkunci Otomatis`,
    bodyHtml
  });
}

export async function sendAddonDecisionReceiptCustomerEmail(payload = {}, options = {}) {
  const cleanRequested = String(payload?.toEmail || payload?.email || "").trim();
  if (!cleanRequested || !cleanRequested.includes("@")) {
    return { success: false, skipped: true, reason: "Customer email not provided" };
  }
  const { apiKey, fromEmail, adminEmail: fallbackAdminEmail } = resolveMailerConfig(options);
  const serviceLabel = payload?.addonLabel || (payload?.addonType === "extra" ? "YouTube / Add-on" : "Bonus Netflix");
  const subject = payload?.decision === "continue"
    ? `[TERKONFIRMASI] Lanjutkan ${serviceLabel} (${payload?.subscriptionId || payload?.ticketId || ""})`
    : `[TERKONFIRMASI] Berhenti ${serviceLabel} (${payload?.subscriptionId || payload?.ticketId || ""})`;
  const html = buildAddonDecisionReceiptCustomerEmailHtml(payload);

  return dispatchCustomerEmailWithFallback({
    apiKey,
    fromEmail,
    fallbackAdminEmail,
    requestedEmail: cleanRequested,
    subject,
    html
  });
}

// ============================================================================
// EMAIL NOTIFIKASI LIVE CHAT CUSTOMER SERVICE (WHATSAPP-STYLE)
// ============================================================================

function resolveCsAdminEmail(options = {}) {
  return String(
    options.csAdminEmail ||
    options.adminEmail ||
    options.toEmail ||
    process.env.CS_ADMIN_EMAIL ||
    process.env.ADMIN_NOTIFY_EMAIL ||
    ""
  ).trim();
}

function buildCsTranscriptRowsHtml(messages = []) {
  const list = Array.isArray(messages) ? messages : [];
  if (list.length === 0) {
    return `<div style="padding: 12px; text-align: center; color: #64748b; font-size: 13px;">Tidak ada riwayat pesan.</div>`;
  }
  return list.map((m) => {
    const isAdminMsg = String(m?.sender || "").toLowerCase() === "admin";
    const senderLabel = escapeHtml(m?.senderName || (isAdminMsg ? "Admin CS Ashtatic" : "Pelanggan"));
    const msgText = escapeHtml(m?.text || "").replace(/\n/g, "<br />");
    const timeLabel = m?.createdAtIso ? formatDateWIB(m.createdAtIso) : "-";
    const quote = m?.replyTo && m.replyTo.text
      ? `<div style="background: rgba(15, 23, 42, 0.06); border-left: 3px solid ${isAdminMsg ? "#059669" : "#0284c7"}; padding: 6px 10px; border-radius: 6px; margin-bottom: 6px; font-size: 11px; color: #475569;">
           <strong>Membalas ${escapeHtml(m.replyTo.senderName || "Pesan")}:</strong><br />
           <span>${escapeHtml(String(m.replyTo.text).slice(0, 140))}</span>
         </div>`
      : "";
    return `
      <div style="margin-bottom: 10px; padding: 11px 14px; border-radius: 10px; background: ${isAdminMsg ? "#ecfdf5" : "#f1f5f9"}; border: 1px solid ${isAdminMsg ? "#a7f3d0" : "#cbd5e1"};">
        <div style="font-size: 11px; font-weight: bold; color: ${isAdminMsg ? "#047857" : "#0369a1"}; margin-bottom: 4px;">
          ${senderLabel} <span style="font-weight: normal; color: #64748b;">&bull; ${escapeHtml(timeLabel)}</span>
        </div>
        ${quote}
        <div style="font-size: 13px; color: #0f172a; line-height: 1.55;">${msgText}</div>
      </div>
    `;
  }).join("");
}

/**
 * 1. Notifikasi langsung ke Admin (ADMIN_NOTIFY_EMAIL) tiap ada pesan baru dari pelanggan.
 */
export async function sendCsNewMessageAdminEmail(payload = {}, options = {}) {
  const { apiKey, fromEmail } = resolveMailerConfig(options);
  const toEmail = resolveCsAdminEmail(options);
  const customerName = escapeHtml(payload.customerName || "Pelanggan");
  const subId = escapeHtml(payload.subscriptionId || payload.ticketId || "-");
  const phone = escapeHtml(payload.customerPhone || "-");
  const custEmail = escapeHtml(payload.customerEmail || "-");
  const msgText = escapeHtml(payload.messageText || "").replace(/\n/g, "<br />");
  const rawBase = String(payload.baseSiteUrl || "https://ashtatic.netlify.app").replace(/\/+$/, "");
  const quoteHtml = payload.replyTo && payload.replyTo.text
    ? `<div style="background: #f1f5f9; border-left: 3px solid #0284c7; padding: 8px 12px; border-radius: 6px; margin-bottom: 10px; font-size: 12px; color: #475569;">
         <strong>Membalas ${escapeHtml(payload.replyTo.senderName || "Pesan")}:</strong><br />
         ${escapeHtml(String(payload.replyTo.text).slice(0, 180))}
       </div>`
    : "";

  const html = wrapAshtaticEmailShell({
    bannerBg: "background-color: #059669; background: linear-gradient(135deg, #059669, #0284c7);",
    bannerTitle: "PESAN CUSTOMER SERVICE BARU",
    bannerSubtitle: `${customerName} &bull; ${subId}`,
    bodyHtml: `
      <p style="margin: 0 0 12px; font-size: 14px; color: #1e293b;">
        Ada pesan baru masuk di fitur <strong>Customer Service Live Chat</strong> dari pelanggan:
      </p>
      <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 14px; margin-bottom: 14px; font-size: 12px; color: #334155;">
        Nama: <strong>${customerName}</strong><br />
        ID Langganan: <strong style="font-family: monospace; color: #0284c7;">${subId}</strong><br />
        No. HP/WA: <strong style="font-family: monospace;">${phone}</strong><br />
        Email Pelanggan: <strong>${custEmail}</strong>
      </div>
      <div style="background: #ecfeff; border: 1px solid #67e8f9; border-radius: 10px; padding: 14px; margin-bottom: 18px;">
        ${quoteHtml}
        <div style="font-size: 14px; color: #0f172a; line-height: 1.6;">${msgText}</div>
      </div>
      <div style="text-align: center; margin: 18px 0;">
        <a href="${rawBase}/admin" target="_blank" style="display: inline-block; background: #059669; color: #ffffff; text-decoration: none; font-weight: bold; font-size: 13px; padding: 12px 24px; border-radius: 10px;">
          Balas Pesan di Panel Admin
        </a>
      </div>
    `
  });

  return dispatchResendApi({
    apiKey,
    fromEmail,
    toEmail,
    subject: `[CS MASUK] ${payload.customerName || "Pelanggan"} (${payload.subscriptionId || payload.ticketId || ""})`,
    html
  });
}

/**
 * 2. Pengingat 2 menit belum dibalas:
 *    - waitingFor === "admin"    -> kirim ke ADMIN_NOTIFY_EMAIL
 *    - waitingFor === "customer" -> kirim ke email pelanggan
 */
export async function sendCsUnrepliedReminderEmail(payload = {}, options = {}) {
  const { apiKey, fromEmail } = resolveMailerConfig(options);
  const adminEmail = resolveCsAdminEmail(options);
  const waitingFor = payload.waitingFor === "customer" ? "customer" : "admin";
  const customerName = escapeHtml(payload.customerName || "Pelanggan");
  const subId = escapeHtml(payload.subscriptionId || payload.ticketId || "-");
  const phone = escapeHtml(payload.customerPhone || "-");
  const lastMsg = escapeHtml(payload.lastMessageText || "-").replace(/\n/g, "<br />");
  const rawBase = String(payload.baseSiteUrl || "https://ashtatic.netlify.app").replace(/\/+$/, "");

  if (waitingFor === "admin") {
    const html = wrapAshtaticEmailShell({
      bannerBg: "background-color: #d97706; background: linear-gradient(135deg, #d97706, #dc2626);",
      bannerTitle: "REMINDER CS (2 MENIT BELUM DIBALAS)",
      bannerSubtitle: `Menunggu Balasan Admin &bull; ${customerName}`,
      bodyHtml: `
        <p style="margin: 0 0 12px; font-size: 14px; color: #1e293b;">
          Pesan Customer Service dari <strong>${customerName}</strong> (${subId} &bull; ${phone}) sudah <strong>lebih dari 2 menit belum mendapat balasan Admin</strong>.
        </p>
        <div style="background: #fffbeb; border: 1px solid #fde68a; border-radius: 10px; padding: 14px; margin: 14px 0; font-size: 13px; color: #78350f;">
          <strong>Pesan Terakhir Pelanggan:</strong><br />
          <div style="margin-top: 6px; color: #0f172a;">${lastMsg}</div>
        </div>
        <div style="text-align: center; margin: 18px 0;">
          <a href="${rawBase}/admin" target="_blank" style="display: inline-block; background: #d97706; color: #ffffff; text-decoration: none; font-weight: bold; font-size: 13px; padding: 12px 24px; border-radius: 10px;">
            Buka Panel Admin &amp; Balas Sekarang
          </a>
        </div>
      `
    });
    return dispatchResendApi({
      apiKey,
      fromEmail,
      toEmail: adminEmail,
      subject: `[CS 2 MENIT] Pesan ${payload.customerName || "Pelanggan"} Belum Dibalas Admin`,
      html
    });
  }

  // waitingFor === "customer"
  const cleanCustomerEmail = String(payload.customerEmail || "").trim();
  if (!cleanCustomerEmail || !cleanCustomerEmail.includes("@")) {
    return { success: false, skipped: true, reason: "Customer email missing for 2m reminder" };
  }

  const html = wrapAshtaticEmailShell({
    bannerBg: "background-color: #0284c7; background: linear-gradient(135deg, #0284c7, #059669);",
    bannerTitle: "PESAN CUSTOMER SERVICE MENUNGGU BALASAN",
    bannerSubtitle: `Halo ${customerName}, Admin telah membalas pesan Anda`,
    bodyHtml: `
      <p style="margin: 0 0 12px; font-size: 14px; color: #1e293b;">
        Yth. Bapak/Ibu <strong>${customerName}</strong> (${subId}),
      </p>
      <p style="margin: 0 0 14px; font-size: 14px; color: #475569; line-height: 1.6;">
        Tim Customer Service kami sudah membalas chat Anda lebih dari 2 menit yang lalu dan masih menunggu balasan Anda:
      </p>
      <div style="background: #ecfdf5; border: 1px solid #6ee7b7; border-radius: 10px; padding: 14px; margin: 14px 0; font-size: 13px; color: #064e3b;">
        <strong>Balasan Terakhir Customer Service:</strong><br />
        <div style="margin-top: 6px; color: #0f172a;">${lastMsg}</div>
      </div>
      <div style="background: #fff7ed; border: 1px solid #fdba74; border-radius: 10px; padding: 12px; margin-bottom: 16px; font-size: 12px; color: #9a3412;">
        <strong>Info Otomatis:</strong> Apabila belum ada balasan sampai <strong>5 menit</strong> sejak balasan admin, sesi percakapan akan diakhiri otomatis dan transkrip lengkap dikirim ke email Anda.
      </div>
      <div style="text-align: center; margin: 18px 0;">
        <a href="${rawBase}/akun" target="_blank" style="display: inline-block; background: #059669; color: #ffffff; text-decoration: none; font-weight: bold; font-size: 13px; padding: 12px 24px; border-radius: 10px;">
          Balas Pesan di Portal Akun
        </a>
      </div>
    `
  });

  return dispatchCustomerEmailWithFallback({
    apiKey,
    fromEmail,
    fallbackAdminEmail: adminEmail,
    requestedEmail: cleanCustomerEmail,
    subject: `[CS ASHTATIC] Menunggu Balasan Anda (${payload.subscriptionId || payload.ticketId || ""})`,
    html
  });
}

/**
 * 3. Email Transkrip Percakapan Diakhiri (Otomatis 5 Menit / Manual):
 *    - Dikirim ke email pelanggan dengan salinan ringkas ke Admin.
 */
export async function sendCsConversationEndedEmail(payload = {}, options = {}) {
  const { apiKey, fromEmail } = resolveMailerConfig(options);
  const adminEmail = resolveCsAdminEmail(options);
  const customerName = escapeHtml(payload.customerName || "Pelanggan");
  const subId = escapeHtml(payload.subscriptionId || payload.ticketId || "-");
  const endReason = payload.endReason === "timeout_5m"
    ? "Percakapan diakhiri otomatis karena tidak ada balasan pelanggan selama 5 menit."
    : payload.endReason === "customer_closed"
      ? "Percakapan diakhiri oleh pelanggan."
      : "Percakapan telah diselesaikan dan diakhiri oleh tim Customer Service.";
  const transcriptHtml = buildCsTranscriptRowsHtml(payload.messages || []);
  const rawBase = String(payload.baseSiteUrl || "https://ashtatic.netlify.app").replace(/\/+$/, "");

  const buildShell = (forAdmin = false) => wrapAshtaticEmailShell({
    bannerBg: "background-color: #334155; background: linear-gradient(135deg, #0f172a, #0284c7);",
    bannerTitle: "PERCAKAPAN CUSTOMER SERVICE DIAKHIRI",
    bannerSubtitle: `${customerName} &bull; ${subId}`,
    bodyHtml: `
      <p style="margin: 0 0 12px; font-size: 14px; color: #1e293b;">
        ${forAdmin
          ? `Sesi Customer Service dengan pelanggan <strong>${customerName}</strong> (${subId}) telah diakhiri dan data percakapan telah dihapus permanen dari database live chat.`
          : `Yth. Bapak/Ibu <strong>${customerName}</strong> (${subId}), sesi percakapan Customer Service Anda telah berakhir.`}
      </p>
      <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 10px; padding: 12px 14px; margin-bottom: 16px; font-size: 12px; color: #334155;">
        <strong>Keterangan:</strong> ${escapeHtml(endReason)}<br />
        <strong>Total Pesan:</strong> ${Array.isArray(payload.messages) ? payload.messages.length : 0} pesan
      </div>
      <div style="font-size: 13px; font-weight: bold; color: #0f172a; margin-bottom: 10px;">
        Riwayat Lengkap Percakapan:
      </div>
      <div>${transcriptHtml}</div>
      <div style="text-align: center; margin: 20px 0;">
        <a href="${rawBase}/${forAdmin ? "admin" : "akun"}" target="_blank" style="display: inline-block; background: #0284c7; color: #ffffff; text-decoration: none; font-weight: bold; font-size: 13px; padding: 11px 22px; border-radius: 10px;">
          ${forAdmin ? "Buka Panel Admin" : "Buka Portal Akun Saya"}
        </a>
      </div>
    `
  });

  const cleanCustomerEmail = String(payload.customerEmail || "").trim();
  const customerResult = (cleanCustomerEmail && cleanCustomerEmail.includes("@"))
    ? await dispatchCustomerEmailWithFallback({
        apiKey,
        fromEmail,
        fallbackAdminEmail: adminEmail,
        requestedEmail: cleanCustomerEmail,
        subject: `[CS SELESAI] Transkrip Percakapan Customer Service (${payload.subscriptionId || payload.ticketId || ""})`,
        html: buildShell(false)
      })
    : { success: false, skipped: true, reason: "Customer email missing" };

  const adminResult = await dispatchResendApi({
    apiKey,
    fromEmail,
    toEmail: adminEmail,
    subject: `[ARSIP CS DIAKHIRI] ${payload.customerName || "Pelanggan"} (${payload.subscriptionId || payload.ticketId || ""})`,
    html: buildShell(true)
  });

  return {
    success: Boolean(customerResult.success || adminResult.success),
    customerResult,
    adminResult
  };
}

/**
 * Email Broadcast Pengumuman Resmi / Maintenance / Promo ke Pelanggan via Resend
 */
export async function sendBroadcastAnnouncementEmail(payload = {}, options = {}) {
  const cleanRequested = String(payload?.toEmail || payload?.email || "").trim();
  if (!cleanRequested || !cleanRequested.includes("@")) {
    return { success: false, skipped: true, reason: "Customer email not provided" };
  }
  const { apiKey, fromEmail, adminEmail: fallbackAdminEmail } = resolveMailerConfig(options);
  const category = String(payload?.category || "info").toLowerCase();
  const title = escapeHtml(payload?.title || "Pengumuman Resmi Ashtatic");
  const messageHtml = escapeHtml(payload?.message || "").replace(/\n/g, "<br />");
  const customerName = escapeHtml(payload?.customerName || "Pelanggan Setia");
  const subId = escapeHtml(payload?.subscriptionId || payload?.ticketId || "");
  const targetLabel = escapeHtml(payload?.targetLabel || "Seluruh Pelanggan");
  const rawBase = String(payload?.baseSiteUrl || "https://ashtatic.netlify.app").replace(/\/+$/, "");

  const bannerByCat = {
    maintenance: "background-color: #d97706; background: linear-gradient(135deg, #b45309, #f59e0b);",
    warning: "background-color: #dc2626; background: linear-gradient(135deg, #991b1b, #ef4444);",
    promo: "background-color: #059669; background: linear-gradient(135deg, #047857, #06b6d4);",
    info: "background-color: #0284c7; background: linear-gradient(135deg, #0369a1, #2563eb);"
  };
  const labelByCat = {
    maintenance: "PEMELIHARAAN JARINGAN",
    warning: "PERINGATAN PENTING",
    promo: "PROMO & PENAWARAN",
    info: "PENGUMUMAN RESMI"
  };

  const subject = `[${labelByCat[category] || "INFO ASHTATIC"}] ${payload?.title || "Informasi Pelanggan"}`;
  const html = wrapAshtaticEmailShell({
    bannerBg: bannerByCat[category] || bannerByCat.info,
    bannerTitle: labelByCat[category] || "PENGUMUMAN RESMI",
    bannerSubtitle: payload?.title || "Informasi Layanan WiFi AirPro",
    bodyHtml: `
      <p style="margin: 0 0 12px; font-size: 14px; color: #1e293b;">
        Yth. Bapak/Ibu <strong>${customerName}</strong>${subId ? ` (${subId})` : ""},
      </p>
      <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-left: 4px solid #0284c7; border-radius: 10px; padding: 14px 16px; margin-bottom: 16px;">
        <div style="font-size: 15px; font-weight: bold; color: #0f172a; margin-bottom: 6px;">${title}</div>
        <div style="font-size: 13px; color: #334155; line-height: 1.6;">${messageHtml}</div>
      </div>
      <div style="font-size: 11px; color: #64748b; margin-bottom: 18px;">
        <strong>Target Penerima:</strong> ${targetLabel}
      </div>
      <div style="text-align: center; margin: 18px 0;">
        <a href="${rawBase}/akun" target="_blank" style="display: inline-block; background: #0284c7; color: #ffffff; text-decoration: none; font-weight: bold; font-size: 13px; padding: 11px 22px; border-radius: 10px;">
          Buka Portal Akun Pelanggan
        </a>
      </div>
    `
  });

  return dispatchCustomerEmailWithFallback({
    apiKey,
    fromEmail,
    fallbackAdminEmail,
    requestedEmail: cleanRequested,
    subject,
    html
  });
}
