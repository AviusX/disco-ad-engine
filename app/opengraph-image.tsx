import { ImageResponse } from "next/og";

export const alt = "Ad Engine — grounded publisher and creative planning";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/**
 * Social share card. Kept as code rather than a committed PNG so the mark and
 * copy stay in sync with the product without a design handoff.
 */
export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: "#08090b",
          color: "#fafafa",
          fontFamily: "ui-sans-serif, system-ui, sans-serif",
          backgroundImage:
            "radial-gradient(ellipse 80% 50% at 50% -10%, rgba(124,158,255,0.16), transparent 70%)," +
            "linear-gradient(to right, rgba(255,255,255,0.03) 1px, transparent 1px)," +
            "linear-gradient(to bottom, rgba(255,255,255,0.03) 1px, transparent 1px)",
          backgroundSize: "100% 100%, 64px 64px, 64px 64px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div
            style={{
              display: "flex",
              alignItems: "flex-end",
              justifyContent: "center",
              gap: 5,
              width: 48,
              height: 48,
              paddingBottom: 10,
              borderRadius: 12,
              background: "#0f1113",
              border: "1px solid rgba(255,255,255,0.12)",
            }}
          >
            <div style={{ width: 6, height: 12, borderRadius: 2, background: "rgba(124,158,255,0.45)" }} />
            <div style={{ width: 6, height: 20, borderRadius: 2, background: "rgba(124,158,255,0.7)" }} />
            <div style={{ width: 6, height: 28, borderRadius: 2, background: "#7c9eff" }} />
          </div>
          <div
            style={{
              fontSize: 28,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: "#a1a6ad",
              fontWeight: 500,
            }}
          >
            Ad Engine
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 24, maxWidth: 920 }}>
          <div
            style={{
              fontSize: 64,
              fontWeight: 560,
              lineHeight: 1.1,
              letterSpacing: "-0.02em",
              color: "#fafafa",
            }}
          >
            Describe the business. Get a grounded draft campaign.
          </div>
          <div style={{ fontSize: 28, lineHeight: 1.45, color: "#a1a6ad", maxWidth: 800 }}>
            Ranked publishers, persona-tuned ad copy, and a campaign configuration where every figure explains itself.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            gap: 28,
            fontSize: 20,
            color: "#6b7280",
            letterSpacing: "0.04em",
            textTransform: "uppercase",
          }}
        >
          <span style={{ color: "#7c9eff" }}>Publishers</span>
          <span>·</span>
          <span style={{ color: "#7c9eff" }}>Creatives</span>
          <span>·</span>
          <span style={{ color: "#7c9eff" }}>Economics</span>
        </div>
      </div>
    ),
    { ...size },
  );
}
