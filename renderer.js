// App State
let currentStatus = 'out'; // 'out' | 'working' | 'lunch'
let selectedPunchType = 'entrada'; // 'entrada' | 'saida_almoco' | 'retorno_almoco' | 'saida'
let records = [];
let alarms = [];
let lastTriggeredMinute = '';
let snoozeAlarms = []; // temporary one-time alarms
let editingRecordId = null; // Stores record ID currently being edited

// New State items
let appConfig = { name: 'Ponto Inteligente', seniorUrl: '', dailyGoalHours: 8, alarmFullscreen: true };
let tempAlarms = [];
let suppressedFixedAlarms = [];

// DOM Elements
const appTitleHeaderEl = document.getElementById('app-title-header');
const clockEl = document.getElementById('live-clock');
const dateEl = document.getElementById('live-date');
const statusBadgeEl = document.getElementById('status-badge');
const workTimerEl = document.getElementById('work-timer');
const timerCountEl = document.getElementById('timer-count');
const btnRegisterEl = document.getElementById('btn-register');
const btnTextEl = document.getElementById('btn-text');
const alarmTimeInputEl = document.getElementById('alarm-time');
const btnAddAlarmEl = document.getElementById('btn-add-alarm');
const alarmListEl = document.getElementById('alarm-list');
const historyListEl = document.getElementById('history-list');
const totalHoursEl = document.getElementById('total-hours');
const progressBarFillEl = document.getElementById('progress-bar-fill');

// Optional user-configured time tracking system URL. The app only opens this URL.
const POINT_SYSTEM_URL_DEFAULT = '';
const btnOpenSeniorEl = document.getElementById('btn-open-senior');

// Settings Elements
const btnSettingsEl = document.getElementById('btn-settings');
const settingsModalEl = document.getElementById('settings-modal');
const btnSettingsSaveEl = document.getElementById('btn-settings-save');
const btnSettingsCloseEl = document.getElementById('btn-settings-close');
const btnCfgAddAlarmEl = document.getElementById('btn-cfg-add-alarm');

const chkAlwaysOnTopEl = document.getElementById('chk-always-on-top');
const chkSoundEl = document.getElementById('chk-sound');
const chkAutoOpenEl = document.getElementById('chk-auto-open');
const chkFullscreenAlarmEl = document.getElementById('chk-fullscreen-alarm');
const chkStartOnLoginEl = document.getElementById('chk-start-on-login');
const chkShowTrayEl = document.getElementById('chk-show-tray');

// History CRUD Elements
const historyDateSelectEl = document.getElementById('history-date-select');
const btnOpenManualPunchEl = document.getElementById('btn-open-manual-punch');

// Modal Elements
const alarmModalEl = document.getElementById('alarm-modal');
const modalTimeDisplayEl = document.getElementById('modal-time-display');
const btnModalRegisterEl = document.getElementById('btn-modal-register');
const btnModalSnoozeEl = document.getElementById('btn-modal-snooze');
const btnModalDismissEl = document.getElementById('btn-modal-dismiss');

// Manual Punch Modal Elements
const manualPunchModalEl = document.getElementById('manual-punch-modal');
const manualModalTitleEl = document.getElementById('manual-modal-title');
const manualPunchTypeEl = document.getElementById('manual-punch-type');
const manualPunchDateEl = document.getElementById('manual-punch-date');
const manualPunchTimeEl = document.getElementById('manual-punch-time');
const btnManualSaveEl = document.getElementById('btn-manual-save');
const btnManualCancelEl = document.getElementById('btn-manual-cancel');

// Journey Planner DOM Elements
const journeyPlannerModalEl = document.getElementById('journey-planner-modal');
const journeyRegisteredListEl = document.getElementById('journey-registered-list');
const journeySuggestedTbodyEl = document.getElementById('journey-suggested-tbody');
const journeyTotalDisplayEl = document.getElementById('journey-total-display');
const btnJourneyConfirmEl = document.getElementById('btn-journey-confirm');
const btnJourneyCancelEl = document.getElementById('btn-journey-cancel');

// Missed Alarm Banner DOM Elements
const missedAlarmBannerEl = document.getElementById('missed-alarm-banner');
const missedAlarmTextEl = document.getElementById('missed-alarm-text');
const btnBannerManualEl = document.getElementById('btn-banner-manual');
const btnBannerDismissEl = document.getElementById('btn-banner-dismiss');

// Audio Context Helper
let audioCtx = null;

function parseStoredJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (error) {
    console.error(`Invalid local storage value for ${key}:`, error);
    localStorage.removeItem(key);
    return fallback;
  }
}

function isValidHttpUrl(value) {
  if (!value) return false;

  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch (error) {
    return false;
  }
}

function openConfiguredPointSystem() {
  const url = (appConfig.seniorUrl || POINT_SYSTEM_URL_DEFAULT).trim();

  if (!isValidHttpUrl(url)) {
    alert('Configure uma URL válida do sistema de ponto antes de abrir.');
    openSettings();
    return false;
  }

  if (window.electronAPI) {
    window.electronAPI.openExternal(url);
    return true;
  }

  return false;
}

// Initialize Application
async function init() {
  // Sync configuration with Electron Main
  let config = { showTray: true, openAtLogin: false };
  if (window.electronAPI) {
    try {
      config = await window.electronAPI.getConfig();
    } catch (e) {
      console.error('Failed to load electron config:', e);
    }
  }

  // Apply to settings checkboxes
  if (chkStartOnLoginEl) chkStartOnLoginEl.checked = config.openAtLogin;
  if (chkShowTrayEl) chkShowTrayEl.checked = config.showTray;

  // Set initial history date to today
  if (historyDateSelectEl) historyDateSelectEl.value = getTodayString();

  loadData();
  setupEventListeners();
  updateClock();
  renderAlarms();
  renderHistory();
  
  // Set initial suggested punch type and badge
  const suggested = getSmartSuggestion();
  setSelectedPunchType(suggested);
  updateBadgeState();
  
  // Expose IPC tray open settings listener
  if (window.electronAPI && window.electronAPI.onOpenSettings) {
    window.electronAPI.onOpenSettings(() => {
      openSettings();
    });
  }

  // Check missed alarms on startup
  checkMissedAlarms();
  
  // Set up clock tick
  setInterval(updateClock, 1000);
  
  // Apply initial Electron settings
  if (window.electronAPI && chkAlwaysOnTopEl) {
    window.electronAPI.setAlwaysOnTop(chkAlwaysOnTopEl.checked);
  }
}

// Apply light/dark/system theme to body class
function applyTheme(theme) {
  document.body.classList.remove('light-theme', 'system-theme');
  if (theme === 'light') {
    document.body.classList.add('light-theme');
  } else if (theme === 'system') {
    document.body.classList.add('system-theme');
  }
}

