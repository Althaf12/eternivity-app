import { useState } from 'react'
import { KeyRound, LogOut } from 'lucide-react'
import { services } from '../services'
import { play } from '../stage/engine'
import h from '../Welcome.module.css'

/** One press lights every app, as one sign-in does. */
export default function AccountDemo({ signedIn }: { signedIn: boolean }) {
  const [tried, setInside] = useState(false)
  const inside = signedIn || tried
  return (
    <div className={`${h.account} ${inside ? h.inside : ''}`}>
      <ul>
        {services.map((s, i) => (
          <li key={s.name} style={{ transitionDelay: `${i * 70}ms` }}>
            <img src={s.logo} alt="" width={48} height={48} loading="lazy" />
            <strong>{s.name}</strong>
            <span>{inside ? 'Signed in' : 'Signed out'}</span>
          </li>
        ))}
      </ul>
      {!signedIn && <button type="button" className="btn-secondary" onClick={() => { setInside((v) => !v); play('earn') }}>
        {inside
          ? <><LogOut size={16} strokeWidth={1.75} aria-hidden="true" /> Sign out once</>
          : <><KeyRound size={16} strokeWidth={1.75} aria-hidden="true" /> Try it: sign in once</>}
      </button>}
      <span className="sr-only" role="status">{inside ? 'Signed in to all four apps' : ''}</span>
    </div>
  )
}
