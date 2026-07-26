import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** Apple touch icon — same mark as the favicon, rasterised for iOS. */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "center",
          gap: 12,
          paddingBottom: 36,
          background: "#08090b",
          borderRadius: 40,
        }}
      >
        <div style={{ width: 24, height: 42, borderRadius: 6, background: "rgba(124,158,255,0.45)" }} />
        <div style={{ width: 24, height: 72, borderRadius: 6, background: "rgba(124,158,255,0.7)" }} />
        <div style={{ width: 24, height: 102, borderRadius: 6, background: "#7c9eff" }} />
      </div>
    ),
    { ...size },
  );
}
