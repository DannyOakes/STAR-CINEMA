(() => {
  const hudRoot = document.getElementById('hud-root')
  if (!hudRoot || !window.telemetry?.onFrame) return

  const POWER_ITEMS = [
    { key: 'powerplants', label: 'PWR', ann: 'pwr' },
    { key: 'engines', label: 'ENG', ann: 'thr' },
    { key: 'weapons', label: 'WPN', ann: 'wpn' },
    { key: 'shield_generators', altKey: 'shield_emitters', label: 'SHLD', ann: 'shld' },
    { key: 'coolers', label: 'COOL', ann: 'cool' },
    { key: 'life_support', label: 'LIFE', ann: null },
    { key: 'sensors', label: 'SENS', ann: 'radr' },
    { key: 'gravity_generators', label: 'GRAV', ann: null },
  ]

  const hud = document.createElement('div')
  hud.id = 'flight-hud'
  hud.hidden = true
  hud.innerHTML = `
    <div class="hud-heading">
      <div class="hud-heading-val" id="hudHeading">000°</div>
      <div class="hud-heading-sub" id="hudMode">SCM</div>
    </div>

    <div class="hud-power-panel" id="hudPowerPanel">
      <div class="hud-section-title">POWER SYSTEMS</div>
      <div class="hud-power-grid" id="hudPowerGrid"></div>
    </div>

    <div class="hud-shields-panel" id="hudShieldsPanel">
      <div class="hud-section-title" id="hudShipTitle">SHIELDS &amp; HULL</div>
      <div class="hud-shield-viz">
        <svg viewBox="0 0 180 180" class="hud-shield-svg" aria-hidden="true">
          <circle cx="90" cy="90" r="68" class="shield-track" />
          <g id="hudShieldArcs"></g>
          <g id="hudShipSilhouette" class="ship-silhouette">
            <path d="M90 36 L98 62 L126 92 L126 104 L100 94 L98 122 L110 134 L110 140 L94 134 L90 142 L86 134 L70 140 L70 134 L82 122 L80 94 L54 104 L54 92 L82 62 Z" />
            <path d="M90 48 L94 74 L90 82 L86 74 Z" class="ship-canopy" />
          </g>
        </svg>
        <div class="shield-face-tag face-front" id="faceTagFront"></div>
        <div class="shield-face-tag face-back" id="faceTagBack"></div>
        <div class="shield-face-tag face-left" id="faceTagLeft"></div>
        <div class="shield-face-tag face-right" id="faceTagRight"></div>
      </div>
      <div class="hud-shield-stats">
        <div class="hud-mini-stat">
          <span class="hud-metric-label">SHLD</span>
          <span class="hud-mini-val" id="hudShieldTotal">--%</span>
        </div>
        <div class="hud-mini-stat">
          <span class="hud-metric-label">HULL</span>
          <span class="hud-mini-val" id="hudHullTotal">--%</span>
        </div>
      </div>
    </div>

    <div class="hud-right-stack">
      <div class="hud-metrics">
        <div>
          <div class="hud-metric-label">SPD</div>
          <div class="hud-metric-val"><span id="hudSpeed">0</span><span class="hud-metric-unit">M/S</span></div>
        </div>
        <div>
          <div class="hud-metric-label">ALT</div>
          <div class="hud-metric-val"><span id="hudAlt">--</span><span class="hud-metric-unit" id="hudAltUnit">M</span></div>
        </div>
        <div>
          <div class="hud-metric-label">VSI</div>
          <div class="hud-metric-val"><span id="hudVsi">0</span><span class="hud-metric-unit">M/S</span></div>
        </div>
        <div>
          <div class="hud-metric-label">H2</div>
          <div class="hud-metric-val"><span id="hudH2Val">--</span><span class="hud-metric-unit">%</span></div>
        </div>
        <div>
          <div class="hud-metric-label">QT</div>
          <div class="hud-metric-val"><span id="hudQtVal">--</span><span class="hud-metric-unit">%</span></div>
        </div>
      </div>
      <div class="hud-flags">
        <span class="hud-flag" id="flagCoupled">CPLD</span>
        <span class="hud-flag" id="flagCruise">CRUISE</span>
        <span class="hud-flag" id="flagGSafe">G-SAFE</span>
        <span class="hud-flag" id="flagGear">GEAR</span>
        <span class="hud-flag" id="flagVtol">VTOL</span>
      </div>
      <div class="hud-gauges">
        <div class="gauge-item">
          <div class="gauge-head"><span>H2 FUEL</span><span id="hudH2BarLabel">--%</span></div>
          <div class="gauge-bar"><div class="gauge-fill" id="barH2" style="width:0%"></div></div>
        </div>
        <div class="gauge-item">
          <div class="gauge-head"><span>QT FUEL</span><span id="hudQtBarLabel">--%</span></div>
          <div class="gauge-bar"><div class="gauge-fill" id="barQt" style="width:0%"></div></div>
        </div>
        <div class="gauge-item">
          <div class="gauge-head"><span>BOOST</span><span id="hudBstBarLabel">--%</span></div>
          <div class="gauge-bar"><div class="gauge-fill" id="barBst" style="width:0%"></div></div>
        </div>
      </div>
    </div>
  `
  hudRoot.appendChild(hud)

  const powerGrid = hud.querySelector('#hudPowerGrid')
  const powerNodes = {}
  for (const item of POWER_ITEMS) {
    const cell = document.createElement('div')
    cell.className = 'hud-power-cell state-off'
    cell.innerHTML = `<span class="pwr-name">${item.label}</span><span class="pwr-state">OFF</span>`
    powerGrid.appendChild(cell)
    powerNodes[item.key] = { cell, stateEl: cell.querySelector('.pwr-state') }
  }

  const els = {
    heading: hud.querySelector('#hudHeading'),
    mode: hud.querySelector('#hudMode'),
    shipTitle: hud.querySelector('#hudShipTitle'),
    shieldArcs: hud.querySelector('#hudShieldArcs'),
    shipSilhouette: hud.querySelector('#hudShipSilhouette'),
    faceFront: hud.querySelector('#faceTagFront'),
    faceBack: hud.querySelector('#faceTagBack'),
    faceLeft: hud.querySelector('#faceTagLeft'),
    faceRight: hud.querySelector('#faceTagRight'),
    shieldTotal: hud.querySelector('#hudShieldTotal'),
    hullTotal: hud.querySelector('#hudHullTotal'),
    speed: hud.querySelector('#hudSpeed'),
    alt: hud.querySelector('#hudAlt'),
    altUnit: hud.querySelector('#hudAltUnit'),
    vsi: hud.querySelector('#hudVsi'),
    h2Val: hud.querySelector('#hudH2Val'),
    qtVal: hud.querySelector('#hudQtVal'),
    h2BarLabel: hud.querySelector('#hudH2BarLabel'),
    qtBarLabel: hud.querySelector('#hudQtBarLabel'),
    bstBarLabel: hud.querySelector('#hudBstBarLabel'),
    barH2: hud.querySelector('#barH2'),
    barQt: hud.querySelector('#barQt'),
    barBst: hud.querySelector('#barBst'),
    flagCoupled: hud.querySelector('#flagCoupled'),
    flagCruise: hud.querySelector('#flagCruise'),
    flagGSafe: hud.querySelector('#flagGSafe'),
    flagGear: hud.querySelector('#flagGear'),
    flagVtol: hud.querySelector('#flagVtol'),
  }

  const SVG_NS = 'http://www.w3.org/2000/svg'

  function clamp01(v) {
    return Math.max(0, Math.min(1, Number(v) || 0))
  }

  function pct(v) {
    return Math.round(clamp01(v) * 100)
  }

  function polarToCartesian(cx, cy, r, deg) {
    const rad = ((deg - 90) * Math.PI) / 180
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) }
  }

  function arcPath(cx, cy, r, startDeg, endDeg) {
    const start = polarToCartesian(cx, cy, r, endDeg)
    const end = polarToCartesian(cx, cy, r, startDeg)
    const largeArc = endDeg - startDeg <= 180 ? '0' : '1'
    return `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} A ${r} ${r} 0 ${largeArc} 0 ${end.x.toFixed(1)} ${end.y.toFixed(1)}`
  }

  function shieldStateClass(ratio) {
    if (ratio <= 0.01) return 'shield-down'
    if (ratio < 0.15) return 'shield-crit'
    if (ratio < 0.4) return 'shield-warn'
    return 'shield-ok'
  }

  function renderShields(shields, hull) {
    els.shieldArcs.innerHTML = ''
    const faces = Array.isArray(shields?.faces) ? shields.faces : []
    const level = typeof shields?.level === 'number' ? clamp01(shields.level) : null

    els.faceFront.textContent = ''
    els.faceBack.textContent = ''
    els.faceLeft.textContent = ''
    els.faceRight.textContent = ''

    if (faces.length === 1) {
      const ratio = clamp01(faces[0])
      const circle = document.createElementNS(SVG_NS, 'circle')
      circle.setAttribute('cx', '90')
      circle.setAttribute('cy', '90')
      circle.setAttribute('r', '68')
      circle.setAttribute('class', 'shield-arc ' + shieldStateClass(ratio))
      els.shieldArcs.appendChild(circle)
      els.faceFront.textContent = pct(ratio) + '%'
    } else if (faces.length === 2) {
      const specs = [
        { ratio: clamp01(faces[0]), start: -80, end: 80, el: els.faceFront },
        { ratio: clamp01(faces[1]), start: 100, end: 260, el: els.faceBack },
      ]
      for (const s of specs) {
        const path = document.createElementNS(SVG_NS, 'path')
        path.setAttribute('d', arcPath(90, 90, 68, s.start, s.end))
        path.setAttribute('class', 'shield-arc ' + shieldStateClass(s.ratio))
        els.shieldArcs.appendChild(path)
        s.el.textContent = pct(s.ratio) + '%'
      }
    } else if (faces.length >= 4) {
      // Face order from SDK 5.0.4 types.proto: Front, Back, Left, Right
      const specs = [
        { ratio: clamp01(faces[0]), start: -38, end: 38, el: els.faceFront },
        { ratio: clamp01(faces[1]), start: 142, end: 218, el: els.faceBack },
        { ratio: clamp01(faces[2]), start: 232, end: 308, el: els.faceLeft },
        { ratio: clamp01(faces[3]), start: 52, end: 128, el: els.faceRight },
      ]
      for (const s of specs) {
        const path = document.createElementNS(SVG_NS, 'path')
        path.setAttribute('d', arcPath(90, 90, 68, s.start, s.end))
        path.setAttribute('class', 'shield-arc ' + shieldStateClass(s.ratio))
        els.shieldArcs.appendChild(path)
        s.el.textContent = pct(s.ratio) + '%'
      }
    }

    if (level !== null) {
      els.shieldTotal.textContent = pct(level) + '%'
      els.shieldTotal.className = 'hud-mini-val ' + (level < 0.15 ? 'val-crit' : level < 0.4 ? 'val-warn' : '')
    } else {
      els.shieldTotal.textContent = '--%'
      els.shieldTotal.className = 'hud-mini-val'
    }

    if (typeof hull === 'number') {
      const h = clamp01(hull)
      els.hullTotal.textContent = pct(h) + '%'
      const hCls = h < 0.3 ? 'val-crit' : h < 0.6 ? 'val-warn' : ''
      els.hullTotal.className = 'hud-mini-val ' + hCls
      els.shipSilhouette.setAttribute('class', 'ship-silhouette ' + (h < 0.3 ? 'hull-crit' : h < 0.6 ? 'hull-warn' : ''))
    } else {
      els.hullTotal.textContent = '--%'
      els.hullTotal.className = 'hud-mini-val'
      els.shipSilhouette.setAttribute('class', 'ship-silhouette')
    }
  }

  function resolvePowerState(isOn, annState) {
    if (annState === 'ANNUNCIATOR_STATE_MAJOR_ON' || annState === 'ANNUNCIATOR_STATE_MAJOR_FLASHING') {
      return { cls: 'state-fault', text: 'FAULT' }
    }
    if (annState === 'ANNUNCIATOR_STATE_MINOR_ON' || annState === 'ANNUNCIATOR_STATE_MINOR_FLASHING') {
      return { cls: 'state-warn', text: 'CAUT' }
    }
    if (!isOn || annState === 'ANNUNCIATOR_STATE_OFF') {
      return { cls: 'state-off', text: 'OFF' }
    }
    return { cls: 'state-on', text: 'ON' }
  }

  function renderPower(power, annunciators) {
    for (const item of POWER_ITEMS) {
      const node = powerNodes[item.key]
      const on = power ? Boolean(power[item.key] || (item.altKey && power[item.altKey])) : false
      const ann = item.ann && annunciators ? annunciators[item.ann] : null
      const resolved = resolvePowerState(on, ann)
      node.cell.className = 'hud-power-cell ' + resolved.cls
      node.stateEl.textContent = resolved.text
    }
  }

  function formatMode(masterMode, shipName) {
    const raw = String(masterMode?.mode || '').replace(/^VEHICLE_MASTER_MODE_/, '')
    const mode = raw && raw !== 'UNSPECIFIED' ? raw : 'SCM'
    return shipName ? `${mode} · ${shipName}` : mode
  }

  function applyFuelReadout(valEl, barLabelEl, barEl, ratio) {
    if (typeof ratio !== 'number') {
      valEl.textContent = '--'
      valEl.className = ''
      barLabelEl.textContent = '--%'
      barEl.style.width = '0%'
      barEl.className = 'gauge-fill'
      return
    }
    const p = pct(ratio)
    const severity = p < 10 ? 'val-crit' : p < 25 ? 'val-warn' : ''
    valEl.textContent = String(p)
    valEl.className = severity
    barLabelEl.textContent = p + '%'
    barEl.style.width = p + '%'
    barEl.className = 'gauge-fill ' + (p < 10 ? 'fill-crit' : p < 25 ? 'fill-warn' : '')
  }

  function isActiveState(state) {
    return typeof state === 'string' && /DEPLOYED|DEPLOYING|ENGAGED/i.test(state)
  }

  window.telemetry.onFrame(frame => {
    const seated = !frame?.locomotion || frame.locomotion === 'ACTOR_LOCOMOTION_STATE_SEATED'
    const vehicle = frame?.vehicle
    if (!vehicle || !seated || frame?.game !== 'GAME_STATE_IN_GAME') {
      hud.hidden = true
      return
    }
    hud.hidden = false

    const fl = vehicle.flight || {}
    const hdg = typeof fl.heading === 'number' ? ((Math.round(fl.heading) % 360) + 360) % 360 : 0
    els.heading.textContent = String(hdg).padStart(3, '0') + '°'
    els.mode.textContent = formatMode(vehicle.master_mode, vehicle.name)
    els.shipTitle.textContent = vehicle.name ? vehicle.name : 'SHIELDS & HULL'

    const spd = typeof fl.speed === 'number' ? Math.round(fl.speed) : 0
    els.speed.textContent = String(spd)

    const alt = typeof fl.radar_altitude === 'number' ? fl.radar_altitude : fl.altitude
    if (typeof alt === 'number') {
      els.alt.textContent = Math.round(alt).toLocaleString('en-US')
      els.altUnit.textContent = typeof fl.radar_altitude === 'number' ? 'M AGL' : 'M'
    } else {
      els.alt.textContent = '--'
      els.altUnit.textContent = 'M'
    }

    const vsi = typeof fl.vsi === 'number' ? Math.round(fl.vsi) : 0
    els.vsi.textContent = (vsi > 0 ? '+' : '') + vsi

    applyFuelReadout(els.h2Val, els.h2BarLabel, els.barH2, fl.hydrogen_fuel)
    applyFuelReadout(els.qtVal, els.qtBarLabel, els.barQt, fl.quantum_fuel)

    const bst = fl.boost?.reserves
    if (typeof bst === 'number') {
      const bp = pct(bst)
      els.bstBarLabel.textContent = bp + '%'
      els.barBst.style.width = bp + '%'
      els.barBst.className = 'gauge-fill ' + (bp < 25 || fl.boost?.critical ? 'fill-crit' : '')
    } else {
      els.bstBarLabel.textContent = '--%'
      els.barBst.style.width = '0%'
      els.barBst.className = 'gauge-fill'
    }

    els.flagCoupled.className = 'hud-flag' + (fl.ifcs_coupled?.active ? ' active' : '')
    els.flagCruise.className = 'hud-flag' + (fl.ifcs_cruise_mode?.active ? ' active' : '')
    els.flagGSafe.className = 'hud-flag' + (fl.ifcs_g_safe?.active ? ' active' : '')
    els.flagGear.className = 'hud-flag' + (isActiveState(fl.gear) ? ' warn' : '')
    els.flagVtol.className = 'hud-flag' + (isActiveState(fl.vtol) ? ' active' : '')

    renderShields(vehicle.shields, vehicle.health)
    renderPower(vehicle.power, vehicle.annunciators)
  })
})()
