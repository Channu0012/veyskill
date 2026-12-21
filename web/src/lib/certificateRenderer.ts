"use client";

import QRCode from "qrcode";
import {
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
 * Renders a luxury, full-box designer QR code sized precisely to fill the
 * template's bottom-right ornate frame (clean inner white 258 × 235 px centered at 1709.5, 1131.5).
 * Uses Error Correction H (30% recovery) so the center Veyskill "V" seal, rounded modules,
 * and antique-gold finder pupils remain effortlessly scannable on every phone camera.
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

  // Crisp pure white backing mat filling the ornate box edges cleanly
  const matW = 248;
  const matH = 226;
  ctx.fillStyle = "#FFFFFF";
  drawRoundedRect(ctx, centerX - matW / 2, centerY - matH / 2, matW, matH, 8);
  ctx.fill();

  // Fill the inner height boldly with balanced quiet zone on every side
  const qrSize = 216;
  const cell = qrSize / moduleCount;
  const originX = centerX - qrSize / 2;
  const originY = centerY - qrSize / 2;

  // Center Veyskill monogram safe exclusion zone (keeps ~19% width protected by EC=H)
  const badgeRadius = qrSize * 0.115; // ~24.8px radius (~50px diameter)
  const excludeRadius = badgeRadius + cell * 0.9;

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

      const gap = cell * 0.08;
      const size = cell - gap * 2;
      drawRoundedRect(ctx, mx + gap, my + gap, size, size, size * 0.28);
      ctx.fill();
    }
  }

  // 2. Draw custom designer finder eyes (rounded charcoal border + brushed-gold inner pupil)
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
    drawRoundedRect(ctx, fx, fy, outerSize, outerSize, cell * 1.45);
    ctx.fill();

    // Inner white cutout
    ctx.fillStyle = "#FFFFFF";
    drawRoundedRect(ctx, fx + cell, fy + cell, cell * 5, cell * 5, cell * 0.95);
    ctx.fill();

    // Inner antique-gold gradient pupil matching the gold medal seal & ribbon
    const goldGrad = ctx.createLinearGradient(fx, fy, fx + outerSize, fy + outerSize);
    goldGrad.addColorStop(0, "#9A6E1C");
    goldGrad.addColorStop(0.55, "#C59B38");
    goldGrad.addColorStop(1, "#8A6015");
    ctx.fillStyle = goldGrad;
    drawRoundedRect(ctx, fx + cell * 2, fy + cell * 2, cell * 3, cell * 3, cell * 0.65);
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
  options?: { verifyOrigin?: string }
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

  // 2. Lead-in line below gold rule
  ctx.textBaseline = "top";
  ctx.font = `400 29px ${sansStack}`;
  ctx.fillStyle = "#526071";
  ctx.fillText("for successfully completing the course", cx, 766);

  // 3. Clean executive Course Title
  const courseTitle = getCertificateDisplayTitle(cert);
  let titleSize = 46;
  ctx.font = `700 ${titleSize}px ${serifStack}`;
  let titleLines = [courseTitle];
  if (ctx.measureText(courseTitle).width > maxTextWidth) {
    titleSize = 40;
    ctx.font = `700 ${titleSize}px ${serifStack}`;
    if (ctx.measureText(courseTitle).width > maxTextWidth) {
      titleSize = 37;
      ctx.font = `700 ${titleSize}px ${serifStack}`;
      titleLines = wrapTextToLines(ctx, courseTitle, maxTextWidth, 2);
    }
  }

  ctx.fillStyle = "#0B1220";
  const titleStartY = titleLines.length === 1 ? 816 : 806;
  const titleLineHeight = 46;
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, cx, titleStartY + idx * titleLineHeight);
  });

  const lowerOffset = titleLines.length > 1 ? 26 : 0;

  // 4. Delicate gold accent bar
  ctx.fillStyle = "#C59B38";
  ctx.fillRect(cx - 58, 886 + lowerOffset, 116, 3);

  // 5. Completion Date & Mastery Score inline
  const formattedDate = formatIssuedDate(cert.issuedAt);
  const scoreLabel = `${Math.max(70, Math.round(cert.averageScore))}%`;
  const segments = [
    { text: "Completed on ", font: `400 26px ${sansStack}`, color: "#526071" },
    { text: formattedDate, font: `700 26px ${sansStack}`, color: "#0B1220" },
    { text: "   |   Mastery Score: ", font: `400 26px ${sansStack}`, color: "#526071" },
    { text: scoreLabel, font: `700 26px ${sansStack}`, color: "#0D9488" },
  ];

  ctx.textAlign = "left";
  const totalMetaW = segments.reduce((sum, seg) => {
    ctx.font = seg.font;
    return sum + ctx.measureText(seg.text).width;
  }, 0);
  let cursorX = cx - totalMetaW / 2;
  const metaY = 910 + lowerOffset;
  for (const seg of segments) {
    ctx.font = seg.font;
    ctx.fillStyle = seg.color;
    ctx.fillText(seg.text, cursorX, metaY);
    cursorX += ctx.measureText(seg.text).width;
  }

  // 6. Compact Credential ID & short verify URL
  ctx.textAlign = "center";
  ctx.font = `500 21px ${sansStack}`;
  ctx.fillStyle = "#64748B";
  ctx.fillText(
    `Credential ID: ${cert.certId}   •   ${buildShortVerifyLabel(cert)}`,
    cx,
    954 + lowerOffset
  );

  // 7. Full-box Luxury Designer QR Code inside bottom-right ornate frame
  const qrCenterX = 1709.5;
  const qrCenterY = 1131.5;
  drawDesignerQrCode(ctx, qrUrl, qrCenterX, qrCenterY);

  // Crisp caption directly below the ornate box
  ctx.textAlign = "center";
  ctx.font = `700 18px ${displayStack}`;
  ctx.fillStyle = "#475569";
  ctx.fillText("SCAN TO VERIFY", qrCenterX, 1272);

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
