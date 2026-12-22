/** App mark: the "e" of the wordmark (Inter Bold outline) in an ink box. Same drawing as public/favicon.svg. */
export default function Logo({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" aria-hidden="true" style={{ flexShrink: 0 }}>
      <rect width="512" height="512" rx="112" fill="var(--accent)" />
      <path fill="var(--accent-text)" d="M261.5 406Q217 406 184.8 387.8Q152.5 369.6 135.2 336.1Q118 302.5 118 256.5Q118 211.5 135.1 177.8Q152.3 144 183.7 125Q215.2 106 257.6 106Q286.2 106 310.9 115.1Q335.5 124.2 354.3 142.5Q373 160.9 383.5 188.4Q394 216 394 253.4V275.2H195.2Q195.9 297.3 203.7 312.9Q212.1 330.1 227.3 338.7Q242.5 347.2 262.8 347.2Q276.5 347.2 287.7 343.3Q298.9 339.4 306.8 331.8Q314.8 324.1 318.9 312.9L389.6 326.2Q382.6 350.1 365.2 368.2Q347.8 386.2 321.6 396.1Q295.5 406 261.5 406ZM195.7 226.4H318.9Q317.4 211.8 312.7 199.8Q305.7 183.2 292 174Q278.4 164.8 258.3 164.8Q238.1 164.8 223.9 174.1Q209.7 183.5 202.4 199.3Q197 211.5 195.7 226.4Z" />
    </svg>
  )
}
