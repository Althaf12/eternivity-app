import { useEffect, useRef, useState, type RefObject } from 'react'
import { start } from './engine'
import styles from './Stage.module.css'

/** The moving scene behind the home page. Until it runs, or where it can't, plain pictures stand in. */
export default function Stage({ root, onReady }: { root: RefObject<HTMLElement | null>; onReady: (ok: boolean) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [on, setOn] = useState(false)

  useEffect(() => {
    if (!canvas.current || !root.current) return
    const el = canvas.current
    const stop = start(el, root.current, () => { setOn(true); onReady(true) })
    if (!stop) return
    const lost = (e: Event) => { e.preventDefault(); setOn(false); onReady(false) }
    el.addEventListener('webglcontextlost', lost)
    return () => {
      el.removeEventListener('webglcontextlost', lost)
      stop()
    }
  }, [root, onReady])

  return <canvas ref={canvas} className={`${styles.stage} ${on ? styles.on : ''}`} aria-hidden="true" />
}
