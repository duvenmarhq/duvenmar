/** The Lot mark. Eye slit is a true cut-out, so the mark works on any background. */
export function LotMark({ size = 32, title }: { size?: number; title?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role={title ? "img" : "presentation"}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <line x1="32" y1="2" x2="32" y2="13" stroke="var(--muted)" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M24.5 17.2c0-2.6 3.4-4.4 7.5-4.4s7.5 1.8 7.5 4.4c0 .6-.4 1-1 1h-13c-.6 0-1-.4-1-1z" fill="var(--accent)" />
      <path
        fillRule="evenodd"
        fill="currentColor"
        d="M32 61C26 54 17 44.5 17 33.5 17 25 23.7 19.5 32 19.5S47 25 47 33.5C47 44.5 38 54 32 61zM24.8 30a2.3 2.3 0 0 0 0 4.6h14.4a2.3 2.3 0 0 0 0-4.6z"
      />
    </svg>
  );
}
