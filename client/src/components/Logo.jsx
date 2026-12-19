/**
 * CampusFind logo: maroon rounded square with a compass icon,
 * "CampusFind" and "UNIVERSITY OF VAVUNIYA" beside it.
 * Drawn as SVG so it stays sharp at every size.
 */
export function LogoMark({ size = 46 }) {
  return (
    <svg
      className="logo-mark"
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role="img"
      aria-label="CampusFind logo"
    >
      <rect width="64" height="64" rx="18" fill="var(--logo-maroon)" />
      <circle cx="32" cy="32" r="16" fill="none" stroke="#fff" strokeWidth="4" />
      <g transform="rotate(38 32 32)" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinejoin="round" strokeLinecap="round">
        <path d="M32 22 L37.5 32 L32 42 L26.5 32 Z" />
        <path d="M26.5 32 H37.5" />
      </g>
    </svg>
  );
}

export default function Logo() {
  return (
    <span className="logo">
      <LogoMark />
      <span className="logo-text">
        <strong>CampusFind</strong>
        <small>University of Vavuniya</small>
      </span>
    </span>
  );
}