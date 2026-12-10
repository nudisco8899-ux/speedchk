'use strict';

/* ==========================================================================
   Pure Color & Speed Computation Functions
   ========================================================================== */

const DEFAULT_COLOR_STOPS = Object.freeze([
  Object.freeze({ speed: 0, hue: 220 }),
  Object.freeze({ speed: 20, hue: 140 }),
  Object.freeze({ speed: 40, hue: 90 }),
  Object.freeze({ speed: 60, hue: 55 }),
  Object.freeze({ speed: 70, hue: 30 }),
  Object.freeze({ speed: 80, hue: 0 }),
]);

const COLOR_SATURATION = 95;
const COLOR_LIGHTNESS = 50;
const INACTIVE_LIGHTNESS = 20; // hsl(h, 0%, 20%) === #333333

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function cloneDefaultStops() {
  return DEFAULT_COLOR_STOPS.map((stop) => ({ speed: stop.speed, hue: stop.hue }));
}

function normalizeColorStops(stops) {
  if (!Array.isArray(stops) || stops.length === 0) {
    return cloneDefaultStops();
  }

  const valid = stops
    .filter(
      (stop) =>
        stop !== null &&
        typeof stop === 'object' &&
        Number.isFinite(Number(stop.speed)) &&
        Number.isFinite(Number(stop.hue))
    )
    .map((stop) => ({
      speed: Math.max(0, Number(stop.speed)),
      hue: clamp(Number(stop.hue), 0, 360),
    }));

  if (valid.length === 0) {
    return cloneDefaultStops();
  }

  return valid.sort((a, b) => a.speed - b.speed);
}

/**
 * Piecewise-linear interpolation from speed (km/h) to HSL hue.
 */
function computeHueForSpeed(speedKmh, stops = DEFAULT_COLOR_STOPS) {
  const sorted = normalizeColorStops(stops);
  const safeSpeed = Number.isFinite(speedKmh) ? Math.max(0, speedKmh) : 0;

  if (safeSpeed <= sorted[0].speed) {
    return sorted[0].hue;
  }

  const last = sorted[sorted.length - 1];
  if (safeSpeed >= last.speed) {
    return last.hue;
  }

  for (let i = 0; i < sorted.length - 1; i += 1) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (safeSpeed >= a.speed && safeSpeed <= b.speed) {
      if (b.speed === a.speed) {
        return b.hue;
      }
      const ratio = (safeSpeed - a.speed) / (b.speed - a.speed);
      return a.hue + (b.hue - a.hue) * ratio;
    }
  }

  return last.hue;
}

/**
 * Pure function mapping speed (km/h) and stops to an HSL color object and CSS string.
 */
function speedToColor(
  speedKmh,
  stops = DEFAULT_COLOR_STOPS,
  saturation = COLOR_SATURATION,
  lightness = COLOR_LIGHTNESS
) {
  const hue = computeHueForSpeed(speedKmh, stops);
  return {
    hue,
    saturation,
    lightness,
    css: formatHsl(hue, saturation, lightness),
  };
}

function formatHsl(hue, saturation, lightness) {
  return `hsl(${hue.toFixed(1)}, ${saturation.toFixed(1)}%, ${lightness.toFixed(1)}%)`;
}

function interpolateHsl(from, to, t) {
  const ratio = clamp(t, 0, 1);
  return {
    h: from.h + (to.h - from.h) * ratio,
    s: from.s + (to.s - from.s) * ratio,
    l: from.l + (to.l - from.l) * ratio,
  };
}

function haversineDistanceMeters(lat1, lon1, lat2, lon2) {
  const EARTH_RADIUS_M = 6371000;
  const toRad = Math.PI / 180;
  const dLat = (lat2 - lat1) * toRad;
  const dLon = (lon2 - lon1) * toRad;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * toRad) *
      Math.cos(lat2 * toRad) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_M * c;
}

/**
 * Derives speed in km/h from GeolocationCoordinates, falling back to
 * distance / time between consecutive fixes when coords.speed is null.
 */
