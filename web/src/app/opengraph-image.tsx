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
          padding: "72px",
          background:
            "radial-gradient(circle at 12% 10%, rgba(79,70,229,0.12), transparent 45%), radial-gradient(circle at 90% 85%, rgba(13,148,136,0.12), transparent 45%), #fcfdff",
          color: "#0b1220",
          fontFamily: "system-ui, sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
          <div
            style={{
              width: "56px",
              height: "56px",
              borderRadius: "16px",
              background: "linear-gradient(135deg, #4f46e5, #0d9488)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#ffffff",
              fontSize: "30px",
              fontWeight: 800,
            }}
          >
            V
          </div>
          <div style={{ fontSize: "36px", fontWeight: 800, letterSpacing: "-0.03em" }}>
            Veyskill
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "20px", maxWidth: "960px" }}>
          <div
            style={{
              fontSize: "64px",
              fontWeight: 800,
              lineHeight: 1.06,
              letterSpacing: "-0.035em",
            }}
          >
            Structured Courses From Public YouTube Lectures.
          </div>
          <div style={{ fontSize: "28px", color: "#526071", lineHeight: 1.35 }}>
            Playlist splitter · Timestamped AI Q&amp;A · Graded module checks · QR-verified
            certificates · Full YouTube creator credit
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderTop: "2px solid rgba(15,23,42,0.08)",
            paddingTop: "24px",
            fontSize: "22px",
            color: "#4f46e5",
            fontWeight: 700,
          }}
        >
          <div>veyskill.in</div>
          <div style={{ color: "#0d9488" }}>Official YouTube Embeds Only</div>
        </div>
      </div>
    ),
    { ...size }
  );
}
