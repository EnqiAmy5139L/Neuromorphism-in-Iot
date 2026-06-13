/* ═══════════════════════════════════════════════════════════
   NeuroGrow AI — Application Logic
   State-Driven Event Neuromorphic Dashboard Logic
   Supports standalone Mock Simulation and live Backend Polling
   ═══════════════════════════════════════════════════════════ */

'use strict';

// ─── STATE MANAGEMENT ───
const state = {
  // Connection Mode: 'simulation' or 'polling'
  mode: 'polling',
  
  // Backend URL Configuration
  pollUrl: 'http://localhost:3000/api/status',
  pollIntervalId: null,
  isPollActive: false,

  // Sensor & System Data
  temperature: null,
  moisture: null,
  camera_motion: null,
  neuron_potential: null,
  system_state: 'sleep',
  pump_active: false,
  camera_active: false,

  // Simulation persistent timeouts
  pumpTimeout: null,
  cameraTimeout: null,

  // History for Oscilloscope (store last 100 data points)
  potentialHistory: new Array(100).fill(15),

  // Hardware Power Counters
  traditional_wh: 0,
  neuromorphic_wh: 0,
  last_tick_time: Date.now(),

  // Local UI Helpers
  isControllerExpanded: false,
  previousState: 'sleep',
};

// ─── DOM ELEMENTS ───
const el = {
  body: document.body,
  
  systemStateVal: document.getElementById('system-state-value'),
  systemStateBadge: document.getElementById('system-state-badge'),
  emergencyAlert: document.getElementById('emergency-alert'),
  statusDot: document.getElementById('status-dot'),
  statusText: document.getElementById('status-text'),
  btnToggleConnection: document.getElementById('btn-toggle-connection'),
  sensorCardGroup: document.getElementById('sensor-card-group'),
  
  valMoisture: document.getElementById('val-moisture'),
  fillMoisture: document.getElementById('fill-moisture'),
  indMoisture: document.getElementById('ind-moisture'),
  rowMoisture: document.getElementById('sensor-moisture'),

  valTemp: document.getElementById('val-temp'),
  fillTemp: document.getElementById('fill-temp'),
  indTemp: document.getElementById('ind-temp'),
  rowTemp: document.getElementById('sensor-temp'),

  valMotion: document.getElementById('val-motion'),
  fillMotion: document.getElementById('fill-motion'),
  indMotion: document.getElementById('ind-motion'),
  rowMotion: document.getElementById('sensor-motion'),

  potentialFill: document.getElementById('potential-fill'),
  potentialPct: document.getElementById('potential-pct'),
  potentialMv: document.getElementById('potential-mv'),
  lifStatusText: document.getElementById('lif-status-text'),
  neuronCard: document.getElementById('neuron-card'),
  
  oscilloscopeCanvas: document.getElementById('oscilloscope-canvas'),
  vizCanvas: document.getElementById('viz-canvas'),
  vizStatusBadge: document.getElementById('viz-status-badge'),

  tickTraditional: document.getElementById('tick-traditional'),
  tickNeuromorphic: document.getElementById('tick-neuromorphic'),
  meterFillNeuro: document.getElementById('meter-fill-neuro'),
  tickerNeuroDrawSpec: document.getElementById('ticker-neuro-draw-spec'),

  eventLogList: document.getElementById('event-log-list'),
  btnClearLogs: document.getElementById('btn-clear-logs'),

  backendPollUrl: document.getElementById('backend-poll-url'),
  btnSaveUrl: document.getElementById('btn-save-url'),
};

// ─── INITIALIZATION ───
window.addEventListener('DOMContentLoaded', () => {
  setupEventListeners();
  initBackgroundParticles();
  startPowerCounters();
  initOscilloscope();
  initVisualization();
  
  el.btnToggleConnection.textContent = 'Mode: Polling (Live)';
  el.statusDot.className = 'status-dot simulating';
  el.statusText.textContent = 'Polling Backend...';
  startBackendPolling();
  
  logEvent('System initialized. Awaiting backend data...', 'system-info');
});

// ─── EVENT LOGGING ───
function logEvent(msg, type = 'info') {
  const timeStr = new Date().toLocaleTimeString();
  const li = document.createElement('li');
  li.className = `event-item ${type}`;
  li.innerHTML = `
    <span class="event-time">[${timeStr}]</span>
    <span class="event-msg">${msg}</span>
  `;
  el.eventLogList.prepend(li);

  while (el.eventLogList.children.length > 30) {
    el.eventLogList.removeChild(el.eventLogList.lastChild);
  }
}

el.btnClearLogs.addEventListener('click', () => {
  el.eventLogList.innerHTML = '';
  logEvent('Logs cleared.', 'system-info');
});

// ─── UI CONTROLLER PANEL ───
function setupEventListeners() {
  el.btnToggleConnection.addEventListener('click', () => {
    logEvent('Dashboard is locked to Live Backend Polling.', 'system-info');
  });

  if (el.btnSaveUrl) {
    el.btnSaveUrl.addEventListener('click', () => {
      state.pollUrl = el.backendPollUrl.value;
      logEvent(`Backend URL updated to: ${state.pollUrl}`, 'system-info');
      if (state.mode === 'polling') {
        startBackendPolling();
      }
    });
  }
}

// ─── BACKEND POLLING MECHANISM ───
function startBackendPolling() {
  stopBackendPolling(); 
  
  state.isPollActive = true;
  fetchBackendData(); 

  state.pollIntervalId = setInterval(() => {
    fetchBackendData();
  }, 500); 
}

function stopBackendPolling() {
  if (state.pollIntervalId) {
    clearInterval(state.pollIntervalId);
    state.pollIntervalId = null;
  }
  state.isPollActive = false;
}

async function fetchBackendData() {
  if (!state.isPollActive) return;

  try {
    const response = await fetch(state.pollUrl, {
      method: 'GET',
      headers: { 'Accept': 'application/json' }
    });

    if (!response.ok) throw new Error(`HTTP error status: ${response.status}`);

    const payload = await response.json();
    
    if (
      typeof payload.temperature !== 'undefined' &&
      typeof payload.moisture !== 'undefined' &&
      typeof payload.camera_motion !== 'undefined' &&
      typeof payload.neuron_potential !== 'undefined' &&
      typeof payload.system_state !== 'undefined'
    ) {
      el.statusDot.className = 'status-dot online';
      el.statusText.textContent = 'Live Backend';
      
      if (state.backendOnline === false || state.backendOnline === undefined) {
        logEvent('Connection established with backend.', 'system-info');
        state.backendOnline = true;
      }
      
      updateUI(payload);
    } else {
      throw new Error("Payload format incorrect");
    }

  } catch (err) {
    if (state.backendOnline !== false) {
      logEvent(`Connection lost. Sensors set to null (--).`, 'warning');
      state.backendOnline = false;
      
      const emptyPayload = {
        temperature: null,
        moisture: null,
        camera_motion: null,
        neuron_potential: null,
        system_state: 'sleep',
        pump_active: false,
        camera_active: false
      };
      updateUI(emptyPayload);
    }
    
    el.statusDot.className = 'status-dot offline';
    el.statusText.textContent = 'Backend Offline';
  }
}

