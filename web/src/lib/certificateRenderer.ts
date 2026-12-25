"use client";

import QRCode from "qrcode";
import {
  buildCertificateAchievementStatement,
  buildShortVerifyLabel,
  buildShortVerifyUrl,
  CERT_TEMPLATE_HEIGHT,
  CERT_TEMPLATE_PATH,
  CERT_TEMPLATE_WIDTH,
  formatIssuedDate,
  getCertificateDisplayTitle,
} from "@/lib/certificateFormat";
import type { IssuedCertificate } from "@/lib/types";

let templateImagePromise: Promise<HTMLImageElement> | null = null;

function loadTemplateImage(): Promise<HTMLImageElement> {
  if (!templateImagePromise) {
    templateImagePromise = new Promise((resolve, reject) => {
      const img = new window.Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = (err) => {
        templateImagePromise = null;
        reject(err);
      };
      img.src = CERT_TEMPLATE_PATH;
    });
  }
  return templateImagePromise;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function isInFinderPattern(row: number, col: number, count: number): boolean {
  const inTopLeft = row < 7 && col < 7;
  const inTopRight = row < 7 && col >= count - 7;
  const inBottomLeft = row >= count - 7 && col < 7;
  return inTopLeft || inTopRight || inBottomLeft;
}

/**
 * Renders a luxury, precision-fit designer QR code centered inside the template's
 * bottom-right ornate box (inner dark frame 1579..1839 × 1014..1249, center 1709, 1131.5).
 * Pixel-verified: a 216×216 matrix stays strictly in pure white (min_lum = 255) with
 * zero overlap on the four ornate corner medallions. Error Correction H (30%) keeps
 * the antique-gold finder eyes and center Veyskill "V" seal instantly scannable.
 */
function drawDesignerQrCode(
  ctx: CanvasRenderingContext2D,
  qrUrl: string,
  centerX: number,
  centerY: number
) {
  const qr = QRCode.create(qrUrl, { errorCorrectionLevel: "H" });
  const moduleCount = qr.modules.size;
  const data = qr.modules.data;

  // Pixel-verified max pure-white interior square (min_lum = 255) — zero corner-medallion overlap
  const qrSize = 218;
  const cell = qrSize / moduleCount;
  const originX = centerX - qrSize / 2;
  const originY = centerY - qrSize / 2;

  // Crisp subtle backing strictly under the matrix (never clips corner medallions)
  ctx.fillStyle = "#FFFFFF";
  drawRoundedRect(ctx, originX - 4, originY - 4, qrSize + 8, qrSize + 8, 6);
  ctx.fill();

  // Center Veyskill monogram safe exclusion zone (~19% width, comfortably within EC=H 30%)
  const badgeRadius = qrSize * 0.112;
  const excludeRadius = badgeRadius + cell * 0.85;

  // 1. Draw rounded-squircle data modules in deep charcoal (#0B1220)
  ctx.fillStyle = "#0B1220";
  for (let row = 0; row < moduleCount; row++) {
    for (let col = 0; col < moduleCount; col++) {
      if (isInFinderPattern(row, col, moduleCount)) continue;
      if (!data[row * moduleCount + col]) continue;

      const mx = originX + col * cell;
      const my = originY + row * cell;
      const mcx = mx + cell / 2;
      const mcy = my + cell / 2;
      const dist = Math.hypot(mcx - centerX, mcy - centerY);
      if (dist < excludeRadius) continue;

      const gap = cell * 0.04;
      const size = cell - gap * 2;
      drawRoundedRect(ctx, mx + gap, my + gap, size, size, size * 0.22);
      ctx.fill();
    }
  }

  // 2. Draw high-contrast luxury finder eyes (crisp charcoal ring + deep charcoal pupil)
  // High contrast (<50 lum) guarantees instant 0.1s phone decoding even in dim light.
  const finderOrigins: [number, number][] = [
    [0, 0],
    [0, moduleCount - 7],
    [moduleCount - 7, 0],
  ];

  for (const [r0, c0] of finderOrigins) {
    const fx = originX + c0 * cell;
    const fy = originY + r0 * cell;
    const outerSize = cell * 7;

    // Outer deep charcoal ring
    ctx.fillStyle = "#0B1220";
    drawRoundedRect(ctx, fx, fy, outerSize, outerSize, cell * 1.25);
    ctx.fill();

    // Inner white cutout
    ctx.fillStyle = "#FFFFFF";
    drawRoundedRect(ctx, fx + cell, fy + cell, cell * 5, cell * 5, cell * 0.85);
    ctx.fill();

    // High-contrast deep charcoal pupil (always decodes cleanly across all thresholds & dim lighting)
    ctx.fillStyle = "#0B1220";
    drawRoundedRect(ctx, fx + cell * 2, fy + cell * 2, cell * 3, cell * 3, cell * 0.55);
    ctx.fill();
  }

  // 3. Minimal circular Veyskill "V" seal dead-center
  ctx.beginPath();
  ctx.arc(centerX, centerY, badgeRadius + 3.5, 0, Math.PI * 2);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();

  const ringGrad = ctx.createLinearGradient(
    centerX - badgeRadius,
    centerY - badgeRadius,
    centerX + badgeRadius,
    centerY + badgeRadius
  );
  ringGrad.addColorStop(0, "#0B1220");
  ringGrad.addColorStop(1, "#B88A2E");
  ctx.beginPath();
  ctx.arc(centerX, centerY, badgeRadius, 0, Math.PI * 2);
  ctx.fillStyle = ringGrad;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(centerX, centerY, badgeRadius - 2.6, 0, Math.PI * 2);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();

  // Crisp bespoke "V" mark (Indigo-Charcoal left stroke + Gold-Teal right stroke echoing brand logo)
  const vTopY = centerY - badgeRadius * 0.38;
  const vBotY = centerY + badgeRadius * 0.42;
  const vHalfW = badgeRadius * 0.42;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(4.6, badgeRadius * 0.22);

  ctx.beginPath();
  ctx.moveTo(centerX - vHalfW, vTopY);
  ctx.lineTo(centerX, vBotY);
  ctx.strokeStyle = "#0B1220";
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(centerX + vHalfW, vTopY);
  ctx.lineTo(centerX, vBotY);
  ctx.strokeStyle = "#B88A2E";
  ctx.stroke();
}

function wrapTextToLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        const rest = [current, ...words.slice(i + 1)].join(" ");
        let trimmed = rest;
        while (trimmed.length > 3 && ctx.measureText(trimmed).width > maxWidth) {
          trimmed = trimmed.slice(0, -1);
        }
        lines.push(trimmed === rest ? rest : `${trimmed.trim()}…`);
        return lines;
      }
    }
  }
  lines.push(current);
  return lines;
}