function deriveSpeedKmh(coords, timestamp, prevFix) {
  if (
    coords &&
    typeof coords.speed === 'number' &&
    Number.isFinite(coords.speed) &&
    coords.speed >= 0
  ) {
    return coords.speed * 3.6;
  }

  if (
    coords &&
    prevFix &&
    Number.isFinite(coords.latitude) &&
    Number.isFinite(coords.longitude) &&
    Number.isFinite(timestamp) &&
    timestamp > prevFix.timestamp
  ) {
    const dtSeconds = (timestamp - prevFix.timestamp) / 1000;
    if (dtSeconds >= 0.2 && dtSeconds <= 30) {
      const distanceM = haversineDistanceMeters(
        prevFix.latitude,
        prevFix.longitude,
        coords.latitude,
        coords.longitude
      );
      return (distanceM / dtSeconds) * 3.6;
    }
  }

  return null;
}

/**
 * Exponential moving average (EMA) for gentle speed smoothing.
 */
function applyEma(previousValue, nextValue, alpha = 0.4) {
  const safeNext = Math.max(0, nextValue);
  if (previousValue === null || !Number.isFinite(previousValue)) {
    return safeNext;
  }
  return Math.max(0, alpha * safeNext + (1 - alpha) * previousValue);
}

/* ==========================================================================
   Browser Application
   ========================================================================== */

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  const STORAGE_KEY = 'speedchk_settings_v1';
  const EMA_ALPHA = 0.4;
  const GPS_STALE_MS = 5000;
  const COLOR_FADE_MS = 1200;
  const SETTINGS_AUTO_HIDE_MS = 5000;
  const MAX_DIMMER = 0.85;

  const DEFAULT_SETTINGS = {
    dimmer: 0,
    showSpeed: true,
    colorStops: cloneDefaultStops(),
  };

  function loadSettings() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return {
          dimmer: DEFAULT_SETTINGS.dimmer,
          showSpeed: DEFAULT_SETTINGS.showSpeed,
          colorStops: cloneDefaultStops(),
        };
      }
      const parsed = JSON.parse(raw);
      return {
        dimmer: Number.isFinite(Number(parsed.dimmer))
          ? clamp(Number(parsed.dimmer), 0, MAX_DIMMER)
          : DEFAULT_SETTINGS.dimmer,
        showSpeed:
          typeof parsed.showSpeed === 'boolean'
            ? parsed.showSpeed
            : DEFAULT_SETTINGS.showSpeed,
        colorStops: normalizeColorStops(parsed.colorStops),
      };
    } catch {
      return {
        dimmer: DEFAULT_SETTINGS.dimmer,
        showSpeed: DEFAULT_SETTINGS.showSpeed,
        colorStops: cloneDefaultStops(),
      };
    }
  }

  function saveSettings(settings) {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          dimmer: clamp(settings.dimmer, 0, MAX_DIMMER),
          showSpeed: Boolean(settings.showSpeed),
          colorStops: settings.colorStops,
        })
      );
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }

  /**
   * Smooth ~1.2s HSL color animator using requestAnimationFrame.
   * Interpolates in HSL space so transitions stay vivid without muddy sRGB midpoints.
   */
  class ColorAnimator {
    constructor(element, durationMs) {
      this.element = element;
      this.durationMs = durationMs;
      this.current = { h: 220, s: 0, l: INACTIVE_LIGHTNESS };
      this.from = { ...this.current };
      this.target = { ...this.current };
      this.startTime = 0;
      this.rafId = null;
      this.applyColor(this.current);
    }

    setTarget(nextTarget) {
      const target = {
        h: nextTarget.h,
        s: nextTarget.s,
        l: nextTarget.l,
      };

      // When transitioning to gray, hold current hue so saturation simply fades out.
      if (target.s === 0) {
        target.h = this.current.h;
      }

      // When waking from gray to color, jump hue immediately so saturation fades in cleanly.
      if (this.current.s < 1 && target.s > 0) {
        this.current.h = target.h;
      }

      const isSameTarget =
        Math.abs(target.h - this.target.h) < 0.05 &&
        Math.abs(target.s - this.target.s) < 0.05 &&
        Math.abs(target.l - this.target.l) < 0.05;

      if (isSameTarget) {
        return;
      }

      this.from = { ...this.current };
      this.target = target;
      this.startTime = performance.now();

      if (this.rafId === null) {
        this.rafId = window.requestAnimationFrame((now) => this.tick(now));
      }
    }

    tick(now) {
      const elapsed = now - this.startTime;
      const progress = clamp(elapsed / this.durationMs, 0, 1);
      // Cubic ease-out: responsive start, gentle 1.2s settle
      const eased = 1 - Math.pow(1 - progress, 3);

      this.current = interpolateHsl(this.from, this.target, eased);
      this.applyColor(this.current);

      if (progress < 1) {
        this.rafId = window.requestAnimationFrame((nextNow) => this.tick(nextNow));
      } else {
        this.current = { ...this.target };
        this.applyColor(this.current);
        this.rafId = null;
      }
    }

    applyColor(hsl) {
      if (hsl.s < 0.1 && Math.abs(hsl.l - INACTIVE_LIGHTNESS) < 0.1) {
        this.element.style.backgroundColor = '#333333';
      } else {
        this.element.style.backgroundColor = formatHsl(hsl.h, hsl.s, hsl.l);
      }
    }
  }

  function initApp() {
    const colorScreen = document.getElementById('color-screen');
    const statusMessage = document.getElementById('status-message');
    const speedReadout = document.getElementById('speed-readout');
    const dimmerOverlay = document.getElementById('dimmer-overlay');
    const startScreen = document.getElementById('start-screen');
    const startButton = document.getElementById('start-button');
    const demoBar = document.getElementById('demo-bar');
    const demoSlider = document.getElementById('demo-slider');
    const demoSpeedLabel = document.getElementById('demo-speed-label');
    const settingsPanel = document.getElementById('settings-panel');
    const settingsClose = document.getElementById('settings-close');
    const dimmerSlider = document.getElementById('dimmer-slider');
    const dimmerValue = document.getElementById('dimmer-value');
    const showSpeedToggle = document.getElementById('show-speed-toggle');
    const demoModeToggle = document.getElementById('demo-mode-toggle');
    const colorStopsList = document.getElementById('color-stops-list');
    const addStopButton = document.getElementById('add-stop-button');
    const resetSettingsButton = document.getElementById('reset-settings-button');

    const settings = loadSettings();
    const state = {
      started: false,
      demoMode: false,
      demoSpeed: 0,
      gpsStatus: 'waiting', // 'waiting' | 'active' | 'denied' | 'unsupported'
      smoothedSpeedKmh: null,
      lastGpsUpdateMs: 0,
      lastFix: null,
      watchId: null,
      staleTimerId: null,
      settingsHideTimerId: null,
      wakeLockSentinel: null,
    };

    const colorAnimator = new ColorAnimator(colorScreen, COLOR_FADE_MS);

    /* ---------- Display & Settings Rendering ---------- */

    function applyDimmer() {
      const opacity = clamp(settings.dimmer, 0, MAX_DIMMER);
      dimmerOverlay.style.opacity = String(opacity);
      dimmerSlider.value = String(opacity);
      dimmerValue.textContent = `${Math.round(opacity * 100)}%`;
    }

    function refreshDisplay() {
      if (state.demoMode) {
        statusMessage.classList.add('hidden');
        const color = speedToColor(state.demoSpeed, settings.colorStops);
        colorAnimator.setTarget({
          h: color.hue,
          s: color.saturation,
          l: color.lightness,
        });
        speedReadout.textContent = `${Math.round(state.demoSpeed)} km/h`;
        speedReadout.classList.toggle('hidden', !settings.showSpeed);
        return;
      }

      if (state.gpsStatus === 'active' && state.smoothedSpeedKmh !== null) {
        statusMessage.classList.add('hidden');
        const color = speedToColor(state.smoothedSpeedKmh, settings.colorStops);
        colorAnimator.setTarget({
          h: color.hue,
          s: color.saturation,
          l: color.lightness,
        });
        speedReadout.textContent = `${Math.round(state.smoothedSpeedKmh)} km/h`;
        speedReadout.classList.toggle('hidden', !settings.showSpeed);
        return;
      }

      // GPS unavailable, stale, or permission denied -> dark gray #333
      if (state.gpsStatus === 'denied') {
        statusMessage.textContent = '位置情報が許可されていません';
      } else if (state.gpsStatus === 'unsupported') {
        statusMessage.textContent = '位置情報が利用できません';
      } else {
        statusMessage.textContent = 'GPS待機中';
      }
      statusMessage.classList.remove('hidden');
      speedReadout.classList.add('hidden');
      colorAnimator.setTarget({
        h: colorAnimator.current.h,
        s: 0,
        l: INACTIVE_LIGHTNESS,
      });
    }

    function renderColorStops() {
      colorStopsList.textContent = '';

      settings.colorStops.forEach((stop, index) => {
        const row = document.createElement('div');
        row.className = 'stop-row';

        const swatch = document.createElement('span');
        swatch.className = 'stop-swatch';
        swatch.style.backgroundColor = formatHsl(
          stop.hue,
          COLOR_SATURATION,
          COLOR_LIGHTNESS
        );

        const speedInput = document.createElement('input');
        speedInput.type = 'number';
        speedInput.className = 'stop-input';
        speedInput.min = '0';
        speedInput.max = '300';
        speedInput.step = '1';
        speedInput.value = String(stop.speed);
        speedInput.setAttribute('aria-label', `停止点 ${index + 1} の速度 (km/h)`);

        const speedUnit = document.createElement('span');
        speedUnit.className = 'stop-unit';
        speedUnit.textContent = 'km/h';

        const hueInput = document.createElement('input');
        hueInput.type = 'number';
        hueInput.className = 'stop-input';
        hueInput.min = '0';
        hueInput.max = '360';
        hueInput.step = '1';
        hueInput.value = String(stop.hue);
        hueInput.setAttribute('aria-label', `停止点 ${index + 1} の色相 (0-360)`);

        const hueUnit = document.createElement('span');
        hueUnit.className = 'stop-unit';
        hueUnit.textContent = '°';

        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'stop-remove';
        removeBtn.textContent = '×';
        removeBtn.disabled = settings.colorStops.length <= 2;
        removeBtn.setAttribute('aria-label', `停止点 ${index + 1} を削除`);

        speedInput.addEventListener('input', () => {
          if (speedInput.value.trim() === '') {
            resetSettingsAutoHideTimer();
            return;
          }
          const parsed = Number(speedInput.value);
          if (Number.isFinite(parsed) && parsed >= 0) {
            settings.colorStops[index].speed = parsed;
            saveSettings(settings);
            refreshDisplay();
          }
          resetSettingsAutoHideTimer();
        });

        hueInput.addEventListener('input', () => {
          if (hueInput.value.trim() === '') {
            resetSettingsAutoHideTimer();
            return;
          }
          const parsed = Number(hueInput.value);
          if (Number.isFinite(parsed)) {
            const clampedHue = clamp(parsed, 0, 360);
            settings.colorStops[index].hue = clampedHue;
            swatch.style.backgroundColor = formatHsl(
              clampedHue,
              COLOR_SATURATION,
              COLOR_LIGHTNESS
            );
            saveSettings(settings);
            refreshDisplay();
          }
          resetSettingsAutoHideTimer();
        });

        removeBtn.addEventListener('click', () => {
          if (settings.colorStops.length <= 2) return;
          settings.colorStops.splice(index, 1);
          saveSettings(settings);
          renderColorStops();
          refreshDisplay();
          resetSettingsAutoHideTimer();
        });

        row.append(swatch, speedInput, speedUnit, hueInput, hueUnit, removeBtn);
        colorStopsList.appendChild(row);
      });
    }

    function syncSettingsControls() {
      applyDimmer();
      showSpeedToggle.checked = settings.showSpeed;
      demoModeToggle.checked = state.demoMode;
      demoBar.classList.toggle('hidden', !state.demoMode);
      demoSlider.value = String(state.demoSpeed);
      demoSpeedLabel.textContent = `${Math.round(state.demoSpeed)} km/h`;
      renderColorStops();
    }

    /* ---------- Settings Auto-Hide ---------- */

    function clearSettingsAutoHideTimer() {
      if (state.settingsHideTimerId !== null) {
        window.clearTimeout(state.settingsHideTimerId);
        state.settingsHideTimerId = null;
      }
    }

    function hideSettingsPanel() {
      settingsPanel.classList.add('hidden');
      clearSettingsAutoHideTimer();
    }

    function resetSettingsAutoHideTimer() {
      clearSettingsAutoHideTimer();
      if (!settingsPanel.classList.contains('hidden')) {
        state.settingsHideTimerId = window.setTimeout(() => {
          hideSettingsPanel();
        }, SETTINGS_AUTO_HIDE_MS);
      }
    }

    function showSettingsPanel() {
      settings.colorStops = normalizeColorStops(settings.colorStops);
      renderColorStops();
      settingsPanel.classList.remove('hidden');
      resetSettingsAutoHideTimer();
    }

    function toggleSettingsPanel() {
      if (!state.started) return;
      if (settingsPanel.classList.contains('hidden')) {
        showSettingsPanel();
      } else {
        hideSettingsPanel();
      }
    }

    /* ---------- Wake Lock & Fullscreen ---------- */

    async function acquireWakeLock() {
      if (!state.started || !('wakeLock' in navigator)) {
        return;
      }
      if (document.visibilityState !== 'visible') {
        return;
      }
      try {
        if (state.wakeLockSentinel) {
          return;
        }
        const sentinel = await navigator.wakeLock.request('screen');
        state.wakeLockSentinel = sentinel;
        sentinel.addEventListener('release', () => {
          if (state.wakeLockSentinel === sentinel) {
            state.wakeLockSentinel = null;
          }
        });
      } catch {
        // Wake Lock may fail on unsupported devices or low battery; continue safely
      }
    }

    function requestFullscreenSafe() {
      const root = document.documentElement;
      if (!root || document.fullscreenElement) {
        return;
      }
      const req = root.requestFullscreen || root.webkitRequestFullscreen;
      if (typeof req === 'function') {
        try {
          const result = req.call(root);
          if (result && typeof result.catch === 'function') {
            result.catch(() => {});
          }
        } catch {
          // Ignore fullscreen failure and continue
        }
      }
    }

    /* ---------- Geolocation ---------- */

    function handlePositionSuccess(position) {
      const coords = position.coords;
      const timestamp = position.timestamp || Date.now();
      const rawSpeedKmh = deriveSpeedKmh(coords, timestamp, state.lastFix);

      state.lastFix = {
        latitude: coords.latitude,
        longitude: coords.longitude,
        timestamp,
      };

      if (rawSpeedKmh !== null) {
        state.gpsStatus = 'active';
        state.lastGpsUpdateMs = Date.now();
        state.smoothedSpeedKmh = applyEma(
          state.smoothedSpeedKmh,
          rawSpeedKmh,
          EMA_ALPHA
        );
        if (!state.demoMode) {
          refreshDisplay();
        }
      }
    }

    function handlePositionError(error) {
      if (error && error.code === 1) {
        state.gpsStatus = 'denied';
        state.smoothedSpeedKmh = null;
        state.lastGpsUpdateMs = 0;
        if (!state.demoMode) {
          refreshDisplay();
        }
      } else if (state.gpsStatus !== 'active') {
        state.gpsStatus = 'waiting';
        if (!state.demoMode) {
          refreshDisplay();
        }
      }
    }

    function startGeolocation() {
      if (!('geolocation' in navigator)) {
        state.gpsStatus = 'unsupported';
        refreshDisplay();
        return;
      }

      if (state.watchId !== null) {
        navigator.geolocation.clearWatch(state.watchId);
      }

      state.watchId = navigator.geolocation.watchPosition(
        handlePositionSuccess,
        handlePositionError,
        {
          enableHighAccuracy: true,
          maximumAge: 0,
        }
      );
    }

    function checkGpsStaleness() {
      if (state.demoMode) {
        return;
      }
      if (
        state.gpsStatus === 'active' &&
        Date.now() - state.lastGpsUpdateMs >= GPS_STALE_MS
      ) {
        state.gpsStatus = 'waiting';
        state.smoothedSpeedKmh = null;
        state.lastFix = null;
        refreshDisplay();
      }
    }

    /* ---------- Event Listeners ---------- */

    startButton.addEventListener('click', () => {
      state.started = true;
      startScreen.classList.add('hidden');
      requestFullscreenSafe();
      acquireWakeLock();
      startGeolocation();

      if (state.staleTimerId === null) {
        state.staleTimerId = window.setInterval(checkGpsStaleness, 500);
      }
      refreshDisplay();
    });

    colorScreen.addEventListener('click', () => {
      toggleSettingsPanel();
    });

    // Prevent taps on UI overlays from toggling the settings panel
    settingsPanel.addEventListener('click', (event) => {
      event.stopPropagation();
      resetSettingsAutoHideTimer();
    });

    ['pointerdown', 'input', 'change', 'keydown', 'focusin', 'scroll'].forEach(
      (eventName) => {
        settingsPanel.addEventListener(eventName, () => {
          resetSettingsAutoHideTimer();
        });
      }
    );

    demoBar.addEventListener('click', (event) => {
      event.stopPropagation();
    });

    settingsClose.addEventListener('click', (event) => {
      event.stopPropagation();
      hideSettingsPanel();
    });

    dimmerSlider.addEventListener('input', () => {
      settings.dimmer = clamp(Number(dimmerSlider.value), 0, MAX_DIMMER);
      applyDimmer();
      saveSettings(settings);
      resetSettingsAutoHideTimer();
    });

    showSpeedToggle.addEventListener('change', () => {
      settings.showSpeed = showSpeedToggle.checked;
      saveSettings(settings);
      refreshDisplay();
      resetSettingsAutoHideTimer();
    });

    demoModeToggle.addEventListener('change', () => {
      state.demoMode = demoModeToggle.checked;
      demoBar.classList.toggle('hidden', !state.demoMode);
      if (!state.demoMode) {
        checkGpsStaleness();
      }
      refreshDisplay();
      resetSettingsAutoHideTimer();
    });

    demoSlider.addEventListener('input', () => {
      state.demoSpeed = clamp(Number(demoSlider.value), 0, 120);
      demoSpeedLabel.textContent = `${Math.round(state.demoSpeed)} km/h`;
      if (state.demoMode) {
        refreshDisplay();
      }
    });

    addStopButton.addEventListener('click', () => {
      const sorted = normalizeColorStops(settings.colorStops);
      const last = sorted[sorted.length - 1];
      settings.colorStops = [
        ...sorted,
        {
          speed: last.speed + 10,
          hue: last.hue,
        },
      ];
      saveSettings(settings);
      renderColorStops();
      refreshDisplay();
      resetSettingsAutoHideTimer();
    });

    resetSettingsButton.addEventListener('click', () => {
      settings.dimmer = DEFAULT_SETTINGS.dimmer;
      settings.showSpeed = DEFAULT_SETTINGS.showSpeed;
      settings.colorStops = cloneDefaultStops();
      state.demoMode = false;
      state.demoSpeed = 0;
      saveSettings(settings);
      syncSettingsControls();
      checkGpsStaleness();
      refreshDisplay();
      resetSettingsAutoHideTimer();
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && state.started) {
        acquireWakeLock();
      }
    });

    /* ---------- Service Worker Registration ---------- */

    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      });
    }

    syncSettingsControls();
    refreshDisplay();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
  } else {
    initApp();
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    DEFAULT_COLOR_STOPS,
    normalizeColorStops,
    computeHueForSpeed,
    speedToColor,
    formatHsl,
    interpolateHsl,
    haversineDistanceMeters,
    deriveSpeedKmh,
    applyEma,
  };
}
