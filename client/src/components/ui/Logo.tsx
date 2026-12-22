/** App mark: an "e" whose bottom stroke runs on to the edge of its ink box. Same drawing as public/favicon.svg. */
export default function Logo({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" aria-hidden="true" style={{ flexShrink: 0 }}>
      <rect width="512" height="512" rx="112" fill="var(--accent)" />
      <path fill="none" stroke="var(--accent-text)" strokeWidth="46" d="M96 250H356A130 130 0 1 0 226 380H512" />
    </svg>
  )
}
