const locations = require('./data/locations.json')
const titleOptions = require('./title-options.cjs')
const STABLE_MS = 500
const EXIT_TIMEOUT_MS = 30000
const EXIT_SPEED = 500
const clean = value => (value || '').trim().replace(/\s+/g, ' ')
const isSystem = id => /SolarSystem$/i.test(id)
const isSystemName = name => /\bSYSTEM$/i.test(clean(name))
const isSystemPlace = place => !!place && (isSystem(place.id || '') || isSystemName(place.display_name))
const isGateway = place => /^RR_JP_/i.test(place.id) || /\bGateway$/i.test(clean(place.display_name))

function resolveName(place, language = 'en') {
  const entry = Object.hasOwn(locations, place.id) ? locations[place.id] : null
  const primary = entry ? (language === 'zh' ? entry.zh : entry.en) : place.display_name
  return { name: clean(primary).toUpperCase(), entry }
}

function buildSubtitleSegments(place, hierarchy, language = 'en') {
  if (!Array.isArray(hierarchy) || hierarchy.length < 2) return []
  const leafIndex = hierarchy.findLastIndex(p => p.id === place.id)
  const ancestors = (leafIndex > 0 ? hierarchy.slice(0, leafIndex) : hierarchy.slice(0, -1))
    .map(p => ({ id: p.id, name: resolveName(p, language).name }))
    .filter(p => p.name)

  // Identify any star-system entry (e.g. "STANTON SYSTEM") so we can strip redundant star names ("STANTON").
  const systemNames = ancestors
    .filter(p => isSystem(p.id || '') || isSystemName(p.name))
    .map(p => p.name)

  const filtered = ancestors.filter(p => {
    if (isSystem(p.id || '') || isSystemName(p.name)) return true
    const isRedundantStar = /Star$/i.test(p.id || '') ||
      systemNames.some(sys => sys === p.name + ' SYSTEM' || sys.startsWith(p.name + ' '))
    return !isRedundantStar
  })

  // Order from nearest parent up to star system (e.g. "ARCCORP | STANTON SYSTEM").
  return filtered.reverse().map(p => p.name)
}

function titleText(place, language = 'en', hierarchy = null) {
  const { name, entry } = resolveName(place, language)
  const segments = buildSubtitleSegments(place, hierarchy, language)
  const fallbackSubtitle = !segments.length && entry && language === 'both' ? clean(entry.zh) : ''
  return {
    title: name,
    subtitle: segments.length ? segments.join(' | ') : fallbackSubtitle,
    segments,
    key: entry?.key ?? null,
  }
}

class ArrivalDetector {
  constructor(cooldownSeconds = titleOptions.cooldownSeconds.default) {
    this.cooldownSeconds = cooldownSeconds
    this.recent = new Map()
  }

  coolingDown(id, now) {
    return now - (this.recent.get(id) ?? -Infinity) < this.cooldownSeconds * 1000
  }

  announce(place, now) {
    if (isSystemPlace(place)) return
    if (this.coolingDown(place.id, now)) return
    this.recent.set(place.id, now)
    return place
  }

  atExit(path) {
    if (!this.exit || this.exit.system.id !== path[0].id) return false
    const leaf = path.at(-1)
    return path.length === 1 || /Star$/i.test(leaf.id) ||
      (isGateway(leaf) && (!this.exit.gateway || this.exit.gateway === leaf.id))
  }

  replayPlace(path) {
    if (!path?.length) return
    if (this.atExit(path) && clean(this.exit.system.display_name)) return this.exit.system
    return path.findLast(place => place.display_name?.trim())
  }

  trackExit(frame, ids, now, announce) {
    const system = frame.hierarchy[0]
    if (this.jump?.id !== system.id) {
      this.jump = { id:system.id, start:now, fast:0 }
    }
    const jump = this.jump
    const speed = frame.speed_m_s
    const fast = !frame.menu && frame.quantum !== 'QUANTUM_TRAVEL_STATE_TRAVELING' &&
      Number.isFinite(speed) && speed > EXIT_SPEED && speed < 1e30
    jump.fast = fast ? jump.fast + 1 : 0
    const elapsed = now - jump.start
    const expired = elapsed >= EXIT_TIMEOUT_MS
    if (!expired && (elapsed < STABLE_MS || jump.fast < 2 || !clean(system.display_name))) return

    // Consume the arrival hierarchy even on timeout. Never backfill the gateway.
    this.current = ids
    this.jump = null
    this.exit = { system, gateway:frame.hierarchy.find(isGateway)?.id }
    if (!expired && announce) return this.announce(system, now)
  }

  next(frame, now, announce = true) {
    // Only uninterrupted frames can confirm a candidate or release a deferred title.
    const previous = this.pending
    const deferred = this.deferred
    this.pending = null
    this.deferred = false
    if (frame.game !== 'GAME_STATE_IN_GAME' || frame.availability === 'NO_ACTOR' ||
        frame.game_events?.some(k => /_ACTOR_(DEAD|RESPAWN|SPAWN)$/.test(k))) {
      this.current = null
      this.jump = this.exit = null
      return
    }
    const path = frame.hierarchy
    if (!path?.length || path.some(p => !p.id)) {
      if (this.jump) this.jump.fast = 0
      return
    }
    const ids = path.map(p => p.id)
    // The system changes inside the tunnel. Keep the origin until exit so a
    // transient switch back to it simply cancels the candidate.
    const origin = this.current?.[0]
    if (origin !== ids[0] && isSystem(origin) && isSystem(ids[0])) {
      return this.trackExit(frame, ids, now, announce)
    }
    this.jump = null
    if (!this.current || frame.menu) {
      this.current = ids
      if (!this.atExit(path)) this.exit = null
      return
    }
    const place = path.at(-1)
    if (!clean(place.display_name)) return
    const samePrefix = ids.every((x, i) => x === this.current[i])
    if (samePrefix && ids.length === this.current.length) {
      if (!deferred) return
    } else {
      // Even in quantum, stable retreats change the baseline for the next arrival.
      const key = JSON.stringify(ids)
      const since = previous?.key === key ? previous.since : now
      if (now - since < STABLE_MS) {
        this.pending = { key, since }
        return
      }
      this.current = ids
      if (this.atExit(path)) {
        if (isGateway(place)) this.exit.gateway = place.id
        return
      }
      this.exit = null
      if (samePrefix) return
    }
    // A destination can already be stable before the drive reports arrival.
    if (frame.quantum === 'QUANTUM_TRAVEL_STATE_TRAVELING') {
      this.deferred = true
      return
    }
    if (announce) return this.announce(place, now)
  }
}

module.exports = { ArrivalDetector, titleText, buildSubtitleSegments, isSystemPlace }
