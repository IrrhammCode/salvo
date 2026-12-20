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
        <svg width="56" height="56" viewBox="0 0 32 32" fill="none">
          <path
            d="M7.75 18.5 15.25 11"
            stroke="#FAFAF8"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M12.25 21.75 19.75 14.25"
            stroke="#FAFAF8"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M16.75 25 24.25 17.5"
            stroke="#E54D1F"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </svg>
      </div>
    ),
    { ...size },
  );
}
