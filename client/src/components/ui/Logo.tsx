/** App mark: a solid, custom-drawn "e" in an ink box. Same drawing as public/favicon.svg. */
export default function Logo({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" aria-hidden="true" style={{ flexShrink: 0 }}>
      <rect width="512" height="512" rx="112" fill="var(--accent)" />
      <path fill="var(--accent-text)" fillRule="evenodd" d="M448 279H164.8A96 112 0 0 0 258 364H448V442H258A190 190 0 1 1 448 252ZM165.8 221H350.2A96 112 0 0 0 165.8 221Z" />
    </svg>
  )
}