// ─── MAIN DOM UPDATE LOGIC ───
function updateUI(payload) {
  state.temperature = payload.temperature;
  state.moisture = payload.moisture;
  state.camera_motion = payload.camera_motion;
  state.neuron_potential = payload.neuron_potential;
  state.system_state = payload.system_state;
  state.pump_active = payload.pump_active || false;
  state.camera_active = payload.camera_active || false;

  // Update PIR camera active state based on motion actuator
  if (typeof pirCamSetActive === 'function') {
    pirCamSetActive(state.camera_active === true || state.camera_motion === true);
  }

  // History shift for Oscilloscope
  state.potentialHistory.push(state.neuron_potential);
  if (state.potentialHistory.length > 100) state.potentialHistory.shift();

  if (state.system_state === 'spike' && state.previousState === 'sleep') {
    el.body.classList.remove('state-sleep');
    el.body.classList.add('state-spike');
    el.systemStateVal.textContent = 'ACTIVE SPIKE';
    
    // Update the emergency banner dynamically
    const alertMsgEl = el.emergencyAlert.querySelector('.alert-msg');
    const alertIconEl = el.emergencyAlert.querySelector('.alert-icon');
    if (alertMsgEl && alertIconEl) {
      if (state.pump_active) {
        alertIconEl.textContent = '\ud83d\udca7';
        alertMsgEl.textContent = 'ACTIVE EVENT: IRRIGATION PUMP TRIGGERED';
        el.emergencyAlert.style.background = 'linear-gradient(90deg, rgba(59, 130, 246, 0.9), rgba(37, 99, 235, 0.9))';
      } else if (state.camera_active) {
        alertIconEl.textContent = '\ud83d\udea8';
        alertMsgEl.textContent = 'ACTIVE EVENT: SECURITY SYSTEM MOTION TRIGGERED';
        el.emergencyAlert.style.background = 'linear-gradient(90deg, rgba(217, 70, 239, 0.9), rgba(168, 85, 247, 0.9))';
      } else {
        alertIconEl.textContent = '\u26a1';
        alertMsgEl.textContent = 'ACTIVE EVENT: SYSTEM TRIGGERED';
        el.emergencyAlert.style.background = 'linear-gradient(90deg, rgba(255, 208, 51, 0.9), rgba(245, 158, 11, 0.9))';
      }
    }

    logEvent('\ud83d\udea8 SPIKE EVENT: Actuators Engaged.', 'spike-trigger');
    gsap.fromTo('.grid-card', 
      { x: -5 }, 
      { x: 5, duration: 0.05, repeat: 7, yoyo: true, ease: "rough", clearProps: "x" }
    );
    gsap.fromTo(el.emergencyAlert, 
      { y: -20, opacity: 0 }, 
      { y: 0, opacity: 1, duration: 0.4, ease: "bounce.out" }
    );
    adjustParticles(true);

  } else if (state.system_state === 'sleep' && state.previousState === 'spike') {
    el.body.classList.remove('state-spike');
    el.body.classList.add('state-sleep');
    el.systemStateVal.textContent = 'ECO-SLEEP';

    logEvent('💤 Spikes resolved. Entering low-power sleep.', 'system-info');
    gsap.to('.grid-card', { duration: 1.5, ease: "power2.out" });
    gsap.to(el.emergencyAlert, { y: -20, opacity: 0, duration: 0.8, ease: "power2.in" });
    adjustParticles(false);
  }

  state.previousState = state.system_state;

  // Sensor Modules
  el.valMoisture.textContent = state.moisture !== null ? state.moisture : '—';
  el.fillMoisture.style.width = state.moisture !== null ? `${state.moisture}%` : '0%';
  if (state.moisture !== null && state.moisture < 30) {
    el.rowMoisture.classList.add('spiking');
    el.indMoisture.textContent = 'CRITICAL SPIKE';
  } else {
    el.rowMoisture.classList.remove('spiking');
    el.indMoisture.textContent = state.moisture !== null ? 'STABLE (SLEEP)' : 'SLEEPING';
  }

  el.valTemp.textContent = state.temperature !== null ? state.temperature : '—';
  el.fillTemp.style.width = state.temperature !== null ? `${(state.temperature / 60) * 100}%` : '0%';
  if (state.temperature !== null && state.temperature > 35) {
    el.rowTemp.classList.add('spiking');
    el.indTemp.textContent = 'OVERHEAT SPIKE';
  } else {
    el.rowTemp.classList.remove('spiking');
    el.indTemp.textContent = state.temperature !== null ? 'STABLE (SLEEP)' : 'SLEEPING';
  }

  el.valMotion.textContent = state.camera_motion !== null ? (state.camera_motion ? 'ACTIVE' : 'IDLE') : '—';
  el.fillMotion.style.width = state.camera_motion !== null ? (state.camera_motion ? '100%' : '0%') : '0%';
  if (state.camera_motion !== null && state.camera_motion) {
    el.rowMotion.classList.add('spiking');
    el.indMotion.textContent = 'MOTION DETECTED';
  } else {
    el.rowMotion.classList.remove('spiking');
    el.indMotion.textContent = state.camera_motion !== null ? 'STABLE (SLEEP)' : 'SLEEPING';
  }
  
  if (state.system_state === 'spike' && (
      (state.moisture !== null && state.moisture < 30) || 
      (state.temperature !== null && state.temperature > 35)
  )) {
    el.sensorCardGroup.classList.add('spiking');
  } else {
    el.sensorCardGroup.classList.remove('spiking');
  }

  // Potential Progress
  gsap.to(el.potentialFill, {
    width: state.neuron_potential !== null ? `${state.neuron_potential}%` : '0%',
    duration: 0.4,
    ease: "power1.out"
  });

  el.potentialPct.textContent = state.neuron_potential !== null ? `${state.neuron_potential}%` : '\u2014';
  el.potentialMv.textContent = state.neuron_potential !== null ? `${state.neuron_potential}.0 mV` : '\u2014';

  if (state.neuron_potential !== null && state.neuron_potential >= 80) {
    el.neuronCard.classList.add('spiking');
    el.lifStatusText.innerHTML = '<strong style="color: #ffd033">ACTION POTENTIAL FIRING!</strong> Voltage crossed threshold.';
  } else {
    el.neuronCard.classList.remove('spiking');
    el.lifStatusText.textContent = state.neuron_potential !== null 
      ? `Membrane potential: ${state.neuron_potential}mV / 80mV threshold.` 
      : 'Membrane potential: \u2014 / 80mV threshold.';
  }

  // Visualization Badge & State
  const vizBadge = el.vizStatusBadge;
  if (vizBadge) {
    if (state.system_state === 'spike') {
      vizBadge.textContent = state.pump_active ? 'IRRIGATING' : (state.camera_active ? 'SECURING' : 'SPIKE ACTIVE');
      vizBadge.classList.add('spike-active');
    } else {
      vizBadge.textContent = 'MONITORING';
      vizBadge.classList.remove('spike-active');
    }
  }
}

