import { ImageResponse } from "next/og";

export const size = { width: 64, height: 64 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#111110",
          borderRadius: 14,
        }}
      >
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none">
          <path d="M13.5 2 4.5 13.5h6.2L9.8 22l9.7-12h-6.6L13.5 2Z" fill="#E54D1F" />
        </svg>
      </div>
    ),
    { ...size },
  );
}