// Load configurations and logs from LocalStorage
function loadData() {
  const todayStr = getTodayString();
  const targetDateStr = historyDateSelectEl ? historyDateSelectEl.value : todayStr;
  
  // Load status
  currentStatus = localStorage.getItem('ponto_status') || 'out';
  
  // Load records (filter by target date)
  const storedRecords = parseStoredJson('ponto_records', []);
  records = storedRecords.filter(r => r.date === targetDateStr);
  
  // If target date is today and records are empty but status is not 'out', reset status
  if (targetDateStr === todayStr && records.length === 0 && currentStatus !== 'out') {
    currentStatus = 'out';
    localStorage.setItem('ponto_status', 'out');
  }

  // Load alarms
  const storedAlarms = localStorage.getItem('ponto_alarms');
  if (storedAlarms) {
    alarms = parseStoredJson('ponto_alarms', []);
  } else {
    // Default alarms
    alarms = ['09:00', '12:00', '13:00', '18:00'];
    saveAlarms();
  }

  // Load App Config
  const storedConfig = parseStoredJson('settings_app_config', null);
  if (storedConfig) {
    appConfig = {
      name: 'Ponto Inteligente',
      seniorUrl: POINT_SYSTEM_URL_DEFAULT,
      dailyGoalHours: 8,
      theme: 'dark',
      alarmFullscreen: true,
      ...storedConfig
    };
  } else {
    appConfig = {
      name: 'Ponto Inteligente',
      seniorUrl: POINT_SYSTEM_URL_DEFAULT,
      dailyGoalHours: 8,
      theme: 'dark',
      alarmFullscreen: true
    };
    localStorage.setItem('settings_app_config', JSON.stringify(appConfig));
  }

  // Apply visual theme
  applyTheme(appConfig.theme || 'dark');

  // Apply name to title bar
  if (appTitleHeaderEl) {
    appTitleHeaderEl.textContent = appConfig.name;
  }

  // Load Temporary Alarms (daily specific)
  const tempAlarmsKey = `ponto_temp_alarms_${todayStr}`;
  tempAlarms = parseStoredJson(tempAlarmsKey, []);

  // Load Suppressed Fixed Alarms (daily specific)
  const suppressedKey = `ponto_suppressed_${todayStr}`;
  suppressedFixedAlarms = parseStoredJson(suppressedKey, []);

  // LocalStorage cleanup of expired temp/suppressed keys from other days
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && ((key.startsWith('ponto_temp_alarms_') && key !== tempAlarmsKey) ||
                (key.startsWith('ponto_suppressed_') && key !== suppressedKey))) {
      localStorage.removeItem(key);
      i--; // adjust index since we removed a key
    }
  }

  // Load Settings
  if (chkAlwaysOnTopEl) chkAlwaysOnTopEl.checked = localStorage.getItem('settings_always_on_top') === 'true';
  if (chkSoundEl) chkSoundEl.checked = (localStorage.getItem('settings_sound') !== 'false'); // Default to true
  if (chkAutoOpenEl) chkAutoOpenEl.checked = localStorage.getItem('settings_auto_open') === 'true';
  if (chkFullscreenAlarmEl) chkFullscreenAlarmEl.checked = appConfig.alarmFullscreen !== false;
}

function getAppCurrentDate() {
  return new Date();
}

function getAppCurrentTimeMs() {
  return getAppCurrentDate().getTime();
}

// Get YYYY-MM-DD string representing today
function getTodayString() {
  const d = getAppCurrentDate();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Save Alarms list
function saveAlarms() {
  localStorage.setItem('ponto_alarms', JSON.stringify(alarms));
}

// Save Current State
function saveState() {
  localStorage.setItem('ponto_status', currentStatus);
  const targetDateStr = historyDateSelectEl ? historyDateSelectEl.value : getTodayString();
  
  // Get all historic records from other days
  const storedRecords = parseStoredJson('ponto_records', []);
  const recordsOtherDays = storedRecords.filter(r => r.date !== targetDateStr);
  
  // Merge and save
  const allRecords = [...recordsOtherDays, ...records];
  localStorage.setItem('ponto_records', JSON.stringify(allRecords));
}

// Setup event listeners
function setupEventListeners() {
  btnRegisterEl.addEventListener('click', registerPunch);
  
  btnAddAlarmEl.addEventListener('click', addAlarm);
  alarmTimeInputEl.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') addAlarm();
  });

  // Settings
  chkAlwaysOnTopEl.addEventListener('change', (e) => {
    const checked = e.target.checked;
    localStorage.setItem('settings_always_on_top', checked);
    if (window.electronAPI) {
      window.electronAPI.setAlwaysOnTop(checked);
    }
  });

  chkSoundEl.addEventListener('change', (e) => {
    localStorage.setItem('settings_sound', e.target.checked);
  });

  chkAutoOpenEl.addEventListener('change', (e) => {
    localStorage.setItem('settings_auto_open', e.target.checked);
  });

  if (chkFullscreenAlarmEl) {
    chkFullscreenAlarmEl.addEventListener('change', (e) => {
      appConfig.alarmFullscreen = e.target.checked;
      localStorage.setItem('settings_app_config', JSON.stringify(appConfig));
    });
  }

  const saveElectronConfig = () => {
    if (window.electronAPI) {
      window.electronAPI.updateConfig({
        openAtLogin: chkStartOnLoginEl.checked,
        showTray: chkShowTrayEl.checked
      });
    }
  };

  chkStartOnLoginEl.addEventListener('change', saveElectronConfig);
  chkShowTrayEl.addEventListener('change', saveElectronConfig);

  btnOpenSeniorEl.addEventListener('click', () => {
    openConfiguredPointSystem();
  });

  // Settings Panel Button triggers
  if (btnSettingsEl) btnSettingsEl.addEventListener('click', openSettings);
  if (btnSettingsCloseEl) btnSettingsCloseEl.addEventListener('click', closeSettings);
  if (btnSettingsSaveEl) btnSettingsSaveEl.addEventListener('click', saveSettings);
  if (btnCfgAddAlarmEl) btnCfgAddAlarmEl.addEventListener('click', addFixedAlarm);
  
  const cfgAlarmTimeEl = document.getElementById('cfg-alarm-time');
  if (cfgAlarmTimeEl) {
    cfgAlarmTimeEl.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') addFixedAlarm();
    });
  }

  // Journey Planner Button triggers
  if (btnJourneyConfirmEl) btnJourneyConfirmEl.addEventListener('click', confirmJourneyPlan);
  if (btnJourneyCancelEl) btnJourneyCancelEl.addEventListener('click', closeJourneyPlanner);

  // Missed Alarm Banner Button triggers
  if (btnBannerManualEl) btnBannerManualEl.addEventListener('click', handleBannerManualClick);
  if (btnBannerDismissEl) btnBannerDismissEl.addEventListener('click', dismissMissedAlarmBanner);

  // Punch Type tabs click listeners
  const tabs = document.querySelectorAll('.tab-item');
  tabs.forEach(tab => {
    tab.addEventListener('click', (e) => {
      const type = e.currentTarget.getAttribute('data-type');
      setSelectedPunchType(type);
    });
  });

  // Date selection listener
  historyDateSelectEl.addEventListener('change', loadRecordsForDate);

  // Manual Punch Modal trigger listeners
  btnOpenManualPunchEl.addEventListener('click', openAddManualPunchModal);
  btnManualCancelEl.addEventListener('click', closeManualPunchModal);
  btnManualSaveEl.addEventListener('click', saveManualPunch);

  // Modal Actions
  btnModalRegisterEl.addEventListener('click', () => {
    closeAlarmModal();
    registerPunch();
  });

  btnModalSnoozeEl.addEventListener('click', () => {
    snoozeAlarm();
  });

  btnModalDismissEl.addEventListener('click', () => {
    closeAlarmModal();
  });

}

