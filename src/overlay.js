const container = document.querySelector('#titles')
const title = document.querySelector('#title')
const subtitle = document.querySelector('#subtitle')
const arrival = document.querySelector('#arrival')

// Rogue One timing constants (matching PDF specification)
const PRE_DELAY_MS = 3000
const CHAR_DELAY_MS = 75
const TITLE_TO_SUBTITLE_MS = 650
const SEGMENT_GAP_MS = 550
const DISPLAY_TOTAL_MS = 12000
const FADE_OUT_MS = 1400

let active = null
let masterVolume = 0.35
let audioCtx = null

arrival.volume = 0
window.titles.onVolume(volume => {
  masterVolume = Math.max(0, Math.min(1, Number(volume) || 0))
  arrival.volume = masterVolume
  if (!masterVolume) arrival.pause()
})

function playDigitalTick() {
  if (!masterVolume) return
  try {
    const AudioContextCtor = window.AudioContext || window.webkitAudioContext
    if (!AudioContextCtor) return
    if (!audioCtx) audioCtx = new AudioContextCtor()
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {})

    const now = audioCtx.currentTime
    const osc = audioCtx.createOscillator()
    const gain = audioCtx.createGain()

    // Subtle low-volume sci-fi terminal tick (~1040-1120 Hz, 20 ms)
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(1040, now)
    osc.frequency.exponentialRampToValueAtTime(1120, now + 0.02)

    const peak = 0.08 * masterVolume
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(peak, now + 0.003)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.02)

    osc.connect(gain)
    gain.connect(audioCtx.destination)
    osc.start(now)
    osc.stop(now + 0.022)
  } catch {
    // Audio playback unavailable in headless test environments
  }
}

window.titles.onPreview(() => playDigitalTick())

function sleep(ms, token) {
  return new Promise(resolve => {
    const timer = setTimeout(() => resolve(active === token), ms)
    token.timers.push(timer)
  })
}

function clearTimers(token) {
  if (!token?.timers) return
  for (const timer of token.timers) clearTimeout(timer)
  token.timers.length = 0
}

function resetView(finishSound = false) {
  if (active) clearTimers(active)
  active = null
  container.hidden = true
  container.classList?.remove('fading')
  container.style.opacity = ''
  title.textContent = ''
  subtitle.textContent = ''
  if (!finishSound) arrival.pause()
}

window.titles.onClear(finishSound => resetView(finishSound))

// Kept for settings slider compatibility; scales base Rogue One font size proportionally.
window.titles.onTitleWidth(percent => {
  const scale = Math.max(0.4, Math.min(1.5, Number(percent) / 85))
  title.style.fontSize = (72 * scale) + 'pt'
  subtitle.style.fontSize = (24 * scale) + 'pt'
})

// Legacy zoom hook preserved as a no-op so QuantumZoom stays non-breaking if toggled.
window.titles.onZoomTime(() => {})

async function typeText(element, text, token, silent, prefix = '') {
  let rendered = prefix
  for (const ch of text) {
    if (active !== token) return false
    rendered += ch
    element.textContent = rendered
    if (!silent && ch.trim()) playDigitalTick()
    const ok = await sleep(CHAR_DELAY_MS, token)
    if (!ok) return false
  }
  return true
}

window.titles.listen(async message => {
  if (active) clearTimers(active)
  const token = active = { ...message, timers: [] }
  if (token.silent) arrival.pause()

  container.classList?.remove('fading')
  container.style.opacity = '1'
  title.textContent = ''
  subtitle.textContent = ''

  await document.fonts.ready
  if (active !== token) return

  // Instant display for OBS/settings preview mode
  if (token.silent) {
    container.hidden = false
    title.textContent = token.title || ''
    subtitle.textContent = token.subtitle || ''
    window.titles.ready(token.id)
    return
  }

  // 1. 3-second silent pre-delay before text appears
  const startedAt = Date.now()
  if (!(await sleep(PRE_DELAY_MS, token))) return

  container.hidden = false
  window.titles.ready(token.id)

  // 2. Typewriter reveal for main title
  if (!(await typeText(title, token.title || '', token, false))) return

  // 3. Staggered reveal for subtitle segments separated by " | "
  const segments = Array.isArray(token.segments) && token.segments.length
    ? token.segments
    : (token.subtitle ? token.subtitle.split(' | ') : [])

  if (segments.length) {
    if (!(await sleep(TITLE_TO_SUBTITLE_MS, token))) return
    let current = ''
    for (let i = 0; i < segments.length; i++) {
      if (i > 0) {
        if (!(await sleep(SEGMENT_GAP_MS, token))) return
        current += ' | '
        subtitle.textContent = current
      }
      if (!(await typeText(subtitle, segments[i], token, false, current))) return
      current += segments[i]
    }
  }

  // 4. Hold until total cycle minus fade-out, then fade smoothly
  const elapsedVisible = Date.now() - startedAt - PRE_DELAY_MS
  const remainingHold = Math.max(1500, DISPLAY_TOTAL_MS - FADE_OUT_MS - elapsedVisible)
  if (!(await sleep(remainingHold, token))) return

  container.classList?.add('fading')
  container.style.opacity = '0'
})
