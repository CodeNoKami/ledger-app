export default function LedgerLogo({
  size = 40,
  className = "",
  useAccent = false,
  style,
  ...props
}) {
  const numericSize = typeof size === "number" ? `${size}px` : size;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      role="img"
      aria-label="Ledger"
      className={className}
      style={{
        width: numericSize,
        height: numericSize,
        minWidth: numericSize,
        minHeight: numericSize,
        flexShrink: 0,
        display: "block",
        ...style,
      }}
      {...props}
    >
      <rect
        x="4"
        y="4"
        width="56"
        height="56"
        rx="15"
        ry="15"
        fill="var(--lg-bg-elevated, #e5e5e3)"
        stroke="var(--lg-border, #9e9e9b)"
        strokeWidth="2.5"
      />
      <path
        d="M17 16v28h19"
        fill="none"
        stroke={
          useAccent ? "var(--lg-accent, #2563eb)" : "var(--lg-label, #141517)"
        }
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <line
        x1="31"
        y1="23"
        x2="47"
        y2="23"
        stroke="var(--lg-label, #141517)"
        strokeWidth="4.5"
        strokeLinecap="round"
      />
      <line
        x1="31"
        y1="33"
        x2="44"
        y2="33"
        stroke="var(--lg-label, #141517)"
        strokeWidth="4.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
