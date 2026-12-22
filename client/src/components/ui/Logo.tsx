/** App mark: the bold "e" of the wordmark, its bottom stroke stretched to the edge of an ink box. Same drawing as public/favicon.svg. */
export default function Logo({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" aria-hidden="true" style={{ flexShrink: 0 }}>
      <rect width="512" height="512" rx="112" fill="var(--accent)" />
      <path fill="var(--accent-text)" d="M222.3 402Q176.3 402 143 383.2Q109.7 364.4 91.9 329.7Q74 295.1 74 247.5Q74 201.1 91.7 166.1Q109.5 131.2 142 111.6Q174.5 92 218.3 92Q247.8 92 273.3 101.4Q298.8 110.8 318.2 129.7Q337.5 148.7 348.4 177.2Q359.3 205.6 359.3 244.3L359.3 266.9L153.8 266.9Q154.6 289.7 162.6 305.8Q171.2 323.6 187 332.4Q202.7 341.3 223.6 341.3H512V402ZM154.3 216.4L281.7 216.4Q280 201.3 275.2 189Q268 171.8 253.8 162.2Q239.7 152.7 219.1 152.7Q198.1 152.7 183.5 162.4Q168.8 172.1 161.3 188.4Q155.7 201.1 154.3 216.4Z" />
    </svg>
  )
}
