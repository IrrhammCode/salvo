import React from "react";
import {
  AbsoluteFill,
  Audio,
  Easing,
  OffthreadVideo,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { loadFont } from "@remotion/fonts";
import rawScenes from "./scenes.json";

const INK = "#111110";
const CREAM = "#FAFAF8";
const VERMILION = "#E54D1F";
const MUTED = "rgba(250,250,248,0.68)";
const HAIRLINE = "rgba(250,250,248,0.12)";

loadFont({ family: "Archivo", url: staticFile("fonts/archivo-latin.woff2"), weight: "100 900" });
loadFont({ family: "JetBrains Mono", url: staticFile("fonts/jetbrains-latin.woff2"), weight: "100 800" });

export const INTRO_FRAMES = 102; // 3.4s
export const OUTRO_FRAMES = 132; // 4.4s

const FPS = 30;
const SCENES = rawScenes.scenes;

// ---------------------------------------------------------------------------
// Intro — bold brand card
// ---------------------------------------------------------------------------
const Intro: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const tileIn = spring({ frame, fps, config: { damping: 14, stiffness: 120 }, durationInFrames: 28 });
  const wordIn = spring({ frame: frame - 8, fps, config: { damping: 16, stiffness: 110 }, durationInFrames: 30 });
  const tagIn = spring({ frame: frame - 18, fps, config: { damping: 18 }, durationInFrames: 26 });
  const chips = ["Grounded evidence", "3-touch drafts", "Reply triage with memory", "Local-first"];
  const fadeOut = interpolate(frame, [INTRO_FRAMES - 10, INTRO_FRAMES], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: INK,
        opacity: fadeOut,
        alignItems: "center",
        justifyContent: "center",
        flexDirection: "column",
        backgroundImage: "radial-gradient(rgba(250,250,248,0.07) 1.5px, transparent 1.5px)",
        backgroundSize: "44px 44px",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 44 }}>
        <div
          style={{
            width: 148,
            height: 148,
            borderRadius: 36,
            background: CREAM,
            transform: `scale(${tileIn}) rotate(${interpolate(tileIn, [0, 1], [-12, 0])}deg)`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "0 30px 80px rgba(0,0,0,0.45)",
          }}
        >
          <svg width="96" height="96" viewBox="0 0 96 96" fill="none">
            <path d="M14 66 L46 38" stroke={INK} strokeWidth="12" strokeLinecap="round" />
            <path d="M34 76 L72 40" stroke={INK} strokeWidth="12" strokeLinecap="round" />
            <path d="M52 78 L86 44" stroke={VERMILION} strokeWidth="12" strokeLinecap="round" />
          </svg>
        </div>
        <div style={{ overflow: "hidden" }}>
          <div
            style={{
              fontFamily: "Archivo",
              fontWeight: 800,
              fontSize: 176,
              letterSpacing: "-0.045em",
              lineHeight: 1,
              color: CREAM,
              transform: `translateY(${interpolate(wordIn, [0, 1], [160, 0])}px)`,
            }}
          >
            Salvo<span style={{ color: VERMILION }}>.</span>
          </div>
        </div>
      </div>
      <div
        style={{
          marginTop: 34,
          fontFamily: "Archivo",
          fontWeight: 600,
          fontSize: 40,
          letterSpacing: "-0.02em",
          color: MUTED,
          opacity: tagIn,
          transform: `translateY(${interpolate(tagIn, [0, 1], [18, 0])}px)`,
        }}
      >
        The outbound researcher for solo founders
      </div>
      <div style={{ display: "flex", gap: 16, marginTop: 44 }}>
        {chips.map((c, i) => {
          const s = spring({ frame: frame - 30 - i * 6, fps, config: { damping: 18 }, durationInFrames: 22 });
          return (
            <div
              key={c}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "12px 22px",
                borderRadius: 999,
                border: `1.5px solid ${HAIRLINE}`,
                background: "rgba(250,250,248,0.05)",
                fontFamily: "JetBrains Mono",
                fontSize: 20,
                fontWeight: 600,
                color: CREAM,
                opacity: s,
                transform: `translateY(${interpolate(s, [0, 1], [16, 0])}px)`,
              }}
            >
              <span style={{ width: 9, height: 9, borderRadius: 99, background: VERMILION, display: "inline-block" }} />
              {c}
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Footage layer — browser-style screen capture with chapter pills, lower-third
// captions, watermark and a progress bar.
// ---------------------------------------------------------------------------
const FootageLayer: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const timeMs = (frame / fps) * 1000;

  let sceneIdx = 0;
  for (let i = 0; i < SCENES.length; i++) {
    if (timeMs >= SCENES[i].startMs) sceneIdx = i;
  }
  const scene = SCENES[sceneIdx];
  const sceneStartF = Math.round((scene.startMs / 1000) * fps);
  const sceneEndF = Math.round((scene.endMs / 1000) * fps);
  const local = frame - sceneStartF;
  const sceneLen = Math.max(1, sceneEndF - sceneStartF);

  // Slow push-in across the whole clip + gentle per-scene settle
  const globalProgress = frame / Math.max(1, Math.round((rawScenes.durationMs / 1000) * fps));
  const push = 1.012 + globalProgress * 0.01;
  const settle = interpolate(local, [0, 12], [0.985, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });

  // Caption animation in/out
  const capIn = spring({ frame: local, fps, config: { damping: 17, stiffness: 120 }, durationInFrames: 16 });
  const capOut = interpolate(sceneLen - local, [0, 9], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const capOpacity = Math.min(capIn, capOut);
  const capY = interpolate(capIn, [0, 1], [34, 0]);

  const pillIn = spring({ frame: local, fps, config: { damping: 16, stiffness: 130 }, durationInFrames: 14 });

  return (
    <AbsoluteFill style={{ backgroundColor: INK }}>
      <AbsoluteFill style={{ transform: `scale(${push * settle})` }}>
        <OffthreadVideo src={staticFile("footage.mp4")} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      </AbsoluteFill>

      {/* soft vignette at bottom so the caption reads cleanly */}
      <AbsoluteFill
        style={{
          background: "linear-gradient(to top, rgba(17,17,16,0.55) 0%, rgba(17,17,16,0.12) 22%, rgba(17,17,16,0) 40%)",
        }}
      />

      {/* Top-left chapter pill */}
      <div
        style={{
          position: "absolute",
          top: 26,
          left: 28,
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: "10px 18px",
          borderRadius: 999,
          background: "rgba(17,17,16,0.9)",
          border: `1.5px solid ${HAIRLINE}`,
          color: CREAM,
          fontFamily: "JetBrains Mono",
          fontSize: 17,
          fontWeight: 700,
          letterSpacing: "0.02em",
          opacity: pillIn,
          transform: `translateX(${interpolate(pillIn, [0, 1], [-26, 0])}px)`,
        }}
      >
        <span
          style={{
            width: 26,
            height: 26,
            borderRadius: 8,
            background: VERMILION,
            color: "#fff",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontWeight: 800,
            fontSize: 14,
          }}
        >
          {sceneIdx + 1}
        </span>
        {scene.title.replace(/^\d+\s*·\s*/, "").toUpperCase()}
        <span style={{ color: MUTED, fontWeight: 500 }}>· {sceneIdx + 1}/{SCENES.length}</span>
      </div>

      {/* Top-right watermark */}
      <div
        style={{
          position: "absolute",
          top: 26,
          right: 28,
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "10px 16px",
          borderRadius: 999,
          background: "rgba(17,17,16,0.86)",
          border: `1.5px solid ${HAIRLINE}`,
          fontFamily: "Archivo",
          fontWeight: 800,
          fontSize: 17,
          letterSpacing: "-0.02em",
          color: CREAM,
        }}
      >
        <span style={{ width: 8, height: 8, borderRadius: 99, background: VERMILION, display: "inline-block" }} />
        Salvo <span style={{ color: MUTED, fontFamily: "JetBrains Mono", fontWeight: 600, fontSize: 14 }}>· live run</span>
      </div>

      {/* Lower-third caption card */}
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 34,
          display: "flex",
          justifyContent: "center",
          opacity: capOpacity,
          transform: `translateY(${capY}px)`,
        }}
      >
        <div
          style={{
            width: 1600,
            display: "flex",
            alignItems: "center",
            gap: 22,
            padding: "20px 30px",
            borderRadius: 20,
            background: "rgba(17,17,16,0.94)",
            border: `1.5px solid ${HAIRLINE}`,
            boxShadow: "0 24px 60px rgba(0,0,0,0.4)",
          }}
        >
          <div
            style={{
              flex: "none",
              width: 56,
              height: 56,
              borderRadius: 15,
              background: VERMILION,
              color: "#fff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontFamily: "Archivo",
              fontWeight: 800,
              fontSize: 26,
              letterSpacing: "-0.02em",
            }}
          >
            {sceneIdx + 1}
          </div>
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontFamily: "Archivo",
                fontWeight: 800,
                fontSize: 31,
                letterSpacing: "-0.025em",
                lineHeight: 1.12,
                color: CREAM,
              }}
            >
              {scene.title.replace(/^\d+\s*·\s*/, "")}
            </div>
            <div
              style={{
                marginTop: 6,
                fontFamily: "Archivo",
                fontWeight: 500,
                fontSize: 19,
                lineHeight: 1.35,
                color: MUTED,
              }}
            >
              {scene.sub}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom progress bar with scene ticks */}
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 6, background: "rgba(250,250,248,0.14)" }}>
        <div style={{ width: `${globalProgress * 100}%`, height: "100%", background: VERMILION }} />
        {SCENES.map((s) => (
          <div
            key={s.id}
            style={{
              position: "absolute",
              top: 0,
              left: `${(s.startMs / rawScenes.durationMs) * 100}%`,
              width: 2,
              height: 6,
              background: "rgba(17,17,16,0.55)",
            }}
          />
        ))}
      </div>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Outro — closing card
