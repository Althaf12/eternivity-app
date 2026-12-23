import { useEffect, useRef } from 'react'
import { listen, type Beat } from '../stage/engine'

const jolts: Partial<Record<Beat, Keyframe[]>> = {
  spend: [{ transform: 'none' }, { transform: 'translateY(-7px) rotate(-7deg)' }, { transform: 'none' }],
  earn: [{ transform: 'none' }, { transform: 'scale(1.28)' }, { transform: 'none' }],
  lock: [{ transform: 'none' }, { transform: 'translateY(3px) scale(.92)' }, { transform: 'none' }],
  unlock: [{ transform: 'none' }, { transform: 'translateY(-7px)' }, { transform: 'none' }],
  boundary: [{ transform: 'none' }, { transform: 'translateY(-10px) rotate(12deg)' }, { transform: 'none' }],
  wicket: [{ transform: 'none' }, { transform: 'rotate(-28deg) translateX(-4px)' }, { transform: 'rotate(16deg)' }, { transform: 'none' }],
  ring: [0, -24, 22, -18, 14, -8, 0].map((a) => ({ transform: `rotate(${a}deg)` })),
}

/** The app's logo in the mini app's title bar. It reacts too, for when the big one is off the screen. */
export default function Mark({ src, beats }: { src: string; beats: Beat[] }) {
  const img = useRef<HTMLImageElement>(null)
  useEffect(() => listen((b) => {
    const frames = beats.includes(b) && jolts[b]
    if (!frames || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    img.current?.animate(frames, { duration: b === 'ring' ? 900 : b === 'wicket' ? 620 : 380, easing: 'ease-out' })
  }), [beats])
  return <img ref={img} src={src} alt="" width={36} height={36} loading="lazy" />
}
