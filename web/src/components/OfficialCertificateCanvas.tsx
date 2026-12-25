"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import {
  CERT_TEMPLATE_HEIGHT,
  CERT_TEMPLATE_WIDTH,
  getCertificateDisplayTitle,
} from "@/lib/certificateFormat";
import { renderCertificateToCanvas } from "@/lib/certificateRenderer";
import type { IssuedCertificate } from "@/lib/types";

interface OfficialCertificateCanvasProps {
  cert: IssuedCertificate;
  className?: string;
  isPreview?: boolean;
}

export function OfficialCertificateCanvas({
  cert,
  className = "",
  isPreview = false,
}: OfficialCertificateCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [readyKey, setReadyKey] = useState<string>("");
  const [renderFailed, setRenderFailed] = useState(false);

  const renderSignature = `${cert.certId}|${cert.learnerName}|${getCertificateDisplayTitle(cert)}|${cert.issuedAt}|${cert.averageScore}|${cert.shortCode ?? ""}|${isPreview ? "p" : "l"}`;
  const isReady = readyKey === renderSignature;

  useEffect(() => {
    let active = true;
    const canvas = canvasRef.current;
    if (!canvas) return;

    renderCertificateToCanvas(canvas, cert, { isPreview })
      .then(() => {
        if (active) {
          setRenderFailed(false);
          setReadyKey(renderSignature);
        }
      })
      .catch(() => {
        if (active) setRenderFailed(true);
      });

    return () => {
      active = false;
    };
  }, [cert, renderSignature, isPreview]);

  return (
    <div
      className={`relative w-full overflow-hidden rounded-2xl bg-white border border-slate-200/90 shadow-[0_24px_60px_-24px_rgba(11,18,32,0.2)] ${className}`}
      style={{ aspectRatio: `${CERT_TEMPLATE_WIDTH} / ${CERT_TEMPLATE_HEIGHT}` }}
    >
      <canvas
        ref={canvasRef}
        data-testid="official-certificate-canvas"
        aria-label={`Official Veyskill certificate awarded to ${cert.learnerName} for ${getCertificateDisplayTitle(cert)}`}
        className={`w-full h-full block transition-opacity duration-200 ${
          isReady ? "opacity-100" : "opacity-0"
        }`}
      />
      {!isReady && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#F8FAFC] text-slate-500 text-xs font-medium">
          {renderFailed ? (
            <span>Could not render certificate preview right now.</span>
          ) : (
            <>
              <Loader2 className="w-5 h-5 animate-spin text-[#4F46E5]" />
              <span>Rendering official certificate...</span>
            </>
          )}
        </div>
      )}
    </div>
  );
}
