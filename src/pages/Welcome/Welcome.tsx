import { useCallback, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import { ArrowDown, ArrowUpRight, Bell, ChevronDown, Lock } from 'lucide-react'
import { PORTAL_URL } from '../../config'
import { href } from '../../lib/router'
import { services, type Service } from './services'
import Stage from './stage/Stage'
import type { Beat } from './stage/engine'
import Mark from './demos/Mark'
import MoneyDemo from './demos/MoneyDemo'
import VaultDemo from './demos/VaultDemo'
import CricketDemo from './demos/CricketDemo'
import TasksDemo from './demos/TasksDemo'
import AccountDemo from './demos/AccountDemo'
import demo from './demos/Demo.module.css'
import frame from './Frame.module.css'
import styles from './Welcome.module.css'
import { keepPlace } from './place'
import '@fontsource-variable/red-hat-display'
import '@fontsource/jetbrains-mono/400.css'
import './site.css'

const [money, vault, cricket, tasks] = services
const register = href('register')
const signIn = href('sign-in')

const beats: Record<string, Beat[]> = {
  money: ['spend', 'earn'], vault: ['lock', 'unlock'], cricket: ['boundary', 'wicket'], tasks: ['ring'],
}

/** A glimpse of each app on the opening screen. */
const glimpses = [
  { id: 'money', app: money, inside: <><strong>₹55,253</strong><span>Balance this month</span></> },
  { id: 'vault', app: vault, inside: <><strong className={styles.dots}>••••••••</strong><span><Lock size={14} strokeWidth={2} aria-hidden="true" /> Locked on your phone</span></> },
  { id: 'cricket', app: cricket, inside: <><strong>142/6</strong><span>Lions need 17 off 9 balls</span></> },
  { id: 'tasks', app: tasks, inside: <><strong className={styles.words2}>Call the bank</strong><span><Bell size={14} strokeWidth={2} aria-hidden="true" /> Today, 1:30 PM</span></> },
]

const facts = [
  { title: 'Free', text: 'All four apps. There is nothing to pay and no card to enter' },
  { title: 'No ads', text: 'And no advertising or tracking cookies. Visits are counted without cookies' },
  { title: 'Two-step sign-in', text: 'Turn on a 6-digit code once and it guards all four apps' },
  { title: 'On your computer too', text: 'Same apps, same account, in any browser' },
]

const questions = [
  { q: 'Can I look around without an account?', a: <>Yes, in Expense Tracker and Cricket Scorer, which both have a guest mode. Password Vault and Task Reminder keep things for you between visits, so they need an account.</> },
  { q: 'What if I forget my master password?', a: <>Then nobody can open the vault, including us. That is the price of keeping it private. Your Eternivity password is a separate one, and that you can reset.</> },
  { q: 'Can I score a match with no signal?', a: <>Yes. Open Cricket Scorer before you leave for the ground. Every ball is kept on your phone and sent when you are back online.</> },
  { q: 'What do you do with my data?', a: <>We use it to run the apps for you, and we do not sell it. You can ask for a copy, and delete your account in all four apps from your account page. The <a href={`${PORTAL_URL}/privacy`}>privacy policy</a> says what is kept and who runs Eternivity.</> },
]

const year = new Date().getFullYear()
const footer = [
  ['/about', 'About'], ['/contact', 'Contact'], ['/privacy', 'Privacy policy'], ['/terms', 'Terms'],
  ['/cookies', 'Cookies'], ['/refunds', 'Refunds'], ['/safe-usage', 'Safe usage'],
]

/**
 * What people see before they sign in: the home page of eternivity.com, built into the app so it opens at once and
 * works offline. stage/, demos/ and Welcome.module.css are copies from the portal's src/pages/Home (see README);
 * this file differs, because its buttons open the app's own screens.
 */
export default function Welcome() {
  const root = useRef<HTMLDivElement>(null)
  const [drawn, setDrawn] = useState(false)
  const ready = useCallback((ok: boolean) => setDrawn(ok), [])

  // The site's own colours, type and buttons, only while this page is showing
  useLayoutEffect(() => {
    document.documentElement.classList.add('site')
    const leave = keepPlace()
    return () => {
      leave()
      document.documentElement.classList.remove('site')
    }
  }, [])

  const jump = (e: MouseEvent, id: string) => {
    e.preventDefault()
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const target = document.getElementById(id)
    target?.scrollIntoView({ behavior: still ? 'auto' : 'smooth' })
    target?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true })
  }

  /** Where a logo belongs. A plain picture stands in until the scene runs. */
  const spot = (logo: number, art: string, turn = 0) => (
    <div className={styles.spot} data-stage={logo} data-turn={turn}>
      {!drawn && <img src={art} alt="" width={420} height={420} loading="lazy" />}
    </div>
  )

  const bar = (app: Service, id: string) => (
    <div className={demo.bar}>
      <Mark src={app.logo} beats={beats[id]} />
      <strong>{app.name}</strong>
      <span>Example, try it</span>
    </div>
  )

  /** The way on: straight into the app for guests and members, an account first where the app needs one. */
  const go = (app: Service, guest: boolean, note: string) => (
    <div className={styles.go}>
      {guest ? (
        <a href={app.url} className="btn-primary">Use it now as a guest <ArrowUpRight size={16} strokeWidth={1.75} aria-hidden="true" /></a>
      ) : (
        <a href={register} className="btn-primary">Create a free account</a>
      )}
      <a href={`${PORTAL_URL}${app.page}`} className="btn-secondary">See all it does<span className="sr-only">: {app.name}</span></a>
      <p>{note}</p>
    </div>
  )

  const color = (c: string) => ({ '--app': c }) as CSSProperties

  return (
    <>
    <div className={frame.scene} aria-hidden="true" />
    <div className={frame.page}>
    <header className={frame.header}>
      <div className={frame.bar}>
        <span className={frame.brand}><img src="/logo/eternivity-mark.webp" alt="" width={28} height={28} />Eternivity</span>
        <a href={signIn} className={frame.signIn}>Sign in</a>
      </div>
    </header>
    <main className={styles.home} ref={root}>
      <Stage root={root} onReady={ready} />

      <section className={styles.hero}>
        <div className={styles.heroStage} data-stage="0" data-turn="-0.2" data-reed="1" />
        <div className={styles.heroText}>
          <h1><span>Your money, passwords, cricket and to-dos. </span><span>One free account.</span></h1>
          <p className={styles.lead}>Four apps in one place. Try each one right here, before you sign up.</p>
          <div className={styles.actions}>
            <a href={register} className="btn-primary">Create a free account</a>
            <a href="#money" className="btn-secondary" onClick={(e) => jump(e, 'money')}>Try them first <ArrowDown size={16} strokeWidth={1.75} aria-hidden="true" /></a>
          </div>
        </div>
        <nav className={styles.glimpses} data-pane aria-label="The apps">
          {glimpses.map((g) => (
            <a key={g.id} href={`#${g.id}`} onClick={(e) => jump(e, g.id)}>
              <b><img src={g.app.logo} alt="" width={32} height={32} />{g.app.name}</b>
              {g.inside}
            </a>
          ))}
        </nav>
      </section>

      <section id="money" className={`${styles.chapter} ${styles.money}`} style={color('#8cc63a')} aria-labelledby="money-title">
        <div className={styles.words}>
          <h2 id="money-title" tabIndex={-1}>Know where every rupee went</h2>
          <p>Add what you earn and spend, and watch the month fill up. Plan bills ahead, bring in an HDFC statement as a PDF, or take it all out as Excel.</p>
        </div>
        {spot(1, '/logo/expense_tracker.webp', -0.07)}
        <div className={demo.window} data-pane role="group" aria-label="Try Expense Tracker">
          {bar(money, 'money')}
          <MoneyDemo />
        </div>
        {go(money, true, 'Guest mode opens with demo data and is cleared when you close the app.')}
      </section>

      <section id="vault" className={`${styles.chapter} ${styles.vault}`} style={color('#5b8cff')} aria-labelledby="vault-title">
        <div className={styles.words}>
          <h2 id="vault-title" tabIndex={-1}>We store your passwords. We can’t read them.</h2>
          <p>Password Vault encrypts everything on your device, with a key made from a master password only you know.</p>
        </div>
        <VaultDemo between={spot(2, '/logo/password_vault.webp')} mark={<Mark src={vault.logo} beats={beats.vault} />} />
        {go(vault, false, 'Forget the master password and nobody can open the vault, so pick one you’ll remember.')}
      </section>

      <section id="cricket" className={`${styles.chapter} ${styles.cricket}`} style={color('#ff6a5c')} aria-labelledby="cricket-title">
        <div className={styles.words}>
          <h2 id="cricket-title" tabIndex={-1}>You score. Everyone watches.</h2>
          <p>Cricket Scorer works out free hits and super overs, and keeps going when the signal drops. Share one link and people follow every ball. Finish this chase:</p>
        </div>
        {spot(3, '/logo/cricket-scorer.webp', 0.06)}
        <div className={demo.window} data-pane role="group" aria-label="Try Cricket Scorer">
          {bar(cricket, 'cricket')}
          <CricketDemo />
        </div>
        {go(cricket, true, 'Score as a guest on your own phone. Sign in to share a live link.')}
      </section>

      <section id="tasks" className={`${styles.chapter} ${styles.tasks}`} style={color('#2bbfa9')} aria-labelledby="tasks-title">
        <div className={styles.words}>
          <h2 id="tasks-title" tabIndex={-1}>Write it down. Then forget it.</h2>
          <p>Task Reminder comes back to you on time, by email if the app is closed. Share a list with family, and start each day with what’s still open.</p>
        </div>
        {spot(4, '/logo/task-reminder.webp', 0.05)}
        <div className={demo.window} data-pane role="group" aria-label="Try Task Reminder">
          {bar(tasks, 'tasks')}
          <TasksDemo />
        </div>
        {go(tasks, false, 'Your list is on every device you sign in on.')}
      </section>

      <section className={`${styles.chapter} ${styles.one}`} aria-labelledby="account-title">
        <div className={styles.words}>
          <h2 id="account-title">One sign-in opens all four</h2>
          <p>Sign in here and every app already knows you. Sign out, and you’re signed out of all of them on this phone.</p>
        </div>
        {spot(0, '/logo.webp', -0.06)}
        <AccountDemo signedIn={false} />
      </section>

      <div className={styles.facts}>
        {facts.map((f) => (
          <div key={f.title}>
            <h3>{f.title}</h3>
            <p>{f.text}</p>
          </div>
        ))}
      </div>

      <section className={styles.asked} aria-labelledby="asked-title">
        <h2 id="asked-title">Good to know</h2>
        <div>
          {questions.map((x) => (
            <details key={x.q}>
              <summary>{x.q}<ChevronDown size={20} strokeWidth={1.75} aria-hidden="true" /></summary>
              <p>{x.a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className={styles.end}>
        <div className={styles.endText}>
          <h2>Start with the one you need today</h2>
          <p>The other three will be there when you want them.</p>
          <div className={styles.actions}>
            <a href={register} className="btn-primary">Create a free account</a>
            <a href={signIn} className="btn-secondary">Sign in</a>
          </div>
        </div>
        <div className={styles.endStage} data-stage="0" data-turn="-0.2" data-reed="1" />
      </section>
    </main>
    <footer className={frame.footer}>
      <nav aria-label="Footer">
        {footer.map(([path, name]) => <a key={path} href={`${PORTAL_URL}${path}`}>{name}</a>)}
      </nav>
      <p>© {year} Eternivity</p>
    </footer>
    </div>
    </>
  )
}
