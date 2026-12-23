import { useEffect, useState } from 'react'
import { ArrowUpRight, RotateCcw, Undo2 } from 'lucide-react'
import { services } from '../services'
import { play } from '../stage/engine'
import d from './Demo.module.css'

type Ball = 0 | 1 | 2 | 3 | 4 | 6 | 'Wd' | 'W'
interface Batter { name: string; runs: number; balls: number }
interface State { runs: number; wickets: number; balls: number; over: Ball[]; on: Batter; off: Batter }

const MADE = 158
const MAX_BALLS = 120
const next = ['S. Khan', 'A. Das', 'M. Roy', 'V. Rao']
const pad: Ball[] = [0, 1, 2, 3, 4, 6, 'Wd', 'W']
const opening: State = {
  runs: 142, wickets: 6, balls: 111, over: [1, 4, 'W'],
  on: { name: 'R. Iyer', runs: 48, balls: 31 }, off: { name: 'J. Paul', runs: 3, balls: 2 },
}
const overs = (b: number) => `${Math.floor(b / 6)}.${b % 6}`

function bowl(s: State, ball: Ball): State {
  // The last over stays on screen until the next one begins
  const legal = s.over.filter((b) => b !== 'Wd').length
  const over = legal === 6 ? [ball] : [...s.over, ball]
  if (ball === 'Wd') return { ...s, runs: s.runs + 1, over }
  const balls = s.balls + 1
  const ends = balls % 6 === 0
  let on: Batter = { ...s.on, balls: s.on.balls + 1 }
  let off = s.off
  let { runs, wickets } = s
  if (ball === 'W') {
    on = { name: next[wickets - 6], runs: 0, balls: 0 }
    wickets++
  } else {
    runs += ball
    on.runs += ball
  }
  // Odd runs change ends, and so does the end of an over
  if ((typeof ball === 'number' && ball % 2 === 1) !== ends) [on, off] = [off, on]
  return { runs, wickets, balls, over, on, off }
}

export default function CricketDemo() {
  const [past, setPast] = useState<State[]>([opening])
  const s = past[past.length - 1]
  const need = MADE + 1 - s.runs
  const left = MAX_BALLS - s.balls
  const over = need <= 0 || left === 0 || s.wickets === 10
  const status = need <= 0
    ? `Lions won by ${10 - s.wickets} wicket${s.wickets === 9 ? '' : 's'}`
    : !over ? `Lions need ${need} off ${left} ball${left === 1 ? '' : 's'}`
      : need === 1 ? 'Scores level. A super over decides it' : `Tigers won by ${need - 1} run${need === 2 ? '' : 's'}`

  const said = over ? '' : s.over[s.over.length - 1]
  const call = past.length === 1 ? '' : said === 'W' ? 'Out!' : said === 6 ? 'Six!' : said === 4 ? 'Four!' : ''

  // The viewer's phone gets each ball a moment after it is scored
  const [seen, setSeen] = useState({ s: opening, status: '' })
  useEffect(() => {
    const id = window.setTimeout(() => setSeen({ s, status }), 550)
    return () => clearTimeout(id)
  }, [s, status])

  const add = (ball: Ball) => {
    setPast((p) => [...p, bowl(p[p.length - 1], ball)])
    play(ball === 'W' ? 'wicket' : ball === 4 || ball === 6 ? 'boundary' : 'run')
  }

  return (
    <div className={d.match}>
      <div className={d.scorer}>
        <div className={d.board}>
          <div>
            <span className={d.label}>Lions, {overs(s.balls)} of 20 overs</span>
            <div className={d.big}>{s.runs}<span>/{s.wickets}</span></div>
          </div>
          <div className={d.batters}>
            <span><b>{s.on.name}*</b> {s.on.runs} ({s.on.balls})</span>
            <span>{s.off.name} {s.off.runs} ({s.off.balls})</span>
          </div>
          {call && <span key={past.length} className={d.call} data-ball={said} aria-hidden="true">{call}</span>}
        </div>
        <p className={`${d.need} ${over && need <= 0 ? d.won : ''}`} aria-live="polite">{status}</p>
        <div className={d.over} role="img" aria-label={`This over: ${s.over.join(', ')}`}>
          {s.over.map((b, i) => <span key={i} data-ball={b}>{b}</span>)}
        </div>
        {over ? (
          <div className={d.after}>
            <a className={d.action} href={services[2].url}>
              Score your own match <ArrowUpRight size={16} strokeWidth={2} aria-hidden="true" />
            </a>
            <button type="button" className={d.quietButton} onClick={() => setPast([opening])}>
              <RotateCcw size={16} strokeWidth={1.75} aria-hidden="true" /> Play the chase again
            </button>
          </div>
        ) : (
          <>
            <div className={d.pad}>
              {pad.map((b) => (
                <button key={b} type="button" onClick={() => add(b)} data-ball={b}>
                  {b === 'Wd' ? 'Wide' : b === 'W' ? 'Out' : <>{b}<span className="sr-only"> run{b === 1 ? '' : 's'}</span></>}
                </button>
              ))}
            </div>
            <button type="button" className={d.quietButton} disabled={past.length === 1} onClick={() => setPast((p) => p.slice(0, -1))}>
              <Undo2 size={16} strokeWidth={1.75} aria-hidden="true" /> Undo the last ball
            </button>
          </>
        )}
      </div>
      <figure className={d.viewer} aria-hidden="true">
        <div className={d.phone}>
          <span className={d.live}>Live</span>
          <strong>{seen.s.runs}/{seen.s.wickets}</strong>
          <span>{overs(seen.s.balls)} overs</span>
          <p>{seen.status || status}</p>
          <div className={d.over}>{seen.s.over.slice(-6).map((b, i) => <span key={i} data-ball={b}>{b}</span>)}</div>
          <small>Lions chasing Tigers’ {MADE}</small>
        </div>
        <figcaption>What a friend sees on the live link</figcaption>
      </figure>
    </div>
  )
}