// ---------------------------------------------------------------------------
const Outro: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const line1 = spring({ frame, fps, config: { damping: 16, stiffness: 110 }, durationInFrames: 26 });
  const line2 = spring({ frame: frame - 10, fps, config: { damping: 18 }, durationInFrames: 26 });
  const chipsIn = spring({ frame: frame - 22, fps, config: { damping: 18 }, durationInFrames: 24 });
  const bullets = ["10 accounts/week", "grounded evidence", "3-touch drafts in ~5s", "reply triage with memory"];
  const fadeIn = interpolate(frame, [0, 8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const fadeOut = interpolate(frame, [OUTRO_FRAMES - 12, OUTRO_FRAMES], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: INK,
        opacity: fadeIn * fadeOut,
        alignItems: "center",
        justifyContent: "center",
        flexDirection: "column",
        backgroundImage: "radial-gradient(rgba(250,250,248,0.07) 1.5px, transparent 1.5px)",
        backgroundSize: "44px 44px",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 20, opacity: line1, transform: `translateY(${interpolate(line1, [0, 1], [22, 0])}px)` }}>
        <div style={{ width: 62, height: 62, borderRadius: 16, background: CREAM, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <svg width="40" height="40" viewBox="0 0 96 96" fill="none">
            <path d="M14 66 L46 38" stroke={INK} strokeWidth="12" strokeLinecap="round" />
            <path d="M34 76 L72 40" stroke={INK} strokeWidth="12" strokeLinecap="round" />
            <path d="M52 78 L86 44" stroke={VERMILION} strokeWidth="12" strokeLinecap="round" />
          </svg>
        </div>
        <div style={{ fontFamily: "Archivo", fontWeight: 800, fontSize: 54, letterSpacing: "-0.03em", color: CREAM }}>
          Salvo<span style={{ color: VERMILION }}>.</span>
        </div>
      </div>
      <div
        style={{
          marginTop: 30,
          fontFamily: "Archivo",
          fontWeight: 800,
          fontSize: 104,
          letterSpacing: "-0.04em",
          lineHeight: 1.02,
          color: CREAM,
          opacity: line2,
          transform: `translateY(${interpolate(line2, [0, 1], [26, 0])}px)`,
        }}
      >
        Judgment over volume<span style={{ color: VERMILION }}>.</span>
      </div>
      <div style={{ display: "flex", gap: 14, marginTop: 44, opacity: chipsIn }}>
        {bullets.map((b, i) => (
          <div
            key={b}
            style={{
              padding: "11px 20px",
              borderRadius: 999,
              border: `1.5px solid ${HAIRLINE}`,
              background: "rgba(250,250,248,0.05)",
              fontFamily: "JetBrains Mono",
              fontSize: 19,
              fontWeight: 600,
              color: CREAM,
              transform: `translateY(${interpolate(chipsIn, [0, 1], [14 + i * 4, 0])}px)`,
            }}
          >
            {b}
          </div>
        ))}
      </div>
      <div
        style={{
          marginTop: 40,
          fontFamily: "JetBrains Mono",
          fontSize: 19,
          color: MUTED,
          letterSpacing: "0.02em",
          opacity: chipsIn,
        }}
      >
        local-first · SMTP / IMAP / HubSpot opsional · Fireworks Ultra-fast Buildathon
      </div>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Main composition
// ---------------------------------------------------------------------------
export const SalvoDemo: React.FC = () => {
  const { fps } = useVideoConfig();
  const footageFrames = Math.round((rawScenes.durationMs / 1000) * fps);
  const totalFrames = INTRO_FRAMES + footageFrames + OUTRO_FRAMES;

  return (
    <AbsoluteFill style={{ backgroundColor: INK }}>
      {/* Background music — fades in, sits under the voice-over, fades out */}
      <Audio
        src={staticFile("music.wav")}
        volume={(f) =>
          interpolate(f, [0, 36, totalFrames - 70, totalFrames], [0, 0.42, 0.42, 0], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          })
        }
      />

      {/* Intro */}
      <Sequence from={0} durationInFrames={INTRO_FRAMES}>
        <Intro />
      </Sequence>
      <Sequence from={0}>
        <Audio src={staticFile("vo/intro.wav")} volume={1} />
      </Sequence>

      {/* Footage */}
      <Sequence from={INTRO_FRAMES} durationInFrames={footageFrames}>
        <FootageLayer />
      </Sequence>

      {/* Scene voice-over aligned to recorded scene starts */}
      {SCENES.map((sc) => {
        const from = INTRO_FRAMES + Math.round((sc.startMs / 1000) * fps) + 6;
        return (
          <Sequence key={sc.id} from={from}>
            <Audio src={staticFile(`vo/${sc.id}.wav`)} volume={1} />
          </Sequence>
        );
      })}

      {/* Outro */}
      <Sequence from={INTRO_FRAMES + footageFrames} durationInFrames={OUTRO_FRAMES}>
        <Outro />
      </Sequence>
      <Sequence from={INTRO_FRAMES + footageFrames + 8}>
        <Audio src={staticFile("vo/outro.wav")} volume={1} />
      </Sequence>
    </AbsoluteFill>
  );
};