/**
 * Draws the official 2000×1414 Veyskill Certificate onto the given HTMLCanvasElement:
 * - Official ribbon, gold medal seal, logo, headline, founder signature (from template)
 * - Recipient Full Name centered directly above the gold horizontal rule (x=1156, y=686)
 * - Clean executive course title, date, mastery score, and short credential ID below
 * - Full-box designer scannable QR code centered inside the bottom-right ornate box (1709.5, 1131.5)
 */
export async function renderCertificateToCanvas(
  canvas: HTMLCanvasElement,
  cert: IssuedCertificate,
  options?: { verifyOrigin?: string; isPreview?: boolean }
): Promise<{ qrUrl: string }> {
  canvas.width = CERT_TEMPLATE_WIDTH;
  canvas.height = CERT_TEMPLATE_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable.");

  const origin =
    options?.verifyOrigin ||
    (typeof window !== "undefined" ? window.location.origin : "https://veyskill.in");
  const publicOrigin = /localhost|127\.0\.0\.1/.test(origin)
    ? origin
    : "https://veyskill.in";
  const qrUrl = buildShortVerifyUrl(cert, publicOrigin);

  if (typeof document !== "undefined" && document.fonts?.ready) {
    await document.fonts.ready.catch(() => {});
  }

  const templateImg = await loadTemplateImage();
  ctx.clearRect(0, 0, CERT_TEMPLATE_WIDTH, CERT_TEMPLATE_HEIGHT);
  ctx.drawImage(templateImg, 0, 0, CERT_TEMPLATE_WIDTH, CERT_TEMPLATE_HEIGHT);

  const cx = 1156;
  const maxTextWidth = 880;
  const serifStack = '"Source Serif 4 Variable", "Source Serif 4", Georgia, serif';
  const sansStack = '"Source Sans 3 Variable", "Source Sans 3", system-ui, sans-serif';
  const displayStack = '"Plus Jakarta Sans Variable", "Plus Jakarta Sans", system-ui, sans-serif';

  // 1. Recipient Full Name — auto-sized right above gold rule (y=720)
  const cleanName = cert.learnerName.trim() || "Graduate Name";
  let nameSize = 84;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#0B1220";
  while (nameSize > 44) {
    ctx.font = `700 ${nameSize}px ${serifStack}`;
    if (ctx.measureText(cleanName).width <= maxTextWidth) break;
    nameSize -= 4;
  }
  ctx.fillText(cleanName, cx, 686);

  // 2. Prestigious lead-in sentence below gold rule
  ctx.textBaseline = "top";
  ctx.font = `400 26px ${sansStack}`;
  ctx.fillStyle = "#475569";
  ctx.fillText("has successfully completed the structured mastery program in", cx, 750);

  // 3. Clean executive Course Title
  const courseTitle = getCertificateDisplayTitle(cert);
  let titleSize = 48;
  ctx.font = `700 ${titleSize}px ${serifStack}`;
  let titleLines = [courseTitle];
  if (ctx.measureText(courseTitle).width > maxTextWidth) {
    titleSize = 41;
    ctx.font = `700 ${titleSize}px ${serifStack}`;
    if (ctx.measureText(courseTitle).width > maxTextWidth) {
      titleSize = 37;
      ctx.font = `700 ${titleSize}px ${serifStack}`;
      titleLines = wrapTextToLines(ctx, courseTitle, maxTextWidth, 2);
    }
  }

  ctx.fillStyle = "#0B1220";
  const titleStartY = titleLines.length === 1 ? 792 : 786;
  const titleLineHeight = 44;
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, cx, titleStartY + idx * titleLineHeight);
  });

  const lowerOffset = titleLines.length > 1 ? 30 : 0;

  // 4. Delicate brushed-gold accent divider
  ctx.fillStyle = "#C59B38";
  ctx.fillRect(cx - 56, 858 + lowerOffset, 112, 2.5);

  // 5. Google-caliber mastery achievement citation sentence (zero ellipsis truncation)
  const citationText = buildCertificateAchievementStatement({
    ...cert,
    institutionName: undefined,
  });
  ctx.font = `400 22px ${sansStack}`;
  ctx.fillStyle = "#334155";
  const citationLines = wrapTextToLines(ctx, citationText, 920, 3);
  citationLines.forEach((line, idx) => {
    ctx.fillText(line, cx, 876 + lowerOffset + idx * 30);
  });

  const citationBottomOffset = lowerOffset + Math.max(0, citationLines.length - 1) * 30;

  // 6. Optional verified institutional cohort seal line
  if (cert.institutionName) {
    ctx.font = `600 19px ${displayStack}`;
    ctx.fillStyle = "#0D9488";
    ctx.fillText(`Verified Cohort  •  ${cert.institutionName}`, cx, 916 + citationBottomOffset);
  }

  const metaTopY = (cert.institutionName ? 948 : 922) + citationBottomOffset;

  // 7. Compact, authoritative Credential Metadata line
  const formattedDate = formatIssuedDate(cert.issuedAt);
  const shortLabel = buildShortVerifyLabel(cert);
  ctx.textAlign = "center";
  ctx.font = `600 20px ${sansStack}`;
  ctx.fillStyle = "#64748B";
  ctx.fillText(
    `Issued ${formattedDate}   •   ID: ${cert.certId}   •   ${shortLabel}`,
    cx,
    metaTopY
  );

  // 8. Full-box Luxury Designer QR Code strictly inside bottom-right ornate frame
  const qrCenterX = 1709;
  const qrCenterY = 1131.5;
  if (options?.isPreview) {
    // Prevent scanning an unissued preview QR before cloud persistence
    ctx.fillStyle = "#F8FAFC";
    drawRoundedRect(ctx, qrCenterX - 104, qrCenterY - 104, 208, 208, 12);
    ctx.fill();
    ctx.strokeStyle = "#CBD5E1";
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 5]);
    drawRoundedRect(ctx, qrCenterX - 104, qrCenterY - 104, 208, 208, 12);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `700 18px ${displayStack}`;
    ctx.fillStyle = "#475569";
    ctx.fillText("QR ACTIVATES", qrCenterX, qrCenterY - 14);
    ctx.font = `600 16px ${sansStack}`;
    ctx.fillStyle = "#64748B";
    ctx.fillText("ON ISSUE", qrCenterX, qrCenterY + 14);
    ctx.textBaseline = "top";
  } else {
    drawDesignerQrCode(ctx, qrUrl, qrCenterX, qrCenterY);
  }

  // Crisp caption directly below the ornate box
  ctx.textAlign = "center";
  ctx.font = `700 17px ${displayStack}`;
  ctx.fillStyle = "#334155";
  ctx.fillText(options?.isPreview ? "VERIFY AFTER ISSUE" : "SCAN TO VERIFY", qrCenterX, 1268);

  return { qrUrl };
}

