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
  const baseAmount = Number(payment.baseAmount || Math.max(0, totalAmount - lateFee));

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
        ${lateFeeRow}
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
  const lateFee = Number(reminder.lateFee || 0);
  const totalAmount = Number(reminder.totalAmount || baseAmount + lateFee);
  const isOverdue = Boolean(reminder.isLate || lateFee > 0);
  const isIsolated = Boolean(reminder.isolated);

  const statusNoteHtml = isIsolated
    ? `<div style="background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; padding: 12px 14px; border-radius: 10px; font-size: 13px; margin-bottom: 16px;">
         <strong>STATUS LAYANAN: TERISOLIR SEMENTARA.</strong> Mohon segera selesaikan tagihan agar koneksi WiFi AirPro Anda kembali aktif normal secara otomatis.
       </div>`
    : isOverdue
      ? `<div style="background: #fff1f2; border: 1px solid #fda4af; color: #9f1239; padding: 12px 14px; border-radius: 10px; font-size: 13px; margin-bottom: 16px;">
           Tagihan periode ini telah melewati batas jatuh tempo <strong>tanggal 15</strong> sehingga dikenakan tambahan denda keterlambatan <strong>Rp 5.000</strong>.
         </div>`
      : `<div style="background: #fffbeb; border: 1px solid #fde68a; color: #92400e; padding: 12px 14px; border-radius: 10px; font-size: 13px; margin-bottom: 16px;">
           Mohon lakukan pembayaran sebelum <strong>${dueDate}</strong> untuk menghindari denda keterlambatan sebesar <strong>Rp 5.000</strong>.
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

async function dispatchResendApi({ apiKey, fromEmail, toEmail, subject, html }) {
  if (!apiKey) {
    console.warn("⚠️ RESEND_API_KEY belum diatur. Melewati pengiriman email.");
    return { success: false, skipped: true, reason: "RESEND_API_KEY missing" };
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
  const apiKey = options.apiKey || process.env.RESEND_API_KEY || "";
  const rawFrom = options.fromEmail || process.env.RESEND_FROM_EMAIL || "onboarding@resend.dev";
  const fromEmail = rawFrom.includes("<") ? rawFrom : `Ashtatic Internet Solution <${rawFrom}>`;
  const toEmail = options.toEmail || process.env.ADMIN_NOTIFY_EMAIL || "ridhosandhika18022022@gmail.com";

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

/**
 * Kirim Email Pengingat Tagihan WiFi via Resend API (jika domain pengirim masih onboarding@resend.dev, otomatis fallback ke ADMIN_NOTIFY_EMAIL bila perlu)
 */
export async function sendPaymentReminderEmail(reminder, options = {}) {
  const apiKey = options.apiKey || process.env.RESEND_API_KEY || "";
  const rawFrom = options.fromEmail || process.env.RESEND_FROM_EMAIL || "onboarding@resend.dev";
  const fromEmail = rawFrom.includes("<") ? rawFrom : `Ashtatic Internet Solution <${rawFrom}>`;
  const fallbackAdminEmail = options.adminEmail || process.env.ADMIN_NOTIFY_EMAIL || "ridhosandhika18022022@gmail.com";
  const requestedEmail = String(reminder?.toEmail || reminder?.email || "").trim();
  const targetEmail = (requestedEmail && requestedEmail.includes("@")) ? requestedEmail : fallbackAdminEmail;

  const customerName = reminder?.fullName || "Pelanggan Ashtatic";
  const period = reminder?.monthLabel || reminder?.billingMonth || "";
  const totalStr = formatRupiah(reminder?.totalAmount || reminder?.baseAmount || 0);
  const tag = reminder?.isolated ? "[ISOLIR]" : (reminder?.isLate ? "[JATUH TEMPO]" : "[PENGINGAT TAGIHAN]");

  const subject = `${tag} Tagihan WiFi ${customerName}${period ? ` (${period})` : ""} - ${totalStr}`;
  const html = buildPaymentReminderEmailHtml(reminder);

  let res = await dispatchResendApi({ apiKey, fromEmail, toEmail: targetEmail, subject, html });

  // Jika pengirim masih onboarding@resend.dev & Resend membatasi tujuan selain email pemilik akun, kirim salinan ke ADMIN_NOTIFY_EMAIL
  if (!res.success && targetEmail !== fallbackAdminEmail && String(res.error || "").toLowerCase().includes("only send testing emails")) {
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
    <div style="text-align: center; margin: 20px 0;">
      <a href="https://ashtatic.netlify.app/admin" target="_blank" style="display: inline-block; background: #0284c7; color: #ffffff; text-decoration: none; font-weight: bold; font-size: 13px; padding: 12px 24px; border-radius: 10px;">
        Buka Panel Admin Ashtatic
      </a>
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
  const apiKey = options.apiKey || process.env.RESEND_API_KEY || "";
  const rawFrom = options.fromEmail || process.env.RESEND_FROM_EMAIL || "onboarding@resend.dev";
  const fromEmail = rawFrom.includes("<") ? rawFrom : `Ashtatic Internet Solution <${rawFrom}>`;
  const toEmail = options.toEmail || process.env.ADMIN_NOTIFY_EMAIL || "ridhosandhika18022022@gmail.com";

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
    <div style="text-align: center; margin: 20px 0;">
      <a href="https://ashtatic.netlify.app/admin" target="_blank" style="display: inline-block; background: #e11d48; color: #ffffff; text-decoration: none; font-weight: bold; font-size: 13px; padding: 12px 24px; border-radius: 10px;">
        Tindak Lanjuti di Panel Admin
      </a>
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
  const apiKey = options.apiKey || process.env.RESEND_API_KEY || "";
  const rawFrom = options.fromEmail || process.env.RESEND_FROM_EMAIL || "onboarding@resend.dev";
  const fromEmail = rawFrom.includes("<") ? rawFrom : `Ashtatic Internet Solution <${rawFrom}>`;
  const toEmail = options.toEmail || process.env.ADMIN_NOTIFY_EMAIL || "ridhosandhika18022022@gmail.com";

  const reportId = report?.reportId || "-";
  const customerName = report?.customerName || "Pelanggan";
  const cat = report?.categoryLabel || report?.category || "Gangguan";
  const isCritical = /darurat|mendesak|tinggi|mati/i.test(`${report?.urgency || ""} ${report?.category || ""}`);
  const subject = `${isCritical ? "[DARURAT]" : "[LAPORAN]"} ${cat} - ${customerName} [${reportId}]`;
  const html = buildNetworkReportEmailHtml(report);

  return dispatchResendApi({ apiKey, fromEmail, toEmail, subject, html });
}
