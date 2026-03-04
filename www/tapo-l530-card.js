/**
 * Tapo L530 Custom Lovelace Card
 *
 * Config example:
 *   type: custom:tapo-l530-card
 *   entity: light.tapo_l530          # required: the light entity
 *   name_prefix: tapo_l530           # optional: sensor entity prefix (auto-derived if omitted)
 */

// ─────────────────────────────────────────────────────────────────────────────
// Colour helpers
// ─────────────────────────────────────────────────────────────────────────────

function hsvToRgb(h, s, v) {
  s /= 100; v /= 100;
  const i = Math.floor(h / 60) % 6;
  const f = h / 60 - Math.floor(h / 60);
  const p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s);
  const [r, g, b] = [[v,t,p],[q,v,p],[p,v,t],[p,q,v],[t,p,v],[v,p,q]][i];
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}

function kelvinToRgb(k) {
  // Approximate – good enough for UI preview
  k /= 100;
  let r, g, b;
  r = k <= 66 ? 255 : Math.min(255, Math.round(329.698727446 * Math.pow(k - 60, -0.1332047592)));
  g = k <= 66
    ? Math.min(255, Math.round(99.4708025861 * Math.log(k) - 161.1195681661))
    : Math.min(255, Math.round(288.1221695283 * Math.pow(k - 60, -0.0755148492)));
  b = k >= 66 ? 255 : (k <= 19 ? 0 : Math.min(255, Math.round(138.5177312231 * Math.log(k - 10) - 305.0447927307)));
  return [Math.max(0,r), Math.max(0,g), Math.max(0,b)];
}

function drawColorWheel(canvas) {
  const ctx = canvas.getContext('2d');
  const size = canvas.width;
  const radius = size / 2;
  const imageData = ctx.createImageData(size, size);
  const data = imageData.data;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - radius, dy = y - radius;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist <= radius) {
        const hue = ((Math.atan2(dy, dx) * 180 / Math.PI) + 360) % 360;
        const sat = (dist / radius) * 100;
        const [r, g, b] = hsvToRgb(hue, sat, 100);
        const i = (y * size + x) * 4;
        data[i] = r; data[i+1] = g; data[i+2] = b; data[i+3] = 255;
      }
    }
  }
  ctx.putImageData(imageData, 0, 0);
}

// ─────────────────────────────────────────────────────────────────────────────
// CSS
// ─────────────────────────────────────────────────────────────────────────────

