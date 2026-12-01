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
  const yearNow = new Date().getFullYear();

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

    <!-- Banner Status Pembayaran Berhasil -->
    <div style="background-color: #0284c7; background: linear-gradient(135deg, #16a34a, #0284c7); padding: 22px 25px; text-align: center; color: #ffffff;">
      <h2 style="margin: 0; font-size: 22px; letter-spacing: 0.5px;">PEMBAYARAN BERHASIL</h2>
      <p style="margin: 6px 0 0; opacity: 0.95; font-size: 13px;">Notifikasi &amp; Bukti Pembayaran Tagihan WiFi AirPro (LUNAS)</p>
    </div>

    <!-- Isi Pesan & Rincian Transaksi -->
    <div style="padding: 28px 25px;">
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
        Pelanggan dapat melihat struk digital, riwayat transaksi, maupun mengatur nama &amp; sandi WiFi kapan saja melalui Portal Akun di
        <a href="https://ashtatic.netlify.app/akun" target="_blank" style="color: #0284c7; font-weight: bold; text-decoration: none;">ashtatic.netlify.app/akun</a>.
      </p>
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
 * Kirim Email Notifikasi Pembayaran Berhasil via Resend API
 */
export async function sendPaymentSuccessEmail(payment, options = {}) {
  const apiKey = options.apiKey || process.env.RESEND_API_KEY || "";
  const rawFrom = options.fromEmail || process.env.RESEND_FROM_EMAIL || "onboarding@resend.dev";
  const fromEmail = rawFrom.includes("<") ? rawFrom : `Ashtatic Internet Solution <${rawFrom}>`;
  const toEmail = options.toEmail || process.env.ADMIN_NOTIFY_EMAIL || "ridhosandhika18022022@gmail.com";

  if (!apiKey) {
    console.warn("⚠️ RESEND_API_KEY belum diatur. Melewati pengiriman email notifikasi.");
    return { success: false, skipped: true, reason: "RESEND_API_KEY missing" };
  }

  const refId = payment?.referenceId || "-";
  const customerName = payment?.fullName || "Pelanggan Ashtatic";
  const period = payment?.monthLabel || payment?.billingMonth || "";
  const totalStr = formatRupiah(payment?.amount || 0);

  const subject = `[LUNAS] Pembayaran WiFi ${customerName}${period ? ` (${period})` : ""} - ${totalStr} [${refId}]`;
  const html = buildPaymentSuccessEmailHtml(payment);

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

    console.log(`✅ Email notifikasi LUNAS terkirim ke ${toEmail} (ID: ${result.id}) untuk ${refId}`);
    return { success: true, emailId: result.id, to: toEmail };
  } catch (err) {
    console.error("❌ Exception kirim email Resend:", err.message);
    return { success: false, error: err.message };
  }
}
