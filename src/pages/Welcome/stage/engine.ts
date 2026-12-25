import { fragment, vertex } from './shader'

export type Beat = 'spend' | 'earn' | 'lock' | 'unlock' | 'run' | 'boundary' | 'wicket' | 'ring'

/** The mini apps tell the scene what just happened, so the logo beside them can react. */
const listeners = new Set<(b: Beat) => void>()
export const play = (b: Beat) => listeners.forEach((l) => l(b))
export const listen = (l: (b: Beat) => void) => { listeners.add(l); return () => { listeners.delete(l) } }

interface Stop {
  x: number; y: number; size: number; turn: number; reed: number; logo: number
  /** Stays in view beside its section, and changes into the next logo there. */
  pinned: boolean
  /** Top of its section, and the range its middle may take on the page. */
  top: number; low: number; high: number
  /** Middle of the logo before it on the page. */
  before: number
  /** Where on the scroll the logo leaves the place before, and where it arrives. It travels when there is no room beside the text. */
  travels: boolean; leaves: number; lands: number
}
interface Spring { v: number; to: number; s: number }

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const ease = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
const mix = (a: number, b: number, t: number) => a + (b - a) * t

/**
 * Paints the scene behind the home page. Each [data-stage] element marks where a logo belongs, and scrolling turns one
 * logo into the next. Where the styles make its place sticky the logo stays in view and changes there; on phones it
 * travels down behind the page to its next place. It only draws when something moved, so a page at rest costs nothing.
 * Returns null when the browser has no WebGL; the page then shows plain pictures instead.
 */
