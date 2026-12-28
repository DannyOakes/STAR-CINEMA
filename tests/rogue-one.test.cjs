const test = require('node:test')
const assert = require('node:assert/strict')
const { ArrivalDetector, titleText, isSystemPlace } = require('../src/titles.cjs')
const { TelemetryBus } = require('../src/telemetry-bus.cjs')

test('Rogue One hierarchy formatting joins parents with pipe and strips redundant star names', () => {
  const hierarchy = [
    { id: 'StantonSolarSystem', display_name: 'Stanton System' },
    { id: 'StantonStar', display_name: 'Stanton' },
    { id: 'Stanton3', display_name: 'ArcCorp' },
    { id: 'Area18', display_name: 'Area 18' },
  ]
  const res = titleText(hierarchy.at(-1), 'en', hierarchy)
  assert.equal(res.title, 'AREA 18')
  assert.equal(res.subtitle, 'ARCCORP | STANTON SYSTEM')
  assert.deepEqual(res.segments, ['ARCCORP', 'STANTON SYSTEM'])
})

test('top-level star systems are suppressed as primary Rogue One titles', () => {
  assert.equal(isSystemPlace({ id: 'StantonSolarSystem', display_name: 'Stanton System' }), true)
  assert.equal(isSystemPlace({ id: 'custom', display_name: 'Pyro System' }), true)
  assert.equal(isSystemPlace({ id: 'Stanton3', display_name: 'ArcCorp' }), false)

  const detector = new ArrivalDetector()
  const system = { id: 'StantonSolarSystem', display_name: 'Stanton System' }
  const planet = { id: 'Stanton3', display_name: 'ArcCorp' }
  detector.next({ game: 'GAME_STATE_IN_GAME', hierarchy: [system, planet] }, 0)
  detector.next({ game: 'GAME_STATE_IN_GAME', hierarchy: [system] }, 100)
  assert.equal(detector.next({ game: 'GAME_STATE_IN_GAME', hierarchy: [system] }, 700), undefined)
})

test('TelemetryBus publishes frames and arrivals to subscribers', () => {
  const bus = new TelemetryBus()
  const seenFrames = []
  const seenArrivals = []
  const offFrame = bus.onFrame((frame, first) => seenFrames.push({ frame, first }))
  const offArrival = bus.onArrival(evt => seenArrivals.push(evt))

  const sample = { sequence: '1', speed_m_s: 210, altitude_m: 1500 }
  bus.publish(sample, true)
  bus.publishArrival({ id: 'Area18', display_name: 'Area 18' }, [])

  assert.deepEqual(bus.latest, sample)
  assert.equal(seenFrames.length, 1)
  assert.equal(seenFrames[0].first, true)
  assert.equal(seenArrivals.length, 1)
  assert.equal(seenArrivals[0].place.id, 'Area18')

  offFrame()
  offArrival()
  bus.reset()
  assert.equal(bus.latest, null)
})
