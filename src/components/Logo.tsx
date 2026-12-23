/** The Eternivity logo. */
export function LogoMark({ size = 32 }: { size?: number }) {
  return <img src="/logo.webp" alt="" width={size} height={size} />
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
