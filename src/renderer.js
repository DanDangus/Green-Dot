const dayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const elements = {
  days: document.getElementById('days'),
  start: document.getElementById('start-time'),
  end: document.getElementById('end-time'),
  enabled: document.getElementById('enabled-toggle'),
  openLogin: document.getElementById('open-login'),
  status: document.getElementById('status-pill'),
  robotNote: document.getElementById('robot-note')
};

let currentConfig = null;

function renderDays(days) {
  elements.days.innerHTML = '';
  dayLabels.forEach((label, idx) => {
    const btn = document.createElement('button');
    btn.className = 'day-btn' + (days.includes(idx) ? ' active' : '');
    btn.textContent = label;
    btn.addEventListener('click', () => {
      const nextDays = new Set(currentConfig.days);
      if (nextDays.has(idx)) {
        nextDays.delete(idx);
      } else {
        nextDays.add(idx);
      }
      const sorted = Array.from(nextDays).sort((a, b) => a - b);
      saveConfig({ days: sorted });
    });
    elements.days.appendChild(btn);
  });
}

function setStatus(within, enabled) {
  const text = !enabled ? 'Paused' : within ? 'Active Window' : 'Idle';
  elements.status.textContent = text;
  elements.status.classList.toggle('off', !within || !enabled);
}

function saveConfig(next) {
  window.api.saveConfig(next);
}

function loadState(state) {
  currentConfig = state.config;
  renderDays(currentConfig.days);
  elements.start.value = currentConfig.start;
  elements.end.value = currentConfig.end;
  elements.enabled.checked = currentConfig.enabled;
  elements.openLogin.checked = currentConfig.openAtLogin;
  setStatus(state.within, currentConfig.enabled);

  if (!state.jiggleAvailable) {
    elements.robotNote.textContent = 'Input jiggle is only available on macOS and Windows.';
  } else if (state.platform === 'darwin') {
    elements.robotNote.textContent = 'Grant Accessibility permission when prompted so the jiggle works.';
  } else if (state.platform === 'win32') {
    elements.robotNote.textContent = 'Windows may prompt for permission; some security tools can block synthetic input.';
  } else {
    elements.robotNote.textContent = 'Input jiggle support is unavailable on this platform.';
  }
}

function bindEvents() {
  elements.start.addEventListener('change', (e) => {
    saveConfig({ start: e.target.value });
  });
  elements.end.addEventListener('change', (e) => {
    saveConfig({ end: e.target.value });
  });
  elements.enabled.addEventListener('change', (e) => {
    saveConfig({ enabled: e.target.checked });
  });
  elements.openLogin.addEventListener('change', (e) => {
    saveConfig({ openAtLogin: e.target.checked });
  });
}

window.api.onState(loadState);
window.api.getState().then(loadState);

bindEvents();