const STYLES = `
  :host { display: block; }
  ha-card {
    padding: 16px;
    font-family: var(--paper-font-body1_-_font-family, sans-serif);
    color: var(--primary-text-color);
    user-select: none;
  }
  /* ── Header ── */
  .header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 16px;
  }
  .device-name {
    font-size: 1.2em;
    font-weight: 600;
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .device-name .icon { font-size: 1.4em; }
  .toggle-btn {
    position: relative;
    width: 52px; height: 28px;
    cursor: pointer;
  }
  .toggle-btn input { opacity: 0; width: 0; height: 0; }
  .slider-track {
    position: absolute; inset: 0;
    border-radius: 14px;
    background: var(--disabled-color, #ccc);
    transition: background 0.2s;
  }
  .toggle-btn input:checked + .slider-track { background: var(--primary-color, #03a9f4); }
  .slider-track::before {
    content: '';
    position: absolute;
    width: 22px; height: 22px;
    left: 3px; top: 3px;
    border-radius: 50%;
    background: white;
    transition: transform 0.2s;
    box-shadow: 0 1px 3px rgba(0,0,0,.3);
  }
  .toggle-btn input:checked + .slider-track::before { transform: translateX(24px); }

  /* ── Tabs ── */
  .tabs {
    display: flex;
    gap: 8px;
    margin-bottom: 16px;
  }
  .tab {
    flex: 1;
    padding: 8px;
    border: none;
    border-radius: 8px;
    background: var(--secondary-background-color, #f5f5f5);
    color: var(--primary-text-color);
    cursor: pointer;
    font-size: 0.9em;
    font-weight: 500;
    transition: background 0.15s;
  }
  .tab.active {
    background: var(--primary-color, #03a9f4);
    color: white;
  }

  /* ── Color wheel ── */
  .wheel-wrapper {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    margin-bottom: 16px;
  }
  .wheel-container {
    position: relative;
    width: 200px; height: 200px;
    cursor: crosshair;
  }
  canvas { border-radius: 50%; display: block; }
  .wheel-cursor {
    position: absolute;
    width: 16px; height: 16px;
    border-radius: 50%;
    border: 3px solid white;
    box-shadow: 0 0 4px rgba(0,0,0,.5);
    transform: translate(-50%, -50%);
    pointer-events: none;
    transition: background 0.1s;
  }
  .color-preview {
    width: 36px; height: 36px;
    border-radius: 50%;
    border: 3px solid var(--divider-color, #ddd);
    box-shadow: 0 1px 4px rgba(0,0,0,.2);
  }

  /* ── Color temp strip ── */
  .temp-strip-wrapper {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin-bottom: 16px;
  }
  .temp-strip-container {
    position: relative;
    height: 28px;
    border-radius: 14px;
    cursor: pointer;
    overflow: hidden;
  }
  .temp-strip-canvas { width: 100%; height: 100%; display: block; }
  .temp-cursor {
    position: absolute;
    top: 50%;
    width: 22px; height: 22px;
    border-radius: 50%;
    border: 3px solid white;
    box-shadow: 0 1px 4px rgba(0,0,0,.4);
    transform: translate(-50%, -50%);
    pointer-events: none;
  }
  .temp-labels {
    display: flex;
    justify-content: space-between;
    font-size: 0.78em;
    color: var(--secondary-text-color);
    padding: 0 4px;
  }
  .temp-value {
    text-align: center;
    font-size: 0.85em;
    color: var(--primary-text-color);
    font-weight: 500;
  }

  /* ── Generic slider ── */
  .slider-row {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 12px;
  }
  .slider-label { font-size: 0.85em; color: var(--secondary-text-color); min-width: 70px; }
  .slider-row input[type=range] {
    flex: 1;
    height: 6px;
    -webkit-appearance: none;
    appearance: none;
    border-radius: 3px;
    background: var(--secondary-background-color, #e0e0e0);
    outline: none;
    cursor: pointer;
  }
  .slider-row input[type=range]::-webkit-slider-thumb {
    -webkit-appearance: none;
    width: 20px; height: 20px;
    border-radius: 50%;
    background: var(--primary-color, #03a9f4);
    box-shadow: 0 1px 3px rgba(0,0,0,.3);
    cursor: pointer;
  }
  .slider-value { font-size: 0.85em; min-width: 36px; text-align: right; color: var(--primary-text-color); }

  /* ── Sensor grid ── */
  .section-title {
    font-size: 0.8em;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: .05em;
    color: var(--secondary-text-color);
    margin: 16px 0 8px;
  }
  .sensor-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
    margin-bottom: 8px;
  }
  .sensor-chip {
    background: var(--secondary-background-color, #f5f5f5);
    border-radius: 10px;
    padding: 10px 12px;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .sensor-chip .label { font-size: 0.75em; color: var(--secondary-text-color); }
  .sensor-chip .value { font-size: 1em; font-weight: 600; }
  .sensor-chip .unit { font-size: 0.75em; color: var(--secondary-text-color); }

  /* ── Schedule ── */
  .schedule-section { margin-top: 4px; }
  .schedule-row {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 10px;
  }
  .schedule-row label { font-size: 0.9em; flex: 1; }
  .time-inputs {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
    margin-bottom: 12px;
  }
  .time-field {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .time-field label { font-size: 0.78em; color: var(--secondary-text-color); }
  .time-field input[type=time] {
    padding: 8px;
    border: 1px solid var(--divider-color, #ddd);
    border-radius: 8px;
    background: var(--secondary-background-color, #f5f5f5);
    color: var(--primary-text-color);
    font-size: 0.9em;
    outline: none;
    width: 100%;
    box-sizing: border-box;
  }
  .apply-btn {
    width: 100%;
    padding: 10px;
    border: none;
    border-radius: 8px;
    background: var(--primary-color, #03a9f4);
    color: white;
    font-size: 0.9em;
    font-weight: 600;
    cursor: pointer;
    transition: opacity 0.15s;
  }
  .apply-btn:hover { opacity: 0.85; }
  .apply-btn:active { opacity: 0.7; }
  .schedule-badge {
    display: inline-block;
    font-size: 0.75em;
    padding: 2px 7px;
    border-radius: 10px;
    background: var(--success-color, #4caf50);
    color: white;
    font-weight: 600;
  }
  .schedule-badge.off { background: var(--disabled-color, #9e9e9e); }

  /* ── Divider ── */
  .divider { border: none; border-top: 1px solid var(--divider-color, #e0e0e0); margin: 16px 0 0; }
`;