// Update Clock, Date, Check Alarms, and Session Timer
function updateClock() {
  const now = getAppCurrentDate();
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const seconds = String(now.getSeconds()).padStart(2, '0');
  
  clockEl.textContent = `${hours}:${minutes}:${seconds}`;

  // Update date
  const options = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' };
  dateEl.textContent = now.toLocaleDateString('pt-BR', options);

  // Update current session timer
  updateSessionTimer();

  // Check Alarms on every second (throttling safe)
  const currentTimeStr = `${hours}:${minutes}`;
  checkAlarmTrigger(currentTimeStr);
}

// Check if current HH:MM matches any alarms
function checkAlarmTrigger(timeStr) {
  if (lastTriggeredMinute === timeStr) return;

  // 1. Check snooze alarms
  const snoozeIndex = snoozeAlarms.indexOf(timeStr);
  const isSnoozeAlarm = snoozeIndex !== -1;

  if (isSnoozeAlarm) {
    lastTriggeredMinute = timeStr;
    snoozeAlarms.splice(snoozeIndex, 1);
    triggerAlarmAlert(timeStr);
    return;
  }

  // 2. Check temporary alarms (take precedence)
  const hasTempAlarm = tempAlarms.some(a => a.time === timeStr);
  if (hasTempAlarm) {
    lastTriggeredMinute = timeStr;
    triggerAlarmAlert(timeStr);
    return;
  }

  // 3. Check fixed alarms, unless they are suppressed today
  const isFixedAlarm = alarms.includes(timeStr);
  const isSuppressed = suppressedFixedAlarms.includes(timeStr);

  if (isFixedAlarm && !isSuppressed) {
    lastTriggeredMinute = timeStr;
    triggerAlarmAlert(timeStr);
  }
}

// Trigger Alarm overlay, play chime, and IPC pop-up window
function triggerAlarmAlert(timeStr) {
  modalTimeDisplayEl.textContent = timeStr;
  alarmModalEl.classList.remove('hidden');
  
  // Play synthesized alert sound
  if (chkSoundEl.checked) {
    playChime();
  }

  // Bring alarm to front. Fullscreen is configurable and enabled by default.
  if (window.electronAPI) {
    if (appConfig.alarmFullscreen !== false) {
      window.electronAPI.setAlarmMode(true);
    } else {
      window.electronAPI.triggerAlarm();
    }
  }
}

function closeAlarmModal() {
  alarmModalEl.classList.add('hidden');
  
  // Restore normal window size and always-on-top settings
  if (window.electronAPI) {
    window.electronAPI.setAlarmMode(false);
    window.electronAPI.setAlwaysOnTop(chkAlwaysOnTopEl.checked);
  }
}

// Add 5 min snooze alarm
function snoozeAlarm() {
  closeAlarmModal();
  
  const now = getAppCurrentDate();
  now.setMinutes(now.getMinutes() + 5);
  
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  const snoozeTimeStr = `${h}:${m}`;
  
  snoozeAlarms.push(snoozeTimeStr);
  
  // Visual desktop notification
  if ('Notification' in window) {
    if (Notification.permission === 'granted') {
      new Notification('Soneca Ativada', {
        body: `Te lembraremos novamente às ${snoozeTimeStr}.`
      });
    } else if (Notification.permission === 'default') {
      Notification.requestPermission().then((permission) => {
        if (permission === 'granted') {
          new Notification('Soneca Ativada', {
            body: `Te lembraremos novamente às ${snoozeTimeStr}.`
          });
        }
      });
    }
  }
}

// Synthesize a beautiful double-chime sound using Web Audio API
function playChime() {
  try {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }

    const playTone = (freq, startTime, duration) => {
      const osc = audioCtx.createOscillator();
      const gainNode = audioCtx.createGain();

      osc.connect(gainNode);
      gainNode.connect(audioCtx.destination);

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, startTime);
      
      gainNode.gain.setValueAtTime(0, startTime);
      gainNode.gain.linearRampToValueAtTime(0.2, startTime + 0.05);
      gainNode.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

      osc.start(startTime);
      osc.stop(startTime + duration);
    };

    const t = audioCtx.currentTime;
    // Elegant dual chime: E5 followed by A5
    playTone(659.25, t, 0.8);      // E5
    playTone(880.00, t + 0.15, 1.2); // A5
  } catch (err) {
    console.error('Error generating audio chime:', err);
  }
}

// Register Clock In/Out Point
function registerPunch() {
  const now = getAppCurrentDate();
  const timestamp = now.getTime();
  const timeStr = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
  
  let type = selectedPunchType;
  let label = 'Entrada';
  let nextStatus = 'working';

  // Determine transition based on the manually selected punch type
  switch (type) {
    case 'entrada':
      label = 'Entrada';
      nextStatus = 'working';
      break;
    case 'saida_almoco':
      label = 'Saída Almoço';
      nextStatus = 'lunch';
      break;
    case 'retorno_almoco':
      label = 'Retorno Almoço';
      nextStatus = 'working';
      break;
    case 'saida':
      label = 'Saída Final';
      nextStatus = 'out';
      break;
  }

  const record = {
    id: 'rec_' + Math.random().toString(36).substr(2, 9),
    date: getTodayString(),
    timestamp: timestamp,
    time: timeStr,
    type: type,
    label: label
  };

  records.push(record);
  currentStatus = nextStatus;
  
  saveState();
  
  // Update badge status based on the new current status
  updateBadgeState();
  
  // Suggest and auto-select the next logical punch type
  const nextSuggested = getSmartSuggestion();
  setSelectedPunchType(nextSuggested);
  
  renderHistory();
  
  // Play subtle feedback chime
  if (chkSoundEl.checked) {
    playShortBeep();
  }

  // Optionally open the user-configured point system URL.
  if (chkAutoOpenEl.checked && window.electronAPI) {
    openConfiguredPointSystem();
  }

  // Check if punch is outside standard alarm times and trigger suggestions
  checkSmartSuggestion(type, timeStr);
}

// Short synthesized click confirmation sound
function playShortBeep() {
  try {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    
    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();
    
    osc.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(523.25, audioCtx.currentTime); // C5
    osc.frequency.exponentialRampToValueAtTime(1046.50, audioCtx.currentTime + 0.1);
    
    gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.15);
    
    osc.start();
    osc.stop(audioCtx.currentTime + 0.15);
  } catch (e) {}
}

