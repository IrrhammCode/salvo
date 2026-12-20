interface ScoreRingProps {
  score: number;
  verdict: "contact" | "consider" | "skip";
  size?: number;
  className?: string;
}

const RING_COLORS = {
  contact: "#059669",
  consider: "#D97706",
  skip: "#A8A29E",
} as const;

/**
 * Circular score gauge (SVG). The arc draws in on mount and stays flat
 * for reduced-motion users (global reduced-motion rule collapses the animation).
 */
export function ScoreRing({ score, verdict, size = 48, className }: ScoreRingProps) {
  const clamped = Math.max(0, Math.min(100, score));
  const stroke = 4;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - clamped / 100);

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center ${className ?? ""}`}
      style={{ width: size, height: size }}
      title={`Score ${clamped}/100`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#F4F3EF"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={RING_COLORS[verdict]}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          className="ring-draw"
          style={
            {
              "--ring-circ": circumference,
              "--ring-offset": offset,
            } as React.CSSProperties
          }
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center font-mono text-[11px] font-bold tabular-nums text-ink">
        {clamped}
      </span>
    </span>
  );
}
