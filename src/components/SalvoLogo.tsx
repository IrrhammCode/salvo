import Link from "next/link";

interface SalvoMarkProps {
  size?: number;
  className?: string;
}

/**
 * Salvo mark — three ascending volley strokes on an ink tile.
 * The leading vermilion stroke is the "shot" that lands first.
 */
export function SalvoMark({ size = 28, className }: SalvoMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect width="32" height="32" rx="8" fill="#111110" />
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
  );
}

interface SalvoBrandProps {
  href?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const BRAND_SIZES = {
  sm: { mark: 24, text: "text-[18px]" },
  md: { mark: 28, text: "text-[22px]" },
  lg: { mark: 34, text: "text-[28px]" },
} as const;

export function SalvoBrand({ href, size = "md", className }: SalvoBrandProps) {
  const dims = BRAND_SIZES[size];
  const content = (
    <>
      <SalvoMark size={dims.mark} className="shrink-0" />
      <span
        className={`font-display font-extrabold leading-none tracking-[-0.04em] text-ink ${dims.text}`}
      >
        Salvo
        <span aria-hidden="true" className="text-accent">
          .
        </span>
      </span>
    </>
  );

  if (href) {
    return (
      <Link
        href={href}
        className={`inline-flex items-center gap-2.5 rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${className ?? ""}`}
      >
        {content}
      </Link>
    );
  }

  return (
    <span className={`inline-flex items-center gap-2.5 ${className ?? ""}`}>
      {content}
    </span>
  );
}