// ─── POWER EFFECTIVENESS TICKER ───
function startPowerCounters() {
  const TICK_INTERVAL = 100; 
  
  setInterval(() => {
    const now = Date.now();
    const dt_seconds = (now - state.last_tick_time) / 1000;
    state.last_tick_time = now;

    const traditional_draw = 15.0; 
    state.traditional_wh += (traditional_draw * dt_seconds) / 3600;

    let neuromorphic_draw = 0.000012; 
    if (state.system_state === 'spike') {
      neuromorphic_draw = 1.2; 
    }
    
    state.neuromorphic_wh += (neuromorphic_draw * dt_seconds) / 3600;

    el.tickTraditional.innerHTML = `${state.traditional_wh.toFixed(6)} <span class="unit">Wh</span>`;
    el.tickNeuromorphic.innerHTML = `${state.neuromorphic_wh.toFixed(6)} <span class="unit">Wh</span>`;

    if (state.system_state === 'spike') {
      el.tickerNeuroDrawSpec.textContent = '~1.20 Watts Draw';
    } else {
      el.tickerNeuroDrawSpec.textContent = '~12.0 μW Draw';
    }

    if (state.neuromorphic_wh > 0) {
      const ratioPct = Math.min((state.neuromorphic_wh / state.traditional_wh) * 100, 100);
      el.meterFillNeuro.style.width = `${ratioPct}%`;
    }
  }, TICK_INTERVAL);
}

// ─── BACKGROUND PARTICLES ───
let canvas, ctx, particles = [];

function initBackgroundParticles() {
  canvas = document.getElementById('particle-canvas');
  ctx = canvas.getContext('2d');
  
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);

  particles = [];
  const count = Math.min(Math.floor(window.innerWidth / 15), 100);
  for (let i = 0; i < count; i++) {
    particles.push({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      vx: (Math.random() - 0.5) * 0.1, 
      vy: (Math.random() - 0.5) * 0.1,
      r: Math.random() * 2 + 1,
      baseSpeed: Math.random() * 0.2 + 0.05
    });
  }
  animateParticles();
}

function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}

function adjustParticles(isSpike) {
  particles.forEach(p => {
    const angle = Math.random() * Math.PI * 2;
    const speed = isSpike ? (Math.random() * 1.5 + 0.5) : p.baseSpeed * 0.5;
    p.vx = Math.cos(angle) * speed;
    p.vy = Math.sin(angle) * speed;
  });
}

function animateParticles() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  
  const isSpike = el.body.classList.contains('state-spike');
  ctx.strokeStyle = isSpike ? 'rgba(74, 222, 128, 0.06)' : 'rgba(74, 222, 128, 0.02)';
  ctx.fillStyle = isSpike ? 'rgba(74, 222, 128, 0.1)' : 'rgba(74, 222, 128, 0.04)';

  for (let i = 0; i < particles.length; i++) {
    const p1 = particles[i];
    p1.x += p1.vx;
    p1.y += p1.vy;
    if (p1.x < 0 || p1.x > canvas.width) p1.vx *= -1;
    if (p1.y < 0 || p1.y > canvas.height) p1.vy *= -1;

    ctx.beginPath();
    ctx.arc(p1.x, p1.y, p1.r, 0, Math.PI * 2);
    ctx.fill();

    for (let j = i + 1; j < particles.length; j++) {
      const p2 = particles[j];
      const dist = Math.hypot(p1.x - p2.x, p1.y - p2.y);
      const maxDist = isSpike ? 120 : 70;
      if (dist < maxDist) {
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.lineWidth = isSpike ? (1 - dist/maxDist) * 0.8 : 0.2;
        ctx.stroke();
      }
    }
  }

  if (state.mode === 'simulation') {
    const potentialSlider = el.simSlidePotential;
    let val = parseFloat(potentialSlider.value);
    
    if (val > 15 && !state.camera_motion && state.moisture >= 30 && state.temperature <= 35) {
      val = Math.max(15, val - 0.1);
      potentialSlider.value = val;
      el.simValPotential.textContent = Math.round(val);
      
      // Update state without full UI re-trigger for smooth oscilloscope decay
      state.neuron_potential = Math.round(val);
      el.potentialFill.style.width = `${state.neuron_potential}%`;
      el.potentialPct.textContent = `${state.neuron_potential}%`;
      el.potentialMv.textContent = `${state.neuron_potential}.0 mV`;
      state.potentialHistory.push(state.neuron_potential);
      if (state.potentialHistory.length > 100) state.potentialHistory.shift();
      
      const nodeNeuron = document.getElementById('node-neuron');
      if (nodeNeuron) nodeNeuron.setAttribute('r', 24 + (state.neuron_potential / 100) * 12);
    }
  }

  requestAnimationFrame(animateParticles);
}

// ─── OSCILLOSCOPE CANVAS (REAL-TIME LIF POTENTIAL) ───
let oscCtx;
function initOscilloscope() {
  const osc = el.oscilloscopeCanvas;
  if (!osc) return;
  
  // Set accurate rendering dimensions
  const rect = osc.parentElement.getBoundingClientRect();
  osc.width = rect.width;
  osc.height = rect.height || 90;
  oscCtx = osc.getContext('2d');

  animateOscilloscope();
}

