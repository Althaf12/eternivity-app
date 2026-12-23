/** The Eternivity mark (brass infinity), same drawing as the portal favicon. */
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#121931" />
      <path
        d="M16 16c-2.6-3.9-5-5.8-7.6-5.8a5.8 5.8 0 0 0 0 11.6c2.6 0 5-1.9 7.6-5.8Zm0 0c2.6 3.9 5 5.8 7.6 5.8a5.8 5.8 0 0 0 0-11.6c-2.6 0-5 1.9-7.6 5.8Z"
        fill="none"
        stroke="#d4a55a"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function Wordmark() {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
      <LogoMark size={30} />
      <span style={{ fontFamily: 'var(--display)', fontWeight: 600, fontSize: 19, letterSpacing: '-0.01em' }}>
        Eternivity
      </span>
    </span>
  )
}
