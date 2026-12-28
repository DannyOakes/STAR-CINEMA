const grpc = require('@grpc/grpc-js')
const loader = require('@grpc/proto-loader')
const path = require('node:path')

const sdk = path.resolve(__dirname, '../sdk')
const definition = loader.loadSync('sc/game/telemetry/v1/api.proto', {
  includeDirs: [sdk], keepCase: true, longs: String, enums: String, defaults: true,
})
const { GameTelemetryService } = grpc.loadPackageDefinition(definition).sc.game.telemetry.v1

function place(value) {
  return value ? { id: value.id, display_name: value.display_name } : null
}

function projectAvailability(av) {
  if (!av) return null
  return { enabled: Boolean(av.enabled), active: Boolean(av.active) }
}

function projectVehicle(ship) {
  if (!ship) return null
  const flight = ship.flight
  const state = flight?.state
  const settings = flight?.settings
  const inst = flight?.instruments
  const qt = ship.quantum_travel
  const shields = ship.shields
  const power = ship.power
  const ann = ship.annunciators

  return {
    name: ship.name ?? null,
    class_name: ship.class_name ?? null,
    manufacturer: ship.manufacturer ?? null,
    type: ship.type ?? null,
    health: typeof ship.health === 'number' ? ship.health : null,
    master_mode: ship.master_mode
      ? { mode: ship.master_mode.mode ?? null, spooled: Boolean(ship.master_mode.spooled) }
      : null,
    shields: shields
      ? {
          level: typeof shields.level === 'number' ? shields.level : null,
          faces: Array.isArray(shields.faces) ? shields.faces.map(Number) : [],
        }
      : null,
    power: power
      ? {
          powerplants: Boolean(power.powerplants),
          engines: Boolean(power.engines),
          weapons: Boolean(power.weapons),
          coolers: Boolean(power.coolers),
          life_support: Boolean(power.life_support),
          gravity_generators: Boolean(power.gravity_generators),
          sensors: Boolean(power.sensors),
          shield_generators: Boolean(power.shield_generators),
          shield_emitters: Boolean(power.shield_emitters),
        }
      : null,
    annunciators: ann
      ? {
          pwr: ann.pwr ?? null,
          wpn: ann.wpn ?? null,
          thr: ann.thr ?? null,
          shld: ann.shld ?? null,
          cool: ann.cool ?? null,
          qdrv: ann.qdrv ?? null,
          radr: ann.radr ?? null,
          prox: ann.prox ?? null,
          hit: ann.hit ?? null,
          misl: ann.misl ?? null,
        }
      : null,
    flight: flight
      ? {
          is_landed: Boolean(state?.is_landed),
          gear: state?.gear ?? null,
          vtol: state?.vtol ?? null,
          speed: typeof inst?.speed === 'number' ? inst.speed : null,
          altitude: typeof inst?.altitude === 'number' ? inst.altitude : null,
          radar_altitude: typeof inst?.radar_altitude === 'number' ? inst.radar_altitude : null,
          vsi: typeof inst?.vertical_speed_indicator === 'number' ? inst.vertical_speed_indicator : null,
          heading: typeof inst?.heading === 'number' ? inst.heading : null,
          hydrogen_fuel: typeof inst?.hydrogen_fuel === 'number' ? inst.hydrogen_fuel : null,
          quantum_fuel: typeof inst?.quantum_fuel === 'number' ? inst.quantum_fuel : null,
          boost: inst?.boost
            ? {
                engaged: Boolean(inst.boost.engaged),
                output: typeof inst.boost.output === 'number' ? inst.boost.output : null,
                reserves: typeof inst.boost.reserves === 'number' ? inst.boost.reserves : null,
                critical: Boolean(inst.boost.critical),
              }
            : null,
          g_meter: inst?.g_meter
            ? {
                current: typeof inst.g_meter.current === 'number' ? inst.g_meter.current : null,
                max: typeof inst.g_meter.max === 'number' ? inst.g_meter.max : null,
              }
            : null,
          ifcs_coupled: projectAvailability(settings?.ifcs_coupled),
          ifcs_cruise_mode: projectAvailability(settings?.ifcs_cruise_mode),
          ifcs_g_safe: projectAvailability(settings?.ifcs_g_safe),
          ifcs_esp: projectAvailability(settings?.ifcs_esp),
          ifcs_speed_limiter: projectAvailability(settings?.ifcs_speed_limiter),
        }
      : null,
    quantum_travel: qt
      ? {
          state: qt.state ?? null,
          spool_ratio: typeof qt.spool_ratio === 'number' ? qt.spool_ratio : null,
          calibration_ratio: typeof qt.calibration_ratio === 'number' ? qt.calibration_ratio : null,
          destination: place(qt.destination),
          eta_seconds: typeof qt.eta_seconds === 'number' ? qt.eta_seconds : null,
          remaining_distance_m: typeof qt.remaining_distance_m === 'number' ? qt.remaining_distance_m : null,
        }
      : null,
  }
}

// Forward location, flight, shield, power, and actor fields so multiple overlay widgets can subscribe.
function project(raw) {
  const actor = raw.actor?.state
  const loc = actor?.location
  const ship = raw.vehicle?.state
  const flight = ship?.flight?.instruments
  const qt = ship?.quantum_travel
  return {
    sequence: raw.header?.sequence ?? null,
    game_time_unix_ms: raw.header?.game_time_unix_ms ?? null,
    game: raw.game?.state ?? null, menu: raw.game?.menu_open ?? null,
    availability: !raw.actor ? 'NO_ACTOR' : !actor ? 'NO_STATE' : !loc ? 'NO_LOCATION'
      : loc.hierarchy.length ? 'KNOWN' : 'EMPTY',
    hierarchy: loc?.hierarchy.map(place) ?? null,
    jurisdiction: place(loc?.jurisdiction),
    armistice_zone: loc?.armistice_zone ?? null,
    locomotion: actor?.locomotion ?? null,
    quantum: qt?.state ?? null,
    destination: place(qt?.destination),
    eta_s: qt?.eta_seconds ?? null,
    remaining_distance_m: qt?.remaining_distance_m ?? null,
    speed_m_s: flight?.speed ?? null,
    altitude_m: flight?.altitude ?? null,
    vehicle: projectVehicle(ship),
    game_events: raw.events?.events.map(event => event.type) ?? [],
  }
}

module.exports = { grpc, GameTelemetryService, project, place, projectVehicle }
