import { LogoMark } from '../components/Logo'

export default function Splash() {
  return (
    <main
      style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg)' }}
      aria-busy="true"
      aria-label="Loading"
    >
      <LogoMark size={64} />
    </main>
  )
}
