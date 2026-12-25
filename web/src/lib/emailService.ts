/**
 * Transactional email delivery for institutional verification links & 6-digit OTPs.
 * Never exposes internal email provider names in client-facing errors.
 * Stores the latest verification payload in tmp ONLY when NODE_ENV !== "production"
 * AND request hostname is localhost/127.0.0.1 for local E2E testing.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DEV_SINK_PATH = path.join(os.tmpdir(), "veyskill-dev-email-sink-v1.json");

export interface DevEmailSinkRecord {
  to: string;
  subject: string;
  purpose: "institution-verify" | "student-email-otp" | "college-invite";
  otpCode?: string;
  verifyUrl?: string;
  institutionId?: string;
  sentAt: string;
}

export function isLocalHostname(hostname: string): boolean {
  const clean = hostname.trim().toLowerCase();
  return (
    clean === "localhost" ||
    clean === "127.0.0.1" ||
    clean === "::1" ||
    clean.endsWith(".local")
  );
}

export function isDevEmailSinkAllowed(hostname: string): boolean {
  return process.env.NODE_ENV !== "production" && isLocalHostname(hostname);
}

function writeDevSink(record: DevEmailSinkRecord): void {
  try {
    let map: Record<string, DevEmailSinkRecord> = {};
    if (fs.existsSync(DEV_SINK_PATH)) {
      map = JSON.parse(fs.readFileSync(DEV_SINK_PATH, "utf8")) as Record<
        string,
        DevEmailSinkRecord
      >;
    }
    map[record.to.trim().toLowerCase()] = record;
    fs.writeFileSync(DEV_SINK_PATH, JSON.stringify(map), "utf8");
  } catch {
    // Non-fatal in local dev
  }
}

export function readDevVerificationEmail(email: string): DevEmailSinkRecord | null {
  if (process.env.NODE_ENV === "production") return null;
  try {
    if (!fs.existsSync(DEV_SINK_PATH)) return null;
    const map = JSON.parse(fs.readFileSync(DEV_SINK_PATH, "utf8")) as Record<
      string,
      DevEmailSinkRecord
    >;
    return map[email.trim().toLowerCase()] ?? null;
  } catch {
    return null;
  }
}

export function hasEmailDeliveryConfigured(): boolean {
  return Boolean(
    process.env.EMAIL_PROVIDER_API_KEY?.trim() && process.env.EMAIL_FROM?.trim()
  );
}

export interface SendVerificationEmailArgs {
  to: string;
  subject: string;
  html: string;
  text: string;
  hostname: string;
  purpose: DevEmailSinkRecord["purpose"];
  otpCode?: string;
  verifyUrl?: string;
  institutionId?: string;
}

export async function sendVerificationEmail(
  args: SendVerificationEmailArgs
): Promise<{ ok: boolean; mode: "provider" | "dev-sink" | "unconfigured" | "error" }> {
  if (isDevEmailSinkAllowed(args.hostname)) {
    writeDevSink({
      to: args.to,
      subject: args.subject,
      purpose: args.purpose,
      otpCode: args.otpCode,
      verifyUrl: args.verifyUrl,
      institutionId: args.institutionId,
      sentAt: new Date().toISOString(),
    });
  }

  const apiKey = process.env.EMAIL_PROVIDER_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();

  if (!apiKey || !from) {
    if (isDevEmailSinkAllowed(args.hostname)) {
      return { ok: true, mode: "dev-sink" };
    }
    return { ok: false, mode: "unconfigured" };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [args.to],
        subject: args.subject,
        html: args.html,
        text: args.text,
      }),
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timer);
    if (!res.ok) {
      return { ok: false, mode: "error" };
    }
    return { ok: true, mode: "provider" };
  } catch {
    return { ok: false, mode: "error" };
  }
}

export function buildInstitutionVerificationHtml(args: {
  institutionName: string;
  coordinatorName: string;
  otpCode: string;
  verifyUrl: string;
  institutionTypeLabel: string;
}): { html: string; text: string } {
  const safeName = args.institutionName.replace(/[<>]/g, "");
  const safeCoord = args.coordinatorName.replace(/[<>]/g, "");
  const text = [
    `Hi ${safeCoord},`,
    ``,
    `Confirm your official email to activate ${safeName} (${args.institutionTypeLabel}) on Veyskill.`,
    ``,
    `Your 6-digit verification code: ${args.otpCode}`,
    ``,
    `Or open this link and click "Verify & Activate Institution":`,
    args.verifyUrl,
    ``,
    `This code and link expire in 15 minutes. If you did not request this, you can safely ignore this email.`,
  ].join("\n");

  const html = `
  <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:28px;border:1px solid #e2e8f0;border-radius:16px;color:#0b1220;">
    <p style="font-size:12px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#4f46e5;margin:0 0 10px;">Veyskill Institutional Verification</p>
    <h1 style="font-size:22px;line-height:1.3;margin:0 0 12px;">Activate ${safeName}</h1>
    <p style="font-size:14px;line-height:1.6;color:#475569;margin:0 0 20px;">Hi ${safeCoord}, verify your email to immediately launch your ${args.institutionTypeLabel} dashboard and shareable student join link.</p>
    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:18px;text-align:center;margin:0 0 20px;">
      <p style="font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#64748b;margin:0 0 6px;">6-Digit Verification Code</p>
      <p style="font-size:30px;font-weight:800;letter-spacing:0.28em;color:#0b1220;margin:0;font-family:monospace;">${args.otpCode}</p>
    </div>
    <p style="text-align:center;margin:0 0 20px;">
      <a href="${args.verifyUrl}" style="display:inline-block;background:#0b1220;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 24px;border-radius:999px;">Review &amp; Verify Institution</a>
    </p>
    <p style="font-size:12px;line-height:1.5;color:#64748b;margin:0;">For security, opening the link does not consume your token until you confirm activation on screen. Expires in 15 minutes.</p>
  </div>`;

  return { html, text };
}

export function buildStudentOtpHtml(args: {
  institutionName: string;
  otpCode: string;
}): { html: string; text: string } {
  const safeName = args.institutionName.replace(/[<>]/g, "");
  const text = `Your Veyskill verification code to join ${safeName} is: ${args.otpCode}\n\nThis code expires in 10 minutes.`;
  const html = `
  <div style="font-family:Inter,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:16px;color:#0b1220;">
    <p style="font-size:12px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#4f46e5;margin:0 0 8px;">Veyskill Student Verification</p>
    <h1 style="font-size:20px;margin:0 0 10px;">Verify your email for ${safeName}</h1>
    <p style="font-size:13px;color:#475569;margin:0 0 18px;">Enter this 6-digit code to confirm ownership of your institutional email address.</p>
    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px;text-align:center;">
      <p style="font-size:28px;font-weight:800;letter-spacing:0.26em;color:#0b1220;margin:0;font-family:monospace;">${args.otpCode}</p>
    </div>
    <p style="font-size:12px;color:#64748b;margin:16px 0 0;">Expires in 10 minutes.</p>
  </div>`;
  return { html, text };
}
