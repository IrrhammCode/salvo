import { ImageResponse } from "next/og";

export const alt =
  "Salvo — You don't need 500 leads. You need the right 10 this week.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const CHIPS = ["LIVE SITE EVIDENCE", "CODE-SUMMED SCORES", "NO LOGIN · NO DATABASE"];

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#FAFAF8",
          padding: "56px 64px",
        }}
      >
        {/* Masthead: brand mark + event line */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: 44,
                height: 44,
                borderRadius: 10,
                background: "#111110",
              }}
            >
              <svg width="28" height="28" viewBox="0 0 32 32" fill="none">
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
            <div
              style={{
                display: "flex",
                fontSize: 40,
                fontWeight: 800,
                letterSpacing: -1,
                color: "#111110",
              }}
            >
              Salvo
            </div>
          </div>
          <div
            style={{
              display: "flex",
              fontSize: 15,
              letterSpacing: 2,
              color: "#5C5B57",
            }}
          >
            FIREWORKS ULTRA-FAST BUILDATHON · STARTUP TRACK
          </div>
        </div>

        {/* Editorial headline block */}
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div
              style={{
                display: "flex",
                width: 12,
                height: 12,
                borderRadius: 6,
                background: "#E54D1F",
              }}
            />
            <div
              style={{
                display: "flex",
                fontSize: 17,
                letterSpacing: 2.5,
                color: "#E54D1F",
              }}
            >
              JUDGMENT OVER VOLUME
            </div>
          </div>
          <div
            style={{
              display: "flex",
              fontSize: 74,
              fontWeight: 800,
              lineHeight: 1.04,
              letterSpacing: -2.5,
              color: "#111110",
              maxWidth: 1000,
            }}
          >
            {"You don't need 500 leads. You need the right 10 this week."}
          </div>
          <div
            style={{
              display: "flex",
              fontSize: 24,
              lineHeight: 1.45,
              color: "#5C5B57",
              maxWidth: 940,
            }}
          >
            The outbound researcher for founders who sell it themselves —
            judged, grounded in live site evidence, and drafted with Day-3/Day-7
            follow-ups in ~5 seconds on Fireworks Ultra-fast.
          </div>
        </div>

        {/* Hairline + mono chips */}
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ display: "flex", height: 1, width: "100%", background: "#E6E4DE" }} />
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <div style={{ display: "flex", gap: 12 }}>
              {CHIPS.map((chip) => (
                <div
                  key={chip}
                  style={{
                    display: "flex",
                    border: "1px solid #D3D0C8",
                    borderRadius: 6,
                    padding: "6px 12px",
                    fontSize: 14,
                    letterSpacing: 1.2,
                    color: "#111110",
                    background: "#FFFFFF",
                  }}
                >
                  {chip}
                </div>
              ))}
            </div>
            <div style={{ display: "flex", fontSize: 16, color: "#75736D" }}>
              10 accounts · ~5s · zero re-crawl re-angle
            </div>
          </div>
        </div>
      </div>
    ),
    { ...size },
  );
}
