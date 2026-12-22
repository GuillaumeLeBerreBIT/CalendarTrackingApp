/** App mark: a fine, slightly tilted "e" in an ink box. Same drawing as public/favicon.svg. */
export default function Logo({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" aria-hidden="true" style={{ flexShrink: 0 }}>
      <rect width="512" height="512" rx="112" fill="var(--accent)" />
      <path fill="none" stroke="var(--accent-text)" strokeWidth="46" transform="rotate(-18 256 256)" d="M118 256H394A138 138 0 1 0 358.6 348.3" />
    </svg>
  )
}