// Get suggested next punch type based on current logs
function getSmartSuggestion() {
  if (currentStatus === 'out') {
    return 'entrada';
  } else if (currentStatus === 'working') {
    const hasLunchOut = records.some(r => r.type === 'saida_almoco');
    return hasLunchOut ? 'saida' : 'saida_almoco';
  } else if (currentStatus === 'lunch') {
    return 'retorno_almoco';
  }
  return 'entrada';
}

// Select a specific punch type and update active styling
function setSelectedPunchType(type) {
  selectedPunchType = type;
  
  // Sync tabs in UI
  const tabs = document.querySelectorAll('.tab-item');
  tabs.forEach(tab => {
    if (tab.getAttribute('data-type') === type) {
      tab.classList.add('active');
    } else {
      tab.classList.remove('active');
    }
  });

  // Reset button custom classes
  btnRegisterEl.classList.remove('btn-success', 'btn-warning');

  // Update button text and class
  switch (type) {
    case 'entrada':
      btnTextEl.textContent = 'Registrar Entrada';
      break;
    case 'saida_almoco':
      btnTextEl.textContent = 'Iniciar Almoço';
      btnRegisterEl.classList.add('btn-warning');
      break;
    case 'retorno_almoco':
      btnTextEl.textContent = 'Retornar do Almoço';
      break;
    case 'saida':
      btnTextEl.textContent = 'Registrar Saída';
      btnRegisterEl.classList.add('btn-success');
      break;
  }
}

// Update upper status badge
function updateBadgeState() {
  if (currentStatus === 'out') {
    statusBadgeEl.textContent = 'Fora de Serviço';
    statusBadgeEl.className = 'status-badge status-out';
  } else if (currentStatus === 'working') {
    statusBadgeEl.textContent = 'Trabalhando';
    statusBadgeEl.className = 'status-badge status-working';
  } else if (currentStatus === 'lunch') {
    statusBadgeEl.textContent = 'Em Intervalo';
    statusBadgeEl.className = 'status-badge status-lunch';
  }
}

// Calculate total active milliseconds worked today
function calculateWorkedTimeToday() {
  let totalMs = 0;
  
  // Sort records by timestamp
  const sorted = [...records].sort((a, b) => a.timestamp - b.timestamp);
  
  let activeStart = null;
  
  for (const rec of sorted) {
    if (rec.type === 'entrada' || rec.type === 'retorno_almoco') {
      activeStart = rec.timestamp;
    } else if (rec.type === 'saida_almoco' || rec.type === 'saida') {
      if (activeStart !== null) {
        totalMs += rec.timestamp - activeStart;
        activeStart = null;
      }
    }
  }
  
  // If active and currently working, add time elapsed until now
  if (activeStart !== null && currentStatus === 'working') {
    totalMs += getAppCurrentTimeMs() - activeStart;
  }
  
  return totalMs;
}

