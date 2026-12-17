import nodemailer from "nodemailer";
import {
  getSiteName,
  getSiteUrl,
  isSmtpConfigured,
  loadEnvLocal,
} from "./site-config.mjs";

let cachedTransport = null;

function getTransport() {
  loadEnvLocal();
  if (cachedTransport) return cachedTransport;
  const port = Number(process.env.SMTP_PORT || 587);
  cachedTransport = nodemailer.createTransport({
    host: process.env.SMTP_HOST.trim(),
    port,
    secure: port === 465,
    requireTLS: port !== 465,
    auth: {
      user: process.env.SMTP_USER.trim(),
      pass: process.env.SMTP_PASS.trim(),
    },
  });
  return cachedTransport;
}

export async function sendPasswordResetEmail({ to, name, token }) {
  loadEnvLocal();
  const siteName = getSiteName();
  const siteUrl = getSiteUrl();
  const resetUrl = `${siteUrl}/reset-password?token=${encodeURIComponent(token)}`;
  const recipientName = (name || "there").trim();

  const subject = `${siteName} — Reset your password`;
  const text = [
    `Hi ${recipientName},`,
    "",
    `We received a request to reset the password for your ${siteName} account.`,
    "Open the link below within 30 minutes to choose a new password:",
    "",
    resetUrl,
    "",
    "This link works once and expires in 30 minutes.",
    "If you did not request a password reset, you can safely ignore this email.",
  ].join("\n");

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #1a1918; line-height: 1.5; max-width: 520px;">
      <p>Hi ${escapeHtml(recipientName)},</p>
      <p>We received a request to reset the password for your ${escapeHtml(siteName)} account.</p>
      <p style="margin: 20px 0;">
        <a href="${escapeHtml(resetUrl)}" style="background:#b45309;color:#ffffff;padding:10px 18px;border-radius:6px;text-decoration:none;font-weight:600;display:inline-block;">
          Reset password
        </a>
      </p>
      <p style="font-size:13px;color:#57534e;">Or copy and paste this URL into your browser:<br>${escapeHtml(resetUrl)}</p>
      <p style="font-size:13px;color:#57534e;">This link works once and expires in 30 minutes. If you did not request a password reset, you can ignore this email.</p>
    </div>
  `.trim();

  if (!isSmtpConfigured()) {
    if (process.env.NODE_ENV !== "production") {
      console.info(
        `[DEV EMAIL] To: ${to}\nSubject: ${subject}\n${text}`,
      );
      return { delivered: "console" };
    }
    console.error(
      "[mailer] SMTP is not configured in production; password reset email could not be sent.",
    );
    return { delivered: "skipped_unconfigured" };
  }

  try {
    const transport = getTransport();
    await transport.sendMail({
      from: process.env.EMAIL_FROM.trim(),
      to,
      subject,
      text,
      html,
    });
    return { delivered: "smtp" };
  } catch (err) {
    if (process.env.NODE_ENV !== "production") {
      console.error("[mailer] Failed to send SMTP reset email:", err?.message || err);
    } else {
      console.error("[mailer] Failed to send SMTP reset email.");
    }
    return { delivered: "error" };
  }
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
