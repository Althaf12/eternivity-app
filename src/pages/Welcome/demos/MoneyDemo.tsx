import { useEffect, useRef, useState } from 'react'
import { Eye, EyeOff, Undo2 } from 'lucide-react'
import { play } from '../stage/engine'
import d from './Demo.module.css'

const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`
/** What went out on each day so far, rent on the 1st; the visitor's own entries land on the last day. */
const days = [18000, 420, 0, 1180, 640, 310, 0, 2150, 380, 0, 940, 260, 1500, 0, 720, 1090, 330, 0, 580, 1450, 0]
const START = { balance: 55253, spent: { Rent: 18000, Groceries: 6420, 'Eating out': 2380, Travel: 3150 } as Record<string, number> }
const choices = [
  { name: 'Vegetables', amount: 640, category: 'Groceries' },
  { name: 'Dinner', amount: 850, category: 'Eating out' },
  { name: 'Train ticket', amount: 1275, category: 'Travel' },
  { name: 'Freelance work', amount: 5000 },
]

/** Counts the shown number to its new value; instant when the visitor prefers reduced motion. */
function useCountTo(target: number) {
  const [value, setValue] = useState(target)
  const from = useRef(target)
  useEffect(() => {
    const begin = from.current
    if (begin === target || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      from.current = target
      setValue(target)
      return
    }
    let frame = 0
    const t0 = performance.now()
    const tick = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - t0) / 600))
      from.current = begin + (target - begin) * (1 - Math.pow(1 - k, 3))
      setValue(from.current)
      if (k < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [target])
  return value
}

export default function MoneyDemo() {
  const [added, setAdded] = useState<typeof choices>([])
  const [hidden, setHidden] = useState(false)

  const spent = { ...START.spent }
  let balance = START.balance
  for (const e of added) {
    if (e.category) spent[e.category] += e.amount
    balance += e.category ? -e.amount : e.amount
  }
  const total = Object.values(spent).reduce((a, b) => a + b, 0)
  const today = added.reduce((sum, e) => sum + (e.category ? e.amount : 0), 0)
  // Rent would flatten every other day, so columns grow with the square root
  const tall = (n: number) => Math.min(1, Math.sqrt(n / 18000))
  const shown = useCountTo(balance)
  const show = (n: number) => (hidden ? '₹•••••' : inr(n))
  const last = added[added.length - 1]

  const add = (c: (typeof choices)[number]) => {
    setAdded((l) => [...l, c])
    play(c.category ? 'spend' : 'earn')
  }

  return (
    <>
      <div className={d.top}>
        <div>
          <span className={d.label}>Balance</span>
          <div className={d.figure}>{show(shown)}</div>
        </div>
        <button type="button" className={d.round} onClick={() => setHidden((h) => !h)} aria-pressed={hidden} aria-label="Hide amounts">
          {hidden ? <EyeOff size={18} strokeWidth={1.75} aria-hidden="true" /> : <Eye size={18} strokeWidth={1.75} aria-hidden="true" />}
        </button>
      </div>
      <p className={d.note} aria-live="polite">
        {last ? `${last.name} ${last.category ? '−' : '+'}${hidden ? '₹•••' : inr(last.amount)}. ` : ''}Spent this month: {show(total)}
      </p>
      <div className={d.month} aria-hidden="true">
        {Array.from({ length: 31 }, (_, i) => {
          const n = i < 21 ? days[i] : i === 21 ? today : 0
          return <i key={i} className={i === 21 ? d.today : i > 21 ? d.later : undefined}><b style={{ transform: `scaleY(${tall(n)})` }} /></i>
        })}
        <span>1</span><span>Today</span><span>31</span>
      </div>
      <dl className={d.sums}>
        {Object.entries(spent).map(([name, amount]) => <div key={name}><dt>{name}</dt><dd>{show(amount)}</dd></div>)}
      </dl>
      <div className={d.chips}>
        {choices.map((c) => (
          <button key={c.name} type="button" onClick={() => add(c)}>
            {c.name} <span>{c.category ? '−' : '+'}{inr(c.amount)}</span>
          </button>
        ))}
        {added.length > 0 && (
          <button type="button" className={d.quiet} onClick={() => setAdded((l) => l.slice(0, -1))}>
            <Undo2 size={16} strokeWidth={1.75} aria-hidden="true" /> Undo
          </button>
        )}
      </div>
    </>
  )
}