// ─────────────────────────────────────────────────────────────────────────────
// Card element
// ─────────────────────────────────────────────────────────────────────────────

class TapoL530Card extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._hass = null;
    this._config = null;
    this._colorMode = 'color';   // 'color' | 'white'
    this._wheelReady = false;
    this._dragging = false;
    this._lastStateId = null;
    this._debounceTimer = null;
  }

  // ── Config ──────────────────────────────────────────────────────────────────

  setConfig(config) {
    if (!config.entity) throw new Error('tapo-l530-card: "entity" is required.');
    this._config = config;
    this._namePrefix = config.name_prefix || this._derivePrefix(config.entity);
    this._build();
  }

  _derivePrefix(entityId) {
    // "light.tapo_l530_nickname" → "tapo_l530_nickname"
    return entityId.replace(/^light\./, '');
  }

  _sensorId(suffix) {
    return `sensor.${this._namePrefix}_${suffix}`;
  }

  // ── Hass setter ─────────────────────────────────────────────────────────────

  set hass(hass) {
    this._hass = hass;
    if (!this._root) this._build();
    this._syncState();
  }

  // ── Build DOM (once) ─────────────────────────────────────────────────────────

  _build() {
    if (this._root) return;
    const shadow = this.shadowRoot;
    shadow.innerHTML = '';

    const style = document.createElement('style');
    style.textContent = STYLES;
    shadow.appendChild(style);

    const card = document.createElement('ha-card');
    card.innerHTML = this._template();
    shadow.appendChild(card);

    this._root = card;
    this._attachListeners();
    this._drawWheel();
    this._drawTempStrip();
  }

  _template() {
    return `
      <!-- Header -->
      <div class="header">
        <div class="device-name">
          <span class="icon">💡</span>
          <span class="name-label">Tapo L530</span>
        </div>
        <label class="toggle-btn">
          <input type="checkbox" id="power-toggle">
          <span class="slider-track"></span>
        </label>
      </div>

      <!-- Mode tabs -->
      <div class="tabs">
        <button class="tab active" data-mode="color">Color</button>
        <button class="tab" data-mode="white">White</button>
      </div>

      <!-- Color mode -->
      <div id="panel-color">
        <div class="wheel-wrapper">
          <div class="wheel-container" id="wheel-container">
            <canvas id="color-wheel" width="200" height="200"></canvas>
            <div class="wheel-cursor" id="wheel-cursor"></div>
          </div>
          <div class="color-preview" id="color-preview"></div>
        </div>
        <div class="slider-row">
          <span class="slider-label">Brightness</span>
          <input type="range" id="brightness-color" min="1" max="100" value="100">
          <span class="slider-value" id="brightness-color-val">100%</span>
        </div>
      </div>

      <!-- White mode -->
      <div id="panel-white" style="display:none">
        <div class="temp-strip-wrapper">
          <div class="temp-strip-container" id="temp-container">
            <canvas id="temp-strip" height="28"></canvas>
            <div class="temp-cursor" id="temp-cursor"></div>
          </div>
          <div class="temp-labels">
            <span>2500 K · Warm</span>
            <span class="temp-value" id="temp-value-label">4000 K</span>
            <span>Cool · 6500 K</span>
          </div>
        </div>
        <div class="slider-row">
          <span class="slider-label">Brightness</span>
          <input type="range" id="brightness-white" min="1" max="100" value="100">
          <span class="slider-value" id="brightness-white-val">100%</span>
        </div>
      </div>

      <!-- Sensors -->
      <hr class="divider">
      <div class="section-title">Stats</div>
      <div class="sensor-grid" id="sensor-grid">
        <div class="sensor-chip">
          <span class="label">Today</span>
          <span class="value" id="s-today">—</span>
          <span class="unit">min</span>
        </div>
        <div class="sensor-chip">
          <span class="label">Last 7 days</span>
          <span class="value" id="s-past7">—</span>
          <span class="unit">min</span>
        </div>
        <div class="sensor-chip">
          <span class="label">Last 30 days</span>
          <span class="value" id="s-past30">—</span>
          <span class="unit">min</span>
        </div>
        <div class="sensor-chip">
          <span class="label">Session on time</span>
          <span class="value" id="s-ontime">—</span>
          <span class="unit">min</span>
        </div>
        <div class="sensor-chip">
          <span class="label">Signal</span>
          <span class="value" id="s-signal">—</span>
          <span class="unit">RSSI dBm</span>
        </div>
        <div class="sensor-chip">
          <span class="label">Network</span>
          <span class="value" id="s-ssid" style="font-size:.85em">—</span>
          <span class="unit"></span>
        </div>
      </div>

      <!-- Schedule -->
      <hr class="divider">
      <div class="section-title">
        Schedule&nbsp;<span class="schedule-badge off" id="schedule-badge">OFF</span>
      </div>
      <div class="schedule-section">
        <div class="schedule-row">
          <label for="sched-enable">Enable automatic on/off</label>
          <label class="toggle-btn">
            <input type="checkbox" id="sched-enable">
            <span class="slider-track"></span>
          </label>
        </div>
        <div class="time-inputs">
          <div class="time-field">
            <label for="sched-on">Turn ON</label>
            <input type="time" id="sched-on" value="07:00">
          </div>
          <div class="time-field">
            <label for="sched-off">Turn OFF</label>
            <input type="time" id="sched-off" value="23:00">
          </div>
        </div>
        <button class="apply-btn" id="sched-apply">Apply Schedule</button>
      </div>
    `;
  }

  // ── Attach event listeners ───────────────────────────────────────────────────

  _attachListeners() {
    const $ = (id) => this._root.querySelector(id);

    // Power toggle
    $('#power-toggle').addEventListener('change', (e) => {
      this._callService(e.target.checked ? 'turn_on' : 'turn_off', {});
    });

    // Mode tabs
    this._root.querySelectorAll('.tab').forEach(btn => {
      btn.addEventListener('click', () => {
        this._colorMode = btn.dataset.mode;
        this._root.querySelectorAll('.tab').forEach(b => b.classList.toggle('active', b === btn));
        $('#panel-color').style.display = this._colorMode === 'color' ? '' : 'none';
        $('#panel-white').style.display = this._colorMode === 'white' ? '' : 'none';
      });
    });

    // Color wheel
    const wheelContainer = $('#wheel-container');
    const wheelCanvas = $('#color-wheel');

    const onWheelInteract = (e) => {
      const rect = wheelCanvas.getBoundingClientRect();
      const cx = wheelCanvas.width / 2, cy = wheelCanvas.height / 2;
      const scaleX = wheelCanvas.width / rect.width;
      const scaleY = wheelCanvas.height / rect.height;
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      const x = (clientX - rect.left) * scaleX - cx;
      const y = (clientY - rect.top) * scaleY - cy;
      const dist = Math.min(Math.sqrt(x*x + y*y), cx);
      const hue = ((Math.atan2(y, x) * 180 / Math.PI) + 360) % 360;
      const sat = (dist / cx) * 100;
      this._setWheelCursor(hue, sat);
      const brightness = parseInt(this._root.querySelector('#brightness-color').value);
      this._debounce(() => this._callService('turn_on', {
        hs_color: [Math.round(hue), Math.round(sat)],
        brightness: Math.round(brightness * 255 / 100),
      }), 300);
    };

    wheelCanvas.addEventListener('mousedown', (e) => { this._dragging = true; onWheelInteract(e); });
    wheelCanvas.addEventListener('touchstart', (e) => { this._dragging = true; onWheelInteract(e); e.preventDefault(); }, { passive: false });
    window.addEventListener('mousemove', (e) => { if (this._dragging) onWheelInteract(e); });
    window.addEventListener('touchmove', (e) => { if (this._dragging) onWheelInteract(e); }, { passive: false });
    window.addEventListener('mouseup', () => { this._dragging = false; });
    window.addEventListener('touchend', () => { this._dragging = false; });

    // Brightness (color)
    const brightnessColor = $('#brightness-color');
    brightnessColor.addEventListener('input', () => {
      $('#brightness-color-val').textContent = brightnessColor.value + '%';
    });
    brightnessColor.addEventListener('change', () => {
      this._callService('turn_on', { brightness: Math.round(brightnessColor.value * 255 / 100) });
    });

    // Temperature strip
    const tempCanvas = $('#temp-strip');
    const tempContainer = $('#temp-container');

    const onTempInteract = (e) => {
      const rect = tempContainer.getBoundingClientRect();
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const kelvin = Math.round(2500 + ratio * (6500 - 2500));
      this._setTempCursor(ratio);
      $('#temp-value-label').textContent = kelvin + ' K';
      const brightness = parseInt(this._root.querySelector('#brightness-white').value);
      this._debounce(() => this._callService('turn_on', {
        color_temp_kelvin: kelvin,
        brightness: Math.round(brightness * 255 / 100),
      }), 300);
    };

    let tempDragging = false;
    tempContainer.addEventListener('mousedown', (e) => { tempDragging = true; onTempInteract(e); });
    tempContainer.addEventListener('touchstart', (e) => { tempDragging = true; onTempInteract(e); e.preventDefault(); }, { passive: false });
    window.addEventListener('mousemove', (e) => { if (tempDragging) onTempInteract(e); });
    window.addEventListener('touchmove', (e) => { if (tempDragging) onTempInteract(e); }, { passive: false });
    window.addEventListener('mouseup', () => { tempDragging = false; });
    window.addEventListener('touchend', () => { tempDragging = false; });

    // Brightness (white)
    const brightnessWhite = $('#brightness-white');
    brightnessWhite.addEventListener('input', () => {
      $('#brightness-white-val').textContent = brightnessWhite.value + '%';
    });
    brightnessWhite.addEventListener('change', () => {
      this._callService('turn_on', { brightness: Math.round(brightnessWhite.value * 255 / 100) });
    });

    // Schedule apply
    $('#sched-apply').addEventListener('click', () => {
      const enabled = $('#sched-enable').checked;
      const onTime = $('#sched-on').value;
      const offTime = $('#sched-off').value;
      this._hass.callService('tapo_l530', 'set_schedule', {
        enabled,
        on_time: onTime || undefined,
        off_time: offTime || undefined,
      });
    });
  }

  // ── Draw canvas helpers ──────────────────────────────────────────────────────

  _drawWheel() {
    const canvas = this._root.querySelector('#color-wheel');
    if (canvas) { drawColorWheel(canvas); this._wheelReady = true; }
  }

  _drawTempStrip() {
    const container = this._root.querySelector('#temp-container');
    const canvas = this._root.querySelector('#temp-strip');
    if (!canvas || !container) return;

    const width = container.offsetWidth || 300;
    const height = 28;
    canvas.width = width;
    canvas.height = height;
    canvas.style.width = '100%';
    canvas.style.height = height + 'px';

    const ctx = canvas.getContext('2d');
    const gradient = ctx.createLinearGradient(0, 0, width, 0);

    for (let i = 0; i <= 20; i++) {
      const ratio = i / 20;
      const k = Math.round(2500 + ratio * (6500 - 2500));
      const [r, g, b] = kelvinToRgb(k);
      gradient.addColorStop(ratio, `rgb(${r},${g},${b})`);
    }
    ctx.fillStyle = gradient;
    ctx.roundRect(0, 0, width, height, 14);
    ctx.fill();
  }

  // ── Cursor positioning ───────────────────────────────────────────────────────

  _setWheelCursor(hue, sat) {
    const cursor = this._root.querySelector('#wheel-cursor');
    const preview = this._root.querySelector('#color-preview');
    if (!cursor) return;
    const canvas = this._root.querySelector('#color-wheel');
    const r = canvas.width / 2;
    const rad = hue * Math.PI / 180;
    const d = (sat / 100) * r;
    const px = (r + d * Math.cos(rad)) / canvas.width * 100;
    const py = (r + d * Math.sin(rad)) / canvas.height * 100;
    cursor.style.left = px + '%';
    cursor.style.top = py + '%';
    const [rc, gc, bc] = hsvToRgb(hue, sat, 100);
    cursor.style.background = `rgb(${rc},${gc},${bc})`;
    if (preview) preview.style.background = `rgb(${rc},${gc},${bc})`;
  }

  _setTempCursor(ratio) {
    const cursor = this._root.querySelector('#temp-cursor');
    if (!cursor) return;
    cursor.style.left = (ratio * 100) + '%';
    const k = Math.round(2500 + ratio * (6500 - 2500));
    const [r, g, b] = kelvinToRgb(k);
    cursor.style.background = `rgb(${r},${g},${b})`;
  }

  // ── Sync state from HA ───────────────────────────────────────────────────────

  _syncState() {
    if (!this._hass || !this._config || !this._root) return;

    const light = this._hass.states[this._config.entity];
    if (!light) return;

    // Avoid redundant DOM updates
    const stateId = JSON.stringify({
      s: light.state,
      a: light.attributes,
      sensors: [
        this._sensorState('usage_today'),
        this._sensorState('usage_last_7_days'),
        this._sensorState('usage_last_30_days'),
        this._sensorState('current_session_on_time'),
        this._sensorState('rssi'),
        this._sensorState('wi_fi_network'),
      ],
    });
    if (stateId === this._lastStateId) return;
    this._lastStateId = stateId;

    const attr = light.attributes;
    const isOn = light.state === 'on';

    // Power toggle
    this._root.querySelector('#power-toggle').checked = isOn;

    // Device name
    const nameLabel = this._root.querySelector('.name-label');
    if (nameLabel) nameLabel.textContent = attr.friendly_name || 'Tapo L530';

    if (!this._dragging) {
      const isColorTemp = attr.color_mode === 'color_temp';

      // Switch active tab to match current mode
      if (isColorTemp && this._colorMode !== 'white') {
        this._colorMode = 'white';
        this._root.querySelectorAll('.tab').forEach(b => b.classList.toggle('active', b.dataset.mode === 'white'));
        this._root.querySelector('#panel-color').style.display = 'none';
        this._root.querySelector('#panel-white').style.display = '';
      } else if (!isColorTemp && this._colorMode !== 'color') {
        this._colorMode = 'color';
        this._root.querySelectorAll('.tab').forEach(b => b.classList.toggle('active', b.dataset.mode === 'color'));
        this._root.querySelector('#panel-color').style.display = '';
        this._root.querySelector('#panel-white').style.display = 'none';
      }

      // Color wheel cursor
      if (!isColorTemp && attr.hs_color) {
        const [hue, sat] = attr.hs_color;
        this._setWheelCursor(hue, sat);
      }

      // Brightness
      const brightnessPct = attr.brightness ? Math.round(attr.brightness * 100 / 255) : 100;
      const brightnessColor = this._root.querySelector('#brightness-color');
      const brightnessWhite = this._root.querySelector('#brightness-white');
      brightnessColor.value = brightnessPct;
      this._root.querySelector('#brightness-color-val').textContent = brightnessPct + '%';
      brightnessWhite.value = brightnessPct;
      this._root.querySelector('#brightness-white-val').textContent = brightnessPct + '%';

      // Color temp cursor
      if (isColorTemp && attr.color_temp_kelvin) {
        const ratio = (attr.color_temp_kelvin - 2500) / (6500 - 2500);
        this._setTempCursor(Math.max(0, Math.min(1, ratio)));
        this._root.querySelector('#temp-value-label').textContent = attr.color_temp_kelvin + ' K';
      }
    }

    // Sensors
    this._setSensor('s-today', 'usage_today');
    this._setSensor('s-past7', 'usage_last_7_days');
    this._setSensor('s-past30', 'usage_last_30_days');
    this._setSensor('s-ontime', 'current_session_on_time');
    this._setSensor('s-signal', 'rssi');
    this._setSensor('s-ssid', 'wi_fi_network');
  }

  _sensorState(suffix) {
    const s = this._hass.states[this._sensorId(suffix)];
    return s ? s.state : null;
  }

  _setSensor(domId, sensorSuffix) {
    const el = this._root.querySelector('#' + domId);
    if (!el) return;
    const val = this._sensorState(sensorSuffix);
    el.textContent = val !== null ? val : '—';
  }

  // ── HA service calls ─────────────────────────────────────────────────────────

  _callService(action, data) {
    if (!this._hass) return;
    this._hass.callService('light', action, {
      entity_id: this._config.entity,
      ...data,
    });
  }

  _debounce(fn, delay) {
    clearTimeout(this._debounceTimer);
    this._debounceTimer = setTimeout(fn, delay);
  }

  // ── Lovelace metadata ────────────────────────────────────────────────────────

  getCardSize() { return 8; }

  static getStubConfig() {
    return { entity: 'light.tapo_l530' };
  }
}

customElements.define('tapo-l530-card', TapoL530Card);

window.customCards = window.customCards || [];
window.customCards.push({
  type: 'tapo-l530-card',
  name: 'Tapo L530 Card',
  description: 'Full-featured card for the TP-Link Tapo L530 RGB bulb',
  preview: true,
});