export function start(canvas: HTMLCanvasElement, root: HTMLElement, onReady: () => void) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' })
  if (!gl) return null
  const build = (type: number, src: string) => {
    const s = gl.createShader(type)!
    gl.shaderSource(s, src)
    gl.compileShader(s)
    return s
  }
  const program = gl.createProgram()!
  gl.attachShader(program, build(gl.VERTEX_SHADER, vertex))
  gl.attachShader(program, build(gl.FRAGMENT_SHADER, fragment))
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn('Scene not drawn:', gl.getProgramInfoLog(program))
    return null
  }
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const corner = gl.getAttribLocation(program, 'a')
  gl.enableVertexAttribArray(corner)
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0)
  const at = (n: string) => gl.getUniformLocation(program, n)
  const u = {
    res: at('res'), px: at('px'), at: at('at'), size: at('size'), turn: at('turn'), tilt: at('tilt'), lamp: at('lamp'),
    reed: at('reed'), flute: at('flute'), veil: at('veil'), show: at('show'), from: at('from'), to: at('to'), t: at('t'), kick: at('kick[0]'), seat: at('seat'),
  }

  const still = window.matchMedia('(prefers-reduced-motion: reduce)')
  let quality = Math.min(window.devicePixelRatio || 1, 1.5)
  let stops: Stop[] = []
  let W = 0
  let H = 0
  let narrow = false
  let end = 0
  // Top and foot of each frosted pane on the page
  let panes: [number, number][] = []
  let frame = 0
  let last = 0
  let slow = 0
  let born = 0
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 }
  // x, y, turn and scale of each of the five pieces
  const springs: Spring[] = Array.from({ length: 20 }, () => ({ v: 0, to: 0, s: 0 }))
  const kicks = new Float32Array(20)
  const timers = new Set<number>()
  const seat: Spring = { v: 0.075, to: 0.075, s: 0 }

  const picture = new Image()
  picture.onload = () => {
    // Sized for this screen, so small logos stay smooth
    const small = document.createElement('canvas')
    const scale = window.innerWidth <= 880 ? 0.5 : 1
    small.width = picture.naturalWidth * scale
    small.height = picture.naturalHeight * scale
    const pen = small.getContext('2d')
    if (!pen) return
    pen.imageSmoothingQuality = 'high'
    pen.drawImage(picture, 0, 0, small.width, small.height)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, small)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    born = performance.now()
    onReady()
    wake()
  }
  picture.src = '/scene/pieces.webp'

  /** Middle of a logo on the screen. */
  const height = (s: Stop, scroll: number) => Math.min(s.high, Math.max(s.low, scroll + H * 0.54)) - scroll

  /** How far a logo has formed: 0 when its section, or the logo itself, comes up the screen; 1 when it is in place. */
  const begun = (s: Stop, scroll: number) => {
    if (s.travels) return (scroll - s.leaves) / (Math.min(end, s.lands + H * 0.2) - s.leaves)
    return (scroll - s.leaves) / Math.max(1, s.lands - s.leaves)
  }

  const measure = () => {
    W = canvas.clientWidth
    H = canvas.clientHeight
    narrow = W <= 880
    canvas.width = Math.round(W * quality)
    canvas.height = Math.round(H * quality)
    gl.viewport(0, 0, canvas.width, canvas.height)
    stops = Array.from(root.querySelectorAll<HTMLElement>('[data-stage]')).map((el) => {
      const r = el.getBoundingClientRect()
      const s = (el.closest('section') ?? el).getBoundingClientRect()
      const y = r.top + r.height / 2 + window.scrollY
      const pinned = getComputedStyle(el).position === 'sticky'
      const top = s.top + window.scrollY
      return {
        x: r.left + r.width / 2, y, size: r.width, pinned, top, before: -Infinity, travels: false, leaves: 0, lands: 0,
        low: pinned ? top + r.width * 0.62 : y, high: pinned ? top + s.height - r.width * 0.56 : y,
        turn: Number(el.dataset.turn ?? 0), reed: Number(el.dataset.reed ?? 0), logo: Number(el.dataset.stage),
      }
    })
    end = document.documentElement.scrollHeight - window.innerHeight
    panes = Array.from(root.querySelectorAll('[data-pane]')).map((el) => {
      const r = el.getBoundingClientRect()
      return [r.top + window.scrollY, r.bottom + window.scrollY]
    })
    // Neighbours that both stay in view share one place, so the logo never leaves it while it changes
    stops.forEach((s, n) => {
      if (n) {
        s.before = stops[n - 1].y
        s.travels = !s.pinned && !stops[n - 1].pinned && !still.matches
        s.leaves = Math.max(16, s.before - H * 0.22)
        s.lands = Math.max(s.leaves + 120, Math.min(end - 40, s.y - H * 0.74))
        if (s.pinned) {
          // On a tall screen several sections are in view at once. The logo still waits for the first scroll, and each
          // change waits for the one before it, so every one plays out in full
          const prev = stops[n - 1]
          s.leaves = Math.max(prev.pinned ? prev.lands + H * 0.06 : 16, s.top - H * 0.84)
          s.lands = Math.max(s.leaves + Math.min(H * 0.46, (s.top - prev.top) * 0.6), s.top - H * 0.38)
        } else if (!s.travels) {
          // It forms where it stands: as it comes into view, or once the logo before it is out of the way
          const prev = stops[n - 1]
          const from = Math.max(H * 0.8, Math.min(H + s.size * 0.4, s.y - s.before + H * 0.08))
          s.leaves = Math.max(s.y - from, prev.pinned ? prev.lands + H * 0.06 : -Infinity)
          s.lands = Math.max(s.leaves + 1, Math.min(end, s.y - H * 0.5))
        }
      }
      if (s.pinned && stops[n - 1]?.pinned) s.low = -Infinity
      if (s.pinned && stops[n + 1]?.pinned) s.high = Infinity
    })
    // Where the page is too short for all of them, the last ones start sooner so that each still completes
    let limit = end
    for (let n = stops.length - 1; n > 0 && !stops[n].travels; n--) {
      const s = stops[n]
      const room = s.pinned ? s.lands - s.leaves : Math.max(s.lands - s.leaves, H * 0.2)
      s.lands = Math.min(s.lands, limit)
      s.leaves = Math.max(16, Math.min(s.leaves, s.lands - Math.min(room, H * 0.2)))
      limit = s.leaves
    }
    wake()
  }

  const wake = () => {
    if (!frame && born) {
      last = 0
      frame = requestAnimationFrame(draw)
    }
  }

  const draw = (now: number) => {
    frame = 0
    if (!stops.length) return
    const dt = last ? Math.min(0.034, (now - last) / 1000) : 1 / 60
    // Drop the resolution on a device that can't keep up
    if (last && now - last > 30) slow++
    else if (slow) slow--
    last = now
    if (slow > 14 && quality > 0.8) {
      quality = Math.max(0.75, quality * 0.75)
      slow = 0
      measure()
    }
    let moving = false

    const swing = (s: Spring) => {
      s.s += ((s.to - s.v) * 190 - s.s * 13) * dt
      s.v += s.s * dt
      if (Math.abs(s.to - s.v) > 0.0004 || Math.abs(s.s) > 0.004) moving = true
      else { s.v = s.to; s.s = 0 }
      return s.v
    }
    springs.forEach((s, i) => { kicks[i] = swing(s) })
    gl.uniform1f(u.seat, swing(seat))
    pointer.x += (pointer.tx - pointer.x) * Math.min(1, dt * 6)
    pointer.y += (pointer.ty - pointer.y) * Math.min(1, dt * 6)
    if (Math.abs(pointer.tx - pointer.x) + Math.abs(pointer.ty - pointer.y) > 0.002) moving = true

    const scroll = window.scrollY
    // The logo being made is the last one whose turn has begun
    let i = 0
    let way = 1
    for (let n = 1; n < stops.length; n++) {
      const w = begun(stops[n], scroll)
      if (w <= 0) break
      i = n
      way = Math.min(1, w)
    }
    const b = stops[i]
    const a = stops[i - 1] ?? b
    const held = b.pinned

    let go = held ? ease(0, 0.9, way) : 1
    let turnInto = clamp((way - 0.05) / 0.9)
    let show = 1
    if (b.travels) {
      // Down behind the page, faint enough to read over, and into the next logo as it comes out into the open
      const passed = clamp((scroll - b.leaves) / (b.lands - b.leaves))
      go = passed * passed * (3 - 2 * passed)
      turnInto = clamp((way - 0.3) / 0.7)
      const y = mix(a.y, b.y, go)
      const away = ease(a.size * 0.04, a.size * 0.3, y - a.y) * ease(0, b.size * 0.4, b.y - y)
      // Frosted glass softens it, so behind a pane it can glow; behind bare words it has to be faint
      const reach = a.size * 0.5
      const behind = clamp(panes.reduce((sum, [top, foot]) => sum + Math.max(0, Math.min(foot, y + reach) - Math.max(top, y - reach)), 0) / (reach * 2))
      show = mix(1, mix(0.3, 0.78, behind * behind), away)
    }
    if (still.matches) turnInto = go = way < 0.5 && held ? 0 : 1
    if (!held && i && !b.travels) show = ease(0, 0.12, way)
    // One about to hand over to a logo further down the page leaves before that one comes into view
    const after = stops[i + 1]
    if (after && !after.pinned && !after.travels) show *= 1 - ease(-0.2, -0.02, begun(after, scroll))
    // The light sweeps across once when the page opens
    const age = still.matches ? 1 : clamp((now - born) / 2400)
    if (age < 1) moving = true
    const sweep = Math.pow(1 - age, 3)
    const reed = still.matches ? mix(a.reed, b.reed, go) : mix(a.reed, b.reed, ease(0.05, 0.5, way))
    const size = mix(a.size, b.size, go)

    gl.uniform2f(u.res, canvas.width, canvas.height)
    gl.uniform1f(u.px, canvas.width / W)
    gl.uniform2f(u.at, mix(a.x, b.x, go), mix(height(a, scroll), height(b, scroll), go))
    gl.uniform1f(u.size, size)
    gl.uniform1f(u.turn, mix(a.turn, b.turn, go) + sweep * 0.12)
    gl.uniform2f(u.tilt, pointer.x * 0.12, pointer.y * 0.12)
    gl.uniform2f(u.lamp, -pointer.x * 0.3 - sweep * 0.9, -pointer.y * 0.24 + sweep * 0.25)
    gl.uniform1f(u.reed, reed)
    gl.uniform1f(u.flute, clamp(W * 0.0215, 20, 44))
    if (narrow) gl.uniform4f(u.veil, 0, 0, 0, 0)
    else gl.uniform4f(u.veil, 0.36, 0.62, 0, 0)
    gl.uniform1f(u.show, show * ease(0, 0.35, still.matches ? 1 : (now - born) / 1400))
    gl.uniform1i(u.from, a.logo)
    gl.uniform1i(u.to, b.logo)
    gl.uniform1f(u.t, turnInto)
    gl.uniform4fv(u.kick, kicks)
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    if (moving) frame = requestAnimationFrame(draw)
    else last = 0
  }

  const set = (piece: number, x = 0, y = 0, turn = 0, scale = 0) =>
    [x, y, turn, scale].forEach((v, k) => { springs[piece * 4 + k].to = v })
  const hit = (piece: number, x = 0, y = 0, turn = 0, scale = 0) =>
    [x, y, turn, scale].forEach((v, k) => { springs[piece * 4 + k].s += v })
  const later = (ms: number, fn: () => void) => {
    const id = window.setTimeout(() => { timers.delete(id); fn(); wake() }, ms)
    timers.add(id)
  }

  const beat = (b: Beat) => {
    if (still.matches) {
      // No movement, but the padlock still shows whether it is open
      if (b === 'lock' || b === 'unlock') { seat.v = seat.to = b === 'lock' ? 0.075 : -0.07; wake() }
      return
    }
    if (b === 'spend') { hit(1, 0, -1.3, 0.5); hit(0, 0.6, 0, 0, -1.6) }
    if (b === 'earn') { hit(1, 0, -2.1, -0.8); hit(0, 0, 0, 0, 2.6); hit(2, 0, 0.3, 0, 0.5) }
    if (b === 'unlock') { seat.to = -0.07; hit(0, 0, 0, 0.9) }
    if (b === 'lock') { seat.to = 0.075; hit(2, 0, 0.5) }
    if (b === 'run') hit(1, -0.5, -1.7, 4)
    if (b === 'boundary') { hit(1, 1.5, -3.2, 9); hit(0, 0, 0.7, 1.4) }
    if (b === 'wicket') {
      set(1, -0.1, 0.28, -2)
      set(0, -0.06, -0.12, -0.7)
      set(2, -0.05, 0.02, -0.34)
      set(3, 0.02, 0.03, 0.12)
      set(4, 0.09, 0.02, 0.4)
      later(1100, () => [0, 1, 2, 3, 4].forEach((p) => set(p)))
    }
    if (b === 'ring') {
      [0, 260, 520].forEach((ms, n) => later(ms, () => {
        const way = n % 2 ? -1 : 1
        hit(2, 0, 0, way * 3.4)
        hit(0, way * -2.4, 0, way * 2)
      }))
    }
    wake()
  }

  const move = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || still.matches) return
    pointer.tx = (e.clientX / W) * 2 - 1
    pointer.ty = (e.clientY / H) * 2 - 1
    wake()
  }
  const watch = new ResizeObserver(measure)
  watch.observe(root)
  watch.observe(canvas)
  window.addEventListener('scroll', wake, { passive: true })
  window.addEventListener('pointermove', move, { passive: true })
  still.addEventListener('change', measure)
  listeners.add(beat)
  measure()

  return () => {
    picture.onload = null
    born = 0
    cancelAnimationFrame(frame)
    timers.forEach((id) => clearTimeout(id))
    watch.disconnect()
    window.removeEventListener('scroll', wake)
    window.removeEventListener('pointermove', move)
    still.removeEventListener('change', measure)
    listeners.delete(beat)
  }
}