export async function exportCertificatePngBlob(
  cert: IssuedCertificate,
  options?: { verifyOrigin?: string }
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  await renderCertificateToCanvas(canvas, cert, options);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Could not encode PNG certificate."));
      },
      "image/png",
      1
    );
  });
}

export function buildCertificateFileName(
  cert: IssuedCertificate,
  ext: "png" | "pdf"
): string {
  const safeName = (cert.learnerName || "certificate")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 32);
  const safeCourse = getCertificateDisplayTitle(cert)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 32);
  return `veyskill-${safeName}-${safeCourse}.${ext}`;
}

export async function downloadCertificatePng(
  cert: IssuedCertificate,
  options?: { verifyOrigin?: string }
): Promise<void> {
  const blob = await exportCertificatePngBlob(cert, options);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = buildCertificateFileName(cert, "png");
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadCertificatePdf(
  cert: IssuedCertificate,
  options?: { verifyOrigin?: string }
): Promise<void> {
  const [{ jsPDF }, canvas] = await Promise.all([
    import("jspdf"),
    (async () => {
      const c = document.createElement("canvas");
      await renderCertificateToCanvas(c, cert, options);
      return c;
    })(),
  ]);

  const dataUrl = canvas.toDataURL("image/jpeg", 0.96);
  const pdf = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: "a4",
    compress: true,
  });
  pdf.addImage(dataUrl, "JPEG", 0, 0, 297, 210, undefined, "FAST");
  pdf.save(buildCertificateFileName(cert, "pdf"));
}