// Format duration to HH:MM:SS
function formatDuration(ms) {
  const totalSecs = Math.floor(ms / 1000);
  const h = String(Math.floor(totalSecs / 3600)).padStart(2, '0');
  const m = String(Math.floor((totalSecs % 3600) / 60)).padStart(2, '0');
  const s = String(totalSecs % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

// Live update session timer and total hours
function updateSessionTimer() {
  const workedMs = calculateWorkedTimeToday();
  
  if (currentStatus === 'working') {
    workTimerEl.classList.remove('hidden');
    timerCountEl.textContent = formatDuration(workedMs);
  } else {
    workTimerEl.classList.add('hidden');
  }

  // Update total progress bar (daily goal hours target)
  const targetMs = (appConfig.dailyGoalHours || 8) * 60 * 60 * 1000;
  const progressPercent = Math.min((workedMs / targetMs) * 100, 100);
  progressBarFillEl.style.width = `${progressPercent}%`;

  // Format Total display (HHh MMm)
  const totalSecs = Math.floor(workedMs / 1000);
  const h = Math.floor(totalSecs / 3600);
  const m = Math.floor((totalSecs % 3600) / 60);
  totalHoursEl.textContent = `Total: ${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m`;
  
  // Change color of total hours text when daily goal is reached
  if (workedMs >= targetMs) {
    totalHoursEl.style.color = 'var(--success-color)';
  } else {
    totalHoursEl.style.color = '';
  }
}

// Render Alarms List
function renderAlarms() {
  if (!alarmListEl) return;
  alarmListEl.innerHTML = '';

  // Get all unique times to display
  const allAlarmTimes = new Set();
  alarms.forEach(t => allAlarmTimes.add(t));
  tempAlarms.forEach(a => allAlarmTimes.add(a.time));

  const sortedTimes = Array.from(allAlarmTimes).sort();

  if (sortedTimes.length === 0) {
    alarmListEl.innerHTML = '<div style="font-size:11px;color:var(--text-secondary);">Sem lembretes configurados.</div>';
    return;
  }

  sortedTimes.forEach(time => {
    const isFixed = alarms.includes(time);
    const isTemp = tempAlarms.some(a => a.time === time);
    const isSuppressed = suppressedFixedAlarms.includes(time);

    const pill = document.createElement('div');
    
    if (isTemp) {
      pill.className = 'alarm-pill alarm-pill-temp';
      pill.innerHTML = `
        <span>${time}</span>
        <button class="btn-delete-alarm" data-time="${time}" data-type="temp" title="Excluir lembrete temporário">×</button>
      `;
    } else if (isSuppressed) {
      pill.className = 'alarm-pill suppressed';
      pill.innerHTML = `
        <span>${time}</span>
        <button class="btn-delete-alarm" data-time="${time}" data-type="suppressed" title="Reativar lembrete fixo para hoje" style="font-size: 14px; font-weight: bold; color: var(--success-color);">＋</button>
      `;
    } else {
      pill.className = 'alarm-pill';
      pill.innerHTML = `
        <span>${time}</span>
        <button class="btn-delete-alarm" data-time="${time}" data-type="fixed" title="Suprimir lembrete para hoje">×</button>
      `;
    }

    pill.querySelector('.btn-delete-alarm').addEventListener('click', (e) => {
      const timeVal = e.currentTarget.getAttribute('data-time');
      const typeVal = e.currentTarget.getAttribute('data-type');
      
      if (typeVal === 'temp') {
        // Delete temporary alarm
        tempAlarms = tempAlarms.filter(a => a.time !== timeVal);
        const todayStr = getTodayString();
        localStorage.setItem(`ponto_temp_alarms_${todayStr}`, JSON.stringify(tempAlarms));
      } else if (typeVal === 'suppressed') {
        // Unsuppress fixed alarm
        suppressedFixedAlarms = suppressedFixedAlarms.filter(t => t !== timeVal);
        const todayStr = getTodayString();
        localStorage.setItem(`ponto_suppressed_${todayStr}`, JSON.stringify(suppressedFixedAlarms));
      } else {
        // Suppress fixed alarm for today
        if (confirm(`Deseja desativar o lembrete de ${timeVal} apenas para hoje?`)) {
          suppressedFixedAlarms.push(timeVal);
          const todayStr = getTodayString();
          localStorage.setItem(`ponto_suppressed_${todayStr}`, JSON.stringify(suppressedFixedAlarms));
        }
      }
      renderAlarms();
    });

    alarmListEl.appendChild(pill);
  });
}

// Add new alarm from inputs
function addAlarm() {
  const val = alarmTimeInputEl.value;
  if (!val) return;

  if (alarms.includes(val)) {
    alert('Este alarme já existe!');
    return;
  }

  alarms.push(val);
  saveAlarms();
  renderAlarms();
  alarmTimeInputEl.value = '';
}

// Delete alarm
function deleteAlarm(time) {
  alarms = alarms.filter(a => a !== time);
  saveAlarms();
  renderAlarms();
}

// Render Today's Log History
function renderHistory() {
  historyListEl.innerHTML = '';
  
  const sorted = [...records].sort((a, b) => a.timestamp - b.timestamp);
  
  if (sorted.length === 0) {
    historyListEl.innerHTML = '<div class="no-records">Nenhum ponto registrado para esta data.</div>';
    return;
  }

  sorted.forEach(rec => {
    const item = document.createElement('div');
    item.className = 'history-item';
    
    // Custom label colors for type
    let colorClass = '';
    if (rec.type === 'entrada') colorClass = 'color: var(--success-color)';
    else if (rec.type === 'saida_almoco' || rec.type === 'saida') colorClass = 'color: var(--danger-color)';
    else colorClass = 'color: var(--accent-color)';

    item.innerHTML = `
      <div class="history-item-content">
        <span class="history-label" style="${colorClass}">${rec.label}</span>
        <span class="history-time">${rec.time}</span>
      </div>
      <div class="history-item-actions">
        <button class="btn-history-action btn-edit" title="Editar">✏️</button>
        <button class="btn-history-action btn-delete" title="Excluir">🗑️</button>
      </div>
    `;
    
    // Bind click actions to buttons
    item.querySelector('.btn-edit').addEventListener('click', () => {
      openEditManualPunchModal(rec);
    });
    
    item.querySelector('.btn-delete').addEventListener('click', () => {
      deletePunchRecord(rec.id);
    });
    
    historyListEl.appendChild(item);
  });
}

// Reload records and state calculations for the selected date
function loadRecordsForDate() {
  loadData();
  renderHistory();
  updateSessionTimer();
}

// Open modal for manual point insertion
function openAddManualPunchModal() {
  editingRecordId = null;
  manualModalTitleEl.textContent = 'Adicionar Ponto';
  
  // Set default values based on selection
  manualPunchDateEl.value = historyDateSelectEl.value;
  
  // Default to current HH:MM
  const now = getAppCurrentDate();
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  manualPunchTimeEl.value = `${h}:${m}`;
  
  // Suggest next punch type
  manualPunchTypeEl.value = getSmartSuggestion();
  
  manualPunchModalEl.classList.remove('hidden');
}

// Open modal to edit existing record
function openEditManualPunchModal(rec) {
  editingRecordId = rec.id;
  manualModalTitleEl.textContent = 'Editar Ponto';
  
  manualPunchTypeEl.value = rec.type;
  manualPunchDateEl.value = rec.date;
  manualPunchTimeEl.value = rec.time;
  
  manualPunchModalEl.classList.remove('hidden');
}

// Hide manual punch modal
function closeManualPunchModal() {
  manualPunchModalEl.classList.add('hidden');
  editingRecordId = null;
}

// Create or update a manual punch record
function saveManualPunch() {
  const type = manualPunchTypeEl.value;
  const date = manualPunchDateEl.value;
  const time = manualPunchTimeEl.value;
  
  if (!date || !time || !type) {
    alert('Por favor, preencha todos os campos!');
    return;
  }
  
  // Calculate timestamp
  const dateParts = date.split('-');
  const timeParts = time.split(':');
  const timestamp = new Date(
    parseInt(dateParts[0]),
    parseInt(dateParts[1]) - 1,
    parseInt(dateParts[2]),
    parseInt(timeParts[0]),
    parseInt(timeParts[1])
  ).getTime();
  
  let label = 'Entrada';
  switch (type) {
    case 'entrada': label = 'Entrada'; break;
    case 'saida_almoco': label = 'Saída Almoço'; break;
    case 'retorno_almoco': label = 'Retorno Almoço'; break;
    case 'saida': label = 'Saída Final'; break;
  }
  
  // Get all historic records
  const allRecords = parseStoredJson('ponto_records', []);
  
  if (editingRecordId) {
    // Edit existing record
    const recordIndex = allRecords.findIndex(r => r.id === editingRecordId);
    if (recordIndex !== -1) {
      allRecords[recordIndex].type = type;
      allRecords[recordIndex].date = date;
      allRecords[recordIndex].time = time;
      allRecords[recordIndex].timestamp = timestamp;
      allRecords[recordIndex].label = label;
    }
  } else {
    // Add new record
    const newRecord = {
      id: 'rec_' + Math.random().toString(36).substr(2, 9),
      date: date,
      time: time,
      timestamp: timestamp,
      type: type,
      label: label
    };
    allRecords.push(newRecord);
  }
  
  // Save merged records list
  localStorage.setItem('ponto_records', JSON.stringify(allRecords));
  
  // If we modified today's records, adjust app status accordingly
  if (date === getTodayString()) {
    // Determine status based on today's logs
    const todayRecords = allRecords.filter(r => r.date === date).sort((a, b) => a.timestamp - b.timestamp);
    if (todayRecords.length === 0) {
      currentStatus = 'out';
    } else {
      const last = todayRecords[todayRecords.length - 1];
      if (last.type === 'entrada' || last.type === 'retorno_almoco') {
        currentStatus = 'working';
      } else if (last.type === 'saida_almoco') {
        currentStatus = 'lunch';
      } else {
        currentStatus = 'out';
      }
    }
    localStorage.setItem('ponto_status', currentStatus);
    updateBadgeState();
    
    const nextSuggested = getSmartSuggestion();
    setSelectedPunchType(nextSuggested);
  }
  
  closeManualPunchModal();
  loadRecordsForDate();
}

// Delete record by id
function deletePunchRecord(id) {
  if (confirm('Tem certeza de que deseja excluir esta marcação?')) {
    const allRecords = parseStoredJson('ponto_records', []);
    const filtered = allRecords.filter(r => r.id !== id);
    localStorage.setItem('ponto_records', JSON.stringify(filtered));
    
    const selectedDate = historyDateSelectEl.value;
    // If deleted from today's records, update status badge
    if (selectedDate === getTodayString()) {
      const todayRecords = filtered.filter(r => r.date === selectedDate).sort((a, b) => a.timestamp - b.timestamp);
      if (todayRecords.length === 0) {
        currentStatus = 'out';
      } else {
        const last = todayRecords[todayRecords.length - 1];
        if (last.type === 'entrada' || last.type === 'retorno_almoco') {
          currentStatus = 'working';
        } else if (last.type === 'saida_almoco') {
          currentStatus = 'lunch';
        } else {
          currentStatus = 'out';
        }
      }
      localStorage.setItem('ponto_status', currentStatus);
      updateBadgeState();
      
      const nextSuggested = getSmartSuggestion();
      setSelectedPunchType(nextSuggested);
    }
    
    loadRecordsForDate();
  }
}

// Reset history (exported globally to trigger if custom reset button is pressed)
window.resetTodayPunch = function() {
  const selectedDate = historyDateSelectEl.value;
  const dateFormatted = selectedDate.split('-').reverse().join('/');
  
  if (confirm(`Tem certeza de que deseja limpar os registros de ponto de ${dateFormatted} e reiniciar o estado?`)) {
    const allRecords = parseStoredJson('ponto_records', []);
    const filtered = allRecords.filter(r => r.date !== selectedDate);
    localStorage.setItem('ponto_records', JSON.stringify(filtered));
    
    if (selectedDate === getTodayString()) {
      currentStatus = 'out';
      localStorage.setItem('ponto_status', 'out');
      updateBadgeState();
      setSelectedPunchType('entrada');
    }
    
    records = [];
    snoozeAlarms = [];
    lastTriggeredMinute = '';
    
    loadRecordsForDate();
  }
};

// Time parsing helper (HH:MM to minutes)
function parseTimeToMinutes(timeStr) {
  if (!timeStr) return 0;
  const [h, m] = timeStr.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

// Time formatting helper (minutes to HH:MM)
function formatMinutesToTime(totalMinutes) {
  const h = String(Math.floor(totalMinutes / 60) % 24).padStart(2, '0');
  const m = String(Math.floor(totalMinutes % 60)).padStart(2, '0');
  return `${h}:${m}`;
}

// Calculate Suggested Punches for the Journey Planner
function calculateSuggestedPunches() {
  const todayStr = getTodayString();
  const todayRecords = [...records].filter(r => r.date === todayStr).sort((a, b) => a.timestamp - b.timestamp);
  
  const hasEntrada = todayRecords.some(r => r.type === 'entrada');
  const hasSaidaAlmoco = todayRecords.some(r => r.type === 'saida_almoco');
  const hasRetornoAlmoco = todayRecords.some(r => r.type === 'retorno_almoco');
  const hasSaida = todayRecords.some(r => r.type === 'saida');

  const suggestions = [];
  
  // Find first fixed alarm as a fallback for Entrada
  let fallbackEntradaTime = '09:00';
  if (alarms.length > 0) {
    const sortedAlarms = [...alarms].sort();
    fallbackEntradaTime = sortedAlarms[0];
  }

  let entradaTime = fallbackEntradaTime;
  if (hasEntrada) {
    entradaTime = todayRecords.find(r => r.type === 'entrada').time;
  } else {
    // Suggest Entrada retroactively
    suggestions.push({
      type: 'entrada',
      label: 'Entrada',
      suggestedTime: fallbackEntradaTime,
      isRetroactive: true
    });
  }

  let saidaAlmocoTime = '';
  if (hasSaidaAlmoco) {
    saidaAlmocoTime = todayRecords.find(r => r.type === 'saida_almoco').time;
  } else {
    // Suggest Saída Almoço relative to Entrada (+3 hours)
    const entradaMins = parseTimeToMinutes(entradaTime);
    saidaAlmocoTime = formatMinutesToTime(entradaMins + 180);
    suggestions.push({
      type: 'saida_almoco',
      label: 'Saída Almoço',
      suggestedTime: saidaAlmocoTime
    });
  }

  let retornoAlmocoTime = '';
  if (hasRetornoAlmoco) {
    retornoAlmocoTime = todayRecords.find(r => r.type === 'retorno_almoco').time;
  } else {
    // Suggest Retorno Almoço relative to Saída Almoço (+1 hour)
    const saidaAlmocoMins = parseTimeToMinutes(saidaAlmocoTime);
    retornoAlmocoTime = formatMinutesToTime(saidaAlmocoMins + 60);
    suggestions.push({
      type: 'retorno_almoco',
      label: 'Retorno Almoço',
      suggestedTime: retornoAlmocoTime
    });
  }

  if (!hasSaida) {
    // Suggest Saída relative to Retorno Almoço to close target goal hours
    const goalMinutes = (appConfig.dailyGoalHours || 8) * 60;
    const entradaMins = parseTimeToMinutes(entradaTime);
    const saidaAlmocoMins = parseTimeToMinutes(saidaAlmocoTime);
    const retornoAlmocoMins = parseTimeToMinutes(retornoAlmocoTime);

    const workedInFirstPeriod = Math.max(0, saidaAlmocoMins - entradaMins);
    const remainingMinutesNeeded = Math.max(0, goalMinutes - workedInFirstPeriod);
    const saidaMins = retornoAlmocoMins + remainingMinutesNeeded;
    const saidaTime = formatMinutesToTime(saidaMins);

    suggestions.push({
      type: 'saida',
      label: 'Saída Final',
      suggestedTime: saidaTime
    });
  }

  return suggestions;
}

// Open Journey Planner Modal
function openJourneyPlanner(triggerReason) {
  if (!journeyPlannerModalEl) return;

  const todayStr = getTodayString();
  const todayRecords = [...records].filter(r => r.date === todayStr).sort((a, b) => a.timestamp - b.timestamp);
  
  // 1. Render registered records list
  if (journeyRegisteredListEl) {
    journeyRegisteredListEl.innerHTML = '';
    if (todayRecords.length === 0) {
      journeyRegisteredListEl.innerHTML = '<div style="font-size:11px;color:var(--text-secondary);text-align:center;padding: 4px 0;">Nenhum ponto registrado hoje.</div>';
    } else {
      todayRecords.forEach(r => {
        let badgeColor = 'entrada';
        if (r.type === 'saida_almoco' || r.type === 'saida') badgeColor = 'saida';
        else if (r.type === 'retorno_almoco') badgeColor = 'retorno_almoco';

        const item = document.createElement('div');
        item.style.display = 'flex';
        item.style.justifyContent = 'space-between';
        item.style.alignItems = 'center';
        item.style.padding = '4px 0';
        item.innerHTML = `
          <span class="badge-punch ${badgeColor}">${r.label}</span>
          <span style="font-weight: 500;">${r.time}</span>
        `;
        journeyRegisteredListEl.appendChild(item);
      });
    }
  }

  // 2. Render suggested punches table
  const suggestions = calculateSuggestedPunches();
  if (journeySuggestedTbodyEl) {
    journeySuggestedTbodyEl.innerHTML = '';
    if (suggestions.length === 0) {
      journeySuggestedTbodyEl.innerHTML = '<tr><td colspan="3" style="text-align:center;color:var(--text-secondary);padding:10px 0;">Todos os pontos de hoje já registrados!</td></tr>';
    } else {
      suggestions.forEach(s => {
        let badgeColor = 'entrada';
        if (s.type === 'saida_almoco' || s.type === 'saida') badgeColor = 'saida';
        else if (s.type === 'retorno_almoco') badgeColor = 'retorno_almoco';

        const tr = document.createElement('tr');
        tr.setAttribute('data-type', s.type);
        tr.setAttribute('data-retroactive', s.isRetroactive ? 'true' : 'false');
        tr.innerHTML = `
          <td style="padding: 6px 0;">
            <span class="badge-punch ${badgeColor}">${s.label}</span>
            ${s.isRetroactive ? '<br><span style="font-size:9px;color:var(--warning-color);font-weight:500;">Perdido (Criar ponto)</span>' : ''}
          </td>
          <td style="padding: 6px 0; text-align: center;">
            <input type="time" class="time-input journey-time-input" value="${s.suggestedTime}" style="width: 80px; padding: 4px; border-radius: 6px; font-size:12px;">
          </td>
          <td style="padding: 6px 0; text-align: center;">
            <input type="checkbox" class="journey-active-chk" checked style="width: 16px; height: 16px; cursor: pointer;">
          </td>
        `;

        tr.querySelector('.journey-time-input').addEventListener('input', updateJourneyTotal);
        tr.querySelector('.journey-active-chk').addEventListener('change', updateJourneyTotal);

        journeySuggestedTbodyEl.appendChild(tr);
      });
    }
  }

  updateJourneyTotal();
  journeyPlannerModalEl.classList.remove('hidden');
}

// Close Journey Planner Modal
function closeJourneyPlanner() {
  if (journeyPlannerModalEl) journeyPlannerModalEl.classList.add('hidden');
}

// Update Journey Total predicted hours in real-time
function updateJourneyTotal() {
  const todayStr = getTodayString();
  const todayRecords = [...records].filter(r => r.date === todayStr);
  
  const allPunches = [];
  todayRecords.forEach(r => {
    allPunches.push({ type: r.type, time: r.time });
  });

  const rows = document.querySelectorAll('#journey-suggested-tbody tr');
  rows.forEach(row => {
    const chk = row.querySelector('.journey-active-chk');
    if (chk && chk.checked) {
      const type = row.getAttribute('data-type');
      const timeVal = row.querySelector('.journey-time-input').value;
      allPunches.push({ type, time: timeVal });
    }
  });

  // Sort chronologically
  allPunches.sort((a, b) => parseTimeToMinutes(a.time) - parseTimeToMinutes(b.time));

  let workedMinutes = 0;
  let activeStart = null;
  for (const p of allPunches) {
    const timeMins = parseTimeToMinutes(p.time);
    if (p.type === 'entrada' || p.type === 'retorno_almoco') {
      activeStart = timeMins;
    } else if (p.type === 'saida_almoco' || p.type === 'saida') {
      if (activeStart !== null) {
        workedMinutes += (timeMins - activeStart);
        activeStart = null;
      }
    }
  }

  const h = Math.floor(workedMinutes / 60);
  const m = Math.floor(workedMinutes % 60);
  
  if (journeyTotalDisplayEl) {
    const goalMins = (appConfig.dailyGoalHours || 8) * 60;
    if (workedMinutes >= goalMins) {
      journeyTotalDisplayEl.innerHTML = `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m <span style="color: var(--success-color); font-weight: bold;">✅</span>`;
    } else {
      journeyTotalDisplayEl.innerHTML = `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m <span style="color: var(--warning-color); font-weight: bold;">⚠️</span>`;
    }
  }
}

// Confirm Journey Plan
function confirmJourneyPlan() {
  const rows = document.querySelectorAll('#journey-suggested-tbody tr');
  const todayStr = getTodayString();
  
  // Clear previous temporary alarms
  tempAlarms = [];
  
  rows.forEach(row => {
    const chk = row.querySelector('.journey-active-chk');
    if (chk && chk.checked) {
      const type = row.getAttribute('data-type');
      const time = row.querySelector('.journey-time-input').value;
      const isRetroactive = row.getAttribute('data-retroactive') === 'true';

      if (isRetroactive) {
        // Automatically insert retroactive record
        createRetroactiveRecord(type, time);
      } else {
        // Create temporary alarm
        let label = 'Entrada';
        switch (type) {
          case 'entrada': label = 'Entrada'; break;
          case 'saida_almoco': label = 'Saída Almoço'; break;
          case 'retorno_almoco': label = 'Retorno Almoço'; break;
          case 'saida': label = 'Saída Final'; break;
        }
        tempAlarms.push({ time, type, label });

        // Add corresponding fixed alarm to suppression list
        const typeIndices = { 'entrada': 0, 'saida_almoco': 1, 'retorno_almoco': 2, 'saida': 3 };
        const sortedFixed = [...alarms].sort();
        const typeIdx = typeIndices[type];
        if (sortedFixed[typeIdx] && !suppressedFixedAlarms.includes(sortedFixed[typeIdx])) {
          suppressedFixedAlarms.push(sortedFixed[typeIdx]);
        }
      }
    }
  });

  // Save updates to localStorage
  localStorage.setItem(`ponto_temp_alarms_${todayStr}`, JSON.stringify(tempAlarms));
  localStorage.setItem(`ponto_suppressed_${todayStr}`, JSON.stringify(suppressedFixedAlarms));

  // Reload history logs and render alarms
  loadRecordsForDate();
  renderAlarms();

  closeJourneyPlanner();
}

// Create retroactive point record directly in history
function createRetroactiveRecord(type, time) {
  const todayStr = getTodayString();
  const allRecords = parseStoredJson('ponto_records', []);
  
  const dateParts = todayStr.split('-');
  const timeParts = time.split(':');
  const timestamp = new Date(
    parseInt(dateParts[0]),
    parseInt(dateParts[1]) - 1,
    parseInt(dateParts[2]),
    parseInt(timeParts[0]),
    parseInt(timeParts[1])
  ).getTime();

  let label = 'Entrada';
  switch (type) {
    case 'entrada': label = 'Entrada'; break;
    case 'saida_almoco': label = 'Saída Almoço'; break;
    case 'retorno_almoco': label = 'Retorno Almoço'; break;
    case 'saida': label = 'Saída Final'; break;
  }

  const newRecord = {
    id: 'rec_' + Math.random().toString(36).substr(2, 9),
    date: todayStr,
    time: time,
    timestamp: timestamp,
    type: type,
    label: label
  };

  allRecords.push(newRecord);
  localStorage.setItem('ponto_records', JSON.stringify(allRecords));

  // Adjust app status based on updated today records
  const todayRecords = allRecords.filter(r => r.date === todayStr).sort((a, b) => a.timestamp - b.timestamp);
  if (todayRecords.length > 0) {
    const last = todayRecords[todayRecords.length - 1];
    if (last.type === 'entrada' || last.type === 'retorno_almoco') {
      currentStatus = 'working';
    } else if (last.type === 'saida_almoco') {
      currentStatus = 'lunch';
    } else {
      currentStatus = 'out';
    }
  } else {
    currentStatus = 'out';
  }
  localStorage.setItem('ponto_status', currentStatus);
  updateBadgeState();

  const nextSuggested = getSmartSuggestion();
  setSelectedPunchType(nextSuggested);
}

// Check if punch time is close to a fixed alarm to suggest planning
function checkSmartSuggestion(punchType, punchTime) {
  if (punchType === 'saida') return; // no suggestions after clock out

  if (!isWithinTenMinutesOfAnyFixedAlarm(punchTime)) {
    // Open journey planner automatically
    openJourneyPlanner(`Ponto de ${punchType} batido às ${punchTime}, fora dos horários configurados.`);
  }
}

// Helper: check if a time is close to any fixed alarm
function isWithinTenMinutesOfAnyFixedAlarm(timeStr) {
  const timeMins = parseTimeToMinutes(timeStr);
  return alarms.some(alarmTime => {
    const alarmMins = parseTimeToMinutes(alarmTime);
    return Math.abs(timeMins - alarmMins) <= 10;
  });
}

// Check for missed alarms on startup or interval
function checkMissedAlarms() {
  const todayStr = getTodayString();
  const todayRecords = [...records].filter(r => r.date === todayStr);
  const now = getAppCurrentDate();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  const activeAlarms = [];
  alarms.forEach(time => {
    if (!suppressedFixedAlarms.includes(time)) {
      activeAlarms.push({ time, isTemp: false });
    }
  });
  tempAlarms.forEach(a => {
    activeAlarms.push({ time: a.time, isTemp: true });
  });

  const passedAlarms = activeAlarms.filter(a => parseTimeToMinutes(a.time) < currentMinutes);

  const missedAlarms = passedAlarms.filter(a => {
    const alarmMins = parseTimeToMinutes(a.time);
    const hasPunch = todayRecords.some(r => Math.abs(parseTimeToMinutes(r.time) - alarmMins) <= 15);
    return !hasPunch;
  });

  if (missedAlarms.length > 0) {
    missedAlarms.sort((a, b) => parseTimeToMinutes(b.time) - parseTimeToMinutes(a.time));
    const mostRecentMissed = missedAlarms[0];

    if (missedAlarmBannerEl && missedAlarmTextEl) {
      missedAlarmTextEl.textContent = `Você perdeu o lembrete de ${mostRecentMissed.time}.`;
      missedAlarmBannerEl.setAttribute('data-missed-time', mostRecentMissed.time);
      missedAlarmBannerEl.classList.remove('hidden');
    }
  } else {
    if (missedAlarmBannerEl) missedAlarmBannerEl.classList.add('hidden');
  }
}

// Click callback for Missed Alarm Banner Manual Add
function handleBannerManualClick() {
  if (!missedAlarmBannerEl) return;
  const missedTime = missedAlarmBannerEl.getAttribute('data-missed-time');
  if (!missedTime) return;

  editingRecordId = null;
  manualModalTitleEl.textContent = 'Adicionar Ponto';
  
  manualPunchDateEl.value = getTodayString();
  manualPunchTimeEl.value = missedTime;
  
  // Map index of missed alarm in sorted fixed alarms to expected type
  const sortedFixed = [...alarms].sort();
  const idx = sortedFixed.indexOf(missedTime);
  if (idx === 0) manualPunchTypeEl.value = 'entrada';
  else if (idx === 1) manualPunchTypeEl.value = 'saida_almoco';
  else if (idx === 2) manualPunchTypeEl.value = 'retorno_almoco';
  else if (idx === 3) manualPunchTypeEl.value = 'saida';
  else manualPunchTypeEl.value = getSmartSuggestion();

  manualPunchModalEl.classList.remove('hidden');
  missedAlarmBannerEl.classList.add('hidden');
}

// Dismiss missed alarm banner click callback
function dismissMissedAlarmBanner() {
  if (missedAlarmBannerEl) missedAlarmBannerEl.classList.add('hidden');
}

// Settings Modal Panel Functions
function openSettings() {
  if (!settingsModalEl) return;

  document.getElementById('cfg-app-name').value = appConfig.name || 'Ponto Inteligente';
  document.getElementById('cfg-senior-url').value = appConfig.seniorUrl || '';
  document.getElementById('cfg-daily-goal').value = appConfig.dailyGoalHours || 8;

  const cfgThemeEl = document.getElementById('cfg-theme');
  if (cfgThemeEl) {
    cfgThemeEl.value = appConfig.theme || 'dark';
  }

  if (chkFullscreenAlarmEl) {
    chkFullscreenAlarmEl.checked = appConfig.alarmFullscreen !== false;
  }

  renderSettingsAlarms();
  settingsModalEl.classList.remove('hidden');
}

// Close Settings Panel
function closeSettings() {
  if (settingsModalEl) settingsModalEl.classList.add('hidden');
}

// Save Settings from input values
function saveSettings() {
  const nameInput = document.getElementById('cfg-app-name').value.trim() || 'Ponto Inteligente';
  const urlInput = document.getElementById('cfg-senior-url').value.trim();
  const goalInput = parseInt(document.getElementById('cfg-daily-goal').value) || 8;
  const themeInput = document.getElementById('cfg-theme').value || 'dark';

  if (urlInput && !isValidHttpUrl(urlInput)) {
    alert('Informe uma URL válida começando com http:// ou https://.');
    return;
  }

  appConfig.name = nameInput;
  appConfig.seniorUrl = urlInput;
  appConfig.dailyGoalHours = goalInput;
  appConfig.theme = themeInput;
  appConfig.alarmFullscreen = chkFullscreenAlarmEl ? chkFullscreenAlarmEl.checked : true;

  localStorage.setItem('settings_app_config', JSON.stringify(appConfig));

  applyTheme(themeInput);

  if (appTitleHeaderEl) appTitleHeaderEl.textContent = nameInput;
  saveAlarms();
  updateSessionTimer();
  renderAlarms();

  closeSettings();
}

// Render alarms in the configuration modal
function renderSettingsAlarms() {
  const listEl = document.getElementById('cfg-alarm-list');
  if (!listEl) return;
  listEl.innerHTML = '';

  const sorted = [...alarms].sort();
  if (sorted.length === 0) {
    listEl.innerHTML = '<div style="font-size:11px;color:var(--text-secondary);width:100%;">Nenhum alarme padrão.</div>';
    return;
  }

  sorted.forEach(time => {
    const pill = document.createElement('div');
    pill.className = 'alarm-pill';
    pill.innerHTML = `
      <span>${time}</span>
      <button class="btn-delete-alarm" data-time="${time}">×</button>
    `;
    pill.querySelector('.btn-delete-alarm').addEventListener('click', (e) => {
      const t = e.currentTarget.getAttribute('data-time');
      alarms = alarms.filter(a => a !== t);
      renderSettingsAlarms();
    });
    listEl.appendChild(pill);
  });
}

// Add fixed alarm inside configuration modal
function addFixedAlarm() {
  const input = document.getElementById('cfg-alarm-time');
  if (!input) return;
  const val = input.value;
  if (!val) return;

  if (alarms.includes(val)) {
    alert('Este alarme já existe!');
    return;
  }

  alarms.push(val);
  renderSettingsAlarms();
  input.value = '';
}

// Start application
window.addEventListener('DOMContentLoaded', () => {
  init();
});