function animateOscilloscope() {
  if (!oscCtx || !el.oscilloscopeCanvas) return;
  const osc = el.oscilloscopeCanvas;
  const width = osc.width;
  const height = osc.height;
  
  oscCtx.clearRect(0, 0, width, height);

  // Draw Grid
  oscCtx.strokeStyle = 'rgba(74, 222, 128, 0.1)';
  oscCtx.lineWidth = 1;
  oscCtx.beginPath();
  for (let i = 0; i < width; i += 20) {
    oscCtx.moveTo(i, 0);
    oscCtx.lineTo(i, height);
  }
  for (let j = 0; j < height; j += 15) {
    oscCtx.moveTo(0, j);
    oscCtx.lineTo(width, j);
  }
  oscCtx.stroke();

  // Draw Threshold Line (80mV / 80%)
  const thresholdY = height - (height * 0.8);
  oscCtx.strokeStyle = 'rgba(255, 208, 51, 0.5)';
  oscCtx.setLineDash([4, 4]);
  oscCtx.beginPath();
  oscCtx.moveTo(0, thresholdY);
  oscCtx.lineTo(width, thresholdY);
  oscCtx.stroke();
  oscCtx.setLineDash([]);

  // Plot History
  if (state.potentialHistory.length > 0) {
    oscCtx.beginPath();
    oscCtx.lineWidth = 2;
    oscCtx.strokeStyle = 'var(--accent-leaf)';
    oscCtx.shadowBlur = 8;
    oscCtx.shadowColor = 'var(--accent-leaf)';

    const stepX = width / 100; // 100 points maximum
    
    // Identify spikes dynamically to change color segments
    let isSpiking = false;

    state.potentialHistory.forEach((val, index) => {
      const x = index * stepX;
      // Map 0-100 to canvas height (inverted for Y)
      const y = height - (Math.max(0, Math.min(100, val)) / 100) * height;
      
      if (index === 0) {
        oscCtx.moveTo(x, y);
      } else {
        oscCtx.lineTo(x, y);
      }
      
      if (val >= 80) isSpiking = true;
    });
    
    if (isSpiking) {
      oscCtx.strokeStyle = 'var(--accent-warning)';
      oscCtx.shadowColor = 'var(--accent-warning)';
    }

    oscCtx.stroke();
    oscCtx.shadowBlur = 0;

    // Draw active cursor dot
    const lastVal = state.potentialHistory[state.potentialHistory.length - 1];
    const cursorY = height - (Math.max(0, Math.min(100, lastVal)) / 100) * height;
    oscCtx.fillStyle = isSpiking ? 'var(--accent-warning)' : 'var(--accent-leaf)';
    oscCtx.beginPath();
    oscCtx.arc((state.potentialHistory.length - 1) * stepX, cursorY, 4, 0, Math.PI * 2);
    oscCtx.fill();
    
    if (isSpiking) {
      oscCtx.fillStyle = 'rgba(255, 208, 51, 0.8)';
      oscCtx.font = "bold 10px monospace";
      oscCtx.fillText("SPIKE!", ((state.potentialHistory.length - 1) * stepX) - 40, cursorY - 10);
    }
  }

  requestAnimationFrame(animateOscilloscope);
}

// ═══════════════════════════════════════════════════════════
// AGRICULTURAL VISUALIZATION ENGINE (Canvas-based)
// Shows peaceful data transfer during monitoring,
// and dramatic water irrigation during spike events.
// ═══════════════════════════════════════════════════════════

const VIZ = {
  canvas: null, ctx: null, W: 0, H: 0,
  dataParticles: [],
  waterDrops: [],
  splashParticles: [],
  frame: 0,
  dpr: 1,
};

// Layout positions (relative to canvas, computed in resize)
const LAYOUT = {
  sensors: [],
  core: { x: 0, y: 0 },
  pump: { x: 0, y: 0 },
  camera: { x: 0, y: 0 },
  groundY: 0,
  fieldLeft: 0,
  fieldRight: 0,
};

function initVisualization() {
  VIZ.canvas = el.vizCanvas;
  if (!VIZ.canvas) return;
  VIZ.ctx = VIZ.canvas.getContext('2d');
  VIZ.dpr = window.devicePixelRatio || 1;
  resizeVizCanvas();
  window.addEventListener('resize', resizeVizCanvas);
  animateVisualization();
}

function resizeVizCanvas() {
  const wrapper = VIZ.canvas.parentElement;
  const rect = wrapper.getBoundingClientRect();
  VIZ.W = rect.width;
  VIZ.H = rect.height || 280;
  VIZ.canvas.width = VIZ.W * VIZ.dpr;
  VIZ.canvas.height = VIZ.H * VIZ.dpr;
  VIZ.canvas.style.width = VIZ.W + 'px';
  VIZ.canvas.style.height = VIZ.H + 'px';
  VIZ.ctx.setTransform(VIZ.dpr, 0, 0, VIZ.dpr, 0, 0);

  // Compute layout
  const mx = VIZ.W * 0.1;
  const coreX = VIZ.W * 0.45;
  const actX = VIZ.W * 0.75;
  LAYOUT.sensors = [
    { x: mx, y: VIZ.H * 0.2, label: 'MOISTURE', icon: '\ud83d\udca7', color: '#3b82f6', key: 'moisture', unit: '%' },
    { x: mx, y: VIZ.H * 0.5, label: 'TEMP', icon: '\ud83c\udf21\ufe0f', color: '#f97316', key: 'temperature', unit: '\u00b0C' },
    { x: mx, y: VIZ.H * 0.8, label: 'MOTION', icon: '\ud83d\udc41\ufe0f', color: '#d946ef', key: 'camera_motion', unit: '' },
  ];
  LAYOUT.core = { x: coreX, y: VIZ.H * 0.5 };
  LAYOUT.pump = { x: actX, y: VIZ.H * 0.28 };
  LAYOUT.camera = { x: actX, y: VIZ.H * 0.72 };
  LAYOUT.groundY = VIZ.H * 0.92;
  LAYOUT.fieldLeft = actX - 30;
  LAYOUT.fieldRight = VIZ.W - 20;
}

// ─── DATA PARTICLES (always flowing sensor→core) ───
function spawnDataParticle() {
  if (state.moisture === null && state.temperature === null) return;
  const sensor = LAYOUT.sensors[Math.floor(Math.random() * LAYOUT.sensors.length)];
  
  let particleIsSpike = false;
  if (state.system_state === 'spike') {
    if ((sensor.key === 'moisture' || sensor.key === 'temperature') && state.pump_active) particleIsSpike = true;
    if (sensor.key === 'camera_motion' && state.camera_active) particleIsSpike = true;
  }

  VIZ.dataParticles.push({
    x: sensor.x + 18, y: sensor.y,
    tx: LAYOUT.core.x - 22, ty: LAYOUT.core.y,
    progress: 0,
    speed: 0.008 + Math.random() * 0.006,
    color: sensor.color,
    size: 2 + Math.random() * 2,
    isSpike: particleIsSpike,
  });
}

// ─── WATER DROPS (during spike, pump→ground) ───
function spawnWaterDrop() {
  if (!state.pump_active) return;
  const px = LAYOUT.pump.x;
  const py = LAYOUT.pump.y + 18;
  VIZ.waterDrops.push({
    x: px + (Math.random() - 0.5) * 20,
    y: py,
    vy: 1 + Math.random() * 2,
    vx: (Math.random() - 0.5) * 0.5,
    size: 2 + Math.random() * 3,
    alpha: 0.8 + Math.random() * 0.2,
  });
}

