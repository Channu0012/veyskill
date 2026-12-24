import { ImageResponse } from "next/og";

export const alt = "Veyskill — Structured Courses From YouTube";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "68px 72px",
          background:
            "radial-gradient(circle at 12% 10%, rgba(79,70,229,0.12), transparent 46%), radial-gradient(circle at 88% 84%, rgba(13,148,136,0.13), transparent 46%), #fcfdff",
          color: "#0b1220",
          fontFamily: "system-ui, -apple-system, sans-serif",
        }}
      >
        {/* Exact unified Veyskill crossed-ribbon V-mark + two-tone wordmark */}
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <div
            style={{
              width: "64px",
              height: "64px",
              borderRadius: "18px",
              background: "#ffffff",
              border: "1px solid rgba(15,23,42,0.08)",
              boxShadow: "0 10px 26px -10px rgba(79,70,229,0.22)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <svg width="44" height="44" viewBox="0 0 64 64" fill="none">
              <defs>
                <linearGradient id="og-left" x1="14" y1="10" x2="34" y2="54" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#6366F1" />
                  <stop offset="100%" stopColor="#4338CA" />
                </linearGradient>
                <linearGradient id="og-right" x1="50" y1="10" x2="30" y2="54" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#2DD4BF" />
                  <stop offset="100%" stopColor="#0D9488" />
                </linearGradient>
              </defs>
              <path
                d="M17.5 14.5L30.5 48.5"
                stroke="url(#og-left)"
                strokeWidth="9.5"
                strokeLinecap="round"
              />
              <path
                d="M46.5 14.5L33.5 48.5"
                stroke="url(#og-right)"
                strokeWidth="9.5"
                strokeLinecap="round"
              />
            </svg>
          </div>
          <div style={{ display: "flex", fontSize: "40px", fontWeight: 800, letterSpacing: "-0.03em" }}>
            <span style={{ color: "#0b1220" }}>Vey</span>
            <span style={{ color: "#0ea597" }}>skill</span>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px", maxWidth: "980px" }}>
          <div
            style={{
              fontSize: "62px",
              fontWeight: 800,
              lineHeight: 1.06,
              letterSpacing: "-0.035em",
            }}
          >
            Structured Courses From Public YouTube Lectures.
          </div>
          <div style={{ fontSize: "26px", color: "#526071", lineHeight: 1.38 }}>
            Auto-fetched playlists &amp; chapters · Timestamped AI Q&amp;A · Graded module checks ·
            QR-verified certificates
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderTop: "2px solid rgba(15,23,42,0.08)",
            paddingTop: "22px",
            fontSize: "21px",
            fontWeight: 700,
          }}
        >
          <div style={{ color: "#4f46e5" }}>veyskill.in</div>
          <div style={{ color: "#526071" }}>Founded by Channu Patil · Bengaluru, India</div>
          <div style={{ color: "#0d9488" }}>Official YouTube Embeds</div>
        </div>
      </div>
    ),
    { ...size }
  );
}
