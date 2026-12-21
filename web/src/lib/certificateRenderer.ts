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
 * - Recipient Full Name centered directly above the gold horizontal rule (x=1156, y=688)
 * - Clean executive course title, date, mastery score, and short credential ID below
 * - Real crisp scannable QR code centered inside the bottom-right ornate box (1709, 1131)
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

  // Wait for custom web fonts so PNG/PDF renders match the live page identically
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

  // 2. Subtle lead-in line below gold rule
  ctx.textBaseline = "top";
  ctx.font = `400 29px ${sansStack}`;
  ctx.fillStyle = "#526071";
  ctx.fillText("for successfully completing the course", cx, 766);

  // 3. Clean executive Course Title (1 line ideal, graceful 2-line wrap max)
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

  // Offset lower meta gracefully if title wrapped to 2 lines
  const lowerOffset = titleLines.length > 1 ? 26 : 0;

  // 4. Delicate gold accent bar
  ctx.fillStyle = "#C59B38";
  ctx.fillRect(cx - 58, 886 + lowerOffset, 116, 3);

  // 5. Completion Date & Mastery Score inline with mixed weights/colors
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

  // 7. Real high-contrast QR Code inside bottom-right ornamental frame (inner clean 230×230 centered at 1709,1131)
  const qrSize = 196;
  const qrCenterX = 1709;
  const qrCenterY = 1131;
  const qrCanvas = document.createElement("canvas");
  await QRCode.toCanvas(qrCanvas, qrUrl, {
    width: qrSize,
    margin: 1,
    errorCorrectionLevel: "M",
    color: {
      dark: "#0B1220",
      light: "#FFFFFF",
    },
  });

  // Pure white backing pad inside the ornamental corners for reliable scanning
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(
    qrCenterX - qrSize / 2 - 4,
    qrCenterY - qrSize / 2 - 4,
    qrSize + 8,
    qrSize + 8
  );
  ctx.drawImage(
    qrCanvas,
    qrCenterX - qrSize / 2,
    qrCenterY - qrSize / 2,
    qrSize,
    qrSize
  );

  // Crisp micro-caption directly under the ornamental QR frame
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