// ─── SPLASH PARTICLES ───
function spawnSplash(x, y) {
  for (let i = 0; i < 3; i++) {
    VIZ.splashParticles.push({
      x, y,
      vx: (Math.random() - 0.5) * 3,
      vy: -1 - Math.random() * 2,
      life: 1.0,
      size: 1 + Math.random() * 2,
    });
  }
}

// ─── MAIN RENDER LOOP ───
function animateVisualization() {
  if (!VIZ.ctx) { requestAnimationFrame(animateVisualization); return; }
  const ctx = VIZ.ctx;
  const W = VIZ.W;
  const H = VIZ.H;
  VIZ.frame++;

  ctx.clearRect(0, 0, W, H);

  const isSpike = state.system_state === 'spike';
  const isConnected = state.moisture !== null || state.temperature !== null;

  // ─── Background Grid ───
  ctx.strokeStyle = isSpike ? 'rgba(255, 208, 51, 0.04)' : 'rgba(74, 222, 128, 0.03)';
  ctx.lineWidth = 0.5;
  for (let gx = 0; gx < W; gx += 30) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke(); }
  for (let gy = 0; gy < H; gy += 30) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }

  // ─── Connection Pipes ───
  LAYOUT.sensors.forEach(s => {
    let pipeIsSpike = false;
    if (isSpike) {
      if ((s.key === 'moisture' || s.key === 'temperature') && state.pump_active) pipeIsSpike = true;
      if (s.key === 'camera_motion' && state.camera_active) pipeIsSpike = true;
    }

    ctx.beginPath();
    ctx.moveTo(s.x + 18, s.y);
    ctx.quadraticCurveTo((s.x + LAYOUT.core.x) / 2, s.y, LAYOUT.core.x - 22, LAYOUT.core.y);
    ctx.strokeStyle = pipeIsSpike ? 'rgba(255, 208, 51, 0.25)' : 'rgba(74, 222, 128, 0.08)';
    ctx.lineWidth = pipeIsSpike ? 2.5 : 1.5;
    ctx.stroke();
  });

  // Core → Pump pipe
  ctx.beginPath();
  ctx.moveTo(LAYOUT.core.x + 22, LAYOUT.core.y);
  ctx.quadraticCurveTo(LAYOUT.core.x + 60, LAYOUT.pump.y, LAYOUT.pump.x - 18, LAYOUT.pump.y);
  ctx.strokeStyle = state.pump_active ? 'rgba(52, 211, 153, 0.3)' : 'rgba(255,255,255,0.05)';
  ctx.lineWidth = state.pump_active ? 2.5 : 1;
  ctx.stroke();

  // Core → Camera pipe
  ctx.beginPath();
  ctx.moveTo(LAYOUT.core.x + 22, LAYOUT.core.y);
  ctx.quadraticCurveTo(LAYOUT.core.x + 60, LAYOUT.camera.y, LAYOUT.camera.x - 18, LAYOUT.camera.y);
  ctx.strokeStyle = state.camera_active ? 'rgba(255, 208, 51, 0.3)' : 'rgba(255,255,255,0.05)';
  ctx.lineWidth = state.camera_active ? 2.5 : 1;
  ctx.stroke();

  // ─── Irrigation Pipe (vertical from pump to ground) ───
  if (state.pump_active) {
    ctx.beginPath();
    ctx.moveTo(LAYOUT.pump.x, LAYOUT.pump.y + 18);
    ctx.lineTo(LAYOUT.pump.x, LAYOUT.groundY);
    ctx.strokeStyle = 'rgba(59, 130, 246, 0.2)';
    ctx.lineWidth = 3;
    ctx.setLineDash([4, 6]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Horizontal irrigation channel at ground
    ctx.beginPath();
    ctx.moveTo(LAYOUT.fieldLeft, LAYOUT.groundY);
    ctx.lineTo(LAYOUT.fieldRight, LAYOUT.groundY);
    ctx.strokeStyle = 'rgba(59, 130, 246, 0.15)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // ─── Ground / Field ───
  if (state.pump_active) {
    // Watery field effect
    const fieldW = LAYOUT.fieldRight - LAYOUT.fieldLeft;
    const waterGrad = ctx.createLinearGradient(LAYOUT.fieldLeft, LAYOUT.groundY, LAYOUT.fieldLeft, H);
    waterGrad.addColorStop(0, 'rgba(59, 130, 246, 0.08)');
    waterGrad.addColorStop(1, 'rgba(59, 130, 246, 0)');
    ctx.fillStyle = waterGrad;
    ctx.fillRect(LAYOUT.fieldLeft, LAYOUT.groundY, fieldW, H - LAYOUT.groundY);

    // Animated water ripples
    const t = VIZ.frame * 0.03;
    ctx.strokeStyle = 'rgba(59, 130, 246, 0.15)';
    ctx.lineWidth = 1;
    for (let rx = LAYOUT.fieldLeft + 10; rx < LAYOUT.fieldRight - 10; rx += 25) {
      ctx.beginPath();
      ctx.arc(rx, LAYOUT.groundY + 4, 8 + Math.sin(t + rx * 0.1) * 3, 0, Math.PI);
      ctx.stroke();
    }
  }

  // ─── Crop Icons on the ground ───
  ctx.font = '14px sans-serif';
  ctx.textAlign = 'center';
  const cropSpacing = 35;
  for (let cx = LAYOUT.fieldLeft + 20; cx < LAYOUT.fieldRight - 10; cx += cropSpacing) {
    const sway = Math.sin(VIZ.frame * 0.02 + cx * 0.1) * 2;
    ctx.fillText('\ud83c\udf31', cx + sway, LAYOUT.groundY - 4);
  }

  // ─── Spawn Particles ───
  if (isConnected && VIZ.frame % 6 === 0) spawnDataParticle();
  if (isSpike && VIZ.frame % 3 === 0) spawnDataParticle(); // faster during spike
  if (state.pump_active && VIZ.frame % 3 === 0) spawnWaterDrop();

  // ─── Update & Draw Data Particles ───
  VIZ.dataParticles = VIZ.dataParticles.filter(p => {
    p.progress += p.speed;
    if (p.progress >= 1) return false;
    const t = p.progress;
    const sx = p.x, sy = p.y, ex = p.tx, ey = p.ty;
    const midX = (sx + ex) / 2, midY = sy;
    const cx = (1 - t) * (1 - t) * sx + 2 * (1 - t) * t * midX + t * t * ex;
    const cy = (1 - t) * (1 - t) * sy + 2 * (1 - t) * t * midY + t * t * ey;

    ctx.beginPath();
    ctx.arc(cx, cy, p.size, 0, Math.PI * 2);
    ctx.fillStyle = p.isSpike ? '#ffd033' : p.color;
    ctx.shadowBlur = p.isSpike ? 10 : 4;
    ctx.shadowColor = p.isSpike ? '#ffd033' : p.color;
    ctx.fill();
    ctx.shadowBlur = 0;
    return true;
  });

  // ─── Update & Draw Water Drops ───
  VIZ.waterDrops = VIZ.waterDrops.filter(d => {
    d.y += d.vy;
    d.x += d.vx;
    if (d.y >= LAYOUT.groundY) {
      spawnSplash(d.x, LAYOUT.groundY);
      return false;
    }
    ctx.beginPath();
    // Teardrop shape
    ctx.ellipse(d.x, d.y, d.size * 0.6, d.size, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(59, 130, 246, ${d.alpha})`;
    ctx.shadowBlur = 6;
    ctx.shadowColor = '#3b82f6';
    ctx.fill();
    ctx.shadowBlur = 0;
    return true;
  });

  // ─── Update & Draw Splashes ───
  VIZ.splashParticles = VIZ.splashParticles.filter(s => {
    s.x += s.vx;
    s.y += s.vy;
    s.vy += 0.15; // gravity
    s.life -= 0.03;
    if (s.life <= 0) return false;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(59, 130, 246, ${s.life * 0.6})`;
    ctx.fill();
    return true;
  });

  // ─── Sensor Nodes ───
  LAYOUT.sensors.forEach(s => {
    let nodeIsSpike = false;
    if (isSpike) {
      if ((s.key === 'moisture' || s.key === 'temperature') && state.pump_active) nodeIsSpike = true;
      if (s.key === 'camera_motion' && state.camera_active) nodeIsSpike = true;
    }

    // Outer ring
    ctx.beginPath();
    ctx.arc(s.x, s.y, 18, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(14, 29, 21, 0.9)';
    ctx.strokeStyle = nodeIsSpike ? 'rgba(255, 208, 51, 0.8)' : s.color + '44';
    ctx.lineWidth = 2;
    ctx.fill();
    ctx.stroke();

    // Icon
    ctx.font = '16px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(s.icon, s.x, s.y);

    // Value label
    ctx.font = 'bold 9px "JetBrains Mono", monospace';
    ctx.textBaseline = 'top';
    ctx.fillStyle = nodeIsSpike ? '#ffd033' : '#a3b8ad';
    let valText = '--';
    if (s.key === 'camera_motion') {
      valText = state[s.key] !== null ? (state[s.key] ? 'DETECT' : 'IDLE') : '--';
    } else {
      valText = state[s.key] !== null ? `${state[s.key]}${s.unit}` : '--';
    }
    ctx.fillText(valText, s.x, s.y + 24);

    // Label
    ctx.font = '700 7px "Poppins", sans-serif';
    ctx.fillStyle = '#6b8a78';
    ctx.fillText(s.label, s.x, s.y - 26);
  });

  // ─── Core Node ───
  const pot = state.neuron_potential !== null ? state.neuron_potential : 0;
  const coreRadius = 22 + (pot / 100) * 10;
  const corePulse = 1 + Math.sin(VIZ.frame * 0.05) * (isSpike ? 0.08 : 0.02);

  // Glow
  if (isSpike) {
    ctx.beginPath();
    ctx.arc(LAYOUT.core.x, LAYOUT.core.y, coreRadius + 12, 0, Math.PI * 2);
    const glowGrad = ctx.createRadialGradient(LAYOUT.core.x, LAYOUT.core.y, coreRadius, LAYOUT.core.x, LAYOUT.core.y, coreRadius + 12);
    glowGrad.addColorStop(0, 'rgba(255, 208, 51, 0.2)');
    glowGrad.addColorStop(1, 'rgba(255, 208, 51, 0)');
    ctx.fillStyle = glowGrad;
    ctx.fill();
  }

  ctx.beginPath();
  ctx.arc(LAYOUT.core.x, LAYOUT.core.y, coreRadius * corePulse, 0, Math.PI * 2);
  const coreGrad = ctx.createRadialGradient(LAYOUT.core.x, LAYOUT.core.y, 0, LAYOUT.core.x, LAYOUT.core.y, coreRadius);
  if (isSpike) {
    coreGrad.addColorStop(0, '#ffd033');
    coreGrad.addColorStop(1, '#b87d00');
  } else {
    coreGrad.addColorStop(0, '#34d399');
    coreGrad.addColorStop(1, '#166534');
  }
  ctx.fillStyle = coreGrad;
  ctx.fill();
  ctx.strokeStyle = isSpike ? '#ffd033' : '#4ade80';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Core text
  ctx.font = 'bold 10px "Poppins", sans-serif';
  ctx.fillStyle = '#000';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('LIF', LAYOUT.core.x, LAYOUT.core.y - 5);
  ctx.font = 'bold 9px "JetBrains Mono", monospace';
  ctx.fillText(pot + 'mV', LAYOUT.core.x, LAYOUT.core.y + 8);

  // Core label
  ctx.font = '700 7px "Poppins", sans-serif';
  ctx.fillStyle = '#6b8a78';
  ctx.textBaseline = 'top';
  ctx.fillText('NEURAL CORE', LAYOUT.core.x, LAYOUT.core.y - coreRadius - 14);

  // ─── Actuator Nodes ───
  // Pump
  drawActuatorNode(ctx, LAYOUT.pump, '\ud83d\udca7', 'PUMP', state.pump_active, '#34d399', isSpike);
  // Camera
  drawActuatorNode(ctx, LAYOUT.camera, '\ud83d\udcf9', 'SECURITY', state.camera_active, '#ffd033', isSpike);

  // ─── Status Text Overlay ───
  ctx.font = '700 10px "Poppins", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  if (!isConnected) {
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.font = '700 14px "Poppins", sans-serif';
    ctx.fillText('AWAITING BACKEND CONNECTION...', W / 2, H / 2);
  } else if (isSpike && state.pump_active) {
    ctx.fillStyle = 'rgba(59, 130, 246, 0.5)';
    ctx.font = '800 11px "Poppins", sans-serif';
    ctx.fillText('\u26a1 ACTIVE IRRIGATION \u2014 WATER TRANSFER IN PROGRESS', W / 2, H - 8);
  } else if (isSpike && state.camera_active) {
    ctx.fillStyle = 'rgba(217, 70, 239, 0.5)';
    ctx.font = '800 11px "Poppins", sans-serif';
    ctx.fillText('\ud83d\udea8 SECURITY BREACH \u2014 MOTION TARGET TRACKED', W / 2, H - 8);
  } else if (isSpike) {
    ctx.fillStyle = 'rgba(255, 208, 51, 0.4)';
    ctx.font = '800 11px "Poppins", sans-serif';
    ctx.fillText('\u26a1 SPIKE EVENT \u2014 ACTUATORS ENGAGED', W / 2, H - 8);
  } else {
    ctx.fillStyle = 'rgba(74, 222, 128, 0.2)';
    ctx.fillText('SYSTEM AT PEACE \u2014 MONITORING ENVIRONMENT', W / 2, H - 8);
  }

  requestAnimationFrame(animateVisualization);
}

function drawActuatorNode(ctx, pos, icon, label, isActive, activeColor, isSpike) {
  // Glow when active
  if (isActive) {
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 26, 0, Math.PI * 2);
    const glow = ctx.createRadialGradient(pos.x, pos.y, 14, pos.x, pos.y, 26);
    glow.addColorStop(0, activeColor + '33');
    glow.addColorStop(1, activeColor + '00');
    ctx.fillStyle = glow;
    ctx.fill();
  }

  ctx.beginPath();
  ctx.arc(pos.x, pos.y, 16, 0, Math.PI * 2);
  ctx.fillStyle = isActive ? 'rgba(14, 29, 21, 1)' : 'rgba(14, 29, 21, 0.8)';
  ctx.strokeStyle = isActive ? activeColor : 'rgba(255,255,255,0.1)';
  ctx.lineWidth = isActive ? 2.5 : 1.5;
  ctx.fill();
  ctx.stroke();

  ctx.font = '14px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(icon, pos.x, pos.y);

  ctx.font = 'bold 8px "JetBrains Mono", monospace';
  ctx.textBaseline = 'top';
  ctx.fillStyle = isActive ? activeColor : '#6b8a78';
  ctx.fillText(isActive ? 'ACTIVE' : 'SLEEP', pos.x, pos.y + 22);

  ctx.font = '700 7px "Poppins", sans-serif';
  ctx.fillStyle = '#6b8a78';
  ctx.fillText(label, pos.x, pos.y - 24);
}

// ═══════════════════════════════════════════════════════════
//  PIR NIGHT-VISION CAMERA FEED CONTROLLER
//  Canvas-drawn IR scene with animated fox silhouette,
//  detection bounding box, HUD, and state management.
// ═══════════════════════════════════════════════════════════

const PIR_CAM = {
  feed:      null,
  canvas:    null,
  ctx:       null,
  tsEl:      null,
  frame:     0,
  foxX:      0.22,   // normalized X position 0-1
  foxDir:    1,      // 1 = right, -1 = left
  active:    false,
  rafId:     null,
  animalType: '🦊', // rotates through animals
  confPct:   94,
  stars:     [],     // background stars for IR sky
};

const ANIMALS = [
  { emoji: '🦊', label: 'FOX'   },
  { emoji: '🦌', label: 'DEER'  },
  { emoji: '🐗', label: 'BOAR'  },
  { emoji: '🐍', label: 'SNAKE' },
];
let _animalIdx = 0;

function initPirCam() {
  PIR_CAM.feed   = document.getElementById('pir-cam-feed');
  PIR_CAM.canvas = document.getElementById('pir-scene-canvas');
  PIR_CAM.tsEl   = document.getElementById('pir-cam-ts');
  if (!PIR_CAM.feed || !PIR_CAM.canvas) return;

  PIR_CAM.ctx = PIR_CAM.canvas.getContext('2d');

  // Generate random stars
  for (let i = 0; i < 60; i++) {
    PIR_CAM.stars.push({
      x: Math.random(),
      y: Math.random() * 0.45,
      r: Math.random() * 1.2 + 0.3,
      a: Math.random() * 0.5 + 0.15,
    });
  }

  // Live timestamp tick
  setInterval(() => {
    if (PIR_CAM.tsEl) {
      PIR_CAM.tsEl.textContent = new Date().toLocaleTimeString('en-GB');
    }
  }, 1000);

  // Start render loop
  pirCamLoop();
}

function pirCamLoop() {
  PIR_CAM.rafId = requestAnimationFrame(pirCamLoop);
  if (!PIR_CAM.active) return;   // skip expensive draw when idle
  drawPirScene();
}

function drawPirScene() {
  const cv  = PIR_CAM.canvas;
  const ctx = PIR_CAM.ctx;
  const W   = cv.clientWidth  || 320;
  const H   = cv.clientHeight || 180;

  // Sync canvas resolution to CSS size
  if (cv.width !== W || cv.height !== H) {
    cv.width  = W;
    cv.height = H;
  }

  PIR_CAM.frame++;

  // ── Sky — deep IR teal-black ──────────────────────────────
  const sky = ctx.createLinearGradient(0, 0, 0, H * 0.55);
  sky.addColorStop(0,   '#010f08');
  sky.addColorStop(1,   '#021a0d');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // ── Stars ─────────────────────────────────────────────────
  PIR_CAM.stars.forEach(s => {
    const flicker = 0.7 + 0.3 * Math.sin(PIR_CAM.frame * 0.05 + s.x * 10);
    ctx.beginPath();
    ctx.arc(s.x * W, s.y * H, s.r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(180,255,200,${s.a * flicker})`;
    ctx.fill();
  });

  // ── Moon ──────────────────────────────────────────────────
  const moonX = W * 0.82, moonY = H * 0.14, moonR = H * 0.06;
  const moonGlow = ctx.createRadialGradient(moonX, moonY, 0, moonX, moonY, moonR * 3);
  moonGlow.addColorStop(0,   'rgba(180,255,200,0.12)');
  moonGlow.addColorStop(1,   'transparent');
  ctx.fillStyle = moonGlow;
  ctx.fillRect(moonX - moonR*3, moonY - moonR*3, moonR*6, moonR*6);

  ctx.beginPath();
  ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(210,255,225,0.7)';
  ctx.fill();

  // ── Ground ────────────────────────────────────────────────
  const groundY = H * 0.58;
  const ground = ctx.createLinearGradient(0, groundY, 0, H);
  ground.addColorStop(0,   '#031a0a');
  ground.addColorStop(0.4, '#020f06');
  ground.addColorStop(1,   '#010803');
  ctx.fillStyle = ground;
  ctx.fillRect(0, groundY, W, H - groundY);

  // Ground glow strip (IR heat from soil)
  const gstrip = ctx.createLinearGradient(0, groundY - 4, 0, groundY + 16);
  gstrip.addColorStop(0, 'rgba(80,200,130,0.15)');
  gstrip.addColorStop(1, 'transparent');
  ctx.fillStyle = gstrip;
  ctx.fillRect(0, groundY - 4, W, 20);

  // ── Background Foliage (silhouette bushes) ────────────────
  drawFoliage(ctx, W, H, groundY, false);

  // ── Fox / Animal Silhouette ───────────────────────────────
  drawAnimal(ctx, W, H, groundY);

  // ── Foreground Grass Blades ───────────────────────────────
  drawFoliage(ctx, W, H, groundY, true);

  // ── IR Thermographic Overlay ──────────────────────────────
  // Subtle warm patch where animal is
  const animalX = PIR_CAM.foxX * W;
  const animalY = groundY - H * 0.09;
  const heat = ctx.createRadialGradient(animalX, animalY, 0, animalX, animalY, W * 0.12);
  heat.addColorStop(0,   'rgba(255,160,60,0.10)');
  heat.addColorStop(0.5, 'rgba(100,200,100,0.06)');
  heat.addColorStop(1,   'transparent');
  ctx.fillStyle = heat;
  ctx.fillRect(0, 0, W, H);

  // Sync DOM bounding box position to track the animal
  const box = document.getElementById('pir-detection-box');
  if (box) {
    box.style.left = `${PIR_CAM.foxX * 100}%`;
  }
}

function drawFoliage(ctx, W, H, groundY, foreground) {
  // Deterministic pseudo-random bushes/grass based on position
  const seed = foreground ? 7919 : 1337;
  const count = foreground ? 18 : 12;
  const yOffset = foreground ? 0 : -H * 0.04;
  const alpha = foreground ? 0.9 : 0.5;
  const scale = foreground ? 1 : 0.7;

  ctx.fillStyle = `rgba(2,12,6,${alpha})`;

  for (let i = 0; i < count; i++) {
    const px = ((seed * (i + 1) * 5003) % W);
    const w  = (20 + ((seed * i * 1777) % 40)) * scale;
    const h  = (10 + ((seed * i * 2003) % 30)) * scale;

    ctx.beginPath();
    ctx.ellipse(px, groundY + yOffset, w, h, 0, Math.PI, Math.PI * 2);
    ctx.fill();
  }

  // Grass blades
  if (foreground) {
    ctx.strokeStyle = 'rgba(10,40,18,0.9)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 40; i++) {
      const bx = ((seed * (i + 3) * 3001) % W);
      const bh = 6 + ((seed * i * 1009) % 14);
      const lean = ((seed * i * 401) % 10) - 5;
      ctx.beginPath();
      ctx.moveTo(bx, groundY + 2);
      ctx.quadraticCurveTo(bx + lean, groundY - bh * 0.5, bx + lean * 1.5, groundY - bh);
      ctx.stroke();
    }
  }
}

function drawAnimal(ctx, W, H, groundY) {
  const f  = PIR_CAM.frame;
  const dir = PIR_CAM.foxDir;

  // Move animal
  PIR_CAM.foxX += dir * 0.0015;
  if (PIR_CAM.foxX > 0.85) {
    PIR_CAM.foxX = 0.85;
    PIR_CAM.foxDir = -1;
  } else if (PIR_CAM.foxX < 0.15) {
    PIR_CAM.foxX  = 0.15;
    PIR_CAM.foxDir = 1;
  }

  const cx = PIR_CAM.foxX * W;
  const cy = groundY - H * 0.08;

  ctx.save();
  ctx.translate(cx, cy);
  if (dir < 0) ctx.scale(-1, 1);

  // Bobbing animation
  const walk = Math.abs(Math.sin(f * 0.15)) * 6;
  const s = H * 0.12; // Base scale for animal

  // 1. Extreme Heat Glow (Aura)
  const glow = ctx.createRadialGradient(0, -walk, 0, 0, -walk, s * 2);
  glow.addColorStop(0, 'rgba(255, 255, 255, 0.4)');
  glow.addColorStop(0.3, 'rgba(100, 255, 150, 0.2)');
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, -walk, s * 2, 0, Math.PI * 2);
  ctx.fill();

  // 2. Core Body (Bright Neon Green)
  ctx.fillStyle = '#4ade80';
  ctx.shadowColor = '#4ade80';
  ctx.shadowBlur = 15;

  // Body
  ctx.beginPath();
  ctx.ellipse(0, -walk, s, s * 0.6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Head
  ctx.beginPath();
  ctx.arc(s * 0.8, -walk - s * 0.4, s * 0.4, 0, Math.PI * 2);
  ctx.fill();

  // Snout
  ctx.beginPath();
  ctx.ellipse(s * 1.1, -walk - s * 0.3, s * 0.25, s * 0.15, 0.2, 0, Math.PI * 2);
  ctx.fill();

  // Eye (Hot white spot)
  ctx.fillStyle = '#ffffff';
  ctx.shadowBlur = 5;
  ctx.beginPath();
  ctx.arc(s * 0.9, -walk - s * 0.45, s * 0.08, 0, Math.PI * 2);
  ctx.fill();

  // 3. Legs
  ctx.strokeStyle = '#22c55e';
  ctx.lineWidth = s * 0.25;
  ctx.lineCap = 'round';
  ctx.shadowBlur = 5;

  const legSwing = Math.sin(f * 0.15) * s * 0.4;
  
  // Front leg 1
  ctx.beginPath();
  ctx.moveTo(s * 0.4, -walk + s * 0.2);
  ctx.lineTo(s * 0.4 + legSwing, s * 0.8);
  ctx.stroke();

  // Back leg 1
  ctx.beginPath();
  ctx.moveTo(-s * 0.4, -walk + s * 0.2);
  ctx.lineTo(-s * 0.4 - legSwing, s * 0.8);
  ctx.stroke();

  ctx.restore();
}

// ── State Control ──────────────────────────────────────────
function pirCamSetActive(isActive) {
  if (PIR_CAM.active === isActive) return;
  PIR_CAM.active = isActive;

  const feed = PIR_CAM.feed;
  if (!feed) return;

  if (isActive) {
    feed.classList.add('pir-detecting');
    // Pick a random animal for this detection event
    const a = ANIMALS[_animalIdx % ANIMALS.length];
    PIR_CAM.currentAnimal = a;
    _animalIdx++;
    const tagEl = document.querySelector('.pir-target-tag');
    if (tagEl) tagEl.textContent = `${a.emoji} ${a.label} DETECTED`;
    // Randomize confidence
    const conf = 88 + Math.floor(Math.random() * 10);
    const confEl = document.querySelector('.pir-conf-badge');
    if (confEl) confEl.textContent = `CONF: ${conf}%`;
    // Randomize fox entry position
    PIR_CAM.foxX = Math.random() < 0.5 ? 0.12 : 0.78;
    PIR_CAM.foxDir = PIR_CAM.foxX < 0.5 ? 1 : -1;
  } else {
    feed.classList.remove('pir-detecting');
    // Clear canvas
    if (PIR_CAM.ctx && PIR_CAM.canvas) {
      PIR_CAM.ctx.clearRect(0, 0, PIR_CAM.canvas.width, PIR_CAM.canvas.height);
    }
  }
}

// Init on DOM ready (already fired, so call directly)
initPirCam();
